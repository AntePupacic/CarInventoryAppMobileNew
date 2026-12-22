import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { HeaderMenu } from '@/components/HeaderMenu';
import { SelectModal, Sheet } from '@/components/modals';
import { PartImage, RelatedRow } from '@/components/parts';
import { StockCountModal, StockMoveModal, StockTransferModal } from '@/components/StockDialogs';
import {
  Button, Card, colors, confirm, Empty, KV, Label, Loading, Muted, notify, SearchBar, SectionTitle, showError, StockBadge, Tag,
} from '@/components/ui';
import { addRelation, ApiError, deletePart, deleteRelation, getPart, searchParts } from '@/api';
import { DONOR_CATEGORY, formatAttrValue, locationLabel, MOVEMENT_TYPES, movementLocation, partLocations, partTitle, RELATION_TYPES, vehicleLabel, yearsLabel } from '@/logic/labels';
import { fmtDateTime, fmtDelta, fmtMoney, fmtNum } from '@/logic/text';
import { useApi, useDebounced, usePermissions, useStore } from '@/store';
import type { PartDetail, PartVehicle, RelationType } from '@/types';

type Tab = 'attrs' | 'vehicles' | 'oe' | 'rel' | 'stock';

export default function PartScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const partId = Number(id);
  const bump = useStore((s) => s.bump);
  const { isAdmin, canEdit } = usePermissions();
  const [tab, setTab] = useState<Tab>('attrs');
  const [dialog, setDialog] = useState<'in' | 'out' | 'count' | 'transfer' | 'relation' | null>(null);

  const { data, error, reload } = useApi(() => getPart(partId), [partId]);
  const p: PartDetail | undefined = data?.id === partId ? data : undefined;

  if (error && (!p || (error instanceof ApiError && error.status === 404))) {
    return (
      <View style={{ padding: 16 }}>
        <Empty>{error instanceof ApiError && error.status === 404 ? 'Dio nije pronađen (možda je obrisan).' : error.message}</Empty>
        <Button title="Pokušaj ponovno" variant="secondary" onPress={reload} />
      </View>
    );
  }
  if (!p) return <Loading text="Učitavam dio…" />;

  // automatske OE veze ne prikazujemo ako je dio već ručno povezan
  const linked = new Set(p.relations.map((r) => r.part_id));
  const sameOe = p.same_oe.filter((r) => !linked.has(r.part_id));
  const tabs: { key: Tab; label: string }[] = [
    { key: 'attrs', label: 'Specifikacija' },
    { key: 'vehicles', label: `Vozila (${p.vehicles.length + p.models.length})` },
    { key: 'oe', label: `OE brojevi (${p.oe_numbers.length})` },
    { key: 'rel', label: `Povezani (${p.relations.length + sameOe.length})` },
    { key: 'stock', label: 'Povijest zalihe' },
  ];
  const isDonor = p.category_path[0]?.name === DONOR_CATEGORY;
  const locations = partLocations(p);
  const openPart = (pid: number) => router.push({ pathname: '/part/[id]', params: { id: String(pid) } });

  const remove = async () => {
    if (!(await confirm(`Obrisati dio „${p.name}” (${p.article_no || 'bez broja'})? Brišu se i sve njegove veze i vozila; povijest zalihe ostaje sačuvana.`))) return;
    try {
      await deletePart(p.id);
      router.back();
      bump();
      notify('Dio je obrisan.');
    } catch (e) { showError(e); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: partTitle(p) || p.name,
          headerRight: () => (
            <HeaderMenu items={[
              ...(isDonor
                ? [{ label: 'Skinuti dijelovi', icon: 'car-sport-outline' as const, onPress: () => router.push({ pathname: '/donors/[id]', params: { id: String(p.id) } }) }]
                : []),
              // uređivanje i brisanje – samo administrator; duplikat (novi dio) smije i djelatnik
              ...(isAdmin ? [
                { label: 'Uredi', icon: 'create-outline' as const, onPress: () => router.push({ pathname: '/part/edit', params: { id: String(p.id) } }) },
              ] : []),
              ...(canEdit ? [{ label: 'Dupliciraj', icon: 'copy-outline' as const, onPress: () => router.push({ pathname: '/part/edit', params: { copyOf: String(p.id) } }) }] : []),
              ...(isAdmin ? [{ label: 'Obriši', icon: 'trash-outline' as const, onPress: remove, destructive: true }] : []),
            ]} />
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 40 }}>
        <Card>
          <View style={styles.head}>
            <PartImage image={p.image} size={96} />
            <View style={{ flex: 1 }}>
              <Text style={styles.path} numberOfLines={2}>{p.category_path.map((c) => c.name).join(' › ')}</Text>
              <Text style={styles.title}><Text style={styles.mfr}>{p.manufacturer_name || ''}</Text> {p.article_no || ''}</Text>
              <Text style={styles.name}>{p.name}</Text>
            </View>
          </View>
          <View style={styles.facts}>
            <Fact label="Cijena" value={fmtMoney(p.price)} />
            <View style={styles.fact}><Text style={styles.factLabel}>Zaliha</Text><StockBadge quantity={p.quantity} min={p.min_quantity} /></View>
            <Fact label="Min. zaliha" value={fmtNum(p.min_quantity)} />
            {locations.length > 1 ? null : <Fact label="Lokacija" value={p.location || '—'} />}
            <Fact label="EAN" value={p.ean || '—'} />
          </View>
          {locations.length > 1 ? (
            <View style={{ marginTop: 10 }}>
              <Label>Količina po lokaciji</Label>
              {locations.map((l) => <KV key={l.id} k={locationLabel(l.location)} v={`${fmtNum(l.quantity)} kom`} />)}
            </View>
          ) : null}
          {p.description ? <Text style={styles.desc}>{p.description}</Text> : null}
          {canEdit ? (
            <View style={styles.actions}>
              <Button title="Ulaz" icon="add" variant="green" small onPress={() => setDialog('in')} disabled={isDonor && p.quantity >= 1} style={{ flex: 1 }} />
              <Button title="Izlaz" icon="remove" variant="orange" small onPress={() => setDialog('out')} disabled={p.quantity <= 0} style={{ flex: 1 }} />
              <Button title="Inventura" icon="clipboard-outline" variant="secondary" small onPress={() => setDialog('count')} style={{ flex: 1.3 }} />
            </View>
          ) : null}
          {canEdit && p.quantity > 0 ? (
            <Button title="Premjesti na drugu lokaciju" icon="swap-horizontal" variant="secondary" small onPress={() => setDialog('transfer')} style={{ marginTop: 8 }} />
          ) : null}
        </Card>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {tabs.map((t) => (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={[styles.tab, tab === t.key && styles.tabActive]}>
              <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {tab === 'attrs' ? (
          <Card>
            {p.attributes.length ? p.attributes.map((a) => (
              <KV key={a.id} k={`${a.name}${a.orphan ? ' (izvan kategorije)' : ''}`} v={formatAttrValue(a)} missing={a.value === null} />
            )) : <Muted>Kategorija nema definiranih karakteristika. Dodajete ih u Kategorije.</Muted>}
          </Card>
        ) : null}

        {tab === 'vehicles' ? <VehiclesTab p={p} /> : null}

        {tab === 'oe' ? (
          <Card>
            {p.oe_numbers.length ? p.oe_numbers.map((o) => (
              <KV key={o.id} k={o.brand || '—'} v={<Text selectable style={styles.mono}>{o.oe_number}</Text>} />
            )) : <Muted>Nema unesenih OE (originalnih) brojeva.</Muted>}
          </Card>
        ) : null}

        {tab === 'rel' ? (
          <View>
            {isAdmin ? <Button title="Poveži dio" icon="link-outline" variant="secondary" small onPress={() => setDialog('relation')} style={{ marginBottom: 10 }} /> : null}
            {!p.relations.length && !sameOe.length ? (
              <Muted>Nema povezanih dijelova. Povežite zamjenske dijelove, dijelove kompleta ili dodatne dijelove.</Muted>
            ) : null}
            {p.relations.map((r) => {
              const t = RELATION_TYPES[r.relation_type];
              return (
                <RelatedRow key={`r${r.id}`} p={r} note={r.note} tag={<Tag label={t[r.dir]} tone={t.tone} />} onPress={() => openPart(r.part_id)}
                  onRemove={isAdmin ? async () => {
                    if (!(await confirm('Ukloniti ovu vezu između dijelova?', 'Ukloni'))) return;
                    try { await deleteRelation(r.id); bump(); } catch (e) { showError(e); }
                  } : undefined} />
              );
            })}
            {sameOe.length ? (
              <>
                <SectionTitle>Isti OE broj (automatski)</SectionTitle>
                {sameOe.map((r) => (
                  <RelatedRow key={`o${r.part_id}`} p={r} note={`Zajednički OE broj: ${r.oe_number}`} tag={<Tag label="Isti OE broj" tone="gray" />}
                    onPress={() => openPart(r.part_id)} />
                ))}
              </>
            ) : null}
          </View>
        ) : null}

        {tab === 'stock' ? (
          <View>
            {p.movements.length ? (
              <Button title="Otvori u povijesti zaliha (filteri, Excel)" icon="time-outline" variant="secondary" small style={{ marginBottom: 10 }}
                onPress={() => router.push({ pathname: '/stock', params: { partId: String(p.id) } })} />
            ) : null}
            {p.movements.length ? p.movements.map((m) => (
              <Card key={m.id} style={{ padding: 12, marginBottom: 8 }}>
                <View style={styles.mvRow}>
                  <Tag label={MOVEMENT_TYPES[m.type]?.label || m.type} tone={MOVEMENT_TYPES[m.type]?.tone || 'gray'} />
                  <Text style={[styles.delta, { color: m.delta > 0 ? colors.green : m.delta < 0 ? colors.orange : colors.text }]}>{m.type === 'transfer' ? `${fmtNum(m.moved_qty ?? 0)} kom` : fmtDelta(m.delta)}</Text>
                </View>
                {movementLocation(m) ? <Text style={styles.mvMeta}>📍 {movementLocation(m)}</Text> : null}
                <Text style={styles.mvMeta}>
                  {fmtDateTime(m.created_at)}{m.qty_after !== null ? ` · stanje ${fmtNum(m.qty_after)}` : ''}{m.username ? ` · ${m.username}` : ''}
                </Text>
                {m.note ? <Text style={styles.mvNote}>{m.note}</Text> : null}
              </Card>
            )) : <Muted>Nema zabilježenih promjena zalihe.</Muted>}
          </View>
        ) : null}
      </ScrollView>

      <StockMoveModal part={p} sign={1} visible={dialog === 'in'} onClose={() => setDialog(null)} onDone={bump} />
      <StockMoveModal part={p} sign={-1} visible={dialog === 'out'} onClose={() => setDialog(null)} onDone={bump} />
      <StockCountModal part={p} visible={dialog === 'count'} onClose={() => setDialog(null)} onDone={bump} />
      <StockTransferModal part={p} visible={dialog === 'transfer'} onClose={() => setDialog(null)} onDone={bump} />
      <RelationSheet partId={p.id} visible={dialog === 'relation'} onClose={() => setDialog(null)} onAdded={bump} />
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} selectable>{value}</Text>
    </View>
  );
}

function VehiclesTab({ p }: { p: PartDetail }) {
  if (!p.vehicles.length && !p.models.length) return <Card><Muted>Dio nije povezan ni s jednim vozilom.</Muted></Card>;
  const groups = new Map<string, Map<string, PartVehicle[]>>();
  for (const v of p.vehicles) {
    if (!groups.has(v.make_name)) groups.set(v.make_name, new Map());
    const models = groups.get(v.make_name)!;
    if (!models.has(v.model_name)) models.set(v.model_name, []);
    models.get(v.model_name)!.push(v);
  }
  return (
    <View>
      {p.models.length ? (
        <Card>
          <Label>Cijeli modeli (svi motori)</Label>
          {p.models.map((m) => (
            <View key={m.id} style={styles.vehRow}>
              <Text style={styles.vehModel}>{m.make_name} {m.name}</Text>
              <Text style={styles.vehSub}>{yearsLabel(m.year_from, m.year_to)}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {[...groups.entries()].map(([make, models]) => (
        <Card key={make}>
          <Label>{make}</Label>
          {[...models.entries()].map(([model, types]) => (
            <View key={model} style={{ marginBottom: 6 }}>
              <Text style={styles.vehModel}>{model}</Text>
              {types.map((t) => (
                <View key={t.id} style={styles.vehRow}>
                  <Text style={styles.vehType}>{vehicleLabel(t)}</Text>
                  <Text style={styles.vehSub}>{[t.engine_code, t.fuel, t.ccm ? `${t.ccm} ccm` : ''].filter(Boolean).join(' · ')}</Text>
                </View>
              ))}
            </View>
          ))}
        </Card>
      ))}
    </View>
  );
}

/** Povezivanje dijela s drugim dijelom (zamjenski, komplet, dodatni, zamijenjen novim). */
function RelationSheet({ partId, visible, onClose, onAdded }: { partId: number; visible: boolean; onClose: () => void; onAdded: () => void }) {
  const [type, setType] = useState<RelationType>('alternative');
  const [note, setNote] = useState('');
  const [q, setQ] = useState('');
  const [typePicker, setTypePicker] = useState(false);
  const dq = useDebounced(q.trim(), 300);
  const results = useApi(dq.length >= 2 ? () => searchParts({ q: dq, limit: 30, excludeId: partId }) : null, [dq, partId]).data?.rows ?? [];
  const close = () => { setQ(''); setNote(''); onClose(); };
  return (
    <Sheet visible={visible} title="Poveži dio" onClose={close}>
      <View style={{ padding: 12, gap: 8 }}>
        <Pressable onPress={() => setTypePicker(true)} style={styles.typeBtn}>
          <Text style={styles.typeLabel}>Vrsta veze</Text>
          <Text style={styles.typeValue}>{RELATION_TYPES[type].out} ▾</Text>
        </Pressable>
        <TextInput value={note} onChangeText={setNote} placeholder="Napomena (opcionalno)" placeholderTextColor={colors.muted} style={styles.noteInput} />
        <SearchBar value={q} onChangeText={setQ} placeholder="Potraži dio (naziv, broj, OE)…" autoFocus />
      </View>
      <FlatList
        data={dq.length >= 2 ? results : []}
        keyExtractor={(r) => String(r.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 40 }}
        ListEmptyComponent={dq.length >= 2 ? <Empty>Nema rezultata.</Empty> : <Empty>Upišite barem 2 znaka.</Empty>}
        renderItem={({ item: r }) => (
          <Pressable
            style={({ pressed }) => [styles.result, pressed && { opacity: 0.8 }]}
            onPress={async () => {
              try {
                await addRelation(partId, r.id, type, note);
                notify('Veza je dodana.');
                onAdded();
                close();
              } catch (e) { showError(e); }
            }}
          >
            <Text style={styles.resultTitle}><Text style={styles.mfr}>{r.manufacturer_name || ''}</Text> {r.article_no || ''} – {r.name}</Text>
            <Text style={styles.resultSub}>{r.category_name}</Text>
          </Pressable>
        )}
      />
      <SelectModal
        visible={typePicker}
        title="Vrsta veze"
        options={(Object.keys(RELATION_TYPES) as RelationType[]).map((k) => ({ value: k, label: RELATION_TYPES[k].out }))}
        value={type}
        onSelect={(v) => { setType(v); setTypePicker(false); }}
        onClose={() => setTypePicker(false)}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  path: { fontSize: 12, color: colors.muted },
  title: { fontSize: 14, color: colors.muted, fontWeight: '600', marginTop: 4 },
  mfr: { color: colors.navy, fontWeight: '800' },
  name: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 2 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, gap: 8 },
  fact: { minWidth: '30%', flexGrow: 1, backgroundColor: colors.bg, borderRadius: 10, padding: 8, gap: 3 },
  factLabel: { fontSize: 11, color: colors.muted, fontWeight: '700', textTransform: 'uppercase' },
  factValue: { fontSize: 14, color: colors.text, fontWeight: '700' },
  desc: { marginTop: 12, fontSize: 14, color: colors.text, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tabs: { gap: 6, paddingBottom: 10 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  tabActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  tabText: { fontSize: 14, color: colors.text, fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  mono: { fontFamily: 'monospace', fontSize: 14, color: colors.text, fontWeight: '600' },
  vehRow: { paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  vehModel: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 4 },
  vehType: { fontSize: 14, color: colors.text },
  vehSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  mvRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  delta: { fontSize: 17, fontWeight: '800' },
  mvMeta: { fontSize: 12, color: colors.muted, marginTop: 6 },
  mvNote: { fontSize: 14, color: colors.text, marginTop: 4 },
  typeBtn: { backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.border, padding: 12 },
  typeLabel: { fontSize: 11, color: colors.muted, fontWeight: '700', textTransform: 'uppercase' },
  typeValue: { fontSize: 16, color: colors.text, fontWeight: '600', marginTop: 2 },
  noteInput: { backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: colors.text },
  result: { backgroundColor: colors.card, borderRadius: 10, padding: 12, marginBottom: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  resultTitle: { fontSize: 14, color: colors.text },
  resultSub: { fontSize: 12, color: colors.muted, marginTop: 3 },
});
