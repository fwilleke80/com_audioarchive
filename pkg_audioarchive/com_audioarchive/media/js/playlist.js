import {mountPlaylistCovers} from './playlist-covers.js?v=0.18.6';
import {openSoundboardChooser, renderSoundboardChoices} from './board-chooser.js?v=0.18.6';
import {playbackFor, playNormalized, updateNormalization} from './page-playback.js?v=0.19.2';
import {Collections} from './collections.js?v=0.18.6';
const PLAYLIST_STORAGE_KEY = 'com_audioarchive.playlists.v1';
const PLAYLIST_STORAGE_VERSION = 1;
const PLAYLIST_RESOLUTION_BATCH_SIZE = 500;
const SOUNDBOARD_STORAGE_KEY = 'com_audioarchive.soundboard.v1';

/**
 * Read a JSON value from local storage.
 *
 * @param {string} key Storage key.
 * @param {*} fallback Fallback value.
 * @returns {*} Parsed value or fallback.
 */
function playlistReadStorage(key, fallback)
{
	if ([PLAYLIST_STORAGE_KEY, SOUNDBOARD_STORAGE_KEY].includes(key))
	{
		return Collections.read(key, fallback);
	}
	try
	{
		const value = window.localStorage.getItem(key);
		return value === null ? fallback : JSON.parse(value);
	}
	catch (error)
	{
		return fallback;
	}
}

/**
 * Write a JSON value to local storage.
 *
 * @param {string} key Storage key.
 * @param {*} value Value to store.
 * @returns {boolean} True on success.
 */
function playlistWriteStorage(key, value)
{
	try
	{
		window.localStorage.setItem(key, JSON.stringify(value));
		return true;
	}
	catch (error)
	{
		return false;
	}
}

/**
 * Create a browser-local identifier.
 *
 * @returns {string} Random identifier.
 */
function createLocalId()
{
	if (typeof window.crypto?.randomUUID === 'function')
	{
		return window.crypto.randomUUID();
	}

	const bytes = new Uint8Array(16);
	window.crypto.getRandomValues(bytes);
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Validate a clip UUID.
 *
 * @param {*} value Candidate UUID.
 * @returns {string} Normalised UUID or an empty string.
 */
function normaliseClipUuid(value)
{
	const uuid = String(value || '').trim().toLowerCase();
	return /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(uuid)
		? uuid
		: '';
}

/**
 * Normalise one playlist item.
 *
 * @param {*} value Candidate item.
 * @returns {{uuid:string,id:number,title:string}|null} Normalised item.
 */
function normalisePlaylistItem(value)
{
	if (!value || typeof value !== 'object')
	{
		return null;
	}

	const uuid = normaliseClipUuid(value.uuid);
	const id = Math.max(0, Number.parseInt(String(value.id || 0), 10) || 0);
	const title = String(value.title || '').trim().slice(0, 255);

	if (uuid === '')
	{
		return null;
	}

	return {uuid, id, title};
}

/**
 * Normalise one browser-local playlist.
 *
 * @param {*} value Candidate playlist.
 * @param {string} fallbackName Fallback playlist name.
 * @returns {{id:string,name:string,created:number,modified:number,items:Array<{uuid:string,id:number,title:string}>}|null} Normalised playlist.
 */
function normalisePlaylist(value, fallbackName = 'Playlist')
{
	if (!value || typeof value !== 'object')
	{
		return null;
	}

	const id = String(value.id || '').trim().slice(0, 80) || createLocalId();
	const name = String(value.name || fallbackName).trim().slice(0, 120) || fallbackName;
	const created = Number.isFinite(Number(value.created)) ? Number(value.created) : Date.now();
	const modified = Number.isFinite(Number(value.modified)) ? Number(value.modified) : created;
	const seen = new Set();
	const items = [];

	for (const candidate of Array.isArray(value.items) ? value.items : [])
	{
		const item = normalisePlaylistItem(candidate);

		if (!item || seen.has(item.uuid))
		{
			continue;
		}

		seen.add(item.uuid);
		items.push(item);
	}

	return {id, name, created, modified, items};
}

/**
 * Normalise the complete playlist store.
 *
 * @param {*} value Candidate store.
 * @param {string} fallbackName Fallback name for a newly created playlist.
 * @param {boolean} ensurePlaylist Whether to create one playlist when empty.
 * @returns {{version:number,selectedId:string,playlists:Array<object>}} Normalised store.
 */
function normalisePlaylistStore(value, fallbackName = 'Playlist', ensurePlaylist = false)
{
	const candidate = value && typeof value === 'object' ? value : {};
	const playlists = [];
	const seenIds = new Set();

	for (const entry of Array.isArray(candidate.playlists) ? candidate.playlists : [])
	{
		const playlist = normalisePlaylist(entry, fallbackName);

		if (!playlist)
		{
			continue;
		}

		if (seenIds.has(playlist.id))
		{
			playlist.id = createLocalId();
		}

		seenIds.add(playlist.id);
		playlists.push(playlist);
	}

	if (ensurePlaylist && playlists.length === 0)
	{
		const now = Date.now();
		playlists.push({id: createLocalId(), name: fallbackName, created: now, modified: now, items: []});
	}

	let selectedId = String(candidate.selectedId || '').trim();

	if (!playlists.some((playlist) => playlist.id === selectedId))
	{
		selectedId = playlists[0]?.id || '';
	}

	return {version: PLAYLIST_STORAGE_VERSION, selectedId, playlists};
}

/**
 * Read the playlist store.
 *
 * @param {string} fallbackName Fallback name.
 * @param {boolean} ensurePlaylist Whether to create a default playlist.
 * @returns {{version:number,selectedId:string,playlists:Array<object>}} Playlist store.
 */
function readPlaylistStore(fallbackName = 'Playlist', ensurePlaylist = false)
{
	return normalisePlaylistStore(
		playlistReadStorage(PLAYLIST_STORAGE_KEY, {}),
		fallbackName,
		ensurePlaylist
	);
}

/**
 * Persist the playlist store.
 *
 * @param {object} store Store to persist.
 * @returns {boolean} True on success.
 */
async function writePlaylistStore(store)
{
	// Pass the live working copy so failed writes can restore it before UI rendering.
	return Collections.write(PLAYLIST_STORAGE_KEY, store);
}

/**
 * Return one playlist by identifier.
 *
 * @param {object} store Playlist store.
 * @param {string} playlistId Playlist identifier.
 * @returns {object|null} Playlist or null.
 */
function findPlaylist(store, playlistId)
{
	return store.playlists.find((playlist) => playlist.id === playlistId) || null;
}

/**
 * Return a unique playlist name.
 *
 * @param {object} store Playlist store.
 * @param {string} requestedName Requested name.
 * @returns {string} Unique name.
 */
function makeUniquePlaylistName(store, requestedName)
{
	const base = String(requestedName || 'Playlist').trim().slice(0, 120) || 'Playlist';
	const names = new Set(store.playlists.map((playlist) => playlist.name.toLocaleLowerCase()));

	if (!names.has(base.toLocaleLowerCase()))
	{
		return base;
	}

	let suffix = 2;

	while (names.has(`${base} (${suffix})`.toLocaleLowerCase()))
	{
		suffix++;
	}

	return `${base} (${suffix})`;
}

/**
 * Create a playlist in a store.
 *
 * @param {object} store Playlist store.
 * @param {string} name Requested name.
 * @returns {object} Created playlist.
 */
function createPlaylist(store, name)
{
	const now = Date.now();
	const playlist = {
		id: createLocalId(),
		name: makeUniquePlaylistName(store, name),
		created: now,
		modified: now,
		items: [],
	};
	store.playlists.push(playlist);
	store.selectedId = playlist.id;
	return playlist;
}

/**
 * Add a clip to one playlist without duplicates.
 *
 * @param {object} playlist Target playlist.
 * @param {{uuid:string,id:number,title:string}} clip Clip identity.
 * @returns {boolean} True when inserted.
 */
function addClipToPlaylist(playlist, clip)
{
	if (!playlist || playlist.items.some((item) => item.uuid === clip.uuid))
	{
		return false;
	}

	playlist.items.push(clip);
	playlist.modified = Date.now();
	return true;
}

/**
 * Append multiple clips to one playlist in source order without duplicates.
 *
 * @param {object} playlist Target playlist.
 * @param {Array<{uuid:string,id:number,title:string}>} clips Ordered clip identities.
 * @returns {number} Number of inserted clips.
 */
function addClipsToPlaylist(playlist, clips)
{
	if (!playlist)
	{
		return 0;
	}

	const existing = new Set(playlist.items.map((item) => item.uuid));
	let added = 0;

	for (const candidate of clips)
	{
		const clip = normalisePlaylistItem(candidate);

		if (!clip || existing.has(clip.uuid))
		{
			continue;
		}

		existing.add(clip.uuid);
		playlist.items.push(clip);
		added++;
	}

	if (added > 0)
	{
		playlist.modified = Date.now();
	}

	return added;
}

/**
 * Post one optional analytics interaction.
 *
 * @param {string} url Endpoint URL.
 * @param {string} tokenName CSRF token field name.
 * @param {string} eventType Stable event type.
 * @param {object} data Optional clip context. Browser-local playlist names and identifiers are never transmitted.
 * @returns {void}
 */
function recordPlaylistInteraction(url, tokenName, eventType, data = {})
{
	if (url === '' || tokenName === '' || eventType === '')
	{
		return;
	}

	const body = new URLSearchParams();
	body.set('event_type', eventType);
	body.set(tokenName, '1');

	if (Number.isInteger(data.clipId) && data.clipId > 0)
	{
		body.set('clip_id', String(data.clipId));
	}

	fetch(url, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
			'X-Requested-With': 'XMLHttpRequest',
		},
		body: body.toString(),
		credentials: 'same-origin',
		keepalive: true,
	}).catch(() =>
	{
		// Statistics are optional and must not interrupt playlist actions.
	});
}

/**
 * Copy text to the clipboard with a legacy fallback.
 *
 * @param {string} text Text to copy.
 * @returns {Promise<boolean>} Copy result.
 */
async function playlistCopyText(text)
{
	if (navigator.clipboard && window.isSecureContext)
	{
		try
		{
			await navigator.clipboard.writeText(text);
			return true;
		}
		catch (error)
		{
			// Continue with the selection fallback.
		}
	}

	const textarea = document.createElement('textarea');
	textarea.value = text;
	textarea.style.position = 'fixed';
	textarea.style.opacity = '0';
	document.body.appendChild(textarea);
	textarea.select();
	const result = document.execCommand('copy');
	textarea.remove();
	return result;
}

