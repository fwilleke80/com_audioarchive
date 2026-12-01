<?php

namespace Punga\Component\Audioarchive\Administrator\Service;

use Joomla\CMS\Factory;
use Joomla\CMS\Language\Text;
use Joomla\Database\DatabaseInterface;
use Joomla\Registry\Registry;

\defined('_JEXEC') or die;

/** @brief Generate and verify a full-length playback copy from the current upload. */
final class Mp3PreviewService
{
    /** @brief Bind the archive settings and file catalogue. */
    public function __construct(private DatabaseInterface $db, private Registry $params)
    {
    }

    /** @brief Capture the analyses which must succeed before this upload may be discarded. */
    public static function retirementMask(Registry $params, string $choice): int
    {
        $keep = $choice === 'inherit' ? (int) $params->get('keep_upload', 1) : ($choice !== 'discard');
        if ($keep || !(int) $params->get('enable_mp3_preview', 0))
        {
            return -1;
        }
        $mask = 0;
        foreach (['waveform', 'spectrogram', 'frequency_profile'] as $bit => $type)
        {
            if ((int) $params->get('enable_' . $type . '_generation', 1))
            {
                $mask |= 1 << $bit;
            }
        }
        return $mask;
    }

    /** @brief Build validated libmp3lame arguments. Unspecified channel and rate settings preserve the input where possible. */
    private function encoderOptions(int $quality): array
    {
        $mode = $this->params->get('mp3_mode', 'vbr');
        $bitrate = max(8, min(320, (int) $this->params->get('mp3_bitrate', 192)));
        $args = match ($mode)
        {
            'abr' => ['-abr', '1', '-b:a', $bitrate . 'k'],
            'cbr' => ['-b:a', $bitrate . 'k'],
            default => ['-q:a', (string) $quality],
        };
        $effort = (string) $this->params->get('mp3_effort', '');
        if (preg_match('/^[0-9]$/D', $effort))
        {
            array_push($args, '-compression_level', $effort);
        }
        $rate = (int) $this->params->get('mp3_rate', 0);
        if (in_array($rate, [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000], true))
        {
            array_push($args, '-ar', (string) $rate);
        }
        $channels = (int) $this->params->get('mp3_channels', 0);
        if ($channels === 1 || $channels === 2)
        {
            array_push($args, '-ac', (string) $channels);
        }
        $stereo = (string) $this->params->get('mp3_joint', '');
        if (in_array($stereo, ['0', '1'], true))
        {
            array_push($args, '-joint_stereo', $stereo);
        }
        $filters = [];
        foreach (['highpass', 'lowpass'] as $filter)
        {
            $hz = min(24000, max(0, (int) $this->params->get('mp3_' . $filter, 0)));
            if ($hz > 0)
            {
                $filters[] = $filter . '=f=' . $hz;
            }
        }
        if ($filters)
        {
            array_push($args, '-af', implode(',', $filters));
        }
        return $args;
    }

