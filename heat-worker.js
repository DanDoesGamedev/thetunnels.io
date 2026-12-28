// Plays one level again and again for heat.js, off the page's own thread. First message: the data and the level. Every later one: a seed
import { prepareData } from './content.js';
import { onePlay } from './heat.js';
let data, at;
onmessage = ({ data: m }) => {
  if (!m.raw) return postMessage(onePlay(data, at, m.seed, { phone: m.phone }));
  data = prepareData(m.raw, m.difficulty); at = m.level; if (m.L) { data.levels = [m.L, { name: 'next', map: ['####', '#S.#', '#..#', '####'], music: {} }]; at = 0; }
};
