import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LocationField } from '@/components/LocationField';
import { SelectModal } from '@/components/modals';
import { Button, Card, colors, Field, Label, notify, SelectField, showError, useBottomPadding } from '@/components/ui';
import { VehicleQuery, type PickedVehicle } from '@/components/VehicleQuery';
import { createDonorVehicle, listAttributes } from '@/api';
import { useApi, useStore } from '@/store';

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.').replace(/\s/g, '')));

/** Unos cijelog vozila kao stavke inventara ("auto za dijelove VW Golf 7 1.6 TDI"). */
export default function NewDonorScreen() {
  const bump = useStore((s) => s.bump);
  const bottom = useBottomPadding();
  const [q, setQ] = useState('');
  const [vehicle, setVehicle] = useState<PickedVehicle | null>(null);
  const [f, setF] = useState({ vin: '', year: '', mileage: '', color: '', transmission: '', condition: '', price: '', location: '', description: '' });
  const [pick, setPick] = useState<'transmission' | 'condition' | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((cur) => ({ ...cur, [k]: v }));

  // dopuštene vrijednosti dolaze iz karakteristika kategorije "Vozila za dijelove"
  const attrs = useApi(listAttributes, []).data ?? [];
  const options = (name: string) => attrs.find((a) => a.name === name)?.options ?? [];
  const pickOptions = pick === 'transmission' ? options('Vrsta mjenjača') : pick === 'condition' ? options('Stanje vozila') : [];

  const vinUpper = f.vin.trim().toUpperCase();
  const vinError = vinUpper && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vinUpper)
    ? `VIN mora imati 17 znakova, slova bez I, O i Q (upisano ${vinUpper.length}).` : '';

  const save = async () => {
    if (!vehicle) return;
    setBusy(true);
    try {
      const r = await createDonorVehicle({
        ...(vehicle.kind === 'type' ? { vehicleTypeId: vehicle.id } : { vehicleModelId: vehicle.id }),
        vin: vinUpper || undefined, year: num(f.year), mileage_km: num(f.mileage), color: f.color.trim() || undefined,
        transmission: f.transmission || undefined, condition: f.condition || undefined, price: num(f.price),
        location: f.location.trim() || undefined, description: f.description.trim() || undefined,
      });
      bump();
      notify(`Dodano: ${r.name}`);
      router.replace({ pathname: '/donors/[id]', params: { id: String(r.id) } });
    } catch (e) {
      showError(e);
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: bottom }} keyboardShouldPersistTaps="handled">
        <Label>Vozilo *</Label>
        {vehicle ? (
          <Pressable onPress={() => setVehicle(null)} style={st.vehicle}>
            <View style={{ flex: 1 }}>
              <Text style={st.vehicleText}>{vehicle.kind === 'model' ? `${vehicle.label} – svi motori` : vehicle.label}</Text>
              {vehicle.kind === 'type' ? (
                <Text style={st.vehicleSub}>
                  {[vehicle.type.engine_code, vehicle.type.fuel, vehicle.type.ccm ? `${vehicle.type.ccm} ccm` : ''].filter(Boolean).join(' · ')}
                  {' '}– gorivo, oznaka i snaga motora upisuju se sami
                </Text>
              ) : <Text style={st.vehicleSub}>Motor nije odabran – vozilo se veže uz cijeli model</Text>}
            </View>
            <Text style={st.change}>promijeni</Text>
          </Pressable>
        ) : (
          <View style={{ marginBottom: 12 }}>
            <VehicleQuery q={q} onChangeQ={setQ} autoFocus placeholder="npr. vw golf 7 1.6tdi" onPick={setVehicle} limit={10} />
          </View>
        )}

        <Card style={{ marginTop: 4 }}>
          <Field label="VIN (broj šasije)" value={f.vin} onChangeText={set('vin')} autoCapitalize="characters" autoCorrect={false} maxLength={17}
            hint={vinError || 'Upisuje se i kao kataloški broj; isti VIN ne može se unijeti dvaput.'} />
          <View style={st.two}>
            <View style={{ flex: 1 }}><Field label="Godina proizvodnje" value={f.year} onChangeText={set('year')} keyboardType="number-pad" maxLength={4} /></View>
            <View style={{ flex: 1 }}><Field label="Kilometraža (km)" value={f.mileage} onChangeText={set('mileage')} keyboardType="number-pad" /></View>
          </View>
          <Field label="Boja" value={f.color} onChangeText={set('color')} placeholder="npr. Siva metalik" />
          <SelectField label="Mjenjač" value={f.transmission} onPress={() => setPick('transmission')} onClear={() => set('transmission')('')} />
          <SelectField label="Stanje vozila" value={f.condition} onPress={() => setPick('condition')} onClear={() => set('condition')('')} />
          <View style={st.two}>
            <View style={{ flex: 1 }}><Field label="Nabavna cijena (€)" value={f.price} onChangeText={set('price')} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><LocationField label="Lokacija" value={f.location} onChange={set('location')} /></View>
          </View>
          <Field label="Napomena" value={f.description} onChangeText={set('description')} multiline />
        </Card>

        <Button title={busy ? 'Spremam…' : 'Spremi vozilo'} icon="save-outline" onPress={save} disabled={busy || !vehicle || !!vinError} style={{ marginTop: 12 }} />
        {!vehicle ? <Text style={st.need}>Najprije upišite i odaberite vozilo.</Text> : null}
      </ScrollView>

      <SelectModal
        visible={pick !== null}
        title={pick === 'transmission' ? 'Mjenjač' : 'Stanje vozila'}
        options={pickOptions.map((o) => ({ value: o, label: o }))}
        value={pick ? f[pick] : null}
        onSelect={(v) => { if (pick) set(pick)(v); setPick(null); }}
        onClose={() => setPick(null)}
        emptyText="Karakteristika nije pronađena – pokrenite uvoz kataloga kategorija."
      />
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  vehicle: { backgroundColor: colors.navy, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  vehicleText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  vehicleSub: { color: '#AFC0D6', fontSize: 12, marginTop: 3 },
  change: { color: '#AFC0D6', fontSize: 13 },
  two: { flexDirection: 'row', gap: 10 },
  need: { color: colors.muted, textAlign: 'center', marginTop: 8, fontSize: 13 },
});