    /** @brief Encode to a seekable staged file and publish only while the same upload is current. */
    public function generate(int $clipId): void
    {
        $source = $this->primary($clipId);
        if (!$source)
        {
            throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_MP3_VERIFY'));
        }
        if (!(int) $this->params->get('enable_mp3_preview', 0))
        {
            $this->db->setQuery("UPDATE #__audioarchive_clips SET preview_status='not_required' WHERE preview_status='pending' AND id=" . $clipId)->execute();
            return;
        }
        if ((int) $source->preview_quality >= 0)
        {
            return;
        }
        $storage = new ManagedStorageService($this->params);
        $root = $storage->ensureDirectory('preview');
        $key = bin2hex(random_bytes(16)) . '.mp3';
        $output = $storage->resolveManagedPath('preview', $key);
        $sourcePath = $storage->resolveManagedPath('original', $source->storage_key);
        if (!is_file($sourcePath) || is_link($sourcePath) || !is_readable($sourcePath))
        {
            throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_MP3_VERIFY'));
        }
        $quality = max(0, min(9, (int) $this->params->get('mp3_quality', 2)));
        $locator = new ExecutableLocatorService($this->params);
        $ffmpeg = $locator->locate('ffmpeg');
        $runner = new ExternalProcessService();
        $timeout = max(1, min(3600, (int) $this->params->get('process_timeout', 120)));
        $probe = tempnam($root, '.verify-');
        if ($probe === false)
        {
            throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_MP3_FAILED'));
        }
        try
        {
            $command = [$ffmpeg['path'], '-nostdin', '-v', 'error', '-xerror', '-i', $sourcePath, '-map', '0:a:0',
                '-map_metadata', '-1', '-c:a', 'libmp3lame', ...$this->encoderOptions($quality), '-f', 'mp3', $output];
            $result = $runner->runToFile($command, $probe, $timeout);
            if ($result['exit_code'] !== 0)
            {
                throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_MP3_FAILED') . ' ' . $result['stderr']);
            }
            $ffprobe = $locator->locate('ffprobe');
            $result = $runner->runToFile([$ffprobe['path'], '-v', 'error', '-show_entries', 'format=duration',
                '-of', 'default=nw=1:nk=1', $sourcePath], $probe, $timeout);
            $sourceDuration = (int) round(1000 * (float) trim((string) file_get_contents($probe)));
            if ($result['exit_code'] !== 0 || $sourceDuration <= 0)
            {
                throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_MP3_VERIFY'));
            }
            $result = $runner->runToFile([$ffprobe['path'], '-v', 'error', '-select_streams', 'a:0', '-show_entries',
                'stream=codec_name,sample_rate:format=duration', '-of', 'json', $output], $probe, $timeout);
            $info = json_decode((string) file_get_contents($probe), true);
            $duration = (int) round(1000 * (float) ($info['format']['duration'] ?? 0));
            if ($result['exit_code'] !== 0 || ($info['streams'][0]['codec_name'] ?? '') !== 'mp3' || $duration <= 0
                || abs($duration - $sourceDuration) > max(150, 2304000 / max(8000, (int) ($info['streams'][0]['sample_rate'] ?? 0)), $sourceDuration * 0.005))
            {
                throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_MP3_VERIFY'));
            }
            $row = (object) ['clip_id' => $clipId, 'file_role' => 'preview', 'storage_key' => $key,
                'file_extension' => 'mp3', 'mime_type' => 'audio/mpeg', 'container_format' => 'MP3', 'audio_codec' => 'MP3',
                'file_size' => filesize($output), 'duration_ms' => $duration, 'checksum_sha256' => hash_file('sha256', $output),
                'created' => Factory::getDate()->toSql(), 'created_by' => $source->created_by, 'is_available' => 1,
                'processing_error' => '', 'preview_quality' => $quality, 'source_sha256' => $source->checksum_sha256];
            $this->db->transactionStart();
            try
            {
                $current = $this->primary($clipId, true);
                if (!$current || $current->storage_key !== $source->storage_key || $current->checksum_sha256 !== $source->checksum_sha256)
                {
                    throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_MP3_CHANGED'));
                }
                $previous = $this->preview($clipId);
                if ($previous)
                {
                    $row->id = $previous->id;
                    $this->db->updateObject('#__audioarchive_files', $row, 'id');
                }
                else
                {
                    $this->db->insertObject('#__audioarchive_files', $row);
                }
                $this->db->setQuery("UPDATE #__audioarchive_clips SET preview_status='available' WHERE id=" . $clipId)->execute();
                $this->db->transactionCommit();
            }
            catch (\Throwable $error)
            {
                $this->db->transactionRollback();
                throw $error;
            }
        }
        catch (\Throwable $error)
        {
            @unlink($output);
            throw $error;
        }
        finally
        {
            @unlink($probe);
        }
        if ($previous && $previous->storage_key !== '')
        {
            $storage->deleteManagedFile('preview', $previous->storage_key);
        }
    }

