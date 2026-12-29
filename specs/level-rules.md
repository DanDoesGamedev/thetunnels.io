# Level rules

How to design a puzzle: `puzzles.md`.

What every level has to do, in the story, in the editor and in made-up levels. `node scripts/check-rules.mjs` tests what can be counted. A level that has been rebuilt to these rules names its `theme` in `levels.json`, and from then on breaking one is an error. `node scripts/check-rules.mjs --write` makes the table below again.

## Counted
- Every monster and every hazard appears in at least two levels: once as an easy meeting, once in a harder mix
- On every way through the story, not only over all levels: a place on one side of a fork cannot count on the other (`check-rules.mjs` and `check-pacing.mjs` walk each way)
- In a rebuilt level: nothing within 8 steps of the way in, and no Clicker within 12 steps of the key
- A level has a theme: two or three mechanics (a monster, a puzzle piece or a hazard) that it is about (`theme`)
- Nobody waits at the stairs. The exception: a locked door, then a last room, then the stairs
- One Snatcher at most
- Something reacts to light in at least every second level
- A new monster comes alone the first time, one new monster a level (`check-pacing.mjs`)
- Its first diary entry lies before it (`check-pacing.mjs`)
- Every passage is two tiles wide, or marked slim (`check-levels.mjs`)
- **Nobody can ever be shut in**, alone or with a partner, whoever goes first and whatever they opened. `node scripts/check-stuck.mjs` goes through every state the gates of a level allow, for one and for two players, and from each of them everybody must still reach the way out. The usual cure is a lever or winch on the far side that opens the gate for good: `keeps` on the wire
- A level with a Gunksprayer has water to wash in, unless it is the lair of the Mine-a-taur

## Not counted
- A good idea is used again, mixed with something else. The fun kind of level is a whole puzzle that one monster or hazard gets in the way of
- Hazards lean towards a biome, and still turn up elsewhere, with a look that fits
- Later levels are longer and may have several key doors
- Few monsters: running round several is hard on a phone

