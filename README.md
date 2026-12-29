# The Tunnels

A torch with a dying battery. Every creature is a puzzle with one or two rules. Diary pages teach them.

**Play:** https://dandoesgamedev.github.io/thetunnels.io/

| Creature | Rule |
|---|---|
| Weeper | Freezes when the torch is on it |
| Hound | Walks to light and to sound; hears other monsters from far off; howls when it finds you; runs only when two or more are after you |
| Mothrit | Drawn to light; the brighter it is, the faster and louder it flies; bumps you |
| Shade | Walks through rock, blind and harmless inside it; backs away from light |
| Wick | Drains your torch, faster the closer it is; wanders aimlessly without a torch near; no use for fire, it wants electricity |
| Clicker Hunter | Blind and rather deaf; runs to the loudest noise, faster than you walk; always hears a Scout |
| Clicker Scout | Blind and slow; trails you at a distance, clicking, and calls every Hunter to where you are; bites only those who stand still |
| Gloom | Never leaves the wall; as fast as you walk |
| Serpent | A giant: one tile thick, 13 long. Slow, goes where it likes, fills a passage. Goes for bait. Heavy |
| Dread | Follows and stands off; the longer it stands, the more it frightens you; attacks when you break |
| Patience | No head, arms out in front. Arrives as time passes; slow, comes straight through rock, kills with one touch |
| Bloodgill | Lives in deep water; hunts the bleeding |
| Siltclaw | Lives in deep water; blind; big and slow; feels a sprint from 22 tiles, and several swim ahead of you to box you in |
| Flenser | A skinned bear, blind and heavy. Light on it or a sound close by makes it rear up and swing half a circle that way: you, monsters, crates, crumbling walls, Wallcreepers |
| Giant Bat | Half blind. Follows and eats Mothrits, but prefers players. Calls straight ahead; a call that hits something alive tells it where that is |
| Brightseeker | Deaf. Comes to the nearest light from far off, and charges whoever holds one, in a straight line. A wall holds it by the horn |
| Stonesiren | No head, only a coat with five snakes in it, and each has a green light for eyes. Every light on you slows you by a tenth. A torch shuts them for a moment |
| Hivemind | Boss of the Forest. Links one creature after another, and what one of them knows they all know. Once every hunter is linked it always knows where you are |
| Jabberwocky | Boss of the Blackstone. Listens, works out where you are heading and gets there first. Breaks doors, grates and fences, never rock. |
| Mine-a-taur | Boss of the Mines. Blind, a lantern lashed over its face. Walks to the freshest bait, also when that is on your back, and charges in a straight line. Smear a crate with the smell and go another way |
| Razorback | A faceless quill beast. Never bites. Every 6 seconds it throws three needles at the spot where you stand: keep moving, or keep a crate between you |
| Vigil | A rolling eye that opens to bite; only two bright lights at once, or a flare and a torch, drive it off, for good |
| Phanthom | A coward that stalks you between two false copies. Looked at or lit, it stops and growls, and after 2.5 seconds it comes anyway. A sprint, a shove, a stone or a loud noise sends it running. The copies make runs at you but only the real one bites, and torchlight on the real one wipes them away |
| Angler | Heavy. Ambles along with two lights that work like your torch; stare for half a second and it comes in great leaps, in a straight line, through crumbling walls and other monsters |
| Snatcher | Hangs from the ceiling and follows; grabs whatever stands still, never what moves. It hurts you and drops you at the start of the level. A monster goes back to its own zone, and the second time it is gone; heavy ones it cannot lift. It waits 6 seconds at the start of a level |
| Ghoulcub | Sits in open places; at 4 tiles it screams, which maxes your fear and stops you for 1 second, and leaps 2 tiles. A loud noise, a flare or a stone sets it off from further away, and then it does not leap |
| Warden | Owns the bones; attacks whatever stands on them, monsters before you, and never leaves them. Charges in a straight line, faster than a sprint. A boss: never eats, only roars for a moment after a blow |
| Hoarder | A nuisance; carries things (flares and bait too, never keys) home to its lair, which lies inside a Warden's or a Weaver's if there is one, and screams if it sees you in there |
| Likeness | Looks like the other survivor, without a face or a sound; fetches monsters and leads them to you |
| Weaver | A giant spider, blind and deaf. Covers the floor in web, and feels every step on the web it stands on, yours or a monster's. Webs you to slow you down, then walks over. A monster it wraps up for a while |
| Nightsmog | A cloud that drifts to torchlight and grows; chokes the torch, slows you by 30% and makes you cough aloud. Harmless alone. A flare shrinks it |

