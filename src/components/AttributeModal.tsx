import { saveAttribute } from '@/api';
import { DATA_TYPES } from '@/logic/labels';
import type { Attribute, DataType } from '@/types';
import { FormModal } from './modals';
import { Muted, notify } from './ui';

/** Nova karakteristika ili uređivanje postojeće. */
export function AttributeModal({ attribute, visible, onClose, onSaved }: {
  attribute: Attribute | null; visible: boolean; onClose: () => void; onSaved: (id: number) => void;
}) {
  return (
    <FormModal
      visible={visible}
      title={attribute ? `Uredi karakteristiku – ${attribute.name}` : 'Nova karakteristika'}
      onClose={onClose}
      fields={[
        { name: 'name', label: 'Naziv', required: true, value: attribute?.name, placeholder: 'npr. Promjer' },
        { name: 'unit', label: 'Mjerna jedinica', value: attribute?.unit, placeholder: 'npr. mm, Ah, l' },
        { name: 'data_type', label: 'Vrsta vrijednosti', type: 'select', value: attribute?.data_type || 'text',
          options: (Object.keys(DATA_TYPES) as DataType[]).map((k) => ({ value: k, label: DATA_TYPES[k] })) },
        { name: 'options', label: 'Moguće vrijednosti (jedna po retku)', type: 'textarea', value: (attribute?.options || []).join('\n'),
          hint: 'Koristi se samo za vrstu „Izbor s popisa”.' },
      ]}
      renderExtra={(v) => (v.data_type === 'select' && !v.options.trim()
        ? <Muted>Za izbor s popisa upišite barem jednu moguću vrijednost.</Muted> : null)}
      onSubmit={async (d) => {
        const id = await saveAttribute({ id: attribute?.id, name: d.name, unit: d.unit, data_type: d.data_type, options: d.options.split('\n') });
        notify('Karakteristika je spremljena.');
        onSaved(id);
      }}
    />
  );
}
