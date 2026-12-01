<?php

namespace Punga\Component\Audioarchive\Administrator\Controller;

use Joomla\CMS\Factory;
use Joomla\CMS\Language\Text;
use Joomla\CMS\MVC\Controller\BaseController;
use Joomla\CMS\Response\JsonResponse;
use Joomla\CMS\Router\Route;
use Joomla\CMS\Session\Session;
use Punga\Component\Audioarchive\Administrator\Model\ClipModel;
use Punga\Component\Audioarchive\Administrator\Model\ImportModel;

\defined('_JEXEC') or die;

/**
 * @brief Controller for incremental server-directory imports.
 */
class ImportController extends BaseController
{
	/**
	 * @brief Scan the configured import inbox.
	 *
	 * @return void
	 */
	public function scan(): void
	{
		try
		{
			$this->assertRequestAuthorised();
			$recursive = Factory::getApplication()->getInput()->post->getBool('recursive', false);
			/** @var ImportModel $model */
			$model = $this->getModel('Import');
			$files = $model->scanInbox($recursive);

			$this->sendJson(
				['files' => $files, 'count' => count($files)],
				Text::sprintf('COM_AUDIOARCHIVE_IMPORT_SCAN_SUCCESS', count($files)),
				false,
				200
			);
		}
		catch (\Throwable $exception)
		{
			$this->sendException($exception);
		}
	}

	/**
	 * @brief Inspect one discovered inbox file.
	 *
	 * @return void
	 */
	public function inspect(): void
	{
		try
		{
			$this->assertRequestAuthorised();
			$app = Factory::getApplication();
			$relativePath = $app->getInput()->post->getString('path');
			$operationMode = $app->getInput()->post->getCmd('operation_mode', 'import');

			if ($operationMode === 'replace')
			{
				$this->inspectReplacement($relativePath);
			}

			$policyChoice = $app->getInput()->post->getCmd('duplicate_policy', 'component');
			$categoryMode = $app->getInput()->post->getCmd('category_mode', 'selected');
			$baseCategoryId = $app->getInput()->post->getInt('catid', 0);
			$createMissingCategories = $app->getInput()->post->getBool('create_missing_categories', true);
			/** @var ImportModel $model */
			$model = $this->getModel('Import');
			$effectivePolicy = $model->resolveDuplicatePolicy($policyChoice);
			$categoryPlan = $model->planCategory(
				$relativePath,
				$categoryMode,
				$baseCategoryId,
				$createMissingCategories
			);
			$result = $model->prepareInboxFile($relativePath, 'ignore');
			$prepared = $result['prepared'];
			$uploadService = $model->createAudioUploadService();
			$recordingDate = $uploadService->determineRecordingDate($prepared);
			$metadata = (array) ($prepared['metadata'] ?? []);
			$duplicate = is_object($prepared['duplicate'] ?? null)
				? $this->normaliseDuplicate($prepared['duplicate'])
				: null;
			$eligible = (bool) $categoryPlan['eligible']
				&& !($duplicate !== null && $effectivePolicy === 'reject');
			$warnings = array_values(array_filter((array) ($metadata['warnings'] ?? [])));

			if ($duplicate !== null && $effectivePolicy === 'warn')
			{
				$warnings[] = Text::sprintf(
					'COM_AUDIOARCHIVE_WARNING_DUPLICATE_ALLOWED',
					(string) ($duplicate['title'] ?: $duplicate['filename'])
				);
			}

			$this->sendJson(
				[
					'path' => $relativePath,
					'eligible' => $eligible,
					'proposed_title' => $uploadService->generateTitle($prepared),
					'recorded_at' => (string) $recordingDate['date'],
					'recorded_date_source' => (string) $recordingDate['source'],
					'duration_ms' => (int) ($metadata['duration_ms'] ?? 0),
					'duration' => $this->formatDuration((int) ($metadata['duration_ms'] ?? 0)),
					'container' => (string) ($metadata['container_format'] ?? ''),
					'codec' => (string) ($metadata['audio_codec'] ?? ''),
					'mime_type' => (string) ($metadata['mime_type'] ?? ''),
					'checksum' => (string) ($prepared['checksum_sha256'] ?? ''),
					'warnings' => $warnings,
					'duplicate' => $duplicate,
					'duplicate_policy' => $effectivePolicy,
					'category_path' => (string) $categoryPlan['path'],
					'category_missing' => array_values((array) $categoryPlan['missing']),
					'category_will_create' => (bool) $categoryPlan['will_create'],
				],
				$eligible
					? Text::_('COM_AUDIOARCHIVE_IMPORT_INSPECT_SUCCESS')
					: ((string) $categoryPlan['message'] !== ''
						? (string) $categoryPlan['message']
						: Text::_('COM_AUDIOARCHIVE_IMPORT_DUPLICATE_REJECTED')),
				false,
				200
			);
		}
		catch (\Throwable $exception)
		{
			$this->sendException($exception);
		}
	}

