# Plac zabaw Pastelek — karta aplikacji

Plik studia: czytaj go zanim zaczniesz pracę nad aplikacją, a po każdej istotnej zmianie dopisz linijkę do **Historii**.

| | |
|---|---|
| Slug / folder | `plac-zabaw` · `studio/apps/plac-zabaw` |
| iOS bundle ID | `com.tobob.placzabaw` |
| Android package | `com.tobob.placzabaw` |
| EAS | konto `tobobu`, projectId w `app.json` → `extra.eas.projectId` (`studio link plac-zabaw`) |
| Repo | `github.com/tobob/plac-zabaw` (publiczne, MIT) |
| Utworzona | 2026-12-08 |

## Co robi

Plac zabaw / laboratorium efektów (Skia + Reanimated 4 + Gesture Handler 3) dla dzieci 2–6 lat: 11 ekranów-efektów, pierwszy „W chmurce” to wzorzec klimatu nowych aplikacji (prośba Boba 2026-12-08). Całkowicie offline, bez uprawnień i analityki. Nie jest planowana do sklepu — to publiczne repo do pokazywania i testowania.

## Architektura i pułapki

- Ekrany: `src/app/<efekt>.tsx`, rejestr kafelków `src/effects/registry.ts`, cząsteczki `src/fx/`, shadery chmur `src/fx/cloud-shaders.ts`, synth `src/audio/synth.ts`.
- Skia 2.14: `SkPath` jest niemutowalny → `Skia.PathBuilder.Make()…build()`.
- React Compiler: shared values tylko przez `.get()/.set()` (lint `react-hooks/immutability`).
- react-native-audio-api 1.0.2: plugin domyślnie dodaje tło audio i foreground service — w `app.json` wyłączone (`iosBackgroundMode: false`, `androidForegroundService: false`, `androidPermissions: []`).
- Symulator: Xcode 27 nie ma Simulator.app ani SimulatorKit (idb ui tap nie działa). Zrzuty robi tryb demo: `xcrun simctl launch <udid> com.tobob.placzabaw -demoRoute /chmurka -demo 1`.
- Debug build bez dev-clienta łączy się z Metro na 8081 (inne projekty!). Ustaw port: `xcrun simctl spawn <udid> defaults write com.tobob.placzabaw RCT_jsLocation localhost:8095`.
- Własny symulator: „iPhone 17 Pro (Plac)” (C8B1A01E-3BD2-4B9C-9B01-1940851BBB3B), Metro na 8095.

## Sklepy

- **iOS:** nie wydana
- **Android:** nie wydana

## Historia

- 2026-12-08: utworzona (`studio new`), 11 ekranów efektów + „W chmurce”, zrzuty i GIF-y w `docs/`, publiczne repo.
- 2026-12-10: ikona i splash to nowy znak Pastelki (kredka z gwiazdką, docs/BRAND.md §4 w repo pastelki, Bob 2026-12-10) zamiast starej smukłej kredki; `assets/images/*` z `brand/logo`, ikona Androida: tło krem + słoneczne koło, pierwszy plan i monochromatyczna sylwetka ze znakiem. Bez builda (aplikacja nie jest w sklepach); lokalny `ios/` (gitignorowany) ma jeszcze starą ikonę do następnego `expo prebuild`.
