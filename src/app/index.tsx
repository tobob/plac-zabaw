import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CloudBackdrop } from '@/components/cloud-backdrop';
import { TileArt, WowTile } from '@/components/tile-art';
import { EFFECTS } from '@/effects/registry';
import { accents, FONT, ink, RADIUS } from '@/theme/tokens';

const GAP = 16;

/**
 * Home: big picture tiles floating on a slowly drifting cloud sky. Tiles are "frosted": translucent white
 * with a bright hairline edge and a soft lavender shadow (no real blur per tile — keeps scrolling at 60 fps).
 * Column count follows the window width (phone, iPad, resizable windows).
 */
export default function Home() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const side = Math.max(insets.left, insets.right, 16) + 4;
  const inner = width - side * 2;
  const columns = Math.max(2, Math.min(5, Math.floor((inner + GAP) / (170 + GAP))));
  const tile = Math.floor((inner - GAP * (columns - 1)) / columns);

  return (
    <View style={styles.root}>
      <CloudBackdrop strength={0.9} />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 32, paddingHorizontal: side }}
      >
        <Text style={styles.title} accessibilityRole="header">
          Plac zabaw
        </Text>
        <Text style={styles.lead}>Efekty Skia + Reanimated dla dzieci 2–6 lat. Dotknij obrazka.</Text>
        {(['classic', 'wow'] as const).map((section) => (
          <View key={section}>
            {section === 'wow' ? (
              <Text style={styles.section} accessibilityRole="header">
                Wow
              </Text>
            ) : null}
            <View style={[styles.grid, { gap: GAP }]}>
              {EFFECTS.filter((e) => (e.section ?? 'classic') === section).map((e) => (
                <Pressable
                  key={e.id}
                  accessibilityRole="button"
                  accessibilityLabel={e.title}
                  onPress={() => router.push(e.href)}
                  style={({ pressed }) => [styles.tile, { width: tile, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
                >
                  <View style={[styles.art, { backgroundColor: `${accents[e.accent].tint}B3` }]}>
                    {e.art ? <WowTile art={e.art} accent={e.accent} size={tile - 16} /> : <TileArt id={e.id} size={tile - 16} />}
                  </View>
                  <Text style={styles.label} numberOfLines={1}>
                    {e.title}
                  </Text>
                  <Text style={styles.tech} numberOfLines={1}>
                    {e.tech}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  title: { fontFamily: FONT, fontSize: 36, fontWeight: '800', color: ink.DEFAULT, letterSpacing: -0.5 },
  lead: { fontFamily: FONT, fontSize: 16, color: ink.soft, marginTop: 4, marginBottom: 20 },
  section: { fontFamily: FONT, fontSize: 28, fontWeight: '800', color: ink.DEFAULT, marginTop: 28, marginBottom: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: {
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
    padding: 8,
    paddingBottom: 12,
    boxShadow: '0px 14px 34px -14px rgba(126, 82, 179, 0.22)',
  },
  art: { borderRadius: RADIUS.tile - 6, overflow: 'hidden', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: FONT, fontSize: 17, fontWeight: '700', color: ink.DEFAULT, marginTop: 8, marginHorizontal: 6 },
  tech: { fontFamily: FONT, fontSize: 12, color: ink.faint, marginHorizontal: 6, marginTop: 1 },
});
