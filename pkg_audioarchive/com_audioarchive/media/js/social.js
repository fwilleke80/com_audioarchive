import {initialiseCollectionMenus} from './collection-ui.js?v=0.18.6';
import {RecordingEditor, recordingSeekState, cloneRecording} from './recording-editor.js?v=0.18.6';
import {BoardPreloader} from './board-preload.js?v=0.13.7.1';
import {openSoundboardChooser} from './board-chooser.js?v=0.18.6';
import {acquirePlaybackSession, releasePlaybackSession} from './audio-session.js?v=0.13.2.7';
import {playbackFor, prepareNormalization, releaseNormalization, validGain} from './normalization.js?v=0.13.2.7';
import {Collections} from './collections.js?v=0.18.6';
const BOARD_STORAGE_KEY = 'com_audioarchive.soundboard.v1';
const SAMPLER_POLYPHONY_STORAGE_KEY = 'com_audioarchive.soundboard.sampler_polyphony.v1';
const SOUNDBOARD_RECORDINGS_STORAGE_KEY = 'com_audioarchive.soundboard.recordings.v1';
const SOUNDBOARD_RECORDING_FORMAT = 'punga-audioarchive-soundboard-recording';
const SOUNDBOARD_RECORDING_VERSION = 1;
const SOUNDBOARD_RECORDING_MAX_EVENTS = 20000;
const SOUNDBOARD_RECORDING_MAX_DURATION_MS = 2 * 60 * 60 * 1000;
const RATING_CLIENT_KEY = 'com_audioarchive.rating.client.v1';
const RATING_VOTES_KEY = 'com_audioarchive.rating.votes.v1';
const RETURN_STORAGE_KEY = 'com_audioarchive.return.v1';
const RETURN_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const SAMPLER_ROOT_MIDI_NOTE = 60;
const SAMPLER_MIN_BASE_NOTE = 24;
const SAMPLER_MAX_BASE_NOTE = 96;
const SAMPLER_NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/**
 * Read a JSON value from local storage.
 *
 * @param {string} key Storage key.
 * @param {*} fallback Fallback value.
 * @returns {*} Parsed value or fallback.
 */
function readStorage(key, fallback)
{
	if (key === BOARD_STORAGE_KEY)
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
function writeStorage(key, value)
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
 * Read a JSON value from this tab's session storage.
 *
 * @param {string} key Storage key.
 * @param {*} fallback Fallback value.
 * @returns {*} Parsed value or fallback.
 */
function readSessionStorage(key, fallback)
{
	try
	{
		const value = window.sessionStorage.getItem(key);
		return value === null ? fallback : JSON.parse(value);
	}
	catch (error)
	{
		return fallback;
	}
}

/**
 * Write a JSON value to this tab's session storage.
 *
 * @param {string} key Storage key.
 * @param {*} value Value to store.
 * @returns {boolean} True on success.
 */
function writeSessionStorage(key, value)
{
	try
	{
		window.sessionStorage.setItem(key, JSON.stringify(value));
		return true;
	}
	catch (error)
	{
		return false;
	}
}

/**
 * Remove a value from this tab's session storage.
 *
 * @param {string} key Storage key.
 * @returns {void}
 */
function removeSessionStorage(key)
{
	try
	{
		window.sessionStorage.removeItem(key);
	}
	catch (error)
	{
		// Storage can be unavailable in restricted browser contexts.
	}
}

/**
 * Convert a same-origin URL into a compact relative return target.
 *
 * @param {string} value Candidate URL.
 * @returns {string} Relative same-origin URL or an empty string.
 */
function normaliseReturnUrl(value)
{
	try
	{
		const url = new URL(value, window.location.href);

		if (url.origin !== window.location.origin)
		{
			return '';
		}

		return `${url.pathname}${url.search}${url.hash}`;
	}
	catch (error)
	{
		return '';
	}
}

/**
 * Resolve a human-readable title for the current return page.
 *
 * Archive and Sound Board views provide the active menu-item title explicitly.
 * Other pages fall back to their main heading and then the document title.
 *
 * @param {HTMLElement|null} root Nearest Audio Archive origin root.
 * @returns {string} Return-page title or an empty string.
 */
function resolveReturnTitle(root)
{
	const explicitTitle = String(root?.dataset.audioarchiveReturnTitle || '').trim();

	if (explicitTitle !== '')
	{
		return explicitTitle;
	}

	const clipRoot = document.querySelector('[data-audioarchive-clip-return]');
	const clipTitle = String(clipRoot?.querySelector('h1')?.textContent || '').trim();

	if (clipTitle !== '')
	{
		return clipTitle;
	}

	const mainTitle = String(
		document.querySelector('main h1, [role="main"] h1, h1')?.textContent || ''
	).trim();

	if (mainTitle !== '')
	{
		return mainTitle;
	}

	return String(document.title || '').trim();
}

/**
 * Store the current page as the detail-page return origin.
 *
 * @param {HTMLElement|null} root Nearest Audio Archive origin root.
 * @returns {void}
 */
function storeReturnOrigin(root)
{
	const title = resolveReturnTitle(root);
	const url = normaliseReturnUrl(window.location.href);

	if (title === '' || url === '')
	{
		return;
	}

	writeSessionStorage(
		RETURN_STORAGE_KEY,
		{
			title,
			url,
			timestamp: Date.now(),
		}
	);
}

/**
 * Return a valid, recent detail-page origin from sessionStorage.
 *
 * @returns {{title: string, url: string, timestamp: number}|null} Valid origin.
 */
function readReturnOrigin()
{
	const origin = readSessionStorage(RETURN_STORAGE_KEY, null);

	if (!origin || typeof origin !== 'object')
	{
		return null;
	}

	const title = String(origin.title || '').trim();
	const url = normaliseReturnUrl(String(origin.url || ''));
	const timestamp = Number(origin.timestamp || 0);
	const age = Date.now() - timestamp;

	if (title === ''
		|| url === ''
		|| !Number.isFinite(timestamp)
		|| age < 0
		|| age > RETURN_MAX_AGE_MS)
	{
		removeSessionStorage(RETURN_STORAGE_KEY);
		return null;
	}

	return {title, url, timestamp};
}

/**
 * Preserve clean clip URLs while restoring the exact same-tab origin link.
 *
 * Every built-in clip-detail link uses data-audioarchive-detail-link. This
 * allows Archive views, Sound Boards, modules, content-plugin embeds, and
 * future layouts to use the same navigation mechanism.
 *
 * @returns {void}
 */
function initialiseReturnNavigation()
{
	const captureOrigin = (event) =>
	{
		if (!(event.target instanceof Element))
		{
			return;
		}

		const link = event.target.closest('[data-audioarchive-detail-link]');

		if (!link || link.hidden)
		{
			return;
		}

		const target = normaliseReturnUrl(link.href);

		if (target === '')
		{
			return;
		}

		const clipRoot = document.querySelector('[data-audioarchive-clip-return]');

		// Clip-to-clip navigation retains an existing external origin. When a
		// directly opened clip has no origin, the current clip becomes one.
		if (clipRoot && readReturnOrigin())
		{
			return;
		}

		storeReturnOrigin(link.closest('[data-audioarchive-return-origin]') || clipRoot);
	};

	document.addEventListener('click', captureOrigin, true);
	document.addEventListener('auxclick', captureOrigin, true);

	const clipRoot = document.querySelector('[data-audioarchive-clip-return]');
	const backLink = clipRoot?.querySelector('[data-audioarchive-return-link]');
	const backLabel = backLink?.querySelector('[data-audioarchive-return-label]');
	const origin = readReturnOrigin();

	if (!clipRoot || !backLink || !backLabel || !origin)
	{
		return;
	}

	const labelTemplate = String(clipRoot.dataset.audioarchiveReturnLabelTemplate || '').trim();
	backLink.href = origin.url;
	backLabel.textContent = labelTemplate.includes('%s')
		? labelTemplate.replace('%s', origin.title)
		: origin.title;
	backLink.addEventListener('click', (event) =>
	{
		if (event.button === 0
			&& !event.metaKey
			&& !event.ctrlKey
			&& !event.shiftKey
			&& !event.altKey
			&& backLink.target !== '_blank')
		{
			removeSessionStorage(RETURN_STORAGE_KEY);
		}
	});
}

/**
 * Copy text to the clipboard with a legacy fallback.
 *
 * @param {string} text Text to copy.
 * @returns {Promise<boolean>} Copy result.
 */
async function copyText(text)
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
			// Continue with the selection-based fallback.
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
 * Open the native browser share sheet.
 *
 * @param {string} title Share title.
 * @param {string} url URL to share.
 * @returns {Promise<boolean>} True when the native share completed.
 */
async function openNativeShare(title, url)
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
 * Position a share popover inside the current viewport.
 *
 * @param {HTMLElement} menu Share menu root.
 * @returns {void}
 */
function positionSharePopover(menu)
{
	const toggle = menu.querySelector('[data-audioarchive-share-toggle], [data-audioarchive-soundboard-share-toggle]');
	const popover = menu.querySelector('[data-audioarchive-share-popover], [data-audioarchive-soundboard-share-popover]');

	if (!toggle || !popover || popover.hidden)
	{
		return;
	}

	const gap = 6;
	const viewportPadding = 8;
	const toggleRect = toggle.getBoundingClientRect();
	const popoverRect = popover.getBoundingClientRect();
	const spaceRight = window.innerWidth - toggleRect.right - viewportPadding;
	const spaceLeft = toggleRect.left - viewportPadding;
	let left;
	let top;

	if (spaceRight >= popoverRect.width + gap)
	{
		left = toggleRect.right + gap;
		top = toggleRect.top;
	}
	else if (spaceLeft >= popoverRect.width + gap)
	{
		left = toggleRect.left - popoverRect.width - gap;
		top = toggleRect.top;
	}
	else
	{
		const maxLeft = Math.max(viewportPadding, window.innerWidth - popoverRect.width - viewportPadding);
		left = Math.min(Math.max(viewportPadding, toggleRect.right - popoverRect.width), maxLeft);
		top = toggleRect.bottom + gap;

		if (top + popoverRect.height > window.innerHeight - viewportPadding && toggleRect.top >= popoverRect.height + gap + viewportPadding)
		{
			top = toggleRect.top - popoverRect.height - gap;
		}
	}

	const maxTop = Math.max(viewportPadding, window.innerHeight - popoverRect.height - viewportPadding);
	popover.style.left = `${Math.round(left)}px`;
	popover.style.top = `${Math.round(Math.min(Math.max(viewportPadding, top), maxTop))}px`;
}

/**
 * Set the open state of a share menu.
 *
 * @param {HTMLElement} menu Share menu root.
 * @param {boolean} open Requested state.
 * @param {boolean} focusFirst Whether to focus the first item.
 * @returns {void}
 */
function setShareMenuOpen(menu, open, focusFirst = false)
{
	const toggle = menu.querySelector('[data-audioarchive-share-toggle], [data-audioarchive-soundboard-share-toggle]');
	const popover = menu.querySelector('[data-audioarchive-share-popover], [data-audioarchive-soundboard-share-popover]');

	if (!toggle || !popover)
	{
		return;
	}

	toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
	popover.hidden = !open;

	if (open)
	{
		positionSharePopover(menu);
	}

	if (open && focusFirst)
	{
		popover.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
	}
}

/**
 * Close every share menu except an optional retained menu.
 *
 * @param {HTMLElement|null} retainedMenu Menu that should remain open.
 * @returns {void}
 */
function closeShareMenus(retainedMenu = null)
{
	document.querySelectorAll('.com-audioarchive-share-menu').forEach((menu) =>
	{
		if (menu !== retainedMenu)
		{
			setShareMenuOpen(menu, false);
		}
	});
}

/**
 * Enable keyboard navigation inside a share menu.
 *
 * @param {HTMLElement} menu Share menu root.
 * @returns {void}
 */
function initialiseShareMenuKeyboard(menu)
{
	menu.addEventListener('keydown', (event) =>
	{
		const items = Array.from(menu.querySelectorAll('[role="menuitem"]:not(:disabled)'));

		if (event.key === 'Escape')
		{
			event.preventDefault();
			setShareMenuOpen(menu, false);
			menu.querySelector('[data-audioarchive-share-toggle], [data-audioarchive-soundboard-share-toggle]')?.focus();
			return;
		}

		if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || items.length === 0)
		{
			return;
		}

		event.preventDefault();
		const currentIndex = items.indexOf(document.activeElement);
		let nextIndex = 0;

		if (event.key === 'End')
		{
			nextIndex = items.length - 1;
		}
		else if (event.key === 'ArrowUp')
		{
			nextIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
		}
		else if (event.key === 'ArrowDown')
		{
			nextIndex = currentIndex < 0 || currentIndex >= items.length - 1 ? 0 : currentIndex + 1;
		}

		items[nextIndex]?.focus();
	});
}

/**
 * Initialise ordinary clip share menus.
 *
 * @returns {void}
 */
function initialiseShareButtons()
{
    /** @brief Preview and copy a single-clip embed; emit creation only after successful copy. */
    const initialiseEmbedDialog = (menu, toggle) =>
    {
        const dialog = menu.querySelector('[data-embed-dialog]');
        if (!dialog)
        {
            return;
        }
        const presentation = dialog.querySelector('[data-embed-presentation]');
        const field = dialog.querySelector('[data-embed-code]');
        const preview = dialog.querySelector('[data-embed-preview]');
        const feedback = dialog.querySelector('[data-embed-feedback]');
        const linkTitle = dialog.querySelector('[data-embed-link-title]');
        const showTitle = dialog.querySelector('[data-embed-title]');
        const showLinks = dialog.querySelector('[data-embed-links]');
        const heights = {minimal: 180, compact: 200, default: 220, featured: 480};
        /** @brief Generate escaped iframe markup without including the preview-only flag. */
        const refresh = () =>
        {
            const url = new URL(dialog.dataset.embedUrl, window.location.href);
            const mode = Object.hasOwn(heights, presentation.value) ? presentation.value : 'default';
            url.searchParams.set('presentation', mode);
            url.searchParams.delete('link_title');
            if (linkTitle)
            {
                linkTitle.disabled = !!showTitle && !showTitle.checked;
                if (!linkTitle.checked)
                {
                    url.searchParams.set('link_title', '0');
                }
            }
            url.searchParams.delete('title');
            url.searchParams.delete('links');
            if (showTitle && !showTitle.checked)
            {
                url.searchParams.set('title', '0');
            }
            if (showLinks && !showLinks.checked)
            {
                url.searchParams.set('links', '0');
            }
            const frame = document.createElement('iframe');
            frame.src = url.toString();
            frame.title = menu.dataset.shareTitle || 'Audio player';
            frame.width = '100%';
            frame.height = String(heights[mode]);
            frame.loading = 'lazy';
            frame.style.border = '0';
            field.value = frame.outerHTML;
            url.searchParams.set('preview', '1');
            preview.src = url.toString();
            preview.height = String(heights[mode]);
            feedback.textContent = '';
        };
        menu.querySelector('[data-embed-open]')?.addEventListener('click', () =>
        {
            refresh();
            setShareMenuOpen(menu, false);
            dialog.showModal();
            presentation.focus();
        });
        presentation.addEventListener('change', refresh);
        linkTitle?.addEventListener('change', refresh);
        showTitle?.addEventListener('change', refresh);
        showLinks?.addEventListener('change', refresh);
        dialog.querySelector('[data-embed-close]').addEventListener('click', () => dialog.close());
        dialog.addEventListener('close', () =>
        {
            preview.removeAttribute('src');
            toggle?.focus();
        });
        dialog.addEventListener('keydown', event => event.stopPropagation());
        dialog.querySelector('[data-embed-copy]').addEventListener('click', async () =>
        {
            const copied = await copyText(field.value);
            feedback.textContent = copied ? dialog.dataset.copiedLabel : menu.dataset.copyFailedLabel;
            if (copied)
            {
                fetch(dialog.dataset.eventUrl, {
                    method: 'POST', credentials: 'same-origin',
                    body: new URLSearchParams({embed_token: dialog.dataset.eventToken}),
                }).catch(() => {});
            }
        });
    };

	document.querySelectorAll('[data-audioarchive-share-menu]').forEach((menu) =>
	{
		const toggle = menu.querySelector('[data-audioarchive-share-toggle]');
		const copyButton = menu.querySelector('[data-audioarchive-share-copy]');
		const nativeButton = menu.querySelector('[data-audioarchive-share-native]');
		const copyTextElement = menu.querySelector('[data-audioarchive-share-copy-text]');
		const status = menu.querySelector('[data-audioarchive-share-status]');
		const baseUrl = menu.dataset.shareUrl || window.location.href;
		const title = menu.dataset.shareTitle || document.title;
		const copiedLabel = menu.dataset.shareCopiedLabel || 'Link copied.';
		const originalCopyLabel = copyTextElement?.textContent || '';

		const formatStateNumber = (value) =>
		{
			return String(Math.round(value * 1000) / 1000);
		};

		const getShareUrl = () =>
		{
			if (menu.dataset.sharePlayerState !== '1')
			{
				return baseUrl;
			}

			try
			{
				const url = new URL(baseUrl, window.location.href);
				url.searchParams.delete('start');
				url.searchParams.delete('t');
				url.searchParams.delete('pitch');

				const player = document.querySelector('.com-audioarchive-detail-player [data-audioarchive-custom-player]');
				const audio = playbackFor(player?.querySelector('[data-audioarchive-custom-audio]'));
				const pitchRange = player?.querySelector('[data-audioarchive-varispeed-range]');

				if (audio instanceof HTMLAudioElement && Number.isFinite(audio.currentTime) && audio.currentTime > 0.0005)
				{
					url.searchParams.set('start', formatStateNumber(audio.currentTime));
				}

				if (pitchRange instanceof HTMLInputElement)
				{
					const pitch = Number.parseFloat(pitchRange.value);

					if (Number.isFinite(pitch) && Math.abs(pitch) > 0.0005)
					{
						url.searchParams.set('pitch', formatStateNumber(pitch));
					}
				}

				return url.toString();
			}
			catch (error)
			{
				return baseUrl;
			}
		};

		if (nativeButton)
		{
			nativeButton.disabled = typeof navigator.share !== 'function';

			if (nativeButton.disabled)
			{
				nativeButton.title = nativeButton.dataset.shareUnavailableLabel || '';
			}
		}

		toggle?.addEventListener('click', async () =>
		{
			const open = toggle.getAttribute('aria-expanded') !== 'true';
			closeShareMenus(menu);
			setShareMenuOpen(menu, open, open);
		});

        initialiseEmbedDialog(menu, toggle);
		const dialog = menu.querySelector('[data-share-dialog]');
		const startOption = dialog?.querySelector('[data-share-start]');
		const urlField = dialog?.querySelector('[data-share-url-field]');
		let capturedUrl = '';
		let capturedTime = 0;
		/** @brief Apply the explicit timestamp choice to a captured share URL. */
		const refreshCopyUrl = () =>
		{
			const url = new URL(capturedUrl, window.location.href);
			url.searchParams.delete('start');
			url.searchParams.delete('t');
			if (startOption.checked && capturedTime > 0) url.searchParams.set('start', formatStateNumber(capturedTime));
			urlField.value = url.toString();
		};
		copyButton?.addEventListener('click', () =>
		{
			if (!dialog) return;
			capturedUrl = getShareUrl();
			const clipId = Number.parseInt(menu.dataset.shareClipId || '0', 10);
			const element = clipId > 0 ? document.querySelector(`audio[data-clip-id="${clipId}"]`) : null;
			const audio = element ? playbackFor(element) : null;
			capturedTime = Number.isFinite(audio?.currentTime) ? Math.max(0, audio.currentTime) : 0;
			startOption.checked = false;
			startOption.disabled = capturedTime < 0.001;
			const seconds = Math.floor(capturedTime);
			dialog.querySelector('[data-share-time]').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
			dialog.querySelector('[data-share-feedback]').textContent = '';
			refreshCopyUrl();
			setShareMenuOpen(menu, false);
			dialog.showModal();
			urlField.focus();
			urlField.select();
		});
		startOption?.addEventListener('change', refreshCopyUrl);
		dialog?.querySelector('[data-share-confirm]').addEventListener('click', async () =>
		{
			const copied = await copyText(urlField.value);
			dialog.querySelector('[data-share-feedback]').textContent = copied ? copiedLabel : menu.dataset.copyFailedLabel;
		});
		dialog?.querySelector('[data-share-close]').addEventListener('click', () => dialog.close());
		dialog?.addEventListener('close', () => toggle?.focus());
		dialog?.addEventListener('keydown', event => event.stopPropagation());

		nativeButton?.addEventListener('click', async () =>
		{
			await openNativeShare(title, getShareUrl());
			setShareMenuOpen(menu, false);
		});

		initialiseShareMenuKeyboard(menu);
	});

	document.addEventListener('click', (event) =>
	{
		if (!event.target.closest('.com-audioarchive-share-menu'))
		{
			closeShareMenus();
		}
	});

	window.addEventListener('resize', () => closeShareMenus());
	window.addEventListener('scroll', () => closeShareMenus(), true);
}

