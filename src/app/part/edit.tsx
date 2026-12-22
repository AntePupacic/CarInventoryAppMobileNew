import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormModal, SelectModal, Sheet } from '@/components/modals';
import { LocationField } from '@/components/LocationField';
import { PartImage } from '@/components/parts';
import { VehicleBrowser } from '@/components/VehicleBrowser';
import {
  Button, Card, Chip, colors, confirm, Empty, Field, Loading, Muted, notify, Segmented, SectionTitle, SelectField, showError,
} from '@/components/ui';
import { effectiveAttributes, getPart, listManufacturers, saveManufacturer, savePart } from '@/api';
import { pickImage } from '@/files';
import { DONOR_CATEGORY, partLocations, vehicleLabel } from '@/logic/labels';
import { compareHr } from '@/logic/text';
import { useApi, useCategoryTree, usePermissions, useStore } from '@/store';
import type { EffectiveAttribute, PartDetail } from '@/types';

/** Unos i uređivanje dijela: osnovni podaci, specifikacija kategorije, vozila, OE brojevi. */
export default function PartEditScreen() {
  const params = useLocalSearchParams<{ id?: string; copyOf?: string; categoryId?: string }>();
  const srcId = Number(params.id || params.copyOf) || null;
  const { isAdmin, canEdit } = usePermissions();
  // postojeći dio (ili dio koji se kopira) učitava se jednom, pri otvaranju obrasca
  const [loaded, setLoaded] = useState<PartDetail | null | undefined>(srcId ? undefined : null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (srcId) getPart(srcId).then(setLoaded, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, [srcId]);
  // novi dio (i kopiju) smije dodati djelatnik; postojeći dio uređuje samo administrator
  if (!canEdit || (params.id && !isAdmin)) {
    return <Empty>{canEdit ? 'Postojeće dijelove može uređivati samo administrator.' : 'Imate pravo samo na pregled.'}</Empty>;
  }
  if (error) return <Empty>{error}</Empty>;
  if (loaded === undefined) return <Loading text="Učitavam dio…" />;
  return <PartForm src={loaded} copyOf={params.copyOf} defaultCategoryId={Number(params.categoryId) || null} />;
}

/** redak lokacije u obrascu (količina je tekst dok se upisuje) */
type LocRow = { id?: number; location: string; quantity: string };

function PartForm({ src, copyOf, defaultCategoryId }: { src: PartDetail | null; copyOf?: string; defaultCategoryId: number | null }) {
  const params = { copyOf };
  const insets = useSafeAreaInsets();
  const tree = useCategoryTree();
  const bump = useStore((s) => s.bump);
  const { isAdmin } = usePermissions();

  // početni podaci (postojeći dio, kopija ili novi)
  const initial = useMemo(() => {
    const copy = !!params.copyOf;
    return {
      id: copy ? null : src?.id ?? null,
      name: src?.name ?? '',
      article_no: src ? (copy && src.article_no ? `${src.article_no} (kopija)` : src.article_no ?? '') : '',
      manufacturer_id: src?.manufacturer_id ?? null,
      category_id: src?.category_id ?? defaultCategoryId,
      ean: src?.ean ?? '',
      price: src ? String(src.price ?? '') : '',
      min_quantity: src ? String(src.min_quantity) : '0',
      // kopija zadržava lokacije, ali kreće bez zalihe
      locs: (src ? partLocations(src) : [{ id: 0, location: '', quantity: 0 }])
        .map((l): LocRow => ({ id: copy ? undefined : l.id || undefined, location: l.location, quantity: copy ? '0' : String(l.quantity) })),
      description: src?.description ?? '',
      image: copy ? null : src?.image ?? null,
      attrs: Object.fromEntries((src?.attributes || []).filter((a) => a.value !== null).map((a) => [String(a.id), String(a.value)])),
      vehicles: new Map<string, string>([
        ...(src?.models || []).map((m) => [`m${m.id}`, `${m.make_name} ${m.name} – svi motori`] as [string, string]),
        ...(src?.vehicles || []).map((v) => [`t${v.id}`, `${v.make_name} ${v.model_name} – ${vehicleLabel(v)}`] as [string, string]),
      ]),
      oe: (src?.oe_numbers || []).map((o) => ({ oe_number: o.oe_number, brand: o.brand || '' })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const isNew = !initial.id;

  const [form, setForm] = useState({
    name: initial.name, article_no: initial.article_no, ean: initial.ean, price: initial.price,
    min_quantity: initial.min_quantity, description: initial.description,
  });
  const [manufacturerId, setManufacturerId] = useState<number | null>(initial.manufacturer_id);
  const [categoryId, setCategoryId] = useState<number | null>(initial.category_id);
  const [image, setImage] = useState<string | null>(initial.image);
  const [attrs, setAttrs] = useState<Record<string, string>>(initial.attrs);
  const [vehicles, setVehicles] = useState(initial.vehicles);
  const [oe, setOe] = useState(initial.oe);
  const [locs, setLocs] = useState<LocRow[]>(initial.locs);
  const [picker, setPicker] = useState<'category' | 'manufacturer' | 'vehicle' | 'newMfr' | null>(null);
  const [attrPicker, setAttrPicker] = useState<EffectiveAttribute | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const manufacturers = useApi(listManufacturers, []).data ?? [];
  const effAttrsQ = useApi(() => effectiveAttributes(categoryId), [categoryId]);
  const effAttrs = effAttrsQ.data ?? [];
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const catPath = categoryId ? tree.path(categoryId).map((c) => c.name).join(' › ') : null;
  // vozilo za dijelove je uvijek jedan komad: količina je samo 1 (na stanju) ili 0 (prodano/rastavljeno)
  const isDonor = !!categoryId && tree.path(categoryId)[0]?.name === DONOR_CATEGORY;

  // vozilo ima jednu lokaciju; ostali dijelovi popis lokacija s količinama
  const loc: LocRow = locs[0] ?? { location: '', quantity: '0' };
  const oneLocation = isDonor && locs.length <= 1;
  const setLoc = (i: number, d: Partial<LocRow>) => setLocs((cur) => (cur.length ? cur.map((x, j) => (j === i ? { ...x, ...d } : x)) : [{ ...loc, ...d }]));
  const qtyOf = (l: LocRow) => parseInt(l.quantity, 10) || 0;
  const total = locs.reduce((n, l) => n + qtyOf(l), 0);
  const removeLoc = async (i: number) => {
    const n = qtyOf(locs[i]);
    if (n > 0 && !(await confirm(`Ukloniti lokaciju? S nje se otpisuje ${n} kom. Ako dijelove samo selite, koristite „Premjesti” na stranici dijela.`))) return;
    setLocs((cur) => cur.filter((_, j) => j !== i));
  };

  const choosePhoto = async (source: 'camera' | 'library') => {
    setUploading(true);
    try {
      const name = await pickImage(source);
      if (name) setImage(name);
    } catch (e) { showError(e); } finally { setUploading(false); }
  };

  const save = async () => {
    if (!form.name.trim()) return showError(new Error('Naziv je obavezan.'));
    if (!categoryId) return showError(new Error('Odaberite kategoriju.'));
    if (effAttrsQ.loading) return;
    if (isDonor && total > 1) return showError(new Error('Vozilo za dijelove je uvijek jedan komad – količina može biti samo 1 ili 0.'));
    setSaving(true);
    try {
      // spremaju se samo karakteristike koje vrijede za odabranu kategoriju
      const valid = new Set(effAttrs.map((a) => String(a.id)));
      const keys = [...vehicles.keys()];
      const savedId = await savePart({
        ...form,
        id: initial.id,
        category_id: categoryId,
        manufacturer_id: manufacturerId,
        image,
        // zaliha se šalje samo ako je mijenjana, da ne prepiše ulaz ili izlaz koji je netko u međuvremenu upisao
        locations: isNew || JSON.stringify(locs) !== JSON.stringify(initial.locs)
          ? locs.map((l) => ({ id: l.id, location: l.location.trim(), quantity: qtyOf(l) })) : undefined,
        attributes: Object.fromEntries(Object.entries(attrs).filter(([k]) => valid.has(k))),
        vehicles: keys.filter((k) => k[0] === 't').map((k) => Number(k.slice(1))),
        models: keys.filter((k) => k[0] === 'm').map((k) => Number(k.slice(1))),
        oe_numbers: oe,
      });
      bump();
      notify(isNew ? 'Dio je dodan.' : 'Promjene su spremljene.');
      if (isNew) router.replace({ pathname: '/part/[id]', params: { id: String(savedId) } });
      else router.back();
    } catch (e) {
      showError(e);
      setSaving(false);
    }
  };

  const attrInput = (a: EffectiveAttribute) => {
    const v = attrs[a.id] ?? '';
    const label = `${a.name}${a.unit ? ` (${a.unit})` : ''}`;
    const setV = (val: string) => setAttrs((cur) => ({ ...cur, [a.id]: val }));
    const inherited = a.depth > 0 ? <Text style={styles.inh}>↑ {a.source_category}</Text> : null;
    if (a.data_type === 'bool') {
      return (
        <View key={a.id} style={{ marginBottom: 6 }}>
          <Text style={styles.attrLabel}>{label} {inherited}</Text>
          <Segmented options={[{ value: '', label: '—' }, { value: '1', label: 'Da' }, { value: '0', label: 'Ne' }]} value={v} onChange={setV} />
        </View>
      );
    }
    if (a.data_type === 'select') {
      return (
        <View key={a.id}>
          <Text style={styles.attrLabel}>{label} {inherited}</Text>
          <SelectField value={v || null} placeholder="—" onPress={() => setAttrPicker(a)} onClear={() => setV('')} />
        </View>
      );
    }
    return (
      <View key={a.id}>
        <Text style={styles.attrLabel}>{label} {inherited}</Text>
        <Field value={v} onChangeText={setV} keyboardType={a.data_type === 'number' ? 'decimal-pad' : 'default'} />
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: isNew ? (params.copyOf ? 'Kopija dijela' : 'Novi dio') : 'Uredi dio' }} />
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Card>
          <View style={styles.imageRow}>
            <PartImage image={image} size={96} />
            <View style={{ flex: 1, gap: 8 }}>
              <Button title="Fotografiraj" icon="camera-outline" variant="secondary" small onPress={() => choosePhoto('camera')} />
              <Button title="Iz galerije" icon="images-outline" variant="secondary" small onPress={() => choosePhoto('library')} />
              {uploading ? <Muted>Šaljem sliku na poslužitelj…</Muted> : null}
              {image ? <Button title="Ukloni sliku" variant="ghost" small onPress={() => setImage(null)} /> : null}
            </View>
          </View>
        </Card>

        <SectionTitle>Osnovni podaci</SectionTitle>
        <Card>
          <Field label="Naziv" required value={form.name} onChangeText={set('name')} placeholder="npr. Kočione pločice, prednje" />
          <Field label="Kataloški broj" value={form.article_no} onChangeText={set('article_no')} placeholder="npr. 0 986 494 721" autoCapitalize="characters" />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <SelectField label="Proizvođač" value={manufacturers.find((m) => m.id === manufacturerId)?.name} placeholder="— bez proizvođača —"
                onPress={() => setPicker('manufacturer')} onClear={() => setManufacturerId(null)} />
            </View>
            {isAdmin ? (
              <Pressable onPress={() => setPicker('newMfr')} style={styles.plus} accessibilityLabel="Novi proizvođač">
                <Ionicons name="add" size={24} color={colors.navy} />
              </Pressable>
            ) : null}
          </View>
          <SelectField label="Kategorija" required value={catPath} placeholder="— odaberi kategoriju —" onPress={() => setPicker('category')} />
          <Field label="EAN / barkod" value={form.ean} onChangeText={set('ean')} keyboardType="number-pad" />
          <View style={styles.two}>
            <View style={{ flex: 1 }}><Field label="Cijena (EUR)" value={form.price} onChangeText={set('price')} keyboardType="decimal-pad" /></View>
            {oneLocation ? (
              <View style={{ flex: 1 }}><LocationField label="Lokacija" value={loc.location} onChange={(v) => setLoc(0, { location: v })} /></View>
            ) : (
              <View style={{ flex: 1 }}><Field label="Min. zaliha" value={form.min_quantity} onChangeText={set('min_quantity')} keyboardType="number-pad" selectTextOnFocus /></View>
            )}
          </View>
          {oneLocation ? (
            <View style={{ marginBottom: 12 }}>
              <Text style={styles.attrLabel}>Količina (vozilo je uvijek 1 komad)</Text>
              <Segmented options={[{ value: '1', label: 'Na stanju (1)' }, { value: '0', label: 'Prodano / rastavljeno (0)' }]}
                value={qtyOf(loc) >= 1 ? '1' : '0'} onChange={(v) => setLoc(0, { quantity: v })} />
            </View>
          ) : (
            <View style={{ marginBottom: 12 }}>
              <Text style={styles.attrLabel}>Količina po lokaciji (ukupno {total} kom)</Text>
              {locs.map((l, i) => (
                <View key={l.id ?? `n${i}`} style={styles.locRow}>
                  <View style={{ flex: 2 }}><LocationField value={l.location} onChange={(v) => setLoc(i, { location: v })} /></View>
                  <View style={{ flex: 1 }}><Field value={l.quantity} onChangeText={(v) => setLoc(i, { quantity: v })} keyboardType="number-pad" selectTextOnFocus accessibilityLabel="Količina na lokaciji" /></View>
                  {locs.length > 1 ? (
                    <Pressable onPress={() => removeLoc(i)} hitSlop={8} style={{ marginBottom: 12 }} accessibilityLabel="Ukloni lokaciju">
                      <Ionicons name="close-circle-outline" size={24} color={colors.muted} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
              <Button title="Dodaj lokaciju" icon="add" variant="ghost" small onPress={() => setLocs((cur) => [...cur, { location: '', quantity: '0' }])} />
            </View>
          )}
          <Field label="Opis" value={form.description} onChangeText={set('description')} multiline />
        </Card>

        <SectionTitle>Specifikacija</SectionTitle>
        <Card>
          {!categoryId ? <Muted>Odaberite kategoriju za prikaz specifikacije.</Muted>
            : effAttrs.length ? effAttrs.map(attrInput)
              : <Muted>Kategorija nema karakteristika. Možete ih dodati u Kategorije.</Muted>}
        </Card>

        <SectionTitle right={<Button title="Dodaj vozilo" icon="add" variant="ghost" small onPress={() => setPicker('vehicle')} />}>
          Odgovara za vozila{vehicles.size ? ` (${vehicles.size})` : ''}
        </SectionTitle>
        <Card>
          {vehicles.size ? (
            <View style={styles.chips}>
              {[...vehicles.entries()].sort((a, b) => compareHr(a[1], b[1])).map(([key, label]) => (
                <Chip key={key} label={label} tone={key[0] === 'm' ? 'blue' : 'gray'}
                  onRemove={() => setVehicles((cur) => { const n = new Map(cur); n.delete(key); return n; })} />
              ))}
            </View>
          ) : <Muted>Nije odabrano nijedno vozilo. Ako dio odgovara za sve motore modela, odaberite „Cijeli model”.</Muted>}
        </Card>

        <SectionTitle right={<Button title="Dodaj OE broj" icon="add" variant="ghost" small onPress={() => setOe((cur) => [...cur, { oe_number: '', brand: '' }])} />}>
          OE / originalni brojevi
        </SectionTitle>
        <Card>
          {oe.length ? oe.map((o, i) => (
            <View key={i} style={styles.oeRow}>
              <TextInput value={o.oe_number} placeholder="OE broj" placeholderTextColor={colors.muted} autoCapitalize="characters"
                onChangeText={(v) => setOe((cur) => cur.map((x, j) => (j === i ? { ...x, oe_number: v } : x)))} style={[styles.oeInput, { flex: 2 }]} />
              <TextInput value={o.brand} placeholder="Marka" placeholderTextColor={colors.muted}
                onChangeText={(v) => setOe((cur) => cur.map((x, j) => (j === i ? { ...x, brand: v } : x)))} style={[styles.oeInput, { flex: 1 }]} />
              <Pressable onPress={() => setOe((cur) => cur.filter((_, j) => j !== i))} hitSlop={8} accessibilityLabel="Ukloni OE broj">
                <Ionicons name="close-circle-outline" size={24} color={colors.muted} />
              </Pressable>
            </View>
          )) : <Muted>Nema OE brojeva.</Muted>}
        </Card>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 10 }]}>
        <Button title="Odustani" variant="secondary" onPress={() => router.back()} style={{ flex: 1 }} />
        <Button title={saving ? 'Spremam…' : isNew ? 'Spremi dio' : 'Spremi promjene'} onPress={save} disabled={saving || uploading} style={{ flex: 2 }} />
      </View>

      <SelectModal
        visible={picker === 'category'}
        title="Kategorija"
        options={tree.flat.map((c) => ({ value: c.id, label: c.name, depth: c.depth, subtitle: tree.path(c.parent_id).map((x) => x.name).join(' › ') || null }))}
        value={categoryId}
        onSelect={(v) => { setCategoryId(v); setPicker(null); }}
        onClose={() => setPicker(null)}
        searchPlaceholder="Traži kategoriju…"
      />
      <SelectModal
        visible={picker === 'manufacturer'}
        title="Proizvođač"
        options={manufacturers.map((m) => ({ value: m.id, label: m.name, subtitle: m.country }))}
        value={manufacturerId}
        onSelect={(v) => { setManufacturerId(v); setPicker(null); }}
        onClose={() => setPicker(null)}
      />
      <SelectModal
        visible={!!attrPicker}
        title={attrPicker?.name || ''}
        options={(attrPicker ? [...attrPicker.options, ...(attrs[attrPicker.id] && !attrPicker.options.includes(attrs[attrPicker.id]) ? [attrs[attrPicker.id]] : [])] : [])
          .map((o) => ({ value: o, label: o }))}
        value={attrPicker ? attrs[attrPicker.id] : null}
        onSelect={(v) => { if (attrPicker) setAttrs((cur) => ({ ...cur, [attrPicker.id]: v })); setAttrPicker(null); }}
        onClose={() => setAttrPicker(null)}
      />
      <FormModal
        visible={picker === 'newMfr'}
        title="Novi proizvođač"
        fields={[{ name: 'name', label: 'Naziv', required: true }, { name: 'country', label: 'Zemlja' }]}
        onClose={() => setPicker(null)}
        onSubmit={async (d) => {
          const nid = await saveManufacturer({ name: d.name, country: d.country });
          bump();
          setManufacturerId(nid);
        }}
      />
      <Sheet visible={picker === 'vehicle'} title="Dodaj vozilo" onClose={() => setPicker(null)}>
        <VehicleBrowser
          mode="editor"
          onPick={(p) => {
            if (p.kind === 'model') {
              setVehicles((cur) => new Map(cur).set(`m${p.model.id}`, `${p.make.name} ${p.model.name} – svi motori`));
            } else if (p.kind === 'type') {
              setVehicles((cur) => new Map(cur).set(`t${p.type.id}`, `${p.make.name} ${p.model.name} – ${vehicleLabel(p.type)}`));
            }
            setPicker(null);
          }}
        />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  imageRow: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  plus: {
    width: 46, height: 46, borderRadius: 10, backgroundColor: colors.graySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 12,
  },
  two: { flexDirection: 'row', gap: 10 },
  attrLabel: { fontSize: 12, fontWeight: '700', color: colors.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  inh: { color: colors.blue, textTransform: 'none', fontWeight: '500' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  oeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  oeInput: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, fontSize: 15, color: colors.text },
  footer: { flexDirection: 'row', gap: 10, padding: 12, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});
