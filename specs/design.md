# The Tunnels — Design

> **One line:** sneak through dark tunnels with a dying torch; every creature has one rule you learn from diary pages.

| Status | Size | Players | Stack | Based on |
|---|---|---|---|---|
| live 2.1 | weekend | solo; 2 online (experimental) | Vanilla JS, WebGL 2 + canvas | Darkwood |

**Kill if:** every creature is beaten by "keep the torch on it".

---

## 1. Core loop

```mermaid
flowchart LR
  A[Enter tunnel] --> B[Listen, look, read a page] --> C[Work out each rule] --> D{Reach the exit?}
  D -- hit once --> E[Bleeding: bandage or run] --> B
  D -- hit twice --> F[Dead: retry level] --> A
  D -- yes --> G[Next tunnel, same torch charge] --> A
```

- **Hook:** the torch helps against some monsters and draws others, and it is running out
- **Fail state:** a second hit
- **Win state:** out of the last level; then Endless, where the score is depth

## 2. Rules

### Every frame
- One free hand, one held item; the other hand has the torch
- Every monster is one puzzle, and no two share it. One monster's puzzle should fight another's: the light that holds a Weeper calls Mothrit, whose noise calls Clickers
- Only the Hound howls for others (and the Bloodgill, under water). Mothrit draw others with their wings
- Undisturbed monsters amble slowly inside their own zone, and go back to it after a hunt. The Shade crosses the whole level, the Serpent goes where it goes, Patience always comes
- Water monsters rarely crawl out on land (`strays` in `levels.json`, `land` in `generator.json`). A Siltclaw on land feels running feet
- Sprinting and loud floors make noise; noise pulls hearers and leaves a trail. Hearers go to the loudest noise, so a stone beats a footstep
- Sneaking is slow and nearly silent, and lowers the torch: less light for the same charge
- Fear: each monster has a `scare`. More of it is felt sooner and from further off. A monster that is hunting you, up close, is by far the worst; one that is not after you frightens about half as much. Past the threshold your torch shakes, your path wavers, you mutter, your heart is louder, and you move a little faster. The Dread attacks when you break
- Nightsmog: comes to a lit torch, dim lights and wall fires; blind to you in the dark; deaf. A strong light (`lights()`) burns it down to its first size and holds it. It has no teeth: put it near things that do
- Barnacle rot: grows on the level clock, faster while small, three times as fast under someone who bleeds. It grips every monster that walks, too (`treads`)
- Under water, sprint swims fast: more air, and ripples the Siltclaw feels. Slow strokes hide you
- First hit tears out a chunk and buys a bite of time (the pack eats); you bleed until bandaged or out
- Exits are gated: key and door, crate on a plate, or something heavy in the way

### Edge cases
- Mixed monsters take every trait of both parents; conflicting traits are refused by `data/traits.json`
- Something wedged: Restart level in the menu (in Endless, End this run)
- Monsters follow passages, never rock, except the Shade, which crosses rock but never stops in it; surfacing never drops you inside a wall

### Co-op (experimental, `data/coop.json`)
- Two players, the same levels; each has their own torch, hand, wounds, fear and air
- A monster goes for the nearest player it cares about; either torch counts as light on it
- If one dies, both start the level again; both must stand at the exit to leave
- **Kill if:** it is not more fun than solo after 3 or 4 levels with a friend

## 3. Content as data

| File | One row is |
|---|---|
| `levels.json` | a hand-made level: `map`, `under`, `lights`, `timed`, `hints`, `solve` (for the bot) |
| `creatures.json`, `creature-defaults.json`, `traits.json` | a monster; stats it does not set itself; which traits conflict |
| `text.json` | every word on screen that does not belong to a level, monster, item or page |
| `items.json`, `objects.json`, `gates.json` | held items; pushables; doors, grates, plates |
| `floors.json`, `hazards.json`, `props.json` | tile types |
| `diary.json`, `help.json` | a page; a How to play card |
| `difficulty.json`, `balance.json` | a preset (overrides of tunables); what the difficulty tests must find |
| `generator.json` | where each monster may appear in a generated level |
| `audio.json` | a recorded sound or a caption |
| `tunables.json` | feel constants |
| `coop.json` | co-op: on or off, relay address, timings, its own overrides of tunables |

## 4. Screens

```mermaid
flowchart LR
  T[Title: Play, Continue, Endless, difficulty] --> P[Play] --> R[Results] --> T
  P <--> M[Hub pause menu: settings, help, library, restart] 
```

## 5. Balance targets (`data/balance.json`, checked in CI)

- A careful person wins each level at least 60% (Easy), 40% (Normal), 15% (Hard) of the time
- "Keep the torch on it" alone, and sprinting alone, must each lose most levels
- One new monster per level, met alone and after its page; at most 2 kinds close together (`scripts/check-pacing.mjs`)
- Each preset costs at least 1.2x the hits of the one below

## 6. Open questions

- [ ] Does it sound right? Nobody has checked the audio by ear (#47)

---

Decisions go in [`decisions.md`](decisions.md) (append-only).
