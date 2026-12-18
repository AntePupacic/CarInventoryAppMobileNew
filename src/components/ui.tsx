import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, TextInput, ToastAndroid, View,
  type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fmtNum } from '@/logic/text';

export const colors = {
  bg: '#F3F5F9',
  card: '#FFFFFF',
  text: '#1C2533',
  muted: '#6B778A',
  border: '#E2E7EF',
  navy: '#0F2742',
  navy2: '#173A5E',
  primary: '#D31F2E',
  primarySoft: '#FDECEE',
  blue: '#2563EB',
  blueSoft: '#E8EFFD',
  green: '#15803D',
  greenSoft: '#E7F5EC',
  orange: '#C2570C',
  orangeSoft: '#FFF3E8',
  violet: '#7C3AED',
  violetSoft: '#F1EAFE',
  gray: '#6B778A',
  graySoft: '#EEF1F6',
  danger: '#C2410C',
  dangerSoft: '#FDEDE4',
};

export type Tone = 'blue' | 'green' | 'orange' | 'violet' | 'gray' | 'red';
const toneColors: Record<Tone, [string, string]> = {
  blue: [colors.blue, colors.blueSoft],
  green: [colors.green, colors.greenSoft],
  orange: [colors.orange, colors.orangeSoft],
  violet: [colors.violet, colors.violetSoft],
  gray: [colors.gray, colors.graySoft],
  red: [colors.primary, colors.primarySoft],
};

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Razmak na dnu popisa da zadnji element ne završi ispod Androidove navigacijske trake. */
export function useBottomPadding(extra = 32): number {
  return useSafeAreaInsets().bottom + extra;
}

/** Kratka poruka u pregledniku (Alert na webu ne radi) – nestaje nakon 2,5 s. */
function webToast(msg: string) {
  const el = document.createElement('div');
  el.textContent = msg;
  Object.assign(el.style, {
    position: 'fixed', left: '50%', bottom: '32px', transform: 'translateX(-50%)', zIndex: '99999', maxWidth: '90vw',
    background: 'rgba(15,39,66,0.95)', color: '#fff', padding: '10px 16px', borderRadius: '10px', fontFamily: 'sans-serif',
    fontSize: '14px', boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
  });
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}

/** Kratka poruka (Android: toast, iOS: obavijest, web: toast). */
export function notify(msg: string) {
  if (Platform.OS === 'android') ToastAndroid.show(msg, ToastAndroid.SHORT);
  else if (Platform.OS === 'web') webToast(msg);
  else Alert.alert('', msg);
}

export function showError(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (Platform.OS === 'web') window.alert(`Greška: ${msg}`);
  else Alert.alert('Greška', msg);
}

