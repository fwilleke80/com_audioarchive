<?php

use Joomla\CMS\Language\Text;
use Punga\Component\Audioarchive\Site\Helper\StyleHelper;

\defined('_JEXEC') or die;

$keys = array_merge(range(1, 9), [0], range('A', 'Z'));
$samplerWhiteKeys = [
	['offset' => 0, 'key' => 'A'],
	['offset' => 2, 'key' => 'S'],
	['offset' => 4, 'key' => 'D'],
	['offset' => 5, 'key' => 'F'],
	['offset' => 7, 'key' => 'G'],
	['offset' => 9, 'key' => 'H'],
	['offset' => 11, 'key' => 'J'],
	['offset' => 12, 'key' => 'K'],
	['offset' => 14, 'key' => 'L'],
];
$samplerBlackKeys = [
	['offset' => 1, 'key' => 'W', 'position' => '11.111%'],
	['offset' => 3, 'key' => 'E', 'position' => '22.222%'],
	['offset' => 6, 'key' => 'T', 'position' => '44.444%'],
	['offset' => 8, 'key' => 'Z', 'position' => '55.556%'],
	['offset' => 10, 'key' => 'U', 'position' => '66.667%'],
	['offset' => 13, 'key' => 'O', 'position' => '88.889%'],
	['offset' => 15, 'key' => 'P', 'position' => '97%'],
];
$introText = trim((string) $this->params->get('soundboard_header_text', ''));
$soundboardStyle = StyleHelper::buildSoundboardVariables($this->params);
$recordingsStyle = StyleHelper::buildArchiveListVariables($this->params);
?>
<div
	class="com-audioarchive com-audioarchive-soundboard"
	<?php if ($soundboardStyle !== '') : ?>style="<?php echo $this->escape($soundboardStyle); ?>"<?php endif; ?>
	data-audioarchive-soundboard
    data-recording-choose="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_CHOOSE')); ?>"
    data-recording-limit="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_LIMIT')); ?>"
    data-audioarchive-shared-recording="<?php echo isset($_GET['aa_recording']) ? '1' : '0'; ?>"
    data-recording-share-unavailable="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_SHARE_UNAVAILABLE')); ?>"
    data-recording-share-partial="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_SHARE_PARTIAL')); ?>"
	data-audioarchive-preload="<?php echo (int) $this->params->get('soundboard_preload', 1) === 1 ? '1' : '0'; ?>"
	data-audioarchive-return-origin
	data-audioarchive-return-title="<?php echo $this->escape($this->returnTitle); ?>"
	data-audioarchive-pad-count="<?php echo $this->padCount; ?>"
	data-audioarchive-polyphonic="<?php echo $this->polyphonic ? '1' : '0'; ?>"
	data-audioarchive-sampler-enabled="<?php echo $this->samplerEnabled ? '1' : '0'; ?>"
