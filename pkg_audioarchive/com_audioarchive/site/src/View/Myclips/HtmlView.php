<?php
namespace Punga\Component\Audioarchive\Site\View\Myclips;

use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Factory;
use Joomla\CMS\Language\Text;
use Joomla\CMS\MVC\View\HtmlView as BaseHtmlView;
use Joomla\Database\DatabaseInterface;
use Punga\Component\Audioarchive\Administrator\Service\ClipAccessService;
use Punga\Component\Audioarchive\Administrator\Service\UserQuotaService;
use Punga\Component\Audioarchive\Site\Service\ContributionService;
use Punga\Component\Audioarchive\Site\Service\FrontendEditingService;

\defined('_JEXEC') or die;

/** @brief Display the authenticated owner's contribution workspace. */
class HtmlView extends BaseHtmlView
{
	public array $items = [];
	/** @var string Shared pagination uses public page URLs for this view. */
	public string $embedKey = '';
	public array $categories = [];
	public array $quota = [];
	public array $usage = [];
	public $pagination;
	public $params;
	public string $uploadUrl = '';
	/** @brief Display name of the originating workspace menu item. */
	public string $returnTitle = '';
	public array $processingIds = [];

	/** @brief Add actual ACL decisions and quotas to owned clip rows. */
	public function display($tpl = null)
	{
		$app = Factory::getApplication();
		$user = $app->getIdentity();
		if ((int) $user->id <= 0)
		{
			throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_LOGIN_REQUIRED'), 403);
		}
		$db = Factory::getContainer()->get(DatabaseInterface::class);
		$this->params = clone ComponentHelper::getParams('com_audioarchive');
		$this->params->set('archive_show_page_size', 0);
		$this->params->set('archive_show_pagination', 1);
		$menu = $app->getMenu()->getActive();
		$this->returnTitle = (($menu->query['view'] ?? '') === 'myclips' && trim((string) $menu->title) !== '')
			? (string) $menu->title : Text::_('COM_AUDIOARCHIVE_MY_CLIPS');
		if (($menu->query['view'] ?? '') === 'myclips')
		{
			$this->params->set('player_pause_behavior', $menu->getParams()->get('player_pause_behavior', '') ?: $this->params->get('player_pause_behavior', 'pause'));
			foreach (['player_global_bar', 'player_show_rewind', 'player_previous_threshold', 'player_show_seek', 'player_show_mute', 'player_show_speed', 'player_show_title', 'player_tight_spacing'] as $key)
			{
				$value = $menu->getParams()->get($key, '');
				if ((string) $value !== '') $this->params->set($key, $value);
			}
			$this->params->set('myclips_show_quota', $menu->getParams()->get('myclips_show_quota', 1));
		}
		$model = $this->getModel();
		$this->items = $model->getItems() ?: [];
		$this->categories = $model->getCategories();
		$this->pagination = $model->getPagination();
		$access = new ClipAccessService($db, $user);
		foreach ($this->items as $item)
		{
			$item->canView = (int) $item->is_available === 1 && $access->canView($item);
			$item->stream_url = $item->canView ? \Joomla\CMS\Router\Route::_(\Punga\Component\Audioarchive\Site\Helper\RouteHelper::getPlaybackRoute((int) $item->id)) : '';
			$item->canEdit = FrontendEditingService::isEnabled($app) && $access->canEdit($item);
			$item->canRestore = (int) $item->state === -2 && $access->canEditState($item);
			$item->canTrash = (int) $item->state !== -2 && $access->canEditState($item);
			$item->canDelete = (int) $item->state === -2 && $access->canDelete($item);
		}
		$quota = new UserQuotaService($db, $this->params, $user);
		$this->quota = $quota->getEffectiveQuota((int) $user->id);
		$this->usage = $quota->getUsage((int) $user->id);
		$policy = new ContributionService($db, $user);
		if ($this->params->get('frontend_upload_enabled', 1) && $policy->categories($this->params) !== [])
		{
			$this->uploadUrl = $policy->route('upload');
		}
		$grants = (array) $app->getUserState('com_audioarchive.upload.analyses', []);
		$processing = new \Punga\Component\Audioarchive\Site\Service\UploadAnalysisService($db, $this->params, $user);
		foreach ($grants as $id => $grant)
		{
			if (!empty($grant['done']))
			{
				continue;
			}
			try
			{
				$processing->validate((int) $id, (array) $grant);
				$this->processingIds[] = (int) $id;
			}
			catch (\Throwable)
			{
				// Expired receipts and removed/reassigned clips never grant new processing access.
			}
		}
		$this->getDocument()->getWebAssetManager()->useStyle('com_audioarchive.site')->useStyle('com_audioarchive.player-style')->useScript('com_audioarchive.player')->useScript('com_audioarchive.social');
		if ($this->processingIds !== [])
		{
			$this->getDocument()->getWebAssetManager()->useScript('com_audioarchive.upload-analysis');
		}
		$app->setHeader('Cache-Control', 'private, no-store', true);
		$this->setDocumentTitle(Text::_('COM_AUDIOARCHIVE_MY_CLIPS'));
		parent::display($tpl);
	}

	/** @brief Return sanitized workspace filters for page links. @return array<string,mixed> */
	public function getQueryValues(): array
	{
		$input = Factory::getApplication()->getInput();
		return [
			'option' => 'com_audioarchive', 'view' => 'myclips', 'Itemid' => $input->getInt('Itemid'),
			'search' => $input->getString('search', ''), 'category' => $input->getInt('category'),
			'state' => $input->getString('state', ''), 'visibility' => $input->getCmd('visibility', ''),
			'processing' => $input->getCmd('processing', ''), 'order' => $input->getCmd('order', 'newest'),
		];
	}

	/** @brief Build a page-number link preserving workspace filters. @param int $page Requested page. @return string */
	public function getPaginationPageUrl(int $page): string
	{
		$query = $this->getQueryValues();
		$query['page'] = max(1, min(max(1, (int) $this->pagination->pagesTotal), $page));
		return \Joomla\CMS\Router\Route::_('index.php?' . http_build_query($query));
	}

	/** @brief Return compact page links shared with the archive. @return array<int|null> */
	public function getCompactPaginationPages(): array
	{
		return \Punga\Component\Audioarchive\Site\Helper\PaginationHelper::compact(
			(int) $this->pagination->pagesTotal, (int) $this->pagination->pagesCurrent,
			(int) $this->params->get('archive_pagination_edge_pages', 5)
		);
	}
}
