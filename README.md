# Time Stop Run

A wind-up toy runs through a house at night, and time only moves while you do. An Android game made with three.js and
Capacitor. [docs/plan.md](docs/plan.md) says how it is built and why, [CREDITS.md](CREDITS.md) where everything comes from.

![Three rooms of the house and the game over screen](docs/game.png)

- `npm ci`, then `npm run dev` to play in a browser.
- `npm test` runs the rules without a picture.
- `npm run apk` builds `android/app/build/outputs/apk/debug/app-debug.apk`. It needs JDK 21, Android platform 37 and
  build tools 37.0.0.
- `npm run music` renders the soundtrack again. It needs ffmpeg.
- `node tools/shoot.ts` takes pictures and `node tools/playtest.ts` plays by touch and counts draw calls.
