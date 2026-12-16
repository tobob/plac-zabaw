<p align="center">
  <img src="assets/images/icon.png" width="96" height="96" alt="Pastelki icon" />
</p>

<h1 align="center">Plac zabaw Pastelek</h1>

<p align="center">
  A playground of calm "wow" effects for children aged 2–6, built with React Native Skia, Reanimated 4 and Gesture Handler 3.<br/>
  It is the Pastelki studio's lab: here we find out what looks, feels and sounds good before it goes into a real app.
</p>

<p align="center">
  Not in the App Store yet. More apps for kids: <a href="https://pastelki.club/en/apps?utm_source=github&utm_medium=readme&utm_campaign=plac-zabaw">pastelki.club/en/apps</a>
</p>

<p align="center">
  <a href="https://pastelki.club">Pastelki: free SVG pictures and colouring pages for kids — pastelki.club</a>
</p>

<p align="center">
  <img src="docs/media/chmurka.gif" width="260" alt="W chmurce: frosted cloud, drifting pastel glows, light motes and a touch ripple" />
  <img src="docs/media/effects.gif" width="260" alt="Confetti, jelly metaballs and fruit dropped into a basket" />
</p>

## What it is

Eleven full-screen effects, each one a route with a big picture tile on the home screen. Nothing needs reading: the tile labels are for grown-ups. Touch targets are at least 64 pt (the back button is 76 pt, about 2 cm), colours come from the [Pastelki brand tokens](src/theme/tokens.ts), and motion follows the Pastelki rules: slow, eased, no flashing.

| | Screen | What it shows |
|---|---|---|
| 0 | **W chmurce** (In a cloud) | Design lab for the target feel of the new apps: an fBm cloud sky shader with breathing pastel glows, additive light shafts, soft cloud banks, a frosted cloud pane (`BackdropBlur`), floating light motes. A touch leaves a glow ripple and a cloud puff, with a very light haptic. Every cycle is 4–9 s and every spring is heavily damped. The home screen uses the same cloud sky and frosted tiles. |
| 1 | **Konfetti** | Tap: about 40 stars, ribbons and dots with velocity, gravity and air drag, plus a soft haptic. |
| 2 | **Tęczowy brokat** (Rainbow glitter) | A finger trail whose rainbow follows the distance travelled and whose width tapers with age, with sparkles falling off it. |
| 3 | **Galaretki** (Jellies) | Metaballs: blobs blurred into a layer, then an alpha colour matrix makes them merge into goo. They wobble and stretch along their velocity. Touch empty space to make a new one. |
| 4 | **Owoce do koszyka** (Fruit into the basket) | Drag and drop with a magnetic pull toward the slot, squash and stretch, a basket bounce and a haptic tick. Pictures come from the Pastelki library. |
| 5 | **Staw** (Pond) | Hold above the water to pour. The surface is a sum of travelling sines plus a slosh spring driven by the gravity sensor (stirring with a finger works in the Simulator). The duck rides the waves. |
| 6 | **Łąka** (Meadow) | Six-layer parallax from `useAnimatedSensor(GRAVITY)` with a slow high-pass filter, so it re-centres around however the phone is held. Drag to tilt by hand. Tap the sheep and it hops. |
| 7 | **Nocne niebo** (Night sky) | A full-screen SkSL `RuntimeEffect`: hashed-grid stars with slow twinkle (±25 %, never flashing) and a two-band aurora. Tapping lights a star, and each new star joins the previous one with a self-drawing line. |
| 8 | **Bańki** (Bubbles) | Iridescent bubbles made from a rotating sweep gradient multiplied by a radial rim mask. They wobble, and pop with a droplet burst, a synthesised "plop" and a haptic. |
| 9 | **Kształty** (Shapes) | Circle → star → heart → sheep. Every shape is pre-sampled to 180 radii, so any two morph point by point. A jelly wobble follows each morph. |
| 10 | **Cymbałki** (Xylophone) | Eight bars in C-major pentatonic (no wrong notes), with a glissando when you drag across them. The sound comes from `react-native-audio-api`. The small `ms` button opens an adult-only overlay with the measured touch-to-sound latency. |