data-audioarchive-recordings-enabled="<?php echo $this->recordingsEnabled ? '1' : '0'; ?>"
	data-audioarchive-record-soundboard-plays="<?php echo (int) $this->params->get('soundboard_record_plays', 1) === 1 ? '1' : '0'; ?>"
	data-audioarchive-stream-template="<?php echo $this->escape($this->streamTemplate); ?>"
	<?php if ($this->playCountUrl !== '') : ?>
		data-audioarchive-play-count-url="<?php echo $this->escape($this->playCountUrl); ?>"
		data-audioarchive-token-name="<?php echo $this->escape($this->playCountToken); ?>"
	<?php endif; ?>
	data-audioarchive-routes-url="<?php echo $this->escape($this->routesUrl); ?>"
	data-audioarchive-interaction-url="<?php echo $this->escape($this->interactionUrl); ?>"
	data-audioarchive-interaction-token="<?php echo $this->escape($this->interactionToken); ?>"
	data-audioarchive-canonical-url="<?php echo $this->escape($this->canonicalUrl); ?>"
	data-audioarchive-label-empty="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_EMPTY_PAD')); ?>"
	data-audioarchive-label-playing="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_PLAYING')); ?>"
	data-audioarchive-label-play-pad="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_PLAY_PAD')); ?>"
	data-audioarchive-label-sampler-select-pad="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAMPLER_SELECT_PAD')); ?>"
	data-audioarchive-label-copied="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SHARE_COPIED')); ?>"
	data-audioarchive-label-imported="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_IMPORTED')); ?>"
	data-audioarchive-label-invalid="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_INVALID_FILE')); ?>"
	data-audioarchive-label-shared-added="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SHARED_ADDED')); ?>"
	data-audioarchive-label-shared-full="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SHARED_FULL')); ?>"
	data-audioarchive-label-shared-replaced="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SHARED_REPLACED')); ?>"
	data-audioarchive-label-replace-confirm="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SHARED_REPLACE_CONFIRM')); ?>"
	data-audioarchive-label-sampler-prompt="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAMPLER_PROMPT')); ?>"
	data-audioarchive-label-sampler-loading="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAMPLER_LOADING')); ?>"
	data-audioarchive-label-sampler-ready="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAMPLER_READY')); ?>"
	data-audioarchive-label-sampler-error="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAMPLER_ERROR')); ?>"
	data-audioarchive-label-keyboard-show="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_SHOW')); ?>"
	data-audioarchive-label-keyboard-hide="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_HIDE')); ?>"
	data-audioarchive-label-keyboard-octave="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_OCTAVE')); ?>"
	data-audioarchive-label-midi-unavailable="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MIDI_UNAVAILABLE')); ?>"
	data-audioarchive-label-midi-insecure="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MIDI_INSECURE')); ?>"
	data-audioarchive-label-midi-denied="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MIDI_DENIED')); ?>"
	data-audioarchive-label-midi-no-inputs="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MIDI_NO_INPUTS')); ?>"
	data-audioarchive-label-midi-inputs="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MIDI_INPUTS')); ?>"
	data-audioarchive-label-midi-enabled="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MIDI_ENABLED')); ?>"
	data-audioarchive-label-playlist-default-name="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_PLAYLIST_DEFAULT_NAME')); ?>"
	data-audioarchive-label-playlist-name-prompt="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PLAYLIST_NAME_PROMPT')); ?>"
	data-audioarchive-label-playlist-empty="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_PLAYLIST_EMPTY')); ?>"
	data-audioarchive-label-playlist-saved="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_PLAYLIST_SAVED')); ?>"
	data-audioarchive-label-playlist-error="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_PLAYLIST_ERROR')); ?>"
	data-audioarchive-label-recording-default-name="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_DEFAULT_NAME')); ?>"
	data-audioarchive-label-recording-delete-confirm="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_DELETE_CONFIRM')); ?>"
	data-audioarchive-label-recording-name-prompt="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_NAME_PROMPT')); ?>"
	data-audioarchive-label-recording-saved="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_SAVED')); ?>"
	data-audioarchive-label-recording-imported="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_IMPORTED')); ?>"
	data-audioarchive-label-recording-invalid="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_INVALID')); ?>"
	data-audioarchive-label-recording-storage-error="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_STORAGE_ERROR')); ?>"
	data-audioarchive-label-recording-actions="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_ACTIONS')); ?>"
	data-audioarchive-label-recording-load-board="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_LOAD_BOARD')); ?>"
	data-audioarchive-label-recording-save-board="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_SAVE_BOARD')); ?>"
	data-audioarchive-label-recording-return-board="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_RETURN_BOARD')); ?>"
	data-audioarchive-label-recording-import-browser="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_IMPORT_BROWSER')); ?>"
	data-audioarchive-label-recording-load-first="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_LOAD_FIRST')); ?>"
	data-audioarchive-label-recording-retry="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_RETRY')); ?>"
	data-audioarchive-label-recording-layer-limit="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_LAYER_LIMIT')); ?>"
	data-audioarchive-label-recording-temporary-board="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_TEMPORARY_BOARD')); ?>"
	data-audioarchive-label-recording-playback="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_PLAYBACK')); ?>"
	data-audioarchive-label-recording-finished="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_FINISHED')); ?>"
	data-audioarchive-label-recording-events="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_EVENTS')); ?>"
	data-audioarchive-label-recording-overdub-saved="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_OVERDUB_SAVED')); ?>"
	data-audioarchive-label-recording-undo-done="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_UNDO_DONE')); ?>"
	data-audioarchive-label-recording-empty="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_EMPTY')); ?>"
	data-audioarchive-label-recording-delete="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_DELETE')); ?>"
