/**
 * Soft haptics only (BRAND.md: gentle). Called from UI-thread worklets via scheduleOnRN.
 */
import * as Haptics from 'expo-haptics';

export function softTap(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
}

export function tick(): void {
  void Haptics.selectionAsync();
}

export function lightThump(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}
