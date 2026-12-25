# How it is made

You fly a needle-sharp ship, and the black hole behind you eats everything. Time only moves while your finger does.
The game is called Blackrim, for the glowing edge you can't cross. The name is kept in one place, `appName` in `capacitor.config.json`.

## Why a black hole

The version before this one was about toys. It played well and looked childish. The rule of the game is that
moving makes time run, and a black hole is the one thing in nature that bends time, so the chase, the rule and the
picture now say the same thing. Every ship and creature is drawn from scratch. Nothing may look like a known film, game or
brand.

## What stays exactly as it was

Drag, settle time, top speed, how fast the hole follows in the first region, and the numbers of every bullet. Any finger can steer, and one takes over from another. The Needle, the free starter, has
the old hitbox and the old gun, so a run with it plays like the build that felt right.

## The look

- **Long, sharp facets.** Bodies are lofted through a few diamond sections: `hull` in `shape.ts`. Wings are thin plates
  with a ridge. What is round is properly smooth: `ball` and `band`. Nothing is boxy or eight-sided.
- **Dark, with lights that speak.** Space is near black. Hulls are pale for you and dark for them, and what glows on a
  body says what it does: red comes straight, cyan hunts, magenta shoots, green weaves, gold drops coins, orange is
  yours or brings you a weapon. Red ones glow all over, the others at their eyes and edges.
- **The hole is always there.** It fills the bottom of the screen, with a burning rim and swirling gas, and it lights
  everything from behind. Far off it is drawn a little nearer than it is (`rimZ` in `world.ts`), so it never leaves the screen.
- **A thin grid** hangs under the action, sinks towards the hole and dents under anything heavy.
- Menus are slim and clean: Saira Extra Condensed and Barlow Condensed, white on black, one orange accent, thin lines.

## Physics

All of it runs on the player's travel, so it stops when the finger does. The rules are in `physics.ts`.

- **Gravity.** The hole bends shots, bullets and loot, and drags in light enemies and rocks, harder the closer they are. What
  crosses the rim is swallowed. Luring a hunter into it works.
- **Asteroids** drift, turn and bounce. Lean on one and it starts to move. Shot down it splits into three fragments that
  fly on the way it was hit, and a rock thrown fast enough hurts what it hits. Hulks are long wrecks that bar the way.
- **Shoves.** Hits, blasts and heavy bodies going up push everything near. A light enemy flies, a heavy one drifts for longer.
  One knocked hard into the next hurts both.
- **Wrecks** break into tumbling pieces that fall towards the hole, stretch, and vanish at its rim.
- **Gravity well.** A weapon that flies out, stops, drags in whatever is near and bursts.

## Three ideas of our own

1. **Full Stop.** Near misses fill a clock drawn round the ship. When it is full, a tap stops time for four cells of travel:
   you move and fire, and nothing else does, not even the hole. Your shots hang where they left the barrel and all go at once.
2. **The echo.** A time crystal brings back your past self. It flies the exact path you flew a moment ago and fires your attack.
3. **Rewind.** The continue is not a respawn. The pieces of your ship fly back together, once a run, for 10 coins, with 3 s
   of safety.

## Let it come

The hole used to be a wall you left behind. Now it is the dare.

- **One multiplier, from how near the hole is**: 1, 2, 3 or 5 times. It counts for kills and near misses. The rim
  burns hotter with it and the number stands just inside. A near miss pays 10 times the multiplier.
- **It gains as you go on.** From the first region to the last it creeps and chases faster and can't be left as far behind.
- **Each region ends with its boss**, 40 cells in. The next one begins where the boss falls, so no boss is ever skipped.
  A boss has the hits of its place in the run, whatever the wave.
- **The collapse.** After the last boss the hole speeds up until it has you, whoever you are: about 30 s at most. No rewind there.
- **The replay.** A lost run ends by showing its last 10 seconds again with every pause cut out, so what took a minute of
  thought looks like one move. Nothing is filmed: a second world on the same seed follows some cells behind the first and
  goes through the same acts (`flight.ts`). Every change to a world goes through `flight.do`. A tap skips it.
- **The end tells the truth**: how many hits the boss had left, or how long you lasted.
- **Your wreck.** Your last ship drifts where it died, dim, holding one of its weapons. Reach it and the weapon is yours,
  get past it and it pays 10 coins. Only one lies out there.

## Fewer, but harder

A run used to get louder and easier at once: weapons piled up without end, so the screen filled with the player's own fire
and nothing lived long enough to matter. These rules keep it readable and make it harder.

- **Room for three weapons**, two levels each. A carrier offers two side by side with their names, and taking one takes the
  other away. Time stands still while you think. A full ship gets coins.
- **Small packs that think.** Shots and dashes go to where you are heading (`foresee` in `world.ts`), so flying in a straight
  line is what gets you hit.
