<?php

namespace Punga\Component\Audioarchive\Administrator\Field;

use Joomla\CMS\Factory;
use Joomla\CMS\Form\Field\ListField;

\defined('_JEXEC') or die;

/** @brief Load the presentation section controls in the component options form. */
final class PlayernavigationField extends ListField
{
    /** @brief Render the standard navigation choice and enhance the surrounding fieldsets. */
    protected function getInput(): string
    {
        Factory::getApplication()->getDocument()->getWebAssetManager()->registerAndUseScript(
            'com_audioarchive.player-options', 'com_audioarchive/player-options.js', [], ['defer' => true]
        );
        return parent::getInput();
    }
}
