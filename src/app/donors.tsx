import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PartImage } from '@/components/parts';
import { colors, Empty, SearchBar, StockBadge, Tag, Toggle } from '@/components/ui';
import { listDonorVehicles } from '@/api';
import { fmtMoney, fmtNum } from '@/logic/text';
import { useApi, useDebounced, usePermissions, useStore } from '@/store';
import type { DonorVehicleListItem } from '@/types';

/** Vozila za dijelove: cijela vozila u inventaru i dijelovi skinuti s njih. */
export default function DonorsScreen() {
  const insets = useSafeAreaInsets();
  const bump = useStore((s) => s.bump);
  const { canEdit } = usePermissions();
  const [q, setQ] = useState('');
  const [inStock, setInStock] = useState(false);
  const dq = useDebounced(q.trim(), 300);
  const { data, error } = useApi(() => listDonorVehicles({ q: dq || undefined, inStock }), [dq, inStock]);

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={data ?? []}
        keyExtractor={(d) => String(d.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshing={false}
        onRefresh={bump}
        contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 96 }}
        ListHeaderComponent={
          <View style={{ marginBottom: 6 }}>
            <SearchBar value={q} onChangeText={setQ} placeholder="Vozilo, VIN, boja, lokacija…" />
            <Toggle label="Samo vozila na zalihi" value={inStock} onChange={setInStock} />
          </View>
        }
        renderItem={({ item }) => <DonorRow d={item} onPress={() => router.push({ pathname: '/donors/[id]', params: { id: String(item.id) } })} />}
        ListEmptyComponent={error ? <Empty>{error.message}</Empty>
          : !data ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
            : <Empty>{dq ? 'Nema vozila za upisanu pretragu.' : 'Još nema vozila za dijelove. Dodajte prvo vozilo gumbom ispod.'}</Empty>}
      />
      {canEdit ? (
        <Pressable
          style={({ pressed }) => [st.fab, { bottom: insets.bottom + 20 }, pressed && { opacity: 0.85 }]}
          onPress={() => router.push('/donors/new')}
          accessibilityLabel="Novo vozilo za dijelove"
        >
          <Ionicons name="add" size={26} color="#fff" />
          <Text style={st.fabText}>Novo vozilo</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const CONDITION_TONE: Record<string, 'green' | 'orange' | 'red' | 'violet' | 'gray'> = {
  Vozno: 'green', Nevozno: 'orange', Havarirano: 'red', 'Djelomično rastavljeno': 'violet', Rastavljeno: 'gray',
};

function DonorRow({ d, onPress }: { d: DonorVehicleListItem; onPress: () => void }) {
  const facts = [
    d.year, d.mileage_km ? `${fmtNum(Number(d.mileage_km))} km` : '', d.engine_code, d.power_kw ? `${d.power_kw} kW` : '', d.fuel, d.color,
  ].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { opacity: 0.85 }]}>
      <PartImage image={d.image} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.name} numberOfLines={2}>{d.vehicle || d.name}</Text>
        {facts ? <Text style={st.meta} numberOfLines={1}>{facts}</Text> : null}
        {d.vin ? <Text style={st.vin} numberOfLines={1}>VIN {d.vin}</Text> : null}
        <Text style={st.meta} numberOfLines={1}>
          {d.harvested_parts ? `Skinuto ${d.harvested_parts} dijelova · na zalihi ${fmtNum(d.harvested_in_stock)} · ${fmtMoney(d.harvested_value)}` : 'Još nema skinutih dijelova'}
          {d.location ? ` · 📍 ${d.location}` : ''}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <Text style={st.price}>{fmtMoney(d.price)}</Text>
        <StockBadge quantity={d.quantity} min={0} />
        {d.condition ? <Tag label={d.condition} tone={CONDITION_TONE[d.condition] || 'gray'} /> : null}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  row: {
    flexDirection: 'row', gap: 12, padding: 12, backgroundColor: colors.card, borderRadius: 12, marginBottom: 8,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'flex-start',
  },
  name: { fontSize: 15, color: colors.text, fontWeight: '700' },
  meta: { fontSize: 12, color: colors.muted },
  vin: { fontSize: 12, color: colors.navy2, fontFamily: 'monospace' },
  price: { fontSize: 15, fontWeight: '800', color: colors.text },
  fab: {
    position: 'absolute', right: 16, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary,
    paddingHorizontal: 18, paddingVertical: 14, borderRadius: 28, elevation: 6,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
  fabText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