<p>
  <img src="docs/screenshots/00-home.png" width="150" alt="Home" />
  <img src="docs/screenshots/01-chmurka.png" width="150" alt="W chmurce" />
  <img src="docs/screenshots/02-konfetti.png" width="150" alt="Konfetti" />
  <img src="docs/screenshots/03-brokat.png" width="150" alt="Rainbow glitter" />
  <img src="docs/screenshots/04-galaretki.png" width="150" alt="Jellies" />
  <img src="docs/screenshots/05-koszyk.png" width="150" alt="Fruit basket" />
  <img src="docs/screenshots/06-staw.png" width="150" alt="Pond" />
  <img src="docs/screenshots/07-laka.png" width="150" alt="Meadow" />
  <img src="docs/screenshots/08-niebo.png" width="150" alt="Night sky" />
  <img src="docs/screenshots/09-banki.png" width="150" alt="Bubbles" />
  <img src="docs/screenshots/10-ksztalty.png" width="150" alt="Shapes" />
  <img src="docs/screenshots/11-cymbalki.png" width="150" alt="Xylophone" />
</p>

**Privacy:** no analytics, ads, accounts or network calls, and no permissions. Audio is output only: no microphone, no background audio (the `react-native-audio-api` plugin is configured with `iosBackgroundMode: false`, no foreground service, no Android permissions). The tilt screens read the gravity sensor, which needs no permission.

## How it works (60 fps rules)

- **Everything per-frame runs on the UI thread.** Gesture callbacks (Gesture Handler 3 hooks) are worklets. They write to Reanimated shared values, and Skia props read those values directly. There is no `setState` per frame. React state is used only for rare events (a new lit star, the latency text).
- **Particles** ([`src/fx`](src/fx)) live in one shared array. A `useFrameCallback` steps them, and a `useDerivedValue` records them into a single `SkPicture` per frame (`createPicture`). That is one draw call, and the count is capped.
- **Shaders over blur:** the cloud sky and light shafts are single full-screen `RuntimeEffect`s. Real blur is used sparingly: one `BackdropBlur` on the cloud screen, one layer blur for metaballs, and mask-filter blurs on small shapes.
- **Shared values are read and written with `.get()`/`.set()`**, the React Compiler friendly API (the compiler is on in `app.json`).
- **Layout reads the window size** (`useWindowDimensions`), so rotation, iPad split view and resizable windows just work. The home grid picks 2–5 columns.

## Run it

You need a **development build**: Skia, Reanimated 4 and `react-native-audio-api` include native code, so Expo Go is not enough.

```bash
npm install
npx expo run:ios            # builds and opens the iOS Simulator (Xcode required)
npx expo run:android        # or an Android emulator/device (Android Studio / SDK required)
npm run check               # expo lint + tsc --noEmit
```

`ios/` and `android/` are generated (Continuous Native Generation) and git-ignored. Configure native behaviour in `app.json` only.

**Demo autopilot (dev builds, iOS):** for screenshots and recordings without touch input, launch with arguments. They land in `NSUserDefaults` and are read through React Native `Settings`:

```bash
xcrun simctl launch <udid> com.tobob.placzabaw -demoRoute /chmurka -demo 1
```

Each screen then plays itself with scripted touches that call the same UI-thread handlers as a finger.

## Libraries

