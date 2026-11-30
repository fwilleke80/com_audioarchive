# Punga Analytics events

Punga Audio Archive optionally dispatches Joomla events named `onPungaAnalyticsRecord`. It has no hard dependency on Punga Analytics and isolates listener failures.

## Event types

| Event | Meaning |
| --- | --- |
| `audio.play` | A protected play-count request accepted the first ordinary play for a clip in the current page view, or an enabled Sound Board trigger was recorded |
| `audio.download` | An authorised GET download is about to be delivered |
| `audioarchive.playlist.created` | A browser-local playlist was created |
| `audioarchive.playlist.created_from_soundboard` | A Sound Board was saved as a playlist |
| `audioarchive.playlist.deleted` | A playlist was deleted |
| `audioarchive.playlist.clip_added` | A clip was added |
| `audioarchive.playlist.clip_removed` | A clip was removed |
| `audioarchive.playlist.play` | Playlist playback started, including automatic continuation |
| `audioarchive.playlist.shared` | Sharing completed |
| `audioarchive.playlist.saved_shared` | A received playlist was saved locally |
| `audioarchive.soundboard.play` | A Sound Board voice started |
| `audioarchive.soundboard.loaded_from_playlist` | A playlist was loaded into the Sound Board |
| `audioarchive.soundboard.shared` | Sound Board sharing completed |

## Clip payload

Clip-related payloads identify at least:

```text
component:  com_audioarchive
view_name:  clip
item_type:  audioarchive.clip
item_id:    stable clip ID
item_title: current clip title
```

## Counting rules

Ordinary unified-player play recording is de-duplicated per clip during the current page view. Sound Board triggers are counted individually when Sound Board recording is enabled, including repeated and overlapping voices. Chromatic sampler events use `play_source` values such as `midi`, `computer_keyboard`, and `onscreen_keyboard`, with validated MIDI note and velocity fields when available.

HEAD requests and playback streams do not create download events. Disabling the corresponding aggregate counter suppresses its standard play/download event.

## External embeds (0.15.0)

`audio.embed` records successful Copy embed code actions. `audio.play_embedded` records actual iframe playback, updating the clip play total without dispatching `audio.play`. Both use the existing clip identity/title payload and `onPungaAnalyticsRecord` bridge. They recheck current embedding eligibility. Preview frames do not count. Play-count configuration also controls embedded playback events. Event signatures bind clip, purpose and expiry, without requiring third-party cookies. Source-site cookies permit the existing short playback throttle; otherwise deduplication is per frame load. See [external embeds](../user/external-embeds.md).

## Rating clicks (0.18.6)

`audio.like` and `audio.dislike` identify the clicked button. They are dispatched server-side only after a successful vote commit, with the standard clip payload. A click that withdraws a vote counts as another click on that button. Switching votes records the button clicked, not two events. These are interaction counts, not current vote totals or net score; no historical votes are backfilled. Synchronization, migration, rejected requests and failed saves do not emit events. An analytics listener failure never fails the vote.

In **Punga Analytics → Custom events** (under Options in older versions), create these definitions:

| Setting | Like clicks | Dislike clicks |
| --- | --- | --- |
| Event identifier | `audio.like` | `audio.dislike` |
| Display title | Like clicks | Dislike clicks |
| Required source component | `com_audioarchive` | `com_audioarchive` |
| Record this event | Yes | Yes |
| Show overview total | Yes | Yes |
| Show in activity trend | Yes | Yes |
| Show in hour and weekday reports | Optional | Optional |
| Show item ranking | Yes | Yes |
| Ranking card title | Clips by Like clicks | Clips by Dislike clicks |
| Full report title | Clip Like clicks | Clip Dislike clicks |

Chart colour and summary icon are presentation choices. Keep the system plugin enabled; normal Analytics exclusions still apply. With **Record configured events only**, both identifiers must be defined and enabled to be collected.
