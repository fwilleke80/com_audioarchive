<?php

namespace Punga\Component\Audioarchive\Administrator\Service\Analysis;

use Joomla\CMS\Factory;
use Punga\Component\Audioarchive\Administrator\Service\Mp3PreviewService;
use Punga\Component\Audioarchive\Administrator\Service\ClipAccessService;
use Joomla\CMS\Language\Text;
use Joomla\CMS\User\User;
use Joomla\Database\DatabaseInterface;
use Joomla\Database\ParameterType;
use Joomla\Registry\Registry;

\defined('_JEXEC') or die;

/**
 * @brief Queue and process generic audio-analysis jobs incrementally.
 */
final class AnalysisJobService
{
	/** @var int[]|null Exact jobs granted by a successful frontend upload. */
	private ?array $permittedJobIds = null;

	/** @var DatabaseInterface */
	private DatabaseInterface $database;

	/** @var Registry */
	private Registry $params;

	/** @var User */
	private User $user;

	/** @var AnalysisRepositoryService */
	private AnalysisRepositoryService $repository;

	/**
	 * @brief Construct the analysis job service.
	 *
	 * @param DatabaseInterface $database Joomla database connection.
	 * @param Registry $params Component parameters.
	 * @param User $user Current administrator.
	 */
	public function __construct(DatabaseInterface $database, Registry $params, User $user)
	{
		$this->database = $database;
		$this->params = $params;
		$this->user = $user;
		$this->repository = new AnalysisRepositoryService($database);
	}

	/**
	 * @brief Queue a waveform for one clip unless an active job already exists.
	 *
	 * @param int $clipId Clip identifier.
	 * @param array<string, mixed> $options Generator options.
	 * @param int $priority Job priority.
	 *
	 * @return bool True when a new job was queued.
	 */
	public function queueWaveform(int $clipId, array $options = [], int $priority = 0): bool
	{
		return $this->queueAnalysis('waveform', $clipId, $options, $priority);
	}

	/**
	 * @brief Queue a spectrogram for one clip unless an active job already exists.
	 *
	 * @param int $clipId Clip identifier.
	 * @param array<string, mixed> $options Generator options.
	 * @param int $priority Job priority.
	 *
	 * @return bool True when a new job was queued.
	 */
	public function queueSpectrogram(int $clipId, array $options = [], int $priority = 0): bool
	{
		return $this->queueAnalysis('spectrogram', $clipId, $options, $priority);
	}

	/**
	 * @brief Queue a frequency profile for one clip unless an active job already exists.
	 *
	 * @param int $clipId Clip identifier.
	 * @param array<string, mixed> $options Generator options.
	 * @param int $priority Job priority.
	 *
	 * @return bool True when a new job was queued.
	 */
	public function queueFrequencyProfile(int $clipId, array $options = [], int $priority = 0): bool
	{
		return $this->queueAnalysis('frequency_profile', $clipId, $options, $priority);
	}

	/**
	 * @brief Queue one registered analysis type for a clip.
	 *
	 * @param string $analysisType Stable analysis type.
	 * @param int $clipId Clip identifier.
	 * @param array<string, mixed> $options Generator options.
	 * @param int $priority Job priority.
	 *
	 * @return bool True when a new job was queued.
	 */
	public function queueAnalysis(
		string $analysisType,
		int $clipId,
		array $options = [],
		int $priority = 0
	): bool
	{
		$analysisType = strtolower(trim($analysisType));

		if (!preg_match('/^[a-z0-9][a-z0-9_-]{0,31}$/', $analysisType))
		{
			throw new \InvalidArgumentException(Text::_('COM_AUDIOARCHIVE_ANALYSIS_ERROR_INVALID_TYPE'));
		}

		return $this->queue($analysisType, $clipId, $options, $priority);
	}

	/** @brief Queue file operations against retained uploads. Capture the source identity for deferred removal. */
	public function queueFileActions(string $action, ?array $ids): int
	{
		if (!in_array($action, ['preview', 'remove_original', 'remove_preview'], true) || !(int) $this->params->get('enable_mp3_preview', 0))
		{
			return 0;
		}
		$sql = "SELECT a.id, a.created_by, a.visibility_mode, f.storage_key, f.checksum_sha256, p.storage_key AS preview_key
			FROM #__audioarchive_files f JOIN #__audioarchive_clips a ON a.id=f.clip_id
			LEFT JOIN #__audioarchive_files p ON p.clip_id=a.id AND p.file_role='preview' AND p.preview_quality >= 0
			AND p.is_available=1 AND p.source_sha256=f.checksum_sha256
			WHERE f.file_role='original' AND f.is_available=1 AND f.preview_quality < 0";
		if ($ids !== null)
		{
			if (!$ids) return 0;
			$sql .= ' AND a.id IN (' . implode(',', array_map('intval', $ids)) . ')';
		}
		if ($action !== 'preview')
		{
			$sql .= ' AND p.id IS NOT NULL';
		}
		if ($action === 'remove_preview')
		{
			if ($this->params->get('download_asset') === 'preview') return 0;
			$sql .= ' AND f.retire_mask < 0';
		}
		$count = 0;
		$access = new ClipAccessService($this->database, $this->user);
		foreach ($this->database->setQuery($sql)->loadObjectList() as $source)
		{
			if ($access->canEdit($source))
			{
				$options = ['source_key' => $source->storage_key, 'source_hash' => $source->checksum_sha256, 'preview_key' => $source->preview_key];
				$count += (int) $this->queue($action, (int) $source->id, $options);
			}
		}
		return $count;
	}

