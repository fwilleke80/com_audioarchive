import {setPlayerPitch, shouldRestart, playbackFor, playNormalized, updateNormalization, validGain} from './page-playback.js?v=0.19.9';
/**
 * @brief Manage all shared Punga Audio Archive player presentations and legacy play buttons.
 */
const initialiseAudioArchivePlayers = () =>
{
	let activeAudio = null;
	let activeButton = null;
	let activeCustomPlayer = null;
	const countedClipIds = new Set();
	const animationFrames = new WeakMap();
	const waveformStates = new WeakMap();
	const spectrogramStates = new WeakMap();
	const frequencyProfileStates = new WeakMap();

	const getArchiveRoot = (element) => element.closest('.com-audioarchive');

	const announce = (element, type, title = '') =>
	{
		const root = getArchiveRoot(element);
		const status = root?.querySelector('[data-audioarchive-status]');

		if (!root || !status)
		{
			return;
		}

		const template = root.dataset[`audioarchiveStatus${type}`] || '';
		if (template) status.textContent = template.replace('%s', () => title);
	};

	const recordPlay = (element, clipId) =>
	{
		const id = Number.parseInt(String(clipId || ''), 10);
		const root = getArchiveRoot(element);
		const url = root?.dataset.audioarchivePlayCountUrl || '';
		const tokenName = root?.dataset.audioarchiveTokenName || '';

		if (!Number.isInteger(id) || id <= 0 || url === '' || tokenName === '' || countedClipIds.has(id))
		{
			return;
		}

		countedClipIds.add(id);
		const body = new URLSearchParams();
		body.set('id', String(id));
		body.set(tokenName, '1');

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
			// Counting is informational and must never interrupt playback.
		});
	};

	const formatTime = (seconds) =>
	{
		if (!Number.isFinite(seconds) || seconds < 0)
		{
			return '0:00';
		}

		const rounded = Math.floor(seconds);
		const hours = Math.floor(rounded / 3600);
		const minutes = Math.floor((rounded % 3600) / 60);
		const remainingSeconds = rounded % 60;

		if (hours > 0)
		{
			return `${hours}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
		}

		return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
	};

	const getProgress = (audio, currentTime = audio.currentTime) => Number.isFinite(audio.duration) && audio.duration > 0
		? Math.min(1, Math.max(0, currentTime / audio.duration))
		: 0;

	const setButtonState = (button, playing) =>
	{
		const playLabel = button.dataset.playLabel || button.getAttribute('aria-label') || '';
		const pauseLabel = button.dataset.pauseLabel || playLabel;
		button.classList.toggle('is-playing', playing);
		button.setAttribute('aria-pressed', playing ? 'true' : 'false');
		button.setAttribute('aria-label', playing ? pauseLabel : playLabel);
		button.title = playing ? pauseLabel : playLabel;
		const icon = button.querySelector('[data-audioarchive-icon]');

		if (icon instanceof HTMLElement)
		{
			icon.textContent = playing ? '❚❚' : '▶';
		}
	};

	const setProgress = (button, audio) =>
	{
		button.style.setProperty('--audioarchive-progress', `${getProgress(audio) * 360}deg`);
	};

	const getCustomPlayerAudio = (player) => playbackFor(player.closest('[data-audioarchive-custom-player]')?.querySelector('[data-audioarchive-custom-audio]'));

	const configureVarispeedPitch = (audio) =>
	{
		if ('preservesPitch' in audio)
		{
			audio.preservesPitch = false;
		}

		if ('webkitPreservesPitch' in audio)
		{
			audio.webkitPreservesPitch = false;
		}

		if ('mozPreservesPitch' in audio)
		{
			audio.mozPreservesPitch = false;
		}
	};

	const initialisePlayerVarispeed = (player, audio, initialOctaves = 0) =>
	{
		const range = player.querySelector('[data-audioarchive-varispeed-range]');
		const reset = player.querySelector('[data-audioarchive-varispeed-reset]');
		const output = player.querySelector('[data-audioarchive-varispeed-value]');

		if (!(range instanceof HTMLInputElement) || !(reset instanceof HTMLButtonElement) || !(output instanceof HTMLElement))
		{
			return;
		}

		const centreSnap = 0.05;
		const normalLabel = range.dataset.normalLabel || 'Normal';
		const octaveLabel = range.dataset.octaveLabel || 'oct';

		const apply = (requestedOctaves, write = true, explicit = true) =>
		{
			let octaves = Math.max(-2, Math.min(2, requestedOctaves));

			if (Math.abs(octaves) <= centreSnap)
			{
				octaves = 0;
			}

			const rate = 2 ** octaves;
			range.value = octaves.toFixed(3);
			configureVarispeedPitch(audio);
			if (write && explicit) setPlayerPitch(audio, rate);
            else if (write) audio.playbackRate = rate;

			if (octaves === 0)
			{
				output.textContent = `${normalLabel} · 1.00×`;
				return;
			}

			const signedOctaves = `${octaves > 0 ? '+' : '−'}${Math.abs(octaves).toFixed(2)}`;
			output.textContent = `${signedOctaves} ${octaveLabel} · ${rate.toFixed(2)}×`;
		};

		range.addEventListener('input', () =>
		{
			const value = Number.parseFloat(range.value);

			if (Number.isFinite(value))
			{
				apply(value);
			}
		});

		reset.addEventListener('click', () => apply(0));
		audio.addEventListener('ratechange', () => apply(Math.log2(audio.playbackRate), false));
		apply(audio.isSelected ? Math.log2(audio.playbackRate) : initialOctaves, !audio.isSelected, false);
	};

	const getClipDetailUrlState = () =>
	{
		if (!document.querySelector('[data-audioarchive-clip-return]'))
		{
			return {start: null, pitch: null};
		}

		const parameters = new URLSearchParams(window.location.search);
		const rawStart = parameters.get('start') ?? parameters.get('t');
		const rawPitch = parameters.get('pitch');
		const start = rawStart === null ? null : Number.parseFloat(rawStart);
		const pitch = rawPitch === null ? null : Number.parseFloat(rawPitch);

		return {
			start: Number.isFinite(start) && start >= 0 ? start : null,
			pitch: Number.isFinite(pitch) ? Math.max(-2, Math.min(2, pitch)) : null,
		};
	};

	const applyInitialStartTime = (audio, start) =>
	{
		if (!Number.isFinite(start) || start < 0)
		{
			return;
		}

		const apply = () =>
		{
			const maximum = Number.isFinite(audio.duration) && audio.duration > 0
				? Math.max(0, audio.duration - 0.001)
				: start;
			audio.currentTime = Math.min(start, maximum);
		};

		if (audio.dataset.stream || audio.readyState >= 1)
		{
			apply();
		}
		else
		{
			audio.addEventListener('loadedmetadata', apply, {once: true});
		}
	};

	const clipDetailUrlState = getClipDetailUrlState();

	const setCustomPlayerState = (player, playing) =>
	{
		const button = player.querySelector('[data-audioarchive-custom-toggle]');
		const playIcon = player.querySelector('[data-audioarchive-icon-play]');
		const pauseIcon = player.querySelector('[data-audioarchive-icon-pause]');

		if (!(button instanceof HTMLButtonElement))
		{
			return;
		}

		const playLabel = button.dataset.playLabel || button.getAttribute('aria-label') || '';
		const pauseLabel = button.dataset.pauseLabel || playLabel;
		player.classList.toggle('is-playing', playing);
		button.setAttribute('aria-pressed', playing ? 'true' : 'false');
		button.setAttribute('aria-label', playing ? pauseLabel : playLabel);
		button.title = playing ? pauseLabel : playLabel;

		if (playIcon instanceof HTMLElement)
		{
			playIcon.hidden = playing;
		}

		if (pauseIcon instanceof HTMLElement)
		{
			pauseIcon.hidden = !playing;
		}
	};

	const selectAnalysisPanel = (player, analysisType) =>
	{
		const panels = Array.from(player.querySelectorAll('[data-audioarchive-analysis-panel]'))
			.filter((panel) => panel instanceof HTMLElement && panel.dataset.analysisUnavailable !== 'true');
		const switcher = player.querySelector('.audioarchive-custom-player-analysis-switch');

		if (panels.length === 0)
		{
			const analysis = player.querySelector('[data-audioarchive-player-analysis]');

			if (analysis instanceof HTMLElement)
			{
				analysis.hidden = true;
			}

			player.classList.remove('has-analysis');
			player.classList.add('no-analysis');
			return;
		}

		player.classList.add('has-analysis');
		player.classList.remove('no-analysis');
		const selected = panels.find((panel) => panel.dataset.audioarchiveAnalysisPanel === analysisType) || panels[0];

		panels.forEach((panel) =>
		{
			panel.hidden = panel !== selected;
		});

		if (selected.dataset.audioarchiveAnalysisPanel === 'waveform')
		{
			requestAnimationFrame(() =>
			{
				const audio = getCustomPlayerAudio(player);
				const waveform = player.querySelector('[data-audioarchive-player-waveform]');
				const state = waveform instanceof HTMLElement ? waveformStates.get(waveform) : null;

				if (!audio || !state)
				{
					return;
				}

				state.width = 0;
				state.height = 0;
				drawPlayerWaveform(player, audio);
			});
		}

		if (selected.dataset.audioarchiveAnalysisPanel === 'frequency_profile')
		{
			requestAnimationFrame(() =>
			{
				const profile = player.querySelector('[data-audioarchive-player-frequency-profile]');
				const state = profile instanceof HTMLElement ? frequencyProfileStates.get(profile) : null;

				if (!state)
				{
					return;
				}

				state.width = 0;
				state.height = 0;
				drawPlayerFrequencyProfile(player, state);
			});
		}

		if (switcher instanceof HTMLElement)
		{
			switcher.hidden = panels.length < 2;
			switcher.querySelectorAll('[data-audioarchive-analysis-switch]').forEach((button) =>
			{
				if (!(button instanceof HTMLButtonElement))
				{
					return;
				}

				const active = button.dataset.audioarchiveAnalysisSwitch === selected.dataset.audioarchiveAnalysisPanel;
				button.classList.toggle('is-active', active);
				button.setAttribute('aria-pressed', active ? 'true' : 'false');
			});
		}
	};

	const markAnalysisUnavailable = (player, panel) =>
	{
		if (panel instanceof HTMLElement)
		{
			const analysisType = panel.dataset.audioarchiveAnalysisPanel || '';
			panel.dataset.analysisUnavailable = 'true';
			panel.hidden = true;

			if (analysisType !== '')
			{
				const button = player.querySelector(`[data-audioarchive-analysis-switch="${analysisType}"]`);

				if (button instanceof HTMLButtonElement)
				{
					button.hidden = true;
				}
			}
		}

		selectAnalysisPanel(player, '');
	};

	/** @brief Draw original PCM peaks using the clip playback gain without modifying the cached data. */
	const drawPeakLayer = (canvas, peaks, color, width, height, ratio, gain) =>
	{
		canvas.width = Math.max(1, Math.round(width * ratio));
		canvas.height = Math.max(1, Math.round(height * ratio));
		const context = canvas.getContext('2d');

		if (!context)
		{
			return;
		}

		context.setTransform(ratio, 0, 0, ratio, 0, 0);
		context.clearRect(0, 0, width, height);
		const centre = height / 2;
		const amplitude = Math.max(1, centre - 3);
		context.strokeStyle = color;
		context.lineWidth = Math.max(1, width / peaks.length * 0.72);
		context.beginPath();

		peaks.forEach((pair, index) =>
		{
			const minimum = Math.max(-1, Math.min(1, (Number(pair[0]) || 0) / 32768 * gain));
			const maximum = Math.max(-1, Math.min(1, (Number(pair[1]) || 0) / 32768 * gain));
			const x = ((index + 0.5) / peaks.length) * width;
			context.moveTo(x, centre - maximum * amplitude);
			context.lineTo(x, centre - minimum * amplitude);
		});

		context.stroke();
	};

	const prepareWaveformLayers = (player, state) =>
	{
		const canvas = state.canvas;
		const waveform = canvas.closest('[data-audioarchive-player-waveform]');

		if (!(waveform instanceof HTMLElement) || waveform.hidden)
		{
			return false;
		}

		/*
		 * CSS owns the visible canvas dimensions. Never write a measured hidden
		 * width back as an inline style: a hidden panel measures zero pixels and
		 * would otherwise remain collapsed after it is shown again.
		 */
		canvas.style.removeProperty('width');
		canvas.style.removeProperty('height');
		state.playedCanvas.style.removeProperty('width');
		state.playedCanvas.style.removeProperty('height');
		const bounds = canvas.getBoundingClientRect();
		const width = Math.round(bounds.width);
		const height = Math.round(bounds.height);

		if (width <= 1 || height <= 1)
		{
			return false;
		}

		const ratio = Math.max(1, window.devicePixelRatio || 1);
		const gain = validGain(player.dataset.normalizationGain);

		if (state.width === width && state.height === height && state.ratio === ratio && state.gain === gain)
		{
			return true;
		}

		state.width = width;
		state.height = height;
		state.ratio = ratio;
		state.gain = gain;
		canvas.width = Math.max(1, Math.round(width * ratio));
		canvas.height = Math.max(1, Math.round(height * ratio));
		const styles = getComputedStyle(player);
		const unplayed = styles.getPropertyValue('--audioarchive-waveform-unplayed').trim() || '#6c757d';
		const played = styles.getPropertyValue('--audioarchive-waveform-played').trim() || '#0d6efd';
		drawPeakLayer(state.canvas, state.peaks, unplayed, width, height, ratio, gain);
		drawPeakLayer(state.playedCanvas, state.peaks, played, width, height, ratio, gain);

		return true;
	};

	const drawPlayerWaveform = (player, audio, currentTime = audio.currentTime) =>
	{
		const waveform = player.querySelector('[data-audioarchive-player-waveform]');
		const state = waveform instanceof HTMLElement ? waveformStates.get(waveform) : null;

		if (!state)
		{
			return;
		}

		if (waveform.hidden)
		{
			return;
		}

		if ((state.width <= 1 || state.height <= 1) && !prepareWaveformLayers(player, state))
		{
			return;
		}

		const progress = getProgress(audio, currentTime);
		state.playedCanvas.style.clipPath = `inset(0 ${Math.max(0, (1 - progress) * 100)}% 0 0)`;
		state.playhead.style.left = `${progress * 100}%`;
		state.playhead.hidden = !(progress > 0 && progress < 1);
	};

	const initialisePlayerWaveform = (player, audio) =>
	{
		const waveform = player.querySelector('[data-audioarchive-player-waveform]');

		if (!(waveform instanceof HTMLElement))
		{
			return;
		}

		const canvas = waveform.querySelector('canvas');
		const status = waveform.querySelector('[data-audioarchive-waveform-status]');
		const url = waveform.dataset.waveformUrl || '';

		if (!(canvas instanceof HTMLCanvasElement) || url === '')
		{
			player.classList.remove('has-waveform');
			player.classList.add('no-waveform');
			markAnalysisUnavailable(player, waveform);
			return;
		}

		fetch(url, {
			credentials: 'same-origin',
			signal: player.analysisLifetime?.signal,
			headers: {
				'Accept': 'application/json',
			},
		})
			.then((response) =>
			{
				if (!response.ok)
				{
					throw new Error(`HTTP ${response.status}`);
				}

				return response.json();
			})
			.then((data) =>
			{
				if (player.analysisLifetime?.signal.aborted) return;
				if (data?.dataFormat !== 'json-peaks-v1' || !Array.isArray(data.peaks))
				{
					throw new Error('Unsupported waveform data.');
				}

				const peaks = data.peaks.filter((pair) => Array.isArray(pair) && pair.length >= 2);

				if (peaks.length === 0)
				{
					throw new Error('Waveform data is empty.');
				}

				waveformStates.set(waveform, {
					canvas,
					peaks,
					playedCanvas: document.createElement('canvas'),
					playhead: document.createElement('span'),
					width: 0,
					height: 0,
					ratio: 0,
				});
				const state = waveformStates.get(waveform);

				if (!state)
				{
					throw new Error('Waveform state could not be created.');
				}

				state.playedCanvas.className = 'audioarchive-custom-player-waveform-played';
				state.playedCanvas.setAttribute('aria-hidden', 'true');
				state.playhead.className = 'audioarchive-custom-player-waveform-playhead';
				state.playhead.setAttribute('aria-hidden', 'true');
				waveform.insertBefore(state.playedCanvas, status);
				waveform.insertBefore(state.playhead, status);

				if (status instanceof HTMLElement)
				{
					status.hidden = true;
				}

				drawPlayerWaveform(player, audio);

				if ('ResizeObserver' in window)
				{
					const observer = new ResizeObserver(() =>
					{
						if (!waveform.hidden)
						{
							state.width = 0;
							state.height = 0;
							drawPlayerWaveform(player, audio);
						}
					});
					observer.observe(waveform);
					player.analysisLifetime?.signal.addEventListener('abort', () => observer.disconnect(), {once: true});
				}
				else
				{
					window.addEventListener('resize', () =>
					{
						state.width = 0;
						state.height = 0;
						drawPlayerWaveform(player, audio);
					}, {signal: player.analysisLifetime?.signal});
				}

				canvas.addEventListener('click', (event) =>
				{
					if (!Number.isFinite(audio.duration) || audio.duration <= 0)
					{
						return;
					}

					const bounds = canvas.getBoundingClientRect();
					const progress = bounds.width > 0
						? Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width))
						: 0;
					audio.currentTime = progress * audio.duration;
					drawPlayerWaveform(player, audio);
				});
			})
			.catch(() =>
			{
				player.classList.remove('has-waveform');
				player.classList.add('no-waveform');
				markAnalysisUnavailable(player, waveform);
			});
	};

	const drawPlayerSpectrogram = (player, audio, currentTime = audio.currentTime) =>
	{
		const spectrogram = player.querySelector('[data-audioarchive-player-spectrogram]');
		const state = spectrogram instanceof HTMLElement ? spectrogramStates.get(spectrogram) : null;

		if (!state)
		{
			return;
		}

		const progress = getProgress(audio, currentTime);
		state.playhead.style.left = `${progress * 100}%`;
		state.playhead.hidden = !(progress > 0 && progress < 1);
	};

	const initialisePlayerSpectrogram = (player, audio) =>
	{
		const spectrogram = player.querySelector('[data-audioarchive-player-spectrogram]');

		if (!(spectrogram instanceof HTMLElement))
		{
			return;
		}

		const image = spectrogram.querySelector('[data-audioarchive-spectrogram-image]');
		const playhead = spectrogram.querySelector('[data-audioarchive-spectrogram-playhead]');
		const status = spectrogram.querySelector('[data-audioarchive-spectrogram-status]');
		const url = spectrogram.dataset.spectrogramUrl || '';

		if (!(image instanceof HTMLImageElement) || !(playhead instanceof HTMLElement) || url === '')
		{
			player.classList.remove('has-spectrogram');
			player.classList.add('no-spectrogram');
			markAnalysisUnavailable(player, spectrogram);
			return;
		}

		image.addEventListener('load', () =>
		{
			spectrogramStates.set(spectrogram, { image, playhead });

			if (status instanceof HTMLElement)
			{
				status.hidden = true;
			}

			drawPlayerSpectrogram(player, audio);
		});

		image.addEventListener('error', () =>
		{
			player.classList.remove('has-spectrogram');
			player.classList.add('no-spectrogram');
			markAnalysisUnavailable(player, spectrogram);
		});

		spectrogram.addEventListener('click', (event) =>
		{
			if (!Number.isFinite(audio.duration) || audio.duration <= 0)
			{
				return;
			}

			const bounds = spectrogram.getBoundingClientRect();
			const progress = bounds.width > 0
				? Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width))
				: 0;
			audio.currentTime = progress * audio.duration;
			drawPlayerSpectrogram(player, audio);
		});

		image.src = url;
	};

	const formatProfileFrequency = (frequency) =>
	{
		if (!Number.isFinite(frequency) || frequency < 0)
		{
			return '0';
		}

		if (frequency >= 1000)
		{
			return `${Number.parseFloat((frequency / 1000).toFixed(frequency >= 10000 ? 0 : 1))}k`;
		}

		return String(Math.round(frequency));
	};

	/** @brief Place readable frequency ticks against the actual sampled frequency axis. */
	const getProfileTicks = (frequencies, left, plotWidth, context) =>
	{
		const minimum = frequencies[0];
		const maximum = frequencies[frequencies.length - 1];
		const labelFor = (frequency) => frequency >= 1000
			? `${Number.parseFloat((frequency / 1000).toFixed(2))} kHz`
			: `${Number.parseFloat(frequency.toFixed(2))} Hz`;
		const makeTick = (frequency, x) =>
		{
			const label = labelFor(frequency);
			const width = context.measureText(label).width;
			const labelX = Math.max(left, Math.min(left + plotWidth - width, x - width / 2));

			return {frequency, x, label, labelX, width};
		};
		const first = makeTick(minimum, left);
		const last = makeTick(maximum, left + plotWidth);
		const ticks = [first];

		if (last.labelX < first.labelX + first.width + 10)
		{
			return ticks;
		}

		for (let exponent = -2; exponent <= 6; exponent += 1)
		{
			for (const multiplier of [1, 2, 5])
			{
				const frequency = multiplier * (10 ** exponent);

				if (frequency <= minimum || frequency >= maximum)
				{
					continue;
				}

				let index = 1;
				while (index < frequencies.length - 1 && frequencies[index] < frequency)
				{
					index += 1;
				}

				const span = frequencies[index] - frequencies[index - 1];
				const fraction = span > 0 ? (frequency - frequencies[index - 1]) / span : 0;
				const x = left + ((index - 1 + fraction) / (frequencies.length - 1)) * plotWidth;
				const tick = makeTick(frequency, x);
				const previous = ticks[ticks.length - 1];

				if (tick.labelX >= previous.labelX + previous.width + 10
					&& tick.labelX + tick.width + 10 <= last.labelX)
				{
					ticks.push(tick);
				}
			}
		}

		ticks.push(last);

		return ticks;
	};

	const drawPlayerFrequencyProfile = (player, state) =>
	{
		const profile = state.canvas.closest('[data-audioarchive-player-frequency-profile]');

		if (!(profile instanceof HTMLElement) || profile.hidden)
		{
			return;
		}

		state.canvas.style.removeProperty('width');
		state.canvas.style.removeProperty('height');
		const bounds = state.canvas.getBoundingClientRect();
		const width = Math.round(bounds.width);
		const height = Math.round(bounds.height);
		const ratio = Math.max(1, window.devicePixelRatio || 1);

		if (width <= 1 || height <= 1)
		{
			return;
		}

		if (state.width === width && state.height === height && state.ratio === ratio)
		{
			return;
		}

		state.width = width;
		state.height = height;
		state.ratio = ratio;
		state.canvas.width = Math.max(1, Math.round(width * ratio));
		state.canvas.height = Math.max(1, Math.round(height * ratio));
		const context = state.canvas.getContext('2d');

		if (!context)
		{
			return;
		}

		const styles = getComputedStyle(player);
		const background = styles.getPropertyValue('--audioarchive-frequency-profile-background').trim() || '#111827';
		const fill = styles.getPropertyValue('--audioarchive-frequency-profile-fill').trim() || '#0d6efd';
		const line = styles.getPropertyValue('--audioarchive-frequency-profile-line').trim() || '#8bb9fe';
		const grid = styles.getPropertyValue('--audioarchive-frequency-profile-grid').trim() || '#94a3b8';
		context.setTransform(ratio, 0, 0, ratio, 0, 0);
		context.clearRect(0, 0, width, height);
		context.fillStyle = background;
		context.fillRect(0, 0, width, height);
		const left = 42;
		const right = 8;
		const top = 24;
		const bottom = 19;
		const plotWidth = Math.max(1, width - left - right);
		const plotHeight = Math.max(1, height - top - bottom);
		context.strokeStyle = grid;
		context.lineWidth = 1;
		context.globalAlpha = 0.28;
		context.beginPath();

		for (let division = 0; division <= 4; division += 1)
		{
			const y = top + (plotHeight * division / 4);
			context.moveTo(left, y);
			context.lineTo(left + plotWidth, y);
		}

		context.font = '600 10px system-ui, sans-serif';
		const ticks = getProfileTicks(state.frequencies, left, plotWidth, context);
		for (const tick of ticks)
		{
			context.moveTo(tick.x, top);
			context.lineTo(tick.x, top + plotHeight);
		}

		context.stroke();
		context.globalAlpha = 1;
		const points = state.levels.map((level, index) =>
		{
			const x = left + (index / Math.max(1, state.levels.length - 1)) * plotWidth;
			const normalised = Math.min(1, Math.max(0, 1 + (Number(level) / state.dynamicRange)));
			const y = top + ((1 - normalised) * plotHeight);

			return [x, y];
		});

		context.beginPath();
		context.moveTo(points[0][0], top + plotHeight);
		points.forEach(([x, y]) => context.lineTo(x, y));
		context.lineTo(points[points.length - 1][0], top + plotHeight);
		context.closePath();
		context.fillStyle = fill;
		context.globalAlpha = 0.46;
		context.fill();
		context.globalAlpha = 1;
		context.beginPath();
		points.forEach(([x, y], index) =>
		{
			if (index === 0)
			{
				context.moveTo(x, y);
			}
			else
			{
				context.lineTo(x, y);
			}
		});
		context.strokeStyle = line;
		context.lineWidth = 1.6;
		context.stroke();
		context.fillStyle = grid;
		context.font = '600 10px system-ui, sans-serif';
		context.textBaseline = 'bottom';
		context.globalAlpha = 0.88;
		for (const tick of ticks)
		{
			context.fillText(tick.label, tick.labelX, height - 2);
		}
		context.globalAlpha = 1;
		context.fillText(profile.dataset.levelLabel || 'dB relative', left, 15);
		for (let division = 0; division <= 4; division += 1)
		{
			const label = String(Math.round(-state.dynamicRange * division / 4));
			context.fillText(label, left - context.measureText(label).width - 6, top + plotHeight * division / 4 + 5);
		}
		const peakIndex = state.levels.indexOf(Math.max(...state.levels));
		const selectedIndex = state.selectedIndex ?? peakIndex;
		const [peakX, peakY] = points[peakIndex];
		context.fillStyle = line;
		context.fillRect(peakX - 3, peakY - 3, 6, 6);
		const peakLabel = `${profile.dataset.peakLabel || 'Peak'}: ${formatProfileFrequency(state.frequencies[peakIndex])} Hz`;
		context.fillText(peakLabel, Math.max(left, Math.min(left + plotWidth - context.measureText(peakLabel).width, peakX + 6)), top + 15);
		if (state.selectedIndex !== undefined)
		{
			const [x, y] = points[selectedIndex];
			context.beginPath();
			context.moveTo(x, top);
			context.lineTo(x, top + plotHeight);
			context.stroke();
			context.fillRect(x - 3, y - 3, 6, 6);
		}
		const readout = profile.querySelector('[data-profile-readout]');
		if (readout)
		{
			readout.textContent = `${Math.round(state.frequencies[selectedIndex])} Hz · ${Number(state.levels[selectedIndex]).toFixed(1)} dB`;
		}
	};

	const initialisePlayerFrequencyProfile = (player) =>
	{
		const profile = player.querySelector('[data-audioarchive-player-frequency-profile]');

		if (!(profile instanceof HTMLElement))
		{
			return;
		}

		const canvas = profile.querySelector('canvas');
		const status = profile.querySelector('[data-audioarchive-frequency-profile-status]');
		const url = profile.dataset.frequencyProfileUrl || '';

		if (!(canvas instanceof HTMLCanvasElement) || url === '')
		{
			player.classList.remove('has-frequency-profile');
			player.classList.add('no-frequency-profile');
			markAnalysisUnavailable(player, profile);
			return;
		}

		fetch(url, {
			credentials: 'same-origin',
			signal: player.analysisLifetime?.signal,
			headers: {
				'Accept': 'application/json',
			},
		})
			.then((response) =>
			{
				if (!response.ok)
				{
					throw new Error(`HTTP ${response.status}`);
				}

				return response.json();
			})
			.then((data) =>
			{
				if (player.analysisLifetime?.signal.aborted) return;
				if (
					data?.dataFormat !== 'json-frequency-profile-v1'
					|| !Array.isArray(data.frequenciesHz)
					|| !Array.isArray(data.levelsDb)
					|| data.frequenciesHz.length < 2
					|| data.frequenciesHz.length !== data.levelsDb.length
				)
				{
					throw new Error('Unsupported frequency-profile data.');
				}

				const frequencies = data.frequenciesHz.map(Number);
				const levels = data.levelsDb.map(Number);

				if (!frequencies.every(Number.isFinite) || !levels.every(Number.isFinite))
				{
					throw new Error('Frequency-profile data contains invalid values.');
				}

				const state = {
					canvas,
					frequencies,
					levels,
					dynamicRange: Math.max(1, Number(data.dynamicRangeDb) || 80),
					width: 0,
					height: 0,
					ratio: 0,
				};
				frequencyProfileStates.set(profile, state);
				/** @brief Inspect profile samples without interfering with page scrolling. */
				const inspect = (event) =>
				{
					const bounds = canvas.getBoundingClientRect();
					const fraction = Math.max(0, Math.min(1, (event.clientX - bounds.left - 42) / Math.max(1, bounds.width - 50)));
					state.selectedIndex = Math.round(fraction * (levels.length - 1));
					state.width = 0;
					drawPlayerFrequencyProfile(player, state);
				};
				canvas.addEventListener('pointermove', inspect);
				canvas.addEventListener('pointerdown', inspect);
				canvas.addEventListener('pointerleave', () =>
				{
					delete state.selectedIndex;
					state.width = 0;
					drawPlayerFrequencyProfile(player, state);
				});
				canvas.addEventListener('keydown', (event) =>
				{
					if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
					event.preventDefault();
					const current = state.selectedIndex ?? 0;
					state.selectedIndex = event.key === 'Home' ? 0 : event.key === 'End' ? levels.length - 1
						: Math.max(0, Math.min(levels.length - 1, current + (event.key === 'ArrowRight' ? 1 : -1)));
					state.width = 0;
					drawPlayerFrequencyProfile(player, state);
				});


				if (status instanceof HTMLElement)
				{
					const template = profile.dataset.summaryTemplate || 'Peak: %1$s Hz · Centroid: %2$s Hz';
					status.textContent = template
						.replace('%1$s', String(Math.round(Number(data.dominantFrequencyHz) || 0)))
						.replace('%2$s', String(Math.round(Number(data.spectralCentroidHz) || 0)));
					status.classList.add('is-frequency-profile-summary');
				}

				drawPlayerFrequencyProfile(player, state);

				if ('ResizeObserver' in window)
				{
					const observer = new ResizeObserver(() =>
					{
						if (!profile.hidden)
						{
							state.width = 0;
							state.height = 0;
							drawPlayerFrequencyProfile(player, state);
						}
					});
					observer.observe(profile);
					player.analysisLifetime?.signal.addEventListener('abort', () => observer.disconnect(), {once: true});
				}
				else
				{
					window.addEventListener('resize', () =>
					{
						state.width = 0;
						state.height = 0;
						drawPlayerFrequencyProfile(player, state);
					}, {signal: player.analysisLifetime?.signal});
				}
			})
			.catch(() =>
			{
				player.classList.remove('has-frequency-profile');
				player.classList.add('no-frequency-profile');
				markAnalysisUnavailable(player, profile);
			});
	};

	const initialiseAnalysisSwitcher = (player) =>
	{
		player.querySelectorAll('[data-audioarchive-analysis-switch]').forEach((button) =>
		{
			if (!(button instanceof HTMLButtonElement))
			{
				return;
			}

			button.addEventListener('click', () =>
			{
				selectAnalysisPanel(player, button.dataset.audioarchiveAnalysisSwitch || '');
			});
		});

		selectAnalysisPanel(player, player.dataset.preferredAnalysisView || 'waveform');
	};

	const updateCustomPlayerVisualProgress = (player, audio, currentTime = audio.currentTime) =>
	{
		const seek = player.querySelector('[data-audioarchive-custom-seek]');
		const hasDuration = Number.isFinite(audio.duration) && audio.duration > 0;
		const progress = getProgress(audio, currentTime);

		player.style.setProperty('--audioarchive-player-progress', `${progress * 100}%`);

		if (seek instanceof HTMLInputElement)
		{
			seek.disabled = !hasDuration;
			seek.value = String(Math.round(progress * 1000));
		}

		drawPlayerWaveform(player, audio, currentTime);
		drawPlayerSpectrogram(player, audio, currentTime);
	};

	const updateCustomPlayerTimeDisplay = (player, audio) =>
	{
		const seek = player.querySelector('[data-audioarchive-custom-seek]');
		const currentTime = player.querySelector('[data-audioarchive-current-time]');
		const duration = player.querySelector('[data-audioarchive-duration]');
		const hasDuration = Number.isFinite(audio.duration) && audio.duration > 0;

		if (seek instanceof HTMLInputElement)
		{
			seek.setAttribute('aria-valuetext', `${formatTime(audio.currentTime)} / ${hasDuration ? formatTime(audio.duration) : '0:00'}`);
		}

		if (currentTime instanceof HTMLElement)
		{
			currentTime.textContent = formatTime(audio.currentTime);
		}

		if (duration instanceof HTMLElement)
		{
			duration.textContent = hasDuration ? formatTime(audio.duration) : formatTime(Number(player.dataset.durationSeconds) || 0);
		}
	};

	const updateCustomPlayerProgress = (player, audio) =>
	{
		updateCustomPlayerVisualProgress(player, audio);
		updateCustomPlayerTimeDisplay(player, audio);
	};

	const stopProgressAnimation = (player) =>
	{
		const frame = animationFrames.get(player);

		if (frame !== undefined)
		{
			cancelAnimationFrame(frame);
			animationFrames.delete(player);
		}
	};

	const startProgressAnimation = (player, audio) =>
	{
		stopProgressAnimation(player);
		const step = () =>
		{
			if (audio.paused || audio.ended)
			{
				animationFrames.delete(player);
				updateCustomPlayerProgress(player, audio);
				return;
			}

			/*
			 * The playback facade reads either the native media clock or the
			 * AudioContext clock used by normalised buffer playback. The animation
			 * frame only determines when the visual position is repainted.
			 */
			updateCustomPlayerVisualProgress(player, audio);
			animationFrames.set(player, requestAnimationFrame(step));
		};
		animationFrames.set(player, requestAnimationFrame(step));
	};

	const updateCustomPlayerMuteState = (player, audio) =>
	{
		const mute = player.querySelector('[data-audioarchive-custom-mute]');
		const volumeIcon = player.querySelector('[data-audioarchive-icon-volume]');
		const mutedIcon = player.querySelector('[data-audioarchive-icon-muted]');
		const isMuted = audio.muted || audio.volume <= 0;
        const slider = player.querySelector('[data-player-volume]');
        if (slider) slider.value = isMuted ? 0 : audio.volume;

		if (mute instanceof HTMLButtonElement)
		{
			const muteLabel = mute.dataset.muteLabel || mute.getAttribute('aria-label') || '';
			const unmuteLabel = mute.dataset.unmuteLabel || muteLabel;
			mute.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
			mute.setAttribute('aria-label', isMuted ? unmuteLabel : muteLabel);
			mute.title = isMuted ? unmuteLabel : muteLabel;
		}

		if (volumeIcon instanceof HTMLElement)
		{
			volumeIcon.hidden = isMuted;
		}

		if (mutedIcon instanceof HTMLElement)
		{
			mutedIcon.hidden = !isMuted;
		}
	};

	const stopActive = (exceptAudio = null) =>
	{
		if (exceptAudio?.hasAttribute('data-audioarchive-custom-audio') && activeAudio?.hasAttribute('data-audioarchive-custom-audio')) return;
		if (activeAudio && activeAudio !== exceptAudio)
		{
			activeAudio.pause();
			activeAudio.currentTime = 0;
		}

		if (activeButton && (!exceptAudio || activeButton.getAttribute('aria-controls') !== exceptAudio.id))
		{
			setButtonState(activeButton, false);
			activeButton.style.setProperty('--audioarchive-progress', '0deg');
		}

		if (activeCustomPlayer)
		{
			const customAudio = getCustomPlayerAudio(activeCustomPlayer);

			if (customAudio !== exceptAudio)
			{
				setCustomPlayerState(activeCustomPlayer, false);
				stopProgressAnimation(activeCustomPlayer);

				if (customAudio)
				{
					updateCustomPlayerProgress(activeCustomPlayer, customAudio);
				}
			}
		}

		if (activeAudio !== exceptAudio)
		{
			activeAudio = null;
			activeButton = null;
			activeCustomPlayer = null;
		}
	};

	document.querySelectorAll('[data-audioarchive-play]').forEach((button) =>
	{
		const audioId = button.getAttribute('aria-controls');
		const audio = playbackFor(audioId ? document.getElementById(audioId) : null);
		const title = button.dataset.clipTitle || '';
		const clipId = button.dataset.clipId || '';

		if (!(audio instanceof HTMLAudioElement))
		{
			button.disabled = true;
			return;
		}

		button.addEventListener('click', async () =>
		{
			if (!audio.paused)
			{
				audio.pause();
				return;
			}

			stopActive(audio);
			activeAudio = audio;
			activeButton = button;
			activeCustomPlayer = null;

			try
			{
				await playNormalized(audio, audio.closest('[data-audioarchive-custom-player]')?.dataset.normalizationGain || 1);
			}
			catch (error)
			{
				setButtonState(button, false);
				announce(button, 'Error', title);
				activeAudio = null;
				activeButton = null;
			}
		});

		audio.addEventListener('play', () =>
		{
			stopActive(audio);
			activeAudio = audio;
			activeButton = button;
			activeCustomPlayer = null;
			setButtonState(button, true);
			recordPlay(button, clipId);
			announce(button, 'Playing', title);
		});

		audio.addEventListener('pause', () =>
		{
			setButtonState(button, false);

			if (!audio.ended && audio.currentTime > 0)
			{
				announce(button, 'Paused', title);
			}
		});

		audio.addEventListener('timeupdate', () => setProgress(button, audio));
		audio.addEventListener('durationchange', () => setProgress(button, audio));

		audio.addEventListener('ended', () =>
		{
			setButtonState(button, false);
			button.style.setProperty('--audioarchive-progress', '0deg');
			activeAudio = null;
			activeButton = null;
		});

		audio.addEventListener('error', () =>
		{
			setButtonState(button, false);
			button.classList.add('has-error');
			button.setAttribute('aria-label', button.dataset.errorLabel || button.dataset.playLabel || button.getAttribute('aria-label') || '');
			announce(button, 'Error', title);
			activeAudio = null;
			activeButton = null;
		});
	});

    const archivePages = new WeakMap();
    const remotePlayers = new WeakMap();

    /** @brief Read playable rows in rendered order, combining responsive duplicates. */
    const readPage = (root) =>
    {
        if (archivePages.has(root)) return archivePages.get(root);
        const rows = new Map();
        for (const marker of root.querySelectorAll('[data-audioarchive-custom-audio]'))
        {
            if (marker.dataset.stream && !rows.has(marker.dataset.clipId))
                rows.set(marker.dataset.clipId, marker.closest('[data-audioarchive-custom-player]'));
        }
        const page = {rows: Array.from(rows.values()), previous: root.dataset.prevPage, next: root.dataset.nextPage};
        archivePages.set(root, page);
        return page;
    };

    /** @brief Reuse one hidden controller for a clip beyond the displayed archive page. */
    const playArchiveRow = (root, page, row) =>
    {
        const source = row.querySelector('[data-audioarchive-custom-audio]');
        const local = readPage(root).rows.find(entry => entry.querySelector('[data-audioarchive-custom-audio]').dataset.clipId === source.dataset.clipId);
        if (local)
        {
            initializeCustomPlayer(local);
            local.querySelector('[data-audioarchive-custom-toggle]').click();
            return;
        }
        let remote = remotePlayers.get(root);
        if (!remote)
        {
            const host = document.createElement('div');
            host.hidden = true;
            Object.assign(host.dataset, row.dataset);
            host.style.cssText = row.style.cssText;
            const marker = document.createElement('span');
            marker.setAttribute('data-audioarchive-custom-audio', '');
            host.append(marker);
            root.append(host);
            remote = {host, marker, audio: playbackFor(marker)};
            marker.addEventListener('play', () => recordPlay(host, marker.dataset.clipId));
            remotePlayers.set(root, remote);
        }
        remote.page = page;
        remote.audio.src = source.dataset.stream;
        Object.assign(remote.marker.dataset, source.dataset);
        remote.host.dataset.durationSeconds = row.dataset.durationSeconds;
        remote.audio.load();
        void playNormalized(remote.audio, row.dataset.normalizationGain).catch(() => announce(root, 'Error', source.dataset.clipTitle));
    };

    /** @brief Follow the archive's routed pagination only on an explicit skip. */
    const archiveNavigation = (player) =>
    {
        const root = player.closest('[data-player-archive]');
        if (!root) return null;
        const remote = remotePlayers.get(root);
        const page = remote?.host === player ? remote.page : readPage(root);
        const marker = player.querySelector('[data-audioarchive-custom-audio]');
        const index = page.rows.findIndex(row => row.querySelector('[data-audioarchive-custom-audio]').dataset.clipId === marker.dataset.clipId);
        if (index < 0) return null;
        const url = direction => direction < 0 ? page.previous : page.next;
        return {
            canMove: direction => Boolean(page.rows[index + direction] || url(direction)),
            async move(direction)
            {
                const request = {};
                root.navigationRequest = request;
                let target = page;
                let row = page.rows[index + direction];
                if (!row && url(direction))
                {
                    const clipId = marker.dataset.clipId;
                    const audio = playbackFor(marker);
                    const wasOwner = audio.isPlaybackOwner;
                    try
                    {
                        const response = await fetch(url(direction), {credentials: 'same-origin'});
                        if (!response.ok) throw new Error();
                        const html = new DOMParser().parseFromString(await response.text(), 'text/html');
                        const archive = html.querySelector('[data-player-archive]');
                        if (!archive) throw new Error();
                        target = readPage(archive);
                        row = direction < 0 ? target.rows.at(-1) : target.rows[0];
                    }
                    catch
                    {
                        announce(root, 'Error', marker.dataset.clipTitle);
                        return;
                    }
                    if (root.navigationRequest !== request || marker.dataset.clipId !== clipId || (wasOwner && !audio.isPlaybackOwner)) return;
                }
                if (row) playArchiveRow(root, target, row);
            },
        };
    };

    document.addEventListener('audioarchive:navigation', event =>
    {
        const player = event.target.closest('[data-global-bar]');
        if (!player) return;
        const previous = player.querySelector('[data-audioarchive-playlist-previous]');
        const next = player.querySelector('[data-audioarchive-playlist-next]');
        if (previous && next)
        {
            event.detail.register({
                canMove: direction => direction < 0 ? previous.dataset.hasPrevious === '1' : !next.disabled,
                move: direction => (direction < 0 ? previous : next).click(),
            });
        }
        else event.detail.register(archiveNavigation(player));
    });

	const initializedPlayers = new WeakSet();
	/** @brief Initialize each player once, including after responsive layout changes. */
	const initializeCustomPlayer = (player) =>
	{
		if (initializedPlayers.has(player)) return;
		initializedPlayers.add(player);
		const audio = getCustomPlayerAudio(player);
		const ui = player.querySelector('[data-audioarchive-custom-ui]');
		const toggle = player.querySelector('[data-audioarchive-custom-toggle]');
		const seek = player.querySelector('[data-audioarchive-custom-seek]');
		const mute = player.querySelector('[data-audioarchive-custom-mute]');

		if (!audio || !(ui instanceof HTMLElement) || !(toggle instanceof HTMLButtonElement))
		{
			player.classList.add('has-error');
			return;
		}

		ui.hidden = false;
		player.classList.add('is-enhanced');
		toggle.disabled = !audio.dataset.stream;
		const getTitle = () => audio.dataset.clipTitle || '';
		const getClipId = () => audio.dataset.clipId || '';
		updateCustomPlayerProgress(player, audio);
		updateCustomPlayerMuteState(player, audio);
		initialisePlayerWaveform(player, audio);
		initialisePlayerSpectrogram(player, audio);
		initialisePlayerFrequencyProfile(player);
		initialiseAnalysisSwitcher(player);
		const detail = player.closest('.com-audioarchive-detail-player');
		initialisePlayerVarispeed(player, audio, detail ? clipDetailUrlState.pitch ?? 0 : 0);
		if (detail) applyInitialStartTime(audio, clipDetailUrlState.start);
		if (!audio.paused)
		{
			setCustomPlayerState(player, true);
			startProgressAnimation(player, audio);
		}

		// @brief Rewind without changing the current playing/paused state.
		player.querySelector('[data-player-volume]')?.addEventListener('input', (event) =>
        {
            const level = Number(event.target.value);
            audio.volume = level;
            audio.muted = level === 0;
        });
        const back = player.querySelector('[data-audioarchive-rewind]');
        if (back && player.closest('[data-player-archive]'))
        {
            back.title = player.dataset.barBack;
            back.setAttribute('aria-label', back.title);
        }
        back?.addEventListener('click', () =>
        {
            const nav = archiveNavigation(player);
            if (nav && !shouldRestart(audio.currentTime, player.dataset.previousThreshold) && nav.canMove(-1)) nav.move(-1);
            else
            {
                audio.currentTime = 0;
                updateCustomPlayerProgress(player, audio);
            }
        });

		toggle.addEventListener('click', async () =>
		{
			if (!audio.paused)
			{
				audio.pause();
				if (player.dataset.pauseBehavior === 'stop')
				{
					audio.currentTime = 0;
					updateCustomPlayerProgress(player, audio);
				}
				return;
			}

			stopActive(audio);
			activeAudio = audio;
			activeButton = null;
			activeCustomPlayer = player;

			try
			{
				await playNormalized(audio, audio.closest('[data-audioarchive-custom-player]')?.dataset.normalizationGain || 1);
			}
			catch (error)
			{
				toggle.removeAttribute('aria-busy');
				setCustomPlayerState(player, false);
				player.classList.add('has-error');
				announce(player, 'Error', getTitle());
				activeAudio = null;
				activeCustomPlayer = null;
			}
		});

		if (seek instanceof HTMLInputElement)
		{
			seek.addEventListener('input', () =>
			{
				if (!Number.isFinite(audio.duration) || audio.duration <= 0)
				{
					return;
				}

				audio.currentTime = (Number.parseInt(seek.value, 10) / 1000) * audio.duration;
				updateCustomPlayerProgress(player, audio);
			});
		}

		if (mute instanceof HTMLButtonElement)
		{
			mute.addEventListener('click', () =>
			{
				if (audio.muted || audio.volume <= 0)
				{
					const lastVolume = Number.parseFloat(player.dataset.audioarchiveLastVolume || '1');
					audio.volume = Number.isFinite(lastVolume) && lastVolume > 0 ? Math.min(1, lastVolume) : 1;
					audio.muted = false;
				}
				else
				{
					player.dataset.audioarchiveLastVolume = String(audio.volume);
					audio.muted = true;
				}
			});
		}

		const template = player.querySelector('[data-playlist-analyses]');
		let scope;
		/** @brief Bind fresh Featured panels only to analyses available for this selection. */
		const selectAnalyses = (item) =>
		{
			if (!template) return;
			if (scope)
			{
				scope.analysisLifetime.abort();
				scope.remove();
				scope = null;
			}
			if (!Object.keys(item?.analyses || {}).length) return;
			scope = document.createElement('div');
			scope.analysisLifetime = new AbortController();
			scope.dataset.preferredAnalysisView = player.dataset.preferredAnalysisView;
			scope.dataset.normalizationGain = player.dataset.normalizationGain;
			scope.append(template.content.cloneNode(true));
			for (const panel of scope.querySelectorAll('[data-audioarchive-analysis-panel]'))
			{
				const type = panel.dataset.audioarchiveAnalysisPanel;
				const url = item.analyses[type];
				if (url)
				{
					const attribute = type.replaceAll('_', '-') + '-url';
					panel.setAttribute('data-' + attribute, url);
				}
				else
				{
					panel.remove();
					scope.querySelector('[data-audioarchive-analysis-switch="' + type + '"]').remove();
				}
			}
			template.after(scope);
			initialisePlayerWaveform(scope, audio);
			initialisePlayerSpectrogram(scope, audio);
			initialisePlayerFrequencyProfile(scope);
			initialiseAnalysisSwitcher(scope);
		};
		player.addEventListener('audioarchive:sourcechanged', (event) =>
		{
			player.dataset.normalizationGain = String(event.detail?.item?.normalization_gain ?? 1);
			selectAnalyses(event.detail?.item);
			updateNormalization(audio, player.dataset.normalizationGain);
			stopProgressAnimation(player);
			setCustomPlayerState(player, false);
			player.classList.remove('has-error');
			updateCustomPlayerProgress(player, audio);
			toggle.disabled = !audio.dataset.stream;
		});

		audio.addEventListener('loadedmetadata', () => updateCustomPlayerProgress(player, audio));
		audio.addEventListener('durationchange', () =>
		{
			updateCustomPlayerTimeDisplay(player, audio);

			if (!animationFrames.has(player))
			{
				updateCustomPlayerVisualProgress(player, audio);
			}
		});
		audio.addEventListener('timeupdate', () =>
		{
			updateCustomPlayerTimeDisplay(player, audio);

			if (!animationFrames.has(player))
			{
				updateCustomPlayerVisualProgress(player, audio);
			}
		});
		audio.addEventListener('volumechange', () => updateCustomPlayerMuteState(player, audio));

		audio.addEventListener('play', () =>
		{
			stopActive(audio);
			activeAudio = audio;
			activeButton = null;
			activeCustomPlayer = player;
			player.classList.remove('has-error');
			setCustomPlayerState(player, true);
			if (audio.isPlaybackOwner)
			{
				recordPlay(player, getClipId());
			}
			announce(player, 'Playing', getTitle());
		});

		audio.addEventListener('playing', () =>
		{
			toggle.removeAttribute('aria-busy');
			startProgressAnimation(player, audio);
		});

		audio.addEventListener('waiting', () =>
		{
			toggle.setAttribute('aria-busy', 'true');
			setCustomPlayerState(player, true);
			updateCustomPlayerTimeDisplay(player, audio);
		});

		audio.addEventListener('seeking', () =>
		{
			stopProgressAnimation(player);
			updateCustomPlayerProgress(player, audio);
		});

		audio.addEventListener('seeked', () =>
		{
			updateCustomPlayerProgress(player, audio);

			if (!audio.paused && !audio.ended)
			{
				startProgressAnimation(player, audio);
			}
		});

		audio.addEventListener('pause', () =>
		{
			toggle.removeAttribute('aria-busy');
			stopProgressAnimation(player);
			setCustomPlayerState(player, false);
			updateCustomPlayerProgress(player, audio);

			if (!audio.ended && audio.currentTime > 0)
			{
				announce(player, 'Paused', getTitle());
			}
		});

		audio.addEventListener('ended', () =>
		{
			stopProgressAnimation(player);
			setCustomPlayerState(player, false);
			updateCustomPlayerProgress(player, audio);
			activeAudio = null;
			activeCustomPlayer = null;
		});

		audio.addEventListener('error', () =>
		{
			toggle.removeAttribute('aria-busy');
			stopProgressAnimation(player);
			setCustomPlayerState(player, false);
			player.classList.add('has-error');
			announce(player, 'Error', getTitle());
			activeAudio = null;
			activeCustomPlayer = null;
		});
	};

	/** @brief Show the lightweight custom controls before deferred setup, avoiding native-control flashes on scroll. */
	const prepareDeferredPlayer = (player) =>
	{
		const audio = getCustomPlayerAudio(player);
		const ui = player.querySelector('[data-audioarchive-custom-ui]');
		const toggle = player.querySelector('[data-audioarchive-custom-toggle]');
		if (!audio || !(ui instanceof HTMLElement) || !(toggle instanceof HTMLButtonElement)) return;
		ui.hidden = false;
		player.classList.add('is-enhanced');
		toggle.disabled = !audio.dataset.stream;
	};

	/** @brief Defer expensive player setup; native controls remain available when JavaScript is unavailable. */
	const playerObserver = 'IntersectionObserver' in window ? new IntersectionObserver((entries) =>
	{
		entries.forEach((entry) =>
		{
			if (entry.isIntersecting)
			{
				initializeCustomPlayer(entry.target);
				playerObserver.unobserve(entry.target);
			}
		});
	}, {rootMargin: '100px'}) : null;
	document.querySelectorAll('[data-audioarchive-custom-player]').forEach((player) =>
	{
		if (player.dataset.deferInitialization === '1' && playerObserver)
		{
			prepareDeferredPlayer(player);
			playerObserver.observe(player);
			player.addEventListener('pointerdown', () => initializeCustomPlayer(player), {once: true, capture: true});
			player.addEventListener('focusin', () => initializeCustomPlayer(player), {once: true});
			// @brief Capture synthetic/assistive clicks before they reach the newly bound toggle.
			player.addEventListener('click', () => initializeCustomPlayer(player), {once: true, capture: true});
		}
		else
		{
			initializeCustomPlayer(player);
		}
	});

	document.querySelectorAll('[data-audioarchive-native-player]').forEach((audio) =>
	{
		if (!(audio instanceof HTMLAudioElement))
		{
			return;
		}

		const title = audio.dataset.clipTitle || '';
		const clipId = audio.dataset.clipId || '';
		applyInitialStartTime(audio, clipDetailUrlState.start);

		audio.addEventListener('play', () =>
		{
			stopActive(audio);
			activeAudio = audio;
			activeButton = null;
			activeCustomPlayer = null;
			recordPlay(audio, clipId);
			announce(audio, 'Playing', title);
		});

		audio.addEventListener('pause', () =>
		{
			if (!audio.ended && audio.currentTime > 0)
			{
				announce(audio, 'Paused', title);
			}
		});

		audio.addEventListener('error', () => announce(audio, 'Error', title));
	});
};

document.addEventListener('DOMContentLoaded', initialiseAudioArchivePlayers);
