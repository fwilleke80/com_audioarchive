<?php

namespace Punga\Component\Audioarchive\Administrator\Model;

use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Factory;
use Joomla\CMS\Language\Text;
use Joomla\CMS\MVC\Model\BaseDatabaseModel;
use Joomla\Database\ParameterType;
use Punga\Component\Audioarchive\Administrator\Service\Analysis\AnalysisJobService;
use Punga\Component\Audioarchive\Administrator\Service\ArchiveImportService;
use Punga\Component\Audioarchive\Administrator\Service\IntegrityService;
use Punga\Component\Audioarchive\Administrator\Service\ManagedStorageService;
use Punga\Component\Audioarchive\Administrator\Service\MediaMaintenanceService;

\defined('_JEXEC') or die;

/**
 * @brief Model for archive integrity reporting and media maintenance.
 */
class MaintenanceModel extends BaseDatabaseModel
{
	/**
	 * @brief Build the maintenance page report without automatic filesystem scans.
	 *
	 * Expensive integrity, codec, and stale-file checks run only when selected
	 * explicitly through the maintenance page.
	 *
	 * @return array<string, mixed> Current maintenance data.
	 */
	public function getReport(): array
	{
		$params = ComponentHelper::getParams('com_audioarchive');
		$application = Factory::getApplication();
		$check = strtolower($application->getInput()->getCmd('check', ''));
		$codecFilter = (string) $application->getInput()->getString('codec', '');

		if ($codecFilter !== '')
		{
			$check = 'codecs';
		}

		if (!in_array($check, ['', 'integrity', 'codecs', 'stale'], true))
		{
			$check = '';
		}

		$analysisJobs = new AnalysisJobService(
			$this->getDatabase(),
			$params,
			$application->getIdentity()
		);
		$archiveImport = new ArchiveImportService(
			$this->getDatabase(),
			$params,
			$application->getIdentity()
		);
		$stagedInspection = $application->getSession()->get('com_audioarchive.restore_inspection', []);
		$report = [
			'checked_section' => $check,
			'checked_at' => '',
			'summary' => $this->getBasicSummary(),
			'issues' => [],
			'actionable_clips' => [],
			'codec_inventory' => [],
			'codec_filter' => $codecFilter,
			'codec_clips' => [],
			'stale_items' => [],
			 'audio_files' => $this->getDatabase()->setQuery("SELECT SUM(file_role='original' AND preview_quality < 0) AS originals, SUM(file_role='preview' AND preview_quality >= 0) AS previews, SUM(file_role='original' AND preview_quality >= 0) AS sole_mp3 FROM #__audioarchive_files WHERE is_available=1")->loadObject(),
			'waveforms' => $analysisJobs->getWaveformSummary(),
			'spectrograms' => $analysisJobs->getSpectrogramSummary(),
			'frequency_profiles' => $analysisJobs->getFrequencyProfileSummary(),
			'analysis_queue' => $analysisJobs->getQueuedJobs(),
			'archive_zip_supported' => ArchiveImportService::isSupported(),
			'archive_inbox_files' => ArchiveImportService::isSupported() ? $archiveImport->listInboxArchives() : [],
			'archive_inspection' => is_array($stagedInspection) ? $stagedInspection : [],
		];

		if ($check === 'integrity')
		{
			$integrityReport = (new IntegrityService($this->getDatabase(), $params))->run();
			$report = array_replace($report, $integrityReport);
			$report['checked_section'] = 'integrity';
		}
		elseif ($check === 'codecs')
		{
			$media = new MediaMaintenanceService($this->getDatabase(), $params);
			$report['codec_inventory'] = $media->getCodecInventory();
			$report['codec_clips'] = $media->getClipsByCodec($codecFilter);
			$report['checked_at'] = Factory::getDate()->format('Y-m-d H:i:s');
		}
		elseif ($check === 'stale')
		{
			$staleItems = (new MediaMaintenanceService($this->getDatabase(), $params))->getStaleItems();
			$report['stale_items'] = $staleItems;
			$report['summary']['stale_files'] = count($staleItems);
			$report['checked_at'] = Factory::getDate()->format('Y-m-d H:i:s');
		}

		return $report;
	}

	/**
	 * @brief Generate a complete integrity report for explicit export requests.
	 *
	 * @return array<string, mixed> Complete integrity report.
	 */
	public function getIntegrityReport(): array
	{
		return (new IntegrityService(
			$this->getDatabase(),
			ComponentHelper::getParams('com_audioarchive')
		))->run();
	}

	/**
	 * @brief Queue preview jobs for one status group or every eligible clip.
	 *
	 * @param string $mode Missing, stale, failed, or all.
	 *
	 * @return int Number of newly queued jobs.
	 */
	public function queuePreviews(string $mode): int
    {
        return $this->queueAnalysis('preview', $mode);
    }


