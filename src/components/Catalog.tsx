import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { exportPartsExcel, getFacets, getStats, listMakes, listManufacturers, listModels, listTypes, MAX_PAGE_PARTS, searchParts, SORTS } from '@/api';
import { shareFile, stampedName, XLSX_MIME, XLSX_UTI } from '@/files';
import { vehicleLabel, yearsLabel } from '@/logic/labels';
import { fmtMoney, fmtNum, partsWord } from '@/logic/text';
import { parsePrice, useApi, useCategoryTree, usePaged, usePartFilter, usePermissions, useStore } from '@/store';
import type { Facet } from '@/types';
import { HeaderMenu, type MenuItem } from './HeaderMenu';
import { SelectModal, Sheet } from './modals';
import { PartRow } from './parts';
import { Button, Checkbox, Chip, colors, Empty, Field, IconButton, Label, SearchBar, Segmented, SelectField, showError } from './ui';

const PAGE = 50;

/** Katalog dijelova: svi dijelovi (categoryId = null) ili dijelovi kategorije s podkategorijama. */
export function Catalog({ categoryId }: { categoryId: number | null }) {
  const insets = useSafeAreaInsets();
  const tree = useCategoryTree();
  const bump = useStore((s) => s.bump);
  const { isAdmin, canEdit } = usePermissions();
  const {
    q, setQ, manufacturerId, setManufacturer, lowStock, setLowStock, inStock, setInStock, showOnWeb, setShowOnWeb,
    priceMin, priceMax, setPriceRange, vehicleMake, vehicleModel, vehicleType, setVehicleMake, clearFilters,
  } = useStore();
  const [attrFilters, setAttrFilters] = useState<Record<string, string[]>>({});
  const filter = usePartFilter(categoryId, attrFilters);


  const cat = categoryId ? tree.byId.get(categoryId) : undefined;
  const children = cat ? cat.children : tree.roots;

  // ----- rezultati: učitavaju se po 50 pri pomicanju; nakon promjene podataka (npr. uređivanja
  // dijela) popis ostaje jednako dugačak, a za novi filter kreće od prvih 50 -----
  const list = usePaged((offset, limit) => searchParts({ ...filter, limit, offset }), filter, PAGE, MAX_PAGE_PARTS);
  const { rows, total } = list;

  const stats = useApi(categoryId ? null : getStats, [categoryId]).data ?? null;
  const manufacturers = useApi(listManufacturers, []).data ?? [];
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const facets: Facet[] = useApi(filtersOpen && categoryId ? () => getFacets(filter) : null, [filtersOpen, categoryId, filter]).data ?? [];
  const activeFacetCount = Object.values(attrFilters).reduce((s, v) => s + v.length, 0);
  const mfrName = manufacturers.find((m) => m.id === manufacturerId)?.name;
  const vehicleName = [vehicleMake?.name, vehicleModel?.name, vehicleType?.name].filter(Boolean).join(' ');
  const priceLabel = priceRangeLabel(priceMin, priceMax);
  const webLabel = showOnWeb === true ? 'Na webu' : showOnWeb === false ? 'Skriveno s weba' : '';
  const filterCount = (manufacturerId ? 1 : 0) + (lowStock ? 1 : 0) + (inStock ? 1 : 0) + (vehicleName ? 1 : 0)
    + (priceLabel ? 1 : 0) + (webLabel ? 1 : 0) + activeFacetCount;

  const openPart = useCallback((id: number) => router.push({ pathname: '/part/[id]', params: { id: String(id) } }), []);

  const toggleFacet = (attrId: number, value: string) => {
    setAttrFilters((cur) => {
      const set = new Set(cur[attrId] || []);
      if (set.has(value)) set.delete(value); else set.add(value);
      const next = { ...cur };
      if (set.size) next[attrId] = [...set]; else delete next[attrId];
      return next;
    });
  };

  const description = async () => {
    const parts: string[] = [];
    if (cat) parts.push(`Kategorija: ${tree.path(cat.id).map((c) => c.name).join(' › ')}`);
    if (q) parts.push(`Pretraga: „${q}”`);
    if (mfrName) parts.push(`Proizvođač: ${mfrName}`);
    if (vehicleName) parts.push(`Vozilo: ${vehicleName}`);
    if (lowStock) parts.push('Samo niska zaliha');
    if (inStock) parts.push('Samo na zalihi');
    if (priceLabel) parts.push(`Cijena: ${priceLabel}`);
    if (webLabel) parts.push(`Web: ${webLabel}`);
    if (activeFacetCount && categoryId) {
      for (const f of await getFacets(filter)) {
        const vals = attrFilters[f.id];
        if (vals?.length) parts.push(`${f.name}: ${vals.map((v) => (f.data_type === 'bool' ? (v === '1' ? 'Da' : 'Ne') : v)).join(', ')}`);
      }
    }
    return parts.join('; ');
  };

  const exportExcel = async () => {
    setExporting(true);
    try {
      const bytes = await exportPartsExcel(filter, await description());
      await shareFile(stampedName('inventar-dijelova', 'xlsx'), bytes, XLSX_MIME, XLSX_UTI);
    } catch (e) {
      showError(e);
    } finally {
      setExporting(false);
    }
  };

  const crumbs = cat ? tree.path(cat.id) : [];
  const header = (
    <View>
      {cat ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.crumbs}>
          <Pressable onPress={() => router.dismissTo('/')}><Text style={styles.crumb}>Svi dijelovi</Text></Pressable>
          {crumbs.map((c) => (
            <View key={c.id} style={styles.crumbItem}>
              <Text style={styles.crumbSep}>›</Text>
              <Pressable disabled={c.id === cat.id} onPress={() => router.dismissTo({ pathname: '/category/[id]', params: { id: String(c.id) } })}>
                <Text style={[styles.crumb, c.id === cat.id && styles.crumbActive]}>{c.name}</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {stats && !filter.q ? (
        <View style={styles.stats}>
          <Stat label="Artikala" value={fmtNum(stats.parts)} />
          <Stat label="Komada" value={fmtNum(stats.quantity)} />
          <Stat label="Vrijednost" value={fmtMoney(stats.value)} wide />
          <Stat label="Niska zaliha" value={fmtNum(stats.low_stock)} warn onPress={() => setLowStock(true)} />
        </View>
      ) : null}

      {children.length && !filter.q ? (
        <View style={styles.subcats}>
          {children.map((c) => (
            <Pressable key={c.id} style={({ pressed }) => [styles.subcat, c.total === 0 && styles.subcatEmpty, pressed && { opacity: 0.8 }]}
              onPress={() => router.push({ pathname: '/category/[id]', params: { id: String(c.id) } })}>
              <Text style={styles.subcatName} numberOfLines={2}>{c.name}</Text>
              <Text style={styles.subcatMeta}>
                {c.total} {partsWord(c.total)}{c.children.length ? ` · ${c.children.length} podkat.` : ''}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.toolbar}>
        <Pressable style={[styles.toolBtn, filterCount > 0 && styles.toolBtnOn]} onPress={() => setFiltersOpen(true)}>
          <Ionicons name="options-outline" size={18} color={filterCount ? '#fff' : colors.navy} />
          <Text style={[styles.toolText, filterCount > 0 && { color: '#fff' }]}>Filteri{filterCount ? ` (${filterCount})` : ''}</Text>
        </Pressable>
        <Text style={styles.count}>{total ? `${fmtNum(total)} ${partsWord(total)}` : ''}</Text>
      </View>

      {filterCount > 0 ? (
        <View style={styles.chips}>
          {lowStock ? <Chip label="Niska zaliha" tone="orange" onRemove={() => setLowStock(false)} /> : null}
          {inStock ? <Chip label="Na zalihi" tone="green" onRemove={() => setInStock(false)} /> : null}
          {mfrName ? <Chip label={mfrName} tone="blue" onRemove={() => setManufacturer(null)} /> : null}
          {vehicleName ? <Chip label={vehicleName} icon="car-outline" tone="blue" onRemove={() => setVehicleMake(null)} /> : null}
          {priceLabel ? <Chip label={priceLabel} tone="gray" onRemove={() => setPriceRange('', '')} /> : null}
          {webLabel ? <Chip label={webLabel} tone="gray" onRemove={() => setShowOnWeb(null)} /> : null}
          {activeFacetCount ? <Chip label={`Karakteristike (${activeFacetCount})`} tone="violet" onRemove={() => setAttrFilters({})} /> : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: cat ? cat.name : categoryId ? 'Kategorija' : 'Auto dijelovi Bogdan',
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              {exporting ? <ActivityIndicator color="#fff" /> : <IconButton icon="download-outline" label="Izvoz u Excel" onPress={exportExcel} />}
              {!categoryId ? (
                <HeaderMenu items={[
                  { label: 'Vozila za dijelove', icon: 'car-sport-outline', onPress: () => router.push('/donors') },
                  { label: 'Povijest zaliha', icon: 'time-outline', onPress: () => router.push('/stock') },
                  // konfiguracija – samo administrator
                  ...(isAdmin ? [
                    { label: 'Kategorije', icon: 'folder-open-outline', onPress: () => router.push('/admin/categories') },
                    { label: 'Karakteristike', icon: 'list-outline', onPress: () => router.push('/admin/attributes') },
                    { label: 'Proizvođači', icon: 'business-outline', onPress: () => router.push('/admin/manufacturers') },
                    { label: 'Vozila', icon: 'car-outline', onPress: () => router.push('/admin/vehicles') },
                  ] satisfies MenuItem[] : []),
                  { label: 'Postavke', icon: 'settings-outline', onPress: () => router.push('/settings') },
                ]} />
              ) : null}
            </View>
          ),
        }}
      />
      <View style={styles.top}>
        <SearchBar value={q} onChangeText={setQ} placeholder="Naziv, kataloški/OE broj, EAN, vozilo…" />
      </View>

      <FlatList
        data={rows}
        keyExtractor={(p) => String(p.id)}
        renderItem={({ item }) => <PartRow p={item} onPress={openPart} />}
        ListHeaderComponent={header}
        ListEmptyComponent={list.error ? <Empty>{list.error.message}</Empty>
          : !list.ready ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
            : <Empty>Nema dijelova za odabrane kriterije.</Empty>}
        ListFooterComponent={list.ready && list.loading && rows.length ? <ActivityIndicator color={colors.primary} style={{ margin: 12 }} /> : undefined}
        refreshing={false}
        onRefresh={bump}
        contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 96 }}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />

      {canEdit ? (
        <Pressable
          style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 20 }, pressed && { opacity: 0.85 }]}
          onPress={() => router.push({ pathname: '/part/edit', params: categoryId ? { categoryId: String(categoryId) } : {} })}
          accessibilityLabel="Novi dio"
        >
          <Ionicons name="add" size={26} color="#fff" />
          <Text style={styles.fabText}>Novi dio</Text>
        </Pressable>
      ) : null}

      <FiltersSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        manufacturers={manufacturers.map((m) => ({ value: m.id, label: m.name, subtitle: `${m.part_count} ${partsWord(m.part_count)}` }))}
        facets={facets}
        attrFilters={attrFilters}
        toggleFacet={toggleFacet}
        clearFacets={() => setAttrFilters({})}
        clearAll={filterCount > 0 ? () => { clearFilters(); setAttrFilters({}); } : undefined}
        hasCategory={!!categoryId}
        total={total}
      />
    </View>
  );
}

function Stat({ label, value, warn, wide, onPress }: { label: string; value: string; warn?: boolean; wide?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={[styles.stat, wide && { minWidth: '46%' }, warn && styles.statWarn]}>
      <Text style={[styles.statLabel, warn && { color: colors.orange }]}>{label}</Text>
      <Text style={[styles.statValue, warn && { color: colors.orange }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </Pressable>
  );
}

function priceRangeLabel(min: string, max: string): string {
  const lo = parsePrice(min), hi = parsePrice(max);
  if (lo !== undefined && hi !== undefined) return `${fmtMoney(lo)} – ${fmtMoney(hi)}`;
  if (lo !== undefined) return `od ${fmtMoney(lo)}`;
  if (hi !== undefined) return `do ${fmtMoney(hi)}`;
  return '';
}

type StockMode = 'all' | 'in' | 'low';
type WebMode = 'all' | 'yes' | 'no';

function FiltersSheet(props: {
  visible: boolean; onClose: () => void; manufacturers: { value: number; label: string; subtitle: string }[];
  facets: Facet[]; attrFilters: Record<string, string[]>;
  toggleFacet: (attrId: number, value: string) => void; clearFacets: () => void; clearAll?: () => void; hasCategory: boolean; total: number;
}) {
  const st = useStore();
  const [picker, setPicker] = useState<'mfr' | 'sort' | 'make' | 'model' | 'type' | null>(null);
  const insets = useSafeAreaInsets();
  const makeId = st.vehicleMake?.id;
  const modelId = st.vehicleModel?.id;
  const makes = useApi(props.visible ? listMakes : null, [props.visible]).data ?? [];
  const models = useApi(props.visible && makeId ? () => listModels(makeId) : null, [props.visible, makeId]).data ?? [];
  const types = useApi(props.visible && modelId ? () => listTypes(modelId) : null, [props.visible, modelId]).data ?? [];

  const stockMode: StockMode = st.lowStock ? 'low' : st.inStock ? 'in' : 'all';
  const setStockMode = (m: StockMode) => {
    if (m === 'low') st.setLowStock(true);
    else if (m === 'in') st.setInStock(true);
    else { st.setLowStock(false); st.setInStock(false); }
  };
  const webMode: WebMode = st.showOnWeb === true ? 'yes' : st.showOnWeb === false ? 'no' : 'all';

  return (
    <Sheet
      visible={props.visible}
      title="Filteri i sortiranje"
      onClose={props.onClose}
      footer={<Button title={`Prikaži ${fmtNum(props.total)} ${partsWord(props.total)}`} onPress={props.onClose} />}
    >
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 16 }} keyboardShouldPersistTaps="handled">
        <SelectField label="Sortiraj" value={SORTS.find((s) => s.value === st.sort)?.label} onPress={() => setPicker('sort')} />
        <SelectField label="Proizvođač" value={props.manufacturers.find((m) => m.value === st.manufacturerId)?.label}
          placeholder="Svi proizvođači" onPress={() => setPicker('mfr')} onClear={() => st.setManufacturer(null)} />

        <Label>Zaliha</Label>
        <Segmented<StockMode>
          options={[{ value: 'all', label: 'Sve' }, { value: 'in', label: 'Na zalihi' }, { value: 'low', label: 'Niska zaliha' }]}
          value={stockMode}
          onChange={setStockMode}
        />

        <Label style={{ marginTop: 12 }}>Cijena (€)</Label>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Field value={st.priceMin} onChangeText={(v) => st.setPriceRange(v, st.priceMax)} placeholder="od" keyboardType="decimal-pad" />
          </View>
          <Text style={styles.dash}>–</Text>
          <View style={{ flex: 1 }}>
            <Field value={st.priceMax} onChangeText={(v) => st.setPriceRange(st.priceMin, v)} placeholder="do" keyboardType="decimal-pad" />
          </View>
        </View>

        <Label>Vozilo</Label>
        <SelectField value={st.vehicleMake?.name} placeholder="Sve marke" onPress={() => setPicker('make')} onClear={() => st.setVehicleMake(null)} />
        {st.vehicleMake ? (
          <SelectField value={st.vehicleModel?.name} placeholder="Svi modeli" onPress={() => setPicker('model')} onClear={() => st.setVehicleModel(null)} />
        ) : null}
        {st.vehicleModel ? (
          <SelectField value={st.vehicleType?.name} placeholder="Svi motori / izvedbe" onPress={() => setPicker('type')} onClear={() => st.setVehicleType(null)} />
        ) : null}

        <Label>Prikaz na webu</Label>
        <Segmented<WebMode>
          options={[{ value: 'all', label: 'Svi' }, { value: 'yes', label: 'Na webu' }, { value: 'no', label: 'Skriveni' }]}
          value={webMode}
          onChange={(m) => st.setShowOnWeb(m === 'all' ? null : m === 'yes')}
        />

        {props.clearAll ? (
          <Button title="Očisti sve filtere" variant="ghost" small onPress={props.clearAll} style={{ marginTop: 12, alignSelf: 'flex-start' }} />
        ) : null}

        {props.hasCategory ? (
          <View style={{ marginTop: 16 }}>
            <View style={styles.facetHead}>
              <Label style={{ marginBottom: 0 }}>Karakteristike</Label>
              {Object.keys(props.attrFilters).length ? <Button title="Očisti" variant="ghost" small onPress={props.clearFacets} /> : null}
            </View>
            {props.facets.length ? props.facets.map((f) => (
              <View key={f.id} style={styles.facet}>
                <Text style={styles.facetTitle}>{f.name}{f.unit ? <Text style={{ color: colors.muted }}> ({f.unit})</Text> : null}</Text>
                {f.values.map((v) => (
                  <Checkbox
                    key={v.value}
                    label={f.data_type === 'bool' ? (v.value === '1' ? 'Da' : 'Ne') : v.value}
                    value={(props.attrFilters[f.id] || []).includes(v.value)}
                    onChange={() => props.toggleFacet(f.id, v.value)}
                    right={<Text style={{ color: colors.muted }}>{v.count}</Text>}
                  />
                ))}
              </View>
            )) : <Empty>Nema karakteristika za filtriranje u ovoj kategoriji.</Empty>}
          </View>
        ) : (
          <Text style={styles.hint}>Filteri po karakteristikama (npr. promjer, napon) dostupni su kad odaberete kategoriju.</Text>
        )}
      </ScrollView>
      <SelectModal
        visible={picker === 'mfr'}
        title="Proizvođač"
        options={props.manufacturers}
        value={st.manufacturerId}
        onSelect={(v) => { st.setManufacturer(v); setPicker(null); }}
        onClose={() => setPicker(null)}
      />
      <SelectModal
        visible={picker === 'sort'}
        title="Sortiraj"
        options={SORTS.map((s) => ({ value: s.value, label: s.label }))}
        value={st.sort}
        onSelect={(v) => { st.setSort(v); setPicker(null); }}
        onClose={() => setPicker(null)}
      />
      <SelectModal
        visible={picker === 'make'}
        title="Marka vozila"
        options={makes.map((m) => ({ value: m.id, label: m.name }))}
        value={makeId}
        onSelect={(v) => { st.setVehicleMake({ id: v, name: makes.find((m) => m.id === v)?.name ?? '' }); setPicker(null); }}
        onClose={() => setPicker(null)}
      />
      <SelectModal
        visible={picker === 'model'}
        title={`Model – ${st.vehicleMake?.name ?? ''}`}
        options={models.map((m) => ({ value: m.id, label: m.name, subtitle: yearsLabel(m.year_from, m.year_to) }))}
        value={modelId}
        onSelect={(v) => { st.setVehicleModel({ id: v, name: models.find((m) => m.id === v)?.name ?? '' }); setPicker(null); }}
        onClose={() => setPicker(null)}
        emptyText="Marka nema unesenih modela."
      />
      <SelectModal
        visible={picker === 'type'}
        title={`Motor – ${st.vehicleModel?.name ?? ''}`}
        options={types.map((t) => ({ value: t.id, label: vehicleLabel(t), subtitle: [t.engine_code, t.fuel].filter(Boolean).join(' · ') }))}
        value={st.vehicleType?.id}
        onSelect={(v) => { st.setVehicleType({ id: v, name: types.find((t) => t.id === v)?.name ?? '' }); setPicker(null); }}
        onClose={() => setPicker(null)}
        emptyText="Model nema unesenih motora/izvedbi."
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  top: { backgroundColor: colors.navy, paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  crumbs: { alignItems: 'center', paddingBottom: 10 },
  crumbItem: { flexDirection: 'row', alignItems: 'center' },
  crumb: { color: colors.blue, fontSize: 13, fontWeight: '600' },
  crumbActive: { color: colors.text },
  crumbSep: { color: colors.muted, marginHorizontal: 6 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  stat: { flexGrow: 1, minWidth: '22%', backgroundColor: colors.card, borderRadius: 12, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  statWarn: { backgroundColor: colors.orangeSoft, borderColor: '#F6D3B5' },
  statLabel: { fontSize: 11, color: colors.muted, fontWeight: '700', textTransform: 'uppercase' },
  statValue: { fontSize: 17, fontWeight: '800', color: colors.text, marginTop: 2 },
  subcats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  subcat: {
    width: '48.8%', backgroundColor: colors.card, borderRadius: 12, padding: 12, borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border, borderLeftWidth: 3, borderLeftColor: colors.primary,
  },
  subcatEmpty: { borderLeftColor: colors.border },
  subcatName: { fontSize: 14, fontWeight: '700', color: colors.text },
  subcatMeta: { fontSize: 12, color: colors.muted, marginTop: 3 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  toolBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  toolBtnOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  toolText: { color: colors.navy, fontWeight: '700', fontSize: 14 },
  count: { color: colors.muted, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  fab: {
    position: 'absolute', right: 16, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary,
    paddingHorizontal: 18, paddingVertical: 14, borderRadius: 28, elevation: 6,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
  fabText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  facetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  facet: { backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  facetTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 2 },
  hint: { color: colors.muted, fontSize: 13, marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dash: { color: colors.muted, fontSize: 16, marginTop: 12 },
});
