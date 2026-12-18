import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '@/store';
import { Button, colors, Field } from './ui';

/** Prijava – bez nje se podaci ne prikazuju. */
export function LoginScreen() {
  const login = useStore((s) => s.login);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pwRef = useRef<ComponentRef<typeof TextInput>>(null);
  const insets = useSafeAreaInsets();

  const submit = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await login(username, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPassword('');
      setBusy(false);
      pwRef.current?.focus();
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.navy }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.wrap, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <Ionicons name="cog" size={64} color={colors.primary} />
          <Text style={styles.brandText}>Auto<Text style={{ fontWeight: '900' }}>Dijelovi</Text></Text>
          <Text style={styles.sub}>Inventar autodijelova</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.title}>Prijava</Text>
          <Field label="Korisničko ime" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false}
            returnKeyType="next" onSubmitEditing={() => pwRef.current?.focus()} autoComplete="username" />
          <View style={{ marginBottom: 12 }}>
            <Text style={styles.label}>LOZINKA</Text>
            <TextInput ref={pwRef} value={password} onChangeText={setPassword} secureTextEntry style={styles.input}
              autoCapitalize="none" autoCorrect={false} returnKeyType="go" onSubmitEditing={submit} autoComplete="password" />
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title={busy ? 'Prijava…' : 'Prijava'} onPress={submit} disabled={busy || !username || !password} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  brand: { alignItems: 'center', marginBottom: 28 },
  brandText: { color: '#fff', fontSize: 30, marginTop: 8 },
  sub: { color: '#AFC0D6', marginTop: 4, fontSize: 14 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 20 },
  title: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 16 },
  label: { fontSize: 12, fontWeight: '700', color: colors.muted, marginBottom: 6, letterSpacing: 0.4 },
  input: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, color: colors.text,
  },
  error: { color: colors.danger, backgroundColor: colors.dangerSoft, padding: 10, borderRadius: 8, marginBottom: 12, fontSize: 14 },
});