	/**
	 * @brief Queue analyses for all clips whose denormalised status matches.
	 *
	 * @param string $analysisType Analysis type.
	 * @param string[] $statuses Clip statuses.
	 *
	 * @return int Number of newly queued jobs.
	 */
	public function queueByStatuses(string $analysisType, array $statuses): int
	{
		$analysisType = strtolower(trim($analysisType));

		if (!in_array($analysisType, ['waveform', 'spectrogram', 'frequency_profile', 'preview'], true))
		{
			throw new \InvalidArgumentException(Text::_('COM_AUDIOARCHIVE_ANALYSIS_ERROR_UNSUPPORTED_BULK_TYPE'));
		}

		$statuses = array_values(array_unique(array_filter(array_map('strval', $statuses))));

		if ($statuses === [])
		{
			return 0;
		}

		$statusField = match ($analysisType)
		{
			'preview' => 'preview_status',
			'waveform' => 'waveform_status',
			'spectrogram' => 'spectrogram_status',
			'frequency_profile' => 'frequency_profile_status',
		};
		$query = $this->database->getQuery(true)
			->select($this->database->quoteName('a.id'))
			->from($this->database->quoteName('#__audioarchive_clips', 'a'))
			->innerJoin(
				$this->database->quoteName('#__audioarchive_files', 'f')
				. ' ON ' . $this->database->quoteName('f.clip_id') . ' = ' . $this->database->quoteName('a.id')
				. ' AND ' . $this->database->quoteName('f.file_role') . ' = ' . $this->database->quote('original')
				. ' AND ' . $this->database->quoteName('f.is_available') . ' = 1'
			)
			->order($this->database->quoteName('a.id') . ' ASC');
		if ($analysisType === 'preview')
        {
            $query->where('f.preview_quality < 0')
                ->where("(a.preview_status <> 'available' OR NOT EXISTS (SELECT 1 FROM #__audioarchive_files AS p
                    WHERE p.clip_id = a.id AND p.file_role = 'preview' AND p.is_available = 1
                    AND p.preview_quality >= 0 AND p.source_sha256 = f.checksum_sha256))");
        }
        else
        {
            $query->whereIn($this->database->quoteName('a.' . $statusField), $statuses, ParameterType::STRING);
        }
        $clipIds = array_map('intval', $this->database->setQuery($query)->loadColumn() ?: []);
		$queued = 0;

		foreach ($clipIds as $clipId)
		{
			if ($this->queueAnalysis($analysisType, $clipId))
			{
				$queued++;
			}
		}