- **Captains.** One of a pack may wear a ring. While it lives the others take half the harm. When it falls they all do.
- **Bosses** rest less once they are below half.
- **Steady music.** Its pitch holds while you move, however you stroke, and sinks an octave when the finger stays off.
- **Quiet wreckage.** Broken pieces go dark at once and are gone within a cell or so. Only heavy bodies send out a wave.

## The cast

Seen from above every one must be told apart by its outline alone. Facing +z.

### Ships

White and silver hulls, dark glass, orange fins and engines. They differ in outline first, and each carries its weapon in plain sight.

| Ship | Outline | Attack |
| --- | --- | --- |
| Needle | Needle nose, long thin swept-back wings | Straight shot |
| Frostbite | A splinter of white with four pale-blue ice blades fanned back | Two ice shards |
| Fantail | Short body, five feather blades spread behind like a fan | Fan of blades |
| Scythe | One great crescent wing, points forward, small body in its middle | Crescent sweep |
| Lance | Long thin spear with a glowing slot down its length, tiny fins | Piercing beam |
| Seeker | Three-pointed star: long nose and two thin arms, an eye in the middle | Seeking bolts |
| Helix | Two slim hulls side by side, crossed by thin spars that turn | Twin spirals |
| Trident | Three long prongs forward from one narrow tail | Three lanes |
| Mortar | Forward-swept wings with a round shell held in each | Lobbed shells |
| Circlet | Slim dart in three long arcs that turn round it | Ricochet rings |
| Pulsar | Round smooth core with eight thin rays, long and short | Rings all round |
| Nova | Open claw of four curved blades round a burning star | Growing star |
| Caliper | Two long hooked arms reaching forward, slim body behind | Closing claws |
| Tether | Slim hull with two long tines, an arc of light between them | Lightning tether |
| Corsair | Long hull with raked fins down both sides like oars | Broadsides |
| Breaker | Wide arrow with a bowed bright shield plate at its nose | Shock wave |
| Graviton | Split hull: two halves apart, a small black hole with a bright rim between them | Gravity wells |

### Enemies

| Enemy | Outline | Behaviour |
| --- | --- | --- |
| Shard | Tumbling red crystal with a splinter at its side | Straight, loose wedge |
| Dart | Very long thin red splinter with two barbs | Straight, fast, ragged front |
| Arrowhead | Broad flat red wing, all one edge | Straight, gliding as a diamond |
| Skipper | Small four-pointed red caltrop | Straight, rests and leaps |
| Ram | Blunt red wedge with two forward horns | Straight, charges and stops |
| Hauler | Long train of three red crystals on a dark spine | Straight, fast convoy |
| Aegis | Dark wedge behind a wide curved red shield | Straight, half a shot gets through its front |
| Monolith | Huge dark slab blades closed round a red core | Straight, slow wall with a gap |
| Stalker | Dark swept-wing hunter, one cyan eye | Hunts: sidles up, winds up, strikes |
| Orbiter | Long dark hull with one long outrigger blade | Hunts: circles closer, then rams |
| Flanker | Slim twin-tailed interceptor, wings swept forward | Hunts from both sides |
| Diver | Wide thin wing, no body to speak of | Hunts: crosses above, drops straight down |
| Wisp | Small cyan spark trailing three dark threads | Hunts, homing swarm |
| Fang | Two curved jaws open towards you | Hunts: circles, bites in turn |
| Tendril | Long jointed serpent with green edges, swims | Weaves |
| Mote | Tiny green seed crystal | Weaves, tight shoal that scatters |
| Twister | Three-armed turning blade, green tips | Weaves: hovers, darts |
| Vane | Green-edged kite of two leaves | Weaves, flies in a vee behind its leader |
| Beacon | Magenta lens in a slow dark ring | Shoots rings |
| Gunner | Narrow dark body, one long glowing barrel | Shoots one aimed shot |
| Turret | Heavy dark hexapod of blades, a thick barrel | Shoots heavy, slow |
| Strafer | Wide gunship, a row of magenta ports along its side | Shoots streams sideways |
| Geode | Cracked dark rock full of gold crystal | Drops coins |
| Courier | Pale pod with orange bands and a tail light | Drops a weapon |

### Bosses

Dark and huge, each with one burning part that says where to look, and one move of its own.

| Boss | Region | Shape and move |
| --- | --- | --- |
| The Maul | The Drift | Four great closing jaws round a furnace: leaps on you and rings the floor |
| The Longspear | Shatter Belt | One immense black spear with a burning edge: takes aim and runs you through |
| The Undertow | Veil Nebula | A smooth black eye in long drifting tendrils: spins out spirals of shots |
| The Ringkeeper | Ship Graveyard | Dark sphere, two counter-turning rings of blades: spins up and sweeps |
| The Matriarch | The Hive | Winged crystal queen with a crown of thorns: circles, dashes, calls her swarm |
| The Metronome | Last Light | A long pendulum blade over a white-hot weight: moves in ticks, strikes on the beat |

