# The Tunnels — Design

> **One line:** sneak through dark tunnels with a dying torch; every creature has one rule you learn from diary pages.

| Status | Size | Players | Stack | Based on |
|---|---|---|---|---|
| live 2.7 | weekend | solo; 2 online (experimental) | Vanilla JS, WebGL 2 + canvas | Darkwood |

**Kill if:** every creature is beaten by "keep the torch on it".

---

## 1. Core loop

```mermaid
flowchart LR
  A[Enter tunnel] --> B[Listen, look, read a page] --> C[Work out each rule] --> D{Reach the exit?}
  D -- hit once --> E[Bleeding: bandage or run] --> B
  D -- hit twice --> F[Dead: retry level] --> A
  D -- yes --> G[Next tunnel, full torch] --> A
```

- **Hook:** the torch helps against some monsters and draws others, and it is running out
- **Fail state:** a second hit
- **Win state:** out of the last level. The outro shows it was not the way out: a crystal cave, then every level's time, then Endless, where the score is depth
- **Story:** two hikers lost in a storm fall into the ground. Alone, you wake without your partner; with two players you wake together. Told as comic pages (`cinema.js`)

## 2. Rules

### What makes a monster (read before adding or changing one)

| Rule | In practice |
|---|---|
| Monsters are puzzles | One or two rules, learnt from a page, then used. If "keep the torch on it" is the answer, it is not finished |
| Each has its own identity | No two share a puzzle. A shared feature weakens both |
| They want things for themselves | Food, light, quiet, territory. They are not there for the player |
| Their goals clash | One monster's want gets in another's way. One or two clashes each: if everything affects everything, nobody can see why something happened |
| They use the place, and the place uses them | A wall, a grate, water, bones or a glowcap changes what a monster does |
| Each piece is very simple | The depth comes from overlaps, not from longer rules |
| Players only value what they can see and understand | Every cause shows: a ring, a light, a sound, a crack, a word |
| Things react to a signal, not to a named object | Light, noise, blood, movement. Code asks "is there a light?" (`lights()`), never "is there a flare?" |
| Predictable monsters become tools | Timers, blockers, bait |
| The place and what emerges beat "use this item on that monster" | Before a new item, try a new overlap |
| Two monsters may have opposite answers only if the room gives a way out | A Weeper and a Hound: a glowcap holds one while you stand in the dark for the other |

