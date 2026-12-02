<?php
use Joomla\CMS\Factory;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Uri\Uri;
use Joomla\Database\DatabaseInterface;

\defined('_JEXEC') or die;

/** @brief Pending cover selection inside the authorised clip form; no immediate server writes. */
$id = (int) ($displayData['id'] ?? 0);
$db = Factory::getContainer()->get(DatabaseInterface::class);
$cover = $id > 0 ? $db->setQuery("SELECT width, height, image_data, mime_type FROM #__audioarchive_covers WHERE entity_type='clip' AND entity_id=" . $id)->loadObject() : null;
$escape = static fn(string $value): string => htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
$status = $cover ? Text::_('COM_AUDIOARCHIVE_COVER_SAVED') . ' (' . $cover->width . ' × ' . $cover->height . ')' : Text::_('COM_AUDIOARCHIVE_COVER_EMPTY');
?>
<link rel="stylesheet" href="<?php echo $escape(Uri::root() . 'media/com_audioarchive/css/cover-form.css?v=0.19.6'); ?>">
<fieldset class="mt-4 mb-4" data-cover-form
    data-cover-initial="<?php echo $escape($status); ?>"
    data-cover-pending="<?php echo $escape(Text::_('COM_AUDIOARCHIVE_COVER_PENDING')); ?>"
    data-cover-removing="<?php echo $escape(Text::_('COM_AUDIOARCHIVE_COVER_REMOVING')); ?>">
    <legend><?php echo Text::_('COM_AUDIOARCHIVE_COVER'); ?></legend>
    <p><?php echo Text::_('COM_AUDIOARCHIVE_COVER_FORM_HELP'); ?></p>
    <div class="audioarchive-cover-area">
        <label>
            <span data-cover-prompt><?php echo Text::_('COM_AUDIOARCHIVE_COVER_DROP'); ?></span>
            <?php if ($cover && in_array($cover->mime_type, ['image/jpeg', 'image/png', 'image/webp'], true)) : ?>
                <img data-cover-stored alt="<?php echo $escape($status); ?>" src="<?php echo $escape('data:' . $cover->mime_type . ';base64,' . $cover->image_data); ?>">
            <?php endif; ?>
            <img data-cover-local-preview hidden alt="<?php echo $escape(Text::_('COM_AUDIOARCHIVE_COVER_PREVIEW')); ?>">
            <input type="file" name="clip_cover" accept="image/jpeg,image/png,image/webp" aria-label="<?php echo $escape(Text::_('COM_AUDIOARCHIVE_COVER_DROP')); ?>" data-cover-pending-file>
        </label>
        <input type="hidden" name="clip_cover_remove" value="0" data-cover-pending-remove>
        <button type="button" class="btn btn-dark" aria-label="<?php echo $escape(Text::_('COM_AUDIOARCHIVE_COVER_REMOVE')); ?>" data-cover-clear hidden>×</button>
    </div>
    <p role="status" aria-live="polite" data-cover-status><?php echo $escape($status); ?></p>
</fieldset>
<script type="module" src="<?php echo $escape(Uri::root() . 'media/com_audioarchive/js/cover-form.js?v=0.19.6'); ?>"></script>
