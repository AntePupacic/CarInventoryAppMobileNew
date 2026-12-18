import { Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { FormModal } from '@/components/modals';
import { colors, confirm, Empty, IconButton, ListItem, notify, SearchBar, showError, useBottomPadding } from '@/components/ui';
import { deleteManufacturer, listManufacturers, saveManufacturer } from '@/api';
import { fold, partsWord } from '@/logic/text';
import { useApi, useStore } from '@/store';
import type { Manufacturer } from '@/types';

/** Proizvođači dijelova. */
export default function ManufacturersAdmin() {
  const bump = useStore((s) => s.bump);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Manufacturer | null | 'new'>(null);
  const bottom = useBottomPadding();
  const listQ = useApi(listManufacturers, []);
  const list = listQ.data ?? [];
  const f = fold(q.trim());
  const rows = f ? list.filter((m) => fold(`${m.name} ${m.country || ''}`).includes(f)) : list;
  const current = edit === 'new' ? null : edit;

  const remove = async (m: Manufacturer) => {
    const warn = m.part_count ? ` ${m.part_count} ${partsWord(m.part_count)} ostat će bez proizvođača.` : '';
    if (!(await confirm(`Obrisati proizvođača „${m.name}”?${warn}`))) return;
    try { await deleteManufacturer(m.id); bump(); notify('Proizvođač je obrisan.'); } catch (e) { showError(e); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ headerRight: () => <IconButton icon="add" label="Novi proizvođač" onPress={() => setEdit('new')} /> }} />
      <SearchBar value={q} onChangeText={setQ} placeholder="Naziv, zemlja…" style={{ margin: 12 }} />
      <FlatList
        data={rows}
        keyExtractor={(m) => String(m.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom }}
        ListEmptyComponent={<Empty>{listQ.error ? listQ.error.message : listQ.loading ? 'Učitavam…' : 'Nema proizvođača.'}</Empty>}
        renderItem={({ item: m }) => (
          <ListItem
            title={m.name}
            subtitle={[m.country, `${m.part_count} ${partsWord(m.part_count)}`].filter(Boolean).join(' · ')}
            onPress={() => setEdit(m)}
            right={<IconButton icon="trash-outline" color={colors.muted} size={20} label={`Obriši ${m.name}`} onPress={() => remove(m)} />}
          />
        )}
      />
      <FormModal
        visible={edit !== null}
        title={current ? `Uredi proizvođača – ${current.name}` : 'Novi proizvođač'}
        fields={[{ name: 'name', label: 'Naziv', required: true, value: current?.name }, { name: 'country', label: 'Zemlja', value: current?.country }]}
        onClose={() => setEdit(null)}
        onSubmit={async (d) => { await saveManufacturer({ id: current?.id, name: d.name, country: d.country }); bump(); notify('Proizvođač je spremljen.'); }}
      />
    </View>
  );
}