>
	<header class="com-audioarchive-page-header">
		<?php if ((int) $this->params->get('show_page_heading', 1) === 1) : ?>
			<h1>
<?php echo $this->escape($this->pageHeading); ?>
</h1>
		<?php endif; ?>
	</header>

	<?php if ($introText !== '') : ?>
		<div class="com-audioarchive-intro">
			<?php echo $introText; ?>
		</div>
	<?php endif; ?>

<div class="com-audioarchive-collection-toolbar" data-board-toolbar>
<div data-collection-controls>
</div>
<button type="button" class="btn btn-outline-danger" data-audioarchive-soundboard-clear>
			<span class="icon-trash" aria-hidden="true">
</span>
			<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_CLEAR'); ?>
		</button>
<details class="com-audioarchive-more">
<summary class="btn btn-outline-secondary" aria-label="<?php echo Text::_('COM_AUDIOARCHIVE_COLUMN_ACTIONS'); ?>">
<span aria-hidden="true">…</span>
<span class="visually-hidden">
<?php echo Text::_('COM_AUDIOARCHIVE_COLUMN_ACTIONS'); ?>
</span>
</summary>
<div class="com-audioarchive-more-menu">
<div data-board-management-menu>
</div>
<?php if ($this->playlistsEnabled) : ?>
<button type="button" class="btn btn-outline-secondary" data-audioarchive-soundboard-save-playlist>
			<span class="icon-list" aria-hidden="true">
</span>
			<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAVE_PLAYLIST'); ?>
		</button>
<?php endif; ?>
<button type="button" class="btn btn-outline-secondary" data-audioarchive-soundboard-export>
			<span class="icon-download" aria-hidden="true">
</span>
			<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_EXPORT'); ?>
		</button>
<button type="button" class="btn btn-outline-secondary" data-audioarchive-soundboard-import>
			<span class="icon-upload" aria-hidden="true">
</span>
			<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_IMPORT'); ?>
		</button>
</div>
</details>
<input class="visually-hidden" type="file" accept="application/json,.json" data-audioarchive-soundboard-file>
</div>
	<p class="visually-hidden" aria-live="polite" data-audioarchive-soundboard-status>
</p>

	<section class="com-audioarchive-soundboard-shared" data-audioarchive-soundboard-shared hidden>
		<div class="com-audioarchive-soundboard-shared-copy">
			<span class="icon-info-circle" aria-hidden="true">
</span>
			<p>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SHARED_NOTICE'); ?>
</p>
		</div>
		<div class="com-audioarchive-soundboard-shared-actions">
			<button type="button" class="btn btn-primary" data-audioarchive-soundboard-shared-add>
				<span class="icon-plus" aria-hidden="true">
</span>
				<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SHARED_ADD'); ?>
			</button>
			<button type="button" class="btn btn-outline-danger" data-audioarchive-soundboard-shared-replace>
				<span class="icon-refresh" aria-hidden="true">
