import * as normalization from './normalization.js?v=0.13.2.7';

export {validGain, prepareNormalization, releaseNormalization} from './normalization.js?v=0.13.2.7';

const views = new Map();
const bindings = new WeakMap();
const clipViews = new Map();
const registeredKeys = new WeakMap();
let transport;
let owner;
let activeKey;
let bar;
let controls;
let preferredRate = null;
let frame = 0;
let navigation;

/** @brief Treat a back press within the first three quarters of a second as Previous. */
export function shouldRestart(seconds, threshold)
{
    const value = threshold === '' || threshold == null ? 0.75 : Number(threshold);
    return seconds > (Number.isFinite(value) ? Math.min(60, Math.max(0, value)) : 0.75);
}

/** @brief Store an explicit pitch adjustment separately from presentation initialization. */
export function setPlayerPitch(audio, value)
{
    if (bindings.has(audio)) preferredRate = value;
    audio.playbackRate = value;
}

/** @brief Paint only the seek position each frame using the actual playback clock. */
function animate()
{
	frame = 0;
	if (bar.hidden || !owner || transport.paused || transport.ended) return;
	if (transport.duration > 0) controls.seek.value = 1000 * transport.currentTime / transport.duration;
	frame = requestAnimationFrame(animate);
}

/** @brief Format elapsed and total time for the bottom seek control. */
function clock(seconds)
{
	const time = Math.max(0, Math.floor(seconds || 0));
	return Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
}

/** @brief Identify copies of a clip across differently routed component and module URLs. */
function key(element)
{
	return Number(element.dataset.clipId) > 0 ? element.dataset.clipId : element.dataset.stream;
}

/** @brief Index controllers once per source change so progress updates only visit matching presentations. */
function registerClip(element)
{
	const previous = registeredKeys.get(element);
	const selected = key(element);
	if (previous === selected) return;
	const oldGroup = clipViews.get(previous);
	if (oldGroup)
	{
		oldGroup.delete(element);
		if (!oldGroup.size) clipViews.delete(previous);
	}
	registeredKeys.set(element, selected);
	if (selected)
	{
		if (!clipViews.has(selected)) clipViews.set(selected, new Set());
		clipViews.get(selected).add(element);
	}
}

/** @brief Forward transport notifications only to views of the selected clip. */
function dispatch(type, selected)
{
	for (const element of Array.from(clipViews.get(selected) || []))
	{
		if (key(element) === selected)
		{
			element.dispatchEvent(new Event(type));
		}
	}
}

