import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { FormModal } from '@/components/modals';
import { colors, confirm, Empty, IconButton, ListItem, notify, SearchBar, showError, useBottomPadding } from '@/components/ui';
import { deleteModel, getMake, listModels, saveModel } from '@/api';
import { yearsLabel } from '@/logic/labels';
import { fold } from '@/logic/text';
import { useApi, useStore } from '@/store';
import type { VehicleModel } from '@/types';

/** Modeli jedne marke. */
export default function MakeModels() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const makeId = Number(id);
  const bump = useStore((s) => s.bump);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<VehicleModel | null | 'new'>(null);
  const bottom = useBottomPadding();
  const make = useApi(() => getMake(makeId), [makeId]).data;
  const modelsQ = useApi(() => listModels(makeId), [makeId]);
  const models = modelsQ.data ?? [];
  const f = fold(q.trim());
  const current = edit === 'new' ? null : edit;

  const remove = async (m: VehicleModel) => {
    if (!(await confirm(`Obrisati model „${m.name}” sa svim tipovima? Veze dijelova s tim vozilima bit će uklonjene.`))) return;
    try { await deleteModel(m.id); bump(); notify('Obrisano.'); } catch (e) { showError(e); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{
        title: make ? `Modeli – ${make.name}` : 'Modeli',
        headerRight: () => <IconButton icon="add" label="Novi model" onPress={() => setEdit('new')} />,
      }} />
      <SearchBar value={q} onChangeText={setQ} placeholder="Traži model…" style={{ margin: 12 }} />
      <FlatList
        data={models.filter((m) => !f || fold(m.name).includes(f))}
        keyExtractor={(m) => String(m.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom }}
        ListEmptyComponent={<Empty>{modelsQ.error ? modelsQ.error.message : modelsQ.loading ? 'Učitavam…' : 'Nema modela.'}</Empty>}
        renderItem={({ item: m }) => (
          <ListItem
            title={m.name}
            subtitle={`${yearsLabel(m.year_from, m.year_to) || '—'}${m.year_from && !m.year_to ? 'danas' : ''} · ${m.type_count} tipova`}
            onPress={() => router.push({ pathname: '/admin/model/[id]', params: { id: String(m.id), title: `${make?.name ?? ''} ${m.name}`.trim() } })}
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
        title={current ? 'Uredi model' : 'Novi model'}
        fields={[
          { name: 'name', label: 'Model', required: true, value: current?.name, placeholder: 'npr. Golf VII (5G1)' },
          { name: 'year_from', label: 'Godina od', type: 'number', value: current?.year_from },
          { name: 'year_to', label: 'Godina do', type: 'number', value: current?.year_to },
        ]}
        onClose={() => setEdit(null)}
        onSubmit={async (d) => { await saveModel({ ...d, id: current?.id, make_id: makeId, name: d.name }); bump(); }}
      />
    </View>
  );
}
