import { Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { AttributeModal } from '@/components/AttributeModal';
import { colors, confirm, Empty, IconButton, ListItem, notify, SearchBar, showError, useBottomPadding } from '@/components/ui';
import { deleteAttribute, listAttributes } from '@/api';
import { DATA_TYPES } from '@/logic/labels';
import { fold } from '@/logic/text';
import { useApi, useStore } from '@/store';
import type { AttributeListItem } from '@/types';

/** Karakteristike (tehnički podaci dijelova): popis, unos, uređivanje, brisanje. */
export default function AttributesAdmin() {
  const bump = useStore((s) => s.bump);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<AttributeListItem | null | 'new'>(null);
  const bottom = useBottomPadding();
  const attrsQ = useApi(listAttributes, []);
  const attrs = attrsQ.data ?? [];
  const f = fold(q.trim());
  const rows = f ? attrs.filter((a) => fold(`${a.name} ${a.unit || ''} ${a.options.join(' ')} ${a.categories || ''}`).includes(f)) : attrs;

  const remove = async (a: AttributeListItem) => {
    const warn = a.value_count ? ` Bit će obrisane i vrijednosti kod ${a.value_count} dijelova.` : '';
    if (!(await confirm(`Obrisati karakteristiku „${a.name}”?${warn}`))) return;
    try { await deleteAttribute(a.id); bump(); notify('Karakteristika je obrisana.'); } catch (e) { showError(e); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ headerRight: () => <IconButton icon="add" label="Nova karakteristika" onPress={() => setEdit('new')} /> }} />
      <SearchBar value={q} onChangeText={setQ} placeholder="Naziv, jedinica, vrijednost, kategorija…" style={{ margin: 12 }} />
      <FlatList
        data={rows}
        keyExtractor={(a) => String(a.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom }}
        ListEmptyComponent={<Empty>{attrsQ.error ? attrsQ.error.message : attrsQ.loading ? 'Učitavam…' : 'Nema karakteristika.'}</Empty>}
        renderItem={({ item: a }) => (
          <ListItem
            title={`${a.name}${a.unit ? ` (${a.unit})` : ''}`}
            subtitle={[DATA_TYPES[a.data_type], a.options.length ? a.options.join(', ') : '', `${a.value_count} dijelova`, a.categories ? `Kategorije: ${a.categories}` : '']
              .filter(Boolean).join(' · ')}
            onPress={() => setEdit(a)}
            right={<IconButton icon="trash-outline" color={colors.muted} size={20} label={`Obriši ${a.name}`} onPress={() => remove(a)} />}
          />
        )}
      />
      <AttributeModal attribute={edit === 'new' ? null : edit} visible={edit !== null} onClose={() => setEdit(null)} onSaved={bump} />
    </View>
  );
}
