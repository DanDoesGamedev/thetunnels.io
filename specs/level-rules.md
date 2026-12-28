# Level rules

How to design a puzzle: `puzzles.md`.

What every level has to do, in the story, in the editor and in made-up levels. `node scripts/check-rules.mjs` tests what can be counted. A level that has been rebuilt to these rules names its `theme` in `levels.json`, and from then on breaking one is an error. `node scripts/check-rules.mjs --write` makes the table below again.

## Counted
- Every monster and every hazard appears in at least two levels: once as an easy meeting, once in a harder mix
- A level has a theme: two or three mechanics (a monster, a puzzle piece or a hazard) that it is about (`theme`)
- Nobody waits at the stairs. The exception: a locked door, then a last room, then the stairs
- One Snatcher at most
- Something reacts to light in at least every second level
- A new monster comes alone the first time, one new monster a level (`check-pacing.mjs`)
- Its first diary entry lies before it (`check-pacing.mjs`)
- Every passage is two tiles wide, or marked slim (`check-levels.mjs`)

## Not counted
- A good idea is used again, mixed with something else. The fun kind of level is a whole puzzle that one monster or hazard gets in the way of
- Hazards lean towards a biome, and still turn up elsewhere, with a look that fits
- Later levels are longer and may have several key doors
- Few monsters: running round several is hard on a phone

## Where everything appears
<!-- table -->
| What | First | Then |
|---|---|---|
| Weeper | The East Tunnel | 3, 4, 6, 8, 9, 10, 11, 12, 13, 16, 17, 18, 19, 20, 23, 25, 26, 27, 28, 31, 33 |
| Hound | Footfalls | 5, 8, 10, 13, 17, 19, 21, 23, 29 |
| Mothrit | The Moth Hall | 33 |
| Shade | The Black Gallery | 7, 15, 22, 28, 31, 33 |
| Wick | Cold Lights | **nowhere yet** |
| Clicker Hunter | Winding Ways | 9, 12, 18, 20, 22, 25, 26, 29, 30, 32 |
| Clicker Scout | The Split Dive | 25, 32 |
| Gloom | The Hollow Dark | **nowhere yet** |
| Serpent | Coils | 33 |
| Dread | The Held Breath | 33 |
| Patience | The Long Wait | **nowhere yet** |
| Bloodgill | Drowned Passage | 23, 24, 26 |
| Siltclaw | Borrowed Air | 33 |
| Vigil | The Vigil | **nowhere yet** |
| Phanthom | The Open Dark | **nowhere yet** |
| Angler | The Lanterns | **nowhere yet** |
| Snatcher | The Low Ceiling | **nowhere yet** |
| Ghoulcub | The Sleepers | **nowhere yet** |
| Warden | The Bone Yard | **nowhere yet** |
| Hoarder | The Echo Hall | 29, 32 |
| Likeness | The Other Voice | **nowhere yet** |
| Weaver | The Loom | **nowhere yet** |
| Nightsmog | The Black Damp | 15, 16, 17, 21, 24, 27, 28, 30 |
| spikes | Loose Stones | 14 |
| sharp rock | Winding Ways | 7, 9, 11, 12, 13, 14, 15, 17, 19, 20, 21, 22, 24, 27, 28, 29, 31, 33 |
| barnacle rot | The Ore Line | 10, 12, 13, 14, 15, 17, 19, 21, 22, 25, 26, 29, 30, 31, 32 |
| puddle | Footfalls | 13, 28 |
| twigs | Footfalls | 8, 13, 18, 21, 28 |
| loose stones | The Black Gallery | 5, 9, 12, 13, 15, 16, 18, 21, 29, 30, 31, 33 |
| deep water | The Lanterns | 14, 22, 23, 24, 27, 33 |
| bones | The Bone Yard | **nowhere yet** |
| lair | The Echo Hall | 29 |
| glowcaps | The Black Gallery | 7, 8, 17, 24, 27, 31, 33 |
| slim passage | Winding Ways | 7, 11, 13, 14, 22, 29, 33 |
| echo hall | The Echo Hall | **nowhere yet** |
| rotten bridge | The Black Damp | 23 |
| flood room | The Tide Hall | **nowhere yet** |
| mine rails | The Ore Line | **nowhere yet** |
| bad air | The Ore Line | 14 |
| locked door | The East Tunnel | 2, 4, 5, 6, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26, 28, 29, 31, 32, 33 |
| iron grate | Loose Stones | 7, 8, 24, 33 |
| pressure plate | Loose Stones | 7, 8, 10, 24, 33 |
| crumbling wall | Loose Stones | 5, 9, 11, 12, 14 |
| crank lamp | The Black Gallery | 13, 31 |
| mirror crystal | The Mirror Gallery | **nowhere yet** |
| heavy gate | The Relay | 25, 27 |
| twin lock | The Winding Gear | **nowhere yet** |
| failing lever | The Relay | **nowhere yet** |
| winch | The Winding Gear | 27 |
| air valve | Borrowed Air | **nowhere yet** |
| boulder | Loose Stones | **nowhere yet** |
| mine cart | The Ore Line | **nowhere yet** |
| crate | Loose Stones | 7, 33 |
| fallen log | Loose Stones | **nowhere yet** |