	/**
	 * @brief Import one selected inbox file.
	 *
	 * @return void
	 */
	public function importFile(): void
	{
		$app = Factory::getApplication();

		try
		{
			$this->assertRequestAuthorised();
			$user = $app->getIdentity();
			/** @var ImportModel $importModel */
			$importModel = $this->getModel('Import');
			$form = $importModel->getForm([], false);

			if ($form === false)
			{
				throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_ERROR_IMPORT_FORM'), 500);
			}

			$posted = $app->getInput()->post->get('jform', [], 'array');
			$data = $importModel->validate($form, $posted);

			if ($data === false)
			{
				$errors = array_map(
					static fn ($error): string => $error instanceof \Throwable ? $error->getMessage() : (string) $error,
					$importModel->getErrors()
				);
				throw new \RuntimeException(
					$errors !== [] ? implode(' ', $errors) : Text::_('COM_AUDIOARCHIVE_ERROR_IMPORT_METADATA'),
					400
				);
			}

			$relativePath = $app->getInput()->post->getString('path');
			$requestedBaseCategoryId = (int) ($data['catid'] ?? 0);

			if ($requestedBaseCategoryId > 0 && $importModel->getValidCategoryId($requestedBaseCategoryId) <= 0)
			{
				throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_IMPORT_CATEGORY_BASE_INVALID'), 400);
			}

			$categoryResult = $importModel->resolveCategory(
				$relativePath,
				(string) ($data['category_mode'] ?? 'selected'),
				$requestedBaseCategoryId,
				(int) ($data['create_missing_categories'] ?? 1) === 1
			);
			$categoryId = (int) ($categoryResult['category_id'] ?? 0);

			if (!(bool) ($categoryResult['eligible'] ?? false) || $categoryId <= 0)
			{
				throw new \RuntimeException(
					(string) ($categoryResult['message'] ?? Text::_('JLIB_DATABASE_ERROR_CATEGORY_REQUIRED')),
					400
				);
			}

			$categoryAsset = 'com_audioarchive.category.' . $categoryId;

			if (!$user->authorise('core.create', 'com_audioarchive') && !$user->authorise('core.create', $categoryAsset))
			{
				throw new \RuntimeException(Text::_('JERROR_ALERTNOAUTHOR'), 403);
			}

			if (!$user->authorise('core.edit.state', 'com_audioarchive') && !$user->authorise('core.edit.state', $categoryAsset))
			{
				$data['state'] = 0;
			}

			$effectivePolicy = $importModel->resolveDuplicatePolicy((string) ($data['duplicate_policy'] ?? 'component'));
			$preparedResult = $importModel->prepareInboxFile($relativePath, $effectivePolicy);
			$prepared = $preparedResult['prepared'];
			$prepared['retention'] = $app->getInput()->post->getCmd('audio_retention', 'inherit');
			$data['id'] = 0;
			$data['catid'] = $categoryId;
			$data['title'] = '';
			$data['alias'] = '';
			$data['description'] = '';
			$data['language'] = '*';
			$data['recorded_date_source'] = trim((string) ($data['recorded_at'] ?? '')) !== '' ? 'manual' : 'import';
			$data['tags'] = array_values(array_filter(
				(array) ($data['tags'] ?? []),
				static fn ($value): bool => (string) $value !== ''
			));
			unset(
				$data['operation_mode'],
				$data['recursive'],
				$data['duplicate_policy'],
				$data['delete_source'],
				$data['category_mode'],
				$data['create_missing_categories']
			);

			/** @var ClipModel $clipModel */
			$clipModel = $this->getModel('Clip', 'Administrator', ['ignore_request' => true]);

			if (!$clipModel->savePreparedFile($data, $prepared))
			{
				throw new \RuntimeException(
					(string) ($clipModel->getError() ?: Text::_('COM_AUDIOARCHIVE_ERROR_IMPORT_FAILED')),
					400
				);
			}

			$clipId = (int) $clipModel->getState('clip.id');
			$item = $clipModel->getItem($clipId);
			$file = $clipModel->getOriginalFile($clipId);

			if ($clipId <= 0 || !$item || $file === null)
			{
				throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_ERROR_SAVED_CLIP_NOT_FOUND'), 500);
			}

			$sourceDeleted = false;
			$deleteSource = (int) ($posted['delete_source'] ?? 0) === 1;

			if ($deleteSource)
			{
				$sourceDeleted = $importModel->deleteInboxFile($relativePath);

				if (!$sourceDeleted)
				{
					$app->enqueueMessage(Text::_('COM_AUDIOARCHIVE_IMPORT_WARNING_SOURCE_NOT_DELETED'), 'warning');
				}
			}

			$technicalMetadata = json_decode((string) $item->technical_metadata, true);
			$technicalMetadata = is_array($technicalMetadata) ? $technicalMetadata : [];
			$lastPrepared = $clipModel->getLastPreparedUpload();
			$duplicate = is_array($lastPrepared) && is_object($lastPrepared['duplicate'] ?? null)
				? $this->normaliseDuplicate($lastPrepared['duplicate'])
				: null;

			$this->sendJson(
				[
					'clip_id' => $clipId,
					'path' => $relativePath,
					'title' => (string) $item->title,
					'filename' => (string) $item->original_filename,
					'duration_ms' => (int) $file->duration_ms,
					'duration' => $this->formatDuration((int) $file->duration_ms),
					'container' => (string) $file->container_format,
					'codec' => (string) $file->audio_codec,
					'sample_rate' => (int) ($technicalMetadata['sample_rate'] ?? 0),
					'channels' => (int) ($technicalMetadata['channels'] ?? 0),
					'category' => (string) ($categoryResult['path'] ?: $importModel->getCategoryTitle($categoryId)),
					'state' => (int) $item->state,
					'edit_url' => Route::_('index.php?option=com_audioarchive&task=clip.edit&id=' . $clipId, false),
					'messages' => $this->normaliseMessages($app->getMessageQueue(true)),
					'duplicate' => $duplicate,
					'source_deleted' => $sourceDeleted,
				],
				Text::_('COM_AUDIOARCHIVE_IMPORT_SUCCESS'),
				false,
				200
			);
		}
		catch (\Throwable $exception)
		{
			$this->sendException($exception);
		}
	}