### Every frame
- One free hand, one held item; the other hand has the torch
- Every monster is one puzzle, and no two share it. One monster's puzzle should fight another's: the light that holds a Weeper calls Mothrit, whose noise calls Clicker Hunters
- Only the Hound howls for others (and the Bloodgill, under water). Mothrit draw others with their wings. A Clicker Scout's rattle reaches Clicker Hunters and nobody else
- On a touch screen a monster has to stay on you for half a second before it bites (`thumbBiteSecs`), because thumbs are slower than keys. It goes by the player bitten, not by the room. A charge, a leap or a drop from the ceiling hits at once: it gave its warning already
- Every hit stuns: a shove, a stone, a flare, bait. Heavy ones (Serpent, Angler and the other big ones) are not stunned or moved, and the Library says so. After a shove a monster braces for a while, so nobody can be held for ever. A cart or an explosion still knocks a heavy one
- The bite rule: whatever bites tears out meat and stops to eat it (`devourSecs`). Nothing bites again before that, so being bitten buys time to get away. Patience does not eat: one touch is the end
- The Clicker Hunter is the fast one and the usual one. The Scout is slow, hears half as well again, and rattles about what it hears; a Hunter hears the rattle and runs to the sound, not to the Scout.
- The Hound walks to light and to sound, and hears other monsters from twice as far as you. When it finds you it stands and howls for half a second, then follows. It runs only while at least two of them are after you, so one alone can be walked away from
- The Clicker Scout trails you at a distance, clicking, and tells the Hunters where you are. It bites only those who stand still, and loses you after 6 quiet seconds. A Clicker Hunter that reaches the end of your trail runs on the way you were going: go quiet and turn off
- The Wick feeds on electricity: more the closer it is, faint sparks showing which way they go. Wall fires mean nothing to it. With no torch near it drifts without a home
- The Serpent is a moving obstacle: 1 tile thick, 13 long, slow, and random. Give it a wide berth, or put bait down
- The Gloom's arms lie on the wall behind it; only the front two reach into the room
- Siltclaws are big and slow, and feel only a sprint from far off (`kickRipple`). Several plan ahead: some follow, some swim to where you will be. Quiet water sends them home
- Undisturbed monsters amble slowly inside their own zone, and go back to it after a hunt. The Shade crosses the whole level, the Serpent goes where it goes, Patience always comes
- The Weaver feels only what moves on its web, so the floor is the puzzle: bare floor hides you, and a stone on web sends it away. Settings > Arachnophobia makes it a beetle with glue. It hunts monsters on its web too: it webs them and wraps them up for 12 seconds, without a wound
- Diary entries are written in parts, torn at the edges (`part` in `diary.json`): two for a monster, three for a boss or a tough one that comes back, two or one for a thing in the cave. The first part lies near the way in, before the monster and before the first rot; the later ones further off, or in a later level. The game puts them on the `D`s of the map by itself, nearest first. What you own never lies there again (with a partner: what you both own) Picking up a later part also gives you any earlier one you lack, folded inside it, so neither way at a fork reads a thing out of order. The days written in the pages run forwards along every way (`check-library.mjs`)
- Old parchment (`slip`): what two people left each other. In their words, never as a rule. Not counted, not mentioned before you find one
- Water monsters rarely crawl out on land (`strays` in `levels.json`, `land` in `generator.json`). A Siltclaw on land feels running feet
- Sprinting and loud floors make noise; noise pulls hearers and leaves a trail. Hearers go to the loudest noise, so a stone beats a footstep
- Every monster has three senses of its own: sight in light, sight in the dark, and hearing (`lightSight`, `darkSight`, `hearMult`). Most see far by light and little without. The Weeper and the Shade, which light stops, are the other way round, and so are the Phanthom and the Snatcher. The Vigil, Dread and Likeness see well both ways. The rest are blind and hear, smell or feel
- Sprinting empties the stamina in under 3 seconds, and it starts to come back 2 seconds after you stop (`staminaRestSecs`). A ring at your feet shows it while it is not full
- Sneaking is slow and silent on every floor, unless the floor has a `sneakNoise` (floors.json), and lowers the torch: less light for the same charge
- Fear: each monster has a `scare`. More of it is felt sooner and from further off. A monster that is hunting you, up close, is by far the worst; one that is not after you frightens about half as much. Past the threshold your torch shakes, your path wavers, you mutter, your heart is louder, and you move a little faster. The Dread attacks when you break
- Nightsmog: comes to a lit torch, dim lights and wall fires; blind to you in the dark; deaf. A strong light (`lights()`) burns it down to its first size and holds it. It has no teeth: put it near things that do
- Smoke is one thing (tunables `smoke`), whoever makes it: the Nightsmog or a Verdantsmoker. It hides what is in it, slows you by 20% and makes you cough, and a cough is heard. A creature can have its own `smokeSlow`: the Nightsmog slows by 30%, and also eats torchlight. In two at once the thicker one counts
- Plants (`plants.js`), each with one rule. Verdantsmoker: whatever brushes past it sets free a cloud of smoke. Chemshroom: steps and stones set it off; it stuns monsters, wounds and stuns players, and sets off bad air, cracked walls and other Chemshrooms. Thornspikes and thorn walls: spikes and sharp rock that grew. Faerie Moss: creeps over the floor and hides what lies there, spikes too; a torch shows it, and a foot or a stone lights it tile by tile, with real light. Wallcreeper: creeps along rock, holds whoever comes close and pulls harder with each of four lashes; only running for a second tears it; fire burns it back. Mantrap Door: opens for a player who bleeds or is afraid, and bites one who does not run through. Reedling: stands still and glows softly; any light but its own makes it thrash, and the noise calls whatever hears it, to the reeds and not to you
- Barnacle rot: you talk to yourself every half second on it, in lines that never end, worse each time (`think.rotGrip`), and it reaches for you at one and two seconds before it stabs at four. It grows on the level clock, faster while small, three times as fast under someone who bleeds. It grips every monster that walks, too (`treads`)
- Every level starts on a full torch, for one player and for two
- A monster has 2 health, as you do, but hardly anything can harm one: only what calls `wound` in sim.js. The first wound tears out meat, and the monster flees whatever did it for as long as it lives. The second kills it. Heavy monsters cannot be harmed
- The Warden owns its bones (`+`), a sizeable lair: it attacks what stands on them, other monsters before players, and nothing off them. Far off, it rears up and charges in one straight line, faster than a sprint, to the edge of the bones; into a wall it stuns itself, and a crumbling wall falls. After any blow it stands and roars, and that is your moment: a monster on the bones, or your own flesh, buys you the way across. Meat does not hold it, but it brings eaters onto the bones, and they do. It is a boss. Heavy monsters and Hoarders it leaves alone
- **Bosses** (`boss` on the creature, numbers in tunables `boss`): more dangerous than the rest. A boss may hit you again after half the usual grace. It never eats: after a blow it stands and roars for half the time others take to eat, then carries on. What it tears off stays on the floor for other monsters. Its diary says so
- The Hoarder is a nuisance, never what a level is about. It carries things home, one at a time, to its lair (`=`), which lies inside a Warden's or a Weaver's lair if the level has one; both ignore it. With nothing new for 60 seconds it sets out for the nearest thing there is. It never takes a key. Shove it and it drops what it has. It never hurts anybody; its scream calls the ones that do
- The Likeness never bites. It fetches a monster and leads it to where you were when it left: be somewhere else. With a partner it wears their name tag until you are close. In Endless it never comes without at least two monsters it can fetch
- A torch on its last pip is weak: a smaller, flickering beam. A weak light only slows what a bright one holds or drives off (`weakTorch`)
- The Flenser senses nobody. Light on its skin turns it to that side, up to 35° off; a sound close by turns it there, and it walks to one further off. It rears up for three quarters of a second, a ring shows where the blow lands, and it swings half a circle: players, monsters, crates, logs, crumbling and cracked walls, Wallcreepers. It cannot be shoved. So it is a danger and a tool: get behind it, or make it swing at what is in your way
- The Mine-a-taur (boss of the Mines) is blind. A miner's lantern lashed across its horns hides its face and throws a long beam, so you see it coming. It walks to the freshest bait it can smell, wherever that is: meat first, then a smeared crate, then a smeared player. Within 8 tiles and in a straight line it lowers the lantern for about a second and charges, faster than a sprint, and cannot turn. A wall stops it hard and holds it for 2.4 seconds; a crumbling or cracked wall takes the blow. It stops at the lip of a mineshaft. It tears at a smeared crate until the smell is gone, and roars. With nobody smeared it goes by sound
- The Jabberwocky (boss of the Blackstone, in The Lair) listens. Two sounds close together give it your heading, and it goes 6 tiles ahead of you; what it can see, it comes for. A locked door, iron grate or fence in its way comes down after it rears up for 1.3 seconds (`breaks` in gates.json). It never breaks rock, a stone door, a heavy gate or anything a puzzle is worked with, so no solution can be lost. A thrown stone leads it the wrong way
- The Lair: two levers, a crate on a plate, a boulder through spikes, two beam crystals on two light seals, then the last door. Barnacle rot by the start is the slow timer. A death starts the level again
- The Razorback never bites. It sees a light from 7 tiles, the dark from 2.2, and hears poorly. When it sees you and is ready (it is at the start), its quills stand up for 0.8 seconds, then three needles fly at the spot where you are, not at where you will be: a moving player is missed, one who stands still is hit. Then 6 seconds of wandering near you. A needle wounds and stops you for half a second, takes no meat, and leaves no grace: a bite can follow at once. For 5 seconds no other needle hurts you; the next one after that kills. Needles stop at rock, crates and logs, fly over shafts and through no wall, and wound any monster in the way by the same rule. It eats whatever lies about
- Gunksprayers (`§`, numbers in tunables `sprayer`) grow on door frames. They spray whatever comes past: a player, a crate, a log, a thrown stone. Then they are empty for 3 seconds, and it shows. Monsters do not set them off. On a doorway put one on each side, so that no lane through it is out of reach
- The smell of bait (tunables `gunk`). Green haze and flies show it. A smeared player is bait: everything that eats comes from 8 tiles off, whether it can see you or not, except bosses and what hunts by blood. The Mine-a-taur comes from anywhere. The smell covers a wound, so blood hunters and Mantrap Doors do not notice you. It hangs in the air behind you for 8 seconds, and what eats follows it. Any water takes it off, and so does the next level. A crate or log you lean on, or that is sprayed, smells for 25 seconds; so does a stone thrown through the spray, where it lands. Every level with a Gunksprayer has water, except the lair of the Mine-a-taur (`check-rules.mjs`)
- The Mongilesis is a coward. It comes to look at a sound, keeps to the edge of your light, and runs from a torch or a step nearer. When anybody bleeds the whole pack closes in from both sides, faster than you run. A bandage ends it
- The Aligrat finds you easily and follows you in and out of the water. On land it never bites. In the water it is quicker than you swim, unless you kick. Shake it off before you dive, or feed it
- The Pearlsiren never leaves deep water. Above it only the woman shows, from the waist up; her arms show under water. Her song is loud (every sound hunter comes to her) and hides every other creature near her until it is a step or half a second away. A torch holds her and stops the song. Under water she bites
- The Snow-wight is very slow and cannot be seen. Half a second after she shares a room with you the air turns cold and misty; in a cold room nothing warns you. A torch shows her and holds her while it is on her. She always shows herself one second before she strikes
- The Wightsmog is a Nightsmog that is cold: walking in it slows you like a cold room
- The Undine (boss of the Flooded caves) is a ball of water that hunts you: slow above the water (1.6), quick below (3.4). It cannot follow you through the surface: it falls apart, and gathers itself on your side in 4 seconds, in which it is harmless. So changing sides buys time, and air is the price
- **Nobody is ever shut in.** What you open from the far side of a gate stays open (`keeps` on a wire), and when one of two players has left, every gate opens for the other. See level-rules.md
- The Giant Bat eats Mothrits by the same rules as every meal: a bite wounds, the second kills, the meat is eaten. It takes the healthiest one in range first. While a player is within 7 tiles in the open it bites no Mothrit and eats nothing. Every 4 seconds that it has nobody, it calls: the call flies straight ahead, you see it go, and whatever alive it hits is found
- The Brightseeker is the Clicker turned round: deaf, and sees any light from 15 tiles. It goes to the nearest one, whoever or whatever makes it. A player with a light within 6.5 tiles gets a warning (it folds back) and then a charge in a line; switch off in time and there is none. A wall holds it for 2.6 seconds
- The Vigil does not care about one light, and glowcaps and crank lamps are too soft to count. Two at once (two bright torches, a flare and any torch, or one torch that reaches it straight and off mirror crystal too) break it for good: it flees to a corner and wails, which calls Clicker Hunters. It stops and opens up before it bites, so step aside
- The Shardshedder never notices anybody. Every 4 seconds it drops shed glass (`ς`) on plain floor. Glass wounds once and is gone; sneaking over it is safe, but crunches. At most 36 patches lie about, the oldest go first
- The Crystalline Likeness is a statue while a light is on it or anybody faces it, dark or not. Unwatched it comes at walking pace, unseen (`hid`), and shows itself half a second before it bites. It cannot be shoved. Mirror Rock shows it even when it is hidden
- The Sapphire Likeness (boss) stands at the edge of sight and is gone when you look. What it may do is a short list in the level (`tricks`: a blow, a held gate, a turned crystal, a chime, a torch put out, a thrown stone), each tied to a room. A sour note comes 1.5 seconds before each, from where it stands. Look at it and it stops. Never two tricks within 12 seconds, and nothing it does lasts: a held gate opens again after 6 seconds
- The Fungal Clicker Hunter and Scout hear like the other Clickers, but they go in darts, left and right, with a short stop in between. One that has heard something and passes a lever within 3 tiles pulls it, then leaves levers alone for 8 seconds
- The Sondehound is only ever born from an egg, one at a time. It hears far and sees 8 tiles in the dark. Light blinds it until 4 seconds after the light is gone: it cannot bite, and it runs from the light. Then it goes round and comes back from another side. Its orange mist makes no sound and calls every Fungal Clicker within 30 tiles, slowly
- The Stonesiren hears and sees nothing by herself. Five snakes look round for her, each with a thin green light, 6.5 tiles long, that rock, trees and crates stop. A light that finds you stays on you, and the others turn to join it. Each one on you slows you by 10%, 50% at most (it does not add up with cold, smoke or webs: the worst one counts), and she walks to you. A torch or a flare on her shuts the snakes' eyes, and they stay shut for 1.2 seconds. Her lights are no light to other monsters
- The Hivemind (boss) links the nearest creature within 20 tiles of itself, or of one it has linked, every 11 seconds. Linked creatures share a faint pink glow, and nothing else about them changes, except that what one of them finds, all of them come to. Once every hunter is linked it always knows where you are, and comes. Two players more than 12 tiles apart make it 1.6 times slower. A stone on its open head undoes the link it is working on and holds it up for 4 seconds. The answer is to be gone before it is done
- Glowcaps (`u`): shine on them for 2 seconds and they glow for 10. To every monster that is a light like any other
- Custom levels (only with `?editor_enabled=true` in the address, for now): a list apart from the story and Endless, with its own numbers. Nothing in it unlocks, saves or scores anything else. A level is a row like those of `levels.json`, shared as a code. Its maker has to get out of it, as it is now, before the code can be copied. Whatever comes in as a code goes through `cleanLevel` first
- Doors. A key door (`d`) takes any key, and a level can have several. A stone door (`5`) opens for good, by a wire (`wires` of the level), in one of two ways:
  - Sigils: every socket (`1`) wants a sigil (`6`), one in the hand at a time. Any sigil fits any socket
  - Runes: each turning stone (`3`) shows one of four runes, and the judging stone (`4`) tests them. The right runes are drawn new each time the level is made, and kept on a retry. They are carved on flat stones on the floor (`signs`), with notches for the place in the row. A wrong try is loud. Blackstone caves only
