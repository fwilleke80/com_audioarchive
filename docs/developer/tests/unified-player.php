<?php
/** @brief Render the production player for all presentations and analysis choices. */
namespace Joomla\Registry
{
    class Registry
    {
        public function __construct(private array $values = []) {}
        public function get(string $key, mixed $default = null): mixed
        {
            return $this->values[$key] ?? $default;
        }
    }
}
namespace Joomla\CMS\Component
{
    class ComponentHelper
    {
        public static function getParams(string $name): \Joomla\Registry\Registry
        {
            return new \Joomla\Registry\Registry();
        }
    }
}
namespace Joomla\CMS\Language
{
    class Text
    {
        public static function _(string $key): string
        {
            return $key;
        }
    }
}
namespace Joomla\CMS
{
    class Factory
    {
        public static function getApplication(): object
        {
            return new class
            {
                public function isClient(string $client): bool
                {
                    return false;
                }
                public function getLanguage(): object
                {
                    return new class
                    {
                        public function load(...$args): void {}
                    };
                }
            };
        }
    }
}
namespace Punga\Component\Audioarchive\Administrator\Service
{
    class PlaybackNormalizationService
    {
        public static function forClip(int $id): float
        {
            return 1.0;
        }
    }
}
namespace
{
    define('_JEXEC', 1);
    define('JPATH_SITE', '/fixture');
    error_reporting(E_ALL);
    set_error_handler(static function (int $severity, string $message, string $file, int $line): bool
    {
        throw new \ErrorException($message, 0, $severity, $file, $line);
    });

    /** @brief Render a real layout with deterministic settings and no database dependencies. */
    function renderPlayer(array $displayData): string
    {
        ob_start();
        require __DIR__ . '/../../../pkg_audioarchive/com_audioarchive/site/layouts/player/unified.php';
        return ob_get_clean();
    }

    /** @brief Validate the selected analysis and playlist template in the emitted HTML. */
    function checkPlayer(array $data, string $expected, bool $playlistTemplate = false): void
    {
        $html = renderPlayer($data);
        if (!str_contains($html, 'data-player-presentation="' . $data['presentation'] . '"')
            || !str_contains($html, 'data-preferred-analysis-view="' . $expected . '"')
            || !str_contains($html, 'data-audioarchive-custom-toggle')
            || str_contains($html, '<template data-playlist-analyses>') !== $playlistTemplate)
        {
            throw new \RuntimeException('Unexpected player markup: ' . json_encode($data));
        }
    }

    foreach (['minimal', 'compact', 'default', 'featured', 'playlist'] as $presentation)
    {
        checkPlayer(['presentation' => $presentation], '');
    }
    $all = ['presentation' => 'featured', 'waveformUrl' => '/waveform',
        'spectrogramUrl' => '/spectrum', 'frequencyProfileUrl' => '/profile'];
    foreach (['waveform', 'spectrogram', 'frequency_profile'] as $view)
    {
        checkPlayer($all + ['preferredAnalysisView' => $view], $view);
    }
    checkPlayer(['presentation' => 'featured', 'waveformUrl' => '/waveform',
        'preferredAnalysisView' => 'spectrogram'], 'waveform');
    checkPlayer(['presentation' => 'featured', 'spectrogramUrl' => '/spectrum'], 'spectrogram');
    checkPlayer(['presentation' => 'featured', 'frequencyProfileUrl' => '/profile'], 'frequency_profile');
    checkPlayer(['presentation' => 'playlist', 'params' => new \Joomla\Registry\Registry(['playlist_show_analyses' => 1])], 'waveform', true);
    echo "Unified player: 12 render cases passed.\n";
}
