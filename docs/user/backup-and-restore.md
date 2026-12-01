# Archive export and restore

Archive export and restore are available on **Integrity & Maintenance** and require PHP `ZipArchive`.

## Export scopes

| Scope | Contents |
| --- | --- |
| Metadata only | Clips, categories, tags, relations, ACL data, Custom Fields, counters, file/analysis records, and portable configuration |
| Metadata and analyses | Metadata plus generated waveform, spectrogram, and frequency-profile files |
| Complete archive | Metadata, analyses, all primary audio files, and separate previews by default |

**Include playback previews** applies to all three scopes. The default includes previews for complete archives. Choose **Yes** to include previews with metadata or analyses, or **No** to omit separate previews from a complete backup. A complete backup always includes the only remaining MP3 for a clip whose upload was discarded.

A restore can use an included preview as the primary audio when the archive omits the upload. When merging into an archive that still has the matching original, the preview can be restored alongside it. After restoring a complete backup that excluded separate previews, use **Queue missing or failed MP3 previews** to rebuild them from retained uploads.

Exports use a versioned manifest and SHA-256 checksums. Requested files are not silently omitted: an export fails when required managed files cannot be included.

## Inspection

Select an export through browser upload or the configured inbox. Inspection copies it into protected staging and validates format, version, paths, symbolic-link/traversal safety, sizes, and checksums before any archive data changes.

## Restore modes

- Restore into an empty archive
- Merge into the current archive
- Replace current archive after explicit confirmation

Merge conflict policies are skip existing, update public metadata only, or update metadata and included files.

Clip identity uses persistent UUIDs. Categories, tags, fields, ACL, users, and access structures are mapped to the destination installation rather than relying on source numeric IDs.

## Safety

Restore uses database transactions and protected file staging. Newly copied files are removed on failure, database changes are rolled back, and superseded files are deleted only after commit.

After a successful restore, rebuild the Joomla Smart Search index.
