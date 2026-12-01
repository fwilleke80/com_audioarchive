<?php

use Joomla\CMS\Language\Text;

\defined('_JEXEC') or die;
?>
<template id="joomla-dialog-audioarchive-batch">
    <div class="p-4 com-audioarchive-batch-dialog">
        <p><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_DESC'); ?></p>
        <p class="text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_SECTIONS_HELP'); ?></p>
        <details class="com-audioarchive-batch-section">
            <summary><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_ORGANISATION'); ?></summary>
            <div class="com-audioarchive-batch-section-body">
        <?php if ($this->getCurrentUser()->authorise('audioarchive.change.owner', 'com_audioarchive')) : ?>
<label for="batch-owner"><?php echo Text::_('COM_AUDIOARCHIVE_OWNER'); ?></label>
<select id="batch-owner" name="batch[owner]" class="form-select mb-3">
<option value=""><?php echo Text::_('COM_AUDIOARCHIVE_OWNER_NO_CHANGE'); ?></option>
<option value="0"><?php echo Text::_('COM_AUDIOARCHIVE_OWNER_SYSTEM'); ?></option>
<?php $ownerDb = \Joomla\CMS\Factory::getContainer()->get(\Joomla\Database\DatabaseInterface::class); ?>
<?php foreach ($ownerDb->setQuery('SELECT id, name FROM ' . $ownerDb->quoteName('#__users') . ' ORDER BY name')->loadObjectList() as $owner) : ?>
<option value="<?php echo (int) $owner->id; ?>"><?php echo $this->escape($owner->name); ?></option>
<?php endforeach; ?>
</select>
<?php endif; ?>
<?php if (\Joomla\CMS\Factory::getApplication()->getIdentity()->authorise('audioarchive.quota.override', 'com_audioarchive')) : ?>
<div class="form-check my-3"><input class="form-check-input" type="checkbox" name="quota_override_confirm" id="quota-override-confirm" value="1"><label class="form-check-label" for="quota-override-confirm"><?php echo \Joomla\CMS\Language\Text::_('COM_AUDIOARCHIVE_QUOTA_OVERRIDE_CONFIRM'); ?></label></div>
<?php endif; ?>
<div class="row g-3">
            <div class="col-12">
                <label class="form-label" for="audioarchive-batch-category"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_CATEGORY_LABEL'); ?></label>
                <select class="form-select" id="audioarchive-batch-category" name="batch[category_id]">
                    <option value="0"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_CATEGORY_NO_CHANGE'); ?></option>
                    <?php foreach ($this->batchCategories as $category) : ?>
                        <option value="<?php echo (int) $category->id; ?>"><?php echo str_repeat('— ', max(0, (int) $category->level - 1)) . $this->escape($category->title); ?></option>
                    <?php endforeach; ?>
                </select>
            </div>