	/**
	 * @brief Replace one existing clip original with a uniquely matched inbox file.
	 *
	 * @return void
	 */
	public function replaceFile(): void
	{
		$app = Factory::getApplication();

		try
		{
			$this->assertRequestAuthorised();
			$user = $app->getIdentity();

			if (!$user->authorise('audioarchive.managefiles', 'com_audioarchive'))
			{
				throw new \RuntimeException(Text::_('JERROR_ALERTNOAUTHOR'), 403);
			}

			$relativePath = $app->getInput()->post->getString('path');
			/** @var ImportModel $importModel */
			$importModel = $this->getModel('Import');
			$analysis = $importModel->prepareInboxReplacement($relativePath);
			$matches = (array) ($analysis['matches'] ?? []);

			if (count($matches) !== 1)
			{
				throw new \RuntimeException(
					count($matches) === 0
						? Text::_('COM_AUDIOARCHIVE_REPLACEMENT_NO_MATCH')
						: Text::sprintf('COM_AUDIOARCHIVE_REPLACEMENT_AMBIGUOUS_MATCH', count($matches)),
					400
				);
			}

			if ((bool) ($analysis['identical'] ?? false))
			{
				throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_REPLACEMENT_IDENTICAL'), 400);
			}

			$match = $matches[0];
			$clipId = (int) $match->clip_id;
			$asset = 'com_audioarchive.clip.' . $clipId;

			if (!$user->authorise('core.edit', $asset) && !$user->authorise('core.edit', 'com_audioarchive'))
			{
				throw new \RuntimeException(Text::_('JERROR_ALERTNOAUTHOR'), 403);
			}

			$prepared = $analysis['prepared'] ?? null;

			if (!is_array($prepared))
			{
				throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_REPLACEMENT_NOT_PREPARED'), 400);
			}

			$prepared['retention'] = $app->getInput()->post->getCmd('audio_retention', 'inherit');
			$prepared['retain_previous_original'] = $app->getInput()->post->getBool(
				'retain_previous_original',
				true
			);

			/** @var ClipModel $clipModel */
			$clipModel = $this->getModel('Clip', 'Administrator', ['ignore_request' => true]);
			$result = $clipModel->replacePreparedFile($clipId, $prepared);
			$item = $clipModel->getItem($clipId);
			$file = $clipModel->getOriginalFile($clipId);

			if (!$item || $file === null)
			{
				throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_ERROR_SAVED_CLIP_NOT_FOUND'), 500);
			}

			$sourceDeleted = false;

			if ($app->getInput()->post->getBool('delete_source', false))
			{
				$sourceDeleted = $importModel->deleteInboxFile($relativePath);

				if (!$sourceDeleted)
				{
					$app->enqueueMessage(Text::_('COM_AUDIOARCHIVE_IMPORT_WARNING_SOURCE_NOT_DELETED'), 'warning');
				}
			}

			$warnings = array_values(array_unique(array_filter(array_merge(
				(array) ($prepared['metadata']['warnings'] ?? []),
				(array) ($result['warnings'] ?? [])
			))));
			$currentDuration = (int) ($match->duration_ms ?? 0);
			$newDuration = (int) $file->duration_ms;
			$tolerance = max(2000, (int) round($currentDuration * 0.02));

			if ($currentDuration > 0 && $newDuration > 0 && abs($currentDuration - $newDuration) > $tolerance)
			{
				$warnings[] = Text::sprintf(
					'COM_AUDIOARCHIVE_REPLACEMENT_DURATION_WARNING',
					$this->formatDuration($currentDuration),
					$this->formatDuration($newDuration)
				);
				$warnings = array_values(array_unique($warnings));
			}

			$this->sendJson(
				[
					'clip_id' => $clipId,
					'path' => $relativePath,
					'title' => (string) $item->title,
					'filename' => (string) $item->original_filename,
					'duration_ms' => (int) $file->duration_ms,
					'duration' => $this->formatDuration((int) $file->duration_ms),
					'container' => (string) $file->container_format,
					'codec' => (string) $file->audio_codec,
					'edit_url' => Route::_('index.php?option=com_audioarchive&task=clip.edit&id=' . $clipId, false),
					'source_deleted' => $sourceDeleted,
					'previous_original_retained' => (bool) ($result['previous_original_retained'] ?? false),
					'warnings' => $warnings,
				],
				Text::sprintf('COM_AUDIOARCHIVE_REPLACEMENT_SUCCESS', (string) $item->title),
				false,
				200
			);
		}
		catch (\Throwable $exception)
		{
			$this->sendException($exception);
		}
	}

