import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AttributeModal } from '@/components/AttributeModal';
import { FormModal, SelectModal } from '@/components/modals';
import {
  Button, Card, Checkbox, colors, confirm, Empty, Field, Loading, Muted, notify, SearchBar, SectionTitle, SelectField, showError, Tag, useBottomPadding,
} from '@/components/ui';
import { categoryAttributeIds, categoryDeletePreview, type CategoryDeletePreview, deleteCategory, effectiveAttributes, listAttributes, saveCategory, setCategoryAttributes } from '@/api';
import { DATA_TYPES } from '@/logic/labels';
import { fmtMoney, fmtNum, fold, partsWord, plural } from '@/logic/text';
import { useApi, useCategoryTree, useStore, type CategoryTree } from '@/store';

/** Uređivanje kategorije: naziv, nadređena kategorija, redoslijed i karakteristike. */
export default function CategoryAdmin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const catId = Number(id);
  const tree = useCategoryTree();
  if (tree.error && !tree.ready) return <Empty>{tree.error.message}</Empty>;
  if (!tree.ready) return <Loading />;
  if (!tree.byId.get(catId)) return <Empty>Kategorija ne postoji.</Empty>;
  return <CategoryEditor key={catId} catId={catId} tree={tree} />;
}

function CategoryEditor({ catId, tree }: { catId: number; tree: CategoryTree }) {
  const bump = useStore((s) => s.bump);
  const bottom = useBottomPadding();
  const c = tree.byId.get(catId)!;

  const [name, setName] = useState(c?.name ?? '');
  const [parentId, setParentId] = useState<number | null>(c?.parent_id ?? null);
  const [order, setOrder] = useState(String(c?.sort_order ?? 0));
  const [picker, setPicker] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newAttr, setNewAttr] = useState(false);
  const [q, setQ] = useState('');

  const allAttrs = useApi(listAttributes, []).data ?? [];
  const ownQ = useApi(() => categoryAttributeIds(catId), [catId]);
  const own = new Set(ownQ.data ?? []);
  const inherited = (useApi(() => effectiveAttributes(catId), [catId]).data ?? []).filter((a) => a.source_category_id !== catId);

  // nadređena ne smije biti ona sama ni njezina podkategorija
  const sub = new Set<number>();
  const walk = (n: typeof c) => { sub.add(n.id); n.children.forEach(walk); };
  walk(c);

  const save = async () => {
    try {
      await saveCategory({ id: catId, name, parent_id: parentId, sort_order: order });
      bump();
      notify('Kategorija je spremljena.');
    } catch (e) { showError(e); }
  };
  const remove = async () => {
    let p: CategoryDeletePreview;
    try { p = await categoryDeletePreview(catId); } catch (e) { showError(e); return; }
    if (!(await confirm(deleteWarning(p), 'Obriši sve'))) return;
    try {
      const deleted = await deleteCategory(catId);
      router.back();
      bump();
      notify(deleted ? `Kategorija je obrisana (obrisano ${fmtNum(deleted)} ${partsWord(deleted)}).` : 'Kategorija je obrisana.');
    } catch (e) { showError(e); }
  };
  const toggle = async (attrId: number, on: boolean) => {
    if (!ownQ.data) return;
    const ids = new Set(own);
    if (on) ids.add(attrId); else ids.delete(attrId);
    try { await setCategoryAttributes(catId, [...ids]); bump(); } catch (e) { showError(e); }
  };
  const f = fold(q.trim());

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: bottom }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: c.name }} />
      <Text style={styles.path}>{tree.path(catId).map((x) => x.name).join(' › ')}</Text>
      <Card>
        <Field label="Naziv" required value={name} onChangeText={setName} />
        <SelectField label="Nadređena kategorija" value={parentId ? tree.path(parentId).map((x) => x.name).join(' › ') : null}
          placeholder="— glavna kategorija —" onPress={() => setPicker(true)} onClear={() => setParentId(null)} />
        <Field label="Redoslijed" value={order} onChangeText={setOrder} keyboardType="number-pad" />
        <Button title="Spremi" onPress={save} />
        <View style={styles.actions}>
          <Button title="Podkategorija" icon="add" variant="secondary" small onPress={() => setAdding(true)} style={{ flex: 1 }} />
          <Button title={`Dijelovi (${c.total})`} icon="list" variant="secondary" small style={{ flex: 1 }}
            onPress={() => router.push({ pathname: '/category/[id]', params: { id: String(catId) } })} />
        </View>
        <Button title="Obriši kategoriju" icon="trash-outline" variant="danger" small onPress={remove} style={{ marginTop: 8 }} />
      </Card>

      <SectionTitle right={<Button title="Nova" icon="add" variant="ghost" small onPress={() => setNewAttr(true)} />}>Karakteristike kategorije</SectionTitle>
      {inherited.length ? (
        <View style={styles.inherited}>
          <Muted>Naslijeđeno: </Muted>
          {inherited.map((a) => <Tag key={a.id} label={`${a.name} ↑ ${a.source_category}`} />)}
        </View>
      ) : null}
      <SearchBar value={q} onChangeText={setQ} placeholder="Filtriraj karakteristike…" style={{ marginBottom: 8 }} />
      <Card style={{ paddingVertical: 4 }}>
        {allAttrs.filter((a) => !f || fold(a.name).includes(f)).map((a) => (
          <Checkbox key={a.id} label={`${a.name}${a.unit ? ` (${a.unit})` : ''}`} value={own.has(a.id)} onChange={(v) => toggle(a.id, v)}
            right={<Text style={styles.type}>{DATA_TYPES[a.data_type]}</Text>} />
        ))}
      </Card>
      <Muted>Promjene karakteristika spremaju se automatski.</Muted>

      <SelectModal
        visible={picker}
        title="Nadređena kategorija"
        options={tree.flat.filter((x) => !sub.has(x.id)).map((x) => ({ value: x.id, label: x.name, depth: x.depth }))}
        value={parentId}
        onSelect={(v) => { setParentId(v); setPicker(false); }}
        onClose={() => setPicker(false)}
        searchPlaceholder="Traži kategoriju…"
      />
      <FormModal
        visible={adding}
        title={`Nova podkategorija u „${c.name}”`}
        fields={[{ name: 'name', label: 'Naziv kategorije', required: true }]}
        onClose={() => setAdding(false)}
        onSubmit={async (d) => {
          const nid = await saveCategory({ name: d.name, parent_id: catId });
          bump();
          notify('Kategorija je dodana.');
          router.push({ pathname: '/admin/category/[id]', params: { id: String(nid) } });
        }}
      />
      <AttributeModal attribute={null} visible={newAttr} onClose={() => setNewAttr(false)}
        onSaved={async (nid) => { try { await setCategoryAttributes(catId, [...own, nid]); } catch (e) { showError(e); } bump(); }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  path: { color: colors.muted, fontSize: 13, marginBottom: 8 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  inherited: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 8 },
  type: { fontSize: 12, color: colors.muted },
});

