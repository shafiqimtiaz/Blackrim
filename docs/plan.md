# Time Stop Run: the plan

One finger moves an animal up the screen. Time runs only while it moves. This overhaul keeps that feel and replaces
everything you see and hear around it.

## What stays exactly as it was

Drag, settle time, top speed, the darkness, and the numbers of every bullet that existed. The hare, the free starter,
has the old hitbox and the old gun, so a run with it plays like the build that felt right. New numbers sit beside the
old ones in `src/tuning.ts`: `push` on bullets, `mass` on enemies, and the time powers.

## What the research says

- The original tells enemies apart by colour and shows behaviour before anything else. We keep that rule: coral comes
  straight, magenta hunts, blue shoots, green weaves, gold drops coins, violet drops a weapon, teal is the player.
- Reviewers praised how readable it stays while the screen fills up. So the floor stays plain and props stay low,
  pale and off the running line.
- Hard mode there opens at a best score of 10,000 and is switched by an object on the floor. Ours does the same.
- One continue per run there too.
- Its characters share most of their looks. Ours each get their own silhouette, hitbox and attack.

Sources: [Automaton review](https://automaton-media.com/articles/impressionjp/time-locker-review/),
[Renote guide](https://renote.net/articles/18473), [Famitsu on hard mode](https://app.famitsu.com/20170306_987171/),
[TouchArcade review](https://toucharcade.com/2016/07/22/time-locker-review/) (search summary only, the page refused us).

## Three ideas of our own

Each one comes from the rule that movement is time.

1. **Full Stop.** Near misses fill a clock drawn round the player. When it is full, a tap stops time for four cells of
   travel: the player moves and fires, and nothing else does, not even the darkness. Bullets hang where they left the
   barrel and all go at once when time resumes. *Why:* the game's rule is "the world moves when you do". This is the
   one moment the player breaks it, and it is earned by standing close to danger, which is what the rule tempts you to do.
2. **The echo.** An hourglass brings back your past self. It runs the exact path you ran a moment ago and fires your
   attack from there. *Why:* time here is made of your own movement, so your movement can be played back.
3. **Rewind.** The continue is not a respawn. The shards of your body fly back together and the run goes on, with 3 s
   of safety that start when you first move. *Why:* time was yours to stop, so you can wind it back once, for 10 coins.

## How it is built

Rules (no three.js, tested in Node): `world.ts`, `arsenal.ts`, `enemies.ts`, `bosses.ts`, `waves.ts`, `worlds.ts`,
`lobby.ts`, `save.ts`, `shards.ts`, `tuning.ts`.
Picture: `view.ts` (camera), `actors.ts` (bodies and items), `effects.ts`, `scenery.ts`, `rig.ts`, `shape.ts`,
`palette.ts`, `models/`. Page: `index.html`, `main.ts`. Sound: `audio.ts`, `haptics.ts`.

### Models

- A model is `() => Model`: a geometry, a gait and an altitude (`models/model.ts`). It faces +z, stands on y = 0, is
  measured in cells, and fills its hitbox from `tuning.ts` when seen from above. Horns, ears, tails and wings may stick
  out; the body may not be much smaller than the hitbox either, or hits look unfair.
- Bodies are made with `loft`, `plate`, `spike` and `gem` from `shape.ts`, coloured with `part` and joined with
  `assemble`. No boxes.
- Parts move with a `Motion` in `rig.ts`: a turn about a joint, a slide, a phase and a rate per cell travelled. The
  vertex shader does it, so a herd is one draw call, and every leg freezes with time.
- Budget: 150 to 450 triangles for a character or crowd enemy, up to 1,200 for a boss.
- `npm run dev`, then `/gallery.html`, or `node tools/shoot.ts gallery out.png "set=crowd&view=game"`.

### Events and mood

- The world pushes a `GameEvent` for anything worth showing or hearing. `view.show`, `sound.play`, `buzz` and
  `main.ts` each answer the same list. `break` carries the body kind, its heading and the push, for shards.
- `sound.setMood` gets a `Mood` every frame.
- Clocks: `world.travel` is the world's time. `world.stride` is the player's own, and also runs during a Full Stop.

## Who builds what

| Area | Owns |
| --- | --- |
| Characters | `models/characters.ts` |
| Weapons | `arsenal.ts`, `models/items.ts`, bullets, weapons and characters in `tuning.ts` |
| Crowd models | `models/crowd.ts`, `public/models/`, `tools/pack-animals.ts`, model rows in `CREDITS.md` |
| Herds | `enemies.ts`, `waves.ts`, `steer.ts`, enemies and waves in `tuning.ts` |
| Bosses | `bosses.ts`, `models/bosses.ts`, bosses in `tuning.ts` |
| Worlds | `scenery.ts`, `models/props.ts`, `palette.ts` |
| Sound | `audio.ts`, `haptics.ts`, `music/`, `public/music/` |
| Page | `index.html`, `main.ts`, `lobby.ts`, `save.ts`, fonts, icon, app name, share, continue |
| Effects | `view.ts`, `actors.ts`, `effects.ts`, `shards.ts` |

`world.ts` and `rig.ts` belong to the lead. Each area is one pull request with its own tests, a gallery or play
screenshot, and a ponytail review.

## Order

1. Foundation: rules, rig, shapes, gallery, this plan.
2. The nine areas at once.
3. Integration: balance with a playing bot, full runs at phone size with touch, draw calls and triangles, critique.
4. Version 2.0 (versionCode 5), APK, download page.
