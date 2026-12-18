import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { HeaderMenu } from '@/components/HeaderMenu';
import { FormModal } from '@/components/modals';
import { Empty, ListItem, Muted, notify, SearchBar, showError, useBottomPadding } from '@/components/ui';
import { importCategoryCatalog, saveCategory } from '@/api';
import { fold, partsWord } from '@/logic/text';
import { useCategoryTree, useStore } from '@/store';

/** Kategorije (stablo): pretraga, nova glavna kategorija, uvoz kataloga. */
export default function CategoriesAdmin() {
  const tree = useCategoryTree();
  const bump = useStore((s) => s.bump);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const bottom = useBottomPadding();

  // pri pretrazi prikaži pronađene kategorije i njihove nadređene
  const rows = useMemo(() => {
    const f = fold(q.trim());
    if (!f) return tree.flat;
    const visible = new Set<number>();
    for (const c of tree.flat) {
      if (!fold(c.name).includes(f)) continue;
      for (const p of tree.path(c.id)) visible.add(p.id);
    }
    return tree.flat.filter((c) => visible.has(c.id));
  }, [q, tree]);

  const importCatalog = async () => {
    try {
      const r = await importCategoryCatalog();
      bump();
      notify(r.categoriesAdded || r.attributesAdded || r.assignmentsAdded
        ? `Dodano: ${r.categoriesAdded} kategorija, ${r.attributesAdded} karakteristika, ${r.assignmentsAdded} dodjela.`
        : 'Katalog kategorija je već u potpunosti uvezen.');
    } catch (e) { showError(e); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{
        headerRight: () => (
          <HeaderMenu items={[
            { label: 'Nova glavna kategorija', icon: 'add-circle-outline', onPress: () => setAdding(true) },
            { label: 'Uvezi katalog kategorija', icon: 'cloud-download-outline', onPress: importCatalog },
          ]} />
        ),
      }} />
      <SearchBar value={q} onChangeText={setQ} placeholder="Filtriraj kategorije…" style={{ margin: 12 }} />
      <FlatList
        data={rows}
        keyExtractor={(c) => String(c.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom }}
        ListHeaderComponent={!q ? <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}><Muted>Karakteristike dodijeljene kategoriji vrijede i za sve njezine podkategorije.</Muted></View> : undefined}
        ListEmptyComponent={<Empty>{tree.error ? tree.error.message : !tree.ready ? 'Učitavam…' : 'Nema kategorija.'}</Empty>}
        renderItem={({ item: c }) => (
          <ListItem
            title={c.name}
            subtitle={`${c.attr_count ? `${c.attr_count} kar. · ` : ''}${c.total} ${partsWord(c.total)}`}
            indent={c.depth}
            icon={c.children.length ? 'folder-outline' : 'pricetag-outline'}
            onPress={() => router.push({ pathname: '/admin/category/[id]', params: { id: String(c.id) } })}
          />
        )}
      />
      <FormModal
        visible={adding}
        title="Nova glavna kategorija"
        fields={[{ name: 'name', label: 'Naziv kategorije', required: true }]}
        onClose={() => setAdding(false)}
        onSubmit={async (d) => {
          const id = await saveCategory({ name: d.name, parent_id: null });
          bump();
          notify('Kategorija je dodana.');
          router.push({ pathname: '/admin/category/[id]', params: { id: String(id) } });
        }}
      />
    </View>
  );
}
