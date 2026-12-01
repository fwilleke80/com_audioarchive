<?php

use Joomla\CMS\Factory;
use Joomla\CMS\HTML\HTMLHelper;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Router\Route;
use Joomla\CMS\Session\Session;

\defined('_JEXEC') or die;

HTMLHelper::_('behavior.multiselect');

$checkedSection = (string) ($this->report['checked_section'] ?? '');
$identity = Factory::getApplication()->getIdentity();
$canManageFiles = $identity->authorise('audioarchive.managefiles', 'com_audioarchive');
$canArchive = $canManageFiles && $identity->authorise('audioarchive.process', 'com_audioarchive');
$summary = (array) ($this->report['summary'] ?? []);
$issues = (array) ($this->report['issues'] ?? []);
$actionableClips = (array) ($this->report['actionable_clips'] ?? []);
$codecInventory = (array) ($this->report['codec_inventory'] ?? []);
$codecFilter = (string) ($this->report['codec_filter'] ?? '');
$codecClips = (array) ($this->report['codec_clips'] ?? []);
$staleItems = (array) ($this->report['stale_items'] ?? []);
$waveforms = (array) ($this->report['waveforms'] ?? []);
$spectrograms = (array) ($this->report['spectrograms'] ?? []);
$frequencyProfiles = (array) ($this->report['frequency_profiles'] ?? []);
$analysisQueue = (array) ($this->report['analysis_queue'] ?? []);
$archiveZipSupported = (bool) ($this->report['archive_zip_supported'] ?? false);
$archiveInboxFiles = (array) ($this->report['archive_inbox_files'] ?? []);
$archiveInspectionState = (array) ($this->report['archive_inspection'] ?? []);
$archiveInspection = (array) ($archiveInspectionState['inspection'] ?? []);
$archiveManifest = (array) ($archiveInspection['manifest'] ?? []);
$archiveCounts = (array) ($archiveInspection['counts'] ?? []);
$analysisProcessUrl = Route::_('index.php?option=com_audioarchive&task=maintenance.processAnalysisJob&format=json', false);
$analysisToken = Session::getFormToken();
$formatBytes = static function (int $bytes): string
{
	if ($bytes <= 0)
	{
		return '0 B';
	}

	$units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
	$index = min((int) floor(log($bytes, 1024)), count($units) - 1);

	return number_format($bytes / (1024 ** $index), $index === 0 ? 0 : 1) . ' ' . $units[$index];
};
$severityClasses = [
	'error' => 'bg-danger',
	'warning' => 'bg-warning text-dark',
	'info' => 'bg-info text-dark',
];
$severityKeys = [
	'error' => 'COM_AUDIOARCHIVE_MAINTENANCE_SEVERITY_ERROR',
	'warning' => 'COM_AUDIOARCHIVE_MAINTENANCE_SEVERITY_WARNING',
	'info' => 'COM_AUDIOARCHIVE_MAINTENANCE_SEVERITY_INFO',
];
$checkUrl = static fn(string $check): string => Route::_('index.php?option=com_audioarchive&view=maintenance&check=' . $check);
?>
<div class="com-audioarchive-maintenance">
	<div class="alert alert-info mb-4">
		<h2 class="h5 alert-heading"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_MANUAL_CHECKS_TITLE'); ?></h2>
		<p class="mb-0"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_MANUAL_CHECKS_TEXT'); ?></p>
	</div>

	<?php if ($canArchive) : ?>
		<div class="card mb-4">
			<div class="card-header">
				<h2 class="h4 mb-1"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_MAINTENANCE_TITLE'); ?></h2>
				<p class="mb-0 text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_MAINTENANCE_TEXT'); ?></p>
			</div>
			<div class="card-body">
				<?php if (!$archiveZipSupported) : ?>
					<div class="alert alert-warning mb-0"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_ZIP_UNAVAILABLE'); ?></div>
				<?php else : ?>
					<div class="row g-4">
						<section class="col-12 col-xl-6">
							<h3 class="h5"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_EXPORT_TITLE'); ?></h3>
							<p class="text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_EXPORT_TEXT'); ?></p>
							<form action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>" method="post">
								<div class="mb-3">
									<label class="form-label" for="audioarchive-archive-scope"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_EXPORT_SCOPE_LABEL'); ?></label>
									<select class="form-select" id="audioarchive-archive-scope" name="archive_scope">
										<option value="metadata"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_EXPORT_SCOPE_METADATA'); ?></option>
										<option value="analyses"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_EXPORT_SCOPE_ANALYSES'); ?></option>
										<option value="complete"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_EXPORT_SCOPE_COMPLETE'); ?></option>
									</select>
									<div class="form-text"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_EXPORT_SCOPE_DESC'); ?></div>
								</div>
								<div class="mb-3">
                                    <label class="form-label" for="archive-previews"><?php echo Text::_('COM_AUDIOARCHIVE_EXPORT_PREVIEWS'); ?></label>
                                    <select class="form-select" name="archive_previews" id="archive-previews" aria-describedby="archive-previews-help">
                                        <option value="default"><?php echo Text::_('COM_AUDIOARCHIVE_EXPORT_PREVIEWS_DEFAULT'); ?></option>
                                        <option value="include"><?php echo Text::_('JYES'); ?></option>
                                        <option value="exclude"><?php echo Text::_('JNO'); ?></option>
                                    </select>
                                    <div id="archive-previews-help" class="form-text"><?php echo Text::_('COM_AUDIOARCHIVE_EXPORT_PREVIEWS_HELP'); ?></div>
                                </div>
                                <input type="hidden" name="task" value="maintenance.exportArchive">
								<button type="submit" class="btn btn-primary">
									<span class="icon-download" aria-hidden="true"></span>
									<?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_EXPORT_BUTTON'); ?>
								</button>
								<?php echo HTMLHelper::_('form.token'); ?>
							</form>
						</section>

						<section class="col-12 col-xl-6 border-start-xl">
							<h3 class="h5"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_TITLE'); ?></h3>
							<p class="text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_TEXT'); ?></p>
							<form action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>" method="post" enctype="multipart/form-data">
								<div class="mb-3">
									<label class="form-label" for="audioarchive-archive-file"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_UPLOAD_LABEL'); ?></label>
									<input class="form-control" id="audioarchive-archive-file" type="file" name="archive_file" accept="application/zip,.zip">
									<div class="form-text"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_UPLOAD_DESC'); ?></div>
								</div>
								<?php if ($archiveInboxFiles !== []) : ?>
									<div class="mb-3">
										<label class="form-label" for="audioarchive-inbox-archive"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_INBOX_LABEL'); ?></label>
										<select class="form-select" id="audioarchive-inbox-archive" name="inbox_archive">
											<option value=""><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_INBOX_NONE'); ?></option>
											<?php foreach ($archiveInboxFiles as $archiveFile) : ?>
												<option value="<?php echo htmlspecialchars((string) $archiveFile['name'], ENT_QUOTES, 'UTF-8'); ?>">
													<?php echo htmlspecialchars((string) $archiveFile['name'], ENT_QUOTES, 'UTF-8'); ?>
													(<?php echo htmlspecialchars($formatBytes((int) $archiveFile['size']), ENT_QUOTES, 'UTF-8'); ?>)
												</option>
											<?php endforeach; ?>
										</select>
										<div class="form-text"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_INBOX_DESC'); ?></div>
									</div>
								<?php endif; ?>
								<input type="hidden" name="task" value="maintenance.inspectArchive">
								<button type="submit" class="btn btn-outline-primary">
									<span class="icon-search" aria-hidden="true"></span>
									<?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_INSPECT_BUTTON'); ?>
								</button>
								<?php echo HTMLHelper::_('form.token'); ?>
							</form>
						</section>
					</div>

					<?php if ($archiveInspection !== []) : ?>
						<hr class="my-4">
						<section>
							<div class="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
								<div>
									<h3 class="h5 mb-1"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_INSPECTION_TITLE'); ?></h3>
									<p class="mb-0 text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_INSPECTION_TEXT'); ?></p>
								</div>
								<form action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>" method="post">
									<input type="hidden" name="task" value="maintenance.clearArchiveInspection">
									<button type="submit" class="btn btn-sm btn-outline-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CLEAR_BUTTON'); ?></button>
									<?php echo HTMLHelper::_('form.token'); ?>
								</form>
							</div>

							<div class="row g-3 mb-4">
								<?php foreach ([
									[Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CREATED_AT'), (string) ($archiveManifest['created_at_utc'] ?? '—')],
									[Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_COMPONENT_VERSION'), (string) ($archiveManifest['component_version'] ?? '—')],
									[Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_SCOPE'), Text::_('COM_AUDIOARCHIVE_ARCHIVE_EXPORT_SCOPE_' . strtoupper((string) ($archiveInspection['scope'] ?? 'metadata')))],
									[Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CLIPS'), (string) (int) ($archiveCounts['clips'] ?? 0)],
									[Text::_('COM_AUDIOARCHIVE_EXPORT_PREVIEWS'), Text::_(!empty($archiveManifest['includes']['preview_files']) ? 'JYES' : 'JNO')],
                                    [Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_ARCHIVE_SIZE'), $formatBytes((int) ($archiveInspection['archive_size'] ?? 0))],
									[Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_UNCOMPRESSED_SIZE'), $formatBytes((int) ($archiveInspection['uncompressed_size'] ?? 0))],
								] as [$label, $value]) : ?>
									<div class="col-6 col-lg-4 col-xxl-2">
										<div class="border rounded p-3 h-100">
											<div class="small text-body-secondary mb-1"><?php echo htmlspecialchars($label, ENT_QUOTES, 'UTF-8'); ?></div>
											<div class="fw-semibold text-break"><?php echo htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); ?></div>
										</div>
									</div>
								<?php endforeach; ?>
							</div>

							<div class="alert alert-success">
								<?php echo Text::sprintf('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CHECKSUMS_VERIFIED', (int) ($archiveInspection['checksums_verified'] ?? 0)); ?>
							</div>
							<?php foreach ((array) ($archiveInspection['warnings'] ?? []) as $warning) : ?>
								<div class="alert alert-warning"><?php echo htmlspecialchars((string) $warning, ENT_QUOTES, 'UTF-8'); ?></div>
							<?php endforeach; ?>

							<form action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>" method="post">
								<div class="row g-3">
									<div class="col-12 col-lg-6">
										<label class="form-label" for="audioarchive-restore-mode"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_MODE_LABEL'); ?></label>
										<select class="form-select" id="audioarchive-restore-mode" name="restore_mode">
											<option value="empty"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_MODE_EMPTY'); ?></option>
											<option value="merge"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_MODE_MERGE'); ?></option>
											<option value="replace"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_MODE_REPLACE'); ?></option>
										</select>
										<div class="form-text"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_MODE_DESC'); ?></div>
									</div>
									<div class="col-12 col-lg-6">
										<label class="form-label" for="audioarchive-conflict-policy"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CONFLICT_LABEL'); ?></label>
										<select class="form-select" id="audioarchive-conflict-policy" name="conflict_policy">
											<option value="skip"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CONFLICT_SKIP'); ?></option>
											<option value="metadata"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CONFLICT_METADATA'); ?></option>
											<option value="all"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CONFLICT_ALL'); ?></option>
										</select>
										<div class="form-text"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CONFLICT_DESC'); ?></div>
									</div>
								</div>
								<div class="form-check mt-3">
									<input class="form-check-input" type="checkbox" value="1" id="audioarchive-restore-configuration" name="restore_configuration">
									<label class="form-check-label" for="audioarchive-restore-configuration"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CONFIGURATION_LABEL'); ?></label>
									<div class="form-text"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CONFIGURATION_DESC'); ?></div>
								</div>
								<div class="form-check mt-3 mb-3">
									<input class="form-check-input" type="checkbox" value="1" id="audioarchive-confirm-restore" name="confirm_restore" required>
									<label class="form-check-label fw-semibold" for="audioarchive-confirm-restore"><?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CONFIRM_LABEL'); ?></label>
								</div>
								<?php if ($this->getCurrentUser()->authorise('audioarchive.quota.override', 'com_audioarchive')) : ?>
<div class="form-check my-3"><input class="form-check-input" type="checkbox" name="quota_override_confirm" id="archive-quota-override" value="1"><label class="form-check-label" for="archive-quota-override"><?php echo Text::_('COM_AUDIOARCHIVE_QUOTA_OVERRIDE_CONFIRM'); ?></label></div>
<?php endif; ?>
<input type="hidden" name="task" value="maintenance.restoreArchive">
								<button type="submit" class="btn btn-danger" onclick="return confirm(<?php echo htmlspecialchars(json_encode(Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_CONFIRM_DIALOG')), ENT_QUOTES, 'UTF-8'); ?>);">
									<span class="icon-upload" aria-hidden="true"></span>
									<?php echo Text::_('COM_AUDIOARCHIVE_ARCHIVE_IMPORT_RESTORE_BUTTON'); ?>
								</button>
								<?php echo HTMLHelper::_('form.token'); ?>
							</form>
						</section>
					<?php endif; ?>
				<?php endif; ?>
			</div>
		</div>
	<?php endif; ?>

	<div
		class="card mb-4"
		data-audioarchive-analysis-maintenance
		data-process-url="<?php echo htmlspecialchars($analysisProcessUrl, ENT_QUOTES, 'UTF-8'); ?>"
		data-token-name="<?php echo htmlspecialchars($analysisToken, ENT_QUOTES, 'UTF-8'); ?>"
		data-progress-template="<?php echo htmlspecialchars(Text::_('COM_AUDIOARCHIVE_ANALYSIS_PROCESS_PROGRESS'), ENT_QUOTES, 'UTF-8'); ?>"
		data-failure-text="<?php echo htmlspecialchars(Text::_('COM_AUDIOARCHIVE_ANALYSIS_PROCESS_AJAX_FAILED'), ENT_QUOTES, 'UTF-8'); ?>"
		data-complete-text="<?php echo htmlspecialchars(Text::_('COM_AUDIOARCHIVE_ANALYSIS_PROCESS_COMPLETE'), ENT_QUOTES, 'UTF-8'); ?>"
		data-state-pending="<?php echo htmlspecialchars(Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_STATE_PENDING'), ENT_QUOTES, 'UTF-8'); ?>"
		data-state-processing="<?php echo htmlspecialchars(Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_STATE_PROCESSING'), ENT_QUOTES, 'UTF-8'); ?>"
		data-state-finished="<?php echo htmlspecialchars(Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_STATE_FINISHED'), ENT_QUOTES, 'UTF-8'); ?>"
		data-state-failed="<?php echo htmlspecialchars(Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_STATE_FAILED'), ENT_QUOTES, 'UTF-8'); ?>"
	>
		<div class="card-header">
			<h2 class="h4 mb-1"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_MAINTENANCE_TITLE'); ?></h2>
			<p class="mb-0 text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_MAINTENANCE_TEXT'); ?></p>
		</div>
		<div class="card-body">
            <?php if ((int) \Joomla\CMS\Component\ComponentHelper::getParams('com_audioarchive')->get('enable_mp3_preview', 0)) : ?>
                <form method="post" action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>" class="mb-4">
                    <h3 class="h5"><?php echo Text::_('COM_AUDIOARCHIVE_MP3_TITLE'); ?></h3>
                    <p><?php $counts = $this->report['audio_files']; echo Text::sprintf('COM_AUDIOARCHIVE_FILE_COUNTS', (int) $counts->originals, (int) $counts->previews, (int) $counts->sole_mp3); ?></p>
                    <input type="hidden" name="task" value="maintenance.queuePreviews">
                    <button class="btn btn-secondary" name="preview_mode" value="missing"><?php echo Text::_('COM_AUDIOARCHIVE_MP3_MISSING'); ?></button>
                    <button class="btn btn-outline-secondary" name="preview_mode" value="all"><?php echo Text::_('COM_AUDIOARCHIVE_MP3_REBUILD'); ?></button>
                    <?php echo HTMLHelper::_('form.token'); ?>
                </form>
                <?php if ($canManageFiles) : ?>
                <form method="post" action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>" class="mb-4">
                <input type="hidden" name="task" value="maintenance.queueFileCleanup"><label class="form-label"><?php echo Text::_('COM_AUDIOARCHIVE_FILE_ACTION'); ?>
<select class="form-select" name="batch[file_action]">
<option value="">—</option>
<option value="remove_original"><?php echo Text::_('COM_AUDIOARCHIVE_REMOVE_ORIGINAL'); ?></option>
<option value="remove_preview"><?php echo Text::_('COM_AUDIOARCHIVE_REMOVE_PREVIEW'); ?></option>
</select></label>
<label class="d-block"><input type="checkbox" name="batch[confirm_files]" value="1"> <?php echo Text::_('COM_AUDIOARCHIVE_FILES_CONFIRM'); ?></label>
                <button type="submit" class="btn btn-outline-danger"><?php echo Text::_('COM_AUDIOARCHIVE_QUEUE_CLEANUP'); ?></button>
                <?php echo HTMLHelper::_('form.token'); ?></form>
                <?php endif; ?>
            <?php endif; ?>
			<?php foreach ([
				[
					'type' => 'waveform',
					'summary' => $waveforms,
					'title' => 'COM_AUDIOARCHIVE_WAVEFORM_MAINTENANCE_TITLE',
					'text' => 'COM_AUDIOARCHIVE_WAVEFORM_MAINTENANCE_TEXT',
					'task' => 'maintenance.queueWaveforms',
					'mode_name' => 'waveform_mode',
					'queue_missing' => 'COM_AUDIOARCHIVE_WAVEFORM_QUEUE_MISSING',
					'queue_stale' => 'COM_AUDIOARCHIVE_WAVEFORM_QUEUE_STALE',
					'retry_failed' => 'COM_AUDIOARCHIVE_WAVEFORM_RETRY_FAILED',
					'regenerate' => 'COM_AUDIOARCHIVE_WAVEFORM_REGENERATE_ALL',
					'regenerate_confirm' => 'COM_AUDIOARCHIVE_WAVEFORM_REGENERATE_ALL_CONFIRM',
					'delete_task' => 'maintenance.deleteWaveforms',
					'delete' => 'COM_AUDIOARCHIVE_WAVEFORM_DELETE_ALL',
					'delete_confirm' => 'COM_AUDIOARCHIVE_WAVEFORM_DELETE_ALL_CONFIRM',
					'status_prefix' => 'COM_AUDIOARCHIVE_WAVEFORM_STATUS_',
				],
				[
					'type' => 'spectrogram',
					'summary' => $spectrograms,
					'title' => 'COM_AUDIOARCHIVE_SPECTROGRAM_MAINTENANCE_TITLE',
					'text' => 'COM_AUDIOARCHIVE_SPECTROGRAM_MAINTENANCE_TEXT',
					'task' => 'maintenance.queueSpectrograms',
					'mode_name' => 'spectrogram_mode',
					'queue_missing' => 'COM_AUDIOARCHIVE_SPECTROGRAM_QUEUE_MISSING',
					'queue_stale' => 'COM_AUDIOARCHIVE_SPECTROGRAM_QUEUE_STALE',
					'retry_failed' => 'COM_AUDIOARCHIVE_SPECTROGRAM_RETRY_FAILED',
					'regenerate' => 'COM_AUDIOARCHIVE_SPECTROGRAM_REGENERATE_ALL',
					'regenerate_confirm' => 'COM_AUDIOARCHIVE_SPECTROGRAM_REGENERATE_ALL_CONFIRM',
					'delete_task' => 'maintenance.deleteSpectrograms',
					'delete' => 'COM_AUDIOARCHIVE_SPECTROGRAM_DELETE_ALL',
					'delete_confirm' => 'COM_AUDIOARCHIVE_SPECTROGRAM_DELETE_ALL_CONFIRM',
					'status_prefix' => 'COM_AUDIOARCHIVE_SPECTROGRAM_STATUS_',
				],
				[
					'type' => 'frequency_profile',
					'summary' => $frequencyProfiles,
					'title' => 'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_MAINTENANCE_TITLE',
					'text' => 'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_MAINTENANCE_TEXT',
					'task' => 'maintenance.queueFrequencyProfiles',
					'mode_name' => 'frequency_profile_mode',
					'queue_missing' => 'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_QUEUE_MISSING',
					'queue_stale' => 'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_QUEUE_STALE',
					'retry_failed' => 'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_RETRY_FAILED',
					'regenerate' => 'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_REGENERATE_ALL',
					'regenerate_confirm' => 'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_REGENERATE_ALL_CONFIRM',
					'delete_task' => 'maintenance.deleteFrequencyProfiles',
					'delete' => 'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_DELETE_ALL',
					'delete_confirm' => 'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_DELETE_ALL_CONFIRM',
					'status_prefix' => 'COM_AUDIOARCHIVE_FREQUENCY_PROFILE_STATUS_',
				],
			] as $analysisSection) : ?>
				<?php
				$analysisSummary = (array) $analysisSection['summary'];
				$recordCount = array_sum(array_map(
					'intval',
					array_intersect_key($analysisSummary, array_flip(['available', 'pending', 'failed', 'stale']))
				));
				?>
				<section class="<?php echo $analysisSection['type'] !== 'waveform' ? 'border-top pt-4 mt-4' : ''; ?>">
					<h3 class="h5 mb-1"><?php echo Text::_($analysisSection['title']); ?></h3>
					<p class="text-body-secondary"><?php echo Text::_($analysisSection['text']); ?></p>

					<div class="row g-3 mb-3">
						<?php foreach (['available', 'missing', 'pending', 'failed', 'stale', 'queued'] as $key) : ?>
							<div class="col-6 col-md-4 col-xl">
								<div class="border rounded p-3 h-100">
									<div class="h3 mb-1"><?php echo (int) ($analysisSummary[$key] ?? 0); ?></div>
									<div class="small text-body-secondary"><?php echo Text::_($analysisSection['status_prefix'] . strtoupper($key)); ?></div>
								</div>
							</div>
						<?php endforeach; ?>
						<div class="col-6 col-md-4 col-xl">
							<div class="border rounded p-3 h-100">
								<div class="h3 mb-1"><?php echo htmlspecialchars($formatBytes((int) ($analysisSummary['disk_usage'] ?? 0)), ENT_QUOTES, 'UTF-8'); ?></div>
								<div class="small text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_DISK_USAGE'); ?></div>
							</div>
						</div>
					</div>

					<div class="d-flex flex-wrap gap-2 align-items-start">
						<form action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>" method="post" class="d-flex flex-wrap gap-2">
							<input type="hidden" name="task" value="<?php echo htmlspecialchars($analysisSection['task'], ENT_QUOTES, 'UTF-8'); ?>">
							<button type="submit" name="<?php echo htmlspecialchars($analysisSection['mode_name'], ENT_QUOTES, 'UTF-8'); ?>" value="missing" class="btn btn-outline-primary" <?php echo (int) ($analysisSummary['missing'] ?? 0) <= 0 ? 'disabled' : ''; ?>>
								<?php echo Text::_($analysisSection['queue_missing']); ?>
							</button>
							<button type="submit" name="<?php echo htmlspecialchars($analysisSection['mode_name'], ENT_QUOTES, 'UTF-8'); ?>" value="stale" class="btn btn-outline-primary" <?php echo (int) ($analysisSummary['stale'] ?? 0) <= 0 ? 'disabled' : ''; ?>>
								<?php echo Text::_($analysisSection['queue_stale']); ?>
							</button>
							<button type="submit" name="<?php echo htmlspecialchars($analysisSection['mode_name'], ENT_QUOTES, 'UTF-8'); ?>" value="failed" class="btn btn-outline-primary" <?php echo (int) ($analysisSummary['failed'] ?? 0) <= 0 ? 'disabled' : ''; ?>>
								<?php echo Text::_($analysisSection['retry_failed']); ?>
							</button>
							<button
								type="submit"
								name="<?php echo htmlspecialchars($analysisSection['mode_name'], ENT_QUOTES, 'UTF-8'); ?>"
								value="all"
								class="btn btn-warning"
								onclick="return confirm(<?php echo htmlspecialchars(json_encode(Text::_($analysisSection['regenerate_confirm'])), ENT_QUOTES, 'UTF-8'); ?>);"
							>
								<span class="icon-refresh" aria-hidden="true"></span>
								<?php echo Text::_($analysisSection['regenerate']); ?>
							</button>
							<?php echo HTMLHelper::_('form.token'); ?>
						</form>
						<?php if ($canManageFiles) : ?>
							<form action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>" method="post">
								<input type="hidden" name="task" value="<?php echo htmlspecialchars($analysisSection['delete_task'], ENT_QUOTES, 'UTF-8'); ?>">
								<button
									type="submit"
									class="btn btn-danger"
									<?php echo $recordCount <= 0 && (int) ($analysisSummary['disk_usage'] ?? 0) <= 0 ? 'disabled' : ''; ?>
									onclick="return confirm(<?php echo htmlspecialchars(json_encode(Text::_($analysisSection['delete_confirm'])), ENT_QUOTES, 'UTF-8'); ?>);"
								>
									<span class="icon-trash" aria-hidden="true"></span>
									<?php echo Text::_($analysisSection['delete']); ?>
								</button>
								<?php echo HTMLHelper::_('form.token'); ?>
							</form>
						<?php endif; ?>
					</div>
				</section>
			<?php endforeach; ?>

			<div class="d-flex flex-wrap align-items-center gap-3 border-top pt-4 mt-4">
				<button
					type="button"
					class="btn btn-primary"
					data-audioarchive-process-analyses
					<?php echo !in_array('pending', array_column($analysisQueue, 'state'), true) ? 'disabled' : ''; ?>
				>
					<span class="icon-play" aria-hidden="true"></span>
					<?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_PROCESS_QUEUE'); ?>
				</button>
				<div class="flex-grow-1" style="min-width: 16rem;">
					<div
						class="progress"
						role="progressbar"
						aria-label="<?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_PROCESS_PROGRESS_LABEL'); ?>"
						aria-valuemin="0"
						aria-valuemax="100"
						aria-valuenow="0"
						data-audioarchive-analysis-progress
						hidden
					>
						<div class="progress-bar" style="width: 0%" data-audioarchive-analysis-progress-bar></div>
					</div>
					<div class="small text-body-secondary mt-1" data-audioarchive-analysis-status aria-live="polite"></div>
				</div>
			</div>

			<section class="border-top pt-4 mt-4">
				<h3 class="h5 mb-1"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_LIST_TITLE'); ?></h3>
				<p class="text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_LIST_TEXT'); ?></p>

				<?php if ($analysisQueue === []) : ?>
					<p class="mb-0 text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_EMPTY'); ?></p>
				<?php else : ?>
					<form method="post" action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>">
                        <input type="hidden" name="task" value="maintenance.clearQueue">
                        <?php echo HTMLHelper::_('form.token'); ?>
                        <div class="d-flex flex-wrap gap-2 align-items-center mb-3">
                            <label for="queue-scope"><?php echo Text::_('COM_AUDIOARCHIVE_QUEUE_SCOPE'); ?></label>
                            <select class="form-select w-auto" id="queue-scope" name="queue_scope">
                                <?php foreach ([
                                    'selected' => 'QUEUE_SELECTED', 'mp3_sources' => 'QUEUE_MP3_SOURCES',
                                    'preview' => 'MP3_TITLE', 'waveform' => 'ANALYSIS_WAVEFORM',
                                    'spectrogram' => 'ANALYSIS_SPECTRUM', 'frequency_profile' => 'ANALYSIS_FREQUENCY_PROFILE',
                                    'remove_original' => 'REMOVE_ORIGINAL', 'remove_preview' => 'REMOVE_PREVIEW',
                                    'all' => 'QUEUE_ALL',
                                ] as $value => $key) : ?>
                                    <option value="<?php echo $value; ?>"><?php echo Text::_('COM_AUDIOARCHIVE_' . $key); ?></option>
                                <?php endforeach; ?>
                            </select>
                            <button type="submit" class="btn btn-outline-danger"><?php echo Text::_('COM_AUDIOARCHIVE_QUEUE_CANCEL'); ?></button>
                        </div>
                    <div class="table-responsive">
						<table class="table table-striped table-hover align-middle mb-0">
							<thead>
								<tr>
									<th scope="col"><?php echo Text::_('JSELECT'); ?></th>
                                    <th scope="col" class="text-end"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_COLUMN_POSITION'); ?></th>
									<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_COLUMN_CLIP'); ?></th>
									<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_COLUMN_FILENAME'); ?></th>
									<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_COLUMN_ANALYSIS'); ?></th>
									<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_COLUMN_STATE'); ?></th>
									<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_COLUMN_QUEUED'); ?></th>
									<th scope="col" class="text-end"><?php echo Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_COLUMN_ATTEMPTS'); ?></th>
								</tr>
							</thead>
							<tbody>
								<?php foreach ($analysisQueue as $position => $job) : ?>
									<?php
									$clipId = (int) ($job['clip_id'] ?? 0);
									$clipTitle = trim((string) ($job['clip_title'] ?? ''));
									$originalFilename = trim((string) ($job['original_filename'] ?? ''));
									$analysisType = strtolower((string) ($job['analysis_type'] ?? ''));
									$state = strtolower((string) ($job['state'] ?? 'pending'));
									$analysisLabel = match ($analysisType)
									{
										'preview' => Text::_('COM_AUDIOARCHIVE_MP3_TITLE'),
										'remove_original' => Text::_('COM_AUDIOARCHIVE_REMOVE_ORIGINAL'),
										'remove_preview' => Text::_('COM_AUDIOARCHIVE_REMOVE_PREVIEW'),
                                        'waveform' => Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_TYPE_WAVEFORM'),
										'spectrogram' => Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_TYPE_SPECTROGRAM'),
										'frequency_profile' => Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_TYPE_FREQUENCY_PROFILE'),
										default => $analysisType !== '' ? $analysisType : Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_TYPE_UNKNOWN'),
									};
									$stateLabel = $state === 'running'
										? Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_STATE_PROCESSING')
										: Text::_('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_STATE_PENDING');
									$stateClass = $state === 'running' ? 'bg-warning text-dark' : 'bg-secondary';
									$clipLabel = $clipTitle !== '' ? $clipTitle : Text::sprintf('COM_AUDIOARCHIVE_ANALYSIS_QUEUE_CLIP_FALLBACK', $clipId);
									?>
									<tr
										class="<?php echo $state === 'running' ? 'table-primary' : ''; ?>"
										data-audioarchive-analysis-job-id="<?php echo (int) ($job['id'] ?? 0); ?>"
										data-audioarchive-analysis-job-state="<?php echo htmlspecialchars($state, ENT_QUOTES, 'UTF-8'); ?>"
									>
										<td>
                                            <?php if ($state === 'pending') : ?>
                                                <input type="checkbox" name="job_ids[]" value="<?php echo (int) $job['id']; ?>" aria-label="<?php echo htmlspecialchars($clipLabel . ' · ' . $analysisLabel, ENT_QUOTES, 'UTF-8'); ?>">
                                            <?php endif; ?>
                                        </td>
                                        <td class="text-end"><?php echo (int) $position + 1; ?></td>
										<td>
											<?php if ($clipId > 0) : ?>
												<a href="<?php echo Route::_('index.php?option=com_audioarchive&task=clip.edit&id=' . $clipId); ?>">
													<?php echo htmlspecialchars($clipLabel, ENT_QUOTES, 'UTF-8'); ?>
												</a>
											<?php else : ?>
												<?php echo htmlspecialchars($clipLabel, ENT_QUOTES, 'UTF-8'); ?>
											<?php endif; ?>
										</td>
										<td class="text-break"><?php echo $originalFilename !== '' ? htmlspecialchars($originalFilename, ENT_QUOTES, 'UTF-8') : '&mdash;'; ?></td>
										<td><?php echo htmlspecialchars($analysisLabel, ENT_QUOTES, 'UTF-8'); ?></td>
										<td><span class="badge <?php echo $stateClass; ?>" data-audioarchive-analysis-job-status><?php echo htmlspecialchars($stateLabel, ENT_QUOTES, 'UTF-8'); ?></span></td>
										<td><?php echo HTMLHelper::_('date', (string) ($job['created'] ?? ''), Text::_('DATE_FORMAT_LC4')); ?></td>
										<td
											class="text-end"
											data-audioarchive-analysis-job-attempts="<?php echo (int) ($job['attempts'] ?? 0); ?>"
											data-audioarchive-analysis-job-maximum-attempts="<?php echo (int) ($job['maximum_attempts'] ?? 0); ?>"
										><?php echo (int) ($job['attempts'] ?? 0); ?> / <?php echo (int) ($job['maximum_attempts'] ?? 0); ?></td>
									</tr>
								<?php endforeach; ?>
							</tbody>
						</table>
					</div>
				</form>
                <?php endif; ?>
			</section>
		</div>
	</div>

	<div class="row g-3 mb-4">
		<?php foreach ([
			['id' => 'integrity', 'title' => 'COM_AUDIOARCHIVE_MAINTENANCE_CHECK_INTEGRITY_TITLE', 'text' => 'COM_AUDIOARCHIVE_MAINTENANCE_CHECK_INTEGRITY_TEXT'],
			['id' => 'codecs', 'title' => 'COM_AUDIOARCHIVE_MAINTENANCE_CHECK_CODECS_TITLE', 'text' => 'COM_AUDIOARCHIVE_MAINTENANCE_CHECK_CODECS_TEXT'],
			['id' => 'stale', 'title' => 'COM_AUDIOARCHIVE_MAINTENANCE_CHECK_STALE_TITLE', 'text' => 'COM_AUDIOARCHIVE_MAINTENANCE_CHECK_STALE_TEXT'],
		] as $check) : ?>
			<div class="col-12 col-lg-4">
				<div class="card h-100<?php echo $checkedSection === $check['id'] ? ' border-primary' : ''; ?>">
					<div class="card-body d-flex flex-column">
						<h2 class="h5"><?php echo Text::_($check['title']); ?></h2>
						<p class="text-body-secondary flex-grow-1"><?php echo Text::_($check['text']); ?></p>
						<a class="btn <?php echo $checkedSection === $check['id'] ? 'btn-primary' : 'btn-outline-primary'; ?> align-self-start" href="<?php echo $checkUrl($check['id']); ?>">
							<?php echo Text::_($checkedSection === $check['id'] ? 'COM_AUDIOARCHIVE_MAINTENANCE_CHECK_AGAIN' : 'COM_AUDIOARCHIVE_MAINTENANCE_CHECK_NOW'); ?>
						</a>
					</div>
				</div>
			</div>
		<?php endforeach; ?>
	</div>

	<?php if ($checkedSection !== '') : ?>
		<p class="text-body-secondary">
			<?php echo Text::sprintf(
				'COM_AUDIOARCHIVE_MAINTENANCE_SCAN_TIME',
				htmlspecialchars((string) ($this->report['checked_at'] ?? ''), ENT_QUOTES, 'UTF-8')
			); ?>
		</p>
	<?php endif; ?>

	<?php if ($checkedSection === 'codecs') : ?>
		<div class="card mb-4">
			<div class="card-header">
				<h2 class="h4 mb-1"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CODEC_TITLE'); ?></h2>
				<p class="mb-0 text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CODEC_TEXT'); ?></p>
			</div>
			<?php if ($codecInventory === []) : ?>
				<div class="card-body text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CODEC_EMPTY'); ?></div>
			<?php else : ?>
				<div class="table-responsive">
					<table class="table table-striped align-middle mb-0">
						<thead>
							<tr>
								<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CODEC'); ?></th>
								<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CONTAINER'); ?></th>
								<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_EXTENSION'); ?></th>
								<th scope="col" class="text-end"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CLIP_COUNT'); ?></th>
								<th scope="col" class="text-end"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_TOTAL_SIZE'); ?></th>
							</tr>
						</thead>
						<tbody>
							<?php foreach ($codecInventory as $row) : ?>
								<?php $filterValue = (string) $row['codec_filter']; ?>
								<tr>
									<th scope="row">
										<a href="<?php echo Route::_('index.php?option=com_audioarchive&view=maintenance&check=codecs&codec=' . rawurlencode($filterValue)); ?>">
											<?php echo (string) $row['codec'] !== '' ? htmlspecialchars((string) $row['codec'], ENT_QUOTES, 'UTF-8') : Text::_('COM_AUDIOARCHIVE_MAINTENANCE_UNKNOWN_CODEC'); ?>
										</a>
									</th>
									<td><?php echo htmlspecialchars((string) ($row['container'] ?: '—'), ENT_QUOTES, 'UTF-8'); ?></td>
									<td><code><?php echo htmlspecialchars((string) ($row['extension'] ?: '—'), ENT_QUOTES, 'UTF-8'); ?></code></td>
									<td class="text-end"><?php echo (int) $row['clip_count']; ?></td>
									<td class="text-end"><?php echo htmlspecialchars($formatBytes((int) $row['total_size']), ENT_QUOTES, 'UTF-8'); ?></td>
								</tr>
							<?php endforeach; ?>
						</tbody>
					</table>
				</div>
			<?php endif; ?>

			<?php if ($codecFilter !== '') : ?>
				<div class="card-header border-top d-flex flex-wrap justify-content-between align-items-center gap-2">
					<h3 class="h5 mb-0">
						<?php echo Text::sprintf(
							'COM_AUDIOARCHIVE_MAINTENANCE_CODEC_CLIPS_TITLE',
							$codecFilter === '__unknown__' ? Text::_('COM_AUDIOARCHIVE_MAINTENANCE_UNKNOWN_CODEC') : htmlspecialchars($codecFilter, ENT_QUOTES, 'UTF-8')
						); ?>
					</h3>
					<a class="btn btn-sm btn-outline-secondary" href="<?php echo $checkUrl('codecs'); ?>"><?php echo Text::_('JCLEAR'); ?></a>
				</div>
				<?php if ($codecClips === []) : ?>
					<div class="card-body text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CODEC_CLIPS_EMPTY'); ?></div>
				<?php else : ?>
					<div class="table-responsive">
						<table class="table align-middle mb-0">
							<thead>
								<tr>
									<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_CLIP'); ?></th>
									<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_FILENAME'); ?></th>
									<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CONTAINER'); ?></th>
									<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_DURATION'); ?></th>
									<th scope="col" class="text-end"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_TOTAL_SIZE'); ?></th>
								</tr>
							</thead>
							<tbody>
								<?php foreach ($codecClips as $clip) : ?>
									<?php
									$seconds = max(0, intdiv((int) $clip->duration_ms, 1000));
									$duration = sprintf('%d:%02d', intdiv($seconds, 60), $seconds % 60);
									?>
									<tr>
										<th scope="row"><a href="<?php echo Route::_('index.php?option=com_audioarchive&task=clip.edit&id=' . (int) $clip->id); ?>"><?php echo htmlspecialchars((string) $clip->title, ENT_QUOTES, 'UTF-8'); ?></a><div class="small text-body-secondary">#<?php echo (int) $clip->id; ?></div></th>
										<td><?php echo htmlspecialchars((string) $clip->original_filename, ENT_QUOTES, 'UTF-8'); ?></td>
										<td><?php echo htmlspecialchars((string) ($clip->container_format ?: '—'), ENT_QUOTES, 'UTF-8'); ?> <code><?php echo htmlspecialchars((string) ($clip->file_extension ?: ''), ENT_QUOTES, 'UTF-8'); ?></code></td>
										<td><?php echo htmlspecialchars($duration, ENT_QUOTES, 'UTF-8'); ?></td>
										<td class="text-end"><?php echo htmlspecialchars($formatBytes((int) $clip->file_size), ENT_QUOTES, 'UTF-8'); ?></td>
									</tr>
								<?php endforeach; ?>
							</tbody>
						</table>
					</div>
				<?php endif; ?>
			<?php endif; ?>
		</div>
	<?php endif; ?>

	<?php if ($checkedSection === 'stale') : ?>
		<form action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>" method="post" id="adminForm" name="adminForm">
			<div class="card mb-4" id="audioarchive-stale-files">
				<div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
					<div>
						<h2 class="h4 mb-1"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_STALE_TITLE'); ?></h2>
						<p class="mb-0 text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_STALE_TEXT'); ?></p>
					</div>
					<?php if ($staleItems !== [] && $canManageFiles) : ?>
						<button type="button" id="audioarchive-delete-stale" class="btn btn-danger"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_STALE_DELETE_SELECTED'); ?></button>
					<?php endif; ?>
				</div>
				<div id="audioarchive-stale-progress" class="alert alert-info m-3 d-none" role="status" aria-live="polite"></div>
				<?php if ($staleItems === []) : ?>
					<div class="card-body"><div class="alert alert-success mb-0"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_STALE_EMPTY'); ?></div></div>
				<?php else : ?>
					<div class="table-responsive">
						<table class="table align-middle mb-0">
							<thead><tr>
								<th scope="col" class="w-1 text-center"><input type="checkbox" class="form-check-input" aria-label="<?php echo Text::_('JGLOBAL_CHECK_ALL'); ?>" onclick="document.querySelectorAll('input[name=&quot;stale[]&quot;]').forEach((item) => item.checked = this.checked);"></th>
								<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_STALE_REASON'); ?></th>
								<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_STALE_ROLE'); ?></th>
								<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_CLIP'); ?></th>
								<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_STORAGE_KEY'); ?></th>
								<th scope="col" class="text-end"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_TOTAL_SIZE'); ?></th>
							</tr></thead>
							<tbody>
								<?php foreach ($staleItems as $item) : ?>
									<tr>
										<td class="text-center"><input type="checkbox" class="form-check-input" name="stale[]" value="<?php echo htmlspecialchars((string) $item['token'], ENT_QUOTES, 'UTF-8'); ?>" aria-label="<?php echo htmlspecialchars((string) $item['storage_key'], ENT_QUOTES, 'UTF-8'); ?>"></td>
										<th scope="row"><?php echo Text::_((string) $item['reason']); ?></th>
										<td><span class="badge text-bg-secondary"><?php echo htmlspecialchars((string) $item['role'], ENT_QUOTES, 'UTF-8'); ?></span></td>
										<td>
											<?php if ((int) $item['clip_id'] > 0) : ?>
												<a href="<?php echo Route::_('index.php?option=com_audioarchive&task=clip.edit&id=' . (int) $item['clip_id']); ?>"><?php echo htmlspecialchars((string) ($item['clip_title'] ?: '#' . $item['clip_id']), ENT_QUOTES, 'UTF-8'); ?></a>
												<?php if ((string) $item['original_filename'] !== '') : ?><div class="small text-body-secondary"><?php echo htmlspecialchars((string) $item['original_filename'], ENT_QUOTES, 'UTF-8'); ?></div><?php endif; ?>
											<?php else : ?><span class="text-body-secondary"><?php echo Text::_('JNONE'); ?></span><?php endif; ?>
										</td>
										<td><code class="text-break"><?php echo htmlspecialchars((string) $item['storage_key'], ENT_QUOTES, 'UTF-8'); ?></code></td>
										<td class="text-end"><?php echo htmlspecialchars($formatBytes((int) $item['size']), ENT_QUOTES, 'UTF-8'); ?></td>
									</tr>
								<?php endforeach; ?>
							</tbody>
						</table>
					</div>
				<?php endif; ?>
			</div>
			<?php echo HTMLHelper::_('form.token'); ?>
		</form>
	<?php endif; ?>

	<?php if ($checkedSection === 'integrity') : ?>
		<div class="row g-3 mb-4">
			<?php foreach ([
				['clips', 'COM_AUDIOARCHIVE_MAINTENANCE_SUMMARY_CLIPS'],
				['original_records', 'COM_AUDIOARCHIVE_MAINTENANCE_SUMMARY_ORIGINAL_RECORDS'],
				['managed_original_files', 'COM_AUDIOARCHIVE_MAINTENANCE_SUMMARY_MANAGED_FILES'],
				['errors', 'COM_AUDIOARCHIVE_MAINTENANCE_SUMMARY_ERRORS'],
				['warnings', 'COM_AUDIOARCHIVE_MAINTENANCE_SUMMARY_WARNINGS'],
				['issues', 'COM_AUDIOARCHIVE_MAINTENANCE_SUMMARY_ISSUES'],
			] as [$key, $label]) : ?>
				<div class="col-6 col-lg-2"><div class="card h-100"><div class="card-body"><div class="display-6"><?php echo (int) ($summary[$key] ?? 0); ?></div><div><?php echo Text::_($label); ?></div></div></div></div>
			<?php endforeach; ?>
		</div>

		<form action="<?php echo Route::_('index.php?option=com_audioarchive'); ?>" method="post" id="adminForm" name="adminForm">
			<?php if ($actionableClips !== []) : ?>
				<div class="card mb-4">
					<div class="card-header"><h2 class="h4 mb-1"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_ACTIONS_TITLE'); ?></h2><p class="mb-0 text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_ACTIONS_TEXT'); ?></p></div>
					<div class="card-body border-bottom"><div class="d-flex flex-wrap gap-2">
						<button type="submit" name="task" value="maintenance.verify" class="btn btn-primary"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_VERIFY_SELECTED'); ?></button>
						<button type="submit" name="task" value="maintenance.reanalyse" class="btn btn-outline-primary"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_REANALYSE_SELECTED'); ?></button>
						<button type="submit" name="task" value="maintenance.recalculateChecksums" class="btn btn-outline-secondary" onclick="return confirm(<?php echo htmlspecialchars(json_encode(Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CHECKSUM_CONFIRM')), ENT_QUOTES, 'UTF-8'); ?>);">
							<?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CHECKSUM_SELECTED'); ?>
						</button>
					</div></div>
					<div class="table-responsive"><table class="table align-middle mb-0"><thead><tr>
						<th scope="col" class="w-1 text-center"><input class="form-check-input" type="checkbox" name="checkall-toggle" value="" title="<?php echo Text::_('JGLOBAL_CHECK_ALL'); ?>" onclick="Joomla.checkAll(this);"></th>
						<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_CLIP'); ?></th>
						<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_FILENAME'); ?></th>
						<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_ISSUES'); ?></th>
					</tr></thead><tbody>
						<?php foreach ($actionableClips as $index => $clip) : ?><tr>
							<td class="text-center"><input class="form-check-input" type="checkbox" id="cb<?php echo (int) $index; ?>" name="cid[]" value="<?php echo (int) $clip['id']; ?>" onclick="Joomla.isChecked(this.checked);"></td>
							<th scope="row"><a href="<?php echo Route::_('index.php?option=com_audioarchive&task=clip.edit&id=' . (int) $clip['id']); ?>"><?php echo htmlspecialchars((string) $clip['title'], ENT_QUOTES, 'UTF-8'); ?></a><div class="small text-body-secondary">#<?php echo (int) $clip['id']; ?></div></th>
							<td><?php echo htmlspecialchars((string) $clip['original_filename'], ENT_QUOTES, 'UTF-8'); ?></td>
							<td><?php foreach ((array) $clip['issues'] as $label) : ?><span class="badge text-bg-secondary me-1 mb-1"><?php echo Text::_((string) $label); ?></span><?php endforeach; ?></td>
						</tr><?php endforeach; ?>
					</tbody></table></div>
				</div>
			<?php endif; ?>

			<div class="card">
				<div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
					<div><h2 class="h4 mb-1"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_REPORT_TITLE'); ?></h2><p class="mb-0 text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_REPORT_TEXT'); ?></p></div>
					<button type="submit" name="task" value="maintenance.export" class="btn btn-outline-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_EXPORT'); ?></button>
				</div>
				<?php if ($issues === []) : ?>
					<div class="card-body"><div class="alert alert-success mb-0"><h3 class="h5 alert-heading"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CLEAN_TITLE'); ?></h3><p class="mb-0"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_CLEAN_TEXT'); ?></p></div></div>
				<?php else : ?>
					<div class="table-responsive"><table class="table table-striped align-middle mb-0"><thead><tr>
						<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_SEVERITY'); ?></th>
						<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_ISSUE'); ?></th>
						<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_CLIP'); ?></th>
						<th scope="col"><?php echo Text::_('COM_AUDIOARCHIVE_MAINTENANCE_COLUMN_DETAILS'); ?></th>
					</tr></thead><tbody>
						<?php foreach ($issues as $issue) : ?>
							<?php $severity = (string) $issue['severity']; ?>
							<tr>
								<td><span class="badge <?php echo $severityClasses[$severity] ?? 'bg-secondary'; ?>"><?php echo Text::_($severityKeys[$severity] ?? 'COM_AUDIOARCHIVE_MAINTENANCE_SEVERITY_INFO'); ?></span></td>
								<th scope="row"><?php echo Text::_((string) $issue['label']); ?></th>
								<td>
									<?php if ((int) $issue['clip_id'] > 0) : ?>
										<a href="<?php echo Route::_('index.php?option=com_audioarchive&task=clip.edit&id=' . (int) $issue['clip_id']); ?>"><?php echo (string) $issue['clip_title'] !== '' ? htmlspecialchars((string) $issue['clip_title'], ENT_QUOTES, 'UTF-8') : '#' . (int) $issue['clip_id']; ?></a>
										<?php if ((string) $issue['original_filename'] !== '') : ?><div class="small text-body-secondary"><?php echo htmlspecialchars((string) $issue['original_filename'], ENT_QUOTES, 'UTF-8'); ?></div><?php endif; ?>
									<?php else : ?><span class="text-body-secondary"><?php echo Text::_('JNONE'); ?></span><?php endif; ?>
								</td>
								<td><div><?php echo htmlspecialchars((string) $issue['detail'], ENT_QUOTES, 'UTF-8'); ?></div><?php if ((string) $issue['storage_key'] !== '') : ?><code class="d-block mt-1 text-break"><?php echo htmlspecialchars((string) $issue['storage_key'], ENT_QUOTES, 'UTF-8'); ?></code><?php endif; ?></td>
							</tr>
						<?php endforeach; ?>
					</tbody></table></div>
				<?php endif; ?>
			</div>
			<input type="hidden" name="boxchecked" value="0">
			<?php echo HTMLHelper::_('form.token'); ?>
		</form>
	<?php endif; ?>
</div>

<?php if ($checkedSection === 'stale') : ?>
<script>
(() =>
{
	const button = document.getElementById('audioarchive-delete-stale');

	if (!button)
	{
		return;
	}

	const progress = document.getElementById('audioarchive-stale-progress');
	const endpoint = <?php echo json_encode(Route::_('index.php?option=com_audioarchive&task=maintenance.deleteStaleBatch&format=json', false)); ?>;
	const confirmText = <?php echo json_encode(Text::_('COM_AUDIOARCHIVE_MAINTENANCE_STALE_CONFIRM')); ?>;
	const progressText = <?php echo json_encode(Text::_('COM_AUDIOARCHIVE_MAINTENANCE_STALE_PROGRESS')); ?>;
	const failedText = <?php echo json_encode(Text::_('COM_AUDIOARCHIVE_MAINTENANCE_STALE_AJAX_FAILED')); ?>;

	button.addEventListener('click', async () =>
	{
		const selected = Array.from(document.querySelectorAll('input[name="stale[]"]:checked'));

		if (selected.length === 0)
		{
			Joomla.renderMessages({warning: [<?php echo json_encode(Text::_('COM_AUDIOARCHIVE_MAINTENANCE_STALE_NO_SELECTION')); ?>]});
			return;
		}

		if (!window.confirm(confirmText))
		{
			return;
		}

		const token = document.querySelector('#adminForm input[type="hidden"][value="1"]');
		button.disabled = true;
		progress.classList.remove('d-none');

		try
		{
			for (let offset = 0; offset < selected.length; offset += 200)
			{
				const batch = selected.slice(offset, offset + 200);
				const formData = new FormData();

				if (token)
				{
					formData.append(token.name, '1');
				}

				batch.forEach((checkbox) => formData.append('stale[]', checkbox.value));
				progress.textContent = progressText
					.replace('%1$d', String(Math.min(offset + batch.length, selected.length)))
					.replace('%2$d', String(selected.length));

				const response = await fetch(endpoint, {
					method: 'POST',
					body: formData,
					credentials: 'same-origin',
					headers: {'X-Requested-With': 'XMLHttpRequest'}
				});
				const payload = await response.json();

				if (!response.ok || payload.success === false)
				{
					throw new Error(payload.message || failedText);
				}
			}

			window.location.reload();
		}
		catch (error)
		{
			button.disabled = false;
			progress.classList.add('d-none');
			Joomla.renderMessages({error: [error instanceof Error ? error.message : failedText]});
		}
	});
})();
</script>
<?php endif; ?>