| Library | Version | Used for |
|---|---|---|
| Expo SDK / React Native | 58 (`expo ~58.1.1`) / 0.88.1 | app, CNG, dev build |
| Expo Router | ~58.0.34 | one route per effect (`src/app`) |
| @shopify/react-native-skia | 2.14.0 (the version Expo SDK 58 recommends) | all drawing, shaders, pictures, blur |
| react-native-reanimated | 4.7.1 | shared values, frame callbacks, `useAnimatedSensor` |
| react-native-worklets | 0.13.0 | `scheduleOnRN` (UI → JS calls) |
| react-native-gesture-handler | ~3.3.0 | new hook API: `usePanGesture`, `useTapGesture`, `GestureDetector` |
| react-native-audio-api | 1.0.2 | Web Audio synth: xylophone and bubble plops |
| expo-haptics | ~58.0.8 | soft haptics |

Skia 2.14 note: `SkPath` is immutable now. Build paths with `Skia.PathBuilder.Make()…build()` (or `.detach()` in a loop).

## Katalogi i inspiracje

Is there a catalogue of ready-made Skia / Reanimated animations? There are several, with very different licences. Code may be copied only from MIT or Apache-2.0 sources, with attribution. Checked 2026-12-08:

| Catalogue | What is inside | Licence | Copy code? |
|---|---|---|---|
| [Skia docs and tutorials](https://shopify.github.io/react-native-skia/docs/tutorials) | Docs pages (shaders, animations, gestures, backdrop filters) plus a list of ~20 video tutorials: metaballs, blur cards, loaders, SDFs | MIT (docs repo); the videos have their own terms | yes (doc snippets) |
| [Skia example app](https://github.com/Shopify/react-native-skia/tree/main/apps/example) | ~35 demos: Breathe, Aurora, Gooey, Glassmorphism, FrostedCard, Wallpaper, Stickers… Reanimated 4.7 era | MIT | **yes**: the best match for this app (Breathe, Aurora, Gooey, FrostedCard) |
| [wcandillon/can-it-be-done-in-react-native](https://github.com/wcandillon/can-it-be-done-in-react-native) | ~70 "Can it be done in React Native?" projects (UI, gestures, Skia) | MIT | yes, but it targets older Skia/Reanimated and needs porting |
| [Reanimated repo and docs examples](https://github.com/software-mansion/react-native-reanimated) | Official example apps and doc snippets (springs, layout animations, sensors, gestures) | MIT | yes |
| [enzomanuelmangano/demos](https://github.com/enzomanuelmangano/demos) | ~110 polished demos (Skia, shaders, gestures), current Expo 58 / Reanimated 4.7 / GH 3.3 | **Proprietary** licence agreement (use in your own apps, no redistribution or extraction) | no: inspiration only, or ask the author |
| [Make it Animated](https://www.makeitanimated.dev) ([listing](https://uiuxshowcase.com/resources/makeitanimated/)) | Curated real-world mobile animations (Reanimated, GH, Skia) | not stated: treat as all rights reserved | no: inspiration only |
| [friyiajr/SkiaAnimationShowcase](https://github.com/friyiajr/SkiaAnimationShowcase) | Dan's React-Native Lab videos: shaders, metaball shader (Skia 0.1, Expo 49, 2024) | **no licence** (all rights reserved) | no: outdated anyway |

## Attributions

- **No third-party code is copied** in this repository. All effects and shaders were written for it. Techniques we learned from the sources above: metaballs (blur + alpha threshold matrix, Skia docs and William Candillon's videos), backdrop blur and frosted cards (Skia docs), and value-noise fBm (general shader lore).
- **Pictures** (fruit, duck, fish, sheep, sun, cloud, tree, butterfly, ladybug) come from the [Pastelki](https://pastelki.club) library: MIT, no attribution required. They are copied from [tobob/pasujki](https://github.com/tobob/pasujki) into [`src/art/pastelki.ts`](src/art/pastelki.ts).
- **Colours and motion** follow the Pastelki brand guide (`pastelki/docs/BRAND.md`), mirrored in [`src/theme/tokens.ts`](src/theme/tokens.ts).

## Licence

[MIT](LICENSE) © 2026 tobob