</span>
				<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SHARED_REPLACE'); ?>
			</button>
		</div>
	</section>

	<?php if ($this->samplerEnabled || $this->polyphonic) : ?>
	<div class="com-audioarchive-soundboard-mode" data-audioarchive-soundboard-mode>
		<span class="com-audioarchive-soundboard-mode-label">
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MODE_LABEL'); ?>
</span>
		<div class="com-audioarchive-soundboard-mode-controls">
			<?php if ($this->samplerEnabled) : ?>
			<div class="com-audioarchive-soundboard-mode-options" role="group" aria-label="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MODE_LABEL'); ?>">
				<button
					type="button"
					class="com-audioarchive-soundboard-mode-button is-active"
					data-audioarchive-soundboard-mode-pad
					aria-pressed="true"
				>
					<span class="icon-grid-view" aria-hidden="true">
</span>
					<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MODE_PAD'); ?>
				</button>
				<button
					type="button"
					class="com-audioarchive-soundboard-mode-button"
					data-audioarchive-soundboard-mode-sampler
					aria-pressed="false"
				>
					<span class="icon-music" aria-hidden="true">
</span>
					<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MODE_SAMPLER'); ?>
				</button>
			</div>
			<?php endif; ?>

			<?php if ($this->polyphonic) : ?>
			<label
				class="com-audioarchive-soundboard-polyphony"
				title="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAMPLER_POLYPHONY_DESC')); ?>"
			>
				<input
					class="com-audioarchive-soundboard-polyphony-input"
					type="checkbox"
					role="switch"
					data-audioarchive-soundboard-polyphony
					checked
				>
				<span class="com-audioarchive-soundboard-polyphony-track" aria-hidden="true">
</span>
				<span class="com-audioarchive-soundboard-polyphony-label">
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAMPLER_POLYPHONY'); ?>
</span>
			</label>
			<?php endif; ?>
		</div>
	</div>
	<?php endif; ?>

	<dialog class="aa-pad-picker" aria-labelledby="aa-pad-picker-heading"
		style="<?php echo $this->escape($recordingsStyle . ';' . StyleHelper::buildArchiveFilterVariables($this->params)); ?>"
		data-range="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_RANGE')); ?>"
		data-zero="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_ZERO')); ?>"
		data-url="<?php echo $this->escape($this->pickerUrl); ?>"
		data-choose="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_CHOOSE')); ?>"
		data-replacing="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_REPLACING')); ?>"
		data-add="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_ADD')); ?>"
		data-listen="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_LISTEN')); ?>"
		data-stop="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_STOP')); ?>"
		data-use="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_USE')); ?>"
		data-loading="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_LOADING')); ?>"
		data-error="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_ERROR')); ?>"
		data-audio-error="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_AUDIO_ERROR')); ?>"
		data-empty="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_NO_RESULTS')); ?>" data-save-error="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_COLLECTION_ERROR')); ?>">
		<header><h2 id="aa-pad-picker-heading"></h2><button type="button" data-close aria-label="<?php echo $this->escape(Text::_('JCLOSE')); ?>">×</button></header>
		<div class="aa-picker-filters">
			<label><?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_FILTER_SEARCH')); ?><input type="search" class="form-control" maxlength="250"></label>
			<label><?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_FILTER_TAGS')); ?><select class="form-select"><option value=""><?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_ALL')); ?></option></select></label>
		</div>
		<p role="status" data-feedback></p>
		<ul data-results></ul>
		<footer><button type="button" class="btn btn-secondary" data-prev><?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_PREVIOUS_PAGE')); ?></button>
			<span data-range-label role="status"></span>
			<button type="button" class="btn btn-secondary" data-retry hidden><?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_RETRY')); ?></button>
			<button type="button" class="btn btn-secondary" data-next><?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_NEXT_PAGE')); ?></button></footer>
	</dialog>

	<div class="com-audioarchive-soundboard-grid">
		<?php for ($index = 0; $index < $this->padCount; $index++) : ?>
			<?php $key = (string) ($keys[$index] ?? ($index + 1)); ?>
			<div class="com-audioarchive-soundboard-pad" data-audioarchive-soundboard-pad data-index="<?php echo $index; ?>">
				<button
					type="button"
					class="com-audioarchive-soundboard-trigger"
					data-audioarchive-soundboard-trigger
					aria-label="<?php echo Text::sprintf('COM_AUDIOARCHIVE_SOUNDBOARD_PLAY_PAD', $index + 1); ?>"
				>
					<span class="com-audioarchive-soundboard-key" aria-hidden="true">
