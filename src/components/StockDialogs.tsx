import { StyleSheet, Text, View } from 'react-native';
import { adjustStock, countStock, listLocations, transferStock } from '@/api';
import { locationLabel, partLocations } from '@/logic/labels';
import { fmtMoney, fmtNum } from '@/logic/text';
import { useApi, usePermissions } from '@/store';
import type { PartLocation } from '@/types';
import { FormModal, type FormFieldDef } from './modals';
import { colors, notify } from './ui';

interface P { id: number; name: string; quantity: number; price: number; location: string | null; locations?: PartLocation[] }
type DialogProps = { part: P; visible: boolean; onClose: () => void; onDone: () => void };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const qtyAt = (list: PartLocation[], location: string) => list.find((l) => same(l.location, location))?.quantity ?? 0;
const toOption = (l: PartLocation) => ({ value: l.location, label: locationLabel(l.location), subtitle: `${fmtNum(l.quantity)} kom ovog dijela` });

/** Lokacije ovog dijela, a iza njih sve ostale iz šifrarnika (novu upisom može dodati samo administrator) */
function useLocationOptions(own: PartLocation[], visible: boolean) {
  const all = useApi(visible ? listLocations : null, [visible]).data ?? [];
  return [...own.map(toOption), ...all.filter((l) => !own.some((o) => same(o.location, l.name))).map((l) => ({ value: l.name, label: l.name, subtitle: l.note }))];
}

/** Ulaz / izlaz: lokacija, količina i napomena; zaliha se mijenja tek nakon potvrde. */
export function StockMoveModal({ part, sign, visible, onClose, onDone }: DialogProps & { sign: 1 | -1 }) {
  const isIn = sign > 0;
  const { isAdmin } = usePermissions();
  const own = partLocations(part);
  const options = useLocationOptions(own, visible && isIn);
  const stocked = own.filter((l) => l.quantity > 0);
  const next = (v: Record<string, string>) => qtyAt(own, v.location) + sign * (parseInt(v.qty, 10) || 0);
  const locationField: FormFieldDef = isIn
    ? { name: 'location', label: 'Lokacija', type: 'select', options, allowNew: isAdmin, value: own[0].location }
    : { name: 'location', label: 'Lokacija', type: 'select', options: stocked.map(toOption), value: (stocked[0] ?? own[0]).location };
  return (
    <FormModal
      visible={visible}
      title={`${isIn ? 'Ulaz' : 'Izlaz'} – ${part.name}`}
      okText={isIn ? 'Potvrdi ulaz' : 'Potvrdi izlaz'}
      okVariant={isIn ? 'green' : 'orange'}
      onClose={onClose}
      fields={[
        locationField,
        { name: 'qty', label: 'Količina (kom)', type: 'number', required: true, value: 1 },
        { name: 'note', label: 'Napomena', placeholder: isIn ? 'npr. primka / račun dobavljača br.' : 'npr. račun br.' },
      ]}
      canSubmit={(v) => (parseInt(v.qty, 10) || 0) >= 1 && next(v) >= 0}
      renderExtra={(v) => {
        const qty = parseInt(v.qty, 10) || 0;
        const n = next(v);
        const have = qtyAt(own, v.location);
        return (
          <View style={[styles.preview, n < 0 && styles.bad]}>
            {n < 0 ? (
              <Text style={styles.badText}>Nedovoljna zaliha – {locationLabel(v.location)}: {fmtNum(have)} kom.</Text>
            ) : (
              <>
                <Text style={styles.text}>
                  {locationLabel(v.location)}: <Text style={styles.b}>{fmtNum(have)} kom</Text> → <Text style={styles.b}>{fmtNum(n)} kom</Text>
                  {part.price && qty ? <Text style={{ color: colors.muted }}>{`  ·  vrijednost ${fmtMoney(qty * part.price)}`}</Text> : null}
                </Text>
                {part.quantity !== have ? <Text style={styles.total}>Ukupno: {fmtNum(part.quantity)} → {fmtNum(part.quantity + sign * qty)} kom</Text> : null}
              </>
            )}
          </View>
        );
      }}
      onSubmit={async (v) => {
        const qty = parseInt(v.qty, 10);
        if (!qty || qty < 1) throw new Error('Unesite količinu veću od 0.');
        const nq = await adjustStock(part.id, sign * qty, v.note, v.location);
        notify(`${isIn ? 'Ulaz' : 'Izlaz'} upisan: ${isIn ? '+' : '−'}${qty} kom (ukupno ${nq} kom)`);
        onDone();
      }}
    />
  );
}

