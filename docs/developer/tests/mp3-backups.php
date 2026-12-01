<?php
/** @brief Exercise all preview backup scopes and retention policy choices without a Joomla installation. */
namespace Joomla\Registry
{
    final class Registry
    {
        /** @brief Configure a test site. */
        public function __construct(private array $values)
        {
        }

        /** @brief Read a component option. */
        public function get(string $key, mixed $default = null): mixed
        {
            return $this->values[$key] ?? $default;
        }
    }
}

namespace
{
    use Joomla\Registry\Registry;
    use Punga\Component\Audioarchive\Administrator\Service\ArchiveExportService;
    use Punga\Component\Audioarchive\Administrator\Service\Mp3PreviewService;

    define('_JEXEC', 1);
    $root = __DIR__ . '/../../../pkg_audioarchive/com_audioarchive/administrator/src/Service/';
    require $root . 'ArchiveExportService.php';
    require $root . 'Mp3PreviewService.php';

    $assets = [
        ['file_role' => 'original', 'file_extension' => 'mp3'],
        ['file_role' => 'preview', 'preview_quality' => 6],
        ['file_role' => 'original', 'preview_quality' => 6],
    ];
    foreach ([
        ['metadata', false, [false, false, false]],
        ['metadata', true, [false, true, true]],
        ['analyses', false, [false, false, false]],
        ['analyses', true, [false, true, true]],
        ['complete', false, [true, false, true]],
        ['complete', true, [true, true, true]],
    ] as [$scope, $included, $expected])
    {
        $actual = array_map(static fn(array $asset): bool => ArchiveExportService::includeAudioFile($scope, $included, $asset), $assets);
        if ($expected !== $actual)
        {
            throw new \RuntimeException("Incorrect audio membership for $scope");
        }
    }

    foreach ([
        ['original', 1, 'discard', 5],
        ['preview', 0, 'discard', -1],
        ['preview', 1, 'keep', -1],
        ['preview', 1, 'discard', 5],
        ['preview', 1, 'inherit', 5],
    ] as [$download, $enabled, $choice, $expected])
    {
        $settings = new Registry(['download_asset' => $download, 'enable_mp3_preview' => $enabled,
            'keep_upload' => 0, 'enable_spectrogram_generation' => 0]);
        if (Mp3PreviewService::retirementMask($settings, $choice) !== $expected)
        {
            throw new \RuntimeException('Incorrect upload retention policy');
        }
    }
    echo "MP3 backup scopes and upload retention passed.\n";
}