<?php echo $this->escape($key); ?>
</span>
					<span class="com-audioarchive-soundboard-title" data-audioarchive-soundboard-title>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_EMPTY_PAD'); ?>
</span>
				</button>
				<details class="aa-pad-actions" hidden>
					<summary aria-label="<?php echo $this->escape(Text::sprintf('COM_AUDIOARCHIVE_PAD_ACTIONS', $index + 1)); ?>">…</summary>
					<div>
						<button type="button" data-pad-replace><?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_REPLACE')); ?></button>
						<a data-audioarchive-soundboard-detail data-audioarchive-detail-link hidden><?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_DETAIL')); ?></a>
						<button type="button" data-audioarchive-soundboard-remove><?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_PAD_REMOVE')); ?></button>
					</div>
				</details>
			</div>
		<?php endfor; ?>
	</div>

	<?php if ($this->samplerEnabled) : ?>
	<section class="com-audioarchive-soundboard-sampler" data-audioarchive-soundboard-sampler hidden>
		<div class="com-audioarchive-soundboard-sampler-header">
			<div>
				<h2>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAMPLER_TITLE'); ?>
</h2>
				<p data-audioarchive-soundboard-sampler-description>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAMPLER_PROMPT'); ?>
</p>
			</div>
			<div class="com-audioarchive-soundboard-sampler-actions">
				<button type="button" class="btn btn-outline-secondary" data-audioarchive-soundboard-midi-enable>
					<span class="icon-plug" aria-hidden="true">
</span>
					<span data-audioarchive-soundboard-midi-enable-label>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_MIDI_ENABLE'); ?>
</span>
				</button>
				<button
					type="button"
					class="btn btn-outline-secondary"
					data-audioarchive-soundboard-keyboard-toggle
					aria-expanded="false"
				>
					<span class="icon-keyboard" aria-hidden="true">
</span>
					<span data-audioarchive-soundboard-keyboard-toggle-label>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_SHOW'); ?>
</span>
				</button>
			</div>
		</div>

		<p class="com-audioarchive-soundboard-midi-status" data-audioarchive-soundboard-midi-status aria-live="polite">
</p>

		<div class="com-audioarchive-soundboard-keyboard" data-audioarchive-soundboard-keyboard hidden>
			<div class="com-audioarchive-soundboard-keyboard-toolbar">
				<button
					type="button"
					class="btn btn-sm btn-outline-secondary"
					data-audioarchive-soundboard-octave-down
					aria-label="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_OCTAVE_DOWN'); ?>"
					title="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_OCTAVE_DOWN'); ?>"
				>
					<span aria-hidden="true">Y</span>
					<span class="icon-chevron-left" aria-hidden="true">
</span>
				</button>
				<strong data-audioarchive-soundboard-octave-label>
<?php echo Text::sprintf('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_OCTAVE', 4); ?>
</strong>
				<button
					type="button"
					class="btn btn-sm btn-outline-secondary"
					data-audioarchive-soundboard-octave-up
					aria-label="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_OCTAVE_UP'); ?>"
					title="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_OCTAVE_UP'); ?>"
				>
					<span class="icon-chevron-right" aria-hidden="true">