/**
 * Open the native share sheet.
 *
 * @param {string} title Share title.
 * @param {string} url URL to share.
 * @returns {Promise<boolean>} True when sharing completed.
 */
async function playlistNativeShare(title, url)
{
	if (typeof navigator.share !== 'function')
	{
		return false;
	}

	try
	{
		await navigator.share({title, url});
		return true;
	}
	catch (error)
	{
		return false;
	}
}

/**
 * Encode a value as base64url JSON.
 *
 * @param {*} value JSON-compatible value.
 * @returns {string} Encoded payload.
 */
function encodePlaylistPayload(value)
{
	const bytes = new TextEncoder().encode(JSON.stringify(value));
	let binary = '';
	bytes.forEach((byte) =>
	{
		binary += String.fromCharCode(byte);
	});
	return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Decode a base64url JSON value.
 *
 * @param {string} encoded Encoded payload.
 * @returns {*|null} Decoded value or null.
 */
function decodePlaylistPayload(encoded)
{
	try
	{
		const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - encoded.length % 4) % 4);
		const binary = window.atob(padded);
		const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
		return JSON.parse(new TextDecoder().decode(bytes));
	}
	catch (error)
	{
		return null;
	}
}

/**
 * Position a fixed popover next to its toggle.
 *
 * @param {HTMLElement} toggle Toggle element.
 * @param {HTMLElement} popover Popover element.
 * @returns {void}
 */
function positionPlaylistPopover(toggle, popover)
{
	if (popover.hidden)
	{
		return;
	}

	const gap = 6;
	const viewportPadding = 8;
	const toggleRect = toggle.getBoundingClientRect();
	const popoverRect = popover.getBoundingClientRect();
	let left = toggleRect.right + gap;
	let top = toggleRect.top;

	if (left + popoverRect.width > window.innerWidth - viewportPadding)
	{
		left = toggleRect.left - popoverRect.width - gap;
	}

	if (left < viewportPadding)
	{
		left = Math.min(
			Math.max(viewportPadding, toggleRect.left),
			Math.max(viewportPadding, window.innerWidth - popoverRect.width - viewportPadding)
		);
		top = toggleRect.bottom + gap;
	}

	if (top + popoverRect.height > window.innerHeight - viewportPadding)
	{
		top = Math.max(viewportPadding, window.innerHeight - popoverRect.height - viewportPadding);
	}

	popover.style.left = `${Math.round(left)}px`;
	popover.style.top = `${Math.round(top)}px`;
}

/**
 * Close all playlist-managed popovers.
 *
 * @param {HTMLElement|null} retained Optional retained menu.
 * @returns {void}
 */
function closePlaylistPopovers(retained = null)
{
	document.querySelectorAll('[data-audioarchive-add-to-menu], [data-audioarchive-add-all-menu], [data-audioarchive-playlist-row-share-menu], [data-audioarchive-playlist-share-menu]').forEach((menu) =>
	{
		if (menu === retained)
		{
			return;
		}

		const toggle = menu.querySelector('[aria-expanded]');
		const popover = menu.querySelector('[role="menu"]');

		if (toggle)
		{
			toggle.setAttribute('aria-expanded', 'false');
		}

		if (popover instanceof HTMLElement)
		{
			popover.hidden = true;
		}
	});
}

/**
 * Choose an account Sound Board or add directly to the guest board.
 *
 * @param {{id:number,title:string}} clip Clip identity.
 * @param {HTMLElement} origin Origin element.
 * @returns {boolean} True when present after the operation.
 */
async function addClipToSoundboard(clip, origin)
{
	const configurationRoot = origin.closest('[data-audioarchive-soundboard-pad-count]')
		|| document.querySelector('[data-audioarchive-soundboard-pad-count]');
	const padCount = Math.max(4, Math.min(36, Number.parseInt(configurationRoot?.dataset.audioarchiveSoundboardPadCount || '12', 10)));
	if (Collections.backend === 'server')
	{
		openSoundboardChooser(origin.querySelector('[aria-expanded]') || origin, clip, padCount);
		return false;
	}
	const fullLabel = configurationRoot?.dataset.audioarchiveSoundboardFullLabel || 'The Sound Board is full.';
	const rawBoard = playlistReadStorage(SOUNDBOARD_STORAGE_KEY, []);
	const board = Array.isArray(rawBoard) ? rawBoard.slice(0, padCount) : [];
	const clipUuid = String(clip.uuid || '').trim().toLowerCase();
	const clipTitle = String(clip.title || '').trim();
	const existing = board.findIndex((entry) =>
	{
		if (!entry || Number.parseInt(entry.id, 10) !== clip.id)
		{
			return false;
		}

		const entryUuid = String(entry.uuid || '').trim().toLowerCase();

		if (clipUuid !== '' && entryUuid !== '')
		{
			return entryUuid === clipUuid;
		}

		return String(entry.title || '').trim() === clipTitle;
	});

	if (existing >= 0)
	{
		if (clipUuid !== '' && String(board[existing]?.uuid || '').trim() === '')
		{
			board[existing].uuid = clipUuid;
			await Collections.write(SOUNDBOARD_STORAGE_KEY, board);
		}

		return true;
	}

	let slot = board.findIndex((entry) => entry === null);

	if (slot < 0 && board.length < padCount)
	{
		slot = board.length;
	}

	if (slot < 0)
	{
		window.alert(fullLabel);
		return false;
	}

	board[slot] = {id: clip.id, uuid: clipUuid, title: clipTitle};
	return await Collections.write(SOUNDBOARD_STORAGE_KEY, board);
}

/**
 * Return occupied Sound Board clips in pad order.
 *
 * @param {number} padCount Maximum number of pads.
 * @returns {Array<{id:number,title:string}>} Occupied clips.
 */
function readOccupiedSoundboardClips(padCount)
{
	const rawBoard = playlistReadStorage(SOUNDBOARD_STORAGE_KEY, []);
	const clips = [];

	for (const candidate of Array.isArray(rawBoard) ? rawBoard.slice(0, padCount) : [])
	{
		const id = Math.max(0, Number.parseInt(String(candidate?.id || 0), 10) || 0);

		if (id > 0)
		{
			clips.push({id, title: String(candidate?.title || '').trim().slice(0, 255)});
		}
	}

	return clips;
}

/**
 * Convert resolved Sound Board clips to playlist entries in pad order.
 *
 * @param {Array<{id:number,title:string}>} boardClips Occupied board clips.
 * @param {object} resolvedById Public clip metadata keyed by numeric ID.
 * @returns {Array<{uuid:string,id:number,title:string}>} Playlist entries.
 */
function buildPlaylistItemsFromSoundboard(boardClips, resolvedById)
{
	const items = [];
	const seen = new Set();

	for (const boardClip of boardClips)
	{
		const item = normalisePlaylistItem(resolvedById?.[String(boardClip.id)]);

		if (!item || seen.has(item.uuid))
		{
			continue;
		}

		seen.add(item.uuid);
		items.push(item);
	}

	return items;
}

/**
 * Convert resolved playlist entries to Sound Board clips in playlist order.
 *
 * @param {object} playlist Source playlist.
 * @param {Map<string, object>} resolvedItems Resolved public clip metadata.
 * @param {number} padCount Maximum number of pads.
 * @returns {Array<{id:number,title:string}>} Sound Board clips.
 */
function buildSoundboardFromPlaylist(playlist, resolvedItems, padCount)
{
	const board = [];

	for (const entry of Array.isArray(playlist?.items) ? playlist.items : [])
	{
		const item = resolvedItems.get(entry.uuid);
		const id = Math.max(0, Number.parseInt(String(item?.id || 0), 10) || 0);

		if (id <= 0)
		{
			continue;
		}

		board.push({id, title: String(item?.title || entry.title || '').trim().slice(0, 255)});

		if (board.length >= padCount)
		{
			break;
		}
	}

	return board;
}

/**
 * Substitute conversion labels supplied by Joomla language strings.
 *
 * @param {string} template Label containing optional %s and %d placeholders.
 * @param {string} name Playlist name.
 * @param {number} count Clip count.
 * @returns {string} Formatted label.
 */
function formatPlaylistSoundboardLabel(template, name = '', count = 0)
{
	return String(template || '')
		.replace('%s', name)
		.replace('%d', String(count));
}

/**
 * Build playlist choices inside an Add to menu.
 *
 * @param {HTMLElement} container Choice container.
 * @param {HTMLElement} menu Menu root.
 * @returns {void}
 */
function renderAddToPlaylistChoices(container, menu)
{
	const fallbackName = menu.dataset.labelDefaultName || 'My playlist';
	const store = readPlaylistStore(fallbackName, false);
	const clip = {
		uuid: normaliseClipUuid(menu.dataset.clipUuid),
		id: Math.max(0, Number.parseInt(menu.dataset.clipId || '0', 10)),
		title: String(menu.dataset.clipTitle || '').trim().slice(0, 255),
	};
	container.replaceChildren();

	for (const playlist of store.playlists)
	{
		const alreadyAdded = playlist.items.some((item) => item.uuid === clip.uuid);
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'com-audioarchive-add-to-option';
		button.setAttribute('role', 'menuitem');
		button.disabled = alreadyAdded;
		const stateIcon = document.createElement('span');
		stateIcon.setAttribute('aria-hidden', 'true');
		stateIcon.textContent = alreadyAdded ? '✓' : '';
		const name = document.createElement('span');
		name.textContent = playlist.name;
		button.append(stateIcon, name);
		button.addEventListener('click', async () =>
		{
			if (addClipToPlaylist(playlist, clip) && await writePlaylistStore(store))
			{
				recordPlaylistInteraction(
					menu.dataset.interactionUrl || '',
					menu.dataset.interactionToken || '',
					'audioarchive.playlist.clip_added',
					{clipId: clip.id, contextId: playlist.id, contextTitle: playlist.name}
				);
				menu.querySelector('[data-audioarchive-add-to-status]')?.replaceChildren(document.createTextNode(menu.dataset.labelAdded || 'Added.'));
			}

			closePlaylistPopovers();
		});
		container.appendChild(button);
	}

	if (store.playlists.length === 0)
	{
		const empty = document.createElement('span');
		empty.className = 'com-audioarchive-add-to-empty';
		empty.textContent = menu.dataset.labelEmpty || 'No playlists yet.';
		container.appendChild(empty);
	}

	const separator = document.createElement('div');
	separator.className = 'com-audioarchive-add-to-separator';
	separator.setAttribute('role', 'separator');
	container.appendChild(separator);
	const createButton = document.createElement('button');
	createButton.type = 'button';
	createButton.className = 'com-audioarchive-add-to-option';
	createButton.setAttribute('role', 'menuitem');
	createButton.innerHTML = `<span aria-hidden="true">＋</span><span>${menu.dataset.labelCreate || 'Create new playlist…'}</span>`;
	createButton.addEventListener('click', async () =>
	{
		const requestedName = window.prompt(menu.dataset.labelNamePrompt || 'Playlist name:', fallbackName);

		if (requestedName === null || requestedName.trim() === '')
		{
			return;
		}

		const currentStore = readPlaylistStore(fallbackName, false);
		const playlist = createPlaylist(currentStore, requestedName);
		addClipToPlaylist(playlist, clip);

		if (await writePlaylistStore(currentStore))
		{
			recordPlaylistInteraction(
				menu.dataset.interactionUrl || '',
				menu.dataset.interactionToken || '',
				'audioarchive.playlist.created',
				{contextId: playlist.id, contextTitle: playlist.name}
			);
			recordPlaylistInteraction(
				menu.dataset.interactionUrl || '',
				menu.dataset.interactionToken || '',
				'audioarchive.playlist.clip_added',
				{clipId: clip.id, contextId: playlist.id, contextTitle: playlist.name}
			);
		}

		closePlaylistPopovers();
	});
	container.appendChild(createButton);
}

