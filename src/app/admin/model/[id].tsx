import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { FormModal } from '@/components/modals';
import { colors, confirm, Empty, IconButton, ListItem, Muted, notify, showError, useBottomPadding } from '@/components/ui';
import { deleteType, listTypes, saveType } from '@/api';
import { FUELS, vehicleLabel } from '@/logic/labels';
import { partsWord } from '@/logic/text';
import { useApi, useStore } from '@/store';
import type { VehicleType } from '@/types';

/** Tipovi / motori jednog modela. */
export default function ModelTypes() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const modelId = Number(id);
  const bump = useStore((s) => s.bump);
  const [edit, setEdit] = useState<VehicleType | null | 'new'>(null);
  const bottom = useBottomPadding();
  const typesQ = useApi(() => listTypes(modelId), [modelId]);
  const types = typesQ.data ?? [];
  const current = edit === 'new' ? null : edit;

  const remove = async (t: VehicleType) => {
    if (!(await confirm(`Obrisati tip „${t.name}”?${t.part_count ? ` Uklonit će se veza s ${t.part_count} ${partsWord(t.part_count)}.` : ''}`))) return;
    try { await deleteType(t.id); bump(); notify('Obrisano.'); } catch (e) { showError(e); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{
        title: title || 'Tipovi',
        headerRight: () => <IconButton icon="add" label="Novi tip" onPress={() => setEdit('new')} />,
      }} />
      <FlatList
        data={types}
        keyExtractor={(t) => String(t.id)}
        contentContainerStyle={{ paddingBottom: bottom }}
        ListHeaderComponent={<View style={{ padding: 14 }}><Muted>Tipovi / motori (npr. 1.6 TDI, 85 kW). Dodajete ih s „+” gore desno.</Muted></View>}
        ListEmptyComponent={<Empty>{typesQ.error ? typesQ.error.message : typesQ.loading ? 'Učitavam…' : 'Nema tipova za ovaj model.'}</Empty>}
        renderItem={({ item: t }) => (
          <ListItem
            title={vehicleLabel(t)}
            subtitle={[t.engine_code, t.fuel, t.ccm ? `${t.ccm} ccm` : '', `${t.part_count ?? 0} ${partsWord(t.part_count ?? 0)}`].filter(Boolean).join(' · ')}
            onPress={() => setEdit(t)}
            right={<IconButton icon="trash-outline" color={colors.muted} size={20} label={`Obriši ${t.name}`} onPress={() => remove(t)} />}
          />
        )}
      />
      <FormModal
        visible={edit !== null}
        title={current ? 'Uredi tip vozila' : 'Novi tip vozila'}
        fields={[
          { name: 'name', label: 'Tip / motor', required: true, value: current?.name, placeholder: 'npr. 1.6 TDI' },
          { name: 'engine_code', label: 'Oznaka motora', value: current?.engine_code, placeholder: 'npr. CLHA' },
          { name: 'fuel', label: 'Gorivo', type: 'select', value: current?.fuel || '', options: FUELS.map((v) => ({ value: v, label: v || '—' })) },
          { name: 'power_kw', label: 'Snaga (kW)', type: 'number', value: current?.power_kw },
          { name: 'ccm', label: 'Obujam (ccm)', type: 'number', value: current?.ccm },
          { name: 'year_from', label: 'Godina od', type: 'number', value: current?.year_from },
          { name: 'year_to', label: 'Godina do', type: 'number', value: current?.year_to },
        ]}
        onClose={() => setEdit(null)}
        onSubmit={async (d) => { await saveType({ ...d, id: current?.id, model_id: modelId, name: d.name }); bump(); }}
      />
    </View>
  );
}