    /**
     * @brief Cancel matching pending jobs and reconcile their queue status atomically.
     * @param string $scope Job type, MP3 originals only, selected rows, or the whole queue.
     * @param array $ids Selected job identifiers.
     * @return int Number of cancelled jobs.
     */
    public function clearPendingJobs(string $scope, array $ids): int
    {
        $db = $this->getDatabase();
        $types = ['preview', 'waveform', 'spectrogram', 'frequency_profile', 'remove_original', 'remove_preview'];
        $wanted = in_array($scope, ['selected', 'all'], true) ? $types : [$scope === 'mp3_sources' ? 'preview' : $scope];
        if (array_diff($wanted, $types)) throw new \InvalidArgumentException(Text::_('JERROR_INVALID_REQUEST'));

        $filter = '';
        if ($scope === 'selected')
        {
            $ids = array_filter(array_map('intval', $ids), static fn(int $id): bool => $id > 0);
            if (!$ids) return 0;
            $filter = ' AND j.id IN (' . implode(',', $ids) . ')';
        }
        elseif ($scope === 'mp3_sources')
        {
            $filter = " AND EXISTS (SELECT 1 FROM #__audioarchive_files f WHERE f.clip_id=j.clip_id
                AND f.file_role='original' AND f.is_available=1 AND f.preview_quality < 0 AND LOWER(f.file_extension)='mp3')";
        }

