import { StyleSheet, Text, View } from 'react-native';
import { adjustStock, countStock } from '@/api';
import { fmtMoney, fmtNum } from '@/logic/text';
import { FormModal } from './modals';
import { colors, notify } from './ui';

interface P { id: number; name: string; quantity: number; price: number }

/** Ulaz / izlaz: količina i napomena; zaliha se mijenja tek nakon potvrde. */
export function StockMoveModal({ part, sign, visible, onClose, onDone }: {
  part: P; sign: 1 | -1; visible: boolean; onClose: () => void; onDone: () => void;
}) {
  const isIn = sign > 0;
  const next = (v: Record<string, string>) => part.quantity + sign * (parseInt(v.qty, 10) || 0);
  return (
    <FormModal
      visible={visible}
      title={`${isIn ? 'Ulaz' : 'Izlaz'} – ${part.name}`}
      okText={isIn ? 'Potvrdi ulaz' : 'Potvrdi izlaz'}
      okVariant={isIn ? 'green' : 'orange'}
      onClose={onClose}
      fields={[
        { name: 'qty', label: 'Količina (kom)', type: 'number', required: true, value: 1 },
        { name: 'note', label: 'Napomena', placeholder: isIn ? 'npr. primka / račun dobavljača br.' : 'npr. račun br.' },
      ]}
      canSubmit={(v) => (parseInt(v.qty, 10) || 0) >= 1 && next(v) >= 0}
      renderExtra={(v) => {
        const qty = parseInt(v.qty, 10) || 0;
        const n = next(v);
        return (
          <View style={[styles.preview, n < 0 && styles.bad]}>
            {n < 0 ? (
              <Text style={styles.badText}>Nedovoljna zaliha – trenutno je {fmtNum(part.quantity)} kom.</Text>
            ) : (
              <Text style={styles.text}>
                Stanje: <Text style={styles.b}>{fmtNum(part.quantity)} kom</Text> → <Text style={styles.b}>{fmtNum(n)} kom</Text>
                {part.price && qty ? <Text style={{ color: colors.muted }}>{`  ·  vrijednost ${fmtMoney(qty * part.price)}`}</Text> : null}
              </Text>
            )}
          </View>
        );
      }}
      onSubmit={async (v) => {
        const qty = parseInt(v.qty, 10);
        if (!qty || qty < 1) throw new Error('Unesite količinu veću od 0.');
        if (!isIn && qty > part.quantity) throw new Error(`Nedovoljna zaliha (trenutno ${part.quantity} kom).`);
        const nq = await adjustStock(part.id, sign * qty, v.note);
        notify(`${isIn ? 'Ulaz' : 'Izlaz'} upisan: ${isIn ? '+' : '−'}${qty} kom (stanje ${nq} kom)`);
        onDone();
      }}
    />
  );
}

/** Inventura: upis prebrojane količine. */
export function StockCountModal({ part, visible, onClose, onDone }: { part: P; visible: boolean; onClose: () => void; onDone: () => void }) {
  return (
    <FormModal
      visible={visible}
      title={`Inventura – ${part.name}`}
      okText="Upiši inventuru"
      onClose={onClose}
      fields={[
        { name: 'counted', label: 'Prebrojana količina (kom)', type: 'number', required: true, value: part.quantity,
          hint: `Trenutno stanje u programu: ${part.quantity} kom. Razlika se bilježi kao inventura.` },
        { name: 'note', label: 'Napomena', placeholder: 'npr. godišnja inventura' },
      ]}
      onSubmit={async (v) => {
        const r = await countStock(part.id, v.counted, v.note);
        notify(r.difference
          ? `Inventura upisana: ${r.difference > 0 ? '+' : ''}${r.difference} kom (stanje ${r.quantity} kom)`
          : 'Inventura upisana: stanje potvrđeno.');
        onDone();
      }}
    />
  );
}

const styles = StyleSheet.create({
  preview: { backgroundColor: colors.card, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: colors.border },
  bad: { backgroundColor: colors.dangerSoft, borderColor: '#F5C9B5' },
  text: { fontSize: 15, color: colors.text },
  badText: { fontSize: 15, color: colors.danger, fontWeight: '600' },
  b: { fontWeight: '800' },
});