/** Upozorenje prije brisanja kategorije: što se briše i koji su rizici. */
function deleteWarning(p: CategoryDeletePreview): string {
  if (!p.parts && !p.subcategories) return `Obrisati kategoriju „${p.name}”? Kategorija je prazna.`;
  const lines = [`Obrisati kategoriju „${p.name}”?`, '', 'Zajedno s njom TRAJNO se briše:'];
  if (p.subcategories) lines.push(`• ${p.subcategories} ${plural(p.subcategories, 'podkategorija', 'podkategorije', 'podkategorija')}`);
  if (p.parts) lines.push(`• ${fmtNum(p.parts)} ${partsWord(p.parts)}`);
  if (p.parts) {
    lines.push('', 'Rizici:');
    if (p.in_stock) lines.push(`• ${fmtNum(p.in_stock)} ${partsWord(p.in_stock)} još ima na zalihi (${fmtNum(p.quantity)} kom, vrijednost ${fmtMoney(p.value)}) – zaliha se otpisuje na 0`);
    if (p.on_web) lines.push(`• ${fmtNum(p.on_web)} ${partsWord(p.on_web)} nestaje s web stranice`);
    lines.push('• brišu se i slike, OE brojevi, vozila, karakteristike i veze tih dijelova');
    lines.push('• povijest zaliha ostaje (kao otpis)');
  }
  lines.push('', 'Ovo se NE MOŽE poništiti.');
  return lines.join('\n');
}