/**
 * Publish feedback for the Archive playlist bulk action.
 *
 * @param {HTMLElement} menu Bulk-action menu.
 * @param {string} message Feedback text.
 * @returns {void}
 */
function setArchivePlaylistStatus(menu, message)
{
	const status = menu.closest('.com-audioarchive-add-all-action')
		?.querySelector('[data-audioarchive-add-all-status]')
		|| menu.closest('.com-audioarchive')?.querySelector('[data-audioarchive-status]');

	if (status instanceof HTMLElement)
	{
		status.replaceChildren(document.createTextNode(message));
	}
}

/**
 * Format the translated Archive playlist bulk-action result.
 *
 * @param {string} template Translated template.
 * @param {number} count Number of inserted clips.
 * @param {string} playlistName Target playlist name.
 * @returns {string} Formatted message.
 */
function formatArchivePlaylistResult(template, count, playlistName)
{
	return String(template || '%1$d clips added to %2$s.')
		.replace('%1$d', String(count))
		.replace('%2$s', playlistName);
}

/**
 * Load and normalise all clips in the current filtered Archive result set.
 *
 * @param {HTMLElement} menu Bulk-action menu.
 * @returns {Promise<Array<{uuid:string,id:number,title:string}>>} Ordered clips.
 */
async function loadArchivePlaylistItems(menu)
{
	if (Array.isArray(menu.audioarchivePlaylistItems))
	{
		return menu.audioarchivePlaylistItems;
	}

	if (menu.audioarchivePlaylistItemsPromise instanceof Promise)
	{
		return menu.audioarchivePlaylistItemsPromise;
	}

	menu.audioarchivePlaylistItemsPromise = (async () =>
	{
		const response = await fetch(menu.dataset.itemsUrl || '', {
			method: 'GET',
			headers: {
				'Accept': 'application/json',
				'X-Requested-With': 'XMLHttpRequest',
			},
			credentials: 'same-origin',
		});
		const payload = response.ok ? await response.json() : null;

		if (payload?.success !== true || !Array.isArray(payload.items))
		{
			throw new Error('Unable to load Archive playlist items.');
		}

		const items = [];
		const seen = new Set();

		for (const candidate of payload.items)
		{
			const item = normalisePlaylistItem(candidate);

			if (!item || seen.has(item.uuid))
			{
				continue;
			}

			seen.add(item.uuid);
			items.push(item);
		}

		menu.audioarchivePlaylistItems = items;
		return items;
	})();

	try
	{
		return await menu.audioarchivePlaylistItemsPromise;
	}
	catch (error)
	{
		delete menu.audioarchivePlaylistItemsPromise;
		throw error;
	}
}

/**
 * Render playlist choices for every clip in the filtered Archive result.
 *
 * Existing playlist items remain in place. New clips are appended in the
 * Archive's current sort order, and clips already present are skipped.
 *
 * @param {HTMLElement} container Choice container.
 * @param {HTMLElement} menu Bulk-action menu.
 * @param {Array<{uuid:string,id:number,title:string}>} clips Ordered clips.
 * @returns {void}
 */
function renderArchiveAddAllPlaylistChoices(container, menu, clips)
{
	const fallbackName = menu.dataset.labelDefaultName || 'My playlist';
	const store = readPlaylistStore(fallbackName, false);
	container.replaceChildren();

	for (const playlist of store.playlists)
	{
		const existing = new Set(playlist.items.map((item) => item.uuid));
		const missingCount = clips.reduce(
			(count, clip) => count + (existing.has(clip.uuid) ? 0 : 1),
			0
		);
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'com-audioarchive-add-to-option';
		button.setAttribute('role', 'menuitem');
		button.disabled = missingCount === 0;
		const stateIcon = document.createElement('span');
		stateIcon.setAttribute('aria-hidden', 'true');
		stateIcon.textContent = missingCount === 0 ? '✓' : '';
		const name = document.createElement('span');
		name.textContent = playlist.name;
		const count = document.createElement('span');
		count.className = 'com-audioarchive-add-to-count';
		count.textContent = missingCount > 0 ? '+' + missingCount : '';
		button.append(stateIcon, name, count);
		button.addEventListener('click', async () =>
		{
			const added = addClipsToPlaylist(playlist, clips);

			if (added <= 0)
			{
				closePlaylistPopovers();
				return;
			}

			if (!await writePlaylistStore(store))
			{
				setArchivePlaylistStatus(
					menu,
					menu.dataset.labelStorageError || 'The playlist could not be saved in this browser.'
				);
				renderArchiveAddAllPlaylistChoices(container, menu, clips);
				return;
			}

			recordPlaylistInteraction(
				menu.dataset.interactionUrl || '',
				menu.dataset.interactionToken || '',
				'audioarchive.playlist.clips_added'
			);
			setArchivePlaylistStatus(
				menu,
				formatArchivePlaylistResult(
					menu.dataset.labelAdded,
					added,
					playlist.name
				)
			);
			closePlaylistPopovers();
		});
		container.appendChild(button);
	}

	if (store.playlists.length === 0)
	{
		const empty = document.createElement('span');
		empty.className = 'com-audioarchive-add-to-empty';
		empty.textContent = menu.dataset.labelEmpty || 'No playlists yet.';
		container.appendChild(empty);
	}

	const separator = document.createElement('div');
	separator.className = 'com-audioarchive-add-to-separator';
	separator.setAttribute('role', 'separator');
	container.appendChild(separator);
	const createButton = document.createElement('button');
	createButton.type = 'button';
	createButton.className = 'com-audioarchive-add-to-option';
	createButton.setAttribute('role', 'menuitem');
	createButton.innerHTML = '<span aria-hidden="true">＋</span><span>'
		+ (menu.dataset.labelCreate || 'Create new playlist…')
		+ '</span>';
	createButton.addEventListener('click', async () =>
	{
		const requestedName = window.prompt(menu.dataset.labelNamePrompt || 'Playlist name:', fallbackName);

		if (requestedName === null || requestedName.trim() === '')
		{
			return;
		}

		const currentStore = readPlaylistStore(fallbackName, false);
		const playlist = createPlaylist(currentStore, requestedName);
		const added = addClipsToPlaylist(playlist, clips);

		if (added <= 0)
		{
			return;
		}

		if (!await writePlaylistStore(currentStore))
		{
			setArchivePlaylistStatus(
				menu,
				menu.dataset.labelStorageError || 'The playlist could not be saved in this browser.'
			);
			return;
		}

		recordPlaylistInteraction(
			menu.dataset.interactionUrl || '',
			menu.dataset.interactionToken || '',
			'audioarchive.playlist.created'
		);
		recordPlaylistInteraction(
			menu.dataset.interactionUrl || '',
			menu.dataset.interactionToken || '',
			'audioarchive.playlist.clips_added'
		);
		setArchivePlaylistStatus(
			menu,
			formatArchivePlaylistResult(
				menu.dataset.labelAdded,
				added,
				playlist.name
			)
		);
		closePlaylistPopovers();
	});
	container.appendChild(createButton);
}

/**
 * Initialise the filtered Archive playlist bulk action.
 *
 * @returns {void}
 */
function initialiseArchiveAddAllMenus()
{
	document.querySelectorAll('[data-audioarchive-add-all-menu]').forEach((menu) =>
	{
		if (menu.dataset.audioarchiveInitialised === '1')
		{
			return;
		}

		menu.dataset.audioarchiveInitialised = '1';
		const toggle = menu.querySelector('[data-audioarchive-add-all-toggle]');
		const popover = menu.querySelector('[data-audioarchive-add-all-popover]');

		if (!(toggle instanceof HTMLButtonElement) || !(popover instanceof HTMLElement))
		{
			return;
		}

		toggle.addEventListener('click', async () =>
		{
			const open = toggle.getAttribute('aria-expanded') !== 'true';
			closePlaylistPopovers(open ? menu : null);
			toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
			popover.hidden = !open;

			if (!open)
			{
				return;
			}

			const loading = document.createElement('span');
			loading.className = 'com-audioarchive-add-to-empty';
			loading.setAttribute('role', 'status');
			loading.textContent = menu.dataset.labelLoading || 'Loading all matching clips…';
			popover.replaceChildren(loading);
			positionPlaylistPopover(toggle, popover);

			try
			{
				const clips = await loadArchivePlaylistItems(menu);

				if (toggle.getAttribute('aria-expanded') !== 'true')
				{
					return;
				}

				renderArchiveAddAllPlaylistChoices(popover, menu, clips);
				positionPlaylistPopover(toggle, popover);
				popover.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
			}
			catch (error)
			{
				if (toggle.getAttribute('aria-expanded') !== 'true')
				{
					return;
				}

				const message = menu.dataset.labelError || 'The matching clips could not be loaded.';
				const failure = document.createElement('span');
				failure.className = 'com-audioarchive-add-to-empty';
				failure.setAttribute('role', 'alert');
				failure.textContent = message;
				popover.replaceChildren(failure);
				setArchivePlaylistStatus(menu, message);
				positionPlaylistPopover(toggle, popover);
			}
		});

		menu.addEventListener('keydown', (event) =>
		{
			if (event.key === 'Escape')
			{
				event.preventDefault();
				closePlaylistPopovers();
				toggle.focus();
			}
		});
	});
}

