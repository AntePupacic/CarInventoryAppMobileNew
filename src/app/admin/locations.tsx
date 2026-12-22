import { Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { FormModal } from '@/components/modals';
import { colors, confirm, Empty, IconButton, ListItem, notify, SearchBar, showError, useBottomPadding } from '@/components/ui';
import { deleteLocation, listLocations, saveLocation } from '@/api';
import { fmtNum, fold, partsWord } from '@/logic/text';
import { useApi, useStore } from '@/store';
import type { StockLocation } from '@/types';

/** Lokacije u skladištu (police, dvorište…) koje se biraju kod dijelova i zalihe. */
export default function LocationsAdmin() {
  const bump = useStore((s) => s.bump);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<StockLocation | null | 'new'>(null);
  const bottom = useBottomPadding();
  const listQ = useApi(listLocations, []);
  const list = listQ.data ?? [];
  const f = fold(q.trim());
  const rows = f ? list.filter((l) => fold(`${l.name} ${l.note || ''}`).includes(f)) : list;
  const current = edit === 'new' ? null : edit;

  const remove = async (l: StockLocation) => {
    if (l.quantity) return showError(new Error(`Na lokaciji „${l.name}” ima ${fmtNum(l.quantity)} kom. Najprije ih premjestite.`));
    if (!(await confirm(`Obrisati lokaciju „${l.name}”?`))) return;
    try { await deleteLocation(l.id); bump(); notify('Lokacija je obrisana.'); } catch (e) { showError(e); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ headerRight: () => <IconButton icon="add" label="Nova lokacija" onPress={() => setEdit('new')} /> }} />
      <SearchBar value={q} onChangeText={setQ} placeholder="Naziv, opis…" style={{ margin: 12 }} />
      <FlatList
        data={rows}
        keyExtractor={(l) => String(l.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom }}
        ListEmptyComponent={<Empty>{listQ.error ? listQ.error.message : listQ.loading ? 'Učitavam…' : 'Nema lokacija.'}</Empty>}
        renderItem={({ item: l }) => (
          <ListItem
            title={l.name}
            subtitle={[l.note, l.parts ? `${l.parts} ${partsWord(l.parts)}, ${fmtNum(l.quantity)} kom` : 'prazna'].filter(Boolean).join(' · ')}
            onPress={() => setEdit(l)}
            right={<IconButton icon="trash-outline" color={colors.muted} size={20} label={`Obriši ${l.name}`} onPress={() => remove(l)} />}
          />
        )}
      />
      <FormModal
        visible={edit !== null}
        title={current ? `Uredi lokaciju – ${current.name}` : 'Nova lokacija'}
        fields={[
          { name: 'name', label: 'Naziv', required: true, value: current?.name, placeholder: 'npr. A-01-03',
            hint: current?.parts ? 'Novi naziv odmah vrijedi za sve dijelove na ovoj lokaciji.' : undefined },
          { name: 'note', label: 'Opis', value: current?.note, placeholder: 'npr. Hala, prvi red' },
        ]}
        onClose={() => setEdit(null)}
        onSubmit={async (d) => { await saveLocation({ id: current?.id, name: d.name, note: d.note }); bump(); notify('Lokacija je spremljena.'); }}
      />
    </View>
  );
}
