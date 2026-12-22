import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DateField } from '@/components/DateField';
import { SelectModal, Sheet } from '@/components/modals';
import { Button, Chip, colors, Empty, IconButton, SearchBar, SelectField, showError, Tag } from '@/components/ui';
import { exportMovementsExcel, getPart, listStockMovements, MAX_PAGE_MOVEMENTS } from '@/api';
import { shareFile, stampedName, XLSX_MIME, XLSX_UTI } from '@/files';
import { MOVEMENT_TYPES, movementLocation, partTitle } from '@/logic/labels';
import { fmtDate, fmtDateTime, fmtDelta, fmtMoney, fmtNum, isoDate, partsWord } from '@/logic/text';
import { useApi, useCategoryTree, useDebounced, usePaged, useStore } from '@/store';
import type { Movement, MovementSummary, MovementType } from '@/types';

const PAGE = 100;

const PERIODS: { value: string; label: string }[] = [
  { value: 'all', label: 'Sve' }, { value: 'today', label: 'Danas' }, { value: '7d', label: 'Zadnjih 7 dana' },
  { value: '30d', label: 'Zadnjih 30 dana' }, { value: 'month', label: 'Ovaj mjesec' }, { value: 'prevMonth', label: 'Prošli mjesec' },
  { value: 'year', label: 'Ova godina' }, { value: 'custom', label: 'Odabrano razdoblje' },
];

function periodRange(key: string): [string, string] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (key) {
    case 'today': return [isoDate(now), isoDate(now)];
    case '7d': return [isoDate(new Date(y, m, now.getDate() - 6)), isoDate(now)];
    case '30d': return [isoDate(new Date(y, m, now.getDate() - 29)), isoDate(now)];
    case 'month': return [isoDate(new Date(y, m, 1)), isoDate(now)];
    case 'prevMonth': return [isoDate(new Date(y, m - 1, 1)), isoDate(new Date(y, m, 0))];
    case 'year': return [isoDate(new Date(y, 0, 1)), isoDate(now)];
    default: return ['', ''];
  }
}