### Regions

The Drift, Shatter Belt, Veil Nebula, Ship Graveyard, The Hive, Last Light. They change the tint of the
dark, the gas far below, what drifts under the grid, the enemies, the boss and the music. What lies below stays
dim and slow, so nothing down there is taken for a threat.

## Ships you keep

Every ship but the Needle is won by a silly dare of its own, met within one run, and stays won (`dares.ts`, which replaced
rented pods and coin goals). Ships are different, never stronger. All of them wait in the start area: the won ones in
front, the rest as dark shapes that say their dare when you come to their row. A lost run shows the locked ship you got
nearest to and how far you got. Dares look only at the real run, never at the replay, and a win is saved at once. An old
save keeps every ship it had runs left with, and the one last flown.

## Journeys

A run has a route of its own: six regions, none twice, then the collapse.

- **Start.** Any region open to the player, not the last run's. The drift, the belt and the nebula are open from the
  beginning, each other one once flown into. A first run starts in the drift. The start area already lies in it.
- **The fork.** A beaten boss opens two ways on at the border six cells ahead, each marked with its region and its prize.
  The half you cross in decides. Nothing stops the ship. With one region left there is one way, after the last boss none.
- **Prizes.** One way brings a named twist, the other a shield, a named weapon, a time crystal or 15 coins. This is a boss's
  whole reward besides its coins, so there is one thing to choose and not three.
- **Place, not name.** Boss hits, the hole's speed and the collapse go by how far the run has come.
- **A gentle start anywhere.** In a first region other than the drift or the nebula, hunters come one at a time and less often. With
  their full packs a bare ship lasted half as long there or less.

The route and the fork are in `journey.ts`.

## Twists

A twist is a rule-bender to fly through. Nothing ever stops the ship for one: in 4.1 a card did every eleven seconds,
and that was the first thing said about it. Two drift in side by side with their names, wide enough apart to fly
between. What each does shows under it while time stands still. Flying through one takes it and the other goes.

- One waits on a pad in the start area, free, for whoever wants it.
- The score fills a thin ring beside it. At 100, 500, 1,000 and on doubling, a pair comes in once there is room.
- One of the two ways after a boss brings one, named on its label. It is had at the border.
- Coming out of a risky gate alive brings a pair.

There is room when no boss, fork, gate, weapon or other twist is about and the last twists are 30 cells back. A boss is not
called while there is something to choose. When a twist or weapon not held would make a combo, a pair always has one.
That comes to about one in half a minute of flying. A near miss fills a quarter of the clock and the hole is never more than
4.5 cells back.

A twist changes where or when you want to move. None is plain extra damage or another steady stream of shots, and
enemy shots stay the brightest thing.

| Twist | What it bends | Open from |
| --- | --- | --- |
| Overfed | Every tenth thing the hole swallows, its rim throws rocks back up, clear of you on both sides | start |
| Mutiny | A broken captain's pack fights for you for 10 cells instead of dying | start |
| Little one | A small black hole beside you draws things in and eats a shot or a light enemy a cell | start |
| Turncoats | A Full Stop turns the enemy shots on screen into yours | start |
| Last word | Your shots fly on for a second after you stop | start |
| Held breath | Rest the finger, up to 3 s, and the next volley hits up to 4 times as hard. The hole creeps on | start |
| Nothing wasted | A shot that misses swings round and comes back once, twice as hard | start |
| Tailgater | A near miss fires one of your volleys from that spot | start |
| Bait | What the hole swallows pays like a kill | start |
| Loan | Two more twists at once, drawn for you, and the hole's lead is a quarter shorter for good | start |
| Close shave | Each near miss shrinks your ship, down to 60%, until a shield breaks | Circlet won |
| Lasso | A closed loop of your path drops the small things inside it into the hole | Tether won |
| Wrecking moon | A rock on a line swings behind you, breaks what it hits and grows with every kill | Graviton won |
| Battering ram | Flying fast, a light enemy breaks on your nose instead of breaking you | Corsair won |
| Loose cannon | You fire the way you fly | Helix won |
| Cold trail | The ice you leave behind freezes what touches it | Frostbite won |

The ships won are in `Save.won`, taken over by the world as the run starts, so that the replay has the same. The
numbers are in `tuning.ts`, the rules in `twists.ts`, and in `paths.ts` for those that follow where you have flown.

## Combos

Some pairs of twists and weapons fuse into something absurd as soon as both halves are held, and the halves keep working.
It is checked after any twist or weapon is gained. Three of the eight need a ship won.