/** Inventura: upis prebrojane količine na jednoj lokaciji. */
export function StockCountModal({ part, visible, onClose, onDone }: DialogProps) {
  const { isAdmin } = usePermissions();
  const own = partLocations(part);
  const options = useLocationOptions(own, visible);
  return (
    <FormModal
      visible={visible}
      title={`Inventura – ${part.name}`}
      okText="Upiši inventuru"
      onClose={onClose}
      derive={(name, v): Record<string, string> => (name === 'location' ? { counted: String(qtyAt(own, v)) } : {})}
      fields={[
        { name: 'location', label: 'Lokacija', type: 'select', options, allowNew: isAdmin, value: own[0].location },
        { name: 'counted', label: 'Prebrojana količina na toj lokaciji (kom)', type: 'number', required: true, value: own[0].quantity,
          hint: 'Razlika se bilježi kao inventura.' },
        { name: 'note', label: 'Napomena', placeholder: 'npr. godišnja inventura' },
      ]}
      renderExtra={(v) => (
        <View style={styles.preview}>
          <Text style={styles.text}>U programu – {locationLabel(v.location)}: <Text style={styles.b}>{fmtNum(qtyAt(own, v.location))} kom</Text></Text>
          {own.length > 1 ? <Text style={styles.total}>Ukupno na svim lokacijama: {fmtNum(part.quantity)} kom</Text> : null}
        </View>
      )}
      onSubmit={async (v) => {
        const r = await countStock(part.id, v.counted, v.note, v.location);
        notify(r.difference
          ? `Inventura upisana: ${r.difference > 0 ? '+' : ''}${r.difference} kom (ukupno ${r.quantity} kom)`
          : 'Inventura upisana: stanje potvrđeno.');
        onDone();
      }}
    />
  );
}

/** Premještaj na drugu lokaciju: ukupna količina ostaje ista. */
export function StockTransferModal({ part, visible, onClose, onDone }: DialogProps) {
  const { isAdmin } = usePermissions();
  const own = partLocations(part);
  const stocked = own.filter((l) => l.quantity > 0);
  const options = useLocationOptions(own, visible).filter((o) => o.value !== '');
  const start = stocked[0] ?? own[0];
  const qty = (v: Record<string, string>) => parseInt(v.qty, 10) || 0;
  const valid = (v: Record<string, string>) => !!v.to && !same(v.from, v.to) && qty(v) >= 1 && qty(v) <= qtyAt(own, v.from);
  return (
    <FormModal
      visible={visible}
      title={`Premještaj – ${part.name}`}
      okText="Premjesti"
      onClose={onClose}
      derive={(name, v): Record<string, string> => (name === 'from' ? { qty: String(qtyAt(own, v)) } : {})}
      fields={[
        { name: 'from', label: 'S lokacije', type: 'select', options: stocked.map(toOption), value: start.location },
        { name: 'to', label: 'Na lokaciju', type: 'select', required: true, options, allowNew: isAdmin, value: '' },
        { name: 'qty', label: 'Količina (kom)', type: 'number', required: true, value: start.quantity },
        { name: 'note', label: 'Napomena' },
      ]}
      canSubmit={valid}
      renderExtra={(v) => {
        const have = qtyAt(own, v.from);
        if (v.to && same(v.from, v.to)) return <View style={[styles.preview, styles.bad]}><Text style={styles.badText}>Odaberite dvije različite lokacije.</Text></View>;
        if (qty(v) > have) return <View style={[styles.preview, styles.bad]}><Text style={styles.badText}>Nedovoljna zaliha – {locationLabel(v.from)}: {fmtNum(have)} kom.</Text></View>;
        return (
          <View style={styles.preview}>
            <Text style={styles.text}>{locationLabel(v.from)}: <Text style={styles.b}>{fmtNum(have)}</Text> → <Text style={styles.b}>{fmtNum(have - qty(v))} kom</Text></Text>
            {v.to ? <Text style={styles.text}>{v.to}: <Text style={styles.b}>{fmtNum(qtyAt(own, v.to))}</Text> → <Text style={styles.b}>{fmtNum(qtyAt(own, v.to) + qty(v))} kom</Text></Text> : null}
          </View>
        );
      }}
      onSubmit={async (v) => {
        await transferStock(part.id, { from: v.from, to: v.to, quantity: qty(v), note: v.note });
        notify(`Premješteno: ${qty(v)} kom, ${locationLabel(v.from)} → ${v.to}`);
        onDone();
      }}
    />
  );
}

const styles = StyleSheet.create({
  preview: { backgroundColor: colors.card, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: colors.border },
  bad: { backgroundColor: colors.dangerSoft, borderColor: '#F5C9B5' },
  text: { fontSize: 15, color: colors.text },
  total: { fontSize: 13, color: colors.muted, marginTop: 4 },
  badText: { fontSize: 15, color: colors.danger, fontWeight: '600' },
  b: { fontWeight: '800' },
});