/**
 * Initialise archive/detail Add to menus.
 *
 * @returns {void}
 */
function initialiseAddToMenus()
{
	document.querySelectorAll('[data-audioarchive-add-to-menu]').forEach((menu) =>
	{
		if (menu.dataset.audioarchiveInitialised === '1')
		{
			return;
		}

		menu.dataset.audioarchiveInitialised = '1';
		const toggle = menu.querySelector('[data-audioarchive-add-to-toggle]');
		const popover = menu.querySelector('[data-audioarchive-add-to-popover]');

		if (!(toggle instanceof HTMLButtonElement) || !(popover instanceof HTMLElement))
		{
			return;
		}

		const build = () =>
		{
			popover.replaceChildren();
			const playlistOnly = menu.dataset.playlistOnly === '1';
			const soundboardEnabled = menu.dataset.soundboardEnabled === '1';
			const playlistsEnabled = menu.dataset.playlistsEnabled !== '0';

			if (!playlistOnly && soundboardEnabled)
			{
				const soundboardButton = document.createElement('button');
				soundboardButton.type = 'button';
				soundboardButton.className = 'com-audioarchive-add-to-option';
				soundboardButton.setAttribute('role', 'menuitem');
				soundboardButton.innerHTML = `<span aria-hidden="true">▦</span><span>${menu.dataset.labelSoundboard || 'Sound Board'}</span>`;
				if (Collections.backend === 'server')
				{
					soundboardButton.setAttribute('aria-expanded', 'false');
					soundboardButton.insertAdjacentHTML('beforeend', '<span class="com-audioarchive-add-to-arrow" aria-hidden="true">›</span>');
					const submenu = document.createElement('div');
					submenu.className = 'com-audioarchive-add-to-submenu';
					submenu.setAttribute('role', 'menu');
					submenu.hidden = true;
					soundboardButton.addEventListener('click', () =>
					{
						const root = menu.closest('[data-audioarchive-soundboard-pad-count]') || document.querySelector('[data-audioarchive-soundboard-pad-count]');
						const capacity = Math.max(4, Math.min(36, Number.parseInt(root?.dataset.audioarchiveSoundboardPadCount || '12', 10)));
						renderSoundboardChoices(submenu,
							{id: Number.parseInt(menu.dataset.clipId || '0', 10), uuid: String(menu.dataset.clipUuid || '').trim().toLowerCase(), title: menu.dataset.clipTitle || ''},
							capacity, () =>
							{
								closePlaylistPopovers();
								toggle.focus();
							}, 'com-audioarchive-add-to-option');
						const open = submenu.hidden;
						submenu.hidden = !open;
						soundboardButton.setAttribute('aria-expanded', open ? 'true' : 'false');
						positionPlaylistPopover(toggle, popover);
					});
					popover.append(soundboardButton, submenu);
				}
				else
				{
					soundboardButton.addEventListener('click', async () =>
					{
						await addClipToSoundboard(
							{id: Number.parseInt(menu.dataset.clipId || '0', 10), uuid: String(menu.dataset.clipUuid || '').trim().toLowerCase(), title: menu.dataset.clipTitle || ''}, menu);
						closePlaylistPopovers();
					});
					popover.appendChild(soundboardButton);
				}
			}

			if (!playlistOnly && soundboardEnabled && playlistsEnabled)
			{
				const separator = document.createElement('div');
				separator.className = 'com-audioarchive-add-to-separator';
				separator.setAttribute('role', 'separator');
				popover.appendChild(separator);
			}

			if (playlistOnly && playlistsEnabled)
			{
				renderAddToPlaylistChoices(popover, menu);
			}
			else if (playlistsEnabled)
			{
				const submenuToggle = document.createElement('button');
				submenuToggle.type = 'button';
				submenuToggle.className = 'com-audioarchive-add-to-option';
				submenuToggle.setAttribute('role', 'menuitem');
				submenuToggle.setAttribute('aria-expanded', 'false');
				submenuToggle.innerHTML = `<span aria-hidden="true">☷</span><span>${menu.dataset.labelPlaylists || 'Playlist'}</span><span class="com-audioarchive-add-to-arrow" aria-hidden="true">›</span>`;
				const submenu = document.createElement('div');
				submenu.className = 'com-audioarchive-add-to-submenu';
				submenu.setAttribute('role', 'menu');
				submenu.hidden = true;
				submenuToggle.addEventListener('click', async () =>
				{
					renderAddToPlaylistChoices(submenu, menu);
					const open = submenu.hidden;
					submenu.hidden = !open;
					submenuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
					positionPlaylistPopover(toggle, popover);
				});
				popover.append(submenuToggle, submenu);
			}

			const status = document.createElement('span');
			status.className = 'visually-hidden';
			status.setAttribute('aria-live', 'polite');
			status.dataset.audioarchiveAddToStatus = '';
			popover.appendChild(status);
		};

		toggle.addEventListener('click', async () =>
		{
			const open = toggle.getAttribute('aria-expanded') !== 'true';
			closePlaylistPopovers(open ? menu : null);
			toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
			popover.hidden = !open;

			if (open)
			{
				build();
				positionPlaylistPopover(toggle, popover);
				popover.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
			}
		});

		menu.addEventListener('keydown', (event) =>
		{
			if (event.key === 'Escape')
			{
				event.preventDefault();
				closePlaylistPopovers();
				toggle.focus();
			}
		});
	});
}

/**
 * Format milliseconds for display.
 *
 * @param {number} milliseconds Duration.
 * @returns {string} Formatted duration.
 */