- Ways out are rows of `data/exits.json`: stone steps, winding steps, a hole, a path, a rock slope, a miners' ladder, all with the same silver light. Each biome has at least two (checked). A level can name one (`exit`); otherwise its name picks one that fits its biome. The next level, Endless too, always starts beside the other end of the same one
- Cracked walls (`y`): hands do nothing. A blast, a cart at the end of its line or any other heavy blow shakes one loose, and it becomes a crumbling wall. Placed near something that can do it
- Wall windows (`0`): light, sound and thrown things go through, bodies do not
- Tight gaps (`q`): `act` with an empty hand to go in sideways. Forced sneaking (so a weaker torch), slower still (`gap` in `data/tunables.json`), no running. Nothing follows. In 2-player each goes on their own
- Levers, locks, winches, valves and plates are made of the metal of their biome (`switches` in `data/biomes.json`)
- Crumbling walls (`r`): 7 quick shoves bring one down, each cheap in stamina and very loud. Monsters can break them too (`strikeWall`)
- The empty hand works what is near it: crank a lamp, drag a crate, break a loose wall. A monster within shoving distance always turns it back into a shove
- Rotten bridge (`&`): carries one body across, once. The next one goes through, you or a monster. Weightless ones (`floats`) do not count, crates are not taken, and there is always a swim
- Flood room (`z`): dry 10 s, rising 4, full 8, draining 3. Walkers run for dry ground, swimmers come in and are stranded when it drains, and you swim or wait. Shown by weed and shells
- Rooms you flood yourself (`Θ`, wheels `Ω`): turn a wheel and the room fills or drains in 4 seconds. Dry, you walk through; full, you swim to other doors. Always reversible, and all wheels on one pipe turn together, so a wheel you can reach undoes what a wheel you cannot reach did. The walls are porous, and pour while it fills. Some fill by themselves after a time and stay full. What lies on the floor sinks and comes back
- A sluice wheel turns with one hand while the other holds a key or a sigil
- Cold rooms slow you 5% at once and up to 25% over 20 seconds. Out of the cold it wears off three times as fast. Shown by rime on the rock, your breath, and a remark. Smoke and cold do not add up: the worse one counts
- Mist creeps out from cold water from the start of a level. It takes 15% off the reach of your torch, and eyes shine through it even in the light
- Walking monsters go round deep water, silent ones (`footless`) too. Only `floats` crosses it, and `amphibious` swims, drawn half under. One that falls or is shoved in climbs out on its own side 7 seconds later
- Crank lamp (`*`): hold to turn. It lights the hall (9 tiles) and runs on for 6 seconds, and everything with ears hears it
- Mirror crystal (`@`): a beam that hits it goes on for 7.5 tiles, off up to three crystals. A flat face is a plain mirror; one that fills the corner of a bend is cut slantwise and turns the beam round it. Thrown light is light to every monster, and a lit crystal is itself a light, so Hounds and Mothrit go to it and not to you. A monster's beam is thrown too
- Echo hall (floor `h`): any sound loud enough to draw a ring, whoever makes it, comes back a second later from the further end, 1.6 times as loud. Stone pipes mark the two ends
- Beam crystal (`ζ`): shines a thin line of light on its own. A shove turns it a quarter, with a squeal. The line goes through crystal bars, windows and past crates, round cut mirror crystal, and works a light seal (`ρ`) or opens crystal thorns (`γ`). Two torches, or a torch and a flare, open thorns too
- Crystal pillar (`π`): three shoves tip it over, away from you, two tiles long. It stuns what it hits, is heard far off, and leaves shards. Crystal log (`λ`, `κ`): a tap sets it rolling until something stops it, with a bang
- Soft moss (`Ф`): next to no sound underfoot, for you and for everything else. Whatever stands on it makes no walking sound, and its eyes show on the map at 0.4 of the usual distance. A howl or a scream is as loud as ever
- Cave tree (`Щ`): a trunk that stops light and sight, and cannot be moved. Log pillar (`Ц`): falls like a crystal pillar, but breaks into twigs, so it never shuts a way. Rolling log (`Ч`, `Ш`): rolls like a crystal log
- Magnet crystals (`μ` red, `η` blue): drag one and the other comes to it, up to 4.4 tiles, through crystal bars (`β`) but not rock. Held together they can be pulled apart
- Chiming stone (`χ`): touched, or hit by a stone, it sings louder and louder for 8 seconds. Percussionite (`φ`): struck, it lights the room for 6 seconds, loudly. Synaestheacite (`ν`): chimes when light falls on it
- Mirror Rock (`ω`): black walls that show whoever is near, hidden monsters too. Harmless crystals are thick with flat ends; crystal spines (`σ`) are long, thin and pink, and wound
- Sondebulb (`Б`): repeats any sound it hears after 0.4 seconds, once for each sound, and up to two of its neighbours repeat that, each a little quieter. Steps on tiptoe are too soft to repeat. After four different sounds in one patch, the next ones may swell a bulb into a Sondebloom, if there is none on screen
- Sondebloom (`Д`, four tiles): crushes the bulbs beside it and pushes bodies aside. It never grows where it would block a way. Enough noise, and it drops sap: bait that nobody can pick up. Then it wilts, and after 10 seconds it is a clutch of eggs
- Sondeclutch (`З`): enough noise near it and an egg shakes for 4 seconds, then a Sondehound gets up. Left in peace it does nothing. A level may stop the chain early (`grows`)
- Mine cart (`j` on rails `_`): shove it and it rolls to the end of its rails, rattling. It knocks aside whatever is on them, monsters and players, without a wound. A flare thrown into it rides along. At the end it hits a crumbling wall with all its weight. One line of rails, no forks, and always a way round the cart
- Bad air (`$`): safe with a torch. Any flare in or right beside it sets the whole pocket off, once. In the haze you are wounded; beside it you are thrown; monsters stagger for 3.5 seconds; crumbling walls within reach fall; everything near wakes. The flames are flares that last under a second, so whatever reacts to fire reacts to them
- Mineshaft (`Ø`): walk up to one and you catch yourself on the edge, with a remark. Run into one and you are gone. A knock never throws you in. It has a timber lip, seen before a sprint gets there. Monsters on foot never step into one; crates stop at it; whatever you throw lands at the edge
- Standing beam (`¶`): bump it, hit it, or shove a crate past it and it falls, very loudly. Fallen, it is only timber on the floor. Monsters step round them, unless they are after somebody
- Ore (`¤`): louder underfoot than loose stones. Iron fence (`¦`): bars for good. Light, sound and throws go through, nothing that walks does
- Wires tie a device to a gate `[` or to air: lever `)` (runs out, ticks faster near the end), twin locks `(` (two keys, two people, 2 s), winch `{` (hold, sinks when let go, a log or crate props it), valve `?` (air below while held), plate `p` (its own gate only). Nothing closes on a body. A held item keeps the hand busy, except a key at a lock
- Alone, every wire has an easier version: a longer lever, one lock, a slow winch, a crate for the plate, valves that stay open
- Loose stones, twigs and puddles sound under monsters too. Sneaking keeps you quiet on them
- Later levels have two halves: an easy first meeting, then a harder one with the same monster. A long level may keep one more bandage
- A monster's diary page lies before it and near the way (`pageDetour`, `pageTiles` in `balance.json`)
- Bodies dim the light behind them, bigger ones more. Drawing only: nothing shields a monster from your torch
- Jagged rock (`v`) wounds on touch. Slim passages (`|`), one tile wide, allow no running: rare, and always with another way round
- Biomes (`biomes.json`): tunnels, old mines, crystal cavern, flooded cave, Fungal Creep, underground forest, Blackstone caves. The story takes them along a road (`route.json`): Tunnels, then the old mines or the flooded cave, then crystal, then the Fungal Creep or the Forest, then the Blackstone
- **Forks:** the last level before a choice has a way out for each. You choose by leaving. A way out shows what lies beyond it: its light has the colour of that place, and close up its name and a few words. With two players the first one out chooses, and the other way out is shut
- The save remembers the way you took. In the level grid the first level of the way you did not take is open too, so you can go back for it
- **The Tunnels** are earthy and mossy, the lightest place but one. They teach light, sound and pushing. The Bone Yard ends them: one Warden on a lair that fills the way across. You never fight it. Hounds come to a light and everything comes to a Ghoulcub's scream, over the bones, and while it roars over them you cross. A lever in a chamber beyond the bones opens the gates to both ways out
- **The Flooded cave** is the other way on from the Tunnels, as hard as the Mines. It teaches water: when to swim, how long your air lasts, what waits on each side of the surface. Every level has a water hazard, none needs a longer dive than your air allows on Normal. The Sluice ends it, with the Undine
- **The Crystal cavern** is where both ways meet again. It teaches light as a tool: turn it, bounce it, hold it back. Shared pieces come one at a time, magnets and Mirror Rock last. The Blue Double ends it, with the Sapphire Likeness and two ways out, orange light for the Fungal Creep and green for the Forest.
- **The Fungal Creep** is one of the two ways after the Crystal cavern. Every sound grows into something worse, and the chain is learned one step at a time: bulbs in The Quiet Field, a Clicker called to a lever in The Answer, a bloom that feeds everybody in The First Bloom, eggs in The Hatching, and all of it in The Gauntlet. Whoever sneaks meets none of it
- **The Underground forest** is wide, soft and overgrown. It teaches not to trust silence: The Soft Floor shows moss with nothing in it that hunts, and from The Quill Run on hounds walk on it. Trees stand in the open, and are cover from a needle, a horn and five green lights. The One Mind ends it, with the Hivemind: two gates to the last room, and a lever on each way there opens both
- Blackstone caves hold the hardest levels: wide caves joined by narrow passages
- The dark is deep, so the torch matters: no torches on the walls, except a few in the old mines, where the lamps still burn (`lights`). What comes to light comes to them too. Crystal cavern is lighter (`light` in `biomes.json`)
- Barnacle rot and Nightsmogs are common in the later story and in Endless
- A biome makes monsters likelier, never exclusive. Water monsters can turn up far from water, once in a long while
- Under water, sprint swims fast: more air, and ripples the Siltclaw feels. Slow strokes hide you
- First hit tears out a chunk and buys a bite of time (the pack eats); you bleed until bandaged or out
- Exits are gated: key and door, crate on a plate, or something heavy in the way

