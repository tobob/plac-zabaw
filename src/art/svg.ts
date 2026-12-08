import { Skia, type SkSVG } from '@shopify/react-native-skia';

import { ART, type ArtId } from './pastelki';

const cache = new Map<ArtId, SkSVG>();

/** Parsed Skia SVG of a Pastelki picture (100×100 viewBox), parsed once per app run. */
export function art(id: ArtId): SkSVG {
  let svg = cache.get(id);
  if (!svg) {
    svg = Skia.SVG.MakeFromString(ART[id])!;
    cache.set(id, svg);
  }
  return svg;
}