/** @brief Refresh the bottom controls from the authoritative media clock. */
function refresh()
{
	if (!bar || !owner) return;
	const settings = owner.closest('[data-global-bar]')?.dataset;
	bar.hidden = settings?.globalBar !== '1';
	if (bar.hidden) return;
	bar.setAttribute('aria-label', settings.barLabel);
	const title = owner.dataset.clipTitle || '';
	const name = owner.dataset.ownerName?.trim();
	const byline = name && settings.barByline ? settings.barByline.replace('%s', () => name) : '';
	const caption = byline ? title + ' ' + byline : title;
	if (controls.title.textContent !== caption)
	{
		controls.title.textContent = caption;
		controls.title.title = caption;
	}
	const playing = !transport.paused && !transport.ended;
	controls.toggle.setAttribute('aria-label', playing ? settings.barPause : settings.barPlay);
	controls.toggle.title = playing ? settings.barPause : settings.barPlay;
	controls.toggle.dataset.playing = String(playing);
	controls.title.href = owner.dataset.detailUrl;
	const skip = settings.barNavigation === '1' && navigation;
    controls.next.hidden = !skip;
    controls.rewind.hidden = !skip && settings.showRewind !== '1';
    controls.next.disabled = !skip || !navigation.canMove(1);
    controls.rewind.disabled = Boolean(skip && !navigation.canMove(-1) && transport.currentTime <= 0);
    controls.next.title = settings.barNext || '';
    controls.next.setAttribute('aria-label', controls.next.title);
	controls.rewind.title = navigation ? settings.barBack : settings.barRewind;
    controls.rewind.setAttribute('aria-label', controls.rewind.title);
	controls.mute.hidden = settings.showVolume !== '1';
	controls.mute.setAttribute('aria-label', transport.muted ? settings.barUnmute : settings.barMute);
	controls.mute.title = transport.muted ? settings.barUnmute : settings.barMute;
	controls.mute.dataset.muted = String(transport.muted);
	controls.seek.hidden = controls.time.hidden = settings.showSeek === '0';
	controls.label.hidden = settings.showSpeed === '0';
	controls.volume.hidden = settings.showVolume !== '1';
	controls.volume.setAttribute('aria-label', settings.barVolume);
	controls.volume.value = transport.muted ? 0 : transport.volume;
	if (playing && !frame) frame = requestAnimationFrame(animate);
	const finite = Number.isFinite(transport.duration) && transport.duration > 0;
	controls.seek.disabled = !finite;
	controls.seek.value = transport.ended ? 1000 : finite ? transport.currentTime / transport.duration * 1000 : 0;
	controls.seek.setAttribute('aria-label', settings.barSeek);
	controls.time.textContent = clock(transport.currentTime) + ' / ' + clock(finite ? transport.duration : 0);
	controls.seek.setAttribute('aria-valuetext', controls.time.textContent);
	controls.speed.value = Math.log2(transport.playbackRate);
	controls.speed.setAttribute('aria-label', settings.barSpeed);
	controls.speedLabel.textContent = settings.barSpeed + ' · ' + transport.playbackRate.toFixed(2) + '×';
	controls.speed.setAttribute('aria-valuetext', transport.playbackRate.toFixed(2) + '×');
	const cover = controls.cover;
	const url = !bar.hidden && owner.dataset.coverBase && Number(owner.dataset.clipId) > 0 ? owner.dataset.coverBase + owner.dataset.clipId : '';
	if (cover.getAttribute('src') !== url && url)
	{
		cover.hidden = true;
		cover.src = url;
	}
	else if (!url)
	{
		cover.removeAttribute('src');
		cover.hidden = true;
	}
}