### Edge cases
- Mixed monsters take every trait of both parents; conflicting traits are refused by `data/traits.json`
- Something wedged: Restart level in the menu (in Endless, End this run)
- Monsters follow passages, never rock, except the Shade, which crosses rock but never stops in it; surfacing never drops you inside a wall

- Patience walks straight at you, through rock. In a level it can stand near the start with its arms crossed (`at` in `timed`): it wakes on its time, or a moment after somebody bumps into it. The Serpent makes a small, soft sound as it slides
- The Phanthom twitches a step nearer after 1.5 seconds of being stared at and charges after 2.5. It runs from anyone who sprints, whichever way
- At most one Snatcher in a level (`check-levels.mjs`)
- The Angler charges in leaps at 8 tiles a second, faster than any sprint: step aside

### Co-op (experimental, `data/coop.json`)
- Two players, the same levels; each has their own torch, hand, wounds, fear and air
- A monster goes for the nearest player it cares about; either torch counts as light on it
- Nerve (`nerve` in `tunables.json`): fear climbs at 0.65 of its speed within 3 tiles of your partner, and at 1.4 from 12 tiles or on another layer
- No batteries for two: the second player is the one who leaves them behind for the first
- One map, two versions: a level's `with` changes single tiles for one or for two. Change light, monsters or hands, never the shape. Two get glowcaps where one gets batteries. An extra monster for two is one that clashes with what is there, never more of the same
- Grate and crate: with the crate beyond the grate, one holds the plate, alone, while the other goes through and pushes the crate back
- Split dive: one stays on the plate while the other dives for a key. Stepping off shuts the diver in
- If one dies, both start the level again. Whoever reaches the exit first is out: nothing can touch them, and they watch through their partner's eyes. The level ends when both are out
- If either loses connection the game stands still for both, with the room code and a way to leave. Once they are back it counts down `resumeSecs` (3) before anything moves. They can rejoin with the link or the code, where they left off, for as long as the host's page is open
- Your partner's health is a small line under yours, with their name and no sound. The map shows your partner only on Easy
- **Kill if:** it is not more fun than solo after 3 or 4 levels with a friend

