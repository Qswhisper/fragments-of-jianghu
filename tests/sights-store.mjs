import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createVerificationOutput} from './verification-output.mjs';

const source = fs.readFileSync('rebuild/ui/sights-store.js', 'utf8');
const transport = fs.readFileSync('rebuild/ui/host-transport.js', 'utf8');
const key = 'kgame-reference-v1-sights';
const out = fileURLToPath(await createVerificationOutput('sights-store'));
const valid = id => typeof id === 'string' && id.length > 0 && id.length <= 32 &&
  id[0] >= 'a' && id[0] <= 'z' && [...id].every(c => 'abcdefghijklmnopqrstuvwxyz0123456789-'.includes(c));

function setup(raw, {namespace = 'kgame-reference-v1', native, android = false} = {}) {
  class Storage {
    data = new Map();
    getItem(k) { return this.data.get(k) ?? null; }
    setItem(k, v) { this.data.set(k, String(v)); }
    removeItem(k) { this.data.delete(k); }
    key(i) { return [...this.data.keys()][i]; }
    get length() { return this.data.size; }
  }
  const storage = new Storage(), storageKey = namespace + '-sights';
  if (raw !== undefined) storage.setItem(storageKey, raw);
  let readError = false, writeError = false, getterError = false, writes = 0, reads = 0;
  const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
  Storage.prototype.getItem = function(k) { reads++; if (readError) throw Error('read failed'); return get.call(this, k); };
  Storage.prototype.setItem = function(k, v) { writes++; if (writeError) throw Error('quota exceeded'); set.call(this, k, v); };
  const window = {KGAME_STORAGE_NAMESPACE: namespace};
  Object.defineProperty(window, 'localStorage', {get() { if (getterError) throw Error('storage unavailable'); return storage; }});
  const context = {window, localStorage: storage, Storage};
  if (native) {
    if (android) window.KGameNative = context.KGameNative = {
      storageLoad: () => JSON.stringify(native.load()),
      storageWrite: (k, v) => JSON.stringify(native.write(k, v))
    };
    else window.KGameStorage = native;
    vm.runInNewContext(transport, context);
  }
  vm.runInNewContext(source, context);
  return {api: window.KGameSights, storage, window, list: () => Array.from(window.KGameSights.list()),
    raw: () => storage.data.get(storageKey), counts: () => ({reads, writes}),
    failRead: () => { readError = true; }, failWrite: () => { writeError = true; }, failGetter: () => { getterError = true; }};
}

test('all published sights have valid unique ids and fit the limit', () => {
  const items = JSON.parse(fs.readFileSync('rebuild/ui/era-copy.json', 'utf8')).sights.items;
  assert.ok(items.length > 0 && items.length <= 64);
  assert.ok(items.every(i => valid(i.id)));
  assert.equal(new Set(items.map(i => i.id)).size, items.length);
  const s = setup(); items.forEach(i => s.api.see(i.id));
  assert.deepEqual(s.list(), items.map(i => i.id));
});

test('empty storage is read without writes; only the two documented methods are exposed', () => {
  const s = setup(); assert.deepEqual(s.list(), []); assert.equal(s.counts().writes, 0);
  assert.deepEqual(Object.keys(s.api), ['list', 'see']);
  assert.deepEqual(Object.keys(s.window), ['KGAME_STORAGE_NAMESPACE', 'KGameSights']);
});

test('see records once in first-seen order and accepts future frontend ids', () => {
  const s = setup(); ['shijiazhuang', 'yuan', 'shijiazhuang', 'future-7'].forEach(id => s.api.see(id));
  assert.deepEqual(s.list(), ['shijiazhuang', 'yuan', 'future-7']); assert.equal(s.counts().writes, 3);
  assert.deepEqual(JSON.parse(s.raw()), {schema: 1, seen: ['shijiazhuang', 'yuan', 'future-7']});
});

test('ids reject wrong types, non-ASCII, uppercase, punctuation, whitespace and overlength', () => {
  const s = setup();
  for (const id of ['', null, undefined, 1, {}, [], 'A', '1a', '-a', 'a_b', '中文', 'a b', 'a\n', 'a\r', 'a\u2028', 'a'.repeat(33)]) s.api.see(id);
  assert.deepEqual(s.list(), []); assert.equal(s.counts().writes, 0);
  for (const id of ['a', 'a0-', 'a'.repeat(32)]) s.api.see(id);
  assert.deepEqual(s.list(), ['a', 'a0-', 'a'.repeat(32)]);
});

test('each call rereads storage, and returned arrays cannot change the record', () => {
  const s = setup(); s.api.see('first'); s.api.list().push('unrecorded');
  s.storage.data.set(key, '{"schema":1,"seen":["external"]}');
  assert.deepEqual(s.list(), ['external']); s.api.see('next');
  assert.deepEqual(s.list(), ['external', 'next']); assert.ok(s.counts().reads >= 4);
});

test('bad JSON and schema-1 nonarray seen are repaired on the next see only', () => {
  for (const raw of ['broken', '', '{"schema":1}', '{"schema":1,"seen":null}', '{"schema":1,"seen":{}}']) {
    const s = setup(raw); assert.deepEqual(s.list(), []); assert.equal(s.raw(), raw);
    s.api.see('repaired'); assert.deepEqual(JSON.parse(s.raw()), {schema: 1, seen: ['repaired']});
  }
});

