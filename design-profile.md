# Design Profile
scope: project:The Tunnels
updated: 2026-12-26

## Principles
- I prefer **a bar for anything that runs out**, because its level can be read at a glance. (source: stamina as a filling boot was slower to read)
- I prefer **a picture for a warning**, because it says something is wrong and is not a supply. (source: quiz, noise rings and fear eye)
- I prefer **things that stay in one place and dim when idle** over things that hide, because you always know where to look. (source: quiz)
- I prefer **showing only what changes play**, because the rest is clutter. (source: the body figure showed lost limbs that had no effect)
- I prefer **text laid over the scene** without boxes, because the cave stays visible. (source: map as an overlay; "the text area improvements are great")
- I prefer **strength that matches size**: a quieter sound is a fainter ring. (source: sound rings)
- I prefer **one new thing at a time**, because a player can only plan around what they can read. (source: Moth Hall)

## Tokens (project files override per axis)
- Type: ~~system sans for both~~ -> IM Fell English for titles, Alegreya for everything else; system sans with "Plain letters" (2026-12-26); 10 / 12 / 13 / 15 / 22 px, scaled by the "Text and meter size" setting
- Colour roles in play, muted to go with the diary (2026-12-26): background `#05070c`, ink `#e8dfc4`, headings `#f0dfb8`, torch `#e6a63f`, danger `#ec5a41`, health `#a9c08a`, stamina `#9cab62`, air `#93bcc0`
- Menus only: paper `#d6bf94`, ink `#2a1a0e`, one accent, rust `#7f2a17`; torn edges from pictures, no rounded cards, no drop shadows on parts (2026-12-26)
- Shape: bars are ruled by hand, two lines with the corners overshot; touch buttons are torn scraps of dim paper with ink pictures (2026-12-26)
- Library: photographs with a pale edge, glued in a little crooked; ink outlines for what you have not met; ratings as a ledger with dotted lines; traits as rust stamps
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
- none

## Decision log
- 2026-12-23 | The Tunnels | corner map | change | smaller, no background, an overlay
- 2026-12-23 | The Tunnels | stamina as a filling boot | change | back to a bar: do not break sight reading
- 2026-12-23 | The Tunnels | body figure | change | removed: limbs have no effect on play
- 2026-12-23 | The Tunnels | health | change | heartbeat only: green and slow, or red and fast
- 2026-12-23 | The Tunnels | noise and fear | keep | pictures, because they are warnings
- 2026-12-23 | The Tunnels | idle readings | change | dimmed in place
- 2026-12-23 | The Tunnels | messages at the bottom, thoughts overhead | keep | "great"
- 2026-12-23 | The Tunnels | sound rings | change | fainter when quieter
- 2026-12-26 | The Tunnels | menus | change | "weathered parchment, like an old-timey diary" (Dan)
- 2026-12-26 | The Tunnels | title screen | change | a cavern with torches; each choice goes further down (Dan)
- 2026-12-26 | The Tunnels | parchment and old serif, though both are common defaults | keep | chosen for the diary the player finds in the caves
- 2026-12-26 | The Tunnels | Library, readouts and touch buttons | change | "doesn't fit the revamped interface theme" (Dan): the diary look now goes everywhere