/** Povijest zaliha: sve promjene količina s filterima, zbrojevima i izvozom u Excel. */
export default function StockScreen() {
  const params = useLocalSearchParams<{ partId?: string }>();
  const insets = useSafeAreaInsets();
  const tree = useCategoryTree();
  const bump = useStore((s) => s.bump);

  const [period, setPeriod] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [type, setType] = useState<MovementType | ''>('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [partId, setPartId] = useState<number | null>(Number(params.partId) || null);
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 300);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [picker, setPicker] = useState<'period' | 'type' | 'category' | null>(null);
  const [exporting, setExporting] = useState(false);


  const part = useApi(partId ? () => getPart(partId) : null, [partId]);
  const partLabel = !partId ? '' : part.data?.id === partId ? [partTitle(part.data), part.data.name].filter(Boolean).join(' ') : `#${partId}`;

  const filter = useMemo(() => ({ from, to, type, categoryId, partId, q }), [from, to, type, categoryId, partId, q]);
  const list = usePaged<Movement, MovementSummary>(async (offset, limit) => {
    const r = await listStockMovements({ ...filter, limit, offset });
    return { rows: r.rows, total: r.summary.count, extra: r.summary };
  }, filter, PAGE, MAX_PAGE_MOVEMENTS);
  const { rows, loadMore } = list;
  const summary = list.extra ?? null;

  const choosePeriod = (v: string) => {
    setPeriod(v);
    if (v !== 'custom') { const [a, b] = periodRange(v); setFrom(a); setTo(b); }
  };
  const onDate = (which: 'from' | 'to') => (v: string) => {
    const f = which === 'from' ? v : from;
    const t = which === 'to' ? v : to;
    if (which === 'from') setFrom(v); else setTo(v);
    setPeriod(f || t ? 'custom' : 'all');
  };

  const description = () => {
    const parts: string[] = [];
    if (from || to) parts.push(`Razdoblje: ${from || '…'} – ${to || '…'}`);
    if (type) parts.push(`Vrsta: ${MOVEMENT_TYPES[type].label}`);
    if (categoryId) parts.push(`Kategorija: ${tree.path(categoryId).map((c) => c.name).join(' › ')}`);
    if (partId) parts.push(`Dio: ${partLabel}`);
    if (q) parts.push(`Pretraga: „${q}”`);
    return parts.join('; ');
  };

  const exportExcel = async () => {
    setExporting(true);
    try {
      const bytes = await exportMovementsExcel({ from, to, type, categoryId, partId, q }, description());
      await shareFile(stampedName('povijest-zaliha', 'xlsx'), bytes, XLSX_MIME, XLSX_UTI);
    } catch (e) {
      showError(e);
    } finally {
      setExporting(false);
    }
  };

  const filterCount = (from || to ? 1 : 0) + (type ? 1 : 0) + (categoryId ? 1 : 0);
  const s = summary;

  const header = (
    <View>
      <View style={styles.toolbar}>
        <SearchBar value={text} onChangeText={setText} placeholder="Dio, broj, lokacija, napomena…" style={{ flex: 1 }} />
        <Pressable style={[styles.filterBtn, filterCount > 0 && styles.filterBtnOn]} onPress={() => setFiltersOpen(true)} accessibilityLabel="Filteri">
          <Ionicons name="options-outline" size={20} color={filterCount ? '#fff' : colors.navy} />
          {filterCount ? <Text style={styles.filterCount}>{filterCount}</Text> : null}
        </Pressable>
      </View>
      <View style={styles.chips}>
        {partId ? <Chip label={`Dio: ${partLabel}`} tone="blue" onRemove={() => setPartId(null)} /> : null}
        {from || to ? <Chip label={`${from ? fmtDate(from) : '…'} – ${to ? fmtDate(to) : '…'}`} onRemove={() => choosePeriod('all')} /> : null}
        {type ? <Chip label={MOVEMENT_TYPES[type].label} tone={MOVEMENT_TYPES[type].tone} onRemove={() => setType('')} /> : null}
        {categoryId ? <Chip label={tree.byId.get(categoryId)?.name || ''} tone="violet" onRemove={() => setCategoryId(null)} /> : null}
      </View>
      {s ? (
        <View style={styles.stats}>
          <Stat label="Ulaz" value={`${fmtNum(s.in_qty)} kom`} sub={fmtMoney(s.in_value)} color={colors.green} />
          <Stat label="Izlaz" value={`${fmtNum(s.out_qty)} kom`} sub={fmtMoney(s.out_value)} color={colors.orange} />
          <Stat label="Korekcije i inventura" value={`${s.adjust_qty > 0 ? '+' : ''}${fmtNum(s.adjust_qty)} kom`} sub={fmtMoney(s.adjust_value)} color={colors.violet} />
          <Stat label="Broj promjena" value={fmtNum(s.count)} sub={`${fmtNum(s.parts)} ${partsWord(s.parts)}`} color={colors.navy} />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{
        headerRight: () => (exporting ? <ActivityIndicator color="#fff" />
          : <IconButton icon="download-outline" label="Izvoz u Excel" onPress={exportExcel} />),
      }} />
      <FlatList
        data={rows}
        keyExtractor={(m) => String(m.id)}
        ListHeaderComponent={header}
        ListEmptyComponent={list.error ? <Empty>{list.error.message}</Empty>
          : !list.ready ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
            : <Empty>Nema promjena zalihe za odabrane filtere.</Empty>}
        ListFooterComponent={list.ready && list.loading && rows.length ? <ActivityIndicator color={colors.primary} style={{ margin: 12 }} /> : undefined}
        refreshing={false}
        onRefresh={bump}
        contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 24 }}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: m }) => {
          const t = MOVEMENT_TYPES[m.type] || { label: m.type, tone: 'gray' as const };
          return (
            <Pressable
              disabled={!!m.deleted || !m.part_id}
              onPress={() => router.push({ pathname: '/part/[id]', params: { id: String(m.part_id) } })}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
            >
              <View style={styles.rowTop}>
                <Tag label={t.label} tone={t.tone} />
                <Text style={styles.date}>{fmtDateTime(m.created_at)}</Text>
                <Text style={[styles.delta, { color: m.delta > 0 ? colors.green : m.delta < 0 ? colors.orange : colors.text }]}>{m.type === 'transfer' ? `${fmtNum(m.moved_qty ?? 0)} kom` : fmtDelta(m.delta)}</Text>
              </View>
              <Text style={[styles.part, m.deleted ? { color: colors.muted } : null]} numberOfLines={2}>
                <Text style={{ fontWeight: '800' }}>{partTitle(m)}</Text> {m.part_name || ''}{m.deleted ? ' (obrisan)' : ''}
              </Text>
              <Text style={styles.meta}>
                {[movementLocation(m) ? `📍 ${movementLocation(m)}` : '', m.qty_after !== null ? `stanje ${fmtNum(m.qty_after)}` : '', m.unit_price !== null && m.type !== 'transfer' ? `${fmtMoney(m.unit_price)} · vrijednost ${fmtMoney(m.delta * m.unit_price)}` : '',
                  m.username || ''].filter(Boolean).join(' · ')}
              </Text>
              {m.note ? <Text style={styles.note}>{m.note}</Text> : null}
            </Pressable>
          );
        }}
      />

      <Sheet visible={filtersOpen} title="Filteri povijesti" onClose={() => setFiltersOpen(false)}
        footer={<Button title={`Prikaži ${fmtNum(s?.count || 0)} promjena`} onPress={() => setFiltersOpen(false)} />}>
        <View style={{ padding: 16 }}>
          <SelectField label="Razdoblje" value={PERIODS.find((p) => p.value === period)?.label} onPress={() => setPicker('period')} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <DateField label="Od" value={from} onChange={onDate('from')} />
            <DateField label="Do" value={to} onChange={onDate('to')} />
          </View>
          <SelectField label="Vrsta" value={type ? MOVEMENT_TYPES[type].label : null} placeholder="Sve vrste"
            onPress={() => setPicker('type')} onClear={() => setType('')} />
          <SelectField label="Kategorija" value={categoryId ? tree.path(categoryId).map((c) => c.name).join(' › ') : null}
            placeholder="Sve kategorije" onPress={() => setPicker('category')} onClear={() => setCategoryId(null)} />
        </View>
        <SelectModal visible={picker === 'period'} title="Razdoblje" options={PERIODS} value={period}
          onSelect={(v) => { choosePeriod(v); setPicker(null); }} onClose={() => setPicker(null)} />
        <SelectModal visible={picker === 'type'} title="Vrsta promjene"
          options={(Object.keys(MOVEMENT_TYPES) as MovementType[]).map((k) => ({ value: k, label: MOVEMENT_TYPES[k].label }))}
          value={type} onSelect={(v) => { setType(v); setPicker(null); }} onClose={() => setPicker(null)} />
        <SelectModal visible={picker === 'category'} title="Kategorija"
          options={tree.flat.map((c) => ({ value: c.id, label: c.name, depth: c.depth }))}
          value={categoryId} onSelect={(v) => { setCategoryId(v); setPicker(null); }} onClose={() => setPicker(null)} searchPlaceholder="Traži kategoriju…" />
      </Sheet>
    </View>
  );
}

function Stat({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <View style={[styles.stat, { borderLeftColor: color }]}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.statSub}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 8 },
  filterBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row',
  },
  filterBtnOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  filterCount: { color: '#fff', fontSize: 11, fontWeight: '800', marginLeft: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  stat: { width: '48.8%', backgroundColor: colors.card, borderRadius: 12, padding: 10, borderLeftWidth: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  statLabel: { fontSize: 11, color: colors.muted, fontWeight: '700', textTransform: 'uppercase' },
  statValue: { fontSize: 17, fontWeight: '800', marginTop: 2 },
  statSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  row: { backgroundColor: colors.card, borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  date: { flex: 1, fontSize: 12, color: colors.muted },
  delta: { fontSize: 17, fontWeight: '800' },
  part: { fontSize: 14, color: colors.text, marginTop: 6 },
  meta: { fontSize: 12, color: colors.muted, marginTop: 3 },
  note: { fontSize: 13, color: colors.text, marginTop: 4, fontStyle: 'italic' },
});