</div>
            </div>
        </details>

        <details class="com-audioarchive-batch-section">
            <summary><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_TAGS_LABEL'); ?></summary>
            <div class="com-audioarchive-batch-section-body">
            <div class="col-12">
                <div class="form-check mb-2">
                    <input class="form-check-input" id="audioarchive-batch-apply-tags" type="checkbox" name="batch[apply_tags]" value="1">
                    <label class="form-check-label" for="audioarchive-batch-apply-tags"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_APPLY_TAGS_LABEL'); ?></label>
                </div>
                <label class="form-label" for="audioarchive-batch-tag-mode"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_TAG_MODE_LABEL'); ?></label>
                <select class="form-select mb-3" id="audioarchive-batch-tag-mode" name="batch[tag_mode]">
                    <option value="add"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_TAG_MODE_ADD'); ?></option>
                    <option value="replace"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_TAG_MODE_REPLACE'); ?></option>
                </select>

                <?php if ($this->batchTags) : ?>
                    <fieldset class="com-audioarchive-batch-tags">
                        <legend class="form-label"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_TAGS_LABEL'); ?></legend>
                        <div class="com-audioarchive-batch-tag-search" data-audioarchive-batch-tag-search-wrapper>
                            <label class="visually-hidden" for="audioarchive-batch-tag-search"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_TAG_SEARCH_LABEL'); ?></label>
                            <input
                                class="form-control"
                                id="audioarchive-batch-tag-search"
                                type="search"
                                autocomplete="off"
                                placeholder="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_BATCH_TAG_SEARCH_PLACEHOLDER')); ?>"
                                data-audioarchive-batch-tag-search
                            >
                        </div>
                        <div class="com-audioarchive-batch-tag-options" data-audioarchive-batch-tag-options>
                            <?php foreach ($this->batchTags as $tag) : ?>
                                <label class="form-check com-audioarchive-batch-tag-option" data-audioarchive-batch-tag-option>
                                    <input class="form-check-input" type="checkbox" name="batch[tags][]" value="<?php echo (int) $tag->id; ?>">
                                    <span class="form-check-label"><?php echo $this->escape($tag->title); ?></span>
                                </label>
                            <?php endforeach; ?>
                        </div>
                        <p class="small text-body-secondary mt-2 mb-0" data-audioarchive-batch-tag-no-matches hidden aria-live="polite">
                            <?php echo Text::_('COM_AUDIOARCHIVE_BATCH_TAG_NO_MATCHES'); ?>
                        </p>
                    </fieldset>
                <?php endif; ?>
                <small><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_TAGS_HINT'); ?></small>
            </div>

            </div>
        </details>

        <details class="com-audioarchive-batch-section">
            <summary><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_SEARCH_REPLACE_TITLE'); ?></summary>
            <div class="com-audioarchive-batch-section-body">
            <p class="text-body-secondary mb-3"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_SEARCH_REPLACE_DESC'); ?></p>
            <div class="row g-3 align-items-end">
                <div class="col-12 col-md-5">
                    <label class="form-label" for="audioarchive-batch-title-search"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_TITLE_SEARCH_LABEL'); ?></label>
                    <input
                        class="form-control"
                        id="audioarchive-batch-title-search"
                        type="text"
                        name="batch[title_search]"
                        autocomplete="off"
                        placeholder="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_BATCH_TITLE_SEARCH_PLACEHOLDER')); ?>"
                        data-audioarchive-batch-title-search
                    >
                </div>
                <div class="col-12 col-md-5">
                    <label class="form-label" for="audioarchive-batch-title-replace"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_TITLE_REPLACE_LABEL'); ?></label>
                    <input
                        class="form-control"
                        id="audioarchive-batch-title-replace"
                        type="text"
                        name="batch[title_replace]"
                        autocomplete="off"
                        placeholder="<?php echo $this->escape(Text::_('COM_AUDIOARCHIVE_BATCH_TITLE_REPLACE_PLACEHOLDER')); ?>"
                    >
                </div>
                <div class="col-12 col-md-2">
                    <div class="form-check mb-2">
                        <input
                            class="form-check-input"
                            id="audioarchive-batch-update-alias"
                            type="checkbox"
                            name="batch[update_alias]"
                            value="1"
                            data-audioarchive-batch-update-alias
                            disabled
                        >
                        <label class="form-check-label" for="audioarchive-batch-update-alias"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_UPDATE_ALIAS_LABEL'); ?></label>
                    </div>
                </div>
            </div>
            <small class="text-body-secondary"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_SEARCH_REPLACE_HINT'); ?></small>

            </div>
        </details>

        <details class="com-audioarchive-batch-section">
            <summary><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_CREDITS'); ?></summary>
            <div class="com-audioarchive-batch-section-body">
            <p><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_HELP'); ?></p>
            <?php foreach (['licence' => 255, 'creator' => 255, 'contributors' => 8000] as $field => $limit) : ?>
            <div class="row g-2 mb-3">
                <div class="col-md-5">
                    <label for="batch-meta-mode-<?php echo $field; ?>"><?php echo Text::_('COM_AUDIOARCHIVE_METADATA_' . strtoupper($field)); ?></label>
                    <select class="form-select" id="batch-meta-mode-<?php echo $field; ?>" name="batch[metadata_mode][<?php echo $field; ?>]">
                        <option value="keep"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_KEEP'); ?></option>
                        <option value="set"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_SET'); ?></option>
                        <option value="clear"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_CLEAR'); ?></option>
                    </select>
                </div>
                <div class="col-md-7">
                    <label for="batch-meta-<?php echo $field; ?>"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_VALUE'); ?></label>
                    <?php if ($limit > 255) : ?>
                    <textarea class="form-control" rows="3" maxlength="<?php echo $limit; ?>" id="batch-meta-<?php echo $field; ?>" name="batch[metadata][<?php echo $field; ?>]"></textarea>
                    <?php else : ?>
                    <input class="form-control" type="text" <?php echo $field === 'creation_year' ? 'inputmode="numeric"' : ''; ?> maxlength="<?php echo $limit; ?>" id="batch-meta-<?php echo $field; ?>" name="batch[metadata][<?php echo $field; ?>]">
                    <?php endif; ?>
                </div>
            </div>
            <?php endforeach; ?>
            </div>
        </details>

        <details class="com-audioarchive-batch-section">
            <summary><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_RECORDING'); ?></summary>
            <div class="com-audioarchive-batch-section-body">
            <p><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_HELP'); ?></p>
            <?php foreach (['recording_location' => 255, 'genre_style' => 255, 'creation_year' => 4] as $field => $limit) : ?>
            <div class="row g-2 mb-3">
                <div class="col-md-5">
                    <label for="batch-meta-mode-<?php echo $field; ?>"><?php echo Text::_('COM_AUDIOARCHIVE_METADATA_' . strtoupper($field)); ?></label>
                    <select class="form-select" id="batch-meta-mode-<?php echo $field; ?>" name="batch[metadata_mode][<?php echo $field; ?>]">
                        <option value="keep"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_KEEP'); ?></option>
                        <option value="set"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_SET'); ?></option>
                        <option value="clear"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_CLEAR'); ?></option>
                    </select>
                </div>
                <div class="col-md-7">
                    <label for="batch-meta-<?php echo $field; ?>"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_VALUE'); ?></label>
                    <?php if ($limit > 255) : ?>
                    <textarea class="form-control" rows="3" maxlength="<?php echo $limit; ?>" id="batch-meta-<?php echo $field; ?>" name="batch[metadata][<?php echo $field; ?>]"></textarea>
                    <?php else : ?>
                    <input class="form-control" type="text" <?php echo $field === 'creation_year' ? 'inputmode="numeric"' : ''; ?> maxlength="<?php echo $limit; ?>" id="batch-meta-<?php echo $field; ?>" name="batch[metadata][<?php echo $field; ?>]">
                    <?php endif; ?>
                </div>
            </div>
            <?php endforeach; ?>
            </div>
        </details>

        <details class="com-audioarchive-batch-section">
            <summary><?php echo Text::_('COM_AUDIOARCHIVE_METADATA_LYRICS'); ?></summary>
            <div class="com-audioarchive-batch-section-body">
            <p><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_HELP'); ?></p>
            <?php foreach (['lyrics' => 60000] as $field => $limit) : ?>
            <div class="row g-2 mb-3">
                <div class="col-md-5">
                    <label for="batch-meta-mode-<?php echo $field; ?>"><?php echo Text::_('COM_AUDIOARCHIVE_METADATA_' . strtoupper($field)); ?></label>
                    <select class="form-select" id="batch-meta-mode-<?php echo $field; ?>" name="batch[metadata_mode][<?php echo $field; ?>]">
                        <option value="keep"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_KEEP'); ?></option>
                        <option value="set"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_SET'); ?></option>
                        <option value="clear"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_CLEAR'); ?></option>
                    </select>
                </div>
                <div class="col-md-7">
                    <label for="batch-meta-<?php echo $field; ?>"><?php echo Text::_('COM_AUDIOARCHIVE_BATCH_METADATA_VALUE'); ?></label>
                    <?php if ($limit > 255) : ?>
                    <textarea class="form-control" rows="3" maxlength="<?php echo $limit; ?>" id="batch-meta-<?php echo $field; ?>" name="batch[metadata][<?php echo $field; ?>]"></textarea>
                    <?php else : ?>
                    <input class="form-control" type="text" <?php echo $field === 'creation_year' ? 'inputmode="numeric"' : ''; ?> maxlength="<?php echo $limit; ?>" id="batch-meta-<?php echo $field; ?>" name="batch[metadata][<?php echo $field; ?>]">
                    <?php endif; ?>
                </div>
            </div>
            <?php endforeach; ?>
            </div>
        </details>

        <?php if ((int) \Joomla\CMS\Component\ComponentHelper::getParams('com_audioarchive')->get('enable_mp3_preview', 0) && $this->getCurrentUser()->authorise('audioarchive.process', 'com_audioarchive')) : ?>
        <details class="com-audioarchive-batch-section"><summary><?php echo Text::_('COM_AUDIOARCHIVE_MP3_TITLE'); ?></summary>
        <div class="com-audioarchive-batch-section-body"><label class="form-label"><?php echo Text::_('COM_AUDIOARCHIVE_FILE_ACTION'); ?>