	/**
	 * @brief Inspect one inbox file for bulk replacement.
	 *
	 * @param string $relativePath Relative inbox path.
	 *
	 * @return never
	 */
	private function inspectReplacement(string $relativePath): never
	{
		/** @var ImportModel $model */
		$model = $this->getModel('Import');
		$analysis = $model->prepareInboxReplacement($relativePath);
		$matches = (array) ($analysis['matches'] ?? []);
		$prepared = is_array($analysis['prepared'] ?? null) ? $analysis['prepared'] : null;
		$metadata = $prepared !== null ? (array) ($prepared['metadata'] ?? []) : [];
		$normalisedMatches = array_map(
			fn (object $match): array => $this->normaliseReplacementMatch($match),
			$matches
		);
		$warnings = array_values(array_filter((array) ($metadata['warnings'] ?? [])));
		$message = Text::_('COM_AUDIOARCHIVE_REPLACEMENT_READY');

		if (count($matches) === 0)
		{
			$message = Text::_('COM_AUDIOARCHIVE_REPLACEMENT_NO_MATCH');
		}
		elseif (count($matches) > 1)
		{
			$message = Text::sprintf('COM_AUDIOARCHIVE_REPLACEMENT_AMBIGUOUS_MATCH', count($matches));
		}
		elseif ((bool) ($analysis['identical'] ?? false))
		{
			$message = Text::_('COM_AUDIOARCHIVE_REPLACEMENT_IDENTICAL');
		}
		elseif ($prepared !== null)
		{
			$currentDuration = (int) ($matches[0]->duration_ms ?? 0);
			$newDuration = (int) ($metadata['duration_ms'] ?? 0);
			$tolerance = max(2000, (int) round($currentDuration * 0.02));

			if ($currentDuration > 0 && $newDuration > 0 && abs($currentDuration - $newDuration) > $tolerance)
			{
				$warnings[] = Text::sprintf(
					'COM_AUDIOARCHIVE_REPLACEMENT_DURATION_WARNING',
					$this->formatDuration($currentDuration),
					$this->formatDuration($newDuration)
				);
			}
		}

		$this->sendJson(
			[
				'path' => $relativePath,
				'operation_mode' => 'replace',
				'eligible' => (bool) ($analysis['eligible'] ?? false),
				'normalised_basename' => (string) ($analysis['normalised_basename'] ?? ''),
				'matches' => $normalisedMatches,
				'match' => count($normalisedMatches) === 1 ? $normalisedMatches[0] : null,
				'identical' => (bool) ($analysis['identical'] ?? false),
				'replacement' => $prepared === null ? null : [
					'filename' => (string) ($prepared['original_filename'] ?? ''),
					'duration_ms' => (int) ($metadata['duration_ms'] ?? 0),
					'duration' => $this->formatDuration((int) ($metadata['duration_ms'] ?? 0)),
					'container' => (string) ($metadata['container_format'] ?? ''),
					'codec' => (string) ($metadata['audio_codec'] ?? ''),
					'mime_type' => (string) ($metadata['mime_type'] ?? ''),
					'checksum' => (string) ($prepared['checksum_sha256'] ?? ''),
				],
				'warnings' => array_values(array_unique($warnings)),
			],
			$message,
			false,
			200
		);
	}