/** Potvrda prije brisanja i sl. */
export function confirm(message: string, okText = 'Obriši', destructive = true): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => {
    Alert.alert('Potvrda', message, [
      { text: 'Odustani', style: 'cancel', onPress: () => resolve(false) },
      { text: okText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

export function Button({
  title, onPress, variant = 'primary', disabled, style, icon, small,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'navy' | 'green' | 'orange' | 'ghost';
  disabled?: boolean;
  style?: ViewStyle;
  icon?: IconName;
  small?: boolean;
}) {
  const map: Record<string, [string, string]> = {
    primary: [colors.primary, '#fff'],
    navy: [colors.navy, '#fff'],
    green: [colors.green, '#fff'],
    orange: [colors.orange, '#fff'],
    secondary: [colors.graySoft, colors.text],
    danger: [colors.dangerSoft, colors.danger],
    ghost: ['transparent', colors.navy],
  };
  const [bg, fg] = map[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.button, small && s.buttonSmall, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 }, style]}
    >
      {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <Text style={[s.buttonText, small && s.buttonTextSmall, { color: fg }]} numberOfLines={1}>{title}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Label({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <Text style={[s.label, style]}>{children}</Text>;
}

export function Field({ label, hint, required, ...props }: TextInputProps & { label?: string; hint?: string; required?: boolean }) {
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Label>{label}{required ? ' *' : ''}</Label> : null}
      <TextInput placeholderTextColor={colors.muted} {...props} style={[s.input, props.multiline && { minHeight: 70, textAlignVertical: 'top' }, props.style]} />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

/** Polje koje otvara izbor (izgleda kao Field). */
export function SelectField({
  label, value, placeholder = '— odaberi —', onPress, required, onClear,
}: { label?: string; value: string | null | undefined; placeholder?: string; onPress: () => void; required?: boolean; onClear?: () => void }) {
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Label>{label}{required ? ' *' : ''}</Label> : null}
      <Pressable onPress={onPress} style={({ pressed }) => [s.input, s.select, pressed && { opacity: 0.8 }]}>
        <Text style={[s.selectText, !value && { color: colors.muted }]} numberOfLines={1}>{value || placeholder}</Text>
        {value && onClear ? (
          <Pressable onPress={onClear} hitSlop={10}><Ionicons name="close-circle" size={20} color={colors.muted} /></Pressable>
        ) : (
          <Ionicons name="chevron-down" size={18} color={colors.muted} />
        )}
      </Pressable>
    </View>
  );
}

export function Segmented<T extends string | number>({
  options, value, onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.segmented}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={String(o.value)} onPress={() => onChange(o.value)} style={[s.segment, active && s.segmentActive]}
            accessibilityState={{ selected: active }}>
            <Text style={[s.segmentText, active && s.segmentTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable style={s.toggleRow} onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <Text style={s.toggleLabel}>{label}</Text>
      <View style={[s.toggle, value && s.toggleOn]}>
        <View style={[s.knob, value && s.knobOn]} />
      </View>
    </Pressable>
  );
}

export function Checkbox({ label, value, onChange, right }: { label: string; value: boolean; onChange: (v: boolean) => void; right?: ReactNode }) {
  return (
    <Pressable style={s.checkRow} onPress={() => onChange(!value)} accessibilityRole="checkbox" accessibilityState={{ checked: value }}>
      <Ionicons name={value ? 'checkbox' : 'square-outline'} size={22} color={value ? colors.primary : colors.muted} />
      <Text style={s.checkLabel}>{label}</Text>
      {right}
    </Pressable>
  );
}

export function Tag({ label, tone = 'gray', style }: { label: string; tone?: Tone; style?: ViewStyle }) {
  const [fg, bg] = toneColors[tone];
  return (
    <View style={[s.tag, { backgroundColor: bg }, style]}>
      <Text style={[s.tagText, { color: fg }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export function Chip({ label, onRemove, tone = 'gray', icon }: { label: string; onRemove?: () => void; tone?: Tone; icon?: IconName }) {
  const [fg, bg] = toneColors[tone];
  return (
    <View style={[s.chip, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={14} color={fg} /> : null}
      <Text style={[s.chipText, { color: fg }]} numberOfLines={1}>{label}</Text>
      {onRemove ? (
        <Pressable onPress={onRemove} hitSlop={10} accessibilityLabel={`Ukloni ${label}`}>
          <Ionicons name="close" size={16} color={fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function StockBadge({ quantity, min }: { quantity: number; min: number }) {
  const tone: Tone = quantity <= 0 ? 'red' : quantity <= min ? 'orange' : 'green';
  return <Tag label={`${fmtNum(quantity)} kom`} tone={tone} />;
}

export function Empty({ children }: { children: ReactNode }) {
  return <Text style={s.empty}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <Text style={[s.muted, style]}>{children}</Text>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={s.sectionRow}>
      <Text style={s.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

/** Redak popisa s naslovom, podnaslovom i strelicom. */
export function ListItem({
  title, subtitle, onPress, right, icon, active, indent = 0, onLongPress,
}: {
  title: string; subtitle?: string | null; onPress?: () => void; right?: ReactNode; icon?: IconName; active?: boolean; indent?: number;
  onLongPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      style={({ pressed }) => [s.listItem, { paddingLeft: 14 + indent * 16 }, active && s.listItemActive, pressed && { backgroundColor: colors.bg }]}
    >
      {icon ? <Ionicons name={icon} size={20} color={active ? colors.primary : colors.navy2} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[s.listTitle, active && { color: colors.primary }]} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={s.listSub} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.muted} /> : null)}
    </Pressable>
  );
}

export function SearchBar({ value, onChangeText, placeholder, autoFocus, style }: {
  value: string; onChangeText: (s: string) => void; placeholder: string; autoFocus?: boolean; style?: ViewStyle;
}) {
  return (
    <View style={[s.search, style]}>
      <Ionicons name="search" size={18} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={s.searchInput}
        autoCorrect={false}
        autoCapitalize="none"
        autoFocus={autoFocus}
        returnKeyType="search"
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityLabel="Očisti pretragu">
          <Ionicons name="close-circle" size={18} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function IconButton({ icon, onPress, color = '#fff', label, size = 24 }: { icon: IconName; onPress: () => void; color?: string; label: string; size?: number }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} style={{ padding: 4 }}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Loading({ text }: { text?: string }) {
  return (
    <View style={s.loading}>
      <ActivityIndicator size="large" color={colors.primary} />
      {text ? <Text style={s.loadingText}>{text}</Text> : null}
    </View>
  );
}

/** Ključ – vrijednost (specifikacija, podaci o dijelu). */
export function KV({ k, v, missing }: { k: string; v: ReactNode; missing?: boolean }) {
  return (
    <View style={s.kv}>
      <Text style={[s.kvKey, missing && { color: colors.muted }]}>{k}</Text>
      {typeof v === 'string' || typeof v === 'number' ? <Text style={[s.kvVal, missing && { color: colors.muted }]}>{v}</Text> : v}
    </View>
  );
}

const s = StyleSheet.create({
  button: { flexDirection: 'row', gap: 8, paddingVertical: 13, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  buttonSmall: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, gap: 6 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  buttonTextSmall: { fontSize: 14 },
  card: {
    backgroundColor: colors.card, borderRadius: 14, padding: 14, marginBottom: 12,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  label: { fontSize: 12, fontWeight: '700', color: colors.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  hint: { fontSize: 12, color: colors.muted, marginTop: 4 },
  input: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, color: colors.text,
  },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  selectText: { flex: 1, fontSize: 16, color: colors.text },
  segmented: { flexDirection: 'row', backgroundColor: '#E4E8EF', borderRadius: 10, padding: 3, marginBottom: 14 },
  segment: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center', paddingHorizontal: 4 },
  segmentActive: { backgroundColor: colors.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, elevation: 1 },
  segmentText: { fontSize: 14, color: colors.muted, fontWeight: '500' },
  segmentTextActive: { color: colors.text, fontWeight: '700' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  toggleLabel: { fontSize: 16, color: colors.text, flex: 1, paddingRight: 8 },
  toggle: { width: 50, height: 30, borderRadius: 15, backgroundColor: '#CDD3DC', padding: 3 },
  toggleOn: { backgroundColor: colors.primary },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' },
  knobOn: { transform: [{ translateX: 20 }] },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  checkLabel: { flex: 1, fontSize: 15, color: colors.text },
  tag: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { fontSize: 12, fontWeight: '700' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, maxWidth: '100%' },
  chipText: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  empty: { color: colors.muted, textAlign: 'center', paddingVertical: 24, fontSize: 15, paddingHorizontal: 16 },
  muted: { color: colors.muted, fontSize: 13 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: colors.navy, textTransform: 'uppercase', letterSpacing: 0.5 },
  listItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingRight: 12, backgroundColor: colors.card,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  listItemActive: { backgroundColor: colors.primarySoft },
  listTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  listSub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 14,
    borderWidth: 1, borderColor: colors.border,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 10, color: colors.text },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, backgroundColor: colors.bg },
  loadingText: { color: colors.muted, fontSize: 15 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  kvKey: { fontSize: 14, color: colors.muted, flex: 1 },
  kvVal: { fontSize: 14, color: colors.text, fontWeight: '600', flex: 1, textAlign: 'right' },
});