		return $queued;
	}


	/**
	 * @brief Queue one analysis type for every clip with an available original file.
	 *
	 * Active pending or running jobs are retained and are not duplicated.
	 *
	 * @param string $analysisType Analysis type.
	 *
	 * @return int Number of newly queued jobs.
	 */
	public function queueAll(string $analysisType): int
	{
		$analysisType = strtolower(trim($analysisType));

		if (!in_array($analysisType, ['waveform', 'spectrogram', 'frequency_profile', 'preview'], true))
		{
			throw new \InvalidArgumentException(Text::_('COM_AUDIOARCHIVE_ANALYSIS_ERROR_UNSUPPORTED_BULK_TYPE'));
		}

		$query = $this->database->getQuery(true)
			->select('DISTINCT ' . $this->database->quoteName('a.id'))
			->from($this->database->quoteName('#__audioarchive_clips', 'a'))
			->innerJoin(
				$this->database->quoteName('#__audioarchive_files', 'f')
					. ' ON ' . $this->database->quoteName('f.clip_id') . ' = ' . $this->database->quoteName('a.id')
					. ' AND ' . $this->database->quoteName('f.file_role') . ' = ' . $this->database->quote('original')
					. ' AND ' . $this->database->quoteName('f.is_available') . ' = 1'
			)
			->order($this->database->quoteName('a.id') . ' ASC');
		if ($analysisType === 'preview')
        {
            $query->where('f.preview_quality < 0');
        }
        $clipIds = array_map('intval', $this->database->setQuery($query)->loadColumn() ?: []);
		$queued = 0;

		foreach ($clipIds as $clipId)
		{
			if ($this->queueAnalysis($analysisType, $clipId))
			{
				$queued++;
			}
		}

		return $queued;
	}

	/**
	 * @brief Return waveform status and queue counts for maintenance UI.
	 *
	 * @return array<string, int> Summary counts.
	 */
	public function getWaveformSummary(): array
	{
		return $this->getAnalysisSummary('waveform', 'waveform_status');
	}

	/**
	 * @brief Return spectrogram status and queue counts for maintenance UI.
	 *
	 * @return array<string, int> Summary counts.
	 */
	public function getSpectrogramSummary(): array
	{
		return $this->getAnalysisSummary('spectrogram', 'spectrogram_status');
	}

	/**
	 * @brief Return frequency-profile status and queue counts for maintenance UI.
	 *
	 * @return array<string, int> Summary counts.
	 */
	public function getFrequencyProfileSummary(): array
	{
		return $this->getAnalysisSummary('frequency_profile', 'frequency_profile_status');
	}

	/**
	 * @brief Return active audio-analysis jobs for the maintenance queue list.
	 *
	 * @return array<int, array<string, mixed>> Pending and running analysis jobs.
	 */
	public function getQueuedJobs(): array
	{
		$query = $this->database->getQuery(true)
			->select([
				$this->database->quoteName('j.id'),
				$this->database->quoteName('j.clip_id'),
				$this->database->quoteName('j.job_type'),
				$this->database->quoteName('j.state'),
				$this->database->quoteName('j.priority'),
				$this->database->quoteName('j.attempts'),
				$this->database->quoteName('j.maximum_attempts'),
				$this->database->quoteName('j.created'),
				$this->database->quoteName('j.started'),
				$this->database->quoteName('a.title', 'clip_title'),
				$this->database->quoteName('a.original_filename'),
			])
			->from($this->database->quoteName('#__audioarchive_jobs', 'j'))
			->leftJoin(
				$this->database->quoteName('#__audioarchive_clips', 'a')
				. ' ON ' . $this->database->quoteName('a.id') . ' = ' . $this->database->quoteName('j.clip_id')
			)
			->where($this->database->quoteName('j.job_type') . ' LIKE ' . $this->database->quote('generate_analysis_%'))
			->whereIn($this->database->quoteName('j.state'), ['pending', 'running'], ParameterType::STRING)
			->order([
				'CASE WHEN ' . $this->database->quoteName('j.state') . ' = ' . $this->database->quote('running') . ' THEN 0 ELSE 1 END ASC',
				$this->database->quoteName('j.priority') . ' DESC',
				$this->database->quoteName('j.created') . ' ASC',
				$this->database->quoteName('j.id') . ' ASC',
			]);
		$jobs = $this->database->setQuery($query)->loadAssocList() ?: [];
		$prefix = 'generate_analysis_';

		foreach ($jobs as &$job)
		{
			$jobType = (string) ($job['job_type'] ?? '');
			$job['analysis_type'] = str_starts_with($jobType, $prefix)
				? substr($jobType, strlen($prefix))
				: '';
		}

		unset($job);

		return $jobs;
	}

	/**
	 * @brief Return status and queue counts for one denormalised analysis type.
	 *
	 * @param string $analysisType Stable analysis type.
	 * @param string $statusField Clip status column.
	 *
	 * @return array<string, int> Summary counts.
	 */
	private function getAnalysisSummary(string $analysisType, string $statusField): array
	{
		$statusColumn = $this->database->quoteName($statusField);
		$query = $this->database->getQuery(true)
			->select([
				"SUM(CASE WHEN {$statusColumn} = 'available' THEN 1 ELSE 0 END) AS available_count",
				"SUM(CASE WHEN {$statusColumn} = 'missing' THEN 1 ELSE 0 END) AS missing_count",
				"SUM(CASE WHEN {$statusColumn} = 'pending' THEN 1 ELSE 0 END) AS pending_count",
				"SUM(CASE WHEN {$statusColumn} = 'failed' THEN 1 ELSE 0 END) AS failed_count",
				"SUM(CASE WHEN {$statusColumn} = 'stale' THEN 1 ELSE 0 END) AS stale_count",
			])
			->from($this->database->quoteName('#__audioarchive_clips'));
		$row = (array) ($this->database->setQuery($query)->loadAssoc() ?: []);
		$jobType = $this->jobType($analysisType);
		$query = $this->database->getQuery(true)
			->select('COUNT(*)')
			->from($this->database->quoteName('#__audioarchive_jobs'))
			->where($this->database->quoteName('job_type') . ' = :jobType')
			->where($this->database->quoteName('state') . ' = ' . $this->database->quote('pending'))
			->bind(':jobType', $jobType, ParameterType::STRING);
		$queued = (int) $this->database->setQuery($query)->loadResult();

		$query = $this->database->getQuery(true)
			->select('COALESCE(SUM(' . $this->database->quoteName('file_size') . '), 0)')
			->from($this->database->quoteName('#__audioarchive_analyses'))
			->where($this->database->quoteName('analysis_type') . ' = :analysisType')
			->where($this->database->quoteName('storage_key') . ' <> ' . $this->database->quote(''))
			->bind(':analysisType', $analysisType, ParameterType::STRING);
		$diskUsage = (int) $this->database->setQuery($query)->loadResult();

		return [
			'available' => (int) ($row['available_count'] ?? 0),
			'missing' => (int) ($row['missing_count'] ?? 0),
			'pending' => (int) ($row['pending_count'] ?? 0),
			'failed' => (int) ($row['failed_count'] ?? 0),
			'stale' => (int) ($row['stale_count'] ?? 0),
			'queued' => $queued,
			'disk_usage' => $diskUsage,
		];
	}

	/**
	 * @brief Cancel active jobs for one analysis type while retaining their history rows.
	 *
	 * @param string $analysisType Stable analysis type.
	 *
	 * @return int Number of cancelled jobs.
	 */
	public function cancelActive(string $analysisType): int
	{
		$analysisType = strtolower(trim($analysisType));

		if (!in_array($analysisType, ['waveform', 'spectrogram', 'frequency_profile', 'preview'], true))
		{
			throw new \InvalidArgumentException(Text::_('COM_AUDIOARCHIVE_ANALYSIS_ERROR_UNSUPPORTED_BULK_TYPE'));
		}

		$jobType = $this->jobType($analysisType);
		$cancelled = 'cancelled';
		$finished = Factory::getDate()->toSql();
		$message = Text::_('COM_AUDIOARCHIVE_ANALYSIS_JOB_CANCELLED_DATA_DELETED');
		$query = $this->database->getQuery(true)
			->update($this->database->quoteName('#__audioarchive_jobs'))
			->set($this->database->quoteName('state') . ' = :cancelled')
			->set($this->database->quoteName('last_error') . ' = :message')
			->set($this->database->quoteName('finished') . ' = :finished')
			->set($this->database->quoteName('locked_by') . ' = ' . $this->database->quote(''))
			->set($this->database->quoteName('locked_until') . ' = NULL')
			->where($this->database->quoteName('job_type') . ' = :jobType')
			->whereIn($this->database->quoteName('state'), ['pending', 'running'], ParameterType::STRING)
			->bind(':cancelled', $cancelled, ParameterType::STRING)
			->bind(':message', $message, ParameterType::STRING)
			->bind(':finished', $finished, ParameterType::STRING)
			->bind(':jobType', $jobType, ParameterType::STRING);
		$this->database->setQuery($query)->execute();

		return $this->database->getAffectedRows();
	}

	/**
	 * @brief Process the next pending analysis job.
	 *
	 * @return array<string, mixed> Processing result.
	 */
	public function processNext(): array
	{
		return $this->processNextJob(null);
	}

	/**
	 * @brief Process the next pending analysis job for one clip.
	 *
	 * @param int $clipId Clip identifier.
	 *
	 * @return array<string, mixed> Processing result.
	 */
	public function processNextForClip(int $clipId): array
	{
		if ($clipId <= 0)
		{
			return [
				'processed' => false,
				'success' => true,
				'remaining' => 0,
			];
		}

		return $this->processNextJob($clipId);
	}

	/** @brief Process only the exact analysis jobs captured for an authenticated frontend upload. */
	public function processGrantedForClip(int $clipId, array $jobIds): array
	{
		$ids = array_values(array_filter(array_unique(array_map('intval', $jobIds)), static fn(int $id): bool => $id > 0));
		if ($clipId <= 0 || $ids === [])
		{
			return ['processed' => false, 'success' => true, 'remaining' => 0];
		}
		$this->permittedJobIds = $ids;
		try
		{
			return $this->processNextJob($clipId);
		}
		finally
		{
			$this->permittedJobIds = null;
		}
	}

	/** @brief Apply an exact job scope, keeping recovery and counts inside the upload grant too. */
	private function scopeJobs(object $query, ?int $clipId, string $alias = ''): void
	{
		if ($clipId !== null)
		{
			$query->where($this->database->quoteName($alias . 'clip_id') . ' = ' . $clipId);
		}
		if ($this->permittedJobIds !== null)
		{
			$query->where($this->database->quoteName($alias . 'id') . ' IN (' . implode(',', $this->permittedJobIds) . ')');
		}
	}

	/**
	 * @brief Claim and process the next pending analysis job in a requested scope.
	 *
	 * @param int|null $clipId Optional clip restriction.
	 *
	 * @return array<string, mixed> Processing result.
	 */
	private function processNextJob(?int $clipId): array
	{
		$this->releaseExpiredJobs($clipId);
		$job = $this->claimNextJob($clipId);

		if ($job === null)
		{
			return [
				'processed' => false,
				'success' => true,
				'remaining' => $this->countPending($clipId),
			];
		}

		$payload = json_decode((string) $job->payload, true);
		$payload = is_array($payload) ? $payload : [];
		$analysisType = $this->analysisTypeFromJob($job, $payload);
		$options = is_array($payload['options'] ?? null) ? $payload['options'] : [];
		$success = false;
		$message = '';

		try
		{
			$previews = new Mp3PreviewService($this->database, $this->params);
            if ($analysisType === 'remove_original' || $analysisType === 'remove_preview')
            {
                $sourceKey = (string) ($options['source_key'] ?? '');
                $done = $analysisType === 'remove_original'
                    ? $previews->retireIfReady((int) $job->clip_id, $sourceKey, (string) ($options['source_hash'] ?? ''))
                    : $previews->removeDuplicate((int) $job->clip_id, $sourceKey, (string) ($options['preview_key'] ?? ''));
                if (!$done)
                {
                    throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_FILES_SKIPPED'));
                }
            }
            elseif ($analysisType === 'preview')
            {
                $previews->generate((int) $job->clip_id);
            }
            else
            {
                $result = (new AnalysisManagerService($this->database, $this->params, $this->user))
				->generate($analysisType, (int) $job->clip_id, $options);
            }
			$success = true;
			$message = match ($analysisType)
			{
				'remove_original', 'remove_preview' => Text::_('COM_AUDIOARCHIVE_FILES_REMOVED'),
                'preview' => Text::_('COM_AUDIOARCHIVE_MP3_READY'),
				'waveform' => Text::sprintf(
					'COM_AUDIOARCHIVE_WAVEFORM_JOB_SUCCESS',
					(int) ($result->parameters['point_count'] ?? 0)
				),
				'spectrogram' => Text::sprintf(
					'COM_AUDIOARCHIVE_SPECTROGRAM_JOB_SUCCESS',
					(int) ($result->parameters['width'] ?? 0),
					(int) ($result->parameters['height'] ?? 0)
				),
				'frequency_profile' => Text::sprintf(
					'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_JOB_SUCCESS',
					(int) ($result->parameters['bin_count'] ?? 0)
				),
				default => Text::sprintf('COM_AUDIOARCHIVE_ANALYSIS_JOB_SUCCESS', $analysisType),
			};
			try
            {
                $previews->retireIfReady((int) $job->clip_id);
            }
            catch (\Throwable $retirementError)
            {
                $success = false;
                $message = $retirementError->getMessage();
            }
            $this->finishJob((int) $job->id, $success ? 'completed' : 'failed', $success ? '' : $message);
		}
		catch (\Throwable $exception)
		{
			$message = $exception->getMessage();

			if (preg_match('/^[a-z0-9][a-z0-9_-]{0,31}$/', $analysisType))
			{
				try
				{
					$this->markJobFailed((int) $job->clip_id, $analysisType, $message, $options);
				}
				catch (\Throwable)
				{
					// Preserve the original generation failure as the job result.
				}
			}

			$this->finishJob((int) $job->id, 'failed', $message);
		}

		return [
			'processed' => true,
			'success' => $success,
			'job_id' => (int) $job->id,
			'clip_id' => (int) $job->clip_id,
			'clip_title' => (string) ($job->clip_title ?? ''),
			'message' => $message,
			'remaining' => $this->countPending($clipId),
		];
	}

	/**
	 * @brief Queue one generic analysis job.
	 *
	 * @param string $analysisType Analysis type.
	 * @param int $clipId Clip identifier.
	 * @param array<string, mixed> $options Generator options.
	 * @param int $priority Priority.
	 *
	 * @return bool True when inserted.
	 */
	private function queue(string $analysisType, int $clipId, array $options = [], int $priority = 0): bool
	{
		if ($clipId <= 0)
		{
			return false;
		}

		if (
			($analysisType === 'preview' && !(int) $this->params->get('enable_mp3_preview', 0))
            || ($analysisType === 'waveform' && (int) $this->params->get('enable_waveform_generation', 1) !== 1)
			|| ($analysisType === 'spectrogram' && (int) $this->params->get('enable_spectrogram_generation', 1) !== 1)
			|| ($analysisType === 'frequency_profile' && (int) $this->params->get('enable_frequency_profile_generation', 1) !== 1)
		)
		{
			return false;
		}

		$jobType = $this->jobType($analysisType);
		$query = $this->database->getQuery(true)
			->select('COUNT(*)')
			->from($this->database->quoteName('#__audioarchive_jobs'))
			->where($this->database->quoteName('clip_id') . ' = :clipId')
			->where($this->database->quoteName('job_type') . ' = :jobType')
			->whereIn($this->database->quoteName('state'), ['pending', 'running'], ParameterType::STRING)
			->bind(':clipId', $clipId, ParameterType::INTEGER)
			->bind(':jobType', $jobType, ParameterType::STRING);

		if ((int) $this->database->setQuery($query)->loadResult() > 0)
		{
			return false;
		}

		$maximumAttempts = max(1, min(20, (int) $this->params->get('maximum_attempts', 3)));
		$row = (object) [
			'clip_id' => $clipId,
			'job_type' => $jobType,
			'state' => 'pending',
			'priority' => $priority,
			'attempts' => 0,
			'maximum_attempts' => $maximumAttempts,
			'payload' => json_encode(
				[
					'analysis_type' => $analysisType,
					'options' => $options,
				],
				JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR
			),
			'last_error' => '',
			'created' => Factory::getDate()->toSql(),
			'started' => null,
			'finished' => null,
			'locked_by' => '',
			'locked_until' => null,
		];
		$this->database->transactionStart(true);

		try
		{
			$this->database->insertObject('#__audioarchive_jobs', $row, 'id');
			if ($analysisType === 'preview')
            {
                $this->database->setQuery("UPDATE #__audioarchive_clips SET preview_status='pending' WHERE preview_status <> 'available' AND id=" . $clipId)->execute();
            }
            elseif (!in_array($analysisType, ['remove_original', 'remove_preview'], true))
            {
                $this->repository->markPending($clipId, $analysisType, $options);
            }
			$this->database->transactionCommit(true);
		}
		catch (\Throwable $exception)
		{
			$this->database->transactionRollback(true);
			throw $exception;
		}

		return true;
	}

	/**
	 * @brief Recover analysis jobs left running after an interrupted request.
	 *
	 * @return void
	 */
	private function releaseExpiredJobs(?int $clipId = null): void
	{
		$now = Factory::getDate()->toSql();
		$pending = 'pending';
		$running = 'running';
		$retryMessage = Text::_('COM_AUDIOARCHIVE_ANALYSIS_JOB_INTERRUPTED_RETRY');
		$query = $this->database->getQuery(true)
			->update($this->database->quoteName('#__audioarchive_jobs'))
			->set($this->database->quoteName('state') . ' = :pending')
			->set($this->database->quoteName('last_error') . ' = :retryMessage')
			->set($this->database->quoteName('locked_by') . ' = ' . $this->database->quote(''))
			->set($this->database->quoteName('locked_until') . ' = NULL')
			->where($this->database->quoteName('state') . ' = :running')
			->where($this->database->quoteName('job_type') . ' LIKE ' . $this->database->quote('generate_analysis_%'))
			->where($this->database->quoteName('locked_until') . ' IS NOT NULL')
			->where($this->database->quoteName('locked_until') . ' < :now')
			->where($this->database->quoteName('attempts') . ' < ' . $this->database->quoteName('maximum_attempts'))
			->bind(':pending', $pending, ParameterType::STRING)
			->bind(':retryMessage', $retryMessage, ParameterType::STRING)
			->bind(':running', $running, ParameterType::STRING)
			->bind(':now', $now, ParameterType::STRING);
		$this->scopeJobs($query, $clipId);
		$this->database->setQuery($query)->execute();

		$failed = 'failed';
		$failureMessage = Text::_('COM_AUDIOARCHIVE_ANALYSIS_JOB_INTERRUPTED_FAILED');
		$query = $this->database->getQuery(true)
			->select([
				$this->database->quoteName('clip_id'),
				$this->database->quoteName('payload'),
				$this->database->quoteName('job_type'),
			])
			->from($this->database->quoteName('#__audioarchive_jobs'))
			->where($this->database->quoteName('state') . ' = :running')
			->where($this->database->quoteName('job_type') . ' LIKE ' . $this->database->quote('generate_analysis_%'))
			->where($this->database->quoteName('locked_until') . ' IS NOT NULL')
			->where($this->database->quoteName('locked_until') . ' < :now')
			->where($this->database->quoteName('attempts') . ' >= ' . $this->database->quoteName('maximum_attempts'))
			->bind(':running', $running, ParameterType::STRING)
			->bind(':now', $now, ParameterType::STRING);
		$this->scopeJobs($query, $clipId);
		$exhaustedJobs = $this->database->setQuery($query)->loadObjectList() ?: [];

		foreach ($exhaustedJobs as $exhaustedJob)
		{
			$payload = json_decode((string) ($exhaustedJob->payload ?? ''), true);
			$payload = is_array($payload) ? $payload : [];
			$analysisType = $this->analysisTypeFromJob($exhaustedJob, $payload);

			if ($analysisType !== '' && (int) ($exhaustedJob->clip_id ?? 0) > 0)
			{
				$this->markJobFailed(
					(int) $exhaustedJob->clip_id,
					$analysisType,
					$failureMessage
				);
			}
		}

		$query = $this->database->getQuery(true)
			->update($this->database->quoteName('#__audioarchive_jobs'))
			->set($this->database->quoteName('state') . ' = :failed')
			->set($this->database->quoteName('last_error') . ' = :failureMessage')
			->set($this->database->quoteName('finished') . ' = :finished')
			->set($this->database->quoteName('locked_by') . ' = ' . $this->database->quote(''))
			->set($this->database->quoteName('locked_until') . ' = NULL')
			->where($this->database->quoteName('state') . ' = :running')
			->where($this->database->quoteName('job_type') . ' LIKE ' . $this->database->quote('generate_analysis_%'))
			->where($this->database->quoteName('locked_until') . ' IS NOT NULL')
			->where($this->database->quoteName('locked_until') . ' < :now')
			->where($this->database->quoteName('attempts') . ' >= ' . $this->database->quoteName('maximum_attempts'))
			->bind(':failed', $failed, ParameterType::STRING)
			->bind(':failureMessage', $failureMessage, ParameterType::STRING)
			->bind(':finished', $now, ParameterType::STRING)
			->bind(':running', $running, ParameterType::STRING)
			->bind(':now', $now, ParameterType::STRING);
		$this->scopeJobs($query, $clipId);
		$this->database->setQuery($query)->execute();
	}

	/**
	 * @brief Atomically claim the next pending analysis job.
	 *
	 * @param int|null $clipId Optional clip restriction.
	 *
	 * @return object|null Claimed job.
	 */
	private function claimNextJob(?int $clipId = null): ?object
	{
		$this->database->transactionStart();

		try
		{
			$query = $this->database->getQuery(true)
				->select([
					$this->database->quoteName('j') . '.*',
					$this->database->quoteName('a.title', 'clip_title'),
				])
				->from($this->database->quoteName('#__audioarchive_jobs', 'j'))
				->leftJoin(
					$this->database->quoteName('#__audioarchive_clips', 'a')
					. ' ON ' . $this->database->quoteName('a.id') . ' = ' . $this->database->quoteName('j.clip_id')
				)
				->where($this->database->quoteName('j.state') . ' = ' . $this->database->quote('pending'))
				->where($this->database->quoteName('j.job_type') . ' LIKE ' . $this->database->quote('generate_analysis_%'))
				->where($this->database->quoteName('j.attempts') . ' < ' . $this->database->quoteName('j.maximum_attempts'))
				->order([
					$this->database->quoteName('j.priority') . ' DESC',
					$this->database->quoteName('j.created') . ' ASC',
					$this->database->quoteName('j.id') . ' ASC',
				]);

			if ($clipId !== null)
			{
				$query
					->where($this->database->quoteName('j.clip_id') . ' = :clipId')
					->bind(':clipId', $clipId, ParameterType::INTEGER);
			}

			$this->scopeJobs($query, $clipId, 'j.');
			$job = $this->database->setQuery($query, 0, 1)->loadObject();

			if (!is_object($job))
			{
				$this->database->transactionCommit();
				return null;
			}

			$running = 'running';
			$started = Factory::getDate()->toSql();
			$lockSeconds = max(60, min(7200, (int) $this->params->get('process_timeout', 120) + 60));
			$lockedUntil = Factory::getDate('+' . $lockSeconds . ' seconds')->toSql();
			$lockId = bin2hex(random_bytes(16));
			$jobId = (int) $job->id;
			$query = $this->database->getQuery(true)
				->update($this->database->quoteName('#__audioarchive_jobs'))
				->set($this->database->quoteName('state') . ' = :state')
				->set($this->database->quoteName('attempts') . ' = ' . $this->database->quoteName('attempts') . ' + 1')
				->set($this->database->quoteName('started') . ' = :started')
				->set($this->database->quoteName('locked_by') . ' = :lockedBy')
				->set($this->database->quoteName('locked_until') . ' = :lockedUntil')
				->where($this->database->quoteName('id') . ' = :id')
				->where($this->database->quoteName('state') . ' = ' . $this->database->quote('pending'))
				->bind(':state', $running, ParameterType::STRING)
				->bind(':started', $started, ParameterType::STRING)
				->bind(':lockedBy', $lockId, ParameterType::STRING)
				->bind(':lockedUntil', $lockedUntil, ParameterType::STRING)
				->bind(':id', $jobId, ParameterType::INTEGER);
			$this->database->setQuery($query)->execute();

			if ($this->database->getAffectedRows() !== 1)
			{
				$this->database->transactionRollback();
				return null;
			}

			$this->database->transactionCommit();
			$job->attempts = (int) $job->attempts + 1;

			return $job;
		}
		catch (\Throwable $exception)
		{
			$this->database->transactionRollback();
			throw $exception;
		}
	}

    /** @brief Update the catalogue state for a failed render or analysis job. */
    private function markJobFailed(int $clipId, string $type, string $message, array $options = []): void
    {
        if (in_array($type, ['remove_original', 'remove_preview'], true)) return;
        if ($type === 'preview')
        {
            $this->database->setQuery("UPDATE #__audioarchive_clips SET preview_status='failed' WHERE preview_status <> 'available' AND id=" . $clipId)->execute();
            return;
        }
        $this->repository->markFailed($clipId, $type, $message, $options);
    }

	/**
	 * @brief Mark one claimed job finished.
	 *
	 * @param int $jobId Job identifier.
	 * @param string $state completed or failed.
	 * @param string $error Error message.
	 *
	 * @return void
	 */
	private function finishJob(int $jobId, string $state, string $error): void
	{
		$finished = Factory::getDate()->toSql();
		$error = mb_substr(trim($error), 0, 4000);
		$query = $this->database->getQuery(true)
			->update($this->database->quoteName('#__audioarchive_jobs'))
			->set($this->database->quoteName('state') . ' = :state')
			->set($this->database->quoteName('last_error') . ' = :error')
			->set($this->database->quoteName('finished') . ' = :finished')
			->set($this->database->quoteName('locked_by') . ' = ' . $this->database->quote(''))
			->set($this->database->quoteName('locked_until') . ' = NULL')
			->where($this->database->quoteName('id') . ' = :id')
			->bind(':state', $state, ParameterType::STRING)
			->bind(':error', $error, ParameterType::STRING)
			->bind(':finished', $finished, ParameterType::STRING)
			->bind(':id', $jobId, ParameterType::INTEGER);
		$this->database->setQuery($query)->execute();
	}

	/**
	 * @brief Count pending analysis jobs.
	 *
	 * @param int|null $clipId Optional clip restriction.
	 *
	 * @return int Pending jobs.
	 */
	private function countPending(?int $clipId = null): int
	{
		$query = $this->database->getQuery(true)
			->select('COUNT(*)')
			->from($this->database->quoteName('#__audioarchive_jobs'))
			->where($this->database->quoteName('state') . ' = ' . $this->database->quote('pending'))
			->where($this->database->quoteName('job_type') . ' LIKE ' . $this->database->quote('generate_analysis_%'));

		if ($clipId !== null)
		{
			$query
				->where($this->database->quoteName('clip_id') . ' = :clipId')
				->bind(':clipId', $clipId, ParameterType::INTEGER);
		}

		$this->scopeJobs($query, $clipId);
		return (int) $this->database->setQuery($query)->loadResult();
	}

	/**
	 * @brief Resolve an analysis type from a job payload or its stable job type.
	 *
	 * @param object $job Job record.
	 * @param array<string, mixed> $payload Decoded job payload.
	 *
	 * @return string Valid analysis type or an empty string.
	 */
	private function analysisTypeFromJob(object $job, array $payload): string
	{
		$analysisType = strtolower(trim((string) ($payload['analysis_type'] ?? '')));
		$prefix = 'generate_analysis_';

		if ($analysisType === '' && str_starts_with((string) ($job->job_type ?? ''), $prefix))
		{
			$analysisType = substr((string) $job->job_type, strlen($prefix));
		}

		return preg_match('/^[a-z0-9][a-z0-9_-]{0,31}$/', $analysisType)
			? $analysisType
			: '';
	}

	/**
	 * @brief Build a stable generic analysis job type.
	 *
	 * @param string $analysisType Analysis type.
	 *
	 * @return string Job type.
	 */
	private function jobType(string $analysisType): string
	{
		return 'generate_analysis_' . strtolower(trim($analysisType));
	}
}