/**
 * Validate and limit a soundboard configuration.
 *
 * @param {*} board Candidate board.
 * @param {number} padCount Maximum pad count.
 * @returns {Array<{id:number,title:string}|null>} Normalised board entries.
 */
function normaliseBoard(board, padCount = 36)
{
	if (!Array.isArray(board))
	{
		return [];
	}

	return board.slice(0, padCount).map((entry) =>
	{
		if (!entry || typeof entry !== 'object')
		{
			return null;
		}

		const id = Number.parseInt(entry.id, 10);
		const uuid = String(entry.uuid || '').trim().toLowerCase();
		const title = String(entry.title || '').trim().slice(0, 255);
		return Number.isInteger(id) && id > 0 && title !== '' ? {id, uuid, title} : (uuid !== '' ? {id: 0, uuid, title: ''} : null);
	});
}

/**
 * Return the soundboard configuration.
 *
 * @returns {Array<{id:number,title:string}|null>} Stored board entries.
 */
function readBoard()
{
	return normaliseBoard(readStorage(BOARD_STORAGE_KEY, []));
}

/**
 * Show a visible Sound Board warning using Joomla's message area when available.
 *
 * @param {string} message Warning message.
 * @returns {void}
 */
function showSoundboardWarning(message)
{
	const text = String(message || '').trim();

	if (text === '')
	{
		return;
	}

	window.alert(text);
}

/**
 * Initialise add-to-soundboard buttons on archive and detail pages.
 *
 * @returns {void}
 */
function initialiseSoundboardAddButtons()
{
	const buttons = Array.from(document.querySelectorAll('[data-audioarchive-soundboard-add]'));
	const updateButtons = (clipId, added) =>
	{
		buttons.filter((button) => Number.parseInt(button.dataset.clipId || '0', 10) === clipId).forEach((button) =>
		{
			button.classList.toggle('is-added', added);
			button.setAttribute('aria-pressed', added ? 'true' : 'false');
		});
	};
	const storedIds = new Set(Collections.backend === 'server' ? [] : readBoard().filter(Boolean).map((entry) => entry.id));
	buttons.forEach((button) =>
	{
		const id = Number.parseInt(button.dataset.clipId || '0', 10);
		updateButtons(id, storedIds.has(id));
		button.addEventListener('click', async () =>
		{
			const uuid = String(button.dataset.clipUuid || '').trim().toLowerCase();
			const title = String(button.dataset.clipTitle || '').trim();
			const root = button.closest('[data-audioarchive-soundboard-pad-count]') || document.querySelector('[data-audioarchive-soundboard-pad-count]');
			const padCount = Math.max(4, Number.parseInt(root?.dataset.audioarchiveSoundboardPadCount || '12', 10));
			if (Collections.backend === 'server')
			{
				openSoundboardChooser(button, {id, uuid, title}, padCount);
				return;
			}
			const board = readBoard();
			const existing = board.findIndex((entry) =>
			{
				if (!entry || entry.id !== id)
				{
					return false;
				}

				if (uuid !== '' && entry.uuid !== '')
				{
					return entry.uuid === uuid;
				}

				return entry.title === title;
			});

			if (existing >= 0)
			{
				if (uuid !== '' && board[existing] && board[existing].uuid === '')
				{
					board[existing].uuid = uuid;
					await Collections.write(BOARD_STORAGE_KEY, board);
				}

				updateButtons(id, true);
				return;
			}

			let slot = board.slice(0, padCount).findIndex((entry) => entry === null);

			if (slot < 0 && board.length < padCount)
			{
				slot = board.length;
			}

			if (slot < 0)
			{
				const fullLabel = button.closest('[data-audioarchive-soundboard-full-label]')?.dataset.audioarchiveSoundboardFullLabel || 'The sound board is full.';
				showSoundboardWarning(fullLabel);
				return;
			}

			board[slot] = {id, uuid, title};

			if (await Collections.write(BOARD_STORAGE_KEY, board))
			{
				updateButtons(id, true);
			}
		});
	});
}

/**
 * Encode a soundboard for a URL fragment.
 *
 * @param {Array<{id:number,title:string}|null>} board Board entries.
 * @returns {string} Base64url payload.
 */
function encodeBoard(board)
{
	const bytes = new TextEncoder().encode(JSON.stringify(board));
	let binary = '';
	bytes.forEach((byte) =>
	{
		binary += String.fromCharCode(byte);
	});
	return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Decode a URL-fragment soundboard.
 *
 * @param {string} encoded Base64url payload.
 * @returns {Array<{id:number,title:string}|null>|null} Decoded board or null.
 */
function decodeBoard(encoded)
{
	try
	{
		const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - encoded.length % 4) % 4);
		const binary = window.atob(padded);
		const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
		const value = JSON.parse(new TextDecoder().decode(bytes));
		return Array.isArray(value) ? value : null;
	}
	catch (error)
	{
		return null;
	}
}

/**
 * Merge shared soundboard entries into a personal board without duplicates.
 *
 * @param {Array<{id:number,title:string}|null>} personalBoard Personal board.
 * @param {Array<{id:number,title:string}|null>} sharedBoard Shared board.
 * @param {number} padCount Maximum pad count.
 * @returns {{board:Array<{id:number,title:string}|null>,added:number,full:boolean}} Merge result.
 */
function mergeBoards(personalBoard, sharedBoard, padCount)
{
	const merged = normaliseBoard(personalBoard, padCount);
	const existingIds = new Set(merged.filter(Boolean).map((entry) => entry.id));
	let added = 0;
	let full = false;

	for (const entry of normaliseBoard(sharedBoard, padCount))
	{
		if (!entry || existingIds.has(entry.id))
		{
			continue;
		}

		let slot = merged.findIndex((candidate) => candidate === null);

		if (slot < 0 && merged.length < padCount)
		{
			slot = merged.length;
		}

		if (slot < 0)
		{
			full = true;
			break;
		}

		merged[slot] = entry;
		existingIds.add(entry.id);
		added++;
	}

	return {board: merged, added, full};
}

/**
 * Insert a value into a translated single-placeholder label.
 *
 * @param {string} template Label containing %s or %d.
 * @param {string|number} value Replacement value.
 * @returns {string} Formatted label.
 */
function formatSoundboardLabel(template, value)
{
	return String(template || '').replace(/%[sd]/, String(value));
}

/**
 * Return a display name for one MIDI note number.
 *
 * @param {number} midiNote MIDI note number.
 * @returns {string} Note name such as C4.
 */
function getMidiNoteName(midiNote)
{
	const note = Math.max(0, Math.min(127, Math.round(midiNote)));
	const octave = Math.floor(note / 12) - 1;
	return `${SAMPLER_NOTE_NAMES[note % 12]}${octave}`;
}

/**
 * Create a browser-local Sound Board recording identifier.
 *
 * @returns {string} Recording identifier.
 */