    /** @brief Promote a verified MP3 to the archive's primary file slot once all requested jobs succeeded. */
    public function retireIfReady(int $clipId, ?string $expectedKey = null, string $expectedHash = ''): bool
    {
        if (!(int) $this->params->get('enable_mp3_preview', 0))
        {
            return false;
        }
        $storage = new ManagedStorageService($this->params);
        $this->db->transactionStart();
        try
        {
            $source = $this->primary($clipId, true);
            $clip = $this->db->setQuery('SELECT uuid, technical_metadata, preview_status, waveform_status, spectrogram_status, frequency_profile_status FROM #__audioarchive_clips WHERE id=' . $clipId . ' FOR UPDATE')->loadObject();
            $preview = $this->preview($clipId);
            if ($expectedKey !== null && $source && (int) $source->preview_quality >= 0 && $source->source_sha256 === $expectedHash)
            {
                $this->db->transactionCommit();
                return true;
            }
            if ($expectedKey !== null && $source && (int) $source->preview_quality < 0 && $source->storage_key === $expectedKey)
            {
                $source->retire_mask = self::retirementMask($this->params, 'discard');
            }
            $ready = $source && ($expectedKey === null || ($source->storage_key === $expectedKey && $source->checksum_sha256 === $expectedHash)) && (int) $source->retire_mask >= 0 && $clip && $clip->preview_status === 'available'
                && $preview && (int) $preview->is_available === 1 && (int) $preview->preview_quality >= 0 && $source->checksum_sha256 === $preview->source_sha256;
            foreach (['waveform_status', 'spectrogram_status', 'frequency_profile_status'] as $bit => $column)
            {
                if ($ready && ((int) $source->retire_mask & (1 << $bit)) && $clip->$column !== 'available')
                {
                    $ready = false;
                }
                if ($ready && ((int) $source->retire_mask & (1 << $bit)))
                {
                    $type = substr($column, 0, -7);
                    $parameters = $this->db->setQuery('SELECT parameters FROM #__audioarchive_analyses WHERE clip_id='
                        . $clipId . ' AND analysis_type=' . $this->db->quote($type))->loadResult();
                    $details = json_decode((string) $parameters, true);
                    $ready = ($details['source_checksum'] ?? '') === $source->checksum_sha256;
                }
            }
            if (!$ready)
            {
                $this->db->transactionCommit();
                return false;
            }
            $sourcePath = $storage->resolveManagedPath('original', $source->storage_key);
            if (!is_file($sourcePath) || is_link($sourcePath) || !hash_equals($source->checksum_sha256, (string) hash_file('sha256', $sourcePath)))
            {
                throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_MP3_CHANGED'));
            }
            $path = $storage->resolveManagedPath('preview', $preview->storage_key);
            $stored = $storage->storeReplacementOriginal($path, $clip->uuid, 'mp3', false);
            if (!hash_equals($preview->checksum_sha256, (string) hash_file('sha256', $stored['absolute_path'])))
            {
                throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_MP3_VERIFY'));
            }
            $metadata = json_decode((string) $clip->technical_metadata, true) ?: [];
            $info = (new MediaInspectorService())->inspect($stored['absolute_path'], 'preview.mp3');
            foreach (['mime_type', 'file_size', 'container_format', 'audio_codec', 'sample_rate', 'channels', 'bitrate', 'extension'] as $field)
            {
                $metadata[$field] = $info[$field] ?? null;
            }
            $clipUpdate = (object) ['id' => $clipId,
                'technical_metadata' => json_encode($metadata, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE)];
            $this->db->updateObject('#__audioarchive_clips', $clipUpdate, 'id');
            $published = clone $preview;
            $published->id = $source->id;
            $published->file_role = 'original';
            $published->storage_key = $stored['storage_key'];
            $published->retire_mask = -1;
            $this->db->updateObject('#__audioarchive_files', $published, 'id');
            $this->db->setQuery('DELETE FROM #__audioarchive_files WHERE id=' . (int) $preview->id)->execute();
            $this->db->transactionCommit();
        }
        catch (\Throwable $error)
        {
            $this->db->transactionRollback();
            if (isset($stored))
            {
                $storage->deleteManagedFile('original', $stored['storage_key']);
            }
            throw $error;
        }
        $storage->deleteManagedFile('original', $source->storage_key);
        $storage->deleteManagedFile('preview', $preview->storage_key);
        return true;
    }

    /** @brief Remove a generated derivative only after hashing the surviving source under its row lock. */
    public function removeDuplicate(int $clipId, string $expectedKey, string $previewKey): bool
    {
        $storage = new ManagedStorageService($this->params);
        $this->db->transactionStart();
        try
        {
            $source = $this->primary($clipId, true);
            $preview = $this->preview($clipId);
            if ($source && $source->storage_key === $expectedKey && !$preview && (int) $source->preview_quality < 0)
            {
                $this->db->transactionCommit();
                return true;
            }
            if ($this->params->get('download_asset') === 'preview' || !$source || !$preview || $preview->storage_key !== $previewKey
                || AudioUploadService::requiresCompatibilityPreview((array) $source) || $source->storage_key !== $expectedKey || (int) $source->preview_quality >= 0
                || (int) $source->retire_mask >= 0 || (int) $preview->preview_quality < 0 || $source->checksum_sha256 !== $preview->source_sha256)
            {
                $this->db->transactionCommit();
                return false;
            }
            $path = $storage->resolveManagedPath('original', $source->storage_key);
            if (!is_file($path) || is_link($path) || !hash_equals($source->checksum_sha256, (string) hash_file('sha256', $path)))
            {
                throw new \RuntimeException(Text::_('COM_AUDIOARCHIVE_MP3_VERIFY'));
            }
            $this->db->setQuery('DELETE FROM #__audioarchive_files WHERE id=' . (int) $preview->id)->execute();
            $this->db->setQuery("UPDATE #__audioarchive_clips SET preview_status='not_required' WHERE id=" . $clipId)->execute();
            $this->db->transactionCommit();
        }
        catch (\Throwable $error)
        {
            $this->db->transactionRollback();
            throw $error;
        }
        $storage->deleteManagedFile('preview', $preview->storage_key);
        return true;
    }

    /** @brief Load the primary asset, optionally locking it against replacements. */
    private function primary(int $clipId, bool $lock = false): ?object
    {
        return $this->db->setQuery("SELECT * FROM #__audioarchive_files WHERE file_role='original' AND is_available=1 AND clip_id="
            . $clipId . ($lock ? ' FOR UPDATE' : ''))->loadObject();
    }

    /** @brief Load a separately stored playback derivative. */
    public function preview(int $clipId): ?object
    {
        return $this->db->setQuery("SELECT * FROM #__audioarchive_files WHERE file_role='preview' AND clip_id=" . $clipId)->loadObject();
    }
}
