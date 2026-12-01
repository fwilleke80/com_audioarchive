/** @brief Exercise local pending cover selection, removal and resource cleanup. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const events = new Map();
const elements = new Map();
for (const name of ['pending-file', 'pending-remove', 'stored', 'prompt', 'clear', 'local-preview', 'status'])
{
    const element = {files: [], focus() {}, current: "0", hidden: false, addEventListener: (event, fn) => events.set(`${name}:${event}`, fn), removeAttribute: function (name)
    {
        delete this[name];
    }};
    Object.defineProperty(element, 'value', {get() { return this.current; }, set(value)
    {
        this.current = value;
        if (value === '')
        {
            this.files = [];
        }
    }});
    elements.set(name, element);
}
const root = {dataset: {coverInitial: 'Stored', coverPending: 'Pending', coverRemoving: 'Removing'}, querySelector: selector => elements.get(selector.slice(12, -1)), closest: () => ({addEventListener: (event, fn) => events.set(event, fn)})};
const revoked = [];
let created = 0;
const context = {document: {querySelectorAll: () => [root]}, window: {addEventListener: (event, fn) => events.set(event, fn)}, URL: {createObjectURL: () => `blob:${++created}`, revokeObjectURL: url => revoked.push(url)}, setTimeout: fn => fn(), fetch: () => assert.fail('No request before form save')};
vm.runInNewContext(fs.readFileSync(new URL('../../../pkg_audioarchive/com_audioarchive/media/js/cover-form.js', import.meta.url), 'utf8'), context);
const file = elements.get('pending-file');
const remove = elements.get('pending-remove');
const preview = elements.get('local-preview');
assert.equal(elements.get('status').textContent, 'Stored');
assert.equal(elements.get('clear').hidden, false);
file.files = [{}];
events.get('pending-file:change')();
assert.equal(preview.hidden, false);
assert.equal(elements.get('status').textContent, 'Pending');
events.get('clear:click')();
assert.equal(remove.value, '1');
assert.equal(elements.get('stored').hidden, true);
assert.equal(file.files.length, 0);
assert.equal(preview.hidden, true);
assert.equal(elements.get('status').textContent, 'Removing');
assert.deepEqual(revoked, ['blob:1']);
file.files = [{}];
events.get('pending-file:change')();
assert.equal(remove.value, '0');
events.get('pagehide')();
assert.deepEqual(revoked, ['blob:1', 'blob:2']);
events.get('pageshow')();
assert.equal(preview.src, 'blob:3');
console.log('Pending cover preview, removal and page lifecycle checks passed.');
