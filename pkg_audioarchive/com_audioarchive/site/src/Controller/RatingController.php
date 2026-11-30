<?php

namespace Punga\Component\Audioarchive\Site\Controller;

use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Factory;
use Joomla\CMS\Event\GenericEvent;
use Joomla\CMS\MVC\Controller\BaseController;
use Joomla\CMS\Session\Session;
use Joomla\Database\DatabaseInterface;
use Punga\Component\Audioarchive\Site\Service\PublicMediaService;
use Punga\Component\Audioarchive\Site\Service\RatingService;

\defined('_JEXEC') or die;

/**
 * @brief Handle public anonymous rating requests.
 */
class RatingController extends BaseController
{
	/**
	 * @brief Store one thumbs-up, thumbs-down, or cleared vote.
	 *
	 * @return void
	 */
	public function vote(): void
	{
		$application = Factory::getApplication();

		if (strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST')
		{
			$this->sendJson(405, ['success' => false]);
		}

		if (!Session::checkToken('post'))
		{
			$this->sendJson(403, ['success' => false]);
		}

		$params = ComponentHelper::getParams('com_audioarchive');
		$database = Factory::getContainer()->get(DatabaseInterface::class);
		$clipId = $application->getInput()->post->getInt('id', 0);
		$clientId = strtolower($application->getInput()->post->getString('client_id', ''));
		$vote = $application->getInput()->post->getInt('vote', 0);
		$mediaService = new PublicMediaService($database, $params, $application->getIdentity());

		if ($application->getInput()->post->getCmd('operation', '') === 'sync')
		{
			try
			{
				$ids = array_slice(array_unique(array_map('intval', explode(',', $application->getInput()->post->getString('ids', '')))), 0, 200);
				$ids = array_values(array_filter($ids, static fn(int $id): bool => $id > 0 && $mediaService->getPublicClip($id, false) !== null));
				$service = new RatingService($database, $params, $application->getIdentity());
				$this->sendJson(200, ['success' => true] + $service->synchronise($clientId, $ids));
			}
			catch (\Throwable)
			{
				$this->sendJson(500, ['success' => false]);
			}
		}

		$clip = $mediaService->getPublicClip($clipId, false);

		if ($clip === null)
		{
			$this->sendJson(404, ['success' => false]);
		}

		try
		{
			$ratingService = new RatingService($database, $params, $application->getIdentity());
			$result = $ratingService->storeVote($clipId, $clientId, $vote);
			$buttonVote = $application->getInput()->post->getInt('button_vote', $vote);

			if (in_array($buttonVote, [-1, 1], true) && ($vote === 0 || $vote === $buttonVote))
			{
				$this->recordRatingClick($buttonVote, $clip);
			}

			$this->sendJson(200, ['success' => true] + $result);
		}
		catch (\InvalidArgumentException)
		{
			$this->sendJson(400, ['success' => false]);
		}
		catch (\RuntimeException)
		{
			$this->sendJson(403, ['success' => false]);
		}
		catch (\Throwable)
		{
			$this->sendJson(500, ['success' => false]);
		}
	}

	/**
	 * @brief Record an accepted rating-button click after the vote has committed.
	 *
	 * @param int $buttonVote Clicked button: 1 for Like, -1 for Dislike.
	 * @param object $clip Accessible clip associated with this vote.
	 * @return void
	 */
	protected function recordRatingClick(int $buttonVote, object $clip): void
	{
		$eventName = 'onPungaAnalyticsRecord';

		try
		{
			Factory::getApplication()->getDispatcher()->dispatch(
				$eventName,
				new GenericEvent($eventName, [
					'subject' => $this,
					'event_type' => $buttonVote === 1 ? 'audio.like' : 'audio.dislike',
					'component' => 'com_audioarchive',
					'view_name' => 'clip',
					'item_type' => 'audioarchive.clip',
					'item_id' => (string) $clip->id,
					'item_title' => (string) $clip->title,
				])
			);
		}
		catch (\Throwable)
		{
			// Optional analytics must not turn a committed vote into a failed request.
		}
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
