import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState, type ReactNode } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fold } from '@/logic/text';
import { Button, colors, Empty, Field, SearchBar, SelectField, showError } from './ui';

/** Modalni prozor preko cijelog ekrana sa zaglavljem (naslov + zatvori). */
export function Sheet({ visible, title, onClose, children, footer }: {
  visible: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen" statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[st.head, { paddingTop: insets.top + 10 }]}>
          <Text style={st.title} numberOfLines={1}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Zatvori">
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
        </View>
        <View style={{ flex: 1 }}>{children}</View>
        {footer ? <View style={[st.footer, { paddingBottom: insets.bottom + 12 }]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface Option<T> { value: T; label: string; subtitle?: string | null; depth?: number }

/** Izbor s popisa (s pretragom kad je popis dug). */
export function SelectModal<T>(props: {
  visible: boolean; title: string; options: Option<T>[]; value?: T | null; onSelect: (v: T) => void; onClose: () => void;
  searchPlaceholder?: string; emptyText?: string; header?: ReactNode;
  /** dopušta upis vrijednosti koje nema na popisu */
  onNew?: (text: string) => void;
}) {
  // sadržaj se montira tek kad se prozor otvori, pa pretraga svaki put kreće ispočetka
  return (
    <Sheet visible={props.visible} title={props.title} onClose={props.onClose}>
      <SelectBody {...props} />
    </Sheet>
  );
}

function SelectBody<T>({
  options, value, onSelect, searchPlaceholder = 'Traži…', emptyText = 'Nema rezultata.', header, onNew,
}: {
  options: Option<T>[]; value?: T | null; onSelect: (v: T) => void; searchPlaceholder?: string; emptyText?: string; header?: ReactNode;
  onNew?: (text: string) => void;
}) {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const f = fold(q.trim());
    return f ? options.filter((o) => fold(`${o.label} ${o.subtitle || ''}`).includes(f)) : options;
  }, [q, options]);
  const insets = useSafeAreaInsets();
  const text = q.trim();
  const canAdd = !!onNew && !!text && !options.some((o) => o.label.toLowerCase() === text.toLowerCase());
  return (
    <>
      {options.length > 8 || onNew ? <SearchBar value={q} onChangeText={setQ} placeholder={searchPlaceholder} style={{ margin: 12 }} /> : null}
      {header}
      {canAdd ? (
        <Pressable onPress={() => onNew?.(text)} style={({ pressed }) => [st.option, { paddingLeft: 16, gap: 8 }, pressed && { backgroundColor: colors.bg }]}>
          <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
          <Text style={[st.optionText, { flex: 1, color: colors.primary, fontWeight: '700' }]}>Nova: „{text}”</Text>
        </Pressable>
      ) : null}
      <FlatList
        data={filtered}
        keyExtractor={(o, i) => `${String(o.value)}-${i}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={canAdd ? undefined : <Empty>{emptyText}</Empty>}
        renderItem={({ item }) => {
          const active = item.value === value;
          return (
            <Pressable
              onPress={() => onSelect(item.value)}
              style={({ pressed }) => [st.option, { paddingLeft: 16 + (q ? 0 : (item.depth || 0) * 18) }, active && st.optionActive, pressed && { backgroundColor: colors.bg }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[st.optionText, active && { color: colors.primary, fontWeight: '700' }, (item.depth || 0) === 0 && st.optionRoot]}>
                  {item.label}
                </Text>
                {item.subtitle ? <Text style={st.optionSub}>{item.subtitle}</Text> : null}
              </View>
              {active ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}
            </Pressable>
          );
        }}
      />
    </>
  );
}

export interface FormFieldDef {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'decimal' | 'password' | 'textarea' | 'select';
  options?: { value: string; label: string; subtitle?: string | null }[];
  /** select: dopušta i novu vrijednost, upisanu tekstom */
  allowNew?: boolean;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  value?: string | number | null;
}

type FormProps = {
  visible: boolean; title: string; fields: FormFieldDef[]; onSubmit: (values: Record<string, string>) => void | Promise<void>;
  onClose: () => void; okText?: string; okVariant?: 'primary' | 'green' | 'orange' | 'navy';
  renderExtra?: (values: Record<string, string>) => ReactNode; canSubmit?: (values: Record<string, string>) => boolean;
  /** promjena jednog polja može postaviti druga (npr. odabir lokacije -> njena količina) */
  derive?: (name: string, value: string) => Record<string, string>;
};

/**
 * Jednostavan obrazac u modalnom prozoru. onSubmit može baciti grešku (prikazuje se korisniku,
 * prozor ostaje otvoren). renderExtra prima trenutne vrijednosti (npr. pregled stanja zalihe).
 */
export function FormModal(props: FormProps) {
  // sadržaj se montira pri svakom otvaranju, pa polja uvijek kreću od zadanih vrijednosti
  return (
    <Sheet visible={props.visible} title={props.title} onClose={props.onClose}>
      <FormBody {...props} />
    </Sheet>
  );
}

function FormBody({ fields, onSubmit, onClose, okText = 'Spremi', okVariant = 'primary', renderExtra, canSubmit, derive }: FormProps) {
  const [values, setValues] = useState<Record<string, string>>(
    () => Object.fromEntries(fields.map((f) => [f.name, f.value === null || f.value === undefined ? '' : String(f.value)])),
  );
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<FormFieldDef | null>(null);
  const insets = useSafeAreaInsets();

  const set = (name: string, v: string) => setValues((cur) => ({ ...cur, [name]: v, ...derive?.(name, v) }));
  const submit = async () => {
    for (const f of fields) {
      if (f.required && !values[f.name]?.trim()) return showError(new Error(`Polje „${f.label}” je obavezno.`));
    }
    setBusy(true);
    try {
      await onSubmit(values);
      onClose();
    } catch (e) {
      showError(e);
      setBusy(false);
    }
  };

  return (
    <>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        {fields.map((f, i) => (f.type === 'select' ? (
          <SelectField key={f.name} label={f.label} required={f.required}
            value={f.options?.find((o) => o.value === values[f.name])?.label ?? (f.allowNew ? values[f.name] : undefined)} onPress={() => setPicker(f)} />
        ) : (
          <Field
            key={f.name}
            label={f.label}
            required={f.required}
            hint={f.hint}
            placeholder={f.placeholder}
            value={values[f.name]}
            onChangeText={(v) => set(f.name, v)}
            secureTextEntry={f.type === 'password'}
            autoCapitalize={f.type === 'password' ? 'none' : 'sentences'}
            autoCorrect={f.type !== 'password'}
            keyboardType={f.type === 'number' ? 'number-pad' : f.type === 'decimal' ? 'decimal-pad' : 'default'}
            multiline={f.type === 'textarea'}
            autoFocus={i === 0 && f.type !== 'textarea'}
            selectTextOnFocus={f.type === 'number'}
          />
        )))}
        {renderExtra?.(values)}
      </ScrollView>
      <View style={[st.footer, { paddingBottom: insets.bottom + 12, flexDirection: 'row', gap: 10 }]}>
        <Button title="Odustani" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button title={busy ? 'Spremam…' : okText} variant={okVariant} onPress={submit}
          disabled={busy || (canSubmit ? !canSubmit(values) : false)} style={{ flex: 2 }} />
      </View>
      <SelectModal
        visible={!!picker}
        title={picker?.label || ''}
        options={picker?.options || []}
        value={picker ? values[picker.name] : null}
        onSelect={(v) => { if (picker) set(picker.name, v); setPicker(null); }}
        onClose={() => setPicker(null)}
        onNew={picker?.allowNew ? (v) => { set(picker.name, v); setPicker(null); } : undefined}
        searchPlaceholder={picker?.allowNew ? 'Traži ili upiši novo…' : undefined}
      />
    </>
  );
}

const st = StyleSheet.create({
  head: { backgroundColor: colors.navy, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 14 },
  title: { flex: 1, color: '#fff', fontSize: 18, fontWeight: '700' },
  footer: { padding: 12, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  option: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingRight: 16, backgroundColor: colors.card,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  optionActive: { backgroundColor: colors.primarySoft },
  optionText: { fontSize: 15, color: colors.text },
  optionRoot: { fontWeight: '600' },
  optionSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
});
