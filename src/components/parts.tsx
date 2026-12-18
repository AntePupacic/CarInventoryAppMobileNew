import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { PART_IMAGES } from '@/data/partImages';
import { imageSource } from '@/api';
import { partTitle } from '@/logic/labels';
import { fmtMoney, partsWord } from '@/logic/text';
import type { PartListItem } from '@/types';
import { colors, StockBadge } from './ui';

/** Slika dijela: ugrađena ilustracija (demo-*.svg), fotografija ili prazno mjesto s ikonom. */
export function PartImage({ image, size = 56 }: { image: string | null | undefined; size?: number }) {
  const box = { width: size, height: size, borderRadius: Math.round(size / 6) };
  if (image?.startsWith('demo-')) {
    const xml = PART_IMAGES[image.slice(5).replace(/\.svg$/, '')];
    if (xml) return <View style={[st.thumb, box]}><SvgXml xml={xml} width={size - 6} height={size - 6} /></View>;
  }
  const src = image && !image.startsWith('demo-') ? imageSource(image) : null;
  if (src) return <Image source={src} style={[st.thumb, box]} resizeMode="cover" />;
  return (
    <View style={[st.thumb, st.empty, box]}>
      <Ionicons name="cog" size={size * 0.5} color="#C3CAD5" />
    </View>
  );
}

/** Redak dijela u popisu (kao na desktopu: proizvođač + broj, naziv, specifikacija, cijena, zaliha). */
export const PartRow = memo(function PartRow({ p, onPress }: { p: PartListItem; onPress: (id: number) => void }) {
  const meta = [
    p.category_name,
    p.vehicle_count ? `${p.vehicle_count} ${p.vehicle_count === 1 ? 'vozilo' : 'vozila'}` : '',
    p.location ? `📍 ${p.location}` : '',
  ].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={() => onPress(p.id)} style={({ pressed }) => [st.row, pressed && { opacity: 0.85 }]}>
      <PartImage image={p.image} />
      <View style={{ flex: 1 }}>
        <Text style={st.title} numberOfLines={1}>
          <Text style={st.mfr}>{p.manufacturer_name || '—'}</Text> <Text style={st.artno}>{p.article_no || ''}</Text>
        </Text>
        <Text style={st.name} numberOfLines={2}>{p.name}</Text>
        {p.attr_summary ? <Text style={st.attrs} numberOfLines={2}>{p.attr_summary}</Text> : null}
        <Text style={st.meta} numberOfLines={1}>{meta}</Text>
      </View>
      <View style={st.side}>
        <Text style={st.price}>{fmtMoney(p.price)}</Text>
        <StockBadge quantity={p.quantity} min={p.min_quantity} />
      </View>
    </Pressable>
  );
});

/** Kompaktni redak povezanog dijela. */
export function RelatedRow({ p, tag, onPress, onRemove, note }: {
  p: { part_id: number; image: string | null; manufacturer_name: string | null; article_no: string | null; name: string; price: number; quantity: number; min_quantity: number };
  tag: React.ReactNode; note?: string | null; onPress: () => void; onRemove?: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { opacity: 0.85 }]}>
      <PartImage image={p.image} size={46} />
      <View style={{ flex: 1, gap: 3 }}>
        {tag}
        <Text style={st.name} numberOfLines={2}>
          <Text style={st.mfr}>{partTitle(p)}</Text> – {p.name}
        </Text>
        {note ? <Text style={st.meta}>{note}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={st.priceSmall}>{fmtMoney(p.price)}</Text>
          <StockBadge quantity={p.quantity} min={p.min_quantity} />
        </View>
      </View>
      {onRemove ? (
        <Pressable onPress={onRemove} hitSlop={10} accessibilityLabel="Ukloni vezu">
          <Ionicons name="close-circle-outline" size={24} color={colors.muted} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export const countLabel = (n: number) => `${n} ${partsWord(n)}`;

const st = StyleSheet.create({
  thumb: { backgroundColor: '#F7F9FC', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  empty: { backgroundColor: '#F3F5F9' },
  row: {
    flexDirection: 'row', gap: 12, padding: 12, backgroundColor: colors.card, borderRadius: 12, marginBottom: 8,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'flex-start',
  },
  title: { fontSize: 13 },
  mfr: { fontWeight: '800', color: colors.navy },
  artno: { color: colors.muted, fontWeight: '600' },
  name: { fontSize: 15, color: colors.text, fontWeight: '600', marginTop: 1 },
  attrs: { fontSize: 12, color: colors.muted, marginTop: 3 },
  meta: { fontSize: 12, color: colors.muted, marginTop: 3 },
  side: { alignItems: 'flex-end', gap: 6 },
  price: { fontSize: 15, fontWeight: '800', color: colors.text },
  priceSmall: { fontSize: 13, fontWeight: '700', color: colors.text },
});
