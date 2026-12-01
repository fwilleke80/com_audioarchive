<?php

use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\HTML\HTMLHelper;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Layout\LayoutHelper;
use Joomla\CMS\Router\Route;

\defined('_JEXEC') or die;

HTMLHelper::_('behavior.formvalidator');
HTMLHelper::_('behavior.keepalive');

$renderAudioPreview = function (string $headingId): void
{
	if (
		$this->originalFile === null
		|| (int) ($this->originalFile->is_available ?? 0) !== 1
		|| $this->playbackUrl === ''
	)
	{
		return;
	}

	$escape = static fn(string $value): string => htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
	$playerId = $headingId . '-audio';
	$title = trim((string) ($this->item->title ?? '')) ?: Text::_('COM_AUDIOARCHIVE_ADMIN_PREVIEW_TITLE');
	$mime = trim((string) ($this->originalFile->mime_type ?? '')) ?: 'application/octet-stream';
	?>
	<section class="audioarchive-admin-preview" aria-labelledby="<?php echo $escape($headingId); ?>">
		<div class="audioarchive-admin-preview-copy">
			<h3 id="<?php echo $escape($headingId); ?>" class="h5"><?php echo Text::_('COM_AUDIOARCHIVE_ADMIN_PREVIEW_TITLE'); ?></h3>
			<p class="text-muted"><?php echo Text::_('COM_AUDIOARCHIVE_ADMIN_PREVIEW_DESC'); ?></p>
		</div>

		<?php
		echo LayoutHelper::render(
			'player.unified',
			[
				'audioId' => $playerId,
				'clipId' => 0,
				'normalizationClipId' => (int) $this->item->id,
				'title' => $title,
				'streamUrl' => $this->playbackUrl,
				'waveformUrl' => $this->waveformUrl,
				'spectrogramUrl' => $this->spectrogramUrl,
				'frequencyProfileUrl' => $this->frequencyProfileUrl,
				'presentation' => (string) ComponentHelper::getParams('com_audioarchive')->get('admin_player_presentation', 'featured'),
				'mime' => $mime,
				'params' => ComponentHelper::getParams('com_audioarchive'),
				'labels' => [
					'play' => Text::sprintf('COM_AUDIOARCHIVE_ADMIN_PLAYER_PLAY', $title),
					'pause' => Text::sprintf('COM_AUDIOARCHIVE_ADMIN_PLAYER_PAUSE', $title),
					'seek' => Text::_('COM_AUDIOARCHIVE_ADMIN_PLAYER_SEEK'),
					'mute' => Text::_('COM_AUDIOARCHIVE_ADMIN_PLAYER_MUTE'),
					'unmute' => Text::_('COM_AUDIOARCHIVE_ADMIN_PLAYER_UNMUTE'),
					'volume' => Text::_('COM_AUDIOARCHIVE_ADMIN_PLAYER_VOLUME'),
					'fallback' => Text::_('COM_AUDIOARCHIVE_ADMIN_PLAYER_FALLBACK'),
					'waveformLoading' => Text::_('COM_AUDIOARCHIVE_ADMIN_WAVEFORM_LOADING'),
					'spectrogramLoading' => Text::_('COM_AUDIOARCHIVE_ADMIN_SPECTROGRAM_LOADING'),
					'frequencyProfileLoading' => Text::_('COM_AUDIOARCHIVE_ADMIN_FREQUENCY_PROFILE_LOADING'),
					'analysisView' => Text::_('COM_AUDIOARCHIVE_ANALYSIS_VIEW'),
					'waveform' => Text::_('COM_AUDIOARCHIVE_ANALYSIS_WAVEFORM'),
					'spectrum' => Text::_('COM_AUDIOARCHIVE_ANALYSIS_SPECTRUM'),
					'frequencyProfile' => Text::_('COM_AUDIOARCHIVE_ANALYSIS_FREQUENCY_PROFILE'),
					'frequencyProfileSummary' => Text::_('COM_AUDIOARCHIVE_FREQUENCY_PROFILE_SUMMARY'),
					'varispeed' => Text::_('COM_AUDIOARCHIVE_PLAYER_VARISPEED'),
					'varispeedReset' => Text::_('COM_AUDIOARCHIVE_PLAYER_VARISPEED_RESET'),
					'varispeedNormal' => Text::_('COM_AUDIOARCHIVE_PLAYER_VARISPEED_NORMAL'),
					'varispeedOctave' => Text::_('COM_AUDIOARCHIVE_PLAYER_VARISPEED_OCTAVE_ABBR'),
				],
			],
			JPATH_ROOT . '/components/com_audioarchive/layouts'
		);
		?>
	</section>
	<?php
};
?>
<?php
$grants = (array) \Joomla\CMS\Factory::getApplication()->getUserState('com_audioarchive.editor.jobs', []);
if ($grants)
{
    $this->getDocument()->getWebAssetManager()->useScript('com_audioarchive.upload-analysis');
    echo \Joomla\CMS\Layout\LayoutHelper::render('contribution.processing', [
        'ids' => array_keys($grants),
        'endpoint' => Route::_('index.php?option=com_audioarchive&task=upload.processEditorJob&format=json', false),
    ], JPATH_SITE . '/components/com_audioarchive/layouts');
}
?>
<form action="<?php echo Route::_('index.php?option=com_audioarchive&view=clip&layout=edit&id=' . (int) $this->item->id); ?>" method="post" enctype="multipart/form-data" name="adminForm" id="clip-form" class="form-validate">
    <?php echo LayoutHelper::render('joomla.edit.title_alias', $this); ?>

    <div class="main-card">
        <?php echo HTMLHelper::_('uitab.startTabSet', 'clipTab', ['active' => 'details', 'recall' => true]); ?>

        <?php echo HTMLHelper::_('uitab.addTab', 'clipTab', 'details', Text::_('COM_AUDIOARCHIVE_FIELDSET_DETAILS')); ?>
            <?php $renderAudioPreview('audioarchive-admin-preview-details-heading'); ?>
            <div class="row">
                <div class="col-lg-9">
                    <?php echo $this->form->renderField('description'); ?>
                    <?php echo \Joomla\CMS\Layout\LayoutHelper::render('interaction.cover_form', ['kind' => 'clip', 'id' => (string) ($this->item->id ?? '')], JPATH_ROOT . '/components/com_audioarchive/layouts'); ?>
                </div>
                <div class="col-lg-3">
                    <?php echo $this->form->renderField('catid'); ?>
                    <?php echo $this->form->renderField('tags'); ?>
                    <?php echo $this->form->renderField('recorded_at'); ?>
                    <?php echo $this->form->renderField('normalization_mode'); ?>
                </div>
            </div>
        <?php echo HTMLHelper::_('uitab.endTab'); ?>

        <?php echo HTMLHelper::_('uitab.addTab', 'clipTab', 'metadata', Text::_('COM_AUDIOARCHIVE_METADATA')); ?>
            <?php echo $this->form->renderFieldset('metadata'); ?>
        <?php echo HTMLHelper::_('uitab.endTab'); ?>

        <?php echo HTMLHelper::_('uitab.addTab', 'clipTab', 'file', Text::_('COM_AUDIOARCHIVE_FIELDSET_FILE_INFORMATION')); ?>
            <?php if ($this->originalFile === null) : ?>
                <div class="alert alert-info"><?php echo Text::_('COM_AUDIOARCHIVE_UPLOAD_ORIGINAL_NOTICE'); ?></div>
                <?php if ($this->form->getField('audio_file') !== false) : ?>
                    <?php echo $this->form->renderField('audio_file'); ?>
                    <?php echo \Joomla\CMS\Layout\LayoutHelper::render('contribution.retention', [], JPATH_SITE . '/components/com_audioarchive/layouts'); ?>
                <?php endif; ?>
            <?php else : ?>
                <?php
                $durationMs = (int) $this->originalFile->duration_ms;
                $seconds = intdiv($durationMs, 1000);
                $duration = sprintf('%02d:%02d:%02d', intdiv($seconds, 3600), intdiv($seconds % 3600, 60), $seconds % 60);
                $fileSize = HTMLHelper::_('number.bytes', (int) $this->originalFile->file_size);
                $technicalMetadata = json_decode((string) $this->item->technical_metadata, true);
                $technicalMetadata = is_array($technicalMetadata) ? $technicalMetadata : [];
                $sampleRate = max(0, (int) ($technicalMetadata['sample_rate'] ?? 0));
                $channels = max(0, (int) ($technicalMetadata['channels'] ?? 0));
                $bitrate = max(0, (int) ($technicalMetadata['bitrate'] ?? 0));
                ?>
                <?php if ((int) $this->originalFile->is_available === 1) : ?>
                    <div class="alert alert-success"><?php echo Text::_((int) $this->originalFile->preview_quality >= 0 ? 'COM_AUDIOARCHIVE_MP3_RETIRED' : 'COM_AUDIOARCHIVE_ORIGINAL_STORED'); ?></div>
                    <?php if ($this->previewFile && (int) $this->previewFile->preview_quality >= 0) : ?>
                        <p><?php echo Text::_('COM_AUDIOARCHIVE_MP3_TITLE') . ' · VBR ' . (int) $this->previewFile->preview_quality . ' · ' . HTMLHelper::_('number.bytes', (int) $this->previewFile->file_size); ?></p>
                    <?php endif; ?>
                    <?php $renderAudioPreview('audioarchive-admin-preview-file-heading'); ?>
                <?php else : ?>
                    <div class="alert alert-danger">
                        <?php echo Text::_('COM_AUDIOARCHIVE_ORIGINAL_UNAVAILABLE'); ?>
                        <?php if (trim((string) $this->originalFile->processing_error) !== '') : ?>
                            <br><?php echo htmlspecialchars((string) $this->originalFile->processing_error, ENT_QUOTES, 'UTF-8'); ?>
                        <?php endif; ?>
                    </div>
                <?php endif; ?>
                <dl class="row">
                    <dt class="col-sm-3"><?php echo Text::_('COM_AUDIOARCHIVE_FIELD_ORIGINAL_FILENAME'); ?></dt>
                    <dd class="col-sm-9"><?php echo htmlspecialchars((string) $this->item->original_filename, ENT_QUOTES, 'UTF-8'); ?></dd>
                    <dt class="col-sm-3"><?php echo Text::_('COM_AUDIOARCHIVE_FIELD_FILE_FORMAT'); ?></dt>
                    <dd class="col-sm-9"><?php echo htmlspecialchars((string) $this->originalFile->container_format, ENT_QUOTES, 'UTF-8'); ?></dd>
                    <dt class="col-sm-3"><?php echo Text::_('COM_AUDIOARCHIVE_FIELD_AUDIO_CODEC'); ?></dt>
                    <dd class="col-sm-9"><?php echo htmlspecialchars((string) $this->originalFile->audio_codec, ENT_QUOTES, 'UTF-8'); ?></dd>
                    <dt class="col-sm-3"><?php echo Text::_('COM_AUDIOARCHIVE_FIELD_MIME_TYPE'); ?></dt>
                    <dd class="col-sm-9"><?php echo htmlspecialchars((string) $this->originalFile->mime_type, ENT_QUOTES, 'UTF-8'); ?></dd>
                    <dt class="col-sm-3"><?php echo Text::_('COM_AUDIOARCHIVE_FIELD_FILE_SIZE'); ?></dt>
                    <dd class="col-sm-9"><?php echo htmlspecialchars($fileSize, ENT_QUOTES, 'UTF-8'); ?></dd>
                    <dt class="col-sm-3"><?php echo Text::_('COM_AUDIOARCHIVE_FIELD_DURATION'); ?></dt>
                    <dd class="col-sm-9"><?php echo htmlspecialchars($duration, ENT_QUOTES, 'UTF-8'); ?></dd>
                    <dt class="col-sm-3"><?php echo Text::_('COM_AUDIOARCHIVE_FIELD_SAMPLE_RATE'); ?></dt>
                    <dd class="col-sm-9"><?php echo $sampleRate > 0 ? number_format($sampleRate) . ' Hz' : Text::_('JNONE'); ?></dd>
                    <dt class="col-sm-3"><?php echo Text::_('COM_AUDIOARCHIVE_FIELD_CHANNELS'); ?></dt>
                    <dd class="col-sm-9"><?php echo $channels > 0 ? (int) $channels : Text::_('JNONE'); ?></dd>
                    <dt class="col-sm-3"><?php echo Text::_('COM_AUDIOARCHIVE_FIELD_BITRATE'); ?></dt>
                    <dd class="col-sm-9"><?php echo $bitrate > 0 ? number_format($bitrate / 1000, 1) . ' kbit/s' : Text::_('JNONE'); ?></dd>
                    <dt class="col-sm-3"><?php echo Text::_('COM_AUDIOARCHIVE_FIELD_CHECKSUM'); ?></dt>
                    <dd class="col-sm-9"><code><?php echo htmlspecialchars((string) $this->originalFile->checksum_sha256, ENT_QUOTES, 'UTF-8'); ?></code></dd>
                </dl>

                <?php if ($this->canManageFiles && $this->form->getField('audio_file') !== false) : ?>
                    <hr>
                    <h3 class="h5"><?php echo Text::_('COM_AUDIOARCHIVE_REPLACE_ORIGINAL_TITLE'); ?></h3>
                    <div class="alert alert-warning">
                        <?php echo Text::_('COM_AUDIOARCHIVE_REPLACE_ORIGINAL_NOTICE'); ?>
                    </div>
                    <?php echo $this->form->renderField('audio_file'); ?>
                    <?php echo \Joomla\CMS\Layout\LayoutHelper::render('contribution.retention', [], JPATH_SITE . '/components/com_audioarchive/layouts'); ?>
                <?php endif; ?>

                <?php if ($this->canProcess) : ?>
                    <hr>
                    <h3 class="h5"><?php echo Text::_('COM_AUDIOARCHIVE_TECHNICAL_ACTIONS_TITLE'); ?></h3>
                    <p class="text-muted"><?php echo Text::_('COM_AUDIOARCHIVE_TECHNICAL_ACTIONS_NOTE'); ?></p>
                    <div class="btn-toolbar gap-2" role="toolbar">
                        <?php if ((int) $this->originalFile->preview_quality < 0 && (int) \Joomla\CMS\Component\ComponentHelper::getParams('com_audioarchive')->get('enable_mp3_preview', 0)) : ?>
                            <button type="button" class="btn btn-secondary" onclick="Joomla.submitbutton('clip.rebuildPreview');"><?php echo Text::_('COM_AUDIOARCHIVE_MP3_REBUILD_ONE'); ?></button>
                        <?php endif; ?>
                        <button type="button" class="btn btn-secondary" onclick="Joomla.submitbutton('clip.verify');">
                            <span class="icon-check" aria-hidden="true"></span>
                            <?php echo Text::_('COM_AUDIOARCHIVE_ACTION_VERIFY_FILE'); ?>
                        </button>
                        <button type="button" class="btn btn-secondary" onclick="Joomla.submitbutton('clip.reanalyse');">
                            <span class="icon-refresh" aria-hidden="true"></span>
                            <?php echo Text::_('COM_AUDIOARCHIVE_ACTION_REANALYSE'); ?>
                        </button>
                        <button type="button" class="btn btn-secondary" onclick="Joomla.submitbutton('clip.generateWaveform');">
                            <span class="icon-chart" aria-hidden="true"></span>
                            <?php echo Text::_((string) $this->item->waveform_status === 'available'
                                ? 'COM_AUDIOARCHIVE_ACTION_REGENERATE_WAVEFORM'
                                : 'COM_AUDIOARCHIVE_ACTION_GENERATE_WAVEFORM'); ?>
                        </button>
                        <button type="button" class="btn btn-secondary" onclick="Joomla.submitbutton('clip.generateSpectrogram');">
                            <span class="icon-eye" aria-hidden="true"></span>
                            <?php echo Text::_((string) $this->item->spectrogram_status === 'available'
                                ? 'COM_AUDIOARCHIVE_ACTION_REGENERATE_SPECTROGRAM'
                                : 'COM_AUDIOARCHIVE_ACTION_GENERATE_SPECTROGRAM'); ?>
                        </button>
						<button type="button" class="btn btn-secondary" onclick="Joomla.submitbutton('clip.generateFrequencyProfile');">
							<span class="icon-chart" aria-hidden="true"></span>
							<?php echo Text::_((string) $this->item->frequency_profile_status === 'available'
								? 'COM_AUDIOARCHIVE_ACTION_REGENERATE_FREQUENCY_PROFILE'
								: 'COM_AUDIOARCHIVE_ACTION_GENERATE_FREQUENCY_PROFILE'); ?>
						</button>
                    </div>
                <?php endif; ?>
            <?php endif; ?>

            <hr>
            <?php echo $this->form->renderField('uploaded_at'); ?>
            <?php echo $this->form->renderField('metadata_status'); ?>
            <?php echo $this->form->renderField('preview_status'); ?>
            <?php echo $this->form->renderField('waveform_status'); ?>
            <?php echo $this->form->renderField('spectrogram_status'); ?>
			<?php echo $this->form->renderField('frequency_profile_status'); ?>
            <?php echo $this->form->renderField('play_count'); ?>
            <?php echo $this->form->renderField('download_count'); ?>
        <?php echo HTMLHelper::_('uitab.endTab'); ?>

        <?php echo HTMLHelper::_('uitab.addTab', 'clipTab', 'publishing', Text::_('JGLOBAL_FIELDSET_PUBLISHING')); ?>
            <div class="row">
                <div class="col-lg-6">
                    <?php echo $this->form->renderFieldset('publishing'); ?>
                </div>
            </div>
        <?php echo HTMLHelper::_('uitab.endTab'); ?>

        <?php echo HTMLHelper::_('uitab.endTabSet'); ?>
    </div>

    <input type="hidden" name="task" value="">
    <?php echo $this->form->getInput('id'); ?>
    <?php echo HTMLHelper::_('form.token'); ?>
<?php if (\Joomla\CMS\Factory::getApplication()->getIdentity()->authorise('audioarchive.quota.override', 'com_audioarchive')) : ?>
<div class="form-check my-3"><input class="form-check-input" type="checkbox" name="quota_override_confirm" id="quota-override-confirm" value="1"><label class="form-check-label" for="quota-override-confirm"><?php echo \Joomla\CMS\Language\Text::_('COM_AUDIOARCHIVE_QUOTA_OVERRIDE_CONFIRM'); ?></label></div>
<?php endif; ?>

</form>