/** @brief Allocate the single media transport and attach the shared control strip on demand. */
function initialize()
{
	if (transport) return;
	const media = new Audio();
	transport = normalization.playbackFor(media);
	for (const type of ['loadedmetadata','durationchange','timeupdate','volumechange','ratechange','play','playing','waiting','seeking','seeked','pause','ended','error'])
	{
		media.addEventListener(type, () =>
		{
			if ((type === 'pause' && !transport.paused) || (type === 'ended' && !transport.ended)) return;
			if (type === 'error' && !media.error) return;
			refresh();
			if (type === 'volumechange')
			{
				for (const view of views.keys()) view.dispatchEvent(new Event(type));
			}
			else dispatch(type, activeKey);
		});
	}
	bar = document.createElement('section');
	bar.className = 'audioarchive-global-player';
	bar.hidden = true;
	const add = (tag, parent = bar) => parent.appendChild(document.createElement(tag));
	const header = add('div');
	header.className = 'audioarchive-bar-heading';
	const cover = add('img', header);
	cover.hidden = true;
	cover.alt = '';
	cover.addEventListener('load', () => { cover.hidden = false; });
	const title = add('a', header);
	const toggle = add('button');
	toggle.type = 'button';
	toggle.className = 'audioarchive-bar-toggle';
	toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="play" d="M8 5.5v13l10-6.5z"/><path class="pause" d="M6.5 5h4v14h-4zm7 0h4v14h-4z"/></svg>';
	const rewind = add('button');
	rewind.type = 'button';
	rewind.className = 'audioarchive-bar-rewind';
	rewind.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5h2v14H5zm3 7 11 7V5z"/></svg>';
	rewind.addEventListener('click', () =>
    {
        if (navigation && !shouldRestart(transport.currentTime, owner.closest('[data-global-bar]')?.dataset.previousThreshold) && navigation.canMove(-1)) navigation.move(-1);
        else transport.currentTime = 0;
    });
    const next = add('button');
    next.type = 'button';
    next.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M17 5h2v14h-2zm-1 7L5 19V5z"/></svg>';
    next.addEventListener('click', () => navigation?.move(1));
	const seek = add('input');
	seek.type = 'range';
	seek.min = '0';
	seek.max = '1000';
	const time = add('span');
	const label = add('label');
	const speedLabel = add('span', label);
	const speed = add('input', label);
	speed.type = 'range';
	speed.min = '-2';
	speed.max = '2';
	speed.step = '.01';
	const ratings = add('div');
	ratings.hidden = true;
	const mute = add('button');
	mute.type = 'button';
	mute.className = 'audioarchive-bar-mute';
	mute.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="sound" d="M15 7q6 5 0 10l-1-2q4-3 0-6z"/><path class="silent" d="m15 9 2 2 2-2 1 1-2 2 2 2-1 1-2-2-2 2-1-1 2-2-2-2z"/></svg>';
	let lastVolume = 1;
	mute.addEventListener('click', () =>
	{
		if (transport.volume > 0) lastVolume = transport.volume;
		else transport.volume = lastVolume;
		transport.muted = !transport.muted;
		refresh();
	});
	const volume = add('input');
	volume.type = 'range';
	volume.className = 'audioarchive-bar-volume';
	volume.min = '0';
	volume.max = '1';
	volume.step = '.01';
	volume.addEventListener('input', () =>
	{
		const level = Number(volume.value);
		if (transport.volume > 0) lastVolume = transport.volume;
		transport.volume = level;
		transport.muted = level === 0;
	});
	controls = {next, label, ratings, mute, volume, rewind, cover, title, toggle, seek, time, speedLabel, speed};
	document.body.append(bar);
	if (typeof ResizeObserver !== 'undefined')
	{
		new ResizeObserver(() =>
		{
			document.body.style.setProperty('--audioarchive-bar-height', bar.offsetHeight + 'px');
		}).observe(bar);
	}
	toggle.addEventListener('click', () =>
	{
		if (transport.paused) views.get(owner).play().catch(() => dispatch('error', activeKey));
		else transport.pause();
	});
	seek.addEventListener('input', (event) =>
	{
		if (Number.isFinite(transport.duration)) transport.currentTime = transport.duration * event.target.value / 1000;
	});
	speed.addEventListener('input', (event) =>
	{
		transport.preservesPitch = false;
		transport.webkitPreservesPitch = false;
		const octaves = Number(event.target.value);
		preferredRate = Math.abs(octaves) <= .05 ? 1 : 2 ** octaves;
		transport.playbackRate = preferredRate;
		refresh();
	});
}

