import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { HeaderMenu } from '@/components/HeaderMenu';
import { LocationField } from '@/components/LocationField';
import { SelectModal, Sheet } from '@/components/modals';
import { PartImage, RelatedRow } from '@/components/parts';
import {
  Button, Card, colors, confirm, Empty, Field, KV, Loading, Muted, notify, SearchBar, SectionTitle, SelectField, showError, StockBadge, Tag,
} from '@/components/ui';
import { addHarvestedPart, ApiError, getDonorVehicle, removeHarvestedPart, searchParts } from '@/api';
import { DONOR_CATEGORY, formatAttrValue } from '@/logic/labels';
import { fmtMoney, fmtNum, partsWord } from '@/logic/text';
import { useApi, useCategoryTree, useDebounced, usePermissions, useStore } from '@/store';
import type { DonorVehicleDetail } from '@/types';

/** Vozilo za dijelove: podaci o vozilu i dijelovi koji su s njega skinuti. */
export default function DonorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const donorId = Number(id);
  const bump = useStore((s) => s.bump);
  const { isAdmin, canEdit } = usePermissions();
  const [dialog, setDialog] = useState<'new' | 'link' | null>(null);
  const { data, error, reload } = useApi(() => getDonorVehicle(donorId), [donorId]);
  const d: DonorVehicleDetail | undefined = data?.id === donorId ? data : undefined;

  if (error && (!d || (error instanceof ApiError && error.status === 404))) {
    return (
      <View style={{ padding: 16 }}>
        <Empty>{error instanceof ApiError && error.status === 404 ? 'Vozilo nije pronađeno (možda je obrisano).' : error.message}</Empty>
        <Button title="Pokušaj ponovno" variant="secondary" onPress={reload} />
      </View>
    );
  }
  if (!d) return <Loading text="Učitavam vozilo…" />;

  const vehicle = d.vehicles[0]
    ? `${d.vehicles[0].make_name} ${d.vehicles[0].model_name} ${d.vehicles[0].name}`
    : d.models[0] ? `${d.models[0].make_name} ${d.models[0].name} (svi motori)` : '—';
  const s = d.harvested_summary;
  const openPart = (pid: number) => router.push({ pathname: '/part/[id]', params: { id: String(pid) } });

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: vehicle,
          headerRight: () => (
            <HeaderMenu items={[
              { label: 'Zaliha i povijest (kao dio)', icon: 'cube-outline', onPress: () => openPart(d.id) },
              ...(isAdmin ? [{ label: 'Uredi', icon: 'create-outline' as const, onPress: () => router.push({ pathname: '/part/edit', params: { id: String(d.id) } }) }] : []),
            ]} />
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 40 }}>
        <Card>
          <View style={st.head}>
            <PartImage image={d.image} size={88} />
            <View style={{ flex: 1 }}>
              <Text style={st.vehicle}>{vehicle}</Text>
              <Text style={st.name}>{d.name}</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
                <Text style={st.price}>{fmtMoney(d.price)}</Text>
                <StockBadge quantity={d.quantity} min={0} />
              </View>
            </View>
          </View>
          {d.location ? <Text style={st.meta}>📍 {d.location}</Text> : null}
          {d.description ? <Text style={st.desc}>{d.description}</Text> : null}
        </Card>

        <Card>
          {d.attributes.filter((a) => a.value !== null).map((a) => <KV key={a.id} k={a.name} v={formatAttrValue(a)} />)}
          {!d.attributes.some((a) => a.value !== null) ? <Muted>Nema upisanih podataka o vozilu.</Muted> : null}
        </Card>

        <SectionTitle right={<Text style={st.meta}>{s.parts} {partsWord(s.parts)} · na zalihi {fmtNum(s.in_stock)} · {fmtMoney(s.value)}</Text>}>
          Skinuti dijelovi
        </SectionTitle>
        {canEdit ? (
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
            <Button title="Novi dio" icon="add" variant="green" small style={{ flex: 1 }} onPress={() => setDialog('new')} />
            <Button title="Poveži postojeći" icon="link-outline" variant="secondary" small style={{ flex: 1 }} onPress={() => setDialog('link')} />
          </View>
        ) : null}
        {d.harvested.length ? d.harvested.map((h) => (
          <RelatedRow key={h.relation_id}
            p={{ ...h, part_id: h.id, min_quantity: 0 }}
            tag={<Tag label={h.category_name || 'Dio'} tone="blue" />}
            note={h.location ? `📍 ${h.location}` : null}
            onPress={() => openPart(h.id)}
            onRemove={isAdmin ? async () => {
              if (!(await confirm(`Ukloniti „${h.name}” s ovog vozila? Dio ostaje u inventaru, briše se samo veza.`, 'Ukloni'))) return;
              try { await removeHarvestedPart(d.id, h.id); bump(); } catch (e) { showError(e); }
            } : undefined} />
        )) : <Muted>S ovog vozila još nije skinut nijedan dio. Dodajte ga gumbom „Novi dio” – dobit će ovo vozilo i stanje „Rabljeno”.</Muted>}
      </ScrollView>

      <NewPartSheet donorId={d.id} visible={dialog === 'new'} onClose={() => setDialog(null)} onDone={bump} />
      <LinkPartSheet donorId={d.id} exclude={new Set([d.id, ...d.harvested.map((h) => h.id)])}
        visible={dialog === 'link'} onClose={() => setDialog(null)} onDone={bump} />
    </View>
  );
}

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')));

