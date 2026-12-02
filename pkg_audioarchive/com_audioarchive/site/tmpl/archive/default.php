<?php

use Joomla\CMS\Language\Text;
use Punga\Component\Audioarchive\Site\Helper\SoundboardHelper;
use Punga\Component\Audioarchive\Site\Helper\StyleHelper;

\defined('_JEXEC') or die;

$archiveFilterClasses = StyleHelper::buildArchiveFilterClasses($this->params);
$archiveStyle = implode(';', array_filter([
	StyleHelper::buildArchiveFilterVariables($this->params),
	StyleHelper::buildArchiveListVariables($this->params),
]));
?>
<div
	<?php if ($this->embedKey !== '') : ?>id="<?php echo $this->escape($this->embedKey); ?>"<?php endif; ?>
	class="com-audioarchive com-audioarchive-archive<?php echo $archiveFilterClasses !== '' ? ' ' . $this->escape($archiveFilterClasses) : ''; ?>"
	<?php if ($archiveStyle !== '') : ?>style="<?php echo $this->escape($archiveStyle); ?>"<?php endif; ?>
	<?php if ($this->embedKey === '') : ?>
    data-player-archive
    data-prev-page="<?php echo $this->pagination->pagesCurrent > 1 ? $this->getPaginationPageUrl($this->pagination->pagesCurrent - 1) : ''; ?>"
    data-next-page="<?php echo $this->pagination->pagesCurrent < $this->pagination->pagesTotal ? $this->getPaginationPageUrl($this->pagination->pagesCurrent + 1) : ''; ?>"
    <?php endif; ?>
    data-audioarchive-return-origin
	data-audioarchive-return-title="<?php echo $this->escape($this->returnTitle); ?>"
	data-audioarchive-status-playing="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYER_STATUS_PLAYING')); ?>"
	data-audioarchive-status-paused="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYER_STATUS_PAUSED')); ?>"
	data-audioarchive-status-error="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYER_STATUS_ERROR')); ?>"
	data-audioarchive-soundboard-pad-count="<?php echo SoundboardHelper::getPadCount($this->params); ?>"
	data-audioarchive-soundboard-full-label="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_FULL')); ?>"
	data-audioarchive-share-copied-label="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SHARE_COPIED')); ?>"
	<?php if ($this->playCountUrl !== '') : ?>
		data-audioarchive-play-count-url="<?php echo $this->escape($this->playCountUrl); ?>"
		data-audioarchive-token-name="<?php echo $this->escape($this->playCountToken); ?>"
	<?php endif; ?>
	<?php if ($this->ratingUrl !== '') : ?>
		data-audioarchive-rating-endpoint="<?php echo $this->escape($this->ratingUrl); ?>"
		data-audioarchive-rating-token="<?php echo $this->escape($this->ratingToken); ?>"
		data-audioarchive-rating-success="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RATING_SAVED')); ?>"
		data-audioarchive-rating-error="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RATING_ERROR')); ?>"
	<?php endif; ?>
>
	<?php if ($this->embedKey === '') : ?>
	<header class="com-audioarchive-page-header">
		<?php if ((int) $this->params->get('show_page_heading', 1) === 1) : ?>
			<h1><?php echo $this->escape($this->pageHeading); ?></h1>
		<?php endif; ?>
	</header>

	<?php $introText = trim((string) $this->params->get('archive_intro_text', '')); ?>
	<?php if ($introText !== '') : ?>
		<div class="com-audioarchive-intro">
			<?php echo $introText; ?>
		</div>
	<?php endif; ?>

	<?php endif; ?>
	<div class="visually-hidden" aria-live="polite" aria-atomic="true" data-audioarchive-status></div>

	<?php if ($this->filterErrors) : ?>
		<div class="com-audioarchive-messages" role="status">
			<?php foreach ($this->filterErrors as $errorKey) : ?>
				<div class="alert alert-warning" role="alert"><?php echo Text::_($errorKey); ?></div>
			<?php endforeach; ?>
		</div>
	<?php endif; ?>

	<?php if ($this->embedKey === '') : ?>
	<?php echo $this->loadTemplate('filters'); ?>
	<?php echo $this->loadTemplate('active_filters'); ?>

	<div class="com-audioarchive-results-header">
		<?php if ((int) $this->params->get('archive_show_result_count', 1) === 1) : ?>
			<?php
			$pageCount = count($this->items);
			$totalCount = (int) $this->pagination->total;
			$firstItem = $pageCount > 0 ? (int) $this->pagination->limitstart + 1 : 0;
			$lastItem = $pageCount > 0 ? $firstItem + $pageCount - 1 : 0;
			?>
			<p class="com-audioarchive-result-count" aria-live="polite">
				<strong><?php echo Text::plural('COM_AUDIOARCHIVE_RESULTS_DISPLAYED', $pageCount); ?></strong>
				<?php if ($pageCount === 1) : ?>
					<span><?php echo Text::sprintf('COM_AUDIOARCHIVE_RESULTS_RANGE_ONE', $firstItem, $totalCount); ?></span>
				<?php elseif ($pageCount > 1) : ?>
					<span><?php echo Text::sprintf('COM_AUDIOARCHIVE_RESULTS_RANGE_MORE', $firstItem, $lastItem, $totalCount); ?></span>
				<?php endif; ?>
			</p>
		<?php endif; ?>

		<?php if ($this->playlistArchiveItemsUrl !== '') : ?>
			<div class="com-audioarchive-add-all-action">
				<div
					class="com-audioarchive-add-to-menu com-audioarchive-add-all-menu"
					data-audioarchive-add-all-menu
					data-items-url="<?php echo $this->escape($this->playlistArchiveItemsUrl); ?>"
					data-interaction-url="<?php echo $this->escape($this->interactionUrl); ?>"
					data-interaction-token="<?php echo $this->escape($this->interactionToken); ?>"
					data-label-default-name="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYLIST_DEFAULT_NAME')); ?>"
					data-label-create="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYLIST_CREATE_NEW')); ?>"
					data-label-name-prompt="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYLIST_NAME_PROMPT')); ?>"
					data-label-empty="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYLIST_NONE')); ?>"
					data-label-loading="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYLIST_ALL_LOADING')); ?>"
					data-label-added="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYLIST_ALL_ADDED')); ?>"
					data-label-error="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYLIST_ALL_ERROR')); ?>"
					data-label-storage-error="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYLIST_STORAGE_ERROR')); ?>"
				>
					<button
						type="button"
						class="btn btn-sm btn-outline-secondary com-audioarchive-add-to-toggle"
						data-audioarchive-add-all-toggle
						aria-haspopup="menu"
						aria-expanded="false"
					>
						<span class="icon-plus" aria-hidden="true"></span>
						<?php echo Text::_('COM_AUDIOARCHIVE_PLAYLIST_ADD_ALL'); ?>
					</button>
					<div class="com-audioarchive-add-to-popover" data-audioarchive-add-all-popover role="menu" hidden></div>
				</div>
				<span class="com-audioarchive-add-all-status" data-audioarchive-add-all-status role="status"></span>
			</div>
		<?php endif; ?>
	</div>

	<?php endif; ?>
	<?php echo $this->loadTemplate('table'); ?>
	<?php echo $this->loadTemplate('pagination'); ?>
</div>
