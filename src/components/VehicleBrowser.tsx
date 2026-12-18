import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listMakes, listModels, listTypes, saveType } from '@/api';
import { FUELS, vehicleLabel, yearsLabel } from '@/logic/labels';
import { fold } from '@/logic/text';
import { useApi, useStore } from '@/store';
import type { VehicleMake, VehicleModel, VehicleType } from '@/types';
import { FormModal } from './modals';
import { Button, colors, Empty, Loading, notify, SearchBar } from './ui';

export type VehiclePick =
  | { kind: 'make'; make: VehicleMake }
  | { kind: 'model'; make: VehicleMake; model: VehicleModel }
  | { kind: 'type'; make: VehicleMake; model: VehicleModel; type: VehicleType };

const modelName = (m: VehicleModel) => m.name;

/**
 * Odabir vozila kao na webshopu: marka › model › tip/motor.
 * mode 'filter': može se odabrati i cijela marka ili model (za filtriranje kataloga).
 * mode 'editor': odabire se cijeli model (svi motori) ili određeni motor; može se unijeti i novi motor.
 */
export function VehicleBrowser({ mode, onPick }: { mode: 'filter' | 'editor'; onPick: (p: VehiclePick) => void }) {
  const insets = useSafeAreaInsets();
  const bump = useStore((s) => s.bump);
  const [make, setMake] = useState<VehicleMake | null>(null);
  const [model, setModel] = useState<VehicleModel | null>(null);
  const [q, setQ] = useState('');
  const [newType, setNewType] = useState(false);

  const makesQ = useApi(listMakes, []);
  const modelsQ = useApi(make ? () => listModels(make.id) : null, [make?.id]);
  const typesQ = useApi(model ? () => listTypes(model.id) : null, [model?.id]);
  const makes = makesQ.data ?? [];
  const models = make && modelsQ.data?.every((m) => m.make_id === make.id) ? modelsQ.data : [];
  const types = model && typesQ.data?.every((t) => t.model_id === model.id) ? typesQ.data : [];
  const current = model ? typesQ : make ? modelsQ : makesQ;
  const waiting = (current.loading && !(model ? types.length : make ? models.length : makes.length)) || false;

  const step = model ? 'type' : make ? 'model' : 'make';
  const f = fold(q.trim());
  const back = () => { setQ(''); if (model) setModel(null); else setMake(null); };

  const crumb = (
    <View style={styles.crumb}>
      {step !== 'make' ? (
        <Pressable onPress={back} style={styles.backBtn} hitSlop={8}>
          <Ionicons name="chevron-back" size={20} color={colors.blue} />
          <Text style={styles.backText}>{step === 'type' ? make!.name : 'Marke'}</Text>
        </Pressable>
      ) : null}
      <Text style={styles.crumbTitle} numberOfLines={1}>
        {step === 'make' ? 'Odaberite marku' : step === 'model' ? `${make!.name} – odaberite model` : `${make!.name} ${model!.name}`}
      </Text>
    </View>
  );

  const item = (title: string, sub: string | null, onPress: () => void, strong = false) => (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.bg }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.itemTitle, strong && { color: colors.primary }]}>{title}</Text>
        {sub ? <Text style={styles.itemSub}>{sub}</Text> : null}
      </View>
      <Ionicons name={strong ? 'checkmark-circle-outline' : 'chevron-forward'} size={20} color={strong ? colors.primary : colors.muted} />
    </Pressable>
  );

  let list: React.ReactNode;
  if (step === 'make') {
    list = (
      <FlatList
        data={makes.filter((m) => !f || fold(m.name).includes(f))}
        keyExtractor={(m) => String(m.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={<Empty>Nema marki. Dodajte ih u Vozila.</Empty>}
        renderItem={({ item: m }) => item(m.name, `${m.model_count} modela`, () => { setMake(m); setQ(''); })}
      />
    );
  } else if (step === 'model') {
    list = (
      <FlatList
        data={models.filter((m) => !f || fold(m.name).includes(f))}
        keyExtractor={(m) => String(m.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={mode === 'filter' && !f ? item(`Svi modeli – ${make!.name}`, 'Prikaži dijelove za sve modele marke', () => onPick({ kind: 'make', make: make! }), true) : undefined}
        ListEmptyComponent={<Empty>Nema modela za ovu marku.</Empty>}
        renderItem={({ item: m }) => item(modelName(m), [yearsLabel(m.year_from, m.year_to), m.type_count ? `${m.type_count} motora` : ''].filter(Boolean).join(' · ') || null,
          () => { setModel(m); setQ(''); })}
      />
    );
  } else {
    list = (
      <FlatList
        data={types}
        keyExtractor={(t) => String(t.id)}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={(
          <View>
            {item(mode === 'filter' ? `Svi motori – ${model!.name}` : 'Cijeli model (svi motori)',
              mode === 'filter' ? 'Prikaži dijelove za cijeli model' : 'Dio odgovara za sve motore ovog modela, i one koji će se tek dodati',
              () => onPick({ kind: 'model', make: make!, model: model! }), true)}
            {mode === 'editor' ? (
              <View style={{ padding: 12 }}>
                <Button title="Novi motor za ovaj model" icon="add" variant="secondary" small onPress={() => setNewType(true)} />
              </View>
            ) : null}
          </View>
        )}
        ListEmptyComponent={<Empty>Za ovaj model još nema unesenih motora.</Empty>}
        renderItem={({ item: t }) => item(vehicleLabel(t), [t.engine_code, t.fuel, t.ccm ? `${t.ccm} ccm` : ''].filter(Boolean).join(' · ') || null,
          () => onPick({ kind: 'type', make: make!, model: model!, type: t }))}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {crumb}
      {step !== 'type' ? (
        <SearchBar value={q} onChangeText={setQ} placeholder={step === 'make' ? 'Traži marku…' : 'Traži model…'} style={{ marginHorizontal: 12, marginBottom: 8 }} />
      ) : null}
      {current.error ? <Empty>{current.error.message}</Empty> : waiting ? <Loading /> : list}
      {model ? (
        <FormModal
          visible={newType}
          title={`Novi motor – ${make!.name} ${model.name}`}
          okText="Dodaj motor"
          onClose={() => setNewType(false)}
          fields={[
            { name: 'name', label: 'Tip / motor', required: true, placeholder: 'npr. 2.0 TDI' },
            { name: 'engine_code', label: 'Oznaka motora', placeholder: 'npr. DTTA' },
            { name: 'fuel', label: 'Gorivo', type: 'select', options: FUELS.map((v) => ({ value: v, label: v || '—' })) },
            { name: 'power_kw', label: 'Snaga (kW)', type: 'number' },
            { name: 'ccm', label: 'Obujam (ccm)', type: 'number' },
            { name: 'year_from', label: 'Godina od', type: 'number' },
            { name: 'year_to', label: 'Godina do', type: 'number' },
          ]}
          onSubmit={async (d) => {
            const id = await saveType({ ...d, name: d.name, model_id: model.id });
            bump();
            const t = (await listTypes(model.id)).find((x) => x.id === id);
            notify('Motor je dodan.');
            if (t) onPick({ kind: 'type', make: make!, model, type: t });
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  crumb: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8, gap: 4 },
  backBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  backText: { color: colors.blue, fontSize: 15, fontWeight: '600' },
  crumbTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  item: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 16, backgroundColor: colors.card,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  itemTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  itemSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
});
