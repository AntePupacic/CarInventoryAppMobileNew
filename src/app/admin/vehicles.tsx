import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { HeaderMenu } from '@/components/HeaderMenu';
import { FormModal } from '@/components/modals';
import { colors, confirm, Empty, IconButton, ListItem, Muted, notify, SearchBar, showError, useBottomPadding } from '@/components/ui';
import { deleteMake, importVehicleCatalog, listMakes, saveMake } from '@/api';
import { fold } from '@/logic/text';
import { useApi, useStore } from '@/store';
import type { VehicleMake } from '@/types';

/** Vozila – marke (dalje: modeli › tipovi/motori). */
export default function VehiclesAdmin() {
  const bump = useStore((s) => s.bump);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<VehicleMake | null | 'new'>(null);
  const bottom = useBottomPadding();
  const makesQ = useApi(listMakes, []);
  const makes = makesQ.data ?? [];
  const f = fold(q.trim());
  const current = edit === 'new' ? null : edit;

  const importCatalog = async () => {
    try {
      const r = await importVehicleCatalog();
      bump();
      notify(r.makesAdded || r.modelsAdded ? `Dodano: ${r.makesAdded} marki, ${r.modelsAdded} modela.` : 'Katalog je već u potpunosti uvezen.');
    } catch (e) { showError(e); }
  };
  const remove = async (m: VehicleMake) => {
    if (!(await confirm(`Obrisati marku „${m.name}” sa svim modelima i tipovima? Veze dijelova s tim vozilima bit će uklonjene.`))) return;
    try { await deleteMake(m.id); bump(); notify('Obrisano.'); } catch (e) { showError(e); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{
        headerRight: () => (
          <HeaderMenu items={[
            { label: 'Nova marka', icon: 'add-circle-outline', onPress: () => setEdit('new') },
            { label: 'Uvezi katalog marki i modela', icon: 'cloud-download-outline', onPress: importCatalog },
          ]} />
        ),
      }} />
      <SearchBar value={q} onChangeText={setQ} placeholder="Traži marku…" style={{ margin: 12 }} />
      <FlatList
        data={makes.filter((m) => !f || fold(m.name).includes(f))}
        keyExtractor={(m) => String(m.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom }}
        ListHeaderComponent={<View style={{ paddingHorizontal: 14, paddingBottom: 8 }}><Muted>Marka › model › tip (motor). Ukupno {makes.length} marki.</Muted></View>}
        ListEmptyComponent={<Empty>{makesQ.error ? makesQ.error.message : makesQ.loading ? 'Učitavam…' : 'Nema marki.'}</Empty>}
        renderItem={({ item: m }) => (
          <ListItem
            title={m.name}
            subtitle={`${m.model_count} modela`}
            onPress={() => router.push({ pathname: '/admin/make/[id]', params: { id: String(m.id) } })}
            onLongPress={() => setEdit(m)}
            right={(
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <IconButton icon="create-outline" color={colors.muted} size={20} label={`Uredi ${m.name}`} onPress={() => setEdit(m)} />
                <IconButton icon="trash-outline" color={colors.muted} size={20} label={`Obriši ${m.name}`} onPress={() => remove(m)} />
              </View>
            )}
          />
        )}
      />
      <FormModal
        visible={edit !== null}
        title={current ? 'Uredi marku' : 'Nova marka'}
        fields={[{ name: 'name', label: 'Marka', required: true, value: current?.name }]}
        onClose={() => setEdit(null)}
        onSubmit={async (d) => { await saveMake({ id: current?.id, name: d.name }); bump(); }}
      />
    </View>
  );
}
