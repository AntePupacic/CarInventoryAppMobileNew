import { useState } from 'react';
import { listLocations } from '@/api';
import { useApi, usePermissions } from '@/store';
import { SelectModal } from './modals';
import { SelectField } from './ui';

/** Odabir lokacije iz šifrarnika. Novu može dodati samo administrator (upisom u tražilicu); sprema se zajedno s dijelom. */
export function LocationField({ label, value, onChange }: { label?: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const { isAdmin } = usePermissions();
  const list = useApi(open ? listLocations : null, [open]).data ?? [];
  const pick = (v: string) => { onChange(v); setOpen(false); };
  return (
    <>
      <SelectField label={label} value={value || null} placeholder="Bez lokacije" onPress={() => setOpen(true)} onClear={() => onChange('')} />
      <SelectModal
        visible={open}
        title="Odaberi lokaciju"
        options={list.map((l) => ({ value: l.name, label: l.name, subtitle: l.note }))}
        value={value}
        onSelect={pick}
        onNew={isAdmin ? pick : undefined}
        onClose={() => setOpen(false)}
        searchPlaceholder={isAdmin ? 'Traži ili upiši novu, npr. A-01-03' : 'Traži lokaciju…'}
        emptyText={isAdmin ? 'Nema lokacija – upišite novu.' : 'Nema lokacija. Dodaje ih administrator.'}
      />
    </>
  );
}
