/** @brief Exercise two presentations of a clip and a playlist on one transport. */
import assert from 'node:assert/strict';
import {playbackFor, playNormalized, setPlayerPitch, shouldRestart} from '../../../pkg_audioarchive/com_audioarchive/media/js/page-playback.js';

const elements = [];
class Media extends EventTarget
{
	currentTime = 0;
	playbackRate = 1;
	paused = true;
	duration = 8;
	volume = 1;
	muted = false;

	constructor()
	{
		super();
		elements.push(this);
	}

	/** @brief Reset the simulated media clock for a new URL. */
	load()
	{
		this.currentTime = 0;
	}

	/** @brief Emit the native start notifications. */
	async play()
	{
		this.paused = false;
		this.dispatchEvent(new Event('play'));
		this.dispatchEvent(new Event('playing'));
	}

	/** @brief Notify only on a transition into the paused state. */
	pause()
	{
		if (!this.paused)
		{
			this.paused = true;
			this.dispatchEvent(new Event('pause'));
		}
	}
}

/** @brief Create a controller marker with archived duration and clip identity. */
function marker(id)
{
	const element = new EventTarget();
	element.dataset = {clipId: String(id), stream: '/play/' + id};
	element.parentElement = {dataset: {durationSeconds: '8'}};
	element.closest = () => ({
		dataset: {globalBar: '1', barPlay: 'Play', barPause: 'Pause', barSpeed: 'Speed', barSeek: 'Seek', barLabel: 'Player'},
		style: {getPropertyValue: () => ''},
	});
	element.hasAttribute = name => name === 'data-audioarchive-custom-audio';
	return playbackFor(element);
}

globalThis.Audio = Media;
globalThis.requestAnimationFrame = () => 1;
/** @brief Supply only the DOM operations used to construct the bottom controls. */
const nodes = [];
function node(tag)
{
	const element = new EventTarget();
	element.tag = tag;
	element.dataset = {};
	element.attributes = new Map();
	element.setAttribute = (key, value) => element.attributes.set(key, value);
	element.getAttribute = key => element.attributes.get(key);
	element.removeAttribute = key => element.attributes.delete(key);
	element.appendChild = child => child;
	element.style = {setProperty() {}};
	nodes.push(element);
	return element;
}
globalThis.document = {createElement: node, body: {append() {}}};
const row = marker(1);
const featured = marker(1);
const playlist = marker(2);
let duplicatesPlaying = 0;
featured.addEventListener('playing', () => duplicatesPlaying++);
assert.equal(elements.length, 0);
row.currentTime = 2;
await playNormalized(row, 1);
assert.equal(duplicatesPlaying, 1);
const bottomToggle = nodes.find(element => element.tag === 'button');
const bottomSeek = nodes.find(element => element.max === '1000');
assert.equal(bottomToggle.getAttribute('aria-label'), 'Pause');
bottomSeek.value = 500;
bottomSeek.dispatchEvent(new Event('input'));
assert.equal(featured.currentTime, 4);
bottomToggle.dispatchEvent(new Event('click'));
assert.equal(row.paused, true);
bottomToggle.dispatchEvent(new Event('click'));
assert.equal(row.paused, false);
assert.equal(row.isPlaybackOwner, true);
assert.equal(featured.isPlaybackOwner, false);
assert.equal(featured.currentTime, 4);
featured.currentTime = 3;
assert.equal(row.currentTime, 3);
featured.playbackRate = .75;
assert.equal(row.playbackRate, .75);
featured.pause();
assert.equal(row.paused, true);
const pitch = nodes.find(node => node.min === '-2');
pitch.value = '.04';
pitch.dispatchEvent(new Event('input'));
assert.equal(row.playbackRate, 1);
const volume = nodes.find(node => node.className === 'audioarchive-bar-volume');
const mute = nodes.find(node => node.className === 'audioarchive-bar-mute');
volume.value = '.65';
volume.dispatchEvent(new Event('input'));
mute.dispatchEvent(new Event('click'));
assert.equal(row.muted, true);
mute.dispatchEvent(new Event('click'));
assert.equal(row.muted, false);
assert.equal(row.volume, .65);
pitch.value = '1';
pitch.dispatchEvent(new Event('input'));
await playNormalized(playlist, 1);
assert.equal(playlist.playbackRate, 2);
assert.equal(elements.length, 1);
assert.equal(row.currentTime, 0);
assert.equal(featured.paused, true);
row.pause();
assert.equal(playlist.paused, false);
playlist.src = '/play/3';
playlist.dataset.clipId = '3';
assert.equal(playlist.paused, true);
await playNormalized(playlist, 1);
assert.equal(elements[0].src, '/play/3');
assert.equal(elements.length, 1);
setPlayerPitch(playlist, .8);
playlist.src = '/play/4';
playlist.dataset.clipId = '4';
await playNormalized(playlist, 1);
assert.equal(playlist.playbackRate, .8);
assert.equal(shouldRestart(.75), false);
assert.equal(shouldRestart(.751), true);
assert.equal(shouldRestart(1.5, '2'), false);
assert.equal(shouldRestart(.01, '0'), true);
console.log('Single transport, synchronized controls, independent inactive clips and playlist replacement passed.');
