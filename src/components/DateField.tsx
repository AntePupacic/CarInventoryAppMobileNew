import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { createElement, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { fmtDate, isoDate } from '@/logic/text';
import { colors, Label } from './ui';

const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : new Date();
};

/** Polje za datum ("YYYY-MM-DD" ili prazno). */
export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [iosOpen, setIosOpen] = useState(false);
  const open = () => {
    if (Platform.OS !== 'android') { setIosOpen((v) => !v); return; }
    DateTimePickerAndroid.open({
      value: parse(value),
      mode: 'date',
      onChange: (e, picked) => { if (e.type === 'set' && picked) onChange(isoDate(picked)); },
    });
  };
  if (Platform.OS === 'web') {
    // u pregledniku: ugrađeno HTML polje za datum (vrijednost je već YYYY-MM-DD)
    return (
      <View style={{ flex: 1, marginBottom: 12 }}>
        <Label>{label}</Label>
        {createElement('input', {
          type: 'date',
          value,
          'aria-label': label,
          onChange: (e: { target: { value: string } }) => onChange(e.target.value),
          style: {
            backgroundColor: colors.card, border: `1px solid ${colors.border}`, borderRadius: 10, padding: '10px 12px',
            fontSize: 15, color: colors.text, fontFamily: 'inherit',
          },
        })}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, marginBottom: 12 }}>
      <Label>{label}</Label>
      <View style={styles.row}>
        <Pressable onPress={open} style={({ pressed }) => [styles.field, pressed && { opacity: 0.7 }]} accessibilityRole="button">
          <Text style={[styles.text, !value && styles.placeholder]}>{value ? fmtDate(value) : '—'}</Text>
        </Pressable>
        {value ? (
          <Pressable onPress={() => onChange('')} hitSlop={8} accessibilityLabel={`Ukloni: ${label}`}>
            <Text style={styles.clear}>✕</Text>
          </Pressable>
        ) : null}
      </View>
      {Platform.OS === 'ios' && iosOpen ? (
        <DateTimePicker value={parse(value)} mode="date" display="inline" locale="hr-HR"
          onChange={(_, picked) => { if (picked) { onChange(isoDate(picked)); setIosOpen(false); } }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  field: { flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11 },
  text: { fontSize: 15, color: colors.text, fontWeight: '600' },
  placeholder: { color: colors.muted, fontWeight: '400' },
  clear: { color: colors.danger, fontSize: 16, fontWeight: '700', paddingHorizontal: 4 },
});