	/**
	 * @brief Convert a replacement match row to response data.
	 *
	 * @param object $match Matching clip and original row.
	 *
	 * @return array<string, mixed> Safe response data.
	 */
	private function normaliseReplacementMatch(object $match): array
	{
		$clipId = (int) ($match->clip_id ?? 0);

		return [
			'clip_id' => $clipId,
			'title' => (string) ($match->title ?? ''),
			'filename' => (string) ($match->original_filename ?? ''),
			'category' => (string) ($match->category_title ?? ''),
			'state' => (int) ($match->state ?? 0),
			'extension' => (string) ($match->file_extension ?? ''),
			'container' => (string) ($match->container_format ?? ''),
			'codec' => (string) ($match->audio_codec ?? ''),
			'file_size' => (int) ($match->file_size ?? 0),
			'duration_ms' => (int) ($match->duration_ms ?? 0),
			'duration' => $this->formatDuration((int) ($match->duration_ms ?? 0)),
			'edit_url' => $clipId > 0
				? Route::_('index.php?option=com_audioarchive&task=clip.edit&id=' . $clipId, false)
				: '',
		];
	}

	/**
	 * @brief Verify token and component import permission.
	 *
	 * @return void
	 */
	private function assertRequestAuthorised(): void
	{
		if (!Session::checkToken('post'))
		{
			throw new \RuntimeException(Text::_('JINVALID_TOKEN'), 403);
		}

		$user = Factory::getApplication()->getIdentity();

		if (!$user->authorise('audioarchive.import', 'com_audioarchive'))
		{
			throw new \RuntimeException(Text::_('JERROR_ALERTNOAUTHOR'), 403);
		}
	}

