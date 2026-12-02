# Testing

## Static validation

For every release:

- Run `php -l` over PHP files.
- Parse XML files.
- Parse JSON asset manifests.
- Check JavaScript syntax with an available parser/runtime.
- Check CSS structure where tooling is available.
- Confirm English and German language-key parity and duplicate-free keys.
- Test ZIP CRC integrity for the outer package and every nested archive.

## Installation and update

Test both:

- Fresh installation on Joomla! 6
- Update over the previous released version with existing clips and configuration

Verify database migrations, extension enabled states, menu-item forms, and component configuration.

## Administrator workflows

Cover single creation, editing, Batch Apply/Cancel, bulk upload, directory import, individual and bulk replacement, analysis queue processing, integrity checks, cleanup, export, and restore.

## Frontend workflows

Cover Archive filtering/sorting/pagination, Tag Directory, Clip Detail, Previous/Next, Related Clips, ratings, protected downloads, Sound Board, playlists, modules, content placeholders, Smart Search, frontend editing, and routing with multiple menu items.

For Sound Boards, cover Pad Trigger and Chromatic Keyboard modes, pad selection with number keys, the onscreen and computer keyboards, configured polyphony, the board-wide visitor Polyphonic switch, octave changes, MIDI permission/device changes where supported, and mobile audio unlocking. Treat the 0.12.1 live sampler path as the regression baseline: `setSamplerMode`, sampler selection, AudioContext/buffer loading, `startSamplerVoice`, `playSamplerNote`, and MIDI handling must remain behaviorally unchanged unless intentionally revised. Confirm that the visitor switch is absent when configured polyphony is disabled, switching to monophonic mode immediately stops active voices, subsequent Pad Trigger clips cut each other out, chromatic notes cut each other out, and MIDI Note Off retains documented one-shot playback. Test `mode`, `octave`, `pad`, and `polyphony` in both query strings and shared-board fragments, and confirm generated shared URLs retain the current state. Test Sound Board-to-playlist and playlist-to-Sound Board conversion for ordering, empty/unavailable clips, pad-count limits, occupied-board confirmation, storage failures, and disabled feature switches.

For Sound Board recordings, test the global and menu-item enable switches, stateful Record/Stop-recording and Play/Stop transport buttons, browser persistence, rename/delete, JSON export/import, pad-trigger timing, MIDI velocity, note-on/note-off piano-roll lengths, octave changes, mode changes, polyphony changes, and sampler source-pad selection changes. The compact piano roll must colour events consistently by pad and show new notes live while recording, including growing held-note lengths. Replay must resolve the embedded board into private backing state, reject malformed/oversized recordings, and omit inaccessible or UUID-mismatched clips rather than playing an unrelated numeric ID. While replay is running, changing the live sampler pad/octave/mode/polyphony must not be overwritten by backing events, and live jamming must use the selected live pad while backing notes continue using their recorded pads. Starting overdub from Chromatic Keyboard mode must not visibly or internally switch the live Sound Board to Pad Trigger mode.

Test Record overdub through natural track completion and manual Stop. New events must merge in timestamp order, sampler selection changes must be retained, independent overdub layers must allow simultaneous multi-pad melodies even when another layer is monophonic, and Undo overdub must restore the exact previous event list and duration. Legacy 0.12.0 JSON without `layer` must import and replay as layer 0.

For Clip Detail, test `start`/`t` with integer and decimal seconds, out-of-range values, `pitch` with and without the Featured varispeed control, and Share links generated from live player position and varispeed state.

Test desktop and mobile Safari, Chrome, Firefox, and Edge where practical. iPhone Safari is important for player-control and Web Audio user-gesture regressions.

## Security

Exercise unauthorised direct routes, inaccessible clips/categories, CSRF failures, malformed Range headers, invalid filter input, path traversal, symlink escape, MIME mismatches, and process-argument injection attempts.

## Media fixtures

Maintain representative AAC/M4A, ALAC/M4A, MP3, Ogg Vorbis, Opus, WAV, FLAC, Unicode filenames, duplicates, invalid media, very short clips, and long clips.

See the [0.13.2 setup and test guide](../user/0.13.2-testing.md).

## Version 0.14 focused checks