</span>
					<span aria-hidden="true">X</span>
				</button>
			</div>

			<div class="com-audioarchive-soundboard-piano" role="group" aria-label="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_ARIA_LABEL'); ?>">
				<div class="com-audioarchive-soundboard-white-keys">
					<?php foreach ($samplerWhiteKeys as $samplerKey) : ?>
						<button
							type="button"
							class="com-audioarchive-soundboard-piano-key is-white"
							data-audioarchive-soundboard-piano-key
							data-note-offset="<?php echo (int) $samplerKey['offset']; ?>"
							data-computer-key="<?php echo $this->escape($samplerKey['key']); ?>"
						>
							<span class="com-audioarchive-soundboard-piano-note" data-audioarchive-soundboard-piano-note>
</span>
							<span class="com-audioarchive-soundboard-piano-shortcut">
<?php echo $this->escape($samplerKey['key']); ?>
</span>
						</button>
					<?php endforeach; ?>
				</div>
				<?php foreach ($samplerBlackKeys as $samplerKey) : ?>
					<button
						type="button"
						class="com-audioarchive-soundboard-piano-key is-black"
						data-audioarchive-soundboard-piano-key
						data-note-offset="<?php echo (int) $samplerKey['offset']; ?>"
						data-computer-key="<?php echo $this->escape($samplerKey['key']); ?>"
						style="--audioarchive-piano-key-position: <?php echo $this->escape($samplerKey['position']); ?>;"
					>
						<span class="com-audioarchive-soundboard-piano-note" data-audioarchive-soundboard-piano-note>
</span>
						<span class="com-audioarchive-soundboard-piano-shortcut">
<?php echo $this->escape($samplerKey['key']); ?>
</span>
					</button>
				<?php endforeach; ?>
			</div>
			<p class="com-audioarchive-soundboard-keyboard-hint">
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_KEYBOARD_HINT'); ?>
</p>
		</div>
	</section>
	<?php endif; ?>

<div class="com-audioarchive-soundboard-toolbar" data-collection-share-actions>		<div class="com-audioarchive-share-menu com-audioarchive-soundboard-share-menu" data-audioarchive-soundboard-share-menu>
			<button
				type="button"
				class="btn btn-outline-secondary com-audioarchive-share-toggle"
				data-audioarchive-soundboard-share-toggle
				aria-haspopup="menu"
				aria-expanded="false"
			>
				<span class="icon-share-alt" aria-hidden="true">
</span>
				<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SHARE'); ?>
			</button>
			<div class="com-audioarchive-share-popover" data-audioarchive-soundboard-share-popover role="menu" hidden>
				<button type="button" class="com-audioarchive-share-option" data-audioarchive-soundboard-share-copy role="menuitem">
					<span class="icon-link" aria-hidden="true">
</span>
					<span>
<?php echo Text::_('COM_AUDIOARCHIVE_SHARE_COPY_LINK'); ?>
</span>
				</button>
				<button
					type="button"
					class="com-audioarchive-share-option"
					data-audioarchive-soundboard-share-native
					role="menuitem"
					data-share-unavailable-label="<?php echo htmlspecialchars(Text::_('COM_AUDIOARCHIVE_SHARE_BROWSER_UNAVAILABLE'), ENT_QUOTES, 'UTF-8'); ?>"
				>
					<span class="icon-share-alt" aria-hidden="true">
</span>
					<span>
<?php echo Text::_('COM_AUDIOARCHIVE_SHARE_BROWSER'); ?>
</span>
				</button>
			</div>
		</div>
</div>

	<p class="com-audioarchive-conversion-status" data-audioarchive-soundboard-conversion-status aria-live="polite">
</p>

	<?php if ($this->recordingsEnabled) : ?>
	<details class="com-audioarchive-recorder-disclosure mt-4" open>
	<summary class="h4">
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDER_TITLE'); ?>
</summary>
	<section class="com-audioarchive-soundboard-recordings" data-audioarchive-soundboard-recordings>
