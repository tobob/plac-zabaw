import type { Href } from 'expo-router';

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
  | 'cymbalki';

export type Effect = {
  id: EffectId;
  href: Href;
  /** Adult-facing label (the child never needs to read it). */
  title: string;
  /** What the screen demonstrates, for grown-ups and the README. */
  tech: string;
  accent: Accent;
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
];
