// What a script needs to play levels without a screen: the data from disk, and the headless player (bot.js)
import { readFileSync } from 'node:fs';
import { FILES, keyFor, prepareData } from '../../content.js';
export { route } from '../../route.js';
export { play } from '../../bot.js';

const J = n => JSON.parse(readFileSync(new URL(`../../data/${n}.json`, import.meta.url), 'utf8'));
export const readData = () => Object.fromEntries(FILES.map(f => [keyFor(f), J(f)]));
export const loadData = (difficulty, words) => prepareData(readData(), difficulty, words);
