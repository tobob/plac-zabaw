import type { Href } from 'expo-router';

import type { ArtId } from '@/art/pastelki';
import type { Accent } from '@/theme/tokens';

export type EffectId =
  | 'chmurka'
  | 'konfetti'
  | 'brokat'
  | 'galaretki'
  | 'koszyk'
  | 'staw'
  | 'laka'
  | 'niebo'
  | 'banki'
  | 'ksztalty'
  | 'cymbalki'
  | 'zywa'
  | 'dzien'
  | 'mydlane'
  | 'sadzawka'
  | 'snieg'
  | 'drzewo'
  | 'akwarela'
  | 'galareta'
  | 'kreslenie'
  | 'pady'
  | 'szklo';

export type Effect = {
  id: EffectId;
  href: Href;
  /** Adult-facing label (the child never needs to read it). */
  title: string;
  /** What the screen demonstrates, for grown-ups and the README. */
  tech: string;
  accent: Accent;
  /** 'wow' screens (2026-12-20 lab) live in their own home section and use a Pastelki picture as tile art. */
  section?: 'wow';
  art?: ArtId;
};

export const EFFECTS: Effect[] = [
  { id: 'chmurka', href: '/chmurka', title: 'W chmurce', tech: 'Design lab: frost, glow, light, calm', accent: 'sky' },
  { id: 'konfetti', href: '/konfetti', title: 'Konfetti', tech: 'Skia Picture + Reanimated physics', accent: 'sun' },
  { id: 'brokat', href: '/brokat', title: 'Tęczowy brokat', tech: 'Finger trail + sparkles', accent: 'plum' },
  { id: 'galaretki', href: '/galaretki', title: 'Galaretki', tech: 'Metaballs: blur + alpha matrix', accent: 'rose' },
  { id: 'koszyk', href: '/koszyk', title: 'Owoce do koszyka', tech: 'Drag, magnetic snap, squash', accent: 'leaf' },
  { id: 'staw', href: '/staw', title: 'Staw', tech: 'Wave fill + gravity sensor', accent: 'sky' },
  { id: 'laka', href: '/laka', title: 'Łąka', tech: 'Parallax with useAnimatedSensor', accent: 'leaf' },
  { id: 'niebo', href: '/niebo', title: 'Nocne niebo', tech: 'SkSL RuntimeEffect shader', accent: 'plum' },
  { id: 'banki', href: '/banki', title: 'Bańki', tech: 'Wobble, pop burst, sound', accent: 'sky' },
  { id: 'ksztalty', href: '/ksztalty', title: 'Kształty', tech: 'Path morphing', accent: 'peach' },
  { id: 'cymbalki', href: '/cymbalki', title: 'Cymbałki', tech: 'react-native-audio-api, glissando', accent: 'berry' },
  // --- Wow: advanced techniques from the *-mastery skills, each verified on a device/simulator ---
  { id: 'zywa', href: '/zywa', title: 'Żywa Pastelka', tech: 'SVG puppet rig + magic dust', accent: 'rose', section: 'wow', art: 'sheep' },
  { id: 'dzien', href: '/dzien', title: 'Dzień i noc', tech: 'Sky phases, aurora, parallax stars', accent: 'plum', section: 'wow', art: 'sun' },
  { id: 'mydlane', href: '/mydlane', title: 'Mydlane bańki', tech: 'Thin-film shader + pop sounds', accent: 'sky', section: 'wow', art: 'cloud' },
  { id: 'sadzawka', href: '/sadzawka', title: 'Sadzawka', tech: 'Caustics, ripples, boids fish', accent: 'sky', section: 'wow', art: 'fish' },
  { id: 'snieg', href: '/snieg', title: 'Śnieg', tech: 'Atlas flakes + settling heightfield', accent: 'plum', section: 'wow', art: 'hedgehog' },
  { id: 'drzewo', href: '/drzewo', title: 'Rosnące drzewo', tech: 'Procedural growth + blossoms', accent: 'leaf', section: 'wow', art: 'tree' },
  { id: 'akwarela', href: '/akwarela', title: 'Akwarela', tech: 'Wet-brush reveal, noise wash', accent: 'rose', section: 'wow', art: 'butterfly' },
  { id: 'galareta', href: '/galareta', title: 'Galareta', tech: 'Mesh warp + under-damped spring', accent: 'peach', section: 'wow', art: 'bee' },
  { id: 'kreslenie', href: '/kreslenie', title: 'Kreślenie', tech: 'Follow-the-path tracing, notes', accent: 'sun', section: 'wow', art: 'strawberry' },
  { id: 'pady', href: '/pady', title: 'Pady muzyczne', tech: 'Multi-touch pentatonic, audio glow', accent: 'berry', section: 'wow', art: 'apple' },
  { id: 'szklo', href: '/szklo', title: 'Szklana lupa', tech: 'Liquid glass: refraction + magnify', accent: 'sky', section: 'wow', art: 'ladybug' },
];
