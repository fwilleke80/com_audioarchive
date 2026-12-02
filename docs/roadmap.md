# Punga Audio Archive roadmap

Agreed with Frank on 15 November 2026. This is the active roadmap and supersedes the priorities in the historical project specification and earlier planning documents.

## Delivered in 0.19.10

### Choose clips directly from Sound Board pads

- On an editable board, show **+ Add clip** on empty pads. Clicking or tapping the pad opens a searchable clip picker for that slot.
- Keep the face of an occupied pad dedicated to playback. A single **…** actions button offers **Replace clip**, **Open clip details**, and **Remove from pad**. Pad actions must also be keyboard accessible.
- Use a compact dialog on desktop and a full-width sheet on phones. Show the target pad number, archive search, optional tag filters, and paged results with title, duration, an audition button, and an explicit assignment action. Apply the archive’s visibility and access rules.
- Auditioning should never trigger a pad or record a note. Assign only on explicit selection, preserve the current assignment on cancellation or save failure, and return focus to the pad.

## Delivered in 0.19.9

- Put the bottom player’s linked clip title on a single row above the controls. Keep the transport buttons in a stable position across track changes, including changes in title length and cover availability. Truncate long titles visually on narrow screens.
- Add an optional localized “by {owner_name}” after the bottom player title, using the clip owner’s public display name when available. Put the option under Players → Bottom player and default it to off.
- Remove the visible “Now playing” message above the playlist selector. Use the existing title inside the Playlist player when its Show title option is enabled. Keep the active row highlighted and retain status feedback for playlist actions and errors.

## Delivered in 0.19.8

- Add **MP3 previews** to the Dashboard’s **Managed storage** breakdown and include their bytes in the total. Count by stored file role so uploaded MP3 originals count under Clips and generated previews count under MP3 previews, including when only the preview is retained.

- Fix playlist pitch persistence. The last pitch explicitly chosen in the Playlist player or bottom player should update both sliders and carry over on automatic advance and manual Previous/Next. Test changes from either slider, including resetting to 1.0×.

- Rename the **Player presentations** tab to **Players**. Replace the presentation selector with labeled subgroups for Minimal, Compact, Default, Featured, Playlist player, and Bottom player. Move the existing Bottom player tab into its subgroup. Keep saved settings and overrides, and group controls and appearance consistently within each presentation.

- Consolidate the 18 component-options tabs into ten, ordered General, Public Archive, Clip Detail, Players, Playlists & Sound Boards, Downloads & Embeds, Users & Contributions, Upload & Storage, Processing, Permissions. In Players, put playback normalization and shared behavior under Shared playback, and player colors and analysis styling under Shared appearance. Retain the six named presentation groups. Put ratings policy under General, frontend contributions and quotas under Users & Contributions, and uninstall media cleanup at the bottom of Upload & Storage. Keep Joomla inline help and preserve existing configuration keys and overrides.

- Simplify Bulk Upload to one keyboard-accessible drop area. Remove the separate **Select files** button and show “Drop audio files here or click to choose files.” inside the area, with a German translation. Keep multi-file selection and drag and drop.

- Add optional Previous and Next buttons under Players → Bottom player, off by default. Follow the playlist order for playlist playback. For archive playback, follow the filtered and sorted result set that launched the clip, including across pagination. Skip only on an explicit button press in archive mode. Use the back button to restart after the configured threshold (initially 0.75 seconds), or go to the previous clip within the threshold. Allow menu items to override this threshold. Disable unavailable navigation at a boundary and hide navigation when there is no ordered source.

## Delivered in 0.19.3

- Replace the clip editor’s cover picker, removal checkbox and Undo button with one artwork area. An empty area accepts a dropped image or opens the file chooser by click or keyboard. Display the current image with an accessible × button at the upper right. Stage additions, replacements and removals locally until Save or Save & Close succeeds. Leaving without saving preserves the stored artwork.
- Reflow the bottom player around visible controls at desktop and mobile widths. Let the seek and pitch sliders share the available space, including when rewind and volume are both enabled. Hidden controls reserve no width.
- Match the Featured player’s snap to 1.0× in the bottom pitch slider.
- Show the current clip’s Like and Dislike actions in the bottom player, respecting rating permissions and the dislike visibility setting. Synchronize vote state with inline controls and on playlist track changes.
- Pair a slightly wider volume slider with a mute toggle. Hide both when volume controls are disabled and restore the previous volume on unmute.
- Offer an optional Playlist analysis panel below the player. Reuse the Featured waveform, spectrogram and frequency profile views. Follow the selected clip through manual changes and automatic advancement, showing only available analyses.