        $count = 0;
        $db->transactionStart();
        try
        {
            foreach ($wanted as $type)
            {
                $jobType = $db->quote('generate_analysis_' . $type);
                $jobs = $db->setQuery("SELECT j.id, j.clip_id FROM #__audioarchive_jobs j
                    WHERE j.state='pending' AND j.job_type=$jobType $filter ORDER BY j.id FOR UPDATE")->loadObjectList();
                foreach (array_chunk($jobs, 500) as $batch)
                {
                    $jobIds = implode(',', array_map('intval', array_column($batch, 'id')));
                    $clips = implode(',', array_map('intval', array_column($batch, 'clip_id')));
                    $db->setQuery("DELETE FROM #__audioarchive_jobs WHERE state='pending' AND id IN ($jobIds)")->execute();
                    $count += $db->getAffectedRows();
                    if (in_array($type, ['remove_original', 'remove_preview'], true)) continue;
                    $available = "NOT EXISTS (SELECT 1 FROM #__audioarchive_jobs j WHERE j.clip_id=c.id
                        AND j.job_type=$jobType AND j.state IN ('pending','running'))";
                    if ($type === 'preview')
                    {
                        $db->setQuery("UPDATE #__audioarchive_clips c SET preview_status=CASE WHEN EXISTS
                            (SELECT 1 FROM #__audioarchive_files f WHERE f.clip_id=c.id AND f.file_role='preview')
                            THEN 'stale' ELSE 'missing' END WHERE c.id IN ($clips) AND preview_status='pending' AND $available")->execute();
                        continue;
                    }
                    $analysis = $db->quote($type);
                    $column = $db->quoteName($type . '_status');
                    $db->setQuery("UPDATE #__audioarchive_analyses a JOIN #__audioarchive_clips c ON c.id=a.clip_id
                        SET a.status=CASE WHEN a.storage_key <> '' THEN 'stale' ELSE 'missing' END
                        WHERE c.id IN ($clips) AND a.analysis_type=$analysis AND a.status='pending' AND $available")->execute();
                    $db->setQuery("UPDATE #__audioarchive_clips c LEFT JOIN #__audioarchive_analyses a
                        ON a.clip_id=c.id AND a.analysis_type=$analysis SET c.$column=COALESCE(a.status,'missing')
                        WHERE c.id IN ($clips) AND c.$column='pending' AND $available")->execute();
                }
            }
            $db->transactionCommit();
            return $count;
        }
        catch (\Throwable $error)
        {
            $db->transactionRollback();
            throw $error;
        }
    }

    /** @brief Queue waveform jobs. */
    public function queueWaveforms(string $mode): int
	{
		return $this->queueAnalysis('waveform', $mode);
	}

	/**
	 * @brief Queue spectrogram jobs for one status group or every eligible clip.
	 *
	 * @param string $mode Missing, stale, failed, or all.
	 *
	 * @return int Number of newly queued jobs.
	 */
	public function queueSpectrograms(string $mode): int
	{
		return $this->queueAnalysis('spectrogram', $mode);
	}

	/**
	 * @brief Queue frequency-profile jobs for one status group or every eligible clip.
	 *
	 * @param string $mode Missing, stale, failed, or all.
	 *
	 * @return int Number of newly queued jobs.
	 */
	public function queueFrequencyProfiles(string $mode): int
	{
		return $this->queueAnalysis('frequency_profile', $mode);
	}

	/**
	 * @brief Process the next pending analysis job.
	 *
	 * @return array<string, mixed> Processing result.
	 */
	public function processNextAnalysisJob(): array
	{
		$service = new AnalysisJobService(
			$this->getDatabase(),
			ComponentHelper::getParams('com_audioarchive'),
			Factory::getApplication()->getIdentity()
		);

		return $service->processNext();
	}

	/**
	 * @brief Delete all generated data for one supported analysis type.
	 *
	 * Completed and failed job rows remain as history. Pending and running jobs
	 * are retained but marked cancelled.
	 *
	 * @param string $analysisType Waveform, spectrogram, or frequency profile.
	 *
	 * @return array{records:int,cancelled:int,deleted:int,bytes:int,failed:int} Deletion summary.
	 */
	public function deleteAllAnalysis(string $analysisType): array
	{
		$analysisType = strtolower(trim($analysisType));

		if (!in_array($analysisType, ['waveform', 'spectrogram', 'frequency_profile'], true))
		{
			throw new \InvalidArgumentException(Text::_('COM_AUDIOARCHIVE_ANALYSIS_ERROR_UNSUPPORTED_BULK_TYPE'));
		}

		$database = $this->getDatabase();
		$params = ComponentHelper::getParams('com_audioarchive');
		$statusField = match ($analysisType)
		{
			'waveform' => 'waveform_status',
			'spectrogram' => 'spectrogram_status',
			'frequency_profile' => 'frequency_profile_status',
		};
		$query = $database->getQuery(true)
			->select('COUNT(*)')
			->from($database->quoteName('#__audioarchive_analyses'))
			->where($database->quoteName('analysis_type') . ' = :analysisType')
			->bind(':analysisType', $analysisType, ParameterType::STRING);
		$records = (int) $database->setQuery($query)->loadResult();
		$jobs = new AnalysisJobService($database, $params, Factory::getApplication()->getIdentity());
		$database->transactionStart();

		try
		{
			$cancelled = $jobs->cancelActive($analysisType);
			$query = $database->getQuery(true)
				->delete($database->quoteName('#__audioarchive_analyses'))
				->where($database->quoteName('analysis_type') . ' = :analysisType')
				->bind(':analysisType', $analysisType, ParameterType::STRING);
			$database->setQuery($query)->execute();

			if ($analysisType === 'waveform')
			{
				$database->setQuery(
					$database->getQuery(true)->delete($database->quoteName('#__audioarchive_waveforms'))
				)->execute();
			}

			$query = $database->getQuery(true)
				->update($database->quoteName('#__audioarchive_clips'))
				->set($database->quoteName($statusField) . ' = ' . $database->quote('missing'));
			$database->setQuery($query)->execute();
			$database->transactionCommit();
		}
		catch (\Throwable $exception)
		{
			$database->transactionRollback();
			throw $exception;
		}

		$files = (new ManagedStorageService($params))->deleteAnalysisTypeFiles($analysisType);

		return [
			'records' => $records,
			'cancelled' => $cancelled,
			'deleted' => (int) ($files['deleted'] ?? 0),
			'bytes' => (int) ($files['bytes'] ?? 0),
			'failed' => (int) ($files['failed'] ?? 0),
		];
	}

	/**
	 * @brief Delete selected revalidated stale media items.
	 *
	 * @param string[] $tokens Selected candidate tokens.
	 *
	 * @return array{succeeded:int,failed:int,messages:string[]} Cleanup result.
	 */
	public function deleteStaleItems(array $tokens): array
	{
		$service = new MediaMaintenanceService(
			$this->getDatabase(),
			ComponentHelper::getParams('com_audioarchive')
		);

		return $service->deleteStaleItems($tokens);
	}

	/**
	 * @brief Queue analysis jobs for one status group or every eligible clip.
	 *
	 * @param string $analysisType Analysis type.
	 * @param string $mode Missing, stale, failed, or all.
	 *
	 * @return int Number of newly queued jobs.
	 */
	private function queueAnalysis(string $analysisType, string $mode): int
	{
		$service = new AnalysisJobService(
			$this->getDatabase(),
			ComponentHelper::getParams('com_audioarchive'),
			Factory::getApplication()->getIdentity()
		);

		if ($mode === 'all')
		{
			return $service->queueAll($analysisType);
		}

		$statuses = match ($mode)
		{
			'missing' => $analysisType === 'preview' ? ['missing', 'not_required', 'unavailable', 'failed', 'stale', 'pending'] : ['missing'],
			'stale' => ['stale'],
			'failed' => ['failed'],
			default => [],
		};

		if ($statuses === [])
		{
			throw new \InvalidArgumentException(Text::_('COM_AUDIOARCHIVE_ANALYSIS_ERROR_INVALID_QUEUE_MODE'));
		}

		return $service->queueByStatuses($analysisType, $statuses);
	}

	/**
	 * @brief Return inexpensive database-only summary counts.
	 *
	 * @return array<string, int> Basic summary.
	 */
	private function getBasicSummary(): array
	{
		$database = $this->getDatabase();
		$query = $database->getQuery(true)
			->select('COUNT(*)')
			->from($database->quoteName('#__audioarchive_clips'));
		$clips = (int) $database->setQuery($query)->loadResult();
		$query = $database->getQuery(true)
			->select('COUNT(*)')
			->from($database->quoteName('#__audioarchive_files'))
			->where($database->quoteName('file_role') . ' = ' . $database->quote('original'));
		$originalRecords = (int) $database->setQuery($query)->loadResult();

		return [
			'clips' => $clips,
			'original_records' => $originalRecords,
			'managed_original_files' => 0,
			'errors' => 0,
			'warnings' => 0,
			'issues' => 0,
			'stale_files' => 0,
		];
	}
}
