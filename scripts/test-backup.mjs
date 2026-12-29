// Export and import of settings (backup.js).
import assert from 'node:assert/strict';
import { pack, unpack } from '../backup.js';
const known = { sound: { master: .8, mute: false, fx: {} }, options: { speed: 1, shake: true }, keys: { up: [] }, sounds: ['door'], languages: ['en'] };
const file = JSON.stringify(pack({ sound: { master: .3, mute: true, fx: { door: 1.5 } }, options: { speed: .7, shake: false }, keys: { up: ['KeyI'] }, language: 'en' }));
assert.deepEqual(unpack(file, known), { sound: { master: .3, mute: true, fx: { door: 1.5 } }, options: { speed: .7, shake: false }, keys: { up: ['KeyI'] }, language: 'en' });
assert.equal(unpack('not json', known), null);
assert.equal(unpack('{"game":"other","kind":"settings"}', known), null);
const odd = unpack(JSON.stringify(pack({ sound: { master: 9, mute: 'yes', extra: 1, fx: { door: -1, nothing: 1 } }, options: { speed: 0 }, language: 'xx' })), known);
assert.deepEqual(odd, { sound: { master: 1, fx: { door: 0 } }, options: { speed: .6 }, keys: null, language: null });
console.log('backup OK');
