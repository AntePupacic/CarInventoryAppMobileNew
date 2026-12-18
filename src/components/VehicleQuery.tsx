import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { searchVehicles } from '@/api';
import { yearsLabel } from '@/logic/labels';
import { useApi, useDebounced } from '@/store';
import type { FoundVehicleModel, FoundVehicleType } from '@/types';
import { colors, Muted, SearchBar } from './ui';

export type PickedVehicle =
  | { kind: 'type'; id: number; label: string; type: FoundVehicleType }
  | { kind: 'model'; id: number; label: string; model: FoundVehicleModel };

export const typeLabel = (t: FoundVehicleType) => `${t.label}${t.power_kw ? ` ${t.power_kw} kW` : ''}`;

/**
 * Vozilo upisano tekstom ("vw golf 7 1.6tdi", "octavia 3", "clha") s prijedlozima s poslužitelja:
 * cijeli modeli i točni tipovi/motori, s brojem dijelova.
 */
export function VehicleQuery({ q, onChangeQ, onPick, placeholder = 'npr. vw golf 7 1.6 tdi', autoFocus, limit = 15 }: {
  q: string; onChangeQ: (q: string) => void; onPick: (v: PickedVehicle) => void; placeholder?: string; autoFocus?: boolean; limit?: number;
}) {
  const dq = useDebounced(q.trim(), 300);
  const res = useApi(dq.length >= 2 ? () => searchVehicles(dq, limit) : null, [dq, limit]);
  const data = dq.length >= 2 ? res.data : undefined;
  const empty = data && !data.types.length && !data.models.length;

  return (
    <View>
      <SearchBar value={q} onChangeText={onChangeQ} placeholder={placeholder} autoFocus={autoFocus} />
      {dq.length >= 2 && res.loading && !data ? <ActivityIndicator color={colors.primary} style={{ marginTop: 12 }} /> : null}
      {res.error && dq.length >= 2 ? <Muted style={{ marginTop: 8 }}>{res.error.message}</Muted> : null}
      {empty ? <Muted style={{ marginTop: 8 }}>Nije pronađeno nijedno vozilo. Pokušajte npr. „golf 7 1.6 tdi” ili oznaku motora.</Muted> : null}
      {data && !empty ? (
        <View style={st.box}>
          {data.models.slice(0, 5).map((m) => (
            <Row key={`m${m.id}`} icon="layers-outline" title={`${m.label} – svi motori`}
              sub={[yearsLabel(m.year_from, m.year_to), `${m.type_count} motora`, `${m.part_count} dijelova`].filter(Boolean).join(' · ')}
              onPress={() => onPick({ kind: 'model', id: m.id, label: m.label, model: m })} />
          ))}
          {data.types.map((t) => (
            <Row key={`t${t.id}`} icon="car-outline" title={typeLabel(t)}
              sub={[t.engine_code, t.fuel, t.ccm ? `${t.ccm} ccm` : '', yearsLabel(t.year_from, t.year_to), `${t.part_count} dijelova`].filter(Boolean).join(' · ')}
              onPress={() => onPick({ kind: 'type', id: t.id, label: typeLabel(t), type: t })} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Row({ icon, title, sub, onPress }: { icon: 'car-outline' | 'layers-outline'; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: colors.bg }]}>
      <Ionicons name={icon} size={20} color={colors.navy2} />
      <View style={{ flex: 1 }}>
        <Text style={st.title} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={st.sub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  box: { marginTop: 8, backgroundColor: colors.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  title: { fontSize: 15, fontWeight: '600', color: colors.text },
  sub: { fontSize: 12, color: colors.muted, marginTop: 2 },
});