<div class="com-audioarchive-soundboard-recordings-header">
<p>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDINGS_DESC'); ?>
</p>
<div class="com-audioarchive-recorder-library-tools"><button type="button" class="btn btn-outline-primary" data-audioarchive-recording-new><?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_NEW'); ?></button><button type="button" class="btn btn-sm btn-outline-secondary" data-audioarchive-recording-import>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_IMPORT'); ?>
</button></div>
</div>
		<div class="com-audioarchive-soundboard-recording-editor" data-audioarchive-recording-editor>
			<div class="com-audioarchive-soundboard-recording-editor-header">
				<div>
					<strong data-audioarchive-recording-title>
</strong>
					<span class="com-audioarchive-soundboard-recording-meta" data-audioarchive-recording-meta>
</span>
				</div>
				<div class="com-audioarchive-soundboard-recording-editor-actions" role="group" aria-label="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_TOOLS'); ?>">
<button type="button" class="btn btn-outline-secondary com-audioarchive-transport-key" data-audioarchive-recording-start title="<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_START'); ?>" aria-label="<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_START'); ?>"><span aria-hidden="true">⏮</span></button>
<button
						type="button"
						class="com-audioarchive-transport-key btn btn-sm btn-primary"
						data-audioarchive-recording-play
						data-start-label="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_PLAY')); ?>"
						data-stop-label="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_STOP')); ?>"
					>
						<span aria-hidden="true" data-audioarchive-transport-icon>▶</span>
						<span class="visually-hidden" data-audioarchive-transport-label>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_PLAY'); ?>
</span>
					</button>
<button
					type="button"
					class="com-audioarchive-transport-key btn btn-danger"
					data-audioarchive-recording-record
					data-start-label="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORD')); ?>"
					data-stop-label="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORD_STOP')); ?>"
				>
					<span aria-hidden="true" data-audioarchive-transport-icon>●</span>
					<span class="visually-hidden" data-audioarchive-transport-label>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORD'); ?>
</span>
				</button>
<output class="com-audioarchive-soundboard-recording-clock" data-audioarchive-recording-clock>00:00.000</output>
<button type="button" class="btn btn-sm btn-outline-secondary" data-edit-toggle data-edit-label="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_EDIT_MODE')); ?>" data-cancel-label="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_RECORDING_CANCEL_EDIT')); ?>">
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_EDIT_MODE'); ?>
</button>
<button type="button" class="btn btn-sm btn-primary" data-edit-save hidden><?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_EDIT_SAVE'); ?></button><details class="com-audioarchive-recording-actions">
						<summary class="btn btn-sm btn-outline-secondary">
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_ACTIONS'); ?>
</summary>
						<div class="com-audioarchive-recording-actions-menu">
                            <button type="button" class="btn btn-sm btn-outline-secondary" data-recording-share hidden>
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_SHARE'); ?>
</button>
                            <button type="button" class="btn btn-sm btn-outline-secondary" data-recording-revoke hidden>
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_REVOKE'); ?>
</button>
							<button type="button" class="btn btn-sm btn-outline-secondary" data-audioarchive-recording-rename>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_RENAME'); ?>
</button>
							<button type="button" class="btn btn-sm btn-outline-secondary" data-audioarchive-recording-export>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_EXPORT'); ?>
</button>
							<button type="button" class="btn btn-sm btn-outline-secondary" data-audioarchive-recording-load-board>
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_LOAD_BOARD'); ?>
</button>
							<button type="button" class="btn btn-sm btn-outline-danger" data-audioarchive-recording-delete>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_DELETE'); ?>
</button>
						</div>
					</details><button type="button" class="btn btn-sm btn-outline-secondary" data-audioarchive-recording-undo disabled>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_UNDO'); ?>