function formatPlaylistDuration(milliseconds)
{
	const seconds = Math.max(0, Math.floor(Number(milliseconds || 0) / 1000));
	const hours = Math.floor(seconds / 3600);
	const minutes = Math.floor((seconds % 3600) / 60);
	const remaining = seconds % 60;

	if (hours > 0)
	{
		return `${hours}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
	}

	return `${minutes}:${String(remaining).padStart(2, '0')}`;
}

/**
 * Create a row share menu.
 *
 * @param {HTMLElement} root Playlist page root.
 * @param {object} item Resolved clip item.
 * @returns {HTMLElement} Share menu.
 */
function createPlaylistRowShareMenu(root, item)
{
	const menu = document.createElement('div');
	menu.className = 'com-audioarchive-share-menu';
	menu.dataset.audioarchivePlaylistRowShareMenu = '';
	const toggle = document.createElement('button');
	toggle.type = 'button';
	toggle.className = 'btn btn-sm btn-outline-secondary com-audioarchive-share-toggle';
	toggle.setAttribute('aria-haspopup', 'menu');
	toggle.setAttribute('aria-expanded', 'false');
	toggle.innerHTML = `<span class="icon-share-alt" aria-hidden="true"></span><span>${root.dataset.audioarchiveLabelShare || 'Share'}</span>`;
	const popover = document.createElement('div');
	popover.className = 'com-audioarchive-share-popover';
	popover.setAttribute('role', 'menu');
	popover.hidden = true;
	const copy = document.createElement('button');
	copy.type = 'button';
	copy.className = 'com-audioarchive-share-option';
	copy.setAttribute('role', 'menuitem');
	copy.innerHTML = `<span class="icon-link" aria-hidden="true"></span><span>${root.dataset.audioarchiveLabelCopyLink || 'Copy link'}</span>`;
	const native = document.createElement('button');
	native.type = 'button';
	native.className = 'com-audioarchive-share-option';
	native.setAttribute('role', 'menuitem');
	native.disabled = typeof navigator.share !== 'function';
	if (native.disabled)
	{
		native.title = root.dataset.audioarchiveLabelBrowserUnavailable || '';
	}
	native.innerHTML = `<span class="icon-share-alt" aria-hidden="true"></span><span>${root.dataset.audioarchiveLabelBrowserShare || 'Share with browser'}</span>`;
	toggle.addEventListener('click', async () =>
	{
		const open = toggle.getAttribute('aria-expanded') !== 'true';
		closePlaylistPopovers(open ? menu : null);
		toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
		popover.hidden = !open;

		if (open)
		{
			positionPlaylistPopover(toggle, popover);
		}
	});
	copy.addEventListener('click', async () =>
	{
		if (await playlistCopyText(item.share_url))
		{
			const status = root.querySelector('[data-audioarchive-playlist-status]');
			if (status)
			{
				status.textContent = root.dataset.audioarchiveLabelCopied || 'Link copied.';
			}
		}
		closePlaylistPopovers();
	});
	native.addEventListener('click', async () =>
	{
		await playlistNativeShare(item.title, item.share_url);
		closePlaylistPopovers();
	});
	popover.append(copy, native);
	menu.append(toggle, popover);
	return menu;
}

/**
 * Initialise conversion of the current Sound Board into a new playlist.
 *
 * @returns {void}
 */
function initialiseSoundboardPlaylistConversion()
{
	const root = document.querySelector('[data-audioarchive-soundboard]');
	const button = root?.querySelector('[data-audioarchive-soundboard-save-playlist]');

	if (!(root instanceof HTMLElement) || !(button instanceof HTMLButtonElement))
	{
		return;
	}

	const status = root.querySelector('[data-audioarchive-soundboard-conversion-status]');
	const setStatus = (message) =>
	{
		if (status)
		{
			status.textContent = message;
		}
	};

	button.addEventListener('click', async () =>
	{
		const padCount = Math.max(4, Math.min(36, Number.parseInt(root.dataset.audioarchivePadCount || '12', 10)));
		const boardClips = readOccupiedSoundboardClips(padCount);

		if (boardClips.length === 0)
		{
			setStatus(root.dataset.audioarchiveLabelPlaylistEmpty || 'The Sound Board is empty.');
			return;
		}

		const fallbackName = root.dataset.audioarchiveLabelPlaylistDefaultName || 'Sound Board';
		const requestedName = window.prompt(
			root.dataset.audioarchiveLabelPlaylistNamePrompt || 'Playlist name:',
			fallbackName
		);

		if (requestedName === null || requestedName.trim() === '')
		{
			return;
		}

		button.disabled = true;

		try
		{
			const body = new URLSearchParams();
			body.set('ids', boardClips.map((clip) => clip.id).join(','));
			const response = await fetch(root.dataset.audioarchiveRoutesUrl || '', {
				method: 'POST',
				headers: {
					'Accept': 'application/json',
					'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
				},
				body: body.toString(),
				credentials: 'same-origin',
			});
			const payload = response.ok ? await response.json() : null;
			const items = payload?.success === true
				? buildPlaylistItemsFromSoundboard(boardClips, payload.items)
				: [];

			if (items.length === 0)
			{
				throw new Error('No public Sound Board clips could be resolved.');
			}

			const store = readPlaylistStore(fallbackName, false);
			const playlist = createPlaylist(store, requestedName);
			playlist.items = items;
			playlist.modified = Date.now();

			if (!await writePlaylistStore(store))
			{
				throw new Error('Unable to save playlist storage.');
			}

			recordPlaylistInteraction(
				root.dataset.audioarchiveInteractionUrl || '',
				root.dataset.audioarchiveInteractionToken || '',
				'audioarchive.playlist.created_from_soundboard',
				{contextId: playlist.id, contextTitle: playlist.name}
			);
			setStatus(formatPlaylistSoundboardLabel(
				root.dataset.audioarchiveLabelPlaylistSaved || 'Saved as playlist “%s” (%d clips).',
				playlist.name,
				items.length
			));
		}
		catch (error)
		{
			setStatus(root.dataset.audioarchiveLabelPlaylistError || 'The playlist could not be created.');
		}
		finally
		{
			button.disabled = false;
		}
	});
}

/**
 * Initialise the full playlist manager page.
 *
 * @returns {void}
 */
async function initialisePlaylistPage()
{
	const root = document.querySelector('[data-audioarchive-playlists]');

	if (!root)
	{
		return;
	}

	const fallbackName = root.dataset.audioarchiveLabelDefaultName || 'My playlist';
	let store = readPlaylistStore(fallbackName, false);
	let acknowledged = structuredClone(store);
	let saving = false;
	const pendingEvents = [];
	let temporaryPlaylist = null;
	let resolvedItems = new Map();
	let currentIndex = -1;
	let currentUuid = '';
	let startedUuid = '';
	let metadataRequest = 0;
	const select = root.querySelector('[data-audioarchive-playlist-select]');
	const tbody = root.querySelector('[data-audioarchive-playlist-items]');
	const empty = root.querySelector('[data-audioarchive-playlist-empty]');
	const tableWrapper = root.querySelector('[data-audioarchive-playlist-table-wrapper]');
	const sharedPanel = root.querySelector('[data-audioarchive-playlist-shared]');
	const status = root.querySelector('[data-audioarchive-playlist-status]');
	const player = root.querySelector('[data-audioarchive-custom-player]');
	const audio = playbackFor(player?.querySelector('[data-audioarchive-custom-audio]'));
	const playerTitle = player?.querySelector('[data-audioarchive-playlist-player-title]');
	const playerPosition = player?.querySelector('[data-audioarchive-playlist-player-position]');
	const previousButton = player?.querySelector('[data-audioarchive-playlist-previous]');
	const nextButton = player?.querySelector('[data-audioarchive-playlist-next]');
	const rowPlayerTemplate = root.querySelector('[data-audioarchive-playlist-row-player-template]');

	const fragment = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('playlist');

	if (fragment || Collections.shared?.kind === 'playlist')
	{
		const decoded = Collections.shared?.kind === 'playlist' ? Collections.shared : decodePlaylistPayload(fragment);
		const candidate = normalisePlaylist(
			decoded && typeof decoded === 'object'
				? {
					id: createLocalId(),
					name: decoded.name,
					items: decoded.items,
					created: Date.now(),
					modified: Date.now(),
				}
				: null,
			fallbackName
		);

		if (candidate)
		{
			temporaryPlaylist = candidate;
			root.classList.add('is-shared-playlist');
			if (sharedPanel instanceof HTMLElement)
			{
				sharedPanel.hidden = false;
			}
		}
		else if (status)
		{
			status.textContent = root.dataset.audioarchiveLabelInvalid || '';
		}
	}

	const getCurrentPlaylist = () => temporaryPlaylist || findPlaylist(store, store.selectedId);
	const coverControl = root.querySelector('[data-audioarchive-cover]');
    const saveButton = root.querySelector('[data-playlist-save]');
    const cancelButton = root.querySelector('[data-playlist-cancel]');
    /** @brief Ignore refreshed display metadata and the currently selected playlist when detecting edits. */
    const signature = value => JSON.stringify(value.playlists.map(list => [list.id, list.name, list.items.map(item => item.uuid)]));
    const covers = mountPlaylistCovers(coverControl,
        () => Collections.backend === 'server' && !temporaryPlaylist ? store.selectedId : '',
        id => acknowledged.playlists.some(list => list.id === id),
        () => updateDraft());
    const dirty = () => [...covers.pending.keys()].some(id => store.playlists.some(list => list.id === id));
    /** @brief Expose the pending state without persisting it. */
    const updateDraft = () =>
    {
        const pending = covers.pending.has(store.selectedId);
        saveButton.disabled = cancelButton.disabled = saving || !pending;
        const group = root.querySelector('[data-playlist-cover-save]');
        if (group) group.hidden = !pending;
    };
    /** @brief Ordinary playlist edits are recorded only after their immediate save succeeds. */
    const recordEdit = (...args) => recordPlaylistInteraction(...args);
    const coverToggle = root.querySelector('[data-playlist-cover-toggle]');
    const coverEditor = root.querySelector('[data-playlist-cover-editor]');
    coverToggle?.addEventListener('click', () =>
    {
        coverEditor.hidden = !coverEditor.hidden;
        coverToggle.setAttribute('aria-expanded', String(!coverEditor.hidden));
    });

	const leaveSharedUrl = () =>
	{
		const url = new URL(window.location.href);
		url.hash = '';
		url.searchParams.delete('aa_share');
		window.history.replaceState(window.history.state, '', url.toString());
	};

    /** @brief Immediately persist playlist edits, keeping pending cover files separate. */
    const saveStore = async () =>
    {
        if (saving) return false;
        if (signature(store) === signature(acknowledged) && store.selectedId === acknowledged.selectedId) return true;
        saving = true;
        updateDraft();
        try
        {
            if (await Collections.write(PLAYLIST_STORAGE_KEY, store))
            {
                acknowledged = structuredClone(store);
                for (const id of covers.pending.keys())
                {
                    if (!store.playlists.some(list => list.id === id)) covers.pending.delete(id);
                }
                return true;
            }
            store = structuredClone(acknowledged);
            currentIndex = getCurrentPlaylist()?.items.findIndex(item => item.uuid === currentUuid) ?? -1;
            updateManager();
            renderRows();
            return false;
        }
        finally
        {
            saving = false;
            updateDraft();
        }
    };

	const setStatus = (message) =>
	{
		if (status)
		{
			status.textContent = message;
		}
	};

	const updateManager = () =>
	{
		if (select instanceof HTMLSelectElement)
		{
			select.replaceChildren();

			if (temporaryPlaylist)
			{
				const option = document.createElement('option');
				option.value = temporaryPlaylist.id;
				option.textContent = temporaryPlaylist.name;
				select.appendChild(option);
				select.disabled = true;
			}
			else
			{
				for (const playlist of store.playlists)
				{
					const option = document.createElement('option');
					option.value = playlist.id;
					option.textContent = `${playlist.name} (${playlist.items.length})`;
					option.selected = playlist.id === store.selectedId;
					select.appendChild(option);
				}
				select.disabled = false;
			}
		}

		void covers.refresh();
        updateDraft();
        if (coverToggle) coverToggle.hidden = temporaryPlaylist !== null || Collections.backend !== 'server';
        if (coverEditor && coverToggle?.hidden) coverEditor.hidden = true;
		root.querySelectorAll('[data-audioarchive-playlist-rename], [data-audioarchive-playlist-delete]').forEach((button) =>
		{
			button.disabled = temporaryPlaylist !== null;
		});
	};

	const setPlayerMetadata = (item, index, total) =>
	{
		if (!audio || !(player instanceof HTMLElement))
		{
			return;
		}

		if (!item)
		{
			if (audio.isPlaybackOwner) audio.pause();
			audio.removeAttribute('src');
			audio.dataset.clipId = '0';
			audio.dataset.clipTitle = '';
			audio.load();
			currentIndex = -1;
			currentUuid = '';
			startedUuid = '';
			if (playerTitle)
			{
				playerTitle.textContent = root.dataset.audioarchiveLabelEmpty || '';
			}
			if (playerPosition)
			{
				playerPosition.textContent = `0 / ${Math.max(0, total)}`;
			}
			if (previousButton instanceof HTMLButtonElement)
			{
				previousButton.disabled = true;
			}
			if (nextButton instanceof HTMLButtonElement)
			{
				nextButton.disabled = true;
			}
			player.dispatchEvent(new CustomEvent('audioarchive:sourcechanged', {detail: {item: null}}));
			return;
		}

		if (audio.isPlaybackOwner) audio.pause();
		player.dataset.normalizationGain = String(item.normalization_gain ?? 1);
		updateNormalization(audio, item.normalization_gain ?? 1);
		audio.src = item.stream_url;
		audio.dataset.clipId = String(item.id);
		audio.dataset.clipTitle = item.title;
		audio.dataset.detailUrl = item.detail_url;
		player.dataset.durationSeconds = String(Number(item.duration_ms || 0) / 1000);
		audio.load();
		player.classList.remove('has-error');
		currentIndex = index;
		currentUuid = item.uuid;
		startedUuid = '';
		if (playerTitle)
		{
			playerTitle.textContent = item.title;
		}
		if (playerPosition)
		{
			playerPosition.textContent = `${index + 1} / ${total}`;
		}
		player.dispatchEvent(new CustomEvent('audioarchive:sourcechanged', {detail: {item}}));
	};

	const findPlayableIndex = (startIndex, direction) =>
	{
		const playlist = getCurrentPlaylist();

		if (!playlist)
		{
			return -1;
		}

		for (let index = startIndex; index >= 0 && index < playlist.items.length; index += direction)
		{
			if (resolvedItems.has(playlist.items[index].uuid))
			{
				return index;
			}
		}

		return -1;
	};

	const loadIndex = async (index, autoplay = false) =>
	{
		const playlist = getCurrentPlaylist();

		if (!playlist || !audio)
		{
			return;
		}

		const playableIndex = findPlayableIndex(index, index < currentIndex ? -1 : 1);

		if (playableIndex < 0)
		{
			return;
		}

		const entry = playlist.items[playableIndex];
		const item = resolvedItems.get(entry.uuid);
		setPlayerMetadata(item, playableIndex, playlist.items.length);
		renderRows();

		if (autoplay)
		{
			try
			{
				await playNormalized(audio, player.dataset.normalizationGain || 1);
			}
			catch (error)
			{
				player?.classList.add('has-error');
			}
		}
	};

	const moveItem = async (index, direction) =>
	{
		const playlist = getCurrentPlaylist();
		const target = index + direction;

		if (!playlist || temporaryPlaylist || target < 0 || target >= playlist.items.length)
		{
			return;
		}

		const [item] = playlist.items.splice(index, 1);
		playlist.items.splice(target, 0, item);
		playlist.modified = Date.now();
		if (currentUuid !== '')
		{
			currentIndex = playlist.items.findIndex((entry) => entry.uuid === currentUuid);
		}
		if (!(await saveStore()))
		{
			return;
		}
		renderRows();
		updateManager();
	};

	const removeItem = async (index) =>
	{
		const playlist = getCurrentPlaylist();

		if (!playlist || temporaryPlaylist || index < 0 || index >= playlist.items.length)
		{
			return;
		}

		const [removed] = playlist.items.splice(index, 1);
		playlist.modified = Date.now();
		if (!(await saveStore()))
		{
			return;
		}
		const resolved = resolvedItems.get(removed.uuid);
		recordEdit(
			root.dataset.audioarchiveInteractionUrl || '',
			root.dataset.audioarchiveInteractionToken || '',
			'audioarchive.playlist.clip_removed',
			{clipId: resolved?.id || removed.id, contextId: playlist.id, contextTitle: playlist.name}
		);

		if (removed.uuid === currentUuid)
		{
			setPlayerMetadata(null, -1, playlist.items.length);
		}
		else if (currentIndex > index)
		{
			currentIndex--;
		}

		renderRows();
		updateManager();
	};

	/**
	 * Create the playlist-row control from the same unified Minimal player markup
	 * used by Archive and Related Clips. Playback remains routed through the
	 * queue player above the list so sequential playback and analytics retain
	 * their existing behaviour.
	 *
	 * @param {object|null} item Resolved clip metadata.
	 * @param {object} entry Stored playlist entry.
	 * @param {number} index Playlist position.
	 * @returns {HTMLElement|HTMLButtonElement} Row playback control.
	 */
	function createRowPlayerControl(item, entry, index)
	{
		const title = item?.title || entry.title || root.dataset.audioarchiveLabelUnavailable || 'Unavailable clip';
		const playLabel = root.dataset.audioarchiveLabelPlay || 'Play';
		const pauseLabel = root.dataset.audioarchiveLabelPause || 'Pause';
		const isPlaying = entry.uuid === currentUuid && Boolean(audio) && !audio.paused;

		if (rowPlayerTemplate instanceof HTMLTemplateElement)
		{
			const fragment = rowPlayerTemplate.content.cloneNode(true);
			const rowPlayer = fragment.querySelector('[data-audioarchive-custom-player]');
			const nativeAudio = rowPlayer?.querySelector('[data-audioarchive-custom-audio]');
			const ui = rowPlayer?.querySelector('[data-audioarchive-custom-ui]');
			const toggle = rowPlayer?.querySelector('[data-audioarchive-custom-toggle]');
			const playIcon = rowPlayer?.querySelector('[data-audioarchive-icon-play]');
			const pauseIcon = rowPlayer?.querySelector('[data-audioarchive-icon-pause]');

			if (rowPlayer instanceof HTMLElement && ui instanceof HTMLElement && toggle instanceof HTMLButtonElement)
			{
				nativeAudio?.remove();
				rowPlayer.removeAttribute('data-audioarchive-custom-player');
				rowPlayer.dataset.audioarchivePlaylistRowPlayer = '';
				rowPlayer.classList.add('is-enhanced');
				rowPlayer.classList.toggle('is-playing', isPlaying);
				ui.hidden = false;
				toggle.removeAttribute('data-audioarchive-custom-toggle');
				toggle.dataset.action = 'play';
				toggle.dataset.index = String(index);
				toggle.disabled = item === null;
				toggle.setAttribute('aria-controls', Boolean(audio) ? audio.id : '');
				toggle.setAttribute('aria-label', `${isPlaying ? pauseLabel : playLabel}: ${title}`);
				toggle.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
				toggle.title = `${isPlaying ? pauseLabel : playLabel}: ${title}`;
				toggle.dataset.playLabel = `${playLabel}: ${title}`;
				toggle.dataset.pauseLabel = `${pauseLabel}: ${title}`;

				if (playIcon instanceof HTMLElement)
				{
					playIcon.hidden = isPlaying;
				}

				if (pauseIcon instanceof HTMLElement)
				{
					pauseIcon.hidden = !isPlaying;
				}

				return rowPlayer;
			}
		}

		const fallback = document.createElement('button');
		fallback.type = 'button';
		fallback.className = 'audioarchive-custom-player-toggle';
		fallback.dataset.action = 'play';
		fallback.dataset.index = String(index);
		fallback.disabled = item === null;
		fallback.setAttribute('aria-controls', Boolean(audio) ? audio.id : '');
		fallback.setAttribute('aria-label', `${isPlaying ? pauseLabel : playLabel}: ${title}`);
		fallback.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
		fallback.title = `${isPlaying ? pauseLabel : playLabel}: ${title}`;
		fallback.innerHTML = isPlaying
			? '<span aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M6.5 5h4v14h-4zm7 0h4v14h-4z"/></svg></span>'
			: '<span aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M8 5.5v13l10-6.5z"/></svg></span>';
		return fallback;
	}

	function renderRows()
	{
		const playlist = getCurrentPlaylist();

		if (!(tbody instanceof HTMLElement) || !playlist)
		{
			return;
		}

		tbody.replaceChildren();
		const hasItems = playlist.items.length > 0;
		if (empty instanceof HTMLElement)
		{
			empty.hidden = hasItems;
		}
		if (tableWrapper instanceof HTMLElement)
		{
			tableWrapper.hidden = !hasItems;
		}

		playlist.items.forEach((entry, index) =>
		{
			const item = resolvedItems.get(entry.uuid) || null;
			const row = document.createElement('tr');
			row.dataset.audioarchivePlaylistItem = entry.uuid;
			row.classList.toggle('is-current', entry.uuid === currentUuid);
			row.classList.toggle('is-unavailable', item === null);

			const orderCell = document.createElement('td');
			orderCell.className = 'com-audioarchive-playlist-order-cell';
			orderCell.dataset.label = root.dataset.audioarchiveLabelPosition || 'Order';
			const orderControls = document.createElement('div');
			orderControls.className = 'com-audioarchive-playlist-order-controls';
			const up = document.createElement('button');
			up.type = 'button';
			up.className = 'btn btn-sm btn-outline-secondary';
			up.dataset.action = 'up';
			up.dataset.index = String(index);
			up.disabled = temporaryPlaylist !== null || index === 0;
			up.title = root.dataset.audioarchiveLabelMoveUp || 'Move up';
			up.setAttribute('aria-label', up.title);
			up.textContent = '↑';
			const down = document.createElement('button');
			down.type = 'button';
			down.className = 'btn btn-sm btn-outline-secondary';
			down.dataset.action = 'down';
			down.dataset.index = String(index);
			down.disabled = temporaryPlaylist !== null || index === playlist.items.length - 1;
			down.title = root.dataset.audioarchiveLabelMoveDown || 'Move down';
			down.setAttribute('aria-label', down.title);
			down.textContent = '↓';
			const number = document.createElement('span');
			number.textContent = String(index + 1);
			orderControls.append(up, down, number);
			orderCell.appendChild(orderControls);

			const playCell = document.createElement('td');
			playCell.className = 'com-audioarchive-play-cell';
			playCell.dataset.label = root.dataset.audioarchiveLabelPlay || 'Play';
			playCell.appendChild(createRowPlayerControl(item, entry, index));

			const titleCell = document.createElement('th');
			titleCell.scope = 'row';
			titleCell.className = 'com-audioarchive-title-cell';
			titleCell.dataset.label = root.dataset.audioarchiveLabelTitle || 'Title';
			if (item)
			{
				const link = document.createElement('a');
				link.className = 'com-audioarchive-title-link';
				link.dataset.audioarchiveDetailLink = '';
				link.href = item.detail_url;
				link.textContent = item.title;
				titleCell.appendChild(link);
			}
			else
			{
				const title = document.createElement('span');
				title.textContent = entry.title || root.dataset.audioarchiveLabelUnavailable || 'Unavailable clip';
				const unavailable = document.createElement('small');
				unavailable.className = 'com-audioarchive-playlist-unavailable';
				unavailable.textContent = root.dataset.audioarchiveLabelUnavailable || 'Unavailable clip';
				titleCell.append(title, unavailable);
			}

			const durationCell = document.createElement('td');
			durationCell.className = 'com-audioarchive-duration-cell';
			durationCell.textContent = item ? formatPlaylistDuration(item.duration_ms) : '—';

			const tagsCell = document.createElement('td');
			tagsCell.className = 'com-audioarchive-tags-cell';
			if (item && Array.isArray(item.tags) && item.tags.length > 0)
			{
				const list = document.createElement('ul');
				list.className = 'com-audioarchive-tag-list';
				for (const tag of item.tags)
				{
					const listItem = document.createElement('li');
					listItem.textContent = tag.title;
					list.appendChild(listItem);
				}
				tagsCell.appendChild(list);
			}
			else
			{
				tagsCell.textContent = '—';
			}

			const actionsCell = document.createElement('td');
			actionsCell.className = 'com-audioarchive-actions-cell';
			const menu = document.createElement('details');
            menu.className = 'com-audioarchive-more';
            const summary = document.createElement('summary');
            summary.className = 'btn btn-sm btn-outline-secondary com-audioarchive-row-menu-toggle';
            summary.textContent = '…';
            summary.setAttribute('aria-label', `${root.dataset.audioarchiveLabelActions || 'Actions'}: ${item?.title || entry.title}`);
            const actions = document.createElement('div');
            actions.className = 'com-audioarchive-more-menu';
            menu.append(summary, actions);
			if (item)
			{
				const share = createPlaylistRowShareMenu(root, item);
                actions.append(...share.querySelector('.com-audioarchive-share-popover').children);

				if (root.dataset.audioarchiveSoundboardEnabled === '1')
				{
					const soundboard = document.createElement('button');
					soundboard.type = 'button';
					soundboard.className = 'btn btn-sm btn-outline-secondary';
					soundboard.title = root.dataset.audioarchiveLabelAddSoundboard || 'Add to Sound Board';
					soundboard.setAttribute('aria-label', `${soundboard.title}: ${item.title}`);
					soundboard.innerHTML = `<span aria-hidden="true">▦</span><span>${root.dataset.audioarchiveLabelAddSoundboard || 'Add to Sound Board'}</span>`;
					soundboard.addEventListener('click', async () => addClipToSoundboard({id: item.id, title: item.title}, root));
					actions.appendChild(soundboard);
				}
			}

			const remove = document.createElement('button');
			remove.type = 'button';
			remove.className = 'btn btn-sm btn-outline-danger';
			remove.dataset.action = 'remove';
			remove.dataset.index = String(index);
			remove.disabled = temporaryPlaylist !== null;
			remove.title = root.dataset.audioarchiveLabelRemove || 'Remove';
			remove.setAttribute('aria-label', `${remove.title}: ${item?.title || entry.title}`);
			remove.textContent = remove.title;
			actions.appendChild(remove);
			actionsCell.appendChild(menu);
			row.append(orderCell, playCell, titleCell, durationCell, tagsCell, actionsCell);
			tbody.appendChild(row);
		});

		if (previousButton instanceof HTMLButtonElement)
		{
			previousButton.disabled = findPlayableIndex(currentIndex - 1, -1) < 0;
		}
		if (nextButton instanceof HTMLButtonElement)
		{
			nextButton.disabled = findPlayableIndex(currentIndex + 1, 1) < 0;
		}

		if (playerPosition)
		{
			playerPosition.textContent = currentIndex >= 0
				? `${currentIndex + 1} / ${playlist.items.length}`
				: `0 / ${playlist.items.length}`;
		}
	}

	const refreshMetadata = async (preserveCurrent = true) =>
	{
		const playlist = getCurrentPlaylist();
		const requestId = ++metadataRequest;
		resolvedItems = new Map();

		if (!playlist || playlist.items.length === 0)
		{
			setPlayerMetadata(null, -1, 0);
			renderRows();
			updateManager();
			return;
		}

		try
		{
			const requests = [];

			for (let offset = 0; offset < playlist.items.length; offset += PLAYLIST_RESOLUTION_BATCH_SIZE)
			{
				const body = new URLSearchParams();
				body.set(
					'uuids',
					playlist.items
						.slice(offset, offset + PLAYLIST_RESOLUTION_BATCH_SIZE)
						.map((item) => item.uuid)
						.join(',')
				);
				requests.push(
					fetch(root.dataset.audioarchiveItemsUrl || '', {
						method: 'POST',
						headers: {
							'Accept': 'application/json',
							'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
						},
						body: body.toString(),
						credentials: 'same-origin',
					})
						.then((response) => response.ok ? response.json() : null)
						.catch(() => null)
				);
			}

			const payloads = await Promise.all(requests);

			if (requestId !== metadataRequest)
			{
				return;
			}

			const storedItems = new Map(playlist.items.map((item) => [item.uuid, item]));

			for (const payload of payloads)
			{
				const items = payload?.success === true && payload.items && typeof payload.items === 'object'
					? payload.items
					: {};

				for (const [uuid, item] of Object.entries(items))
				{
					if (item && typeof item === 'object')
					{
						resolvedItems.set(uuid, item);
						const stored = storedItems.get(uuid);
						if (stored)
						{
							stored.id = Number.parseInt(item.id, 10) || stored.id;
							stored.title = String(item.title || stored.title).slice(0, 255);
						}
					}
				}
			}

			// Metadata refreshes update display fields only; ordinary edits persist separately.
		}
		catch (error)
		{
			// Unresolved entries remain visible as unavailable clips.
		}

		updateManager();
		renderRows();
		const preservedIndex = preserveCurrent && currentUuid !== ''
			? playlist.items.findIndex((entry) => entry.uuid === currentUuid)
			: -1;
		const initialIndex = preservedIndex >= 0 && resolvedItems.has(currentUuid)
			? preservedIndex
			: findPlayableIndex(0, 1);

		if (initialIndex >= 0)
		{
			await loadIndex(initialIndex, false);
		}
		else
		{
			setPlayerMetadata(null, -1, playlist.items.length);
			renderRows();
		}
	};

	root.querySelector('[data-audioarchive-playlist-load-soundboard]')?.addEventListener('click', (event) =>
	{
        const load = async (target = null) =>
        {
    		const playlist = getCurrentPlaylist();
    		const conversionStatus = root.querySelector('[data-audioarchive-playlist-conversion-status]');
    		const setConversionStatus = (message) =>
    		{
    			if (conversionStatus)
    			{
    				conversionStatus.textContent = message;
    			}
    		};

    		if (!playlist || playlist.items.length === 0)
    		{
    			setConversionStatus(root.dataset.audioarchiveLabelLoadSoundboardEmpty || 'This playlist has no available clips.');
    			return false;
    		}

    		await refreshMetadata(true);
    		const padCount = Math.max(4, Math.min(36, Number.parseInt(root.dataset.audioarchiveSoundboardPadCount || '12', 10)));
    		const board = buildSoundboardFromPlaylist(playlist, resolvedItems, padCount);

    		if (board.length === 0)
    		{
    			setConversionStatus(root.dataset.audioarchiveLabelLoadSoundboardEmpty || 'This playlist has no available clips.');
    			return false;
    		}

    		const existingBoard = target ? target.items.filter(Boolean) : readOccupiedSoundboardClips(padCount);

    		if (
    			existingBoard.length > 0
    			&& !window.confirm(target
                    ? (root.dataset.boardReplaceConfirm || 'Replace the clips in “%s” with this playlist?').replace('%s', target.name)
                    : formatPlaylistSoundboardLabel(root.dataset.audioarchiveLabelLoadSoundboardConfirm, playlist.name))
    		)
    		{
    			return false;
    		}

    		if (target)
    		{
    			await Collections.replaceBoard(target.id, board);
    		}
            else if (!await Collections.write(SOUNDBOARD_STORAGE_KEY, board))
    		{
    			setConversionStatus(root.dataset.audioarchiveLabelLoadSoundboardError || 'The Sound Board could not be saved.');
    			return false;
    		}

    		recordEdit(
    			root.dataset.audioarchiveInteractionUrl || '',
    			root.dataset.audioarchiveInteractionToken || '',
    			'audioarchive.soundboard.loaded_from_playlist',
    			{contextId: playlist.id, contextTitle: playlist.name}
    		);
    		setConversionStatus(formatPlaylistSoundboardLabel(
    			root.dataset.audioarchiveLabelLoadSoundboardSuccess || 'Loaded %d clips into the Sound Board.',
    			'',
    			board.length
    		));
            return true;
        };
        if (Collections.backend === 'server')
        {
            openSoundboardChooser(event.currentTarget, null, 36, load);
        }
        else void load().catch(error => window.alert(error.message));
    });

    saveButton.addEventListener('click', async () =>
    {
        if (saving || !covers.pending.has(store.selectedId)) return;
        if (signature(readPlaylistStore(fallbackName, false)) !== signature(acknowledged))
        {
            setStatus(root.dataset.editConflict);
            return;
        }
        saving = true;
        updateDraft();
        const controls = [...root.querySelectorAll('button, input, select')].map(element => [element, element.disabled]);
        controls.forEach(([element]) => { element.disabled = true; });
        try
        {
            const changes = [...covers.pending].filter(([id]) => id === store.selectedId).map(([id, file]) => ({id, file}));
            if (await Collections.write(PLAYLIST_STORAGE_KEY, store, {preserveDraft: true, covers: changes}))
            {
                acknowledged = structuredClone(store);
                covers.clear(store.selectedId);
                setStatus(root.dataset.editSaved);
            }
        }
        finally
        {
            saving = false;
            controls.forEach(([element, disabled]) => { element.disabled = disabled; });
            updateManager();
            renderRows();
        }
    });
    cancelButton.addEventListener('click', () =>
    {
        if (saving) return;
        covers.clear(store.selectedId);
        updateDraft();
    });
    for (const name of ['click', 'change'])
    {
        root.addEventListener(name, event =>
        {
            if (saving)
            {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        }, true);
    }
    window.addEventListener('beforeunload', event =>
    {
        if (dirty())
        {
            event.preventDefault();
            event.returnValue = '';
        }
    });

	select?.addEventListener('change', async () =>
	{
		if (!(select instanceof HTMLSelectElement) || temporaryPlaylist)
		{
			return;
		}

		store.selectedId = select.value;
		if (!(await saveStore()))
		{
			return;
		}
		currentIndex = -1;
		currentUuid = '';
		void refreshMetadata(false);
	});

	root.querySelector('[data-audioarchive-playlist-create]')?.addEventListener('click', async () =>
	{
		const name = window.prompt(root.dataset.audioarchiveLabelNamePrompt || 'Playlist name:', fallbackName);

		if (name === null || name.trim() === '')
		{
			return;
		}

		if (temporaryPlaylist)
		{
			temporaryPlaylist = null;
			root.classList.remove('is-shared-playlist');
			if (sharedPanel instanceof HTMLElement)
			{
				sharedPanel.hidden = true;
			}
			leaveSharedUrl();
		}

		const playlist = createPlaylist(store, name);
		if (!(await saveStore()))
		{
			return;
		}
		recordEdit(
			root.dataset.audioarchiveInteractionUrl || '',
			root.dataset.audioarchiveInteractionToken || '',
			'audioarchive.playlist.created',
			{contextId: playlist.id, contextTitle: playlist.name}
		);
		currentIndex = -1;
		currentUuid = '';
		void refreshMetadata(false);
	});

	root.querySelector('[data-audioarchive-playlist-rename]')?.addEventListener('click', async () =>
	{
		const playlist = getCurrentPlaylist();

		if (!playlist || temporaryPlaylist)
		{
			return;
		}

		const name = window.prompt(root.dataset.audioarchiveLabelRenamePrompt || 'Playlist name:', playlist.name);

		if (name === null || name.trim() === '')
		{
			return;
		}

		playlist.name = makeUniquePlaylistName(
			{playlists: store.playlists.filter((entry) => entry.id !== playlist.id)},
			name
		);
		playlist.modified = Date.now();
		if (!(await saveStore()))
		{
			return;
		}
		updateManager();
	});

	root.querySelector('[data-audioarchive-playlist-delete]')?.addEventListener('click', async () =>
	{
		const playlist = getCurrentPlaylist();

		if (!playlist || temporaryPlaylist || !window.confirm(root.dataset.audioarchiveLabelDeleteConfirm || 'Delete this playlist?'))
		{
			return;
		}

		store.playlists = store.playlists.filter((entry) => entry.id !== playlist.id);
		if (store.playlists.length === 0)
		{
			createPlaylist(store, fallbackName);
		}
		store.selectedId = store.playlists[0].id;
		if (!(await saveStore()))
		{
			return;
		}
		recordEdit(
			root.dataset.audioarchiveInteractionUrl || '',
			root.dataset.audioarchiveInteractionToken || '',
			'audioarchive.playlist.deleted',
			{contextId: playlist.id, contextTitle: playlist.name}
		);
		currentIndex = -1;
		currentUuid = '';
		void refreshMetadata(false);
	});

	tbody?.addEventListener('click', (event) =>
	{
		if (!(event.target instanceof Element))
		{
			return;
		}

		const button = event.target.closest('[data-action]');

		if (!(button instanceof HTMLButtonElement))
		{
			return;
		}

		const index = Number.parseInt(button.dataset.index || '-1', 10);

		if (button.dataset.action === 'up')
		{
			moveItem(index, -1);
		}
		else if (button.dataset.action === 'down')
		{
			moveItem(index, 1);
		}
		else if (button.dataset.action === 'remove')
		{
			removeItem(index);
		}
		else if (button.dataset.action === 'play')
		{
			if (index === currentIndex && Boolean(audio))
			{
				if (!audio.paused)
				{
					audio.pause();
					if (player?.dataset.pauseBehavior === 'stop')
					{
						audio.currentTime = 0;
					}
				}
				else
				{
					void playNormalized(audio, player.dataset.normalizationGain || 1).catch(() =>
					{
						player?.classList.add('has-error');
					});
				}
			}
			else
			{
				void loadIndex(index, true);
			}
		}
	});

	previousButton?.addEventListener('click', async () =>
	{
		const index = findPlayableIndex(currentIndex - 1, -1);
		if (index >= 0)
		{
			void loadIndex(index, true);
		}
	});

	nextButton?.addEventListener('click', async () =>
	{
		const index = findPlayableIndex(currentIndex + 1, 1);
		if (index >= 0)
		{
			void loadIndex(index, true);
		}
	});

	if (Boolean(audio))
	{
		audio.addEventListener('play', () =>
		{
			if (audio.isPlaybackOwner && currentUuid !== '' && startedUuid !== currentUuid)
			{
				startedUuid = currentUuid;
				const playlist = getCurrentPlaylist();
				const item = resolvedItems.get(currentUuid);
				recordEdit(
					root.dataset.audioarchiveInteractionUrl || '',
					root.dataset.audioarchiveInteractionToken || '',
					'audioarchive.playlist.play',
					{clipId: item?.id || 0, contextId: playlist?.id || '', contextTitle: playlist?.name || ''}
				);
			}
			renderRows();
		});
		audio.addEventListener('pause', renderRows);
		audio.addEventListener('ended', () =>
		{
			if (!audio.isPlaybackOwner) return;
			const index = findPlayableIndex(currentIndex + 1, 1);
			if (index >= 0)
			{
				void loadIndex(index, true);
			}
			else
			{
				renderRows();
			}
		});
	}

	root.querySelector('[data-audioarchive-playlist-save-shared]')?.addEventListener('click', async () =>
	{
		if (!temporaryPlaylist)
		{
			return;
		}

		const saved = normalisePlaylist(
			{
				...temporaryPlaylist,
				id: createLocalId(),
				name: makeUniquePlaylistName(store, temporaryPlaylist.name),
				created: Date.now(),
				modified: Date.now(),
			},
			fallbackName
		);

		if (!saved)
		{
			return;
		}

		store.playlists.push(saved);
		store.selectedId = saved.id;
		if (!(await saveStore()))
		{
			return;
		}
		recordEdit(
			root.dataset.audioarchiveInteractionUrl || '',
			root.dataset.audioarchiveInteractionToken || '',
			'audioarchive.playlist.saved_shared',
			{contextId: saved.id, contextTitle: saved.name}
		);
		temporaryPlaylist = null;
		root.classList.remove('is-shared-playlist');
		if (sharedPanel instanceof HTMLElement)
		{
			sharedPanel.hidden = true;
		}
		leaveSharedUrl();
		updateDraft();
		void refreshMetadata(true);
	});

	root.querySelector('[data-audioarchive-playlist-export]')?.addEventListener('click', async () =>
	{
		const playlist = getCurrentPlaylist();

		if (!playlist)
		{
			return;
		}

		const payload = {
			version: PLAYLIST_STORAGE_VERSION,
			playlist: {
				name: playlist.name,
				items: playlist.items.map((item) => ({uuid: item.uuid, title: item.title})),
			},
		};
		const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
		const link = document.createElement('a');
		link.href = URL.createObjectURL(blob);
		link.download = 'audioarchive-playlist.json';
		link.click();
		window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
	});

	const fileInput = root.querySelector('[data-audioarchive-playlist-file]');
	root.querySelector('[data-audioarchive-playlist-import]')?.addEventListener('click', async () => fileInput?.click());
	fileInput?.addEventListener('change', async () =>
	{
		const file = fileInput.files?.[0];

		if (!file)
		{
			return;
		}

		try
		{
			const data = JSON.parse(await file.text());
            if (saving) return;
			const imported = normalisePlaylist(
				{
					id: createLocalId(),
					name: data?.playlist?.name ?? data?.name,
					items: data?.playlist?.items ?? data?.items,
					created: Date.now(),
					modified: Date.now(),
				},
				fallbackName
			);

			if (!imported || !Array.isArray(data?.playlist?.items ?? data?.items))
			{
				throw new Error('Invalid playlist');
			}

			imported.name = makeUniquePlaylistName(store, imported.name);
			store.playlists.push(imported);
			store.selectedId = imported.id;
			if (!(await saveStore()))
		{
			return;
		}
			updateDraft();
			currentIndex = -1;
			currentUuid = '';
			await refreshMetadata(false);
		}
		catch (error)
		{
			setStatus(root.dataset.audioarchiveLabelInvalid || 'Invalid playlist file.');
		}
		finally
		{
			fileInput.value = '';
		}
	});

	const shareMenu = root.querySelector('[data-audioarchive-playlist-share-menu]');
	const shareToggle = shareMenu?.querySelector('[data-audioarchive-playlist-share-toggle]');
	const sharePopover = shareMenu?.querySelector('[data-audioarchive-playlist-share-popover]');
	const shareCopy = shareMenu?.querySelector('[data-audioarchive-playlist-share-copy]');
	const shareNative = shareMenu?.querySelector('[data-audioarchive-playlist-share-native]');

	if (shareNative instanceof HTMLButtonElement)
	{
		shareNative.disabled = typeof navigator.share !== 'function';
	}

	const getShareUrl = async () =>
	{
		const playlist = getCurrentPlaylist();
		const payload = {
			version: PLAYLIST_STORAGE_VERSION,
			name: playlist?.name || fallbackName,
			items: (playlist?.items || []).map((item) => ({uuid: item.uuid, title: item.title})),
		};
		if (Collections.backend === 'server' && !temporaryPlaylist)
		{
			return playlist && Collections.sharing ? Collections.shareUrl(playlist.id, root.dataset.audioarchiveCanonicalUrl || window.location.href) : '';
		}
		if (Collections.shared?.kind === 'playlist')
		{
			return window.location.href;
		}
		return `${root.dataset.audioarchiveCanonicalUrl || window.location.href.split('#')[0]}#playlist=${encodePlaylistPayload(payload)}`;
	};

	shareToggle?.addEventListener('click', async () =>
	{
		if (!(shareToggle instanceof HTMLButtonElement) || !(sharePopover instanceof HTMLElement))
		{
			return;
		}

		const open = shareToggle.getAttribute('aria-expanded') !== 'true';
		closePlaylistPopovers(open ? shareMenu : null);
		shareToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
		sharePopover.hidden = !open;
		if (open)
		{
			positionPlaylistPopover(shareToggle, sharePopover);
		}
	});

	shareCopy?.addEventListener('click', async () =>
	{
		const playlist = getCurrentPlaylist();
		const url = await getShareUrl();
		if (url && await playlistCopyText(url))
		{
			setStatus(root.dataset.audioarchiveLabelCopied || 'Link copied.');
			recordEdit(
				root.dataset.audioarchiveInteractionUrl || '',
				root.dataset.audioarchiveInteractionToken || '',
				'audioarchive.playlist.shared',
				{contextId: playlist?.id || '', contextTitle: playlist?.name || ''}
			);
		}
		closePlaylistPopovers();
	});

	shareNative?.addEventListener('click', async () =>
	{
		const playlist = getCurrentPlaylist();
		const url = await getShareUrl();
		if (url && await playlistNativeShare(playlist?.name || document.title, url))
		{
			recordEdit(
				root.dataset.audioarchiveInteractionUrl || '',
				root.dataset.audioarchiveInteractionToken || '',
				'audioarchive.playlist.shared',
				{contextId: playlist?.id || '', contextTitle: playlist?.name || ''}
			);
		}
		closePlaylistPopovers();
	});

	window.addEventListener('storage', (event) =>
	{
		if (event.key !== PLAYLIST_STORAGE_KEY || temporaryPlaylist || dirty() || saving)
		{
			return;
		}

		store = readPlaylistStore(fallbackName, false);
        acknowledged = structuredClone(store);
		void refreshMetadata(true);
	});

	Collections.mount(root, 'playlist', () => temporaryPlaylist ? '' : store.selectedId, () =>
	{
        if (dirty() || saving) return;
		store = readPlaylistStore(fallbackName, false);
        acknowledged = structuredClone(store);
		updateManager();
		void refreshMetadata(true);
	}, () => !saving && !dirty());
	updateManager();
	void refreshMetadata(false);
}

/**
 * Initialise playlist-related frontend features.
 *
 * @returns {void}
 */
async function initialiseAudioArchivePlaylists()
{
	await Collections.ready();
	initialiseAddToMenus();
	initialiseArchiveAddAllMenus();
	initialiseSoundboardPlaylistConversion();
	initialisePlaylistPage();

	document.addEventListener('click', (event) =>
	{
		if (!(event.target instanceof Element))
		{
			return;
		}

		if (!event.target.closest('[data-audioarchive-add-to-menu], [data-audioarchive-add-all-menu], [data-audioarchive-playlist-row-share-menu], [data-audioarchive-playlist-share-menu]'))
		{
			closePlaylistPopovers();
		}
	});
	window.addEventListener('resize', () => closePlaylistPopovers());
	window.addEventListener('scroll', () => closePlaylistPopovers(), true);
}

if (document.readyState === 'loading')
{
	document.addEventListener('DOMContentLoaded', initialiseAudioArchivePlaylists);
}
else
{
	void initialiseAudioArchivePlaylists();
}
