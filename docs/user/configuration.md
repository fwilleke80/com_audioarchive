# Initial configuration

Open **Components → Punga Audio Archive → Options**. The same component settings are also available from Joomla Global Configuration.

## General

Configure the default category, access level, publication state, play counts, and download counts for new clips.

The component-wide **Frontend archive access** setting protects direct component routes in addition to ordinary menu-item access levels.

## Ratings, Playlists, and Sound Boards

These features have separate tabs:

- **Ratings** controls whether Like/Dislike voting is enabled and who may vote.
- **Playlists** enables browser-local playlists and controls playlist-table colours.
- **Sound Boards** separates general options from styling. General options enable the Sound Board, set pad count, play counting and whether visitor-selectable polyphony is available, independently enable the chromatic sampler, and enable or disable browser-local Sound Board performance recordings. The recordings setting can also be overridden by an individual Sound Board menu item. When polyphony is permitted, one board-wide switch controls both Pad Trigger and Chromatic Keyboard playback. Styling controls optional pad colours.

Disabling the Sound Board hides its page and all **Add to Sound Board** actions. Disabling Playlists also removes Sound Board-to-playlist conversion.

## Storage

Configure:

- Original-file storage
- Reserved compatibility-preview storage
- Shared analysis-data storage
- Import inbox
- Recursive import behaviour
- Symbolic-link policy

Store managed media outside the public web root where practical. When it remains inside the web root, Punga Audio Archive still delivers it through protected controllers rather than exposing managed filenames.

## Upload and import

Review permitted extensions and MIME types, size and duration limits, duplicate policy, title generation, recording-date policy, and inbox cleanup behaviour.

## Public Archive

Configure visible filters, list columns, default ordering, page size, compact pagination, and Archive filter/list colours. Individual Archive menu items can override appropriate defaults.

## Playback and downloads

Choose default player presentations and colours—including Frequency Profile background, fill, line, and grid colours—preferred Featured-player analysis view, backend preview presentation, and download access. The optional **Show Featured speed/pitch control** switch adds a continuous ±2-octave varispeed slider to Featured players; pitch and playback speed move together live, with a centre snap at normal 1.00× speed.

## Clip Detail and Related Clips

Configure metadata visibility, player presentation, ratings, sharing, downloads, Previous/Next navigation, and the Related Clips subgroup.

Related Clips options include visibility, result count, minimum shared tags, ranking strategy, visible columns, and Share/Add actions.

## Processing

Enable waveform, spectrogram, or frequency-profile generation and set their detail parameters. Frequency Profile options include bin/detail level, linear or logarithmic frequency scale, minimum and maximum frequency, and dynamic range. When an analysis type is enabled globally, its job is queued automatically whenever a new original is stored or an existing original is replaced.

Configure FFmpeg and optional FFprobe paths, process timeout, and maximum attempts. Paths can be absolute or relative to the Joomla root, but a relative path must remain within that root.

## Uninstallation

Review whether managed media should be retained if the extension is uninstalled. Back up the database and media before uninstalling.

### Download mode (0.15.2)

Under **Playback and Downloads → Download mode**, choose **Plain download links** (the default) or **JavaScript buttons with download tickets**. The selection applies globally to clip detail pages, clip modules and external embeds. Existing download permissions and display switches still apply.

JavaScript buttons request a signed, short-lived download URL only when clicked. The download endpoint rejects requests without a valid ticket in this mode, including previously copied plain URLs. Tickets last ten minutes and are bound to the clip, user and site/embed context. Permissions are checked again when the file is requested. External embeds use anonymous permissions without requiring third-party cookies.

Retries and byte-range requests may reuse a ticket during its lifetime. With download counting enabled, each ticket increments the counter and dispatches `audio.download` only once when a valid file transfer starts. HEAD requests and invalid ranges do not count. A started transfer is not proof that the visitor saved the complete file. Expired tickets are cleaned up when new tickets are issued.

This discourages simple link-following crawlers; it is not comprehensive bot protection. Automated clients can still perform the request sequence, and publicly playable audio remains accessible through playback. JavaScript is required in ticket mode; visitors without it see an explanatory message. Choose plain links for normal copyable download URLs and no-JavaScript downloads. Pages left open for over twelve hours may need a reload before requesting a ticket.

### Compact archive filter layout (0.15.4)

Search and the other enabled controls now wrap in the wider left column. Tags occupy an independent right column; narrower containers stack the columns. Hidden fields leave no reserved slots, and hiding Tags lets the remaining controls use the full width. The existing global and archive menu-item visibility settings continue to apply.

## Details card visibility (0.15.10)

In Component Options → Clip Detail → Details card, choose which rows appear, including upload date and each creative metadata field. Public Archive menu items provide matching overrides under Clip Detail; Use Global inherits component settings. Empty metadata values remain omitted, and hiding all rows removes the card. These controls affect presentation, not data access permissions.

Personal Collections is now a subgroup in Users & Quotas; existing sharing settings are preserved.

## Shared playback controls

Play on any archive row, clip, module or playlist to select the clip in the bottom player. Other presentations of the same clip follow its position, mute and speed. A playlist advances when it owns playback. The Sound Board retains its independent sampler voices. Navigating to another page ends the listening session.

Under **Players**, choose which in-page controls appear, whether to show the title inside the player, compact spacing, and bottom-player visibility. Menu items, the module and content plugin can override these defaults. For example, `{audioarchive list show_seek="1" show_mute="0" tight_spacing="1"}` adds seek controls to an embedded table. The bottom player uses the selected presentation’s colours. Enable clip artwork to display an uploaded cover to visitors who can access the clip.

### Bottom player

Under **Players → Bottom player**, configure visibility, artwork, rewind and volume. The linked title appears above the controls. Enable **Clip owner beside title** to append the owner’s display name where available. This option is off by default. The selected pitch carries across clip changes on the page, including playlist advancement. Click the title to open the current clip. **Shared player colours** apply to the bar and inline players. **In-page player presentations** controls layouts rendered inside the page. Use Joomla’s **Toggle Inline Help** button to show field descriptions.