| Combo | Halves | What it does |
| --- | --- | --- |
| Messy eater | Little one, Mine bots | A mine after every meal |
| Ninepins | Ice, Rocket | A frozen enemy that is hit slides off and breaks what it runs into. The ice shot itself does not set it off |
| Sulky moon | Wrecking moon, Gravity well | The moon is black, twice the size and drags enemies in, never shots |
| Press gang | Mutiny, Helper | What the helper's shots or an ally break joins the allies, up to 6 |
| Snowball | Battering ram, Cold trail | At ramming speed only a boss and its shots stop you, and the ice is longer |
| Indigestion | Overfed, Mutiny | With its rocks the hole spits up the last 4 enemies it ate, on your side |
| Big catch | Lasso, Bait | A loop's catch pays double, and 5 or more throw up coins |
| Windbag | Held breath, Nothing wasted | A volley on a full held breath comes back three times, bigger each time |

- A twist or a weapon adrift that would make one says so, with the name only once it has been found.
- Those found are kept in `Save.found`, written by the page from the `combo` event. The book on the start screen shows
  them, and one half of each of the others. Finding two wins the Trident.

The rules are in `combos.ts` and beside each half, the book and its marks in `book.ts`.

## One breath

What is done in one stroke counts up: every kill and near miss. The breath is let out once no drag has come for 0.4 s,
so a finger can be put back down, and at death. A Full Stop holds it. From 5 it rings out over the ship, pays through
the multiplier (count squared, up to a cap, times a half) and its count climbs in notes and buzzes. Kill notes and
buzz chains start over with each breath. While the ship moves nothing extra shows. The longest one stands in the results.

The last 200 runs are logged on the phone (`save.log`) and go nowhere by themselves. From the third on, "Copy run log" at
the foot of the start screen copies them as lines of text.

## Risky gates

Now and then a tall ring drifts in well to one side of the player's line, pale and orange with a hand of cards turning
in it: a pair of twists. Flying past costs nothing. Fly through and for 8 s the world runs on at 1.3 cells a second whether
the finger moves or not, faster drags still faster. Come out alive and two twists drift in. Inside, a Full Stop still
works and holds the rush's clock, other twists wait, the breath is not let out and no boss is called.

A first gate is due 25 cells into a run, each next one 20 to 60 cells after the last. A due one waits for a fair place:
no boss or fork about, a little past a border and short of the next boss line. With the waits that comes to about one
in 50 cells. The rules are in `gates.ts`, the numbers in `tuning.ts`. The pace counts into `stride`, so the replay
rides the rush too.

## How it is built

Rules (no three.js, tested in Node): `world.ts`, `physics.ts`, `arsenal.ts`, `enemies.ts`, `bosses.ts`, `waves.ts`,
`worlds.ts`, `journey.ts`, `flight.ts`, `random.ts`, `lobby.ts`, `twists.ts`, `paths.ts`, `gates.ts`, `combos.ts`, `dares.ts`, `fingers.ts`, `save.ts`, `shards.ts`, `tuning.ts`.
Picture: `view.ts` (camera), `actors.ts` (bodies and items), `effects.ts`, `glows.ts`, `scenery.ts` and `space.ts`,
`rig.ts`, `shape.ts`, `palette.ts`, `models/`. Page: `index.html`, `main.ts`, `hud.ts`, `book.ts`, `gameover.ts`, `share.ts`. Sound:
`audio.ts`, `haptics.ts`, and `music/`, which renders the loops in `public/music/`.

### Models

- A model is `() => Model`: a geometry, its lights, and whether it tumbles (`models/model.ts`). It faces +z, lies round y = 0 and is
  measured in cells. Its solid middle fills its hitbox from `tuning.ts` when seen from above. Wing tips, blades and
  tails may reach well past it, never the heavy part.
- `part(shape, color, motion, glow)` paints a piece, `assemble` joins them. A `Light` is a soft halo.
- Parts move with a `Motion` in `rig.ts`: a turn about a joint, a slide, a phase and a rate per cell travelled. The vertex
  shader does it, so a swarm is one draw call, and every blade freezes with time.
- Budget: up to 600 triangles for a ship or enemy, 3,000 for a boss. No shadows.
- Look at them with `node tools/shoot.ts gallery out.png "set=ships|crowd|bosses|items&view=game&travel=0.3&only=needle"`.

### Events and mood

- The world pushes a `GameEvent` for anything worth showing or hearing. `view.show`, `sound.play`, `buzz` and `main.ts`
  each answer the same list. `break` carries the body kind, its heading and the push, for the pieces.
- `sound.setMood` gets a `Mood` every frame.
- Rules take chance only from `world.random`, never from `Math.random` or the time of day, or the replay goes astray.
- Clocks: `world.travel` is the world's time. `world.stride` is the player's own, and also runs during a Full Stop.