## Delivered in 0.19.2

- Fix the visible `JAUTO` translation key in Component Options → Processing for MP3 encoder effort, sample rate, channels and joint stereo. Verify that each dropdown shows “Auto” in English and “Automatisch” in German.

### Bottom player and component options

- Keep the selected pitch on the page across archive selections and playlist advancement. Label the bottom control “Pitch”.
- Drive the bottom seek slider from the shared media clock on animation frames. Show the end position at natural completion and keep playlist advancement gapless where possible.
- Reuse the inline player's play/pause icons and accessible state labels. Link the current title to the clip detail page, including after automatic track changes.
- Add independent bottom-player switches for a volume slider and rewind-to-start button. Give the pitch slider more usable width and constrain the seek slider on wide screens.
- Reserve the current artwork height even for clips without covers. Strengthen the upward shadow slightly. If straightforward, slide in on first appearance and respect reduced-motion preferences.
- Group component options by shared playback behaviour, in-page presentation, bottom player and downloads. Identify affected presentations and support Joomla's inline help toggle for field descriptions.

### Backend clip editor

- Show the saved cover image to authorised editors when reopening a clip.
- Give a new single-file upload one Save or Apply navigation. Start preview generation and enabled analyses automatically, show completion or failure in place and preserve queue recovery for long-running jobs.

| Order | Milestone | Scope |
| --- | --- | --- |
| 1 — 0.15.0 | External embeds | Public clips only; global enable switch and per-clip owner control; Minimal, Compact, Default and Featured players; Share → Embed with preview and copyable iframe code. Dispatch `audio.embed` on successful copying and `audio.play_embedded` on actual embedded playback, without also dispatching `audio.play`. |
| 2 | Richer metadata | Licence, creator, contributors, recording location, genre/style, year of creation and lyrics. Keep clip ownership/uploader separate from creative credits; reconcile genre/style with existing tags. |
| 3 | Optional public profiles | Opt-in public user pages displaying public clips and explicitly published user playlists. Always preserve individual clip permissions. |
| 4 | Comments | Global enablement plus per-owner/per-clip permission. Plan author, owner and administrator moderation. |
| 5 — later | MP3 playback previews | Generate full-length playback copies from originals such as FLAC, WAV and AIFF; preserve originals. Short excerpts are a separate potential feature. |

Saved archive searches and user favourites are not on the active roadmap. Existing playlists already cover much of the desired personal organisation.

Multi-user support, ownership, frontend uploads, private clips, quotas and account-stored collections are already implemented. They are not future milestones.

Only external embeds are in scope for 0.15.0. The remaining milestones require their own design and implementation releases.

## Cover images and metadata architecture

Cover upload/storage is introduced in 0.15.4 for clips and account playlists. Since 0.15.5, clip covers are submitted with Save/Apply, including on new clips. Public rendering (clip pages, player artwork, playlist artwork and embeds) is a separate design step. Covers are attached to their entity rather than encoded into descriptive metadata or tags. Each entity has at most one cover, and replacing a clip cover does not change a playlist cover.

The richer metadata milestone is implemented in 0.15.7: licence, creator and contributors, recording location, genre/style, creation year and lyrics. Optional public profiles are next in the agreed roadmap. Image-specific attribution, alt text and focal-point settings can be added alongside the cover association when rendering is designed, without changing clip ownership or creative credits. Never infer permission to reuse an image from the audio licence.

## Recorder editing — implemented in 0.16.0

The recorder update adds click-to-seek, explicit Edit mode, correctly pitched audition, dragging, double-click creation/deletion and undo. Draft edits use Save changes / Cancel. Per-layer clip mappings, pad/chromatic event types and polyphony are preserved.

Show clip owner now uses the standard Joomla switch in Component Options → Clip Detail → Details card. Its saved value and default are preserved; menu-item overrides retain Use Global / Show / Hide.

Optional public profiles remain the next main roadmap milestone. Cover-image rendering remains a separate pending design step.
