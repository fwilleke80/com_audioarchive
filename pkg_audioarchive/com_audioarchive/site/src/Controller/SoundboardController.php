<?php

namespace Punga\Component\Audioarchive\Site\Controller;

use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Factory;
use Joomla\CMS\MVC\Controller\BaseController;
use Joomla\CMS\Router\Route;
use Joomla\Database\DatabaseInterface;
use Punga\Component\Audioarchive\Site\Helper\RouteHelper;
use Punga\Component\Audioarchive\Site\Service\ArchiveMenuItemResolver;
use Punga\Component\Audioarchive\Site\Service\PublicMediaService;

\defined('_JEXEC') or die;

/**
 * @brief Resolve canonical public detail routes for Sound Board clips.
 */
class SoundboardController extends BaseController
{
	/** @brief Search a bounded page of playable clips for the pad assignment dialog. */
	public function clips(): void
	{
		if (!(int) ComponentHelper::getParams('com_audioarchive')->get('enable_soundboard', 1))
		{
			$this->sendJson(404, ['success' => false]);
		}
		$input = Factory::getApplication()->getInput();
		$model = $this->getModel('Archive', 'Site', ['ignore_request' => true]);
		$model->configureEmbed([
			'search' => mb_substr($input->getString('search', ''), 0, 250),
			'tags' => $input->getInt('tag') > 0 ? (string) $input->getInt('tag') : '',
		]);
		$offset = max(0, $input->getInt('offset'));
		$results = $model->getPadChoices($offset, 20);
		if ($input->getInt('include_tags'))
		{
			$results['tags'] = array_map(static fn(object $tag): array => [
				'id' => (int) $tag->id, 'title' => (string) $tag->title,
			], $model->getTagOptions());
		}
		$this->sendJson(200, $results);
	}

	/**
	 * @brief Return routed detail URLs for accessible public clips.
	 *
	 * @return void
	 */
	public function routes(): void
	{
		$application = Factory::getApplication();

		$requestMethod = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

		if (!in_array($requestMethod, ['GET', 'POST'], true))
		{
			$this->sendJson(405, ['success' => false, 'routes' => [], 'items' => []]);
		}

		$ids = $this->normaliseIds($application->getInput()->getString('ids', ''));

		if ($ids === [])
		{
			$this->sendJson(200, ['success' => true, 'routes' => [], 'items' => []]);
		}

		$params = ComponentHelper::getParams('com_audioarchive');

		if ((int) $params->get('enable_soundboard', 1) !== 1)
		{
			$this->sendJson(404, ['success' => false, 'routes' => [], 'items' => []]);
		}

		try
		{
			$database = Factory::getContainer()->get(DatabaseInterface::class);
			$identity = $application->getIdentity();
			$mediaService = new PublicMediaService($database, $params, $identity);
			$menuResolver = new ArchiveMenuItemResolver($database);
			$preferredItemId = $application->getInput()->getInt('Itemid', 0);
			$authorisedViewLevels = (array) $identity->getAuthorisedViewLevels();
			$routes = [];
			$items = [];

			foreach ($ids as $id)
			{
				$clip = $mediaService->getPublicClip($id, true);

				if ($clip === null)
				{
					continue;
				}

				$tagIds = array_map(
					static fn(object $tag): int => (int) ($tag->id ?? 0),
					(array) ($clip->tags ?? [])
				);
				$archiveItemId = $menuResolver->resolve(
					(string) ($clip->language ?? '*'),
					(int) ($clip->catid ?? 0),
					$tagIds,
					$preferredItemId,
					$authorisedViewLevels
				);
				$routes[(string) $id] = Route::_(
					RouteHelper::getClipRoute($id, $archiveItemId),
					false,
					Route::TLS_IGNORE,
					true
				);
				$technical = json_decode((string) ($clip->technical_metadata ?? '{}'), true) ?: [];
				$items[(string) $id] = [
					'duration_ms' => (int) ($clip->duration_ms ?? 0),
					'channels' => (int) ($technical['channels'] ?? 0),
					'sample_rate' => (int) ($technical['sample_rate'] ?? 0),
					'normalization_gain' => \Punga\Component\Audioarchive\Administrator\Service\PlaybackNormalizationService::forClip((int) $clip->id),
					'uuid' => strtolower((string) ($clip->uuid ?? '')),
					'id' => $id,
					'title' => (string) ($clip->title ?? ''),
				];
			}

			$this->sendJson(200, ['success' => true, 'routes' => $routes, 'items' => $items]);
		}
		catch (\Throwable)
		{
			$this->sendJson(500, ['success' => false, 'routes' => [], 'items' => []]);
		}
	}



	/**
	 * @brief Parse, deduplicate, and limit requested clip identifiers.
	 *
	 * @param string $value Comma- or whitespace-separated identifiers.
	 *
	 * @return int[] Positive clip identifiers, limited to the maximum board size.
	 */
	private function normaliseIds(string $value): array
	{
		$parts = preg_split('/[\s,]+/', trim($value)) ?: [];
		$ids = array_values(array_unique(array_filter(
			array_map('intval', $parts),
			static fn(int $id): bool => $id > 0
		)));

		return array_slice($ids, 0, 36);
	}

	/**
	 * @brief Emit a compact JSON response and end the application.
	 *
	 * @param int $status HTTP status code.
	 * @param array<string, mixed> $payload Response payload.
	 *
	 * @return never
	 */
	private function sendJson(int $status, array $payload): never
	{
		while (ob_get_level() > 0)
		{
			@ob_end_clean();
		}

		http_response_code($status);
		header('Content-Type: application/json; charset=utf-8');
		header('Cache-Control: no-store');
		header('X-Content-Type-Options: nosniff');
		echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
		Factory::getApplication()->close();
	}
}