**Barnacle rot** (`%` on a map) is a hazard, not a monster: it creeps over the floor, slows whatever treads on it and stabs you every 4 seconds. A flare burns it back.

**Modes:** fifty-two story levels on Easy, Normal or Hard, then **Endless** (generated levels, one life). Endless opens when the story is finished. Any level you have reached can be started again from its picture.


| Action | Keys (remappable) | Touch |
|---|---|---|
| Walk | WASD / arrows | Drag on the left half |
| Aim the torch | Mouse | Drag on the right half |
| Torch on/off | F / Tab | Torch |
| Sprint | Space | Drag past the ring |
| Sneak (quiet, slow, torch lowered) | Shift / C | Stay in the small circle |
| Use item, shove, drag | E / click | Round action button |
| Drop or swap | Q | Drop |
| Pause | P / Esc | ☰ |

**Settings**, in tabs:

| Tab | What |
|---|---|
| Sound | Master, mute, a switch and a level for every kind of sound, speech too, and a sound test: every sound by name with a play button and its own level |
| Your settings | Export to a file and import it on another device (`backup.js`) |
| Screen | Brightness, text and meter size, detail, screen shake, vibration |
| Accessibility | Plain letters, high contrast, captions, reduce flashing, game speed, press once to sprint or sneak, **Arachnophobia** (the giant spider becomes a beetle that spews glue, in every picture and word) |
| Game | Hints, language, developer tools |
| Controls | Every key and mouse button; on touch, aiming, left-handed layout and buttons |
| Extras | Intro, ending and credits, once you have seen them |
| Developer | Only when developer tools are on (also the `` ` `` key in play): no harm, frozen monsters, whole map, speed, place a monster, any number in `tunables.json`. A run they were used in sets no record |

**Your character** (name, body, skin, hair, beard, hat) is chosen before Singleplayer or Co-op and is remembered. Your partner sees it. The Likeness wears it, without a face: your partner's with two players, your own when you are alone.

## Develop

- Static, no build step. Serve the folder (e.g. `npx serve .`) and open `index.html`.
- Content lives in `data/*.json` (levels, creatures, floors, hazards, props, diary, tunables).
- Every word on screen is in `data/text.json`, and every monster number is in `data/creatures.json`. See [Changing words and monsters](#changing-words-and-monsters).
- Checks: `npm test`, which is `npm run test:quick` then `npm run test:levels` (rules, balance, levels, library, a bot that plays every level, difficulty simulation, generated levels); `node scripts/test-difficulty.mjs --table` prints win rates per level, `--phone` compares a laptop with a phone (slower presses, `heat.phoneLag` in `tunables.json`); `node scripts/generate-level.mjs 7 3` prints a generated level and `node scripts/validate-manifest.mjs`. On GitHub the level tests are split over several machines and only run when `node scripts/level-fingerprint.mjs` differs from a run that passed (`--list` shows the files it covers). To run them anyway, start *Check and deploy* by hand.
- Design: `specs/design.md`. Choices: `specs/decisions.md` (append-only).

## Hub integration

The hub ([dandoesgamedev.github.io](https://dandoesgamedev.github.io/)) lists this game from `ddgd.json` at the repo root, on its hourly **Sync games** run.

### `ddgd.json`

| Field | Required | Meaning |
|---|---|---|
| `title` | yes | Card title |
| `tag` | yes | Short line under the card, e.g. `Walker puzzle · browser` |
| `detail` | yes | One sentence, max 140 characters |
| `status` | yes | `live`, `wip` or `hidden` |
| `version` | yes | e.g. `"1.0"` (no leading v). Shown as tiny `Title v1.0` text bottom-right while playing. Convention: `0.1` new, `0.2` in development. **`live` requires `1.0` or above** (validator fails otherwise) |
| `order` | no | Lower numbers come first (default 100) |
| `url` | no | Play link if not this repo's Pages URL (e.g. itch.io) |

### Version badge

`index.html` loads `/ddgd-version.js` from the hub. It reads `title` and `version` from this game's `ddgd.json` and shows them in very small text at the bottom right. Bump `version` when you ship a notable update.

If it covers something of yours:

- **Fixed element in the corner**: `:root { --ddgd-version-bottom: 40px; }`
- **Bottom bar that changes height**: add `data-ddgd-bottom-bar` to it; the badge stays above it

## Layout

| Path | What |
|---|---|
| `index.html` | Page shell; loads the hub pause menu (Resume / Settings / Return to title / Quit) |
| `game.js` | Entry point: input, saves, screens, co-op and sound |
| `menu.js` | The title's pages: Story or Endless, who is playing, difficulty, levels, co-op. Also arrow keys in menus and tips |
| `title.js` | The cavern behind the title: a small WebGL scene that goes deeper with every page |
| `settings.js` | The settings, the keys and the developer tools |
| `look.js`, `data/looks.json` | What a player can look like. A new hat is a row there and a drawing from `render-heads.py` |
| `cards.js` | The picture on each level's card: the start of its map, and the shapes of its monsters |
| `ui.css`, `assets/ui/` | The parchment: colours, letters and paper for every menu |
| `sim.js` | The rules, with no DOM. Browser and test bot both run this |
| `rot.js` | Barnacle rot: how it creeps and burns. Numbers: `rot` in `tunables.json` |
| `plants.js`, `iso-plants.js` | The plants: what they do, and how they look. Moss and Wallcreepers grow by the rule in `rot.js` |
| `beasts.js` | The Flenser, Giant Bat and Brightseeker, called by `sim.js` in the same way as `hunters.js` |
| `swimmers.js` | The Mongilesis, Aligrat, Pearlsiren, Snow-wight and Undine, called in the same way, and how three of them follow you in and out of the water |
| `gems.js` | The crystal pieces: beam crystals, thorns, pillars, rolling logs, magnets, chiming stones and shed glass. `iso-gems.js` draws them in 3D |
| `mimics.js` | The Shardshedder, Crystalline Likeness and Sapphire Likeness, called like `hunters.js` |
| `fungal.js` | The Fungal Creep: Sondebulbs, the Sondebloom, the eggs, the Fungal Clickers and the Sondehound. `iso-fungal.js` draws them in 3D |
| `forest.js` | The Stonesiren and the Hivemind, called like `hunters.js`. `iso-forest.js` draws moss, cave trees and logs in 3D |
| `cold.js` | Cold rooms, how much they slow you, and how mist creeps out from cold water |
| `iso-water.js` | What water leaves behind, for the 3D view: its height in each room, springs, porous walls, mist |
| `hunters.js` | The Phanthom, Angler, Snatcher and Ghoulcub, called by `sim.js`. Their numbers are in `data/creature-defaults.json` |
| `iso.js` | The view: isometric, WebGL 2. Lights the cave with your torch, animates sprites, particles, labels. Reads the rules, never changes them |
| `iso-world.js` | Turns a level into triangles: rock, water, doors, grates, stairs, traps, objects, items. No drawing, so CI builds every level |
| `hud.js` | Everything pinned to the screen, in both views: body, meters, torch cells, hand, messages. Draws pictures, not labels |
| `render.js` | The old flat view: used without WebGL 2, or with `?flat=1` |
| `map.js` | The corner map. What it shows is `map` and `mapEntities` in `data/difficulty.json` |
| `data/art.json` | Which sprite sheet each monster shape uses, and their animations. Feel: `iso` and `minimap` in `tunables.json` |
| `scripts/art/` | Makes `assets/iso/`: `cast.py` (models and poses), `rig.py`, `render-sprites.py <name>`, `find-bulbs.py angler` (run it after rendering the Angler: its beams hang from the drawn lights), `make-portraits.py` (also the black shapes on the level cards), `render-heads.py` (hair, beards and hats, which lie over the bodies in the same frames, and the pictures in the character editor), `make-textures.py`, `make-paper.py`. Needs `pip install bpy numpy pillow` |
| `scripts/art/make-pictures.mjs` | Photographs the running game: `library` makes the Library's Environment pictures, `shots` makes the hub carousel pictures in `assets/shots/`. Run both again after changing how the game looks |
| `cinema.js`, `cinema.css` | The intro and the outro: a comic page the camera moves over, with subtitles and voices |
| `scripts/art/cut-figures.py` | Cuts two sheets of black silhouettes (broad build, slim build) into the `figure-*` pictures in `assets/cinema/`. Needs `pip install numpy pillow scipy` |
| `audio.js` | Recorded sounds from `data/audio.json`, synthesised when there is no file |
| `content.js` | Prepares the data: creature mixes, difficulty presets |
| `gen.js`, `route.js`, `mapkit.js` | Level generator, route finding, map building blocks |
| `specs/design.md` | Design plan: loop, rules, data schemas, roadmap |
| `specs/decisions.md` | Append-only decisions log |
| `.github/ISSUE_TEMPLATE/` | **Epic** (one per game) and **Feature** (one thing per issue) |
| `data/` | Content as JSON (cards, units, levels) and `tunables.json` for feel constants |
| `scripts/validate-manifest.mjs` | Manifest check, run in CI |
| `.github/workflows/deploy.yml` | Check on PRs; check and deploy on `main` |

### Gameplay screenshots

The hub carousel shows 2-3 gameplay frames per live game, crossfading while its card is focused. They are captured by the hub's **Capture gameplay shots** workflow from the deployed game, using the `shots` block in `ddgd.json`. It re-captures whenever this repo gets a new commit (about 10 minutes later, once Pages has deployed).

```json
"shots": {
  "steps":   [ { "click": "#btnPlay" }, { "text": "Level 1" }, { "wait": 3000 } ],
  "count":   3,
  "every":   2500,
  "between": [ { "down": "KeyD" } ],
  "clip":    "canvas"
}
```

| Field | Meaning |
|---|---|
| `steps` | Run once after load to get into gameplay: `click` (CSS selector), `text` (click visible text), `wait` (ms), `down` / `up` / `press` (key), `mouse` ([x, y]) |
| `count` | Frames to save (default 3) |
| `every` | Ms between frames (default 2500) |
| `between` | Steps run between frames, e.g. move the player |
| `clip` | Capture only this element (usually `canvas`) instead of the whole page |

Without a `shots` block a live game falls back to a single `assets/games/<slug>.jpg` on the hub, or a plain colour.

## Intro and outro

`data/cinematics.json` holds the panels, camera, figures and timing; its `note` explains each field. The words are in `data/text.json` under `cinema.lines`.

| To change | Do |
|---|---|
| A picture | Replace the file in `assets/cinema/`, same name and shape. No people in it |
| A figure | Replace `figure-<pose>-<m or f>.webp`: flat black, clear background, square, feet 5% above the bottom edge |
| A voice | Give the line `"voice": { "m": "assets/audio/voice/i1a-m.mp3", "f": "…" }`. The scene waits for the voice, so `secs` no longer counts |

Check with `node scripts/check-cinema.mjs`. In the browser console, `__tunnels.playFilm('outro')` plays one.

## Credits and licence

[CREDITS.md](CREDITS.md). Copyright (c) 2026 Daniel Newby, all rights reserved: free to play, not free to share, copy or reuse ([LICENSE](LICENSE)). In the game: Settings > Extras, from `data/credits.json`.


- The intro and ending voices (George, Lily, Liam and Alice) and the sound effects in `assets/audio/` were made with ElevenLabs (elevenlabs.io) on the paid Starter plan, which allows commercial use. The sound effects are listed in `data/audio.json`.

## Co-op (experimental)

Two players, online, on the normal levels. One makes a room, the other joins with a five-letter code or a link.

- **Off switch:** `"enabled": false` in `data/coop.json`. With no `relay` address there, the button is hidden too.
- **How it works:** the host's browser plays the real game for both. The guest sends what they press and gets the world back 15 times a second.

| File | Job |
|---|---|
| `relay/` | The relay: passes messages between the two. Runs on Cloudflare, not on this site |
| `link.js`, `coop.js` | The connection; what is sent |
| `data/coop.json` | On or off, relay address, timings, and `tunables` that only co-op uses |

**Set up the relay (once):**

1. `cd relay && npx wrangler deploy` (it opens a browser to log in to Cloudflare; the free plan is enough)
2. Put the address it prints in `data/coop.json` as `"relay": "wss://tunnels-relay.<your-name>.workers.dev"`

**Try it at home:** run `npx wrangler dev --var ORIGINS:http://localhost:8080` in `relay/` and `python3 -m http.server 8080` in the repo, then open `http://localhost:8080/?relay=ws://localhost:8787` twice.

## Data format and translations

Everything a designer or a translator changes is a row in `data/*.json`. Words stay in English on the row they describe.

| File | What it does |
|---|---|
| `content.js` | `FILES` lists every data file the game reads. A new file goes there, and nowhere else |
| `data/lang.json` | Says where the words are in each file, and which languages exist. A new kind of text gets a line there |
| `data/library.json` | What the Library rates, its sections, and the hint on each greyed-out entry |
| `readouts.js` | Hovertext, popups and the long-press ring on the torch, stamina, noise, fear, heartbeat and air. Words: `readouts` in `data/text.json`; time: `long_press_ms` in `data/tunables.json` |
| `rules.js`, `specs/level-rules.md` | The level rules that can be counted, and all of them in words |
| `bot.js`, `scripts/lib/bot.mjs` | The headless player, and the loader that scripts use with it |
| `story.js` | the road through the story: what follows what, where it forks, how levels are numbered, which ones you may start from |
| `heat.html`, `heat.js`, `heat-page.js`, `heat-worker.js` | The danger maps: open `/heat.html`, pick a level, the bot plays it and colours it. `heat.js` does the counting and the drawing, for the level editor too |
| `editor.html`, `editor.js`, `editor.css`, `custom.js` | The level editor: open the game with `?editor_enabled=true`, then Custom Levels, Level Editor. `custom.js` keeps the levels, makes and reads the codes, and says what is wrong with a level. *Share, Copy as a row* gives the row for `data/levels.json` |
| `library.js`, `library.css` | The Library: its tabs, and what an entry shows at each stage |
| `lang.js` | Puts a translation over the English |

- **Add a language:** add it to `languages` in `data/lang.json`, run `node scripts/make-lang.mjs fr`, and fill in each empty `to` in `data/lang/fr.json`. Run the script again after the English changes: it keeps what still fits, and shows the old translation of what does not.
- **What is not translated yet shows in English.** So does a line whose English has changed since.
- **`?lang=test`** puts accents on every word that can be translated. Plain English on the screen is a word somebody left in the code.
- A level's `name` is how other files find it, so do not translate or change it. `title` is what the player reads, and is the same unless you set it.
- `data/phobia.json` swaps English words. Another language needs its own list there.

## Changing words and monsters

No code needed. Run `node scripts/check-data.mjs` afterwards: it catches typos and missing words.

| To change | Edit |
|---|---|
| What a greyed-out Library entry hints at | `hint` on the row of the monster, item or tile, or `hints` in `data/library.json` |
| When a stat counts as low, medium or high | `bands` in `data/library.json`. The rating follows the real numbers |
| Any message, button, label or menu line | `data/text.json`. `{name}` and the like are filled in by the game. A list of lines means one is picked at random |
| Hints in a level | `hints` in `data/levels.json` |
| The order of the levels | `data/level-order.json`, by name |
| The road through the story, and where it forks | `data/route.json`: steps of one kind of place, or two to choose between. The last level before a choice has `forks` in `data/levels.json`: `[{ "to": "mines", "at": [x, y], "exit": "ladder" }]`, one for each way out. What you see through it is `beyond` in `data/biomes.json` |
| How far the fungus grows in a level | `grows` in `data/levels.json`: 1 = bulbs that only repeat, 2 = as far as eggs that never hatch, not set = all of it. Numbers: `sondebulb`, `sondebloom`, `sondeclutch` and `fungal` in `data/tunables.json`. A creature with `born` is never drawn on a map: it hatches |
| What is different for one or two players in a level | `with` in `data/levels.json`: `"with": { "1": [[x, y, "f"]], "2": [[x, y, "u"]] }`, `.` clears a tile |
| A diary entry | A row in `data/diary.json`: `level`, what it is about (`creature`, or `about`: the letter of a tile, or the `id` of an item or object), `part` and the words. Then a `D` on the map of that level. `slip` instead of `part`: old parchment from two people |
| Kinds of place, and what lives there more often | `data/biomes.json`. A level belongs to the biome that names it |
| Crank lamp | `crank` in `data/tunables.json` |
| Mirror crystal (`@`), echo hall (floor `h`) | `crystal` and `echo` in `data/tunables.json`; how often Endless has them, in `data/generator.json`. How light is thrown: `mirror.js` |
| Rotten bridge, flood room | `&` and `z` on the map, always with an `under` map; `bridge`, `sunkSecs` and `flood` in `data/tunables.json`. Put a way up (`x`) under dry floor at every edge |
| Rooms that flood, and their wheels | `Θ` floor and `Ω` wheels on the map, with an `under` map. In `data/levels.json`: `"basins": [{ "at": [x, y], "full": true, "after": 45 }]` (a tile of each room; starts full; fills by itself after so many seconds) and a wire that `fills` or `drains` them by their place in that list. All wheels on one wire turn together. Every tile under a room must be open below. Times: `basin` in `data/tunables.json` |
| Cold rooms and mist | `"cold": [[x, y, width, height]]` and `"mist": true` in `data/levels.json`; `cold`, `mist` and `iso.wet` in `data/tunables.json` |
| Plants | On a map: `u` glowcaps, `-` Verdantsmoker, `;` Chemshroom, `'` Faerie Moss (starts there), `9` Reedling, `!` thornspikes, `/` thorn wall, `8` rock with a Wallcreeper, `}` Mantrap Door. Numbers: `smoke`, `chemshroom`, `mantrap`, `moss`, `creeper`, `reedling` in `data/tunables.json`. How many Endless has: `plants` in `data/generator.json` and `data/biomes.json` |
| Mine cart and bad air | `cart` and `badAir` in `data/tunables.json`. On a map: `_` rails (one line, no forks), `j` a cart standing on them, `$` bad air |
| Levers, twin locks, winches, air valves, wired plates | `wires` in `data/levels.json`: `{ "by": [[x, y]], "opens": [[x, y]] }`, or `"air"` for pockets under water; `"1": {...}` changes a wire for one player. Times are `wire` in `data/tunables.json` |
| Stone doors | `5` on a map, opened by a wire: `"wires": [{ "by": [[x, y], ...], "signs": [[x, y], ...], "opens": [[x, y], ...] }]`. Sockets `1` and sigils `6`, or turning stones `3` (left to right), one judging stone `4` and as many `signs` |
| Ways out | rows in `data/exits.json`; a level can name one with `exit` |
| Cracked walls, wall windows, tight gaps | `y`, `0`, `q` on a map; rows in `data/gates.json`; `gap` in `data/tunables.json` |
| Crumbling walls, glowcaps, nerve | `hits` in `data/gates.json`; `wall...`, `glowcap` and `nerve` in `data/tunables.json` |
| How to play, diary, sound captions | `data/help.json`, `data/diary.json`, `captions` in `data/audio.json` |
| What Arachnophobia swaps | `data/phobia.json`: drawings and words |
| One monster | Its row in `data/creatures.json`. Add any stat below to that row |
| Every monster at once | `data/creature-defaults.json`, used wherever a row does not set its own |
| Monsters by difficulty | `monsterSpeedMult` and `creatureSense` in `data/difficulty.json` |

| Stat | Meaning (distances in tiles, times in seconds) |
|---|---|
| `speed`, `touch` | How fast; `kill` bites, `drain` takes torch charge, `bump` knocks you away |
| `size` | How big it is drawn (1: as modelled). Set `touchRange` to match |
| `health` | How many wounds it survives (2, like you). Only another monster can wound it: code calls `wound(c, by)`, and the wounded one runs from `by` for the rest of the level |
| `damage`, `touchRange` | Wounds per bite (you have 2), how close counts as touching |
| `heavy`, `stunMult`, `knockMult`, `braceSecs` | Hits do not stun it and shoves do not move it; for the others, how long and how far a hit works, and how long until a shove works again |
| `hearMult`, `smellRange`, `trailReach` | How well it hears (every row must say, 0 is deaf), how far it smells blood; how far it reaches for the next footprint |
| `darkSight`, `lightSight` | How far it notices you with your torch off, and with it on or in some other light. Every row must say; 0 is blind |
| `scare`, `scareGrow`, `scareSecs`, `scareFade` | How frightening it is: more scare is felt sooner and from further off. How much that grows, over how many seconds of standing still, and how much faster it fades when it moves |
| `scaredAt`, `calmAt`, `standOff` | For `knowsWhenScared`: the fear (0 to 1) that makes it attack, the fear that makes it stop, and how far off it stands |
| `rageSpeed`, `rageSecs`, `packSize`, `findRange`, `signalSecs`, `hearKin` | For `seeksLight`: how fast it runs once `packSize` of them are after you, from how near it finds a lit player, how long it stops to howl then, and how well it hears other monsters |
| `runOnTiles` | For `followsTrail`: how far it runs on the way you were going once the trail ends |
| `slideNoise`, `slideSecs` | The sound a long body makes as it moves, and how often |
| `twitchAt`, `twitchSpeed`, `twitchSecs` | For `stalksUnseen`: when it twitches a step forward while you hold its eye |
| `boundTiles` | For `chargesWhenSeen`: how long one leap of its charge is |
| `huntSecs`, `tireSecs`, `restSecs` | For `clingsToWalls`: how long it hunts after last noticing you, how long before it tires, how long it rests |
| `strollMult` | How fast a `crossesWalls` monster crosses the level when it is not hunting, as a share of `speed` |
| `wanders`, `zone`, `prowlMult`, `idleSecs` | Whether it ambles about when nothing disturbs it, how far from its home (tiles), how fast (share of `speed`), and the shortest and longest rest between walks |
| `call`, `callEverySecs`, `wakes`, `searchSecs` | How far its call carries (0: never), how often; whether calls wake it, and how long it then looks |
| `voiceRange`, `voiceEverySecs` | How far you hear it, and the shortest and longest gap |
| `eats`, `feedRange`, `feedReach` | Whether, from how far, and how close it goes for flesh and bait |
| `range`, `drain`, `sip`, `dim` | For `drainsTorch` and `dimsTorch`: how far it works, charge per second right beside it and at the edge, how much it dims (0 to 1) |
| `homeless` | It has no zone: it drifts anywhere until something draws it |
| `signal` | For `signals`: how far its rattle carries to those with `heedsSignals` (0: never), every `callEverySecs` |
| `flankTiles` | For `boxesIn`: how far ahead of a fast swimmer the pack aims |
| `orbit`, `flitTurn`, `flitJitter`, `speedWobble` | For `bounces`: how it flies around lights |
| `torchBright`, `fireBright`, `buzzEase`, `buzzSpeed`, `flapSecs`, `flapNoise`, `stirSecs`, `bumpSpeed`, `bumpEverySecs` | For `bounces`: how bright it finds a torch and a wall fire, how quickly it gets excited, how much faster and louder that makes it, how long the noise keeps others searching, and how hard and how often it bumps you |
| `webStart`, `webReach`, `webLay`, `webRange`, `webSpeed`, `webEverySecs`, `webAimSecs`, `runRange`, `webRunRange` | For `weaves`: patches of web it starts with, how far from its lair it spins, from how far it covers bare floor and shoots at you, how fast a blob flies, the gap between two, how long it rears up first, and how close it runs at you free and webbed (at `rageSpeed`). How wide a patch is: `webSize` (tiles each way) in `tunables.json`. What web does to you: `webSlow`, `webSecs`, `webBreakSecs`, `webHit` in `tunables.json` |
| `segments`, `segmentGap` | For `roamsRandomly`: a body of many parts that follow the head's exact path |
| `marks`, `marksTiles` | The floor that is its own ground (`+` bones, `=` lair), and how far around it that floor is laid where a map draws none |
| `grudge`, `maulSecs`, `maulNoise` | For `guardsGround`: how much nearer another trespasser must be before it switches, how long it is busy with a monster and how loud that is |
| `findRange`, `shriek`, `shriekSecs` | For `hoards`: how far it spots things to take, how loud it screams, and the gap between two screams |
| `fetchTiles`, `fetchEverySecs`, `beckon`, `giveUpSecs`, `tapSecs`, `tapNoise`, `disguiseTiles` | For `leadsOthers`: how far it goes for a monster, how long between two, how close it leads it, when it gives up, how often and how loud it taps for the ones that listen, and how close you must be before it stops wearing your partner's name |
| `biteRange`, `gapeSecs`, `lungeSecs`, `lungeSpeed`, `gulpSecs` | For `fearsTwoLights`: how close it stops to open up, how long it shows its teeth, then how long and how fast it lunges, and how long it stays shut after |
| `dazeSecs`, `fleeSpeed`, `wailNoise`, `wailEverySecs` | For `fearsTwoLights`: how long two bright lights hold it before it runs, how fast it runs, and how loud and how often it wails in its corner |
| `standSlack`, `crowdMult`, `backMult` | How far past `standOff` you must go before a watcher moves (tiles). How close is too close, as a share of `standOff` (for `screams`, of `wakeRange`), and how fast it then backs off, as a share of `speed` |
| `wokenSecs`, `searchTiles` | How long a call keeps it alert, and how wide it looks around when it searches |
| `fleeTiles`, `roamTiles`, `driftTiles`, `hideTiles`, `seatTiles` | Shortest and longest distance it picks a place at: a Shade in flight, a Shade crossing the level, smoke (and the Weaver on its web) wandering, a Phanthom bolting, a Ghoulcub choosing where to sit |
| `fireTiles`, `swaySpeed`, `seatApart` | How close smoke hangs to a wall fire, how much the Serpent winds, how far apart Ghoulcubs sit |
| `chargeNoiseSecs`, `ramRange`, `blinkSecs` | For those that charge: time between two footfalls, how near a monster must be to be knocked aside, and how long you can look away before an Angler forgets you |
| `graspRange`, `preyStillSecs`, `spareSecs` | For `hangsFromCeiling`: how near you must stand still, how long a monster must, and how long a dropped one is left alone |
| `fetchLeast` | For `leadsOthers`: it does not fetch a monster nearer than this |
| `goop` | Whether it leaves a wet trail (looks only) |
| `smoke` | How much dark smoke it sheds |
| `text` | Its own messages: `seen`, `bite`, `biteWhere`, `death`, `drain`, `arriveThought`, `arrive`, `secs` |

What a monster does comes from its `traits`; `data/traits.json` lists them and which ones clash.
