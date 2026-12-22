// A tiny hand-drawn level to test one rule at a time.
import { createSim, seededRng } from '../../sim.js';
import { loadData } from './bot.mjs';
export function scene(map, extra = {}, seed = 1) {
  const data = loadData(), log = []; data.levels = [{ name: 'test', map, music: {}, ...extra }, { name: 'next', map: ['####', '#S.#', '#..#', '####'], music: {} }];
  const sim = createSim(data, { rng: seededRng(seed), emit: (t, v) => log.push([t, v]) }); sim.load(0);
  const run = (secs, input = {}) => { const { act, drop, torch, ...rest } = input; sim.step(1 / 60, input); for (let t = 1 / 60; t < secs; t += 1 / 60) sim.step(1 / 60, rest); };
  return { sim, G: sim.G, data, log, run, T: data.T };
}
