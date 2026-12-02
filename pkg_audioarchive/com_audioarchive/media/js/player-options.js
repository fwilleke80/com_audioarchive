/** @brief Keep each presentation independently expandable in Joomla's options form. */
for (const fieldset of document.querySelectorAll('#config fieldset[id^="fieldset-presentation_"], #fieldset-playback_bar'))
{
    const legend = fieldset.querySelector(':scope > legend');
    const fields = fieldset.querySelector(':scope > .form-grid');
    if (!legend || !fields) continue;
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.className = 'h5';
    summary.textContent = legend.textContent;
    legend.classList.add('visually-hidden');
    fieldset.append(details);
    details.append(summary, fields);
}
