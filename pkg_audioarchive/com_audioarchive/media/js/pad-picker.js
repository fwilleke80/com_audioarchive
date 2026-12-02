/** @brief Open one reusable, isolated audition and assignment dialog for this board. */
export function createPadPicker(dialog, streamTemplate)
{
	const search = dialog.querySelector('input');
	const tag = dialog.querySelector('select');
	const results = dialog.querySelector('[data-results]');
	const feedback = dialog.querySelector('[data-feedback]');
	const previous = dialog.querySelector('[data-prev]');
	const next = dialog.querySelector('[data-next]');
	const retry = dialog.querySelector('[data-retry]');
	const close = dialog.querySelector('[data-close]');
	const labels = dialog.dataset;
	const range = dialog.querySelector('[data-range-label]');
	const numbers = new Intl.NumberFormat(document.documentElement.lang || undefined);
	let pageSize;
	let offset = 0;
	let timer;
	let request;
	let tagsLoaded = false;
	let saving = false;
	let voice;
	let auditionButton;
	let assign;
	let opener;

	/** @brief Release the isolated preview when the user changes result or leaves the picker. */
	function stopAudition()
	{
		if (!voice) return;
		voice.onended = voice.onerror = null;
		voice.pause();
		voice.removeAttribute('src');
		voice.load();
		auditionButton.dataset.playing = 'false';
		auditionButton.setAttribute('aria-label', auditionButton.title = auditionButton.dataset.listen);
		voice = null;
	}

	/** @brief Render safe result text and independent audition and assignment targets. */
	function row(item)
	{
		const li = document.createElement('li');
		const listen = document.createElement('button');
		const use = document.createElement('button');
		const title = document.createElement('span');
		const duration = document.createElement('small');
		listen.type = use.type = 'button';
		listen.className = 'btn btn-outline-secondary aa-picker-audition';
		use.className = 'btn btn-outline-primary';
		title.textContent = item.title;
		duration.textContent = new Intl.NumberFormat(document.documentElement.lang || undefined,
			{style: 'unit', unit: 'second', maximumFractionDigits: 2}).format(Number(item.duration_ms) / 1000);
		listen.dataset.playing = 'false';
		listen.innerHTML = '<svg aria-hidden="true" focusable="false" viewBox="0 0 20 20"><path class="play" d="M4 3l14 7-14 7z"/><path class="stop" d="M3 3h14v14H3z"/></svg>';
		listen.dataset.listen = labels.listen + ' · ' + item.title;
		listen.setAttribute('aria-label', listen.title = listen.dataset.listen);
		use.textContent = labels.use;
		use.setAttribute('aria-label', labels.use + ' · ' + item.title);
		listen.onclick = () =>
		{
			const same = voice && auditionButton === listen;
			stopAudition();
			if (same) return;
			const audio = new Audio(streamTemplate.replace('987654321', String(item.id)));
			voice = audio;
			auditionButton = listen;
			listen.dataset.playing = 'true';
			listen.setAttribute('aria-label', listen.title = labels.stop + ' · ' + item.title);
			audio.onended = stopAudition;
			audio.onerror = () =>
			{
				if (voice !== audio) return;
				stopAudition();
				feedback.textContent = labels.audioError;
			};
			audio.play().catch(() => audio.onerror?.());
		};
		use.onclick = async () =>
		{
			if (saving) return;
			saving = true;
			dialog.inert = true;
			stopAudition();
			try
			{
				if (await assign(item)) dialog.close();
				else feedback.textContent = labels.saveError;
			}
			catch
			{
				feedback.textContent = labels.saveError;
			}
			finally
			{
				saving = false;
				dialog.inert = false;
				if (dialog.open) use.focus();
			}
		};
		li.append(listen, title, duration, use);
		return li;
	}

	/** @brief Cancel superseded searches and fetch one page on demand. */
	function load(delay = 0)
	{
		request?.abort();
		clearTimeout(timer);
		stopAudition();
		results.replaceChildren();
		range.textContent = '';
		previous.disabled = next.disabled = true;
		retry.hidden = true;
		feedback.textContent = labels.loading;
		const controller = new AbortController();
		request = controller;
		timer = setTimeout(async () =>
		{
			const url = new URL(labels.url, location.href);
			url.searchParams.set('search', search.value);
			url.searchParams.set('tag', tag.value);
			url.searchParams.set('offset', String(offset));
			if (!tagsLoaded) url.searchParams.set('include_tags', '1');
			try
			{
				const response = await fetch(url, {signal: controller.signal, credentials: 'same-origin'});
				if (!response.ok) throw new Error();
				const data = await response.json();
				if (controller.signal.aborted) return;
				if (data.tags && !tagsLoaded)
				{
					for (const entry of data.tags) tag.add(new Option(entry.title, entry.id));
					tagsLoaded = true;
				}
				results.replaceChildren(...data.items.map(row));
				feedback.textContent = data.items.length ? '' : labels.empty;
				offset = data.offset;
				pageSize = data.limit;
				const values = {first: offset + 1, last: offset + data.items.length, total: data.total};
				range.textContent = data.items.length
					? labels.range.replace(/\{(first|last|total)\}/g, (_, key) => numbers.format(values[key]))
					: labels.zero;
				next.disabled = !data.more;
			}
			catch
			{
				if (controller.signal.aborted) return;
				feedback.textContent = labels.error;
				retry.hidden = false;
			}
			previous.disabled = offset === 0;
		}, delay);
	}

	search.oninput = () =>
	{
		offset = 0;
		load(200);
	};
	tag.onchange = () => { offset = 0; load(); };
	previous.onclick = () => { offset = Math.max(0, offset - pageSize); load(); };
	next.onclick = () => { offset += pageSize; load(); };
	retry.onclick = () => load();
	close.onclick = () => dialog.close();
	dialog.oncancel = event => { if (saving) event.preventDefault(); };
	dialog.addEventListener('keydown', event => event.stopPropagation());
	dialog.addEventListener('keyup', event => event.stopPropagation());
	dialog.addEventListener('close', () =>
	{
		request?.abort();
		clearTimeout(timer);
		stopAudition();
		opener?.focus();
	});
	return (index, current, trigger, onChoose) =>
	{
		if (dialog.open) return;
		opener = trigger;
		assign = onChoose;
		const template = current ? labels.replacing : labels.choose;
		dialog.querySelector('h2').textContent = template.replace(/%[ds]/g, token => token === '%d' ? String(index + 1) : current.title);
		search.value = tag.value = '';
		offset = 0;
		dialog.showModal();
		search.focus();
		load();
	};
}
