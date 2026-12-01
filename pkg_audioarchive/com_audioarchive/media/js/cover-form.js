/** @brief Preview pending clip artwork locally; upload only with the enclosing form. */
for (const root of document.querySelectorAll('[data-cover-form]'))
{
    const file = root.querySelector('[data-cover-pending-file]');
    const remove = root.querySelector('[data-cover-pending-remove]');
    const clear = root.querySelector('[data-cover-clear]');
    const prompt = root.querySelector('[data-cover-prompt]');
    const preview = root.querySelector('[data-cover-local-preview]');
    const status = root.querySelector('[data-cover-status]');
    let objectUrl = null;
    /** @brief Release temporary browser resources when selection changes or the page closes. */
    const release = () =>
    {
        if (objectUrl)
        {
            URL.revokeObjectURL(objectUrl);
            objectUrl = null;
        }
    };
    /** @brief Reflect the pending choice without touching the stored cover. */
    const refresh = () =>
    {
        release();
        preview.removeAttribute('src');
        const selected = file.files?.[0];
        const stored = root.querySelector('[data-cover-stored]');
        if (stored) stored.hidden = Boolean(selected) || remove.value === '1';
        prompt.hidden = Boolean(selected || (stored && !stored.hidden));
        clear.hidden = !prompt.hidden;
        preview.hidden = !selected;
        if (selected)
        {
            objectUrl = URL.createObjectURL(selected);
            preview.src = objectUrl;
        }
        status.textContent = selected ? root.dataset.coverPending : remove.value === '1' ? root.dataset.coverRemoving : root.dataset.coverInitial;
    };
    file.addEventListener('change', () =>
    {
        if (file.files.length) remove.value = '0';
        refresh();
    });
    clear.addEventListener('click', () =>
    {
        file.value = '';
        remove.value = root.querySelector('[data-cover-stored]') ? '1' : '0';
        refresh();
        file.focus();
    });
    root.closest('form')?.addEventListener('reset', () => setTimeout(refresh, 0));
    window.addEventListener('pagehide', release);
    window.addEventListener('pageshow', refresh);
    refresh();
}