## Where everything appears
<!-- table -->
| What | First | Then |
|---|---|---|
| Weeper | The East Tunnel | 1.2, 1.3, 1.4, 1.5, 1.7, 2A.1, 2A.2, 2A.3, 2A.4, 2A.5, 2A.8, 2B.1, 2B.2, 2B.4, 2B.5, 2B.6, 2B.9, 3.1, 3.2, 3.4, 3.6, 3.8, 3.10, 4A.2, 4A.3, 4A.8, 4B.2, 4B.5, 4B.7, 5.3, 5.4, 5.10 |
| Hound | Footfalls | 1.3, 1.4, 1.6, 1.7, 1.9, 2A.1, 2A.2, 2A.3, 2A.5, 2A.6, 2A.8, 2A.9, 2B.2, 2B.4, 2B.8, 3.2, 3.6, 4A.4, 4A.5, 4B.3, 4B.4, 4B.6, 4B.9, 5.5 |
| Mothrit | The Moth Hall | 1.8, 2A.2, 2A.7, 2A.9, 3.2, 4A.1, 4B.1, 4B.2, 4B.8 |
| Shade | The Thin Walls | 1.6, 1.8, 2B.1, 2B.3, 3.1, 3.5, 5.1, 5.4, 5.8 |
| Wick | Cold Lights | 5.3 |
| Clicker Hunter | Winding Ways | 1.8, 2A.1, 2A.5, 2A.7, 2B.1, 2B.3, 2B.6, 3.3, 3.4, 3.5, 3.7, 3.8, 5.2, 5.9 |
| Clicker Scout | The Winding Gear | 2B.3, 3.3, 3.7 |
| Gloom | The Shaft | 3.1, 4A.3, 4A.7, 4B.7, 5.9 |
| Serpent | Coils | 4B.6 |
| Dread | The Held Breath | 5.7, 5.10 |
| Patience | The Long Wait | 5.2, 5.10 |
| Bloodgill | Drowned Passage | 2B.2, 2B.3, 2B.5, 2B.6 |
| Siltclaw | Borrowed Air | 2B.9 |
| Vigil | The Mirror Gallery | 3.8, 5.4 |
| Phanthom | The Open Dark | 3.7, 3.9, 5.7, 5.10 |
| Angler | The Lanterns | 5.5 |
| Snatcher | The Relay | 2A.5, 2B.2, 5.1, 5.3 |
| Ghoulcub | The Cave-In | 1.9, 4B.5, 5.2 |
| Warden | The Bone Yard | **nowhere yet** |
| Hoarder | Loose Stones | 1.9, 2A.1, 2A.9, 3.7, 5.11 |
| Likeness | The Other Voice | 5.7 |
| Weaver | The Loom | 5.6 |
| Nightsmog | The Black Damp | 2A.6, 3.1, 3.4, 4A.7, 5.2, 5.9 |
| Flenser | The Reeking Doors | 4A.8, 4B.6, 4B.8, 4B.9 |
| Giant Bat | The Moth Wood | 4B.3, 4B.8, 4B.9 |
| Brightseeker | The Magnet Vault | 3.6, 3.9, 4A.7, 4B.4, 4B.8, 5.1 |
| Mine-a-taur | The Lamp Below | **nowhere yet** |
| Razorback | The Needle Walk | 2A.6, 2B.8, 4A.8, 4B.3, 4B.5, 4B.7, 5.5 |
| Wightsmog | Borrowed Air | 2B.9 |
| Mongilesis | The Thin Blood | 2B.10, 4A.8, 4B.5, 4B.9, 5.5 |
| Aligrat | The Valve Rooms | 2B.8 |
| Pearlsiren | The Tide Hall | 2B.10 |
| Snow-wight | The Cold Throat | 2B.10 |
| Undine | The Sluice | **nowhere yet** |
| Shardshedder | The Echo Hall | 3.5, 3.9, 3.10 |
| Crystalline Likeness | The Vigil | 3.9, 3.10, 5.7 |
| Sapphire Likeness | The Blue Double | **nowhere yet** |
| Fungal Clicker Hunter | The Answer | 4A.3, 4A.4, 4A.5, 4A.6, 4A.7, 4A.9 |
| Fungal Clicker Scout | The First Bloom | 4A.6, 4A.9 |
| Sondehound | The Hatching | 4A.9 |
| Stonesiren | The Stone Choir | 4B.8, 4B.9 |
| Hivemind | The One Mind | **nowhere yet** |
| Jabberwocky | The Lair | **nowhere yet** |
| wallcreeper | The Smoke Beds | 4B.4, 4B.5, 4B.6, 4B.7, 4B.9, 5.9 |
| spikes | Loose Stones | 2A.4, 5.2, 5.9, 5.11 |
| sharp rock | Winding Ways | 2A.1, 2A.4, 2A.5, 2A.8, 2A.9, 2B.1, 2B.3, 2B.5, 2B.8, 2B.10, 3.1, 3.2, 3.6, 3.8, 5.1, 5.3, 5.4, 5.10 |
| barnacle rot | The Ore Line | 2A.3, 2A.4, 2A.5, 2A.7, 2A.8, 3.1, 3.2, 3.6, 3.7, 4A.3, 4A.8, 4A.9, 4B.4, 4B.5, 4B.9, 5.2, 5.4, 5.9, 5.11 |
| thornspikes | The Rot Garden | 4A.8, 4B.3, 4B.5 |
| thorn wall | The Thorn Run | 5.5, 5.9 |
| mineshaft | The Relay | 2A.4, 2A.5, 2A.6, 2A.9 |
| crystal spines | The Feeding Ground | 5.7 |
| shed glass | The Glass Floor | 3.10 |
| spike plates | Cold Lights | 5.2, 5.8 |
| rune spikes | The Black Breath | 5.10 |
| reedling | The Soft Floor | 4B.2, 4B.8 |
| puddle | Footfalls | 1.4, 1.8, 1.9, 2A.6, 2A.8, 2B.1, 2B.2, 2B.3, 2B.4, 2B.5, 2B.6, 2B.7, 2B.8, 2B.9, 2B.10, 4A.5, 4B.6, 5.5 |
| twigs | Footfalls | 1.6, 1.8, 2A.2, 2A.8, 4A.1, 4A.6, 4A.9, 4B.4 |
| loose stones | The Thin Walls | 1.6, 1.7, 1.8, 1.9, 2A.1, 2A.5, 2A.8, 3.1, 3.3, 3.4, 4A.2, 4A.4, 4A.5, 4A.9, 4B.1, 4B.4, 5.2, 5.4, 5.5, 5.9, 5.10 |
| deep water | The Cave-In | 2A.4, 2B.1, 2B.2, 2B.3, 2B.4, 2B.5, 2B.6, 2B.7, 2B.8, 2B.9, 2B.10, 5.3, 5.10 |
| bones | The Bone Yard | 5.5 |
| lair | Loose Stones | 1.9, 2A.1, 2A.9 |
| glowcaps | The Thin Walls | 1.6, 1.7, 1.8, 1.9, 2A.2, 2B.1, 2B.3, 2B.4, 2B.5, 2B.6, 2B.7, 2B.8, 2B.9, 2B.10, 3.1, 3.2, 3.6, 3.10, 4A.1, 4A.2, 4A.3, 4A.4, 4A.5, 4A.6, 4A.7, 4A.8, 4A.9, 4B.1, 4B.2, 4B.3, 4B.4, 4B.5, 4B.6, 4B.7, 4B.8, 4B.9, 5.1, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10 |
| slim passage | Winding Ways | 1.7, 2A.4, 2A.6, 2A.8, 2B.1, 4B.3, 5.1, 5.3, 5.10 |
| echo hall | The Echo Hall | **nowhere yet** |
| rotten bridge | The Black Damp | 2B.2, 2B.8, 2B.9, 5.6 |
| flood room | The Tide Hall | 2B.9 |
| mine rails | The Cave-In | 2A.1, 2A.6, 2A.8, 2A.9 |
| bad air | The Ore Line | 2A.4, 2A.9, 5.3, 5.6 |
| verdantsmoker | The Smoke Beds | 4B.7, 4B.9 |
| chemshroom | The Low Ceiling | 4A.7, 4B.5 |
| faerie moss | The Rot Garden | 4B.2, 4B.8, 4B.9 |
| ore | The Ore Line | 2A.2, 2A.5, 2A.6, 2A.7, 2A.8, 2A.9 |
| gunksprayer | The Shaft | 2A.8, 2A.9, 4A.5, 4B.6 |
| standing beam | The Ore Line | 2A.2, 2A.4, 2A.5, 2A.6, 2A.8, 2A.9 |
| sluice basin | The Valve Rooms | 2B.7, 2B.10 |
| synaestheacite | The Magnet Vault | 3.9 |
| sondebulb | The Quiet Field | 4A.2, 4A.3, 4A.4, 4A.6, 4A.7, 4A.8, 4A.9 |
| sondeclutch | The Hatching | 4A.9 |
| soft moss | The Soft Floor | 4B.2, 4B.3, 4B.7, 4B.9 |
| wall window | The Thin Walls | 1.8, 2B.3, 2B.8, 3.6 |
| sigil socket | The Long Breath | 2B.10, 5.7, 5.8 |
| turning stone | The Held Breath | 5.9, 5.10 |
| judging stone | The Held Breath | 5.9, 5.10 |
| stone door | The Long Breath | 5.4, 5.7, 5.8, 5.9, 5.10, 5.11 |
| dead Warden | The Lair | **nowhere yet** |
| locked door | The East Tunnel | 1.4, 1.5, 1.6, 1.8, 2A.5, 2A.8, 2A.9, 2B.1, 2B.2, 2B.3, 2B.4, 2B.6, 2B.7, 2B.8, 2B.9, 3.1, 3.2, 3.3, 3.4, 3.6, 3.7, 3.8, 4A.4, 4B.4 |
| iron grate | Loose Stones | 1.7, 2A.2, 2B.3, 4A.3, 4A.5, 5.1, 5.10 |
| pressure plate | Loose Stones | 1.7, 2A.2, 2A.3, 2B.3, 3.5, 3.9, 4A.3, 4A.5, 5.1, 5.10, 5.11 |
| crumbling wall | Loose Stones | 1.6, 1.8, 2A.4, 2A.5, 4A.5, 4A.6, 4B.8, 5.3 |
| cracked wall | The Ore Line | 2A.9, 4A.7 |
| iron fence | The Ore Line | 2A.3, 2A.7, 2A.9, 5.11 |
| tight gap | The Lamp Below | **nowhere yet** |
| crank lamp | The Thin Walls | 2A.4, 2A.8, 2B.1, 2B.6, 5.4, 5.8 |
| mirror crystal | The Mirror Gallery | 3.8 |
| heavy gate | The Bone Yard | 2A.3, 2A.4, 2A.6, 2A.7, 2A.8, 2B.5, 2B.9, 2B.10, 3.4, 3.5, 3.8, 3.9, 3.10, 4A.2, 4B.4, 4B.9, 5.11 |
| twin lock | The Winding Gear | **nowhere yet** |
| failing lever | The Bone Yard | 2A.3, 2A.4, 2A.6, 2A.8, 2B.9, 2B.10, 3.10, 4A.2, 4B.4, 4B.9, 5.11 |
| winch | The Winding Gear | 2B.5 |
| air valve | Borrowed Air | **nowhere yet** |
| sluice wheel | The Valve Rooms | 2B.10 |
| mantrap door | The Bitten Door | 4B.6, 4B.8 |
| crystal lattice | The Mirror Gallery | 3.5, 3.9, 3.10 |
| crystal pillar | The Magnet Vault | 3.6, 3.7, 5.7 |
| beam crystal | The Open Dark | 3.8, 3.10, 5.11 |
| light seal | The Open Dark | 3.8, 3.10, 5.11 |
| chiming stone | The Echo Hall | 3.7, 3.10 |
| percussionite | The Magnet Vault | 3.6 |
| mirror rock | The Vigil | 3.9, 3.10 |
| sondebloom | The First Bloom | 4A.6, 4A.9 |
| log pillar | The Quill Run | 4B.4 |
| cave tree | The Soft Floor | 4B.2, 4B.3, 4B.4, 4B.5, 4B.6, 4B.7, 4B.8, 4B.9 |
| bolt slot | The Held Breath | 5.10 |
| bone cairn | Cold Lights | 5.2, 5.3, 5.4, 5.5, 5.6, 5.8, 5.9, 5.10, 5.11 |
| skull fetish | The Lair | **nowhere yet** |
| boulder | Loose Stones | 5.2, 5.5, 5.11 |
| mine cart | The Cave-In | 2A.1, 2A.8, 2A.9 |
| crate | Loose Stones | 1.7, 2A.6, 2A.9, 4A.3, 4A.5, 4A.8, 5.1, 5.10, 5.11 |
| fallen log | Loose Stones | 1.4 |
| crystal log | The Hollow Dark | 3.3 |
| red magnet crystal | The Magnet Vault | 3.9 |
| blue magnet crystal | The Magnet Vault | 3.9 |
| rolling log | The Moth Wood | **nowhere yet** |