	/**
	 * @brief Convert a duplicate row to safe response data.
	 *
	 * @param object $duplicate Duplicate summary.
	 *
	 * @return array<string, mixed>
	 */
	private function normaliseDuplicate(object $duplicate): array
	{
		$clipId = (int) ($duplicate->clip_id ?? 0);

		return [
			'clip_id' => $clipId,
			'title' => (string) ($duplicate->title ?? ''),
			'filename' => (string) ($duplicate->original_filename ?? ''),
			'category' => (string) ($duplicate->category_title ?? ''),
			'uploaded_at' => (string) ($duplicate->uploaded_at ?? ''),
			'state' => (int) ($duplicate->state ?? 0),
			'edit_url' => $clipId > 0
				? Route::_('index.php?option=com_audioarchive&task=clip.edit&id=' . $clipId, false)
				: '',
		];
	}

	/**
	 * @brief Convert Joomla messages to a predictable JSON structure.
	 *
	 * @param array<int, array<string, mixed>> $messages Joomla message queue.
	 *
	 * @return array<int, array{message:string,type:string}>
	 */
	private function normaliseMessages(array $messages): array
	{
		$result = [];

		foreach ($messages as $message)
		{
			$text = trim((string) ($message['message'] ?? ''));

			if ($text !== '')
			{
				$result[] = [
					'message' => $text,
					'type' => (string) ($message['type'] ?? 'message'),
				];
			}
		}

		return $result;
	}

	/**
	 * @brief Format milliseconds as a compact audio duration.
	 *
	 * @param int $durationMs Duration in milliseconds.
	 *
	 * @return string Formatted duration.
	 */
	private function formatDuration(int $durationMs): string
	{
		$seconds = max(0, intdiv($durationMs, 1000));
		$hours = intdiv($seconds, 3600);
		$minutes = intdiv($seconds % 3600, 60);
		$remaining = $seconds % 60;

		return $hours > 0
			? sprintf('%d:%02d:%02d', $hours, $minutes, $remaining)
			: sprintf('%d:%02d', $minutes, $remaining);
	}

	/**
	 * @brief Emit a Joomla JSON response and stop request processing.
	 *
	 * @param mixed $data Response data.
	 * @param string $message Human-readable message.
	 * @param bool $error Whether the request failed.
	 * @param int $statusCode HTTP status code.
	 *
	 * @return never
	 */
	private function sendJson(mixed $data, string $message, bool $error, int $statusCode): never
	{
		$app = Factory::getApplication();
		http_response_code($statusCode);
		$app->setHeader('Content-Type', 'application/json; charset=utf-8', true);
		echo new JsonResponse($data, $message, $error);
		$app->close();
	}

	/**
	 * @brief Emit a caught exception as JSON.
	 *
	 * @param \Throwable $exception Failure.
	 *
	 * @return never
	 */
	private function sendException(\Throwable $exception): never
	{
		$statusCode = (int) $exception->getCode();

		if ($statusCode < 400 || $statusCode > 599)
		{
			$statusCode = 500;
		}

		$this->sendJson(
			['messages' => $this->normaliseMessages(Factory::getApplication()->getMessageQueue(true))],
			$exception->getMessage(),
			true,
			$statusCode
		);
	}
}