function createSoundboardRecordingId()
{
	if (typeof window.crypto?.randomUUID === 'function')
	{
		return window.crypto.randomUUID();
	}

	return `recording-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Normalise one imported/stored Sound Board recording.
 *
 * @param {*} value Candidate recording.
 * @param {number} padCount Maximum Sound Board pad count.
 * @returns {object|null} Normalised recording or null.
 */
function normaliseSoundboardRecording(value, padCount)
{
	if (!value || typeof value !== 'object')
	{
		return null;
	}

	if (
		String(value.format || '') !== SOUNDBOARD_RECORDING_FORMAT
		|| Number.parseInt(String(value.version || '0'), 10) !== SOUNDBOARD_RECORDING_VERSION
		|| !Array.isArray(value.board)
		|| !Array.isArray(value.events)
		|| value.events.length > SOUNDBOARD_RECORDING_MAX_EVENTS
	)
	{
		return null;
	}

	const durationMs = Math.max(
		0,
		Math.min(
			SOUNDBOARD_RECORDING_MAX_DURATION_MS,
			Number.isFinite(Number(value.durationMs)) ? Math.round(Number(value.durationMs)) : 0
		)
	);

	const initial = value.initialState && typeof value.initialState === 'object' ? value.initialState : {};
	const initialMode = initial.mode === 'chromatic' ? 'chromatic' : 'pad';
	const initialOctave = Math.max(1, Math.min(7, Number.parseInt(String(initial.octave ?? '4'), 10) || 4));
	const initialPad = Number.parseInt(String(initial.pad ?? '-1'), 10);
	const events = [];

	for (const candidate of value.events)
	{
		if (!candidate || typeof candidate !== 'object')
		{
			continue;
		}

		const t = Math.max(0, Math.min(durationMs, Math.round(Number(candidate.t) || 0)));
		const type = String(candidate.type || '');
		const layer = Math.max(0, Math.min(63, Number.parseInt(String(candidate.layer ?? '0'), 10) || 0));

		if (type === 'pad')
		{
			const pad = Number.parseInt(String(candidate.pad ?? '-1'), 10);

			if (pad >= 0 && pad < padCount)
			{
				events.push({t, type, pad, layer});
			}
		}
		else if (type === 'note')
		{
			const pad = Number.parseInt(String(candidate.pad ?? '-1'), 10);
			const note = Number.parseInt(String(candidate.note ?? '-1'), 10);
			const velocity = Number.parseInt(String(candidate.velocity ?? '112'), 10);
			const requestedDuration = Math.max(40, Math.round(Number(candidate.duration) || 120));
			const remainingDuration = durationMs > t ? durationMs - t : 40;
			const duration = Math.max(40, Math.min(requestedDuration, remainingDuration));
			const source = String(candidate.source || '').slice(0, 32);

			if (pad >= 0 && pad < padCount && note >= 0 && note <= 127)
			{
				events.push({
					t,
					type,
					pad,
					note,
					velocity: Math.max(1, Math.min(127, velocity || 112)),
					duration,
					source,
					layer,
				});
			}
		}
		else if (type === 'select')
		{
			const pad = Number.parseInt(String(candidate.pad ?? '-1'), 10);

			if (pad >= -1 && pad < padCount)
			{
				events.push({t, type, pad, layer});
			}
		}
		else if (type === 'mode' && (candidate.mode === 'pad' || candidate.mode === 'chromatic'))
		{
			events.push({t, type, mode: candidate.mode, layer});
		}
		else if (type === 'polyphony')
		{
			events.push({t, type, enabled: Boolean(candidate.enabled), layer});
		}
		else if (type === 'octave')
		{
			const octave = Number.parseInt(String(candidate.octave ?? '4'), 10);

			if (octave >= 1 && octave <= 7)
			{
				events.push({t, type, octave, layer});
			}
		}
	}

	events.sort((a, b) => a.t - b.t);

	const name = String(value.name || '').trim().slice(0, 120) || 'Recording';
	const created = typeof value.created === 'string' && value.created !== '' ? value.created : new Date().toISOString();

	return {
		id: String(value.id || createSoundboardRecordingId()).slice(0, 128),
		format: SOUNDBOARD_RECORDING_FORMAT,
		version: SOUNDBOARD_RECORDING_VERSION,
		name,
		created,
		durationMs,
		board: normaliseBoard(value.board, 36),
		layerBoards: Object.fromEntries(Object.entries(value.layerBoards || {}).filter(([layer, items]) => /^\d+$/.test(layer) && Number(layer) < 64 && Array.isArray(items)).map(([layer, items]) => [layer, normaliseBoard(items, 36)])),
		initialState:
		{
			mode: initialMode,
			polyphony: initial.polyphony !== false,
			octave: initialOctave,
			pad: Number.isInteger(initialPad) && initialPad >= 0 && initialPad < padCount ? initialPad : -1,
		},
		events,
	};
}

/**
 * Read browser-local Sound Board recordings.
 *
 * @param {number} padCount Maximum Sound Board pad count.
 * @returns {object[]} Stored recordings.
 */
function readSoundboardRecordings(padCount)
{
	const stored = Collections.read(SOUNDBOARD_RECORDINGS_STORAGE_KEY, []);

	if (!Array.isArray(stored))
	{
		return [];
	}

	return stored
		.map((recording) => normaliseSoundboardRecording(recording, 36))
		.filter(Boolean)
		.slice(0, 100);
}

/**
 * Store browser-local Sound Board recordings.
 *
 * @param {object[]} recordings Recordings to store.
 * @returns {boolean} True when storage succeeded.
 */
async function writeSoundboardRecordings(recordings)
{
	const controls = Array.from(document.querySelectorAll('[data-audioarchive-soundboard-recordings] button'));
	const previous = controls.map((control) => control.disabled);
	controls.forEach((control) => { control.disabled = true; });
	const success = await Collections.write(SOUNDBOARD_RECORDINGS_STORAGE_KEY, recordings);
	controls.forEach((control, index) => { control.disabled = previous[index]; });
	document.querySelector('[data-audioarchive-soundboard]')?.dispatchEvent(new CustomEvent('audioarchive:recording-save', {detail: {success}}));
	return success;
}

/**
 * Format milliseconds as MM:SS.mmm or H:MM:SS.mmm.
 *
 * @param {number} milliseconds Time in milliseconds.
 * @returns {string} Display value.
 */
function formatSoundboardRecordingTime(milliseconds)
{
	const total = Math.max(0, Math.round(Number(milliseconds) || 0));
	const hours = Math.floor(total / 3600000);
	const minutes = Math.floor((total % 3600000) / 60000);
	const seconds = Math.floor((total % 60000) / 1000);
	const millis = total % 1000;

	if (hours > 0)
	{
		return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
	}

	return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/**
 * Initialise the soundboard page.
 *
 * @returns {void}
 */
async function initialiseSoundboard()
{
	const root = document.querySelector('[data-audioarchive-soundboard]');

	if (!root)
	{
		return;
	}

	const sharedRecordingMode = root.dataset.audioarchiveSharedRecording === '1';
	const padCount = Math.max(4, Number.parseInt(root.dataset.audioarchivePadCount || '12', 10));
	const polyphonic = root.dataset.audioarchivePolyphonic !== '0';
	const samplerEnabled = root.dataset.audioarchiveSamplerEnabled !== '0';
	const recordingsEnabled = root.dataset.audioarchiveRecordingsEnabled !== '0';
	const recordSoundboardPlays = root.dataset.audioarchiveRecordSoundboardPlays !== '0';
	const streamTemplate = root.dataset.audioarchiveStreamTemplate || '';
	const routesUrl = root.dataset.audioarchiveRoutesUrl || '';
	const canonicalUrl = root.dataset.audioarchiveCanonicalUrl || window.location.href.split('#')[0];
	const status = root.querySelector('[data-audioarchive-soundboard-status]');
	const playCountUrl = root.dataset.audioarchivePlayCountUrl || '';
	const tokenName = root.dataset.audioarchiveTokenName || '';
	const interactionUrl = root.dataset.audioarchiveInteractionUrl || '';
	const interactionToken = root.dataset.audioarchiveInteractionToken || '';
	const pads = Array.from(root.querySelectorAll('[data-audioarchive-soundboard-pad]'));
	const sharedPanel = root.querySelector('[data-audioarchive-soundboard-shared]');
	const padModeButton = root.querySelector('[data-audioarchive-soundboard-mode-pad]');
	const samplerModeButton = root.querySelector('[data-audioarchive-soundboard-mode-sampler]');
	const samplerPanel = root.querySelector('[data-audioarchive-soundboard-sampler]');
	const samplerDescription = root.querySelector('[data-audioarchive-soundboard-sampler-description]');
	const midiEnableButton = root.querySelector('[data-audioarchive-soundboard-midi-enable]');
	const midiEnableLabel = root.querySelector('[data-audioarchive-soundboard-midi-enable-label]');
	const midiStatus = root.querySelector('[data-audioarchive-soundboard-midi-status]');
	const keyboardToggle = root.querySelector('[data-audioarchive-soundboard-keyboard-toggle]');
	const keyboardToggleLabel = root.querySelector('[data-audioarchive-soundboard-keyboard-toggle-label]');
	const polyphonyToggle = root.querySelector('[data-audioarchive-soundboard-polyphony]');
	const keyboard = root.querySelector('[data-audioarchive-soundboard-keyboard]');
	const octaveLabel = root.querySelector('[data-audioarchive-soundboard-octave-label]');
	const pianoKeys = Array.from(root.querySelectorAll('[data-audioarchive-soundboard-piano-key]'));
	const recordingsRoot = root.querySelector('[data-audioarchive-soundboard-recordings]');
	const recordingNewButton = recordingsRoot?.querySelector('[data-audioarchive-recording-new]');
	const recordingRecordButton = recordingsRoot?.querySelector('[data-audioarchive-recording-record]');
	const recordingClock = recordingsRoot?.querySelector('[data-audioarchive-recording-clock]');
	const recordingEditor = recordingsRoot?.querySelector('[data-audioarchive-recording-editor]');
	const recordingTitle = recordingsRoot?.querySelector('[data-audioarchive-recording-title]');
	const recordingMeta = recordingsRoot?.querySelector('[data-audioarchive-recording-meta]');
	const recordingPlayButton = recordingsRoot?.querySelector('[data-audioarchive-recording-play]');
	const recordingOverdubButton = recordingsRoot?.querySelector('[data-audioarchive-recording-overdub]');
	const recordingUndoButton = recordingsRoot?.querySelector('[data-audioarchive-recording-undo]');
	const recordingRenameButton = recordingsRoot?.querySelector('[data-audioarchive-recording-rename]');
	const recordingExportButton = recordingsRoot?.querySelector('[data-audioarchive-recording-export]');
	const recordingZoomOutButton = recordingsRoot?.querySelector('[data-audioarchive-recording-zoom-out]');
	const recordingZoomInButton = recordingsRoot?.querySelector('[data-audioarchive-recording-zoom-in]');
	const recordingRollViewport = recordingsRoot?.querySelector('[data-audioarchive-recording-roll-viewport]');
	const recordingRoll = recordingsRoot?.querySelector('[data-audioarchive-recording-roll]');
	const recordingList = recordingsRoot?.querySelector('[data-audioarchive-recording-list]');
	const recordingImportButton = recordingsRoot?.querySelector('[data-audioarchive-recording-import]');
	const recordingFileInput = recordingsRoot?.querySelector('[data-audioarchive-recording-file]');
	const recordingStatus = recordingsRoot?.querySelector('[data-audioarchive-recording-status]');
	const recorderDisclosure = recordingsRoot?.closest('details');
	if (recorderDisclosure)
	{
		const key = `com_audioarchive.recorder.open.${Collections.userId}`;
		recorderDisclosure.open = sharedRecordingMode || readSessionStorage(key, true) !== false;
		if (!sharedRecordingMode) recorderDisclosure.addEventListener('toggle', () => writeSessionStorage(key, recorderDisclosure.open));
	}
	const storedBoard = readBoard();
	let board = sharedRecordingMode ? [] : storedBoard.slice(0, padCount);

	// A smaller menu must not truncate the account's saved board on page load.
	let temporarySharedBoard = false;
	const detailRoutes = new Map();
	const normalizationGains = new Map();
	const preloadMetadata = new Map();
	let preloadSignature = '';
	const unavailableDetailIds = new Set();
	const pendingDetailRequests = new Map();
	const countedClipIds = new Set();
	const activeVoices = new Set();
	const voicesByPad = new Map();
	const activeSamplerVoices = new Set();
	const samplerVoicesByPad = new Map();
	const samplerBuffers = new Map();
	const decodedSamplerBuffers = new Map();
	let audioContext = null;
	let midiAccess = null;
	let selectedSamplerIndex = -1;
	let selectedSamplerClipId = 0;
	let samplerBaseNote = SAMPLER_ROOT_MIDI_NOTE;
	let keyboardVisible = false;
	let soundboardPolyphonic = polyphonic && readStorage(SAMPLER_POLYPHONY_STORAGE_KEY, true) !== false;
	let samplerSelectionGeneration = 0;
	let samplerMode = false;
	const samplerAudioSessionOwner = Object.create(null);
	let recordings = sharedRecordingMode ? [normaliseSoundboardRecording(Collections.sharedRecording?.recording, 36)].filter(Boolean) : (recordingsEnabled ? readSoundboardRecordings(padCount) : []);
	let selectedRecordingId = sharedRecordingMode ? (recordings[0]?.id || '') : '';
    let recordingSaving = false;
	let recordingSession = null;
	let recordingTimerFrame = 0;
	let recordingPlayback = null;
	let recordingPlaybackFrame = 0;
	let recordingZoom = 1;
    let recordingFitId = null;
    let recordingAutoFit = true;
    const recordingFitButton = recordingsRoot?.querySelector('[data-audioarchive-recording-fit]');
    const recordingStartButton = recordingsRoot?.querySelector('[data-audioarchive-recording-start]');
	let recordingUndo = null;
	let recordingLiveRenderAt = 0;
	let recordingEdit = null;
	let recordingSeekPosition = 0;
	let auditionGeneration = 0;
	const recordingActiveNotes = new Map();

	const setRecordingTransportState = (button, active, startIcon, stopIcon) =>
	{
		if (!button)
		{
			return;
		}

		const icon = button.querySelector('[data-audioarchive-transport-icon]');
		const label = button.querySelector('[data-audioarchive-transport-label]');

		if (icon)
		{
			icon.textContent = active ? stopIcon : startIcon;
		}

		if (label)
		{
			label.textContent = active
				? (button.dataset.stopLabel || '')
				: (button.dataset.startLabel || '');
		}

        button.title = active ? button.dataset.stopLabel : button.dataset.startLabel;
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-pressed', String(active));
		button.classList.toggle('is-active', active);
	};

	const syncRecordingTransport = () =>
	{
        if (recordingStartButton) recordingStartButton.disabled = recordingSaving || Boolean(recordingSession || recordingPlayback?.overdub || recordingEdit?.busy) || !getSelectedRecording();
		const freshRecording = Boolean(recordingSession && !recordingSession.overdub);
		const overdubActive = Boolean(recordingPlayback?.overdub);
		const normalPlayback = Boolean(recordingPlayback && !recordingPlayback.overdub);
        if (recordingNewButton) recordingNewButton.disabled = recordingSaving || Boolean(recordingSession || recordingPlayback || recordingEdit?.draft);
        const hint = recordingsRoot?.querySelector('[data-recording-overdub-hint]');
        if (hint) hint.hidden = sharedRecordingMode || !getSelectedRecording()?.events.some(event => event.type === 'pad' || event.type === 'note');

		setRecordingTransportState(recordingRecordButton, freshRecording || overdubActive, '●', '■');
		setRecordingTransportState(recordingPlayButton, normalPlayback, '▶', '■');
		setRecordingTransportState(recordingOverdubButton, overdubActive, '●', '■');

		if (recordingRecordButton)
		{
			recordingRecordButton.disabled = recordingSaving || normalPlayback || Boolean(recordingEdit?.draft) || !getSelectedRecording();
		}

		if (recordingPlayButton)
		{
			recordingPlayButton.disabled = recordingSaving || freshRecording || overdubActive || Boolean(recordingEdit?.busy) || !getSelectedRecording()?.events.some(event => event.type === 'pad' || event.type === 'note');
		}

		if (recordingOverdubButton)
		{
			recordingOverdubButton.disabled = freshRecording || normalPlayback || Boolean(recordingEdit?.draft) || !getSelectedRecording();
		}
	};
	const activeComputerRecordingNotes = new Map();

	const fragmentParameters = new URLSearchParams(window.location.hash.replace(/^#/, ''));
	const fragment = fragmentParameters.get('board');

	if (!sharedRecordingMode && (fragment || Collections.shared?.kind === 'soundboard'))
	{
		const imported = Collections.shared?.kind === 'soundboard' ? Collections.shared.items : decodeBoard(fragment);

		if (imported)
		{
			board = normaliseBoard(imported, padCount);
			temporarySharedBoard = true;
		}
		else if (status)
		{
			status.textContent = root.dataset.audioarchiveLabelInvalid;
		}
	}

	const queryParameters = new URLSearchParams(window.location.search);
	const requestedMode = Number.parseInt(queryParameters.get('mode') || fragmentParameters.get('mode') || '0', 10);
	const requestedOctave = Number.parseInt(queryParameters.get('octave') || fragmentParameters.get('octave') || '', 10);
	const requestedPad = Number.parseInt(queryParameters.get('pad') || fragmentParameters.get('pad') || '', 10);
	const requestedPolyphonyValue = queryParameters.get('polyphony') ?? fragmentParameters.get('polyphony');
	const requestedPolyphony = requestedPolyphonyValue === null
		? null
		: !['0', 'false', 'off', 'no'].includes(String(requestedPolyphonyValue).trim().toLowerCase());

	if (polyphonic && requestedPolyphony !== null)
	{
		soundboardPolyphonic = requestedPolyphony;
	}

	if (Number.isInteger(requestedOctave))
	{
		const requestedBaseNote = (requestedOctave + 1) * 12;

		if (requestedBaseNote >= SAMPLER_MIN_BASE_NOTE && requestedBaseNote <= SAMPLER_MAX_BASE_NOTE)
		{
			samplerBaseNote = requestedBaseNote;
		}
	}

	const setTemporarySharedBoard = (enabled) =>
	{
		temporarySharedBoard = enabled;
		root.classList.toggle('is-shared-board', enabled);

		if (sharedPanel)
		{
			sharedPanel.hidden = !enabled;
		}
	};

	const leaveSharedUrl = () =>
	{
		const url = new URL(window.location.href);
		url.hash = '';
		url.searchParams.delete('aa_share');
		window.history.replaceState(window.history.state, '', url.toString());
	};

	const saveCurrentBoard = async () =>
	{
		if (recordingPlayback !== null || temporarySharedBoard)
		{
			return true;
		}
		// A menu exposing fewer pads must not erase saved pads beyond its visible range.
		const saved = readBoard();
		if (board.length > 0 && saved.length > padCount && board.length <= padCount)
		{
			while (board.length < padCount)
			{
				board.push(null);
			}
			board.push(...saved.slice(padCount));
		}
		return await Collections.write(BOARD_STORAGE_KEY, board);
	};

	const getRecordingElapsed = () =>
	{
		return recordingSession ? Math.max(0, performance.now() - recordingSession.startedAt) : 0;
	};

	const getLiveRecordingPreview = () =>
	{
		if (!recordingSession)
		{
			return null;
		}

		const elapsed = Math.min(SOUNDBOARD_RECORDING_MAX_DURATION_MS, Math.round(getRecordingElapsed()));
		const activeEvents = new Set();

		recordingActiveNotes.forEach((events) =>
		{
			events.forEach((event) => activeEvents.add(event));
		});

		const liveEvents = recordingSession.events.map((event) =>
		{
			if (event.type === 'note' && activeEvents.has(event))
			{
				return {
					...event,
					duration: Math.max(40, elapsed - event.t),
				};
			}

			return {...event};
		});

		if (recordingSession.overdub)
		{
			const target = recordings.find((recording) => recording.id === recordingSession.targetRecordingId) || null;

			if (!target)
			{
				return null;
			}

			return {
				...target,
				layerBoards: {...(target.layerBoards || {}), [recordingSession.layer]: recordingSession.board},
				durationMs: Math.max(target.durationMs, elapsed),
				events: [...target.events.map((event) => ({...event})), ...liveEvents]
					.sort((a, b) => a.t - b.t),
			};
		}

		return {
			id: recordingSession.id,
			format: SOUNDBOARD_RECORDING_FORMAT,
			version: SOUNDBOARD_RECORDING_VERSION,
			name: root.dataset.audioarchiveLabelRecording || 'Recording',
			created: recordingSession.created,
			durationMs: elapsed,
			board: recordingSession.board,
			initialState: recordingSession.initialState,
			events: liveEvents,
		};
	};

	const renderLiveRecordingPreview = () =>
	{
		const preview = getLiveRecordingPreview();

		if (!preview)
		{
			return;
		}

		if (recordingEditor)
		{
			recordingEditor.hidden = false;
		}

		if (recordingTitle)
		{
			recordingTitle.textContent = preview.name;
		}

		if (recordingMeta)
		{
			recordingMeta.textContent = `${formatSoundboardRecordingTime(preview.durationMs)} · ${formatSoundboardLabel(root.dataset.audioarchiveLabelRecordingEvents || '%d events', preview.events.length)}`;
		}

		renderRecordingRoll(preview);
		updateRecordingPlayhead(preview.durationMs);
	};

	const setRecordingMutationDisabled = (disabled) =>
	{
		[
			'[data-audioarchive-soundboard-remove]',
			'[data-audioarchive-soundboard-clear]',
			'[data-audioarchive-soundboard-import]',
			'[data-audioarchive-soundboard-shared-add]',
			'[data-audioarchive-soundboard-shared-replace]',
		].forEach((selector) =>
		{
			root.querySelectorAll(selector).forEach((control) =>
			{
				if ('disabled' in control)
				{
					control.disabled = disabled;
				}
			});
		});

		if (recordingImportButton && 'disabled' in recordingImportButton)
		{
			recordingImportButton.disabled = disabled;
		}
	};

	const updateRecordingClock = (frameTime = performance.now()) =>
	{
		if (!recordingClock)
		{
			return;
		}

		const elapsed = getRecordingElapsed();
		recordingClock.textContent = formatSoundboardRecordingTime(elapsed);

		if (recordingSession && frameTime - recordingLiveRenderAt >= 50)
		{
			recordingLiveRenderAt = frameTime;
			renderLiveRecordingPreview();
		}

		if (recordingSession && elapsed >= SOUNDBOARD_RECORDING_MAX_DURATION_MS)
		{
			stopSoundboardRecording();
			return;
		}

		if (recordingSession)
		{
			recordingTimerFrame = window.requestAnimationFrame(updateRecordingClock);
		}
	};

	const recordPerformanceEvent = (event) =>
	{
		if (!recordingSession || (recordingPlayback && !recordingSession.overdub))
		{
			return null;
		}

		const recorded = {
			t: Math.round(getRecordingElapsed()),
			...(recordingSession.layer > 0 ? {layer: recordingSession.layer} : {}),
			...event,
		};

		if (recordingSession.events.length >= SOUNDBOARD_RECORDING_MAX_EVENTS)
		{
			return null;
		}

		recordingSession.events.push(recorded);
		return recorded;
	};

	const recordPerformanceNoteOn = (midiNote, velocity, pad, source) =>
	{
		const event = recordPerformanceEvent({
			type: 'note',
			pad,
			note: Math.max(0, Math.min(127, Math.round(midiNote))),
			velocity: Math.max(1, Math.min(127, Math.round(velocity))),
			duration: 120,
			source: String(source || '').slice(0, 32),
		});

		if (!event)
		{
			return;
		}

		const key = `${event.source}:${event.note}`;

		if (!recordingActiveNotes.has(key))
		{
			recordingActiveNotes.set(key, []);
		}

		recordingActiveNotes.get(key).push(event);
	};

	const recordPerformanceNoteOff = (midiNote, source) =>
	{
		if (!recordingSession)
		{
			return;
		}

		const note = Math.max(0, Math.min(127, Math.round(midiNote)));
		const key = `${String(source || '').slice(0, 32)}:${note}`;
		const pending = recordingActiveNotes.get(key);

		if (!pending || pending.length === 0)
		{
			return;
		}

		const event = pending.shift();
		event.duration = Math.max(40, Math.round(getRecordingElapsed() - event.t));

		if (pending.length === 0)
		{
			recordingActiveNotes.delete(key);
		}
	};

	const finishRecordingNotes = (durationMs) =>
	{
		recordingActiveNotes.forEach((events) =>
		{
			events.forEach((event) =>
			{
				event.duration = Math.max(40, Math.round(durationMs - event.t));
			});
		});
		recordingActiveNotes.clear();
		activeComputerRecordingNotes.clear();
	};

	const startSoundboardRecording = () =>
	{
		if (!recordingsEnabled || recordingSession || recordingSaving || sharedRecordingMode || !getSelectedRecording())
		{
			return;
		}

		if (recordingPlayback)
		{
			stopSoundboardRecordingPlayback(false);
		}

		stopAllVoices();
		recordingActiveNotes.clear();
		activeComputerRecordingNotes.clear();
		recordingSession = {
			id: getSelectedRecording().id,
            name: getSelectedRecording().name,
			startedAt: performance.now(),
			created: new Date().toISOString(),
			board: normaliseBoard(board, padCount),
			initialState:
			{
				mode: samplerMode ? 'chromatic' : 'pad',
				polyphony: soundboardPolyphonic,
				octave: Math.floor(samplerBaseNote / 12) - 1,
				pad: samplerMode ? selectedSamplerIndex : -1,
			},
			events: [],
		};
		renderSoundboardRecordings();

		syncRecordingTransport();

		if (recordingUndoButton)
		{
			recordingUndoButton.disabled = true;
		}

		setRecordingMutationDisabled(true);
		recordingsRoot?.classList.add('is-recording');

		if (recordingClock)
		{
			recordingClock.textContent = '00:00.000';
		}

		if (recordingTimerFrame)
		{
			window.cancelAnimationFrame(recordingTimerFrame);
		}

		recordingTimerFrame = window.requestAnimationFrame(updateRecordingClock);
	};

	const stopSoundboardRecording = async () =>
	{
		if (!recordingSession)
		{
			return;
		}

		const durationMs = Math.min(
			SOUNDBOARD_RECORDING_MAX_DURATION_MS,
			Math.max(0, Math.round(getRecordingElapsed()))
		);
		finishRecordingNotes(durationMs);

		const session = recordingSession;
        recordingSaving = true;
		recordingSession = null;
		if (session.overdub) stopSoundboardRecordingPlayback(false);

		if (recordingTimerFrame)
		{
			window.cancelAnimationFrame(recordingTimerFrame);
			recordingTimerFrame = 0;
		}

		if (session.overdub)
		{
			const target = recordings.find((recording) => recording.id === session.targetRecordingId) || null;

			if (target)
			{
				const previousEvents = target.events.map((event) => ({...event}));
				const previousDurationMs = target.durationMs;
				const availableEventSlots = Math.max(0, SOUNDBOARD_RECORDING_MAX_EVENTS - target.events.length);
				const overdubEvents = session.events.slice(0, availableEventSlots).map((event) => ({...event}));
				const mergedEvents = [...target.events.map((event) => ({...event})), ...overdubEvents]
					.sort((a, b) => a.t - b.t);
				const previousLayerBoards = {...(target.layerBoards || {})};
				target.layerBoards = {...previousLayerBoards, [session.layer]: session.board};
				target.events = mergedEvents;
				target.durationMs = Math.max(target.durationMs, durationMs);

				if (await writeSoundboardRecordings(recordings))
				{
					recordingUndo = {
						recordingId: target.id,
						events: previousEvents,
						layerBoards: previousLayerBoards,
						durationMs: previousDurationMs,
					};
					selectedRecordingId = target.id;

					if (recordingStatus)
					{
						recordingStatus.textContent = formatSoundboardLabel(
							root.dataset.audioarchiveLabelRecordingOverdubSaved || 'Overdub saved: %s',
							target.name
						);
					}
				}
				else
				{
					target.layerBoards = previousLayerBoards;
					target.events = previousEvents;
					target.durationMs = previousDurationMs;

					if (recordingStatus)
					{
						recordingStatus.textContent = root.dataset.audioarchiveLabelRecordingStorageError || '';
					}
				}
			}

			if (recordingPlayback)
			{
				stopSoundboardRecordingPlayback(false);
			}
		}
		else
		{
			const defaultName = formatSoundboardLabel(
				root.dataset.audioarchiveLabelRecordingDefaultName || 'Recording %d',
				recordings.length + 1
			);
			const recording = normaliseSoundboardRecording(
				{
					id: session.id,
					format: SOUNDBOARD_RECORDING_FORMAT,
					version: SOUNDBOARD_RECORDING_VERSION,
					name: session.name || defaultName,
					created: session.created,
					durationMs,
					board: session.board,
					initialState: session.initialState,
					events: session.events,
				},
				padCount
			);

			if (recording)
			{
				recordings = [recording, ...recordings.filter((item) => item.id !== recording.id)].slice(0, 100);

				if (await writeSoundboardRecordings(recordings))
				{
					selectedRecordingId = recording.id;

					if (recordingStatus)
					{
						recordingStatus.textContent = formatSoundboardLabel(
							root.dataset.audioarchiveLabelRecordingSaved || 'Recording saved: %s',
							recording.name
						);
					}
				}
				else if (recordingStatus)
				{
					recordingStatus.textContent = root.dataset.audioarchiveLabelRecordingStorageError || '';
				}
			}
		}

        recordingSaving = false;
		syncRecordingTransport();
		setRecordingMutationDisabled(false);
		recordingsRoot?.classList.remove('is-recording');

		if (recordingClock)
		{
			recordingClock.textContent = formatSoundboardRecordingTime(durationMs);
		}

		renderSoundboardRecordings();
	};

	const undoSoundboardOverdub = async () =>
	{
		if (!recordingUndo || recordingSession || recordingPlayback)
		{
			return;
		}

		const target = recordings.find((recording) => recording.id === recordingUndo.recordingId) || null;

		if (!target)
		{
			recordingUndo = null;
			renderSoundboardRecordings();
			return;
		}

		const undo = recordingUndo;
		const currentLayerBoards = target.layerBoards;
		target.layerBoards = undo.layerBoards || {};
		const currentEvents = target.events;
		const currentDurationMs = target.durationMs;
		target.events = undo.events.map((event) => ({...event}));
		target.durationMs = undo.durationMs;

		if (!await writeSoundboardRecordings(recordings))
		{
			target.layerBoards = currentLayerBoards;
			target.events = currentEvents;
			target.durationMs = currentDurationMs;

			if (recordingStatus)
			{
				recordingStatus.textContent = root.dataset.audioarchiveLabelRecordingStorageError || '';
			}

			return;
		}

		recordingUndo = null;

		if (recordingStatus)
		{
			recordingStatus.textContent = formatSoundboardLabel(
				root.dataset.audioarchiveLabelRecordingUndoDone || 'Overdub undone: %s',
				target.name
			);
		}

		renderSoundboardRecordings();
	};

	const applyDetailRoutes = () =>
	{
		pads.forEach((pad, index) =>
		{
			const entry = board[index] || null;
			const detail = pad.querySelector('[data-audioarchive-soundboard-detail]');
			const route = entry ? detailRoutes.get(entry.id) || '' : '';

			if (detail)
			{
				detail.hidden = route === '';
				detail.href = route !== '' ? route : '#';
			}
		});
	};

	/** @brief Share bounded, retryable metadata requests across render and playback. */
	const ensureClipMetadata = async (requestedIds) =>
	{
		const ids = [...new Set(requestedIds)].filter((id) => Number.isInteger(id) && id > 0);
		const missing = ids.filter((id) => !normalizationGains.has(id) && !pendingDetailRequests.has(id));
		if (missing.length)
		{
			const request = (async () =>
			{
				for (let attempt = 0; attempt < 3; attempt++)
				{
					const controller = new AbortController();
					const timeout = window.setTimeout(() => controller.abort(), 10000);
					try
					{
						if (!routesUrl) throw new Error('Clip metadata endpoint unavailable');
						const response = await fetch(new URL(routesUrl, window.location.href), {
							method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
							headers: {'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'},
							body: new URLSearchParams({ids: missing.join(',')}).toString(),
						});
						if (!response.ok) throw new Error('Clip metadata request failed');
						const payload = await response.json();
						if (payload?.success !== true || !payload.items || !payload.routes) throw new Error('Invalid clip metadata response');
						missing.forEach((id) =>
						{
							const item = payload.items[String(id)];
							if (item && Number(item.id) === id && Number.isFinite(Number(item.normalization_gain)))
							{
								normalizationGains.set(id, validGain(item.normalization_gain));
								preloadMetadata.set(id, item);
								unavailableDetailIds.delete(id);
							}
							const route = payload.routes[String(id)];
							if (typeof route === 'string' && route.trim()) detailRoutes.set(id, route.trim());
						});
						return;
					}
					catch (error)
					{
						if (attempt === 2) throw error;
						await new Promise((resolve) => window.setTimeout(resolve, 300 * (attempt + 1)));
					}
					finally
					{
						window.clearTimeout(timeout);
					}
				}
			})();
			missing.forEach((id) => pendingDetailRequests.set(id, request));
			const cleanup = () =>
			{
				missing.forEach((id) => pendingDetailRequests.delete(id));
				applyDetailRoutes();
			};
			request.then(cleanup, cleanup);
		}
		await Promise.all(ids.map((id) => pendingDetailRequests.get(id)));
		if (ids.some((id) => !normalizationGains.has(id))) throw new Error('Clip metadata unavailable');
	};

	const resolveDetailRoutes = async () =>
	{
		try
		{
			await ensureClipMetadata(board.filter(Boolean).map((entry) => entry.id));
			if (boardPreloader)
			{
				const items = [...new Map(board.filter(Boolean).map(entry => [entry.id, entry])).values()];
				const signature = items.map(entry => entry.id).join(',');
				if (signature !== preloadSignature)
				{
					preloadSignature = signature;
					void boardPreloader.prepare(items, preloadMetadata);
				}
			}
		}
		catch (error)
		{
			// A later render or play retries; transient failures never become permanent absence.
		}
		applyDetailRoutes();
	};

	const recordInteraction = (eventType, clipId = 0, playDetails = {}) =>
	{
		if (interactionUrl === '' || interactionToken === '')
		{
			return;
		}

		const body = new URLSearchParams();
		body.set('event_type', eventType);
		body.set(interactionToken, '1');

		if (clipId > 0)
		{
			body.set('clip_id', String(clipId));
		}

		if (eventType === 'audioarchive.soundboard.play')
		{
			const playSource = String(playDetails.source || '').trim();
			const midiNote = Number.parseInt(String(playDetails.midiNote ?? ''), 10);
			const midiVelocity = Number.parseInt(String(playDetails.midiVelocity ?? ''), 10);

			if (playSource !== '')
			{
				body.set('play_source', playSource);
			}

			if (Number.isInteger(midiNote))
			{
				body.set('midi_note', String(midiNote));
			}

			if (Number.isInteger(midiVelocity))
			{
				body.set('midi_velocity', String(midiVelocity));
			}
		}

		fetch(interactionUrl,
			{
				method: 'POST',
				headers:
				{
					'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
					'X-Requested-With': 'XMLHttpRequest',
				},
				body: body.toString(),
				credentials: 'same-origin',
				keepalive: true,
			}
		).catch(() =>
		{
			// Optional analytics must never interrupt the Sound Board.
		});
	};

	const render = () =>
	{
		pads.forEach((pad, index) =>
		{
			const entry = board[index] || null;
			const title = pad.querySelector('[data-audioarchive-soundboard-title]');
			pad.classList.toggle('is-empty', !entry);
			pad.classList.remove('is-preloading');
			pad.setAttribute('aria-busy', 'false');
			title.textContent = entry ? entry.title : root.dataset.audioarchiveLabelEmpty;
			updatePadPlayingState(index);
		});

		syncSamplerSelection();

		if (samplerMode && selectedSamplerIndex < 0)
		{
			const firstOccupiedPad = board.findIndex((entry) => Boolean(entry));

			if (firstOccupiedPad >= 0)
			{
				void selectSamplerPad(firstOccupiedPad, false, false);
			}
		}

		applyDetailRoutes();
		void resolveDetailRoutes();
	};

	const recordPlay = (clipId) =>
	{
		const id = Number.parseInt(String(clipId || ''), 10);

		if (!Number.isInteger(id) || id <= 0 || playCountUrl === '' || tokenName === '' || countedClipIds.has(id))
		{
			return;
		}

		countedClipIds.add(id);
		const body = new URLSearchParams();
		body.set('id', String(id));
		body.set(tokenName, '1');

		fetch(playCountUrl,
			{
				method: 'POST',
				headers:
				{
					'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
					'X-Requested-With': 'XMLHttpRequest',
				},
				body: body.toString(),
				credentials: 'same-origin',
				keepalive: true,
			}
		).catch(() =>
		{
			// Counting is informational and must never interrupt playback.
		});
	};

	const updatePadPlayingState = (index) =>
	{
		const hasAudioVoices = Array.from(voicesByPad.get(index) || []).some((voice) => voice.dataset.audioarchivePlaySource !== 'recording');
		const hasSamplerVoices = Array.from(samplerVoicesByPad.get(index) || []).some((voice) => voice.playSource !== 'recording');
		pads[index]?.classList.toggle('is-playing', hasAudioVoices || hasSamplerVoices);
	};

	const cleanupVoice = (voice, index) =>
	{
		activeVoices.delete(voice);
		const padVoices = voicesByPad.get(index);

		if (padVoices)
		{
			padVoices.delete(voice);

			if (padVoices.size === 0)
			{
				voicesByPad.delete(index);
			}
		}

		releaseNormalization(voice);
		voice.removeAttribute('src');
		voice.load();
		updatePadPlayingState(index);
	};

	const cleanupSamplerVoice = (voice) =>
	{
		activeSamplerVoices.delete(voice);
		voice.releasePreload?.();
		voice.releasePreload = null;
		const padVoices = samplerVoicesByPad.get(voice.index);

		if (padVoices)
		{
			padVoices.delete(voice);

			if (padVoices.size === 0)
			{
				samplerVoicesByPad.delete(voice.index);
			}
		}

		try
		{
			voice.sourceNode.disconnect();
			voice.gainNode.disconnect();
			voice.normalizationNode?.disconnect();
		}
		catch (error)
		{
			// A voice that already ended may already be disconnected.
		}

		updatePadPlayingState(voice.index);
	};

	const stopSamplerVoice = (voice) =>
	{
		try
		{
			voice.sourceNode.stop();
		}
		catch (error)
		{
			// Stopping an already-ended source is harmless.
		}

		cleanupSamplerVoice(voice);
	};

	const stopAllSamplerVoices = () =>
	{
		Array.from(activeSamplerVoices).forEach((voice) => stopSamplerVoice(voice));
		activeSamplerVoices.clear();
		samplerVoicesByPad.clear();
	};

	const stopRecordingVoices = (layer = null) =>
	{
		Array.from(activeVoices).forEach((voice) =>
		{
			const voiceLayer = Number.parseInt(voice.dataset.audioarchiveRecordingLayer || '0', 10);

			if (
				voice.dataset.audioarchivePlaySource === 'recording'
				&& (layer === null || voiceLayer === layer)
			)
			{
				voice.pause();
				const index = Number.parseInt(voice.dataset.audioarchivePadIndex || '-1', 10);

				if (index >= 0)
				{
					cleanupVoice(voice, index);
				}
			}
		});

		Array.from(activeSamplerVoices).forEach((voice) =>
		{
			if (
				voice.playSource === 'recording'
				&& (layer === null || voice.recordingLayer === layer)
			)
			{
				stopSamplerVoice(voice);
			}
		});
	};

	const stopLiveVoices = () =>
	{
		Array.from(activeVoices).forEach((voice) =>
		{
			if (voice.dataset.audioarchivePlaySource !== 'recording')
			{
				voice.pause();
				const index = Number.parseInt(voice.dataset.audioarchivePadIndex || '-1', 10);

				if (index >= 0)
				{
					cleanupVoice(voice, index);
				}
			}
		});

		Array.from(activeSamplerVoices).forEach((voice) =>
		{
			if (voice.playSource !== 'recording')
			{
				stopSamplerVoice(voice);
			}
		});
	};

	const stopPadVoices = (index) =>
	{
		Array.from(voicesByPad.get(index) || []).forEach((voice) =>
		{
			voice.pause();
			cleanupVoice(voice, index);
		});

		Array.from(samplerVoicesByPad.get(index) || []).forEach((voice) => stopSamplerVoice(voice));
	};

	const stopAllVoices = () =>
	{
		Array.from(activeVoices).forEach((voice) =>
		{
			voice.pause();
			const index = Number.parseInt(voice.dataset.audioarchivePadIndex || '-1', 10);

			if (index >= 0)
			{
				cleanupVoice(voice, index);
			}
		});

		Array.from(activeSamplerVoices).forEach((voice) => stopSamplerVoice(voice));
		activeVoices.clear();
		voicesByPad.clear();
		activeSamplerVoices.clear();
		samplerVoicesByPad.clear();
		pads.forEach((pad) => pad.classList.remove('is-playing'));
	};

	const setSamplerDescription = (template, title) =>
	{
		if (samplerDescription)
		{
			samplerDescription.textContent = formatSoundboardLabel(template, title);
		}
	};

	const updatePianoNotes = () =>
	{
		pianoKeys.forEach((key) =>
		{
			const offset = Number.parseInt(key.dataset.noteOffset || '0', 10);
			const midiNote = samplerBaseNote + offset;
			const noteName = getMidiNoteName(midiNote);
			const computerKey = key.dataset.computerKey || '';
			const noteLabel = key.querySelector('[data-audioarchive-soundboard-piano-note]');
			key.dataset.midiNote = String(midiNote);
			key.setAttribute('aria-label', computerKey === '' ? noteName : `${noteName} (${computerKey})`);

			if (noteLabel)
			{
				noteLabel.textContent = noteName;
			}
		});

		if (octaveLabel)
		{
			const octave = Math.floor(samplerBaseNote / 12) - 1;
			octaveLabel.textContent = formatSoundboardLabel(root.dataset.audioarchiveLabelKeyboardOctave, octave);
		}
	};

	const setKeyboardVisible = (visible) =>
	{
		keyboardVisible = visible && samplerMode && selectedSamplerIndex >= 0;

		if (keyboard)
		{
			keyboard.hidden = !keyboardVisible;
		}

		if (keyboardToggle)
		{
			keyboardToggle.setAttribute('aria-expanded', keyboardVisible ? 'true' : 'false');
		}

		if (keyboardToggleLabel)
		{
			keyboardToggleLabel.textContent = keyboardVisible
				? root.dataset.audioarchiveLabelKeyboardHide
				: root.dataset.audioarchiveLabelKeyboardShow;
		}

		if (!keyboardVisible)
		{
			pianoKeys.forEach((key) => key.classList.remove('is-pressed'));
		}
	};

	const syncSamplerSelection = () =>
	{
		const entry = samplerMode && selectedSamplerIndex >= 0 ? board[selectedSamplerIndex] || null : null;

		if (!entry || entry.id !== selectedSamplerClipId)
		{
			selectedSamplerIndex = -1;
			selectedSamplerClipId = 0;
			samplerSelectionGeneration++;
			setKeyboardVisible(false);

			if (samplerPanel)
			{
				samplerPanel.hidden = true;
			}

			setSamplerDescription(root.dataset.audioarchiveLabelSamplerPrompt, '');
		}
		else if (samplerPanel)
		{
			samplerPanel.hidden = false;
		}

		pads.forEach((pad, index) =>
		{
			const selected = samplerMode && index === selectedSamplerIndex;
			const trigger = pad.querySelector('[data-audioarchive-soundboard-trigger]');
			pad.classList.toggle('is-sampler-selected', selected);

			if (trigger)
			{
				trigger.setAttribute(
					'aria-label',
					formatSoundboardLabel(
						samplerMode
							? root.dataset.audioarchiveLabelSamplerSelectPad
							: root.dataset.audioarchiveLabelPlayPad,
						index + 1
					)
				);

				if (samplerMode)
				{
					trigger.setAttribute('aria-pressed', selected ? 'true' : 'false');
				}
				else
				{
					trigger.removeAttribute('aria-pressed');
				}
			}
		});

		root.classList.toggle('is-sampler-mode', samplerMode);
		padModeButton?.classList.toggle('is-active', !samplerMode);
		padModeButton?.setAttribute('aria-pressed', samplerMode ? 'false' : 'true');
		samplerModeButton?.classList.toggle('is-active', samplerMode);
		samplerModeButton?.setAttribute('aria-pressed', samplerMode ? 'true' : 'false');
	};

	const createAudioContext = () =>
	{
		const AudioContextClass = window.AudioContext || window.webkitAudioContext;

		if (!AudioContextClass)
		{
			throw new Error('Web Audio is unavailable');
		}

		if (!audioContext)
		{
			audioContext = new AudioContextClass();
		}

		return audioContext;
	};

	const boardPreloader = root.dataset.audioarchivePreload === '1' ? new BoardPreloader({
		context: createAudioContext,
		url: (id) => streamTemplate.replace('987654321', String(id)),
		loading: (id, loading) =>
		{
			pads.forEach((pad, index) =>
			{
				if (board[index]?.id === id)
				{
					pad.classList.toggle('is-preloading', loading);
					pad.setAttribute('aria-busy', loading ? 'true' : 'false');
				}
			});
		},
	}) : null;
	window.addEventListener('pagehide', () =>
	{
		boardPreloader?.prepare([], preloadMetadata);
		preloadSignature = '';
	});
	window.addEventListener('pageshow', () => { void resolveDetailRoutes(); });

	const unlockSamplerAudio = () =>
	{
		try
		{
			const context = createAudioContext();

			if (context.state !== 'running')
			{
				void context.resume().catch(() => {});
			}

			const unlockBuffer = context.createBuffer(1, 1, context.sampleRate);
			const unlockSource = context.createBufferSource();
			unlockSource.buffer = unlockBuffer;
			unlockSource.connect(context.destination);
			unlockSource.addEventListener('ended', () => unlockSource.disconnect(), {once: true});
			unlockSource.start(0);
		}
		catch (error)
		{
			// The normal sampler error message handles browsers without usable Web Audio.
		}
	};

	const getAudioContext = async () =>
	{
		const context = createAudioContext();

		if (context.state !== 'running')
		{
			await context.resume();
		}

		return context;
	};

	const loadSamplerBuffer = (entry) =>
	{
		const preloaded = boardPreloader?.get(entry.id);
		if (preloaded) return Promise.resolve(preloaded);
		if (samplerBuffers.has(entry.id))
		{
			return samplerBuffers.get(entry.id);
		}

		const promise = (async () =>
		{
			const context = await getAudioContext();
			await ensureClipMetadata([entry.id]);
			const source = streamTemplate.replace('987654321', String(entry.id));
			const response = await fetch(source, {credentials: 'same-origin'});

			if (!response.ok)
			{
				throw new Error(`Unable to load sampler audio (${response.status})`);
			}

			const encodedAudio = await response.arrayBuffer();
			return new Promise((resolve, reject) =>
			{
				context.decodeAudioData(encodedAudio, resolve, reject);
			});
		})();

		samplerBuffers.set(entry.id, promise);
		promise
			.then((buffer) => decodedSamplerBuffers.set(entry.id, buffer))
			.catch(() =>
			{
				samplerBuffers.delete(entry.id);
				decodedSamplerBuffers.delete(entry.id);
			});
		return promise;
	};

	/** @brief Share iOS session ownership with any concurrently playing clip. */
	const setSamplerAudioSessionActive = (active) =>
	{
		if (active)
		{
			acquirePlaybackSession(samplerAudioSessionOwner);
		}
		else
		{
			releasePlaybackSession(samplerAudioSessionOwner);
		}
	};

	const selectSamplerPad = async (index, allowDeselect = true, shouldRecord = true) =>
	{
		if (!samplerEnabled || !samplerMode)
		{
			return;
		}

		unlockSamplerAudio();

		const entry = board[index] || null;

		if (!entry)
		{
			return;
		}

		if (selectedSamplerIndex === index && selectedSamplerClipId === entry.id)
		{
			if (allowDeselect)
			{
				selectedSamplerIndex = -1;
				selectedSamplerClipId = 0;
				samplerSelectionGeneration++;

				if (shouldRecord)
				{
					recordPerformanceEvent({type: 'select', pad: -1});
				}

				syncSamplerSelection();
			}
			else
			{
				setKeyboardVisible(true);
			}

			return;
		}

		selectedSamplerIndex = index;
		selectedSamplerClipId = entry.id;

		if (shouldRecord)
		{
			recordPerformanceEvent({type: 'select', pad: index});
		}

		const generation = ++samplerSelectionGeneration;
		syncSamplerSelection();
		setKeyboardVisible(true);
		setSamplerDescription(root.dataset.audioarchiveLabelSamplerLoading, entry.title);

		try
		{
			await loadSamplerBuffer(entry);

			if (generation === samplerSelectionGeneration && selectedSamplerClipId === entry.id)
			{
				setSamplerDescription(root.dataset.audioarchiveLabelSamplerReady, entry.title);
			}
		}
		catch (error)
		{
			if (generation === samplerSelectionGeneration && selectedSamplerClipId === entry.id)
			{
				setSamplerDescription(root.dataset.audioarchiveLabelSamplerError, entry.title);
			}
		}
	};

	const setSamplerMode = (enabled, shouldRecord = true, autoSelect = true) =>
	{
		const nextMode = samplerEnabled && Boolean(enabled);
		setSamplerAudioSessionActive(nextMode);

		if (nextMode)
		{
			unlockSamplerAudio();
		}

		if (samplerMode === nextMode)
		{
			syncSamplerSelection();
		}
		else
		{
			samplerMode = nextMode;
			selectedSamplerIndex = -1;
			selectedSamplerClipId = 0;
			samplerSelectionGeneration++;

			if (shouldRecord)
			{
				recordPerformanceEvent({type: 'mode', mode: samplerMode ? 'chromatic' : 'pad'});
			}

			syncSamplerSelection();
		}

		if (autoSelect && samplerMode && selectedSamplerIndex < 0)
		{
			const firstOccupiedPad = board.findIndex((entry) => Boolean(entry));

			if (firstOccupiedPad >= 0)
			{
				void selectSamplerPad(firstOccupiedPad, false, shouldRecord);
			}
		}
	};

	const setPianoKeyPressed = (midiNote, pressed) =>
	{
		pianoKeys.forEach((key) =>
		{
			if (Number.parseInt(key.dataset.midiNote || '-1', 10) === midiNote)
			{
				key.classList.toggle('is-pressed', pressed);
			}
		});
	};

	const startSamplerVoice = (context, buffer, entry, index, midiNote, velocity, playSource, requireSelection = true, recordingLayer = 0) =>
	{
		if (requireSelection && (selectedSamplerIndex !== index || selectedSamplerClipId !== entry.id))
		{
			return;
		}

		if (playSource === 'recording')
		{
			const recordedPolyphony = recordingPlayback?.polyphonyByLayer?.get(recordingLayer) ?? true;

			if (!recordedPolyphony)
			{
				stopRecordingVoices(recordingLayer);
			}
		}
		else if (!soundboardPolyphonic)
		{
			if (recordingPlayback)
			{
				stopLiveVoices();
			}
			else
			{
				stopAllVoices();
			}
		}

		const sourceNode = context.createBufferSource();
		const gainNode = context.createGain();
		const normalizationNode = context.createGain();
		normalizationNode.gain.value = normalizationGains.get(entry.id) || 1;
		const safeNote = Math.max(0, Math.min(127, Math.round(midiNote)));
		const safeVelocity = Math.max(1, Math.min(127, Math.round(velocity)));
		sourceNode.buffer = buffer;
		sourceNode.playbackRate.value = 2 ** ((safeNote - SAMPLER_ROOT_MIDI_NOTE) / 12);
		gainNode.gain.value = safeVelocity / 127;
		sourceNode.connect(normalizationNode);
		normalizationNode.connect(gainNode);
		gainNode.connect(context.destination);

		const voice = {sourceNode, gainNode, normalizationNode, index, playSource, recordingLayer, releasePreload: boardPreloader?.pin(entry.id)};
		activeSamplerVoices.add(voice);

		if (!samplerVoicesByPad.has(index))
		{
			samplerVoicesByPad.set(index, new Set());
		}

		samplerVoicesByPad.get(index).add(voice);
		sourceNode.addEventListener('ended', () => cleanupSamplerVoice(voice), {once: true});
		sourceNode.start();
		updatePadPlayingState(index);
		recordPlay(entry.id);

		if (recordSoundboardPlays)
		{
			recordInteraction(
				'audioarchive.soundboard.play',
				entry.id,
				{source: playSource, midiNote: safeNote, midiVelocity: safeVelocity}
			);
		}

		if (status)
		{
			status.textContent = `${root.dataset.audioarchiveLabelPlaying}: ${entry.title} (${getMidiNoteName(safeNote)})`;
		}
	};

	const playSamplerNote = (midiNote, velocity, playSource, shouldRecord = true) =>
	{
		if (!samplerEnabled || !samplerMode)
		{
			return;
		}

		setSamplerAudioSessionActive(true);
		unlockSamplerAudio();

		const index = selectedSamplerIndex;
		const entry = index >= 0 ? board[index] || null : null;

		if (!entry || entry.id !== selectedSamplerClipId || streamTemplate === '')
		{
			return;
		}

		if (shouldRecord)
		{
			recordPerformanceNoteOn(midiNote, velocity, index, playSource);
		}

		const readyBuffer = boardPreloader?.get(entry.id) || decodedSamplerBuffers.get(entry.id) || null;

		if (readyBuffer && normalizationGains.has(entry.id))
		{
			try
			{
				startSamplerVoice(createAudioContext(), readyBuffer, entry, index, midiNote, velocity, playSource);
			}
			catch (error)
			{
				setSamplerDescription(root.dataset.audioarchiveLabelSamplerError, entry.title);
			}

			return;
		}

		void (async () =>
		{
			const context = await getAudioContext();
			const buffer = await loadSamplerBuffer(entry);
			startSamplerVoice(context, buffer, entry, index, midiNote, velocity, playSource);
		})().catch(() =>
		{
			setSamplerDescription(root.dataset.audioarchiveLabelSamplerError, entry.title);
		});
	};

	const playSamplerNoteFromPad = (index, midiNote, velocity, playSource = 'recording', recordingLayer = 0) =>
	{
		if ((!samplerEnabled && playSource !== 'recording') || index < 0 || index >= (playSource === 'recording' ? 36 : padCount) || streamTemplate === '')
		{
			return;
		}

		const entry = (playSource === 'recording' ? (recordingPlayback?.layerBoards?.[recordingLayer] || recordingPlayback?.board) : board)?.[index] || null;

		if (!entry)
		{
			return;
		}

		setSamplerAudioSessionActive(true);
		unlockSamplerAudio();

		const readyBuffer = boardPreloader?.get(entry.id) || decodedSamplerBuffers.get(entry.id) || null;

		if (readyBuffer && normalizationGains.has(entry.id))
		{
			try
			{
				startSamplerVoice(
					createAudioContext(),
					readyBuffer,
					entry,
					index,
					midiNote,
					velocity,
					playSource,
					false,
					recordingLayer
				);
			}
			catch (error)
			{
				// Playback continues even if one recorded sample cannot be started.
			}

			return;
		}

		const playbackToken = recordingPlayback?.token;
		void (async () =>
		{
			const context = await getAudioContext();
			const buffer = await loadSamplerBuffer(entry);
			if (playSource === 'recording' && recordingPlayback?.token !== playbackToken) return;
			startSamplerVoice(context, buffer, entry, index, midiNote, velocity, playSource, false, recordingLayer);
		})().catch(() => {});
	};

	const shiftSamplerOctave = (direction, shouldRecord = true) =>
	{
		const nextBaseNote = Math.max(
			SAMPLER_MIN_BASE_NOTE,
			Math.min(SAMPLER_MAX_BASE_NOTE, samplerBaseNote + direction * 12)
		);

		if (nextBaseNote !== samplerBaseNote)
		{
			samplerBaseNote = nextBaseNote;

			if (shouldRecord)
			{
				recordPerformanceEvent({
					type: 'octave',
					octave: Math.floor(samplerBaseNote / 12) - 1,
				});
			}

			pianoKeys.forEach((key) => key.classList.remove('is-pressed'));
			updatePianoNotes();
		}
	};

	const updateMidiStatus = () =>
	{
		if (!midiStatus || !midiEnableButton)
		{
			return;
		}

		if (window.isSecureContext === false)
		{
			midiEnableButton.disabled = true;
			midiStatus.textContent = root.dataset.audioarchiveLabelMidiInsecure;
			return;
		}

		if (typeof navigator.requestMIDIAccess !== 'function')
		{
			midiEnableButton.disabled = true;
			midiStatus.textContent = root.dataset.audioarchiveLabelMidiUnavailable;
			return;
		}

		if (!midiAccess)
		{
			midiEnableButton.disabled = false;
			midiStatus.textContent = '';
			return;
		}

		const inputCount = Array.from(midiAccess.inputs.values()).filter((input) => input.state === 'connected').length;
		midiEnableButton.disabled = true;

		if (midiEnableLabel)
		{
			midiEnableLabel.textContent = root.dataset.audioarchiveLabelMidiEnabled;
		}

		midiStatus.textContent = inputCount === 0
			? root.dataset.audioarchiveLabelMidiNoInputs
			: formatSoundboardLabel(root.dataset.audioarchiveLabelMidiInputs, inputCount);
	};

	const handleMidiMessage = (event) =>
	{
		const data = event.data || [];
		const command = Number(data[0] || 0) & 0xf0;
		const midiNote = Number(data[1] || 0);
		const velocity = Number(data[2] || 0);

		if (command === 0x90 && velocity > 0)
		{
			setPianoKeyPressed(midiNote, true);
			void playSamplerNote(midiNote, velocity, 'midi');
		}
		else if (command === 0x80 || (command === 0x90 && velocity === 0))
		{
			setPianoKeyPressed(midiNote, false);
			recordPerformanceNoteOff(midiNote, 'midi');
		}
	};

	const bindMidiInputs = () =>
	{
		if (!midiAccess)
		{
			return;
		}

		midiAccess.inputs.forEach((input) =>
		{
			input.onmidimessage = handleMidiMessage;
		});
		updateMidiStatus();
	};

	const enableMidi = async () =>
	{
		if (window.isSecureContext === false || typeof navigator.requestMIDIAccess !== 'function')
		{
			updateMidiStatus();
			return;
		}

		try
		{
			midiAccess = await navigator.requestMIDIAccess({sysex: false});
			midiAccess.addEventListener('statechange', bindMidiInputs);
			bindMidiInputs();
		}
		catch (error)
		{
			if (midiStatus)
			{
				midiStatus.textContent = root.dataset.audioarchiveLabelMidiDenied;
			}
		}
	};

	const play = (index, playSource = 'pad', shouldRecord = true, recordingLayer = 0) =>
	{
		const entry = (playSource === 'recording' ? (recordingPlayback?.layerBoards?.[recordingLayer] || recordingPlayback?.board) : board)?.[index] || null;

		if (!entry || streamTemplate === '')
		{
			return;
		}

		if (playSource === 'recording')
		{
			const recordedPolyphony = recordingPlayback?.polyphonyByLayer?.get(recordingLayer) ?? true;

			if (!recordedPolyphony)
			{
				stopRecordingVoices(recordingLayer);
			}
		}
		else if (!soundboardPolyphonic)
		{
			if (recordingPlayback)
			{
				stopLiveVoices();
			}
			else
			{
				stopAllVoices();
			}
		}

		if (shouldRecord)
		{
			recordPerformanceEvent({type: 'pad', pad: index});
		}

		const readyBuffer = boardPreloader?.get(entry.id) || (playSource === 'recording' ? decodedSamplerBuffers.get(entry.id) : null);
		if (readyBuffer && normalizationGains.has(entry.id))
		{
			setSamplerAudioSessionActive(true);
			unlockSamplerAudio();
			const context = createAudioContext();
			if (context.state === 'running')
			{
				startSamplerVoice(context, readyBuffer, entry, index, SAMPLER_ROOT_MIDI_NOTE, 127, playSource, false, recordingLayer);
				return;
			}
			// Preserve native playback when iOS has not yet unlocked Web Audio.
		}
		const source = streamTemplate.replace('987654321', String(entry.id));
		const voice = boardPreloader?.takeStream(entry.id) || new Audio(source);
		voice.preload = 'auto';
		voice.playsInline = true;
		voice.dataset.audioarchivePadIndex = String(index);
		voice.dataset.audioarchivePlaySource = playSource;
		voice.dataset.audioarchiveRecordingLayer = String(recordingLayer);
		activeVoices.add(voice);

		if (!voicesByPad.has(index))
		{
			voicesByPad.set(index, new Set());
		}

		voicesByPad.get(index).add(voice);
		voice.addEventListener('play', () =>
		{
			updatePadPlayingState(index);
			recordPlay(entry.id);
			if (recordSoundboardPlays)
			{
				recordInteraction('audioarchive.soundboard.play', entry.id, {source: playSource});
			}

			if (status)
			{
				status.textContent = `${root.dataset.audioarchiveLabelPlaying}: ${entry.title}`;
			}
		}, {once: true});
		voice.addEventListener('ended', () => cleanupVoice(voice, index), {once: true});
		voice.addEventListener('error', () => cleanupVoice(voice, index), {once: true});

		ensureClipMetadata([entry.id]).then(() =>
		{
			if (!activeVoices.has(voice)) return;
			return prepareNormalization(voice, normalizationGains.get(entry.id));
		}).then(() =>
		{
			if (activeVoices.has(voice))
			{
				return voice.play();
			}
		}).catch(() =>
		{
			cleanupVoice(voice, index);
			if (status) status.textContent = root.dataset.audioarchiveLabelSamplerError || 'Unable to load clip. Please try again.';
		});
	};


	const getSelectedRecording = () =>
	{
		return recordingEdit?.draft || recordings.find((recording) => recording.id === selectedRecordingId) || null;
	};

	const updateRecordingPlayhead = (elapsedMs) =>
	{
		const playhead = recordingRoll?.querySelector('[data-audioarchive-recording-playhead]');

		if (!playhead)
		{
			return;
		}

		const pixelsPerSecond = 100 * recordingZoom;
		const left = 64 + (Math.max(0, elapsedMs) / 1000) * pixelsPerSecond;
		playhead.style.left = `${left}px`;

		if (recordingRollViewport && (recordingPlayback || recordingSession))
		{
			const viewportLeft = recordingRollViewport.scrollLeft;
			const viewportRight = viewportLeft + recordingRollViewport.clientWidth;

			if (left > viewportRight - 48)
			{
				recordingRollViewport.scrollLeft = Math.max(0, left - recordingRollViewport.clientWidth * 0.7);
			}
		}
	};

	const getRecordingPadColor = (pad) =>
	{
		const safePad = Math.max(0, Number.parseInt(String(pad ?? '0'), 10) || 0);
		const hue = Math.round((210 + safePad * 137.508) % 360);
		return `hsl(${hue} 68% 52%)`;
	};

	const renderRecordingRoll = (recording) =>
	{
		if (!recordingRoll)
		{
			return;
		}

		recordingRoll.replaceChildren();

		if (!recording)
		{
			return;
		}

        const viewportWidth = recordingRollViewport?.clientWidth || 640;
        const end = Math.max(1000, recording.durationMs, ...recording.events.map(event => event.t + (event.duration || 0)));
        const fittedZoom = Math.max(0.00001, Math.min(6, (viewportWidth - 80) / (end / 1000 * 100 * 1.05)));
        if (recordingFitId !== recording.id)
        {
            recordingFitId = recording.id;
            recordingAutoFit = true;
            recordingZoom = fittedZoom;
            if (recordingRollViewport) recordingRollViewport.scrollLeft = 0;
        }
        else if (recordingSession && recordingAutoFit)
        {
            recordingZoom = Math.min(recordingZoom, fittedZoom);
            if (recordingRollViewport) recordingRollViewport.scrollLeft = 0;
        }
		const noteEvents = recording.events.filter((event) => event.type === 'note');
		const padEvents = recording.events.filter((event) => event.type === 'pad');
		let usedNotes = Array.from(new Set(noteEvents.map((event) => event.note))).sort((a, b) => a - b);
		const noteRows = [];
        if (recordingEdit?.draft)
        {
            const low = Math.max(0, Math.min(...usedNotes, 60) - 12);
            const high = Math.min(127, Math.max(...usedNotes, 60) + 12);
            usedNotes = [low, high];
        }

		if (usedNotes.length > 0)
		{
			for (let note = usedNotes[usedNotes.length - 1]; note >= usedNotes[0]; note--)
			{
				noteRows.push(note);
			}
		}

		const editPads = recordingEdit?.draft ? (recording.layerBoards?.[recordingEdit.layer] || recording.board).flatMap((entry, index) => entry ? [index] : []) : [];
		const padRows = Array.from(new Set([...padEvents.map((event) => event.pad), ...editPads])).sort((a, b) => a - b);
		const rows = [
			...noteRows.map((note) => ({key: `note:${note}`, label: getMidiNoteName(note), type: 'note', value: note})),
			...padRows.map((pad) => ({key: `pad:${pad}`, label: `Pad ${pad + 1}`, type: 'pad', value: pad})),
		];

		if (recordingEdit) recordingEdit.rows = rows;

		if (rows.length === 0)
		{
			const empty = document.createElement('p');
			empty.className = 'com-audioarchive-soundboard-recording-roll-empty';
			empty.textContent = root.dataset.audioarchiveLabelRecordingEvents
				? formatSoundboardLabel(root.dataset.audioarchiveLabelRecordingEvents, 0)
				: '0 events';
			recordingRoll.appendChild(empty);
			return;
		}

		const rowHeight = 19;
		const labelWidth = 64;
		const rulerHeight = 22;
		const durationSeconds = end / 1000;
		const pixelsPerSecond = 100 * recordingZoom;
		const timelineWidth = Math.max(1, Math.ceil(durationSeconds * pixelsPerSecond * 1.05));
		const totalWidth = labelWidth + timelineWidth;
		const totalHeight = rulerHeight + rows.length * rowHeight;

		recordingRoll.style.width = `${totalWidth}px`;
		recordingRoll.style.height = `${totalHeight}px`;

		const rowIndex = new Map();

		rows.forEach((row, index) =>
		{
			rowIndex.set(row.key, index);
			const y = rulerHeight + index * rowHeight;

			const lane = document.createElement('div');
			lane.className = 'com-audioarchive-soundboard-recording-lane';
			lane.style.top = `${y}px`;
			lane.style.left = `${labelWidth}px`;
			lane.style.width = `${timelineWidth}px`;
			lane.style.height = `${rowHeight}px`;
			recordingRoll.appendChild(lane);

			const label = document.createElement('div');
			label.className = 'com-audioarchive-soundboard-recording-row-label';
			label.style.top = `${y}px`;
			label.style.width = `${labelWidth}px`;
			label.style.height = `${rowHeight}px`;
			label.textContent = row.label;
			recordingRoll.appendChild(label);
		});

		let markerSeconds = 1;

		if (durationSeconds > 180)
		{
			markerSeconds = 30;
		}
		else if (durationSeconds > 60)
		{
			markerSeconds = 10;
		}
		else if (durationSeconds > 20)
		{
			markerSeconds = 5;
		}

		markerSeconds = Math.max(markerSeconds, Math.ceil(60 / pixelsPerSecond));
		for (let second = 0; second <= durationSeconds; second += markerSeconds)
		{
			const x = labelWidth + second * pixelsPerSecond;
			const line = document.createElement('div');
			line.className = 'com-audioarchive-soundboard-recording-grid-line';
			line.style.left = `${x}px`;
			line.style.top = `${rulerHeight}px`;
			line.style.height = `${rows.length * rowHeight}px`;
			recordingRoll.appendChild(line);

			const label = document.createElement('div');
			label.className = 'com-audioarchive-soundboard-recording-time-label';
			label.style.left = `${x}px`;
			label.textContent = formatSoundboardRecordingTime(second * 1000).replace('.000', '');
			recordingRoll.appendChild(label);
		}

		noteEvents.forEach((event) =>
		{
			const index = rowIndex.get(`note:${event.note}`);

			if (!Number.isInteger(index))
			{
				return;
			}

			const note = document.createElement('div');
			note.className = 'com-audioarchive-soundboard-recording-event is-note';
			note.style.setProperty('--audioarchive-recording-event-color', getRecordingPadColor(event.pad));
			note.style.left = `${labelWidth + (event.t / 1000) * pixelsPerSecond}px`;
			note.style.top = `${rulerHeight + index * rowHeight + 2}px`;
			note.style.width = `${Math.max(5, (event.duration / 1000) * pixelsPerSecond)}px`;
			note.style.height = `${rowHeight - 4}px`;

			note.dataset.eventIndex = String(recording.events.indexOf(event));
            note.tabIndex = recordingEdit?.draft ? 0 : -1;
            note.setAttribute('role', 'button');
			const padTitle = (recording.layerBoards?.[event.layer || 0] || recording.board)[event.pad]?.title || `Pad ${event.pad + 1}`;
			note.title = `${recordingEdit?.labels?.layer || 'Layer'} ${(event.layer || 0) + 1} · ${getMidiNoteName(event.note)} · Pad ${event.pad + 1}: ${padTitle} · ${formatSoundboardRecordingTime(event.t)} · velocity ${event.velocity}`;
			recordingRoll.appendChild(note);
		});

		padEvents.forEach((event) =>
		{
			const index = rowIndex.get(`pad:${event.pad}`);

			if (!Number.isInteger(index))
			{
				return;
			}

			const trigger = document.createElement('div');
			trigger.className = 'com-audioarchive-soundboard-recording-event is-pad';
			trigger.style.setProperty('--audioarchive-recording-event-color', getRecordingPadColor(event.pad));
			trigger.style.left = `${labelWidth + (event.t / 1000) * pixelsPerSecond}px`;
			trigger.style.top = `${rulerHeight + index * rowHeight + 2}px`;
			trigger.style.width = '7px';
			trigger.style.height = `${rowHeight - 4}px`;
			trigger.dataset.eventIndex = String(recording.events.indexOf(event));
            trigger.tabIndex = recordingEdit?.draft ? 0 : -1;
            trigger.setAttribute('role', 'button');
			trigger.title = `${recordingEdit?.labels?.layer || 'Layer'} ${(event.layer || 0) + 1} · Pad ${event.pad + 1}: ${(recording.layerBoards?.[event.layer || 0] || recording.board)[event.pad]?.title || ''} · ${formatSoundboardRecordingTime(event.t)}`;
			recordingRoll.appendChild(trigger);
		});

		const playhead = document.createElement('div');
		playhead.className = 'com-audioarchive-soundboard-recording-playhead';
		playhead.dataset.audioarchiveRecordingPlayhead = '';
		playhead.style.left = `${labelWidth}px`;
		playhead.style.top = `${rulerHeight}px`;
		playhead.style.height = `${rows.length * rowHeight}px`;
		recordingRoll.appendChild(playhead);
        updateRecordingPlayhead(recordingSeekPosition);
        recordingEdit?.paintSelection?.();
	};

	const renderSoundboardRecordings = () =>
	{
		if (!recordingsEnabled || !recordingsRoot || !recordingList)
		{
			return;
		}

        if (!recordingEdit?.draft)
        {
            recordingsRoot.querySelectorAll('[data-recording-edit-locked]').forEach((button) =>
            {
                button.disabled = false;
                delete button.dataset.recordingEditLocked;
            });
        }
        if (sharedRecordingMode)
        {
            recordingsRoot.querySelectorAll('button').forEach((button) =>
            {
                if (button !== recordingPlayButton && button !== recordingZoomInButton && button !== recordingZoomOutButton && button !== recordingFitButton && button !== recordingStartButton) button.hidden = true;
            });
        }
		const selected = getSelectedRecording();
        if (recordingClock && !recordingSession && !recordingPlayback) recordingClock.textContent = `${formatSoundboardRecordingTime(recordingSeekPosition)} / ${formatSoundboardRecordingTime(selected?.durationMs || 0)}`;
		const livePreview = getLiveRecordingPreview();
		const displayedRecording = livePreview || selected;
		const busy = Boolean(recordingSession || recordingPlayback || recordingEdit?.draft);
		recordingList.replaceChildren();

		if (recordings.length === 0)
		{
			const empty = document.createElement('tr');
            const cell = document.createElement('td');
            cell.colSpan = 4;
            empty.append(cell);
			empty.className = 'com-audioarchive-recording-empty-row';
			cell.textContent = root.dataset.audioarchiveLabelRecordingEmpty || 'No recordings yet.';
			recordingList.appendChild(empty);
		}
		else
		{
			recordings.forEach((recording) =>
			{
				const row = document.createElement('tr');
				row.className = 'com-audioarchive-recording-table-row';
				row.classList.toggle('is-selected', recording.id === selectedRecordingId);

				const select = document.createElement('button');
				select.type = 'button';
				select.className = 'com-audioarchive-recording-select btn btn-link';
                select.setAttribute('aria-pressed', String(recording.id === selectedRecordingId));
				select.dataset.recordingId = recording.id;
				select.disabled = busy;

				const name = document.createElement('strong');
				name.textContent = recording.name;
                select.append(name);
                const titleCell = document.createElement('th');
                titleCell.scope = 'row';
                titleCell.append(select);
                const duration = document.createElement('td');
                duration.textContent = formatSoundboardRecordingTime(recording.durationMs);
                const count = document.createElement('td');
                count.textContent = String(recording.events.length);
                const actionCell = document.createElement('td');
                actionCell.className = 'com-audioarchive-actions-cell';
                const menu = document.createElement('details');
                menu.className = 'com-audioarchive-more';
                const summary = document.createElement('summary');
                summary.className = 'btn btn-sm btn-outline-secondary com-audioarchive-row-menu-toggle';
                summary.setAttribute('aria-disabled', String(busy));
                summary.tabIndex = busy ? -1 : 0;
                summary.textContent = '…';
                summary.setAttribute('aria-label', `${root.dataset.audioarchiveLabelRecordingActions || 'Actions'}: ${recording.name}`);
                const actions = document.createElement('div');
                actions.className = 'com-audioarchive-more-menu';
                for (const action of ['rename', 'export', 'delete'])
                {
                    const source = recordingsRoot.querySelector(`[data-audioarchive-recording-${action}]`);
                    const control = document.createElement('button');
                    control.type = 'button';
                    control.className = 'btn btn-sm btn-outline-secondary';
                    control.textContent = source?.textContent || action;
                    control.disabled = busy;
                    control.dataset.recordingRowAction = action;
                    control.dataset.recordingId = recording.id;
                    actions.append(control);
                }
                menu.append(summary, actions);
                actionCell.append(menu);
                row.append(titleCell, duration, count, actionCell);
				recordingList.appendChild(row);
			});
		}

		if (recordingEditor)
		{
			recordingEditor.hidden = false;
		}

		if (!displayedRecording)
		{
            if (recordingTitle) recordingTitle.textContent = root.dataset.recordingChoose || 'Select a recording or create a new one.';
            if (recordingMeta) recordingMeta.textContent = '';
            if (recordingClock) recordingClock.textContent = '00:00.000';
            syncRecordingTransport();
            recordingEdit?.sync();
            if (recordingUndoButton) recordingUndoButton.hidden = true;
			renderRecordingRoll(null);
			return;
		}

		if (recordingTitle)
		{
			recordingTitle.textContent = displayedRecording.name;
		}

		if (recordingMeta)
		{
			recordingMeta.textContent = `${formatSoundboardRecordingTime(displayedRecording.durationMs)} · ${formatSoundboardLabel(root.dataset.audioarchiveLabelRecordingEvents || '%d events', displayedRecording.events.length)}`;
		}

		renderRecordingRoll(displayedRecording);

		syncRecordingTransport();

		if (recordingUndoButton)
		{
			recordingUndoButton.disabled = busy || !selected || recordingUndo?.recordingId !== selected.id;
            recordingUndoButton.hidden = !selected || recordingUndo?.recordingId !== selected.id;
		}

		root.querySelectorAll('[data-audioarchive-recording-load-board], [data-audioarchive-recording-delete]').forEach((button) =>
		{
			button.disabled = busy;
		});

		if (recordingRenameButton)
		{
			recordingRenameButton.disabled = busy;
		}

		if (recordingExportButton)
		{
			recordingExportButton.disabled = busy;
		}
        const shareButton = recordingsRoot.querySelector('[data-recording-share]');
        const revokeButton = recordingsRoot.querySelector('[data-recording-revoke]');
        if (shareButton)
        {
            shareButton.hidden = sharedRecordingMode || Collections.backend !== 'server' || !Collections.sharing;
            shareButton.disabled = busy;
        }
        if (revokeButton)
        {
            revokeButton.hidden = sharedRecordingMode || Collections.backend !== 'server' || !Collections.recordingShares.includes(selected?.id);
            revokeButton.disabled = busy;
        }
        recordingEdit?.sync();
        const editing = Boolean(recordingEdit?.draft);
        root.classList.toggle('is-recording-editing', editing);
        root.querySelectorAll('details.com-audioarchive-more > summary, details.com-audioarchive-recording-actions > summary').forEach(summary =>
        {
            const locked = editing || (recordingList.contains(summary) && busy);
            summary.setAttribute('aria-disabled', String(locked));
            summary.tabIndex = locked ? -1 : 0;
            if (locked) summary.parentElement.open = false;
        });
        if (recordingEdit?.draft)
        {
            recordingsRoot.querySelectorAll('button').forEach((button) =>
            {
                if (!button.disabled && !button.closest('[data-recording-edit-controls]') && button !== recordingZoomInButton && button !== recordingZoomOutButton && button !== recordingPlayButton && button !== recordingFitButton && button !== recordingStartButton && !button.matches('[data-edit-toggle], [data-edit-save]'))
                {
                    button.dataset.recordingEditLocked = '';
                    button.disabled = true;
                }
            });
        }
        else if (!recordingSession && !recordingPlayback && recordingImportButton) recordingImportButton.disabled = false;

	};

	const exportSoundboardRecording = (recording) =>
	{
		if (!recording)
		{
			return;
		}

		const exported = {
			format: SOUNDBOARD_RECORDING_FORMAT,
			version: SOUNDBOARD_RECORDING_VERSION,
			name: recording.name,
			created: recording.created,
			durationMs: recording.durationMs,
			board: recording.board,
			layerBoards: recording.layerBoards || {},
			initialState: recording.initialState,
			events: recording.events,
		};
		const blob = new Blob([JSON.stringify(exported, null, 2)], {type: 'application/json'});
		const link = document.createElement('a');
		const safeName = recording.name
			.toLowerCase()
			.replace(/[^a-z0-9._-]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 80) || 'soundboard-recording';
		link.href = URL.createObjectURL(blob);
		link.download = `${safeName}.json`;
		link.click();
		window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
	};

	const resolveRecordingBoard = async (recording) =>
	{
		const candidate = normaliseBoard(recording.board, 36);

		if (routesUrl === '')
		{
			return candidate;
		}

		const ids = Array.from(new Set(candidate
			.filter(Boolean)
			.map((entry) => entry.id)
			.filter((id) => Number.isInteger(id) && id > 0)));

		if (ids.length === 0)
		{
			return candidate;
		}

		try
		{
			const requestBody = new URLSearchParams();
			requestBody.set('ids', ids.join(','));
			const response = await fetch(
				new URL(routesUrl, window.location.href).toString(),
				{
					method: 'POST',
					credentials: 'same-origin',
					headers:
					{
						'Accept': 'application/json',
						'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
					},
					body: requestBody.toString(),
				}
			);
			const payload = response.ok ? await response.json() : null;
			for (const item of Object.values(payload?.items || {}))
			{
				normalizationGains.set(Number(item.id), validGain(item.normalization_gain ?? 1));
			}
			const items = payload && payload.success === true && payload.items && typeof payload.items === 'object'
				? payload.items
				: Object.create(null);

			return candidate.map((entry) =>
			{
				if (!entry)
				{
					return null;
				}

				const resolved = items[String(entry.id)];

				if (!resolved)
				{
					return null;
				}

				const expectedUuid = String(entry.uuid || '').trim().toLowerCase();
				const resolvedUuid = String(resolved.uuid || '').trim().toLowerCase();

				if (expectedUuid !== '' && resolvedUuid !== '' && expectedUuid !== resolvedUuid)
				{
					return null;
				}

				return {
					id: Number.parseInt(String(resolved.id || entry.id), 10),
					uuid: resolvedUuid || expectedUuid,
					title: String(resolved.title || entry.title || '').trim(),
				};
			});
		}
		catch (error)
		{
			return candidate.map((entry) =>
			{
				return entry && String(entry.uuid || '').trim() === '' ? entry : null;
			});
		}
	};

	const stopSoundboardRecordingPlayback = (finished = false) =>
	{
		if (!recordingPlayback)
		{
			return;
		}

		const playback = recordingPlayback;
		recordingPlayback = null;

		if (recordingPlaybackFrame)
		{
			window.cancelAnimationFrame(recordingPlaybackFrame);
			recordingPlaybackFrame = 0;
		}

		stopRecordingVoices();
		setRecordingMutationDisabled(false);

		syncRecordingTransport();
		if (finished) recordingSeekPosition = 0;
		updateRecordingPlayhead(recordingSeekPosition);
		renderSoundboardRecordings();

		if (finished && recordingStatus)
		{
			recordingStatus.textContent = formatSoundboardLabel(
				root.dataset.audioarchiveLabelRecordingFinished || 'Recording playback finished: %s',
				playback.recording.name
			);
		}
	};

	const applyRecordingPlaybackEvent = (event) =>
	{
		if (!recordingPlayback)
		{
			return;
		}

		const layer = Math.max(0, Number.parseInt(String(event.layer ?? '0'), 10) || 0);

		if (event.type === 'pad')
		{
			play(event.pad, 'recording', false, layer);
		}
		else if (event.type === 'polyphony')
		{
			const enabled = event.enabled;
			recordingPlayback.polyphonyByLayer.set(layer, enabled);

			if (!enabled)
			{
				stopRecordingVoices(layer);
			}
		}
		else if (event.type === 'note')
		{
			playSamplerNoteFromPad(event.pad, event.note, event.velocity, 'recording', layer);
		}

		// mode/select/octave remain part of the recorded performance and piano-roll
		// metadata, but backing playback deliberately does not take over the live
		// Sound Board controls. The visitor can select another pad/octave and jam
		// independently while the recorded events continue to use their own pad.
	};

	const runRecordingPlaybackFrame = (now) =>
	{
		if (!recordingPlayback || recordingPlayback.phase !== 'playing')
		{
			return;
		}

		const elapsed = Math.max(0, now - recordingPlayback.startedAt);
		const events = recordingPlayback.recording.events;

		while (
			recordingPlayback.eventIndex < events.length
			&& events[recordingPlayback.eventIndex].t <= elapsed
		)
		{
			applyRecordingPlaybackEvent(events[recordingPlayback.eventIndex]);
			recordingPlayback.eventIndex++;
		}

		recordingSeekPosition = Math.min(elapsed, recordingPlayback.recording.durationMs);
		updateRecordingPlayhead(recordingSeekPosition);
        if (recordingClock && !recordingPlayback.overdub) recordingClock.textContent = `${formatSoundboardRecordingTime(recordingSeekPosition)} / ${formatSoundboardRecordingTime(recordingPlayback.recording.durationMs)}`;

		if (elapsed >= recordingPlayback.recording.durationMs && !recordingPlayback.overdub)
		{
			if (recordingPlayback.overdub && recordingSession?.overdub)
			{
				stopSoundboardRecording();
			}
			else
			{
				stopSoundboardRecordingPlayback(true);
			}

			return;
		}

		recordingPlaybackFrame = window.requestAnimationFrame(runRecordingPlaybackFrame);
	};

	const startSoundboardRecordingPlayback = async (recording, overdub = false) =>
	{
		if (!recording || recordingSession || recordingEdit?.busy || (overdub && recordingEdit?.draft))
		{
			return;
		}
        if (recordingEdit?.draft)
        {
            // Preview a snapshot, leaving the draft and stored recording untouched.
            recording = cloneRecording(recordingEdit.draft);
            recordingEdit.cancelAudition();
        }

		if (recordingPlayback)
		{
			stopSoundboardRecordingPlayback(false);
		}

		if (overdub && recording.events.some((event) => Number(event.layer) >= 63))
		{
			if (recordingStatus) recordingStatus.textContent = root.dataset.audioarchiveLabelRecordingLayerLimit || 'Maximum overdub layers reached.';
			return;
		}
        // Resume audio within the Play/Record gesture, before metadata or sample requests.
        setSamplerAudioSessionActive(true);
        unlockSamplerAudio();
		const token = createSoundboardRecordingId();
		const preserved = {
			board,
			temporarySharedBoard,
			samplerMode,
			polyphony: soundboardPolyphonic,
			baseNote: samplerBaseNote,
			selectedPad: selectedSamplerIndex,
		};

		/** @brief Replay saved per-layer polyphony independently of live board permissions. */
		const initialPlaybackPolyphony = new Map([[0, recording.initialState.polyphony]]);
		recording.events
			.filter((event) => event.type === 'polyphony' && event.t === 0)
			.forEach((event) =>
			{
				const layer = Math.max(0, Number.parseInt(String(event.layer ?? '0'), 10) || 0);
				initialPlaybackPolyphony.set(layer, event.enabled);
			});

		recordingPlayback = {
			token,
			phase: 'loading',
			overdub,
			polyphonyByLayer: initialPlaybackPolyphony,
			recording,
			preserved,
			eventIndex: 0,
			startedAt: 0,
		};
		renderSoundboardRecordings();

		syncRecordingTransport();

		if (recordingUndoButton)
		{
			recordingUndoButton.disabled = true;
		}

		setRecordingMutationDisabled(overdub);
		const resolvedBoard = await resolveRecordingBoard(recording);

		if (!recordingPlayback || recordingPlayback.token !== token)
		{
			return;
		}

		recordingPlayback.board = resolvedBoard;
		const layerBoards = {};
		for (const [layer, items] of Object.entries(recording.layerBoards || {}))
		{
			layerBoards[layer] = await resolveRecordingBoard({...recording, board: items});
		}
		if (!recordingPlayback || recordingPlayback.token !== token) return;
		recordingPlayback.layerBoards = layerBoards;

		const samplerPads = Array.from(new Set(recording.events
			.filter((event) => event.type === 'note')
			.map((event) => event.pad)))
			.filter((pad) => pad >= 0 && resolvedBoard[pad]);

		await Promise.allSettled([resolvedBoard, ...Object.values(layerBoards)].flat().filter(Boolean).map((entry) => loadSamplerBuffer(entry)));

		if (!recordingPlayback || recordingPlayback.token !== token)
		{
			return;
		}

        if (recordingEdit?.draft)
        {
            for (const event of recording.events)
            {
                if (event.type !== 'note' && event.type !== 'pad') continue;
                const entry = (layerBoards[event.layer || 0] || resolvedBoard)[event.pad];
                const buffer = entry && (boardPreloader?.get(entry.id) || decodedSamplerBuffers.get(entry.id));
                const rate = event.type === 'note' ? 2 ** ((event.note - SAMPLER_ROOT_MIDI_NOTE) / 12) : 1;
                if (buffer) recording.durationMs = Math.min(SOUNDBOARD_RECORDING_MAX_DURATION_MS, Math.max(recording.durationMs, Math.ceil(event.t + buffer.duration * 1000 / rate)));
            }
        }
		recordingPlayback.phase = 'playing';
		recordingPlayback.startedAt = performance.now();
		recordingPlayback.eventIndex = 0;
        seekRecording(recordingSeekPosition, true);

		if (overdub)
		{
			recordingUndo = null;
			recordingActiveNotes.clear();
			activeComputerRecordingNotes.clear();
			const overdubLayer = Math.min(
				63,
				1 + recording.events.reduce(
					(maximum, event) => Math.max(maximum, Number.parseInt(String(event.layer ?? '0'), 10) || 0),
					0
				)
			);
			recordingPlayback.polyphonyByLayer.set(overdubLayer, soundboardPolyphonic);
			recordingSession = {
				overdub: true,
				layer: overdubLayer,
				board: normaliseBoard(board, 36),
				targetRecordingId: recording.id,
				startedAt: recordingPlayback.startedAt,
				events:
				[
					{t: recordingSeekPosition, type: 'polyphony', enabled: soundboardPolyphonic, layer: overdubLayer},
					...(samplerMode && selectedSamplerIndex >= 0
						? [{t: recordingSeekPosition, type: 'select', pad: selectedSamplerIndex, layer: overdubLayer}]
						: []),
				],
			};
			recordingsRoot?.classList.add('is-recording');

			if (recordingClock)
			{
				recordingClock.textContent = '00:00.000';
			}

			syncRecordingTransport();

			if (recordingTimerFrame)
			{
				window.cancelAnimationFrame(recordingTimerFrame);
			}

			recordingTimerFrame = window.requestAnimationFrame(updateRecordingClock);
		}

		syncRecordingTransport();

		if (recordingStatus)
		{
			recordingStatus.textContent = formatSoundboardLabel(
				root.dataset.audioarchiveLabelRecordingPlayback || 'Playing recording: %s',
				recording.name
			);
		}

		updateRecordingPlayhead(recordingSeekPosition);
		recordingPlaybackFrame = window.requestAnimationFrame(runRecordingPlaybackFrame);
	};


    /** @brief Seek without replaying earlier triggers; restore per-layer performance state. */
    const seekRecording = (position, initial = false) =>
    {
        if (!initial && (recordingSession || recordingPlayback?.overdub)) return;
        const recording = recordingPlayback?.recording || getSelectedRecording();
        if (!recording) return;
        const state = recordingSeekState(recording, position);
        recordingSeekPosition = state.time;
        if (recordingPlayback)
        {
            stopRecordingVoices();
            recordingPlayback.token = createSoundboardRecordingId();
            recordingPlayback.polyphonyByLayer = state.polyphony;
            recordingPlayback.eventIndex = state.index;
            recordingPlayback.startedAt = performance.now() - state.time;
        }
        updateRecordingPlayhead(state.time);
        if (recordingClock) recordingClock.textContent = formatSoundboardRecordingTime(state.time);
    };

    if (recordingsRoot && recordingRoll && !sharedRecordingMode)
    {
        recordingEdit = new RecordingEditor(recordingsRoot, recordingRoll,
        {
            selected: () => getSelectedRecording(),
            blocked: () => Boolean(recordingSession || recordingPlayback),
            zoom: () => recordingZoom,
            render: () => renderSoundboardRecordings(),
            seek: (position) =>
            {
                if (recordingPlayback?.phase === 'loading') return;
                seekRecording(position);
            },
            stopPreview: () => stopSoundboardRecordingPlayback(false),
            stopAudition: () =>
            {
                auditionGeneration++;
                stopLiveVoices();
            },
            audition: async (recording, event) =>
            {
                if (!event) return;
                const generation = ++auditionGeneration;
                stopLiveVoices();
                setSamplerAudioSessionActive(true);
                unlockSamplerAudio();
                try
                {
                    const entries = recording.layerBoards?.[event.layer || 0] || recording.board;
                    const [context, resolved] = await Promise.all([getAudioContext(), resolveRecordingBoard({...recording, board: entries})]);
                    const entry = resolved[event.pad];
                    if (!entry) throw new Error('Unavailable clip');
                    const [buffer] = await Promise.all([loadSamplerBuffer(entry), ensureClipMetadata([entry.id])]);
                    if (generation !== auditionGeneration || !recordingEdit.draft) return;
                    startSamplerVoice(context, buffer, entry, event.pad, event.type === 'note' ? event.note : SAMPLER_ROOT_MIDI_NOTE, event.velocity || 127, 'editor', false, event.layer || 0);
                }
                catch (error)
                {
                    if (generation === auditionGeneration) recordingStatus.textContent = root.dataset.audioarchiveLabelSamplerError || '';
                }
            },
            save: async (draft) =>
            {
                // Extend the end to include one-shot sample tails, including pitch-dependent lengths.
                const events = draft.events.filter((event) => event.type === 'note' || event.type === 'pad');
                const entryFor = (event) => (draft.layerBoards?.[event.layer || 0] || draft.board)[event.pad];
                const ids = [...new Set(events.map((event) => entryFor(event)?.id).filter(Boolean))];
                for (let offset = 0; offset < ids.length; offset += 36)
                {
                    await ensureClipMetadata(ids.slice(offset, offset + 36));
                }
                let durationMs = draft.durationMs;
                for (const event of events)
                {
                    const duration = Number(preloadMetadata.get(entryFor(event)?.id)?.duration_ms) || 0;
                    const rate = event.type === 'note' ? 2 ** ((event.note - SAMPLER_ROOT_MIDI_NOTE) / 12) : 1;
                    durationMs = Math.min(SOUNDBOARD_RECORDING_MAX_DURATION_MS, Math.max(durationMs, Math.ceil(event.t + duration / rate)));
                }
                const saved = {...draft, durationMs};
                const candidate = recordings.map((recording) => recording.id === draft.id ? saved : recording);
                if (!await writeSoundboardRecordings(candidate)) return false;
                recordings = candidate;
                recordingUndo = null;
                return true;
            },
        });
    }

    if (sharedRecordingMode)
    {
        recordingRoll?.addEventListener('click', (event) =>
        {
            if (recordingPlayback?.phase === 'loading') return;
            const x = event.clientX - recordingRoll.getBoundingClientRect().left - 64;
            if (x >= 0) seekRecording(x * 10 / recordingZoom);
        });
        const summary = recorderDisclosure?.querySelector('summary');
        if (summary && recordings[0]) summary.textContent = recordings[0].name;
        const notice = document.createElement('p');
        notice.className = 'alert alert-info';
        notice.textContent = recordings.length ? (Collections.sharedRecording?.unavailable ? root.dataset.recordingSharePartial : '') : root.dataset.recordingShareUnavailable;
        notice.hidden = !notice.textContent;
        recordingsRoot?.prepend(notice);
    }
    let sharingRecording = false;
    const setRecordingShare = async (revoke) =>
    {
        if (sharedRecordingMode || sharingRecording || recordingSession || recordingPlayback || recordingEdit?.draft || Collections.backend !== 'server') return;
        const selected = getSelectedRecording();
        if (!selected) return;
        sharingRecording = true;
        const buttons = recordingsRoot.querySelectorAll('button');
        const previousDisabled = Array.from(buttons, (button) => button.disabled);
        buttons.forEach((button) => { button.disabled = true; });
        try
        {
            const url = await Collections.recordingShareUrl(selected.id, revoke);
            const panel = recordingsRoot.querySelector('[data-recording-share-result]');
            const input = recordingsRoot.querySelector('[data-recording-share-link]');
            input.value = url;
            panel.hidden = revoke;
            if (!revoke)
            {
                input.focus();
                input.select();
                try { await navigator.clipboard.writeText(url); } catch { /* Selected text remains available to copy. */ }
            }
        }
        catch (error)
        {
            if (recordingStatus) recordingStatus.textContent = error.message;
        }
        finally
        {
            sharingRecording = false;
            buttons.forEach((button, index) => { button.disabled = previousDisabled[index]; });
            renderSoundboardRecordings();
        }
    };
    recordingsRoot?.querySelector('[data-recording-share]')?.addEventListener('click', () => setRecordingShare(false));
    recordingsRoot?.querySelector('[data-recording-revoke]')?.addEventListener('click', () => setRecordingShare(true));

    /** @brief Create and select a named empty recording without starting audio capture. */
    recordingNewButton?.addEventListener('click', async () =>
    {
        if (sharedRecordingMode || recordingSaving || recordingSession || recordingPlayback || recordingEdit?.draft) return;
        if (recordings.length >= 100)
        {
            window.alert(root.dataset.recordingLimit);
            return;
        }
        const name = window.prompt(root.dataset.audioarchiveLabelRecordingNamePrompt, formatSoundboardLabel(root.dataset.audioarchiveLabelRecordingDefaultName || 'Recording %d', recordings.length + 1));
        if (!name?.trim()) return;
        const recording = normaliseSoundboardRecording(
        {
            id: createSoundboardRecordingId(), format: SOUNDBOARD_RECORDING_FORMAT, version: SOUNDBOARD_RECORDING_VERSION,
            name: name.trim(), created: new Date().toISOString(), durationMs: 0, board: [],
            initialState: {mode: 'pad', polyphony: soundboardPolyphonic}, events: [],
        }, padCount);
        recordingSaving = true;
        syncRecordingTransport();
        const candidate = [recording, ...recordings];
        try
        {
            if (await writeSoundboardRecordings(candidate))
            {
                recordings = candidate;
                selectedRecordingId = recording.id;
                recordingSeekPosition = 0;
                recordingUndo = null;
            }
        }
        finally
        {
            recordingSaving = false;
            renderSoundboardRecordings();
            syncRecordingTransport();
        }
    });
    recordingRecordButton?.addEventListener('click', async () =>
    {
        if (sharedRecordingMode || recordingSaving || recordingEdit?.draft) return;
        if (recordingSession) await stopSoundboardRecording();
        else if (recordingPlayback?.overdub) stopSoundboardRecordingPlayback(false);
        else if (getSelectedRecording()?.events.some(event => event.type === 'pad' || event.type === 'note'))
        {
            await startSoundboardRecordingPlayback(getSelectedRecording(), true);
        }
        else startSoundboardRecording();
    });
	recordingPlayButton?.addEventListener('click', async () =>
	{
		if (recordingPlayback && !recordingPlayback.overdub)
		{
			stopSoundboardRecordingPlayback(false);
		}
		else
		{
			void startSoundboardRecordingPlayback(getSelectedRecording());
		}
	});
	recordingUndoButton?.addEventListener('click', undoSoundboardOverdub);

	/** @brief Load only on request; keep the saved board untouched until Save as new is chosen. */
	const loadRecordingBoard = async (recording) =>
	{
		if (!recording || recordingSession || recordingPlayback) return;
		const resolved = await resolveRecordingBoard(recording);
		if (recordingSession || recordingPlayback) return;
		stopLiveVoices();
		board = resolved;
		setTemporarySharedBoard(true);
		if (sharedPanel) sharedPanel.hidden = true;
		render();
		let temporary = root.querySelector('[data-recording-board-actions]');
		if (!temporary)
		{
			temporary = document.createElement('div');
			temporary.dataset.recordingBoardActions = '';
			temporary.className = 'alert alert-info d-flex gap-2 align-items-center';
			root.prepend(temporary);
		}
		temporary.replaceChildren();
		const title = document.createElement('span');
		title.textContent = formatSoundboardLabel(root.dataset.audioarchiveLabelRecordingTemporaryBoard || 'Temporary recording board: %s', recording.name);
		const save = document.createElement('button');
		save.type = 'button';
		save.className = 'btn btn-sm btn-primary';
		save.textContent = root.dataset.audioarchiveLabelRecordingSaveBoard || 'Save as new sound board';
		save.hidden = Collections.backend !== 'server';
		save.addEventListener('click', async () =>
		{
			if (recordingSession || recordingPlayback) return;
			save.disabled = true;
			try
			{
				await Collections.newBoard(recording.name, board);
				setTemporarySharedBoard(false);
				temporary.remove();
			root.dispatchEvent(new CustomEvent('audioarchive:temporary-board', {detail: {label: ''}}));
				root.dispatchEvent(new Event('change'));
			}
			catch (error)
			{
				if (recordingStatus) recordingStatus.textContent = error.message;
			}
			finally
			{
				save.disabled = false;
			}
		});
		const back = document.createElement('button');
		back.type = 'button';
		back.className = 'btn btn-sm btn-outline-secondary';
		back.textContent = root.dataset.audioarchiveLabelRecordingReturnBoard || 'Return to my sound board';
		back.addEventListener('click', () =>
		{
			if (recordingSession || recordingPlayback) return;
			stopLiveVoices();
			board = normaliseBoard(readBoard(), padCount);
			setTemporarySharedBoard(false);
			temporary.remove();
			root.dispatchEvent(new CustomEvent('audioarchive:temporary-board', {detail: {label: ''}}));
			render();
		});
		temporary.append(title, save, back);
		root.dispatchEvent(new CustomEvent('audioarchive:temporary-board', {detail: {label: title.textContent}}));
	};

	const retrySave = document.createElement('button');
	retrySave.type = 'button';
	retrySave.hidden = true;
	root.addEventListener('audioarchive:recording-save', (event) => { retrySave.hidden = event.detail.success; });
	retrySave.className = 'btn btn-outline-secondary my-2';
	retrySave.textContent = root.dataset.audioarchiveLabelRecordingRetry || 'Save recordings';
	recordingsRoot?.append(retrySave);
	retrySave.addEventListener('click', async () =>
	{
		if (recordingSession || recordingPlayback) return;
		retrySave.disabled = true;
		await writeSoundboardRecordings(recordings);
		retrySave.disabled = false;
	});

	if (Collections.backend === 'server')
	{
		const browserRecordings = readStorage(SOUNDBOARD_RECORDINGS_STORAGE_KEY, []);
		if (Array.isArray(browserRecordings) && browserRecordings.length)
		{
			const importButton = document.createElement('button');
			importButton.type = 'button';
			importButton.className = 'btn btn-outline-primary my-2';
			importButton.textContent = root.dataset.audioarchiveLabelRecordingImportBrowser || 'Import browser recordings into my account';
			recordingsRoot?.prepend(importButton);
			importButton.addEventListener('click', async () =>
			{
				if (recordingSession || recordingPlayback) return;
				importButton.disabled = true;
				const raw = readStorage(SOUNDBOARD_RECORDINGS_STORAGE_KEY, []);
				const candidates = raw.map((item) => normaliseSoundboardRecording(item, 36));
				const merged = [...recordings];
				const acknowledged = new Set();
				candidates.forEach((item, index) =>
				{
					if (!item) return;
					const existing = merged.find((saved) => saved.id === item.id);
					if (existing && JSON.stringify(existing) !== JSON.stringify(item)) return;
					if (!existing && merged.length >= 100) return;
					if (!existing) merged.push(item);
					acknowledged.add(index);
				});
				if (await writeSoundboardRecordings(merged))
				{
					recordings = merged;
					// Do not erase browser edits made while the request was in flight.
					if (JSON.stringify(readStorage(SOUNDBOARD_RECORDINGS_STORAGE_KEY, [])) === JSON.stringify(raw))
					{
						const remaining = raw.filter((item, index) => !acknowledged.has(index));
						if (writeStorage(SOUNDBOARD_RECORDINGS_STORAGE_KEY, remaining) && !remaining.length) importButton.remove();
					}

					renderSoundboardRecordings();
				}
				importButton.disabled = false;
			});
		}
	}

	root.querySelector('[data-audioarchive-recording-load-board]')?.addEventListener('click', () =>
	{
		void loadRecordingBoard(getSelectedRecording());
	});

	recordingRenameButton?.addEventListener('click', async () =>
	{
		const recording = getSelectedRecording();

		if (!recording)
		{
			return;
		}

		const requested = window.prompt(
			root.dataset.audioarchiveLabelRecordingNamePrompt || 'Recording name',
			recording.name
		);

		if (requested === null)
		{
			return;
		}

		const name = requested.trim().slice(0, 120);

		if (name === '')
		{
			return;
		}

		recording.name = name;

		if (!await writeSoundboardRecordings(recordings) && recordingStatus)
		{
			recordingStatus.textContent = root.dataset.audioarchiveLabelRecordingStorageError || '';
		}

		renderSoundboardRecordings();
	});

	recordingExportButton?.addEventListener('click', async () => exportSoundboardRecording(getSelectedRecording()));

    recordingFitButton?.addEventListener('click', () =>
    {
        recordingFitId = null;
        renderRecordingRoll(getLiveRecordingPreview() || getSelectedRecording());
    });
    recordingStartButton?.addEventListener('click', () => seekRecording(0));
    if (typeof ResizeObserver !== 'undefined' && recordingRollViewport)
    {
        new ResizeObserver(() =>
        {
            if (recordingAutoFit)
            {
                recordingFitId = null;
                renderRecordingRoll(getLiveRecordingPreview() || getSelectedRecording());
            }
        }).observe(recordingRollViewport);
    }
	recordingZoomOutButton?.addEventListener('click', async () =>
	{
		recordingAutoFit = false;
		recordingZoom = Math.max(0.00001, recordingZoom / 1.5);
		renderRecordingRoll(getLiveRecordingPreview() || getSelectedRecording());
	});

	recordingZoomInButton?.addEventListener('click', async () =>
	{
		recordingAutoFit = false;
		recordingZoom = Math.min(6, recordingZoom * 1.5);
		renderRecordingRoll(getLiveRecordingPreview() || getSelectedRecording());
	});

	recordingsRoot?.addEventListener('click', async (event) =>
	{
        const rowAction = event.target.closest('[data-recording-row-action]');
        if (rowAction)
        {
            if (recordingSession || recordingPlayback || recordingEdit?.draft || sharedRecordingMode) return;
            selectedRecordingId = rowAction.dataset.recordingId;
            recordingSeekPosition = 0;
            renderSoundboardRecordings();
            recordingsRoot.querySelector(`[data-audioarchive-recording-${rowAction.dataset.recordingRowAction}]`)?.click();
            return;
        }
		const deleteButton = event.target.closest('[data-audioarchive-recording-delete]');

		if (deleteButton)
		{
			if (recordingSession || recordingPlayback) return;
			const id = selectedRecordingId;
			const recording = recordings.find((item) => item.id === id);

			if (
				!recording
				|| !window.confirm(
					formatSoundboardLabel(
						root.dataset.audioarchiveLabelRecordingDeleteConfirm || 'Delete the recording “%s”?',
						recording.name
					)
				)
			)
			{
				return;
			}

			if (recordingPlayback?.recording.id === id)
			{
				stopSoundboardRecordingPlayback(false);
			}

			recordings = recordings.filter((item) => item.id !== id);

			if (recordingUndo?.recordingId === id)
			{
				recordingUndo = null;
			}

			selectedRecordingId = '';
            recordingSeekPosition = 0;

			if (!await writeSoundboardRecordings(recordings) && recordingStatus)
			{
				recordingStatus.textContent = root.dataset.audioarchiveLabelRecordingStorageError || '';
			}

			renderSoundboardRecordings();
			return;
		}

		const selectButton = event.target.closest('[data-recording-id]');

		if (selectButton)
		{
            if (recordingSession || recordingEdit?.draft) return;
			if (recordingPlayback)
			{
				stopSoundboardRecordingPlayback(false);
			}

			selectedRecordingId = String(selectButton.dataset.recordingId || '');
            const shareResult = recordingsRoot.querySelector('[data-recording-share-result]');
            if (shareResult) shareResult.hidden = true;
            recordingSeekPosition = 0;
			recordingFitId = null;
			renderSoundboardRecordings();
		}
	});

	recordingImportButton?.addEventListener('click', async () => recordingFileInput?.click());
	recordingFileInput?.addEventListener('change', async () =>
	{
		const file = recordingFileInput.files?.[0];

		if (!file)
		{
			return;
		}

		try
		{
			const parsed = JSON.parse(await file.text());
			const recording = normaliseSoundboardRecording(parsed.recording ?? parsed, 36);

			if (!recording)
			{
				throw new Error('Invalid recording');
			}

			recording.id = createSoundboardRecordingId();
			recordings = [recording, ...recordings].slice(0, 100);

			if (!await writeSoundboardRecordings(recordings))
			{
				throw new Error('Unable to store recording');
			}

			selectedRecordingId = recording.id;
			recordingFitId = null;
			renderSoundboardRecordings();

			if (recordingStatus)
			{
				recordingStatus.textContent = formatSoundboardLabel(
					root.dataset.audioarchiveLabelRecordingImported || 'Recording imported: %s',
					recording.name
				);
			}
		}
		catch (error)
		{
			if (recordingStatus)
			{
				recordingStatus.textContent = root.dataset.audioarchiveLabelRecordingInvalid || '';
			}
		}
		finally
		{
			recordingFileInput.value = '';
		}
	});

	pads.forEach((pad, index) =>
	{
		pad.querySelector('[data-audioarchive-soundboard-trigger]')?.addEventListener('click', async () =>
		{
			if (samplerMode)
			{
				void selectSamplerPad(index, false);
				return;
			}

			play(index);
		});
		pad.querySelector('[data-audioarchive-soundboard-remove]')?.addEventListener('click', async () =>
		{
			stopPadVoices(index);
			board[index] = null;
			await saveCurrentBoard();
			render();
		});
	});

	midiEnableButton?.addEventListener('click', async () =>
	{
		void enableMidi();
	});

	if (polyphonyToggle instanceof HTMLInputElement)
	{
		polyphonyToggle.checked = soundboardPolyphonic;
		polyphonyToggle.addEventListener('change', () =>
		{
			soundboardPolyphonic = polyphonic && polyphonyToggle.checked;
			writeStorage(SAMPLER_POLYPHONY_STORAGE_KEY, soundboardPolyphonic);
			recordPerformanceEvent({type: 'polyphony', enabled: soundboardPolyphonic});

			if (!soundboardPolyphonic)
			{
				stopAllVoices();
			}
		});
	}

	padModeButton?.addEventListener('click', async () => setSamplerMode(false));
	samplerModeButton?.addEventListener('click', async () => setSamplerMode(true));
	keyboardToggle?.addEventListener('click', async () => setKeyboardVisible(!keyboardVisible));
	root.querySelector('[data-audioarchive-soundboard-octave-down]')?.addEventListener('click', async () => shiftSamplerOctave(-1));
	root.querySelector('[data-audioarchive-soundboard-octave-up]')?.addEventListener('click', async () => shiftSamplerOctave(1));

	pianoKeys.forEach((key) =>
	{
		const release = () =>
		{
			key.classList.remove('is-pressed');
			const activeMidiNote = Number.parseInt(key.dataset.audioarchiveRecordingMidiNote || '-1', 10);

			if (activeMidiNote >= 0)
			{
				recordPerformanceNoteOff(activeMidiNote, 'onscreen_keyboard');
				delete key.dataset.audioarchiveRecordingMidiNote;
			}
		};

		key.addEventListener('pointerdown', (event) =>
		{
			if (event.button !== 0)
			{
				return;
			}

			event.preventDefault();
			const midiNote = Number.parseInt(key.dataset.midiNote || '-1', 10);

			if (midiNote >= 0)
			{
				key.classList.add('is-pressed');
				key.dataset.audioarchiveRecordingMidiNote = String(midiNote);
				void playSamplerNote(midiNote, 112, 'onscreen_keyboard');
			}
		});
		key.addEventListener('pointerup', release);
		key.addEventListener('pointercancel', release);
		key.addEventListener('pointerleave', release);
		key.addEventListener('click', (event) =>
		{
			if (event.detail !== 0)
			{
				return;
			}

			const midiNote = Number.parseInt(key.dataset.midiNote || '-1', 10);

			if (midiNote >= 0)
			{
				void playSamplerNote(midiNote, 112, 'onscreen_keyboard');
				window.setTimeout(() => recordPerformanceNoteOff(midiNote, 'onscreen_keyboard'), 120);
			}
		});
	});

	root.querySelector('[data-audioarchive-soundboard-clear]')?.addEventListener('click', async () =>
	{
		stopAllVoices();
		board = [];
		await saveCurrentBoard();
		render();
	});

	root.querySelector('[data-audioarchive-soundboard-shared-add]')?.addEventListener('click', async () =>
	{
		const result = mergeBoards(readBoard(), board, padCount);

		if (!await Collections.write(BOARD_STORAGE_KEY, result.board))
		{
			return;
		}

		stopAllVoices();
		board = result.board;
		setTemporarySharedBoard(false);
		leaveSharedUrl();
		render();

		if (status)
		{
			status.textContent = String(root.dataset.audioarchiveLabelSharedAdded || '').replace('%d', String(result.added));

			if (result.full)
			{
				status.textContent += ` ${root.dataset.audioarchiveLabelSharedFull || ''}`;
			}
		}
	});

	root.querySelector('[data-audioarchive-soundboard-shared-replace]')?.addEventListener('click', async () =>
	{
		if (!window.confirm(root.dataset.audioarchiveLabelReplaceConfirm || ''))
		{
			return;
		}

		stopAllVoices();
		board = normaliseBoard(board, padCount);

		if (!await Collections.write(BOARD_STORAGE_KEY, board))
		{
			return;
		}

		setTemporarySharedBoard(false);
		leaveSharedUrl();
		render();

		if (status)
		{
			status.textContent = root.dataset.audioarchiveLabelSharedReplaced || '';
		}
	});

	root.querySelector('[data-audioarchive-soundboard-export]')?.addEventListener('click', async () =>
	{
		const blob = new Blob([JSON.stringify({version: 1, pads: board}, null, 2)], {type: 'application/json'});
		const link = document.createElement('a');
		link.href = URL.createObjectURL(blob);
		link.download = 'audioarchive-soundboard.json';
		link.click();
		window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
	});

	const fileInput = root.querySelector('[data-audioarchive-soundboard-file]');
	root.querySelector('[data-audioarchive-soundboard-import]')?.addEventListener('click', async () => fileInput?.click());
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
			const imported = Array.isArray(data) ? data : data.pads;

			if (!Array.isArray(imported))
			{
				throw new Error('Invalid soundboard');
			}

			const importedBoard = normaliseBoard(imported, padCount);

			if (!await Collections.write(BOARD_STORAGE_KEY, importedBoard))
			{
				throw new Error('Unable to store soundboard');
			}

			stopAllVoices();
			board = importedBoard;
			setTemporarySharedBoard(false);
			leaveSharedUrl();
			status.textContent = root.dataset.audioarchiveLabelImported;
			render();
		}
		catch (error)
		{
			status.textContent = root.dataset.audioarchiveLabelInvalid;
		}
		finally
		{
			fileInput.value = '';
		}
	});

	const shareMenu = root.querySelector('[data-audioarchive-soundboard-share-menu]');
	const shareToggle = shareMenu?.querySelector('[data-audioarchive-soundboard-share-toggle]');
	const shareCopy = shareMenu?.querySelector('[data-audioarchive-soundboard-share-copy]');
	const shareNative = shareMenu?.querySelector('[data-audioarchive-soundboard-share-native]');

	if (shareNative)
	{
		shareNative.disabled = typeof navigator.share !== 'function';

		if (shareNative.disabled)
		{
			shareNative.title = shareNative.dataset.shareUnavailableLabel || '';
		}
	}

	shareToggle?.addEventListener('click', async () =>
	{
		const open = shareToggle.getAttribute('aria-expanded') !== 'true';
		closeShareMenus(shareMenu);
		setShareMenuOpen(shareMenu, open, open);
	});

	const getSharedSoundboardUrl = async () =>
	{
		let url = `${canonicalUrl}#board=${encodeBoard(board)}`;
		if (Collections.backend === 'server' && !temporarySharedBoard)
		{
			if (!Collections.sharing || !(await saveCurrentBoard()))
			{
				return '';
			}
			url = await Collections.shareUrl(Collections.boardId, canonicalUrl);
			if (!url) return '';
			url += '#';
		}
		else if (Collections.shared?.kind === 'soundboard')
		{
			return window.location.href;
		}

		if (polyphonic)
		{
			url += `&polyphony=${soundboardPolyphonic ? 1 : 0}`;
		}

		if (samplerMode)
		{
			const octave = Math.floor(samplerBaseNote / 12) - 1;
			url += `&mode=2&octave=${octave}`;

			if (selectedSamplerIndex >= 0 && selectedSamplerIndex < padCount && board[selectedSamplerIndex])
			{
				url += `&pad=${selectedSamplerIndex}`;
			}
		}

		return url;
	};

	shareCopy?.addEventListener('click', async () =>
	{
		const url = await getSharedSoundboardUrl();
		if (!url) return;

		if (await copyText(url))
		{
			status.textContent = root.dataset.audioarchiveLabelCopied;
			recordInteraction('audioarchive.soundboard.shared');
		}

		setShareMenuOpen(shareMenu, false);
	});

	shareNative?.addEventListener('click', async () =>
	{
		const url = await getSharedSoundboardUrl();
		if (!url) return;
		if (await openNativeShare(document.title, url))
		{
			recordInteraction('audioarchive.soundboard.shared');
		}

		setShareMenuOpen(shareMenu, false);
	});

	if (shareMenu)
	{
		initialiseShareMenuKeyboard(shareMenu);
	}

	const keyboardKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
	const samplerPadKeys = keyboardKeys.slice(0, 10);
	const samplerKeyboardOffsets = new Map(
		[
			['A', 0], ['W', 1], ['S', 2], ['E', 3], ['D', 4], ['F', 5], ['T', 6], ['G', 7],
			['Z', 8], ['H', 9], ['U', 10], ['J', 11], ['K', 12], ['O', 13], ['L', 14], ['P', 15],
		]
	);
	window.addEventListener('keydown', (event) =>
	{
		if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
		{
			return;
		}

		if (
			event.target instanceof HTMLInputElement
			|| event.target instanceof HTMLTextAreaElement
			|| event.target instanceof HTMLSelectElement
			|| (event.target instanceof HTMLElement && event.target.isContentEditable)
		)
		{
			return;
		}

		const pressedKey = event.key.toUpperCase();

		if (samplerEnabled && samplerMode)
		{
			const samplerPadIndex = samplerPadKeys.indexOf(pressedKey);

			if (samplerPadIndex >= 0)
			{
				event.preventDefault();

				if (samplerPadIndex < padCount && board[samplerPadIndex])
				{
					void selectSamplerPad(samplerPadIndex, false);
				}

				return;
			}

			if (pressedKey === 'Y' || pressedKey === 'X')
			{
				event.preventDefault();
				shiftSamplerOctave(pressedKey === 'Y' ? -1 : 1);
				return;
			}

			if (samplerKeyboardOffsets.has(pressedKey))
			{
				event.preventDefault();
				const midiNote = samplerBaseNote + samplerKeyboardOffsets.get(pressedKey);
				activeComputerRecordingNotes.set(pressedKey, midiNote);
				setPianoKeyPressed(midiNote, true);
				void playSamplerNote(midiNote, 112, 'computer_keyboard');
				return;
			}

			if (/^[A-Z]$/.test(pressedKey))
			{
				event.preventDefault();
				return;
			}
		}

		const index = keyboardKeys.indexOf(pressedKey);

		if (index >= 0 && index < padCount)
		{
			event.preventDefault();
			play(index);
		}
	});
	window.addEventListener('keyup', (event) =>
	{
		if (!samplerEnabled)
		{
			return;
		}

		const pressedKey = event.key.toUpperCase();

		if (samplerKeyboardOffsets.has(pressedKey))
		{
			const activeMidiNote = activeComputerRecordingNotes.get(pressedKey);

			if (Number.isInteger(activeMidiNote))
			{
				recordPerformanceNoteOff(activeMidiNote, 'computer_keyboard');
				activeComputerRecordingNotes.delete(pressedKey);
			}

			if (samplerMode)
			{
				const midiNote = Number.isInteger(activeMidiNote)
					? activeMidiNote
					: samplerBaseNote + samplerKeyboardOffsets.get(pressedKey);
				setPianoKeyPressed(midiNote, false);
			}
		}
	});

	const shutdownSoundboard = () =>
	{
		if (recordingSession)
		{
			stopSoundboardRecording();
		}

		if (recordingTimerFrame)
		{
			window.cancelAnimationFrame(recordingTimerFrame);
			recordingTimerFrame = 0;
		}

		if (recordingPlaybackFrame)
		{
			window.cancelAnimationFrame(recordingPlaybackFrame);
			recordingPlaybackFrame = 0;
		}

		recordingPlayback = null;
		setSamplerAudioSessionActive(false);
		stopAllVoices();

		if (midiAccess)
		{
			midiAccess.removeEventListener('statechange', bindMidiInputs);
			midiAccess.inputs.forEach((input) =>
			{
				input.onmidimessage = null;
			});
		}

		if (audioContext && audioContext.state !== 'closed')
		{
			void audioContext.close();
		}
	};

	window.addEventListener('pagehide', shutdownSoundboard);
	updatePianoNotes();
	updateMidiStatus();
	setTemporarySharedBoard(temporarySharedBoard);
	render();

	if (requestedMode === 2)
	{
		setSamplerMode(true);

		if (Number.isInteger(requestedPad) && requestedPad >= 0 && requestedPad < padCount && board[requestedPad])
		{
			void selectSamplerPad(requestedPad, false);
		}
	}
	else if (requestedMode === 1)
	{
		setSamplerMode(false);
	}

	if (!sharedRecordingMode) Collections.mount(root, 'soundboard', () => temporarySharedBoard ? '' : Collections.boardId, () =>
	{
		stopLiveVoices();
		root.querySelector('[data-recording-board-actions]')?.remove();
		board = normaliseBoard(readBoard(), padCount);
		setTemporarySharedBoard(false);
		leaveSharedUrl();
		render();
	}, () => recordingSession === null && !recordingPlayback?.overdub);
	renderSoundboardRecordings();
}