- `php docs/developer/tests/archive-state.php`: optional embed filters, duration parsing, date validation, result bounds and session isolation.
- `php docs/developer/tests/content-list.php`: list grammar and legacy placeholders.
- `php docs/developer/tests/embedded-table.php`: production desktop/mobile templates, escaping, unique player IDs and independent sort links.
- `php docs/developer/tests/module-tags.php`: eligibility SQL plus local-midnight boundaries (Berlin winter/summer, Los Angeles, Kathmandu), shared module/menu date logic. Requires PDO SQLite and SimpleXML.
- `node docs/developer/tests/bulk-upload.mjs`: production queue interactions with a DOM and mocked server responses. Install `linkedom`, or point `AUDIOARCHIVE_TEST_NODE_MODULES` to a directory containing it.
- Optional `node docs/developer/tests/bulk-upload-browser.mjs`: Chromium equivalent. Requires Playwright plus its installed Chromium; `CHROMIUM_PATH` can select a system browser.

Live Joomla verification: create each of the four clip-selection menu modes, with SEF enabled and disabled, with/without an Archive menu item; verify canonical/share links identify the selected clip. Test two embedded lists with overlapping clips, sorting, playback, ratings and narrow-screen cards. Test real bulk uploads and FFmpeg processing, including a failed analysis and a second upload batch.

## Version 0.14.1

Run `php docs/developer/tests/embedded-pagination.php` for default caps, independent page sizes, partial last pages, smaller matching totals, empty results, out-of-range pages, scoped links and sorting resets. Verify two embedded lists in a live Joomla article, including sorting from a later page and navigation with SEF enabled.

## Version 0.14.2

Run `php docs/developer/tests/pagination-links.php` for generated Archive/My Clips links and sorting resets. Run `php docs/developer/tests/page-urls.php` for page conversion, legacy links, precedence, overflow protection and filter reset. Run `module-tags.php` for daily selection independent of instance/input order, alongside the timezone boundary tests. On Joomla, check Archive and My Clips page links with SEF enabled/disabled, legacy bookmarks, sort/filter/page-size resets and identical module/menu daily filters.

## Version 0.14.3

Run `node docs/developer/tests/archive-lazy-players.mjs` to verify that off-screen players show custom controls without running full setup, and that intersection, focus and captured click activation remain available. On the site, scroll rapidly through 150 rows, switch between mobile and desktop widths, and activate a newly visible player by mouse and keyboard. With JavaScript disabled, verify native playback remains available.

## Version 0.15.0

- `php docs/developer/tests/external-embeds.php`: production eligibility SQL against SQLite, public/category/ancestor restrictions, signed event expiry/purpose/clip binding, permission revocation, protected-media forwarding and separate analytics events.
- `node docs/developer/tests/external-embed-events.mjs`: actual browser handlers with deterministic DOM adapters; all presentation URLs, preview exclusion, per-frame deduplication and copy success/failure.
- `php docs/developer/tests/external-embed-render.php`: renders all four production player layouts and Share dialog as JSON for fixture inspection.
- Optional `node docs/developer/tests/external-embeds.mjs`: Playwright cross-origin browser checks. `PHP_BINARY` and `CHROMIUM_PATH` select local executables.

Release validation: all PHP regression scripts and syntax checks pass; XML/JSON, rendered template escaping/translations and documentation links checked. The unrelated bulk-upload DOM harness could not run because its optional linkedom dependency is absent. Browser verification could not run in the build environment because Chromium could not create its process socket. Live Joomla installation/update, server headers, cross-origin rendering and Safari remain to be verified.

## Version 0.15.1

- Extended `external-embeds.php`: inheritance/overrides for frame colours, CSS-value rejection, hide-only URL choices, immutable view/clip IDs and public language-aware menu selection.
- Extended `external-embed-events.mjs`: generated/preview URLs respond to title/footer checkboxes; existing copy/play event rules remain unchanged.
- Rendered production templates checked for configured colours, translated options, code icon and complete omission of hidden title/footer.
- `JOOMLA_ROUTER_RULES=/path/to/joomla/libraries/src/Component/Router/Rules php docs/developer/tests/embed-routing.php`: native Joomla StandardRules/NomenuRules build and parse. Verified using Joomla 6.0.0 routing-rule sources.
- PHP syntax, XML/JSON, relevant access/pagination/player/share regression checks and package integrity passed.
- Chromium remains unable to start in the build environment (process socket restriction). Live Joomla installation, menu creation, SEF configuration and browser appearance need verification on the site.

## Version 0.19.6

Run `php docs/developer/tests/unified-player.php` to render all five production player presentations and verify analysis preferences, fallbacks and the optional playlist analysis template. The build script now rejects PHP syntax errors before packaging.