## 3. Content as data

| File | One row is |
|---|---|
| `levels.json` | a hand-made level: `map`, `under`, `lights`, `timed`, `with` (tiles for one or two players), `hints`, `wires` (what a lever, lock, winch, valve or plate works), `spare` (one more bandage than the difficulty allows), `solve` (for the bot; `first` and `second` are errands for a pair). A hint or a solve step can be for `players` 1 or 2 |
| `level-order.json` | the name of a level, in the order they are played. A name with no level yet is skipped |
| `creatures.json`, `creature-defaults.json`, `traits.json` | a monster; stats it does not set itself; which traits conflict |
| `text.json` | every word on screen that does not belong to a level, monster, item or page |
| `items.json`, `objects.json`, `gates.json` | held items; pushables; doors, grates, plates, crumbling walls, crank lamps |
| `floors.json`, `hazards.json`, `props.json` | tile types |
| `diary.json`, `help.json` | a page, with the name of its level; a How to play card |
| `biomes.json` | a kind of place: its levels, stone colour, sounds, and which monsters like it |
| `difficulty.json`, `balance.json` | a preset (overrides of tunables); what the difficulty tests must find |
| `generator.json` | where each monster may appear in a generated level |
| `audio.json` | a recorded sound or a caption |
| `tunables.json` | feel constants |
| `coop.json` | co-op: on or off, relay address, timings, its own overrides of tunables |

