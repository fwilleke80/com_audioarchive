<?php
namespace Punga\Component\Audioarchive\Administrator\Field;

use Joomla\CMS\Form\Field\ListField;
use Joomla\CMS\Language\Text;

\defined('_JEXEC') or die;

/** @brief Indicate the number of clips with only a generated MP3 when selecting original downloads. */
final class DownloadassetField extends ListField
{
    protected $type = 'Downloadasset';

    /** @brief Add a count to the original-download choice when fallback files exist. */
    protected function getOptions()
    {
        $options = parent::getOptions();
        $db = $this->getDatabase();
        $count = (int) $db->setQuery("SELECT COUNT(*) FROM #__audioarchive_files WHERE file_role='original' AND preview_quality >= 0")->loadResult();
        foreach ($options as $option)
        {
            if ($count && $option->value === 'original')
            {
                $option->text = Text::sprintf('COM_AUDIOARCHIVE_MP3_ORIGINAL_COUNT', $count);
            }
        }
        return $options;
    }
}
