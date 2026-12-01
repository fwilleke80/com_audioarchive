<?php
use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Language\Text;

\defined('_JEXEC') or die;

/** @brief Select how to retain the managed upload after successful processing. */
$params = ComponentHelper::getParams('com_audioarchive');
if (!(int) $params->get('enable_mp3_preview', 0))
{
    return;
}
?>
<div class="mb-3">
    <label for="audio-retention" class="form-label"><?php echo Text::_('COM_AUDIOARCHIVE_MP3_KEEP'); ?></label>
    <select name="audio_retention" id="audio-retention" class="form-select">
        <option value="inherit"><?php echo Text::_('JGLOBAL_USE_GLOBAL') . ' (' . Text::_($params->get('keep_upload', 1) ? 'JYES' : 'JNO') . ')'; ?></option>
        <option value="keep"><?php echo Text::_('JYES'); ?></option>
        <option value="discard"><?php echo Text::_('JNO'); ?></option>
    </select>
</div>