/** @brief Bind an inert markup element to the shared transport, retaining local settings before selection. */
export function playbackFor(element)
{
	if (!element || bindings.has(element)) return element;
	if (!element.hasAttribute('data-audioarchive-custom-audio')) return normalization.playbackFor(element);
	if (views.has(element)) return views.get(element);
	if (element.tagName === 'AUDIO' && !element.dataset.stream)
	{
		element.dataset.stream = element.getAttribute('src') || element.querySelector('source[src]')?.src || '';
		element.controls = false;
		element.hidden = true;
		element.preload = 'none';
	}
	const local = {currentTime: 0, playbackRate: 1, gain: 1};
	const selected = () => Boolean(activeKey && key(element) === activeKey);
	const detach = () =>
	{
		if (owner === element)
		{
			const previous = activeKey;
			transport.pause();
			activeKey = owner = null;
			if (bar) bar.hidden = true;
			dispatch('pause', previous);
		}
		local.currentTime = 0;
	};
	const play = () =>
	{
		initialize();
		registerClip(element);
		if (!selected())
		{
			const previous = activeKey;
			transport.pause();
			activeKey = null;
			dispatch('pause', previous);
			dispatch('timeupdate', previous);
			transport.src = element.dataset.stream;
			transport.load();
			transport.preservesPitch = false;
			transport.webkitPreservesPitch = false;
			transport.playbackRate = preferredRate ?? local.playbackRate;
			transport.currentTime = local.currentTime;
			local.currentTime = 0;
		}
		owner = element;
		activeKey = key(element);
		const presentation = element.closest('[data-global-bar]');
		navigation = null;
        if (presentation?.dataset.barNavigation === '1' || presentation?.dataset.showRewind === '1')
        {
            element.dispatchEvent(new CustomEvent('audioarchive:navigation', {bubbles: true, detail: {
                register(context)
                {
                    navigation = context;
                },
            }}));
        }
        const template = document.querySelector?.('[data-bar-rating-template]');
		if (template && controls.ratings.dataset.clipId !== element.dataset.clipId)
		{
			const id = element.dataset.clipId;
			controls.ratings.dataset.clipId = id;
			controls.ratings.hidden = !(Number(id) > 0);
			controls.ratings.replaceChildren();
			if (!controls.ratings.hidden)
			{
				const widget = template.content.firstElementChild.cloneNode(true);
				widget.dataset.clipId = id;
				for (const button of widget.querySelectorAll('button'))
				{
					button.disabled = true;
					button.setAttribute('aria-label', button.getAttribute('aria-label').replace('{clip}', () => element.dataset.clipTitle));
				}
				controls.ratings.append(widget);
				document.dispatchEvent(new CustomEvent('audioarchive:ratingadded', {detail: widget}));
			}
		}
		if (bar && presentation)
		{
			for (const name of ['background', 'text', 'accent'])
			{
				const property = '--audioarchive-player-' + name;
				bar.style.setProperty(property, presentation.style.getPropertyValue(property));
			}
		}
		refresh();
		return normalization.playNormalized(transport, local.gain);
	};
	const proxy = new Proxy(element,
	{
		get(target, prop)
		{
			switch (prop)
			{
				case 'play': return play;
				case 'pause': return () => { if (selected()) transport.pause(); };
				case 'load': return () => registerClip(element);
				case 'removeAttribute': return (name) =>
				{
					if (name === 'src')
					{
						detach();
						delete target.dataset.stream;
					}
					else target.removeAttribute(name);
				};
				case 'isSelected': return selected();
				case 'isPlaybackOwner': return owner === element;
				case 'paused': return !selected() || transport.paused;
				case 'ended': return selected() && transport.ended;
				case 'duration': return selected() && Number.isFinite(transport.duration) ? transport.duration : Number(element.parentElement.dataset.durationSeconds) || NaN;
				case 'currentTime': case 'playbackRate': return selected() ? transport[prop] : local[prop];
				case 'volume': case 'muted': return transport ? transport[prop] : (prop === 'volume' ? 1 : false);
				case 'readyState': return selected() ? transport.readyState : 0;
			}
			const value = Reflect.get(target, prop, target);
			return typeof value === 'function' ? value.bind(target) : value;
		},
		set(target, prop, value)
		{
			if (prop === 'src')
			{
				detach();
				target.dataset.stream = value;
			}
			else if (prop === 'currentTime' || prop === 'playbackRate')
			{
				if (selected()) transport[prop] = value;
				else local[prop] = value;
			}
			else if (prop === 'volume' || prop === 'muted')
			{
				initialize();
				transport[prop] = value;
			}
			else Reflect.set(target, prop, value, target);
			return true;
		},
	});
	views.set(element, proxy);
	registerClip(element);
	bindings.set(proxy, local);
	return proxy;
}

/** @brief Start playback with the gain for the selected clip. */
export function playNormalized(audio, gain)
{
	if (!bindings.has(audio)) return normalization.playNormalized(audio, gain);
	updateNormalization(audio, gain);
	return audio.play();
}

/** @brief Cache gain for an inactive controller without altering another clip. */
export function updateNormalization(audio, gain)
{
	if (!bindings.has(audio)) return normalization.updateNormalization(audio, gain);
	bindings.get(audio).gain = normalization.validGain(gain);
	if (audio.isPlaybackOwner) normalization.updateNormalization(transport, gain);
}
