# Waveforms, spectrograms, and frequency profiles

Punga Audio Archive can generate protected waveform data, spectrogram images, and averaged frequency-profile data with FFmpeg.

## Requirements

- FFmpeg must be available and executable.
- PHP must be able to launch external processes through `proc_open()`.
- Analysis storage must be writable.

FFprobe is detected for diagnostics but is not required for production metadata extraction.

## Waveforms

Waveforms are compact minimum/maximum peak data generated from mono PCM. Available detail levels are 256, 512, 1024, 2048, and 4096 peak pairs.

The Featured player uses waveform data for played/unplayed colouring, a moving playhead, and click-to-seek interaction.

## Spectral analysis

Spectral analysis is stored as a protected PNG spectrogram with time horizontally and frequency vertically. Configurable parameters include output detail, intensity scale, frequency scale, start and stop frequency, and dynamic range.

The Featured player adds a playback-position marker and click-to-seek interaction.

## Frequency profiles

A Frequency Profile is an averaged spectrum of the entire clip rather than a time-based spectrogram. It is stored as protected JSON containing normalised frequency bins, peak frequency, and spectral centroid.

Configurable detail levels provide 96, 192, 384, or 512 stored bins. The frequency axis can use linear spacing for measurement-oriented material or logarithmic spacing for speech and music. Minimum/maximum frequency and dynamic range are configurable.

The Featured player draws the profile as a responsive canvas curve with configurable background, fill, line, and grid colours. The Frequency Profile selector is offered only when profile data exists.

## Automatic queueing

When an analysis type is enabled globally, its job is queued automatically after:

- Single clip creation
- Browser bulk upload
- Directory import
- Individual file replacement
- Bulk replacement

The upload or import request does not synchronously generate the derivative.

## Manual and bulk actions

The Clip editor can generate or regenerate one clip. The maintenance page can queue missing or stale analyses, retry failures, regenerate all eligible clips, or delete all data of one analysis type.

Continue with [Integrity and maintenance](maintenance.md) for queue processing.

## MP3 playback previews

In **Component Options → Processing → MP3 playback preview**, enable generation and choose VBR quality, CBR or ABR target bitrate. Automatic channel selection retains mono input. An explicit stereo setting upmixes mono. You can also select a sample rate, joint stereo and optional high-pass or low-pass filters. Lower VBR numbers give higher quality. The encoder requires FFmpeg with libmp3lame, FFprobe, and write access to the configured preview directory. Previews cover the entire clip. An uploaded MP3 is encoded separately, just like M4A, WAV, or FLAC.

The MP3 settings in **Processing** group download preference and original retention together. Original downloads automatically fall back to the generated MP3 after the original is discarded. Prefer MP3 allows fallback to the upload while MP3 only waits for conversion. Keep originals by default or change the default and override it on individual uploads, replacements, bulk uploads and folder imports. Deleting an inbox file is a separate folder-import option.

Saving an audio upload from the clip editor starts the enabled analyses and preview on the destination page. Keep the page open during processing. If you leave, unfinished jobs can be resumed in Maintenance. Playback can use the upload while the preview is pending. MP3 downloads become available when the preview is ready. Use **Generate MP3 preview** in the clip editor to retry an individual conversion.

Removing an original requires a verified MP3 and successful completion of the analyses requested for that upload. After removal, the generated MP3 is the primary audio file for playback, downloads, analysis, and complete archive exports. Rebuilding at a different quality requires uploading a source again. If you switch to original downloads later, clips with only a generated MP3 display **Download MP3**.

Existing clips are processed on request under **Integrity & Maintenance**. Queue missing previews, or queue all previews to rebuild from retained uploads at the current quality. Run the processing queue to start encoding. Changing the global retention default applies to future uploads.

In **Clips → Batch**, select clips to regenerate previews or queue file removal. Maintenance offers the same cleanup archive-wide. Confirm the file type, then run the queue. Removing originals requires the enabled analyses to match the upload. Preview cleanup retains derivatives when the original requires a compatibility preview or downloads require MP3.
