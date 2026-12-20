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

Plac zabaw / laboratorium efektów (Skia + Reanimated 4 + Gesture Handler 3) dla dzieci 2–6 lat: 11 klasycznych ekranów-efektów + sekcja „Wow” (12 ekranów, 2026-12-20), pierwszy „W chmurce” to wzorzec klimatu nowych aplikacji (prośba Boba 2026-12-08). Całkowicie offline, bez uprawnień i analityki. Nie jest planowana do sklepu — to publiczne repo do pokazywania i testowania.

## Architektura i pułapki

- Ekrany: `src/app/<efekt>.tsx`, rejestr kafelków `src/effects/registry.ts`, cząsteczki `src/fx/`, shadery chmur `src/fx/cloud-shaders.ts`, synth `src/audio/synth.ts`.
- Skia 2.14: `SkPath` jest niemutowalny → `Skia.PathBuilder.Make()…build()`.
- React Compiler: shared values tylko przez `.get()/.set()` (lint `react-hooks/immutability`).
- react-native-audio-api 1.0.2: plugin domyślnie dodaje tło audio i foreground service — w `app.json` wyłączone (`iosBackgroundMode: false`, `androidForegroundService: false`, `androidPermissions: []`).
- Symulator: Xcode 27 nie ma Simulator.app ani SimulatorKit (idb ui tap nie działa). Zrzuty robi tryb demo: `xcrun simctl launch <udid> com.tobob.placzabaw -demoRoute /chmurka -demo 1`.
- Debug build bez dev-clienta łączy się z Metro na 8081 (inne projekty!). Ustaw port: `xcrun simctl spawn <udid> defaults write com.tobob.placzabaw RCT_jsLocation localhost:8095`.
- Sekcja Wow: `src/app/{zywa,mydlane,dzien,sadzawka,snieg,drzewo,akwarela,galareta,kreslenie,pady,szklo}.tsx`, wspólne rzeczy w `src/wow/` (SkSL, lalka SVG `puppet.tsx` + `rig-core.ts`, pył `magic-dust.tsx`), klocki dźwięku `src/audio/kit.ts`, analizator `src/audio/levels.ts`, licznik fps (tylko dev) `src/dev/fps.ts` loguje `[fps] <trasa>` w Metro. `react-native-svg` jest tu tylko dla lalki i kafelków wyboru (natywny moduł: po dodaniu `pod install` + przebudowa).
- Pułapka (React Compiler): w workletach nie używaj `.map/.filter/.forEach((x) => ...)`; kompilator wynosi je jako funkcje bez workleta i UI runtime rzuca „Tried to synchronously call a Remote Function”. Pętla `for` albo `'worklet'` w callbacku.
- Symulator bez dev-clienta URL: `xcrun simctl launch` bez adresu bywa, że ładuje 8081 (ekran „problem loading”). Pewny sposób: `xcrun simctl openurl <udid> "com.tobob.placzabaw://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8095"`, potem deep link do ekranu `xcrun simctl openurl <udid> com.tobob.placzabaw://galareta`. `-demoRoute/-demo 1` działa po pierwszym załadowaniu aplikacji.
- Build na fizyczny iPhone: `ios/.xcode.env.local` miał stary NODE_BINARY (naprawiony: `/opt/homebrew/opt/node@22/bin/node`); `pod install` przez `/opt/homebrew/bin/pod` (alias `pod` w zsh to x86_64); xcodebuild z `-allowProvisioningUpdates DEVELOPMENT_TEAM=2WC7QCX72J` buduje i instaluje na iPhonie Boba, uruchomić się da tylko odblokowanym telefonem.
- Własny symulator: „iPhone 17 Pro (Plac)” (C8B1A01E-3BD2-4B9C-9B01-1940851BBB3B), Metro na 8095.

## Sklepy

- **iOS:** nie wydana
- **Android:** nie wydana

## Historia

- 2026-12-08: utworzona (`studio new`), 11 ekranów efektów + „W chmurce”, zrzuty i GIF-y w `docs/`, publiczne repo.
- 2026-12-10: ikona i splash to nowy znak Pastelki (kredka z gwiazdką, docs/BRAND.md §4 w repo pastelki, Bob 2026-12-10) zamiast starej smukłej kredki; `assets/images/*` z `brand/logo`, ikona Androida: tło krem + słoneczne koło, pierwszy plan i monochromatyczna sylwetka ze znakiem. Bez builda (aplikacja nie jest w sklepach); lokalny `ios/` (gitignorowany) ma jeszcze starą ikonę do następnego `expo prebuild`.
- 2026-12-20: sekcja „Wow” (11 nowych ekranów z technik skilli *-mastery: żywa Pastelka z rigiem SVG i pyłem, mydlane bańki (shader cienkiej warstwy), dzień i noc (zorza, gwiazdy), sadzawka (kaustyka, fale, boidy), śnieg, rosnące drzewo, akwarela, galareta (mesh), kreślenie, pady muzyczne, szklana lupa), sprawdzone na symulatorze Dev iPhone (60 fps, bez czerwonych ekranów); poprawki trafiły do skilli.