## 4. Screens

```mermaid
flowchart LR
  T[Title: Story, Endless] --> W[Who goes in: character, Singleplayer or Co-op] --> S[Continue, New game, Levels, difficulty] --> P[Play] --> R[Results] --> T
  W --> C[Room: make or join] --> P
  P <--> M[Hub pause menu: settings, help, library, restart] 
```

- **Title:** a cavern with two flickering torches. Choosing sends the buttons back (smaller, fainter) and the view further down, darker each time; the next page arrives from in front. Back is the same way in reverse. Reduce flashing keeps the torches still and cross-fades
- **Endless** is grey until the story is finished, and says so on hover, tap or focus
- **Levels** is a grid of pictures with the shapes of the monsters ahead. A tab for each part of the story: a part is a biome, in the order the story reaches them, and is "???" until its first level is reached. A level's number is its part and its place there; a choice of two is A and B, so 2A.3 is the third level of the mines. It appears once the first level is beaten. Levels not reached are dark and nameless. Beating a level goes straight on to the next
- **Theme:** an old diary. Worn paper, brown ink, one rust red; the cave stays black, so paper is only for menus, never over play
- **The Likeness** copies a player who is in the game: your partner, or you when you are alone. It takes the body, hair and hat. Its skin is pale and its face is empty, which is how you tell

## 5. Balance targets (`data/balance.json`, checked in CI)

- A careful person wins each level at least 60% (Easy), 40% (Normal), 15% (Hard) of the time
- "Keep the torch on it" alone, and sprinting alone, must each lose most levels
- One new monster per level, met alone and after its page; at most 2 kinds close together (`scripts/check-pacing.mjs`)
- Each preset costs at least 1.2x the hits of the one below

## 6. Open questions

- [ ] Does it sound right? Nobody has checked the audio by ear (#47)

---

Decisions go in [`decisions.md`](decisions.md) (append-only).

## Danger maps
`/heat.html` lets the test bot play a level many times and colours every tile. Danger, fear and torch are three maps and never one. A level scores 0 to 100: half of it for how often it is lost, a third for wounds, the rest for time spent hunted (`heat.weights`). Each room has its own number. The scores are advice: they compare levels, and nothing is blocked by them. Real players are not recorded