test('unknown, missing and noninteger schemas stay byte-for-byte intact even with broken seen', () => {
  for (const raw of ['{"schema":2,"seen":["future"]}', '{"schema":2,"seen":null}', '{"schema":"1","seen":[]}', '{"schema":0,"seen":[]}', '{}', 'null', '[]', '1']) {
    const s = setup(raw); assert.deepEqual(s.list(), []); s.api.see('new');
    assert.equal(s.raw(), raw); assert.equal(s.counts().writes, 0);
  }
});

test('invalid existing entries are filtered on list and preserved on an actual rewrite', () => {
  const existing = ['first', 'BAD', null, 5, {future: true}, 'first', 'second'];
  const s = setup(JSON.stringify({schema: 1, seen: existing}));
  assert.deepEqual(s.list(), ['first', 'second']); s.api.see('third');
  assert.deepEqual(JSON.parse(s.raw()).seen, [...existing, 'third']);
});

test('64 stored entries cap writes; even malformed entries are retained without growing the array', () => {
  const s = setup(); for (let i = 0; i < 65; i++) s.api.see('entry-' + i);
  assert.equal(s.list().length, 64); assert.equal(s.counts().writes, 64);
  const raw = s.raw(); s.api.see('entry-0'); s.api.see('overflow'); assert.equal(s.raw(), raw);
  const full = setup(JSON.stringify({schema: 1, seen: Array(64).fill(null)}));
  full.api.see('overflow'); assert.equal(full.counts().writes, 0); assert.deepEqual(full.list(), []);
  const oversized = setup(JSON.stringify({schema: 1, seen: Array.from({length: 70}, (_, i) => 'item-' + i)}));
  assert.equal(oversized.list().length, 64); oversized.api.see('overflow'); assert.equal(oversized.counts().writes, 0);
});

test('failed setItem is silent and leaves the previous list unchanged', () => {
  const s = setup('{"schema":1,"seen":["before"]}'); const raw = s.raw(); s.failWrite();
  assert.doesNotThrow(() => s.api.see('after')); assert.equal(s.raw(), raw); assert.deepEqual(s.list(), ['before']);
});

test('localStorage getter and getItem failures are silent and do not attempt writes', () => {
  for (const method of ['failRead', 'failGetter']) {
    const s = setup(); s[method](); assert.deepEqual(s.list(), []);
    assert.doesNotThrow(() => s.api.see('new')); assert.equal(s.counts().writes, 0);
  }
});

test('the key follows the namespace and no run or unlock key is touched', () => {
  const s = setup(undefined, {namespace: 'isolated-test'}); s.api.see('new');
  assert.deepEqual([...s.storage.data.keys()], ['isolated-test-sights']);
});

for (const android of [false, true]) {
  test(`${android ? 'Android' : 'Windows'} transport accepts sights and acknowledges successful writes`, () => {
    const writes = [], initial = '{"schema":1,"seen":["old"]}';
    const s = setup(undefined, {android, native: {load: () => ({ok: true, values: {[key]: initial}}),
      write: (k, v) => { writes.push([k, v]); return {ok: true}; }}});
    assert.deepEqual(s.list(), ['old']); s.api.see('next');
    assert.equal(writes.length, 1); assert.equal(writes[0][0], key);
    assert.deepEqual(JSON.parse(writes[0][1]), {schema: 1, seen: ['old', 'next']});
    assert.deepEqual(s.list(), ['old', 'next']);
  });
  test(`${android ? 'Android' : 'Windows'} atomic rejection is swallowed and leaves the authoritative list intact`, () => {
    const s = setup(undefined, {android, native: {load: () => ({ok: true, values: {[key]: '{"schema":1,"seen":["old"]}'}}),
      write: () => ({ok: false, error: 'disk full'})}});
    assert.doesNotThrow(() => s.api.see('next')); assert.deepEqual(s.list(), ['old']);
  });
}

test('Windows disk store persists the new key and preserves run/unlock bytes across a new instance', () => {
  const {openSaveStore} = createRequire(import.meta.url)('../rebuild/hosts/pc/save-store.cjs');
  const file = path.join(out, 'windows-atomic-store.json'), store = openSaveStore(file);
  const run = '{"schema":1,"rules":"kgame-wuxia-0.107.1-r8","actions":[]}', unlock = '{"schema":1,"levels":{"ironclad":3}}';
  store.write('kgame-reference-v1', run); store.write('kgame-reference-v1-ascension', unlock);
  const s = setup(undefined, {native: store}); s.api.see('shijiazhuang');
  const values = openSaveStore(file).load().values;
  assert.deepEqual(JSON.parse(values[key]), {schema: 1, seen: ['shijiazhuang']});
  assert.equal(values['kgame-reference-v1'], run); assert.equal(values['kgame-reference-v1-ascension'], unlock);
  assert.equal(fs.existsSync(file + '.next'), false);
});

test('product loader order is exact; play.html does not load the store or era', () => {
  const product = fs.readFileSync('rebuild/product.html', 'utf8'), play = fs.readFileSync('rebuild/play.html', 'utf8');
  assert.ok(product.includes('<script src="rebuild/ui/sights-store.js"></script><script src="rebuild/ui/era.js"></script>'));
  assert.ok(product.indexOf('rebuild/ui/host-transport.js') < product.indexOf('rebuild/ui/sights-store.js'));
  assert.ok(!/rebuild\/ui\/(sights-store|era)\.js/.test(play));
});