/** Novi dio skinut s vozila (vozila donora, "Rabljeno" i veza dodaju se na poslužitelju). */
function NewPartSheet({ donorId, visible, onClose, onDone }: { donorId: number; visible: boolean; onClose: () => void; onDone: () => void }) {
  const tree = useCategoryTree();
  const empty = { name: '', categoryId: null as number | null, article_no: '', price: '', quantity: '1', location: '' };
  const [f, setF] = useState(empty);
  const [catOpen, setCatOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const close = () => { setF(empty); onClose(); };
  // dio ne može biti u kategoriji samih vozila
  const categories = tree.flat.filter((c) => tree.path(c.id)[0]?.name !== DONOR_CATEGORY);

  const save = async () => {
    setBusy(true);
    try {
      await addHarvestedPart(donorId, {
        name: f.name.trim(), category_id: f.categoryId ?? undefined, article_no: f.article_no.trim() || undefined,
        price: num(f.price), quantity: num(f.quantity), location: f.location.trim() || undefined,
      });
      notify('Dio je dodan.');
      onDone();
      close();
    } catch (e) { showError(e); } finally { setBusy(false); }
  };

  return (
    <Sheet visible={visible} title="Dio skinut s vozila" onClose={close}
      footer={<Button title={busy ? 'Spremam…' : 'Spremi dio'} onPress={save} disabled={busy || !f.name.trim() || !f.categoryId} />}>
      <ScrollView contentContainerStyle={{ padding: 12 }} keyboardShouldPersistTaps="handled">
        <Field label="Naziv" required value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="npr. Alternator" autoFocus />
        <SelectField label="Kategorija" required value={f.categoryId ? tree.path(f.categoryId).map((c) => c.name).join(' › ') : null}
          onPress={() => setCatOpen(true)} />
        <Field label="Kataloški / OE broj" value={f.article_no} onChangeText={(v) => setF({ ...f, article_no: v })} autoCapitalize="characters" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Cijena (€)" value={f.price} onChangeText={(v) => setF({ ...f, price: v })} keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Količina" value={f.quantity} onChangeText={(v) => setF({ ...f, quantity: v })} keyboardType="number-pad" /></View>
        </View>
        <LocationField label="Lokacija" value={f.location} onChange={(v) => setF({ ...f, location: v })} />
        <Muted>Dio automatski dobiva vozilo ovog auta i stanje „Rabljeno”. Ostale podatke i fotografiju možete dodati u uređivanju dijela.</Muted>
      </ScrollView>
      <SelectModal
        visible={catOpen}
        title="Kategorija"
        options={categories.map((c) => ({ value: c.id, label: c.name, depth: c.depth, subtitle: tree.path(c.parent_id).map((x) => x.name).join(' › ') || null }))}
        value={f.categoryId}
        onSelect={(v) => { setF({ ...f, categoryId: v }); setCatOpen(false); }}
        onClose={() => setCatOpen(false)}
        searchPlaceholder="Traži kategoriju…"
      />
    </Sheet>
  );
}

/** Veže postojeći dio iz inventara uz vozilo. */
function LinkPartSheet({ donorId, exclude, visible, onClose, onDone }: {
  donorId: number; exclude: Set<number>; visible: boolean; onClose: () => void; onDone: () => void;
}) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim(), 300);
  const rows = useApi(visible && dq.length >= 2 ? () => searchParts({ q: dq, limit: 30 }) : null, [dq, visible]).data?.rows ?? [];
  const close = () => { setQ(''); onClose(); };
  return (
    <Sheet visible={visible} title="Poveži postojeći dio" onClose={close}>
      <SearchBar value={q} onChangeText={setQ} placeholder="Potraži dio (naziv, broj, OE)…" autoFocus style={{ margin: 12 }} />
      <FlatList
        data={dq.length >= 2 ? rows.filter((r) => !exclude.has(r.id)) : []}
        keyExtractor={(r) => String(r.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 40 }}
        ListEmptyComponent={<Empty>{dq.length >= 2 ? 'Nema rezultata.' : 'Upišite barem 2 znaka.'}</Empty>}
        renderItem={({ item: r }) => (
          <Pressable style={({ pressed }) => [st.result, pressed && { opacity: 0.8 }]}
            onPress={async () => {
              try {
                await addHarvestedPart(donorId, { partId: r.id });
                notify('Dio je povezan s vozilom.');
                onDone();
                close();
              } catch (e) { showError(e); }
            }}>
            <Text style={st.resultTitle}><Text style={{ fontWeight: '800', color: colors.navy }}>{r.manufacturer_name || ''}</Text> {r.article_no || ''} – {r.name}</Text>
            <Text style={st.meta}>{r.category_name} · {fmtNum(r.quantity)} kom</Text>
          </Pressable>
        )}
      />
    </Sheet>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  vehicle: { fontSize: 18, fontWeight: '800', color: colors.navy },
  name: { fontSize: 13, color: colors.muted, marginTop: 2 },
  price: { fontSize: 17, fontWeight: '800', color: colors.text },
  meta: { fontSize: 12, color: colors.muted, marginTop: 6 },
  desc: { fontSize: 14, color: colors.text, marginTop: 8 },
  result: { backgroundColor: colors.card, borderRadius: 10, padding: 12, marginBottom: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  resultTitle: { fontSize: 14, color: colors.text },
});
