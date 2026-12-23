# Design Profile
scope: project:The Tunnels
updated: 2026-12-23

## Principles
- I prefer **a bar for anything that runs out**, because its level can be read at a glance. (source: stamina as a filling boot was slower to read)
- I prefer **a picture for a warning**, because it says something is wrong and is not a supply. (source: quiz, noise rings and fear eye)
- I prefer **things that stay in one place and dim when idle** over things that hide, because you always know where to look. (source: quiz)
- I prefer **showing only what changes play**, because the rest is clutter. (source: the body figure showed lost limbs that had no effect)
- I prefer **text laid over the scene** without boxes, because the cave stays visible. (source: map as an overlay; "the text area improvements are great")
- I prefer **strength that matches size**: a quieter sound is a fainter ring. (source: sound rings)
- I prefer **one new thing at a time**, because a player can only plan around what they can read. (source: Moth Hall)

## Tokens (project files override per axis)
- Type: system sans for both; 10 / 12 / 13 / 15 / 22 px, scaled by the "Text and meter size" setting
- Colour roles: background `#05070c`, ink `#e8dfc4`, accent and torch `#f5c542`, danger `#ff5a4d`, health `#8fd6a0`, stamina `#8fbf7a`, air `#7fd0ee`
- Shape: bars 2.5 px radius with a 1.2 px outline; touch buttons are circles
- Spacing: 14 px from the screen edge
- Motion: idle readings at 55%; only an alarm pulses, and "Reduce flashing" stops it

## Bans
- Meters whose shape hides the amount (filling icons)
- Panels and boxes behind text or the map during play
- Readings that move or vanish
- More than one new monster in a level, or three kinds close together (`scripts/check-pacing.mjs`)

## Allowed defaults (chosen on purpose)
- none yet

## Open questions
- Typeface: the system font is a default nobody chose. Keep it, or pick one that suits the game?
- Title screen: centred stack of buttons. Keep, or change?

## Decision log
- 2026-12-23 | The Tunnels | corner map | change | smaller, no background, an overlay
- 2026-12-23 | The Tunnels | stamina as a filling boot | change | back to a bar: do not break sight reading
- 2026-12-23 | The Tunnels | body figure | change | removed: limbs have no effect on play
- 2026-12-23 | The Tunnels | health | change | heartbeat only: green and slow, or red and fast
- 2026-12-23 | The Tunnels | noise and fear | keep | pictures, because they are warnings
- 2026-12-23 | The Tunnels | idle readings | change | dimmed in place
- 2026-12-23 | The Tunnels | messages at the bottom, thoughts overhead | keep | "great"
- 2026-12-23 | The Tunnels | sound rings | change | fainter when quieter