/**
 * Return or create a browser-local anonymous rating identifier.
 *
 * @returns {string} 64-character hexadecimal identifier.
 */
function getRatingClientId()
{
	let clientId = String(readStorage(RATING_CLIENT_KEY, '') || '');

	if (/^[a-f0-9]{64}$/.test(clientId))
	{
		return clientId;
	}

	const bytes = new Uint8Array(32);
	window.crypto.getRandomValues(bytes);
	clientId = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
	writeStorage(RATING_CLIENT_KEY, clientId);
	return clientId;
}

/**
 * Initialise rating controls.
 *
 * @returns {void}
 */
async function initialiseRatings()
{
	const container = document.querySelector('[data-audioarchive-rating-endpoint]');

	if (!container)
	{
		return;
	}

	const endpoint = container.dataset.audioarchiveRatingEndpoint || '';
	const tokenName = container.dataset.audioarchiveRatingToken || '';
	const successLabel = container.dataset.audioarchiveRatingSuccess || 'Rating saved.';
	const errorLabel = container.dataset.audioarchiveRatingError || 'The rating could not be saved.';
	const votes = {};
	let account = false;
	const widgets = Array.from(document.querySelectorAll('[data-audioarchive-rating]'));
	widgets.forEach((widget) => widget.querySelectorAll('[data-audioarchive-rating-vote]').forEach((button) =>
	{
		button.disabled = true;
	}));
	try
	{
		const form = new FormData();
		form.set('operation', 'sync');
		form.set('ids', [...new Set(widgets.map((widget) => widget.dataset.clipId))].join(','));
		form.set('client_id', getRatingClientId());
		form.set(tokenName, '1');
		const response = await fetch(endpoint, {method: 'POST', body: form, credentials: 'same-origin'});
		const data = await response.json();
		if (!response.ok || !data.success) throw new Error('Rating sync failed');
		account = data.account;
		Object.entries(data.ratings).forEach(([id, rating]) => { votes[id] = rating.vote; });
		if (data.imported) writeStorage(RATING_VOTES_KEY, {});
		widgets.forEach((widget) =>
		{
			const rating = data.ratings[widget.dataset.clipId];
			if (!rating) return;
			widget.querySelector('[data-audioarchive-rating-up]').textContent = String(rating.up);
			const downCount = widget.querySelector('[data-audioarchive-rating-down]');
			if (downCount)
			{
				downCount.textContent = String(rating.down);
			}
			widget.querySelectorAll('[data-audioarchive-rating-vote]').forEach((button) =>
			{
				button.disabled = widget.dataset.audioarchiveRatingCanVote !== '1';
			});
		});
	}
	catch (error)
	{
		widgets.forEach((widget) => { widget.querySelector('[data-audioarchive-rating-status]').textContent = errorLabel; });
		return;
	}

	document.querySelectorAll('[data-audioarchive-rating]').forEach((rating) =>
	{
		const clipId = Number.parseInt(rating.dataset.clipId || '0', 10);
		const currentVote = Number.parseInt(votes[String(clipId)] || '0', 10);
		rating.querySelectorAll('[data-audioarchive-rating-vote]').forEach((button) =>
		{
			const value = Number.parseInt(button.dataset.audioarchiveRatingVote || '0', 10);
			button.setAttribute('aria-pressed', value === currentVote ? 'true' : 'false');
			button.classList.toggle('is-selected', value === currentVote);
		});
	});

	document.addEventListener('click', async (event) =>
	{
		const button = event.target.closest('[data-audioarchive-rating-vote]');

		if (!button || button.disabled)
		{
			return;
		}

		const rating = button.closest('[data-audioarchive-rating]');
		const clipId = Number.parseInt(rating.dataset.clipId || '0', 10);
		const ratingWidgets = Array.from(document.querySelectorAll('[data-audioarchive-rating]')).filter(
			(widget) => Number.parseInt(widget.dataset.clipId || '0', 10) === clipId
		);
		const requestedVote = Number.parseInt(button.dataset.audioarchiveRatingVote || '0', 10);
		const existingVote = Number.parseInt(votes[String(clipId)] || '0', 10);
		const vote = requestedVote === existingVote ? 0 : requestedVote;
		const form = new FormData();
		form.set('id', String(clipId));
		form.set('vote', String(vote));
		form.set('button_vote', String(requestedVote));
		form.set('client_id', getRatingClientId());
		form.set(tokenName, '1');
		ratingWidgets.forEach((widget) => widget.querySelectorAll('[data-audioarchive-rating-vote]').forEach((choice) => { choice.disabled = true; }));

		try
		{
			const response = await fetch(endpoint, {
				method: 'POST',
				body: form,
				credentials: 'same-origin',
				headers: {'X-Requested-With': 'XMLHttpRequest'},
			});
			const data = await response.json();

			if (!response.ok || !data.success)
			{
				throw new Error('Rating failed');
			}

			votes[String(clipId)] = vote;
			if (!account) writeStorage(RATING_VOTES_KEY, votes);
			ratingWidgets.forEach((widget) =>
			{
				widget.querySelector('[data-audioarchive-rating-up]').textContent = String(data.up);
				const downCount = widget.querySelector('[data-audioarchive-rating-down]');
				if (downCount)
				{
					downCount.textContent = String(data.down);
				}
				widget.querySelectorAll('[data-audioarchive-rating-vote]').forEach((choice) =>
				{
					const value = Number.parseInt(choice.dataset.audioarchiveRatingVote || '0', 10);
					choice.setAttribute('aria-pressed', value === vote ? 'true' : 'false');
					choice.classList.toggle('is-selected', value === vote);
				});
				widget.querySelector('[data-audioarchive-rating-status]').textContent = successLabel;
			});
		}
		catch (error)
		{
			ratingWidgets.forEach((widget) => { widget.querySelector('[data-audioarchive-rating-status]').textContent = errorLabel; });
		}
		finally
		{
			ratingWidgets.forEach((widget) => widget.querySelectorAll('[data-audioarchive-rating-vote]').forEach((choice) => { choice.disabled = false; }));
		}
	});
}

initialiseReturnNavigation();
initialiseCollectionMenus();
initialiseShareButtons();
Collections.ready().then(async () =>
{
	initialiseSoundboardAddButtons();
	await initialiseSoundboard();
});
initialiseRatings();