<select class="form-select" name="batch[file_action]">
<option value="">—</option><option value="preview"><?php echo Text::_('COM_AUDIOARCHIVE_REGENERATE'); ?></option>
<?php if (\Joomla\CMS\Factory::getApplication()->getIdentity()->authorise('audioarchive.managefiles', 'com_audioarchive')) : ?>
<option value="remove_original"><?php echo Text::_('COM_AUDIOARCHIVE_REMOVE_ORIGINAL'); ?></option>
<option value="remove_preview"><?php echo Text::_('COM_AUDIOARCHIVE_REMOVE_PREVIEW'); ?></option>
<?php endif; ?>
</select></label>
<label class="d-block"><input type="checkbox" name="batch[confirm_files]" value="1"> <?php echo Text::_('COM_AUDIOARCHIVE_FILES_CONFIRM'); ?></label></div></details>
        <?php endif; ?>
        <div class="d-flex justify-content-end gap-2 mt-3 com-audioarchive-batch-footer">
            <button type="button" class="btn btn-secondary" data-joomla-dialog-close data-audioarchive-batch-cancel><?php echo Text::_('JCANCEL'); ?></button>
            <button type="button" class="btn btn-primary" onclick="Joomla.submitbutton('clips.batch')"><?php echo Text::_('JGLOBAL_BATCH_PROCESS'); ?></button>
        </div>
    </div>
</template>