</button>
				</div>
			</div>
            <div data-recording-share-result hidden class="my-2">
                <label class="w-100">
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_SHARE_LINK'); ?>
<input type="text" class="form-control" readonly data-recording-share-link>
</label>
                <p>
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_SHARE_HELP'); ?>
</p>
            </div>
            <div class="com-audioarchive-recording-edit-controls" data-recording-edit-controls data-labels="<?php echo $this->escape(json_encode(['layer' => Text::_('COM_AUDIOARCHIVE_RECORDING_EDIT_LAYER'), 'error' => Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_STORAGE_ERROR'), 'invalid' => Text::_('COM_AUDIOARCHIVE_RECORDING_EDIT_INVALID')])); ?>">
                
                <div class="com-audioarchive-edit-toolbar" data-edit-panel hidden>
                    
                    <div class="d-flex flex-wrap gap-2 align-items-center">
                        <label>
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_EDIT_LAYER'); ?> <select class="form-select" data-edit-layer>
</select>
</label>
                        <label>
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_EDIT_SOURCE'); ?> <select class="form-select" data-edit-pad>
</select>
</label>
                        <label class="com-audioarchive-edit-polyphony"><input type="checkbox" role="switch" data-edit-polyphony> <?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_SAMPLER_POLYPHONY'); ?></label>
                        <button type="button" class="btn btn-sm btn-outline-secondary" data-edit-undo>
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_EDIT_UNDO'); ?>
</button>
                    </div>
                </div>
                <p role="status" data-edit-message>
</p>
            </div>
<p class="small" data-recording-overdub-hint hidden><?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_OVERDUB_HINT'); ?></p>
<div class="com-audioarchive-roll-frame">			<div class="com-audioarchive-soundboard-recording-roll-toolbar">
				<span>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_ROLL'); ?>
</span>
				<div>
                    <button type="button" class="btn btn-sm btn-outline-secondary" data-audioarchive-recording-fit><?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_FIT'); ?></button>
					<button type="button" class="btn btn-sm btn-outline-secondary" data-audioarchive-recording-zoom-out aria-label="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_ZOOM_OUT'); ?>" title="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_ZOOM_OUT'); ?>">−</button>
					<button type="button" class="btn btn-sm btn-outline-secondary" data-audioarchive-recording-zoom-in aria-label="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_ZOOM_IN'); ?>" title="<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDING_ZOOM_IN'); ?>">+</button>
				</div>
			</div>
			<div class="com-audioarchive-soundboard-recording-roll-viewport" data-audioarchive-recording-roll-viewport>
				<div class="com-audioarchive-soundboard-recording-roll" data-audioarchive-recording-roll>
</div>
			</div>
		</div>
<p class="com-audioarchive-edit-help" data-edit-help hidden>
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_EDIT_HELP'); ?>
</p>
</div>

		<div class="com-audioarchive-soundboard-recording-library">
			<div class="com-audioarchive-soundboard-recording-library-actions">
				<h3>
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_RECORDINGS_TITLE'); ?>
</h3>
				<div>
					
					<input class="visually-hidden" type="file" accept="application/json,.json" data-audioarchive-recording-file>
				</div>
			</div>
			<div class="com-audioarchive-table-wrapper" style="<?php echo $this->escape($recordingsStyle); ?>">
<table class="com-audioarchive-table com-audioarchive-recordings-table">
<thead>
<tr>
<th scope="col">
<?php echo Text::_('COM_AUDIOARCHIVE_COLUMN_TITLE'); ?>
</th>
<th scope="col">
<?php echo Text::_('COM_AUDIOARCHIVE_COLUMN_DURATION'); ?>
</th>
<th scope="col">
<?php echo Text::_('COM_AUDIOARCHIVE_RECORDING_EVENT_COUNT'); ?>
</th>
<th scope="col">
<?php echo Text::_('COM_AUDIOARCHIVE_COLUMN_ACTIONS'); ?>
</th>
</tr>
</thead>
<tbody data-audioarchive-recording-list>
</tbody>
</table>
</div>
		</div>

		<p class="visually-hidden" aria-live="polite" data-audioarchive-recording-status>
</p>
	</section>
	</details>
	<?php endif; ?>

	<p class="com-audioarchive-soundboard-note">
<?php echo Text::_('COM_AUDIOARCHIVE_SOUNDBOARD_STORAGE_NOTE'); ?>
</p>
</div>
