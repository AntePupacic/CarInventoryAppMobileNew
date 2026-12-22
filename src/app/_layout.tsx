import { type ErrorBoundaryProps, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BackButton } from '@/components/BackButton';
import { LoginScreen } from '@/components/LoginScreen';
import { Button, colors, Empty, Loading } from '@/components/ui';
import { useStore } from '@/store';
import { Platform, Text, View } from 'react-native';
import { isUnavailable, SERVER_UNAVAILABLE } from '@/api';

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const user = useStore((s) => s.user);
  const role = user?.role ?? 'viewer';

  const [attempt, setAttempt] = useState(0);

  // Pri pokretanju: zapamćena prijava (obnavlja se token na poslužitelju)
  useEffect(() => {
    let alive = true;
    useStore.getState().restoreSession().then(
      () => { if (alive) setReady(true); },
      (e) => { if (alive) setError(isUnavailable(e) ? SERVER_UNAVAILABLE : e instanceof Error ? e.message : String(e)); },
    );
    return () => { alive = false; };
  }, [attempt]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" />
      {error ? (
        <ErrorScreen message={error} onRetry={() => { setError(null); setAttempt((n) => n + 1); }} />
      ) : !ready ? (
        <Loading text="Spajam se na poslužitelj…" />
      ) : !user ? (
        <LoginScreen />
      ) : (
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.navy },
            headerTintColor: '#fff',
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: colors.bg },
            ...(Platform.OS === 'web' ? { headerLeft: () => <BackButton /> } : {}),
          }}
        >
          <Stack.Screen name="index" options={{ title: 'Auto dijelovi Bogdan', headerLeft: undefined }} />
          <Stack.Screen name="category/[id]" options={{ title: 'Kategorija' }} />
          <Stack.Screen name="part/[id]" options={{ title: 'Dio' }} />
          <Stack.Screen name="part/edit" options={{ title: 'Dio' }} />
          <Stack.Screen name="stock" options={{ title: 'Povijest zaliha' }} />
          <Stack.Screen name="donors" options={{ title: 'Vozila za dijelove' }} />
          {/* unos novog vozila za dijelove – djelatnik i administrator */}
          <Stack.Protected guard={role === 'admin' || role === 'worker'}>
            <Stack.Screen name="donors/new" options={{ title: 'Novo vozilo za dijelove' }} />
          </Stack.Protected>
          <Stack.Screen name="donors/[id]" options={{ title: 'Vozilo za dijelove' }} />
          <Stack.Screen name="settings" options={{ title: 'Postavke' }} />
          {/* konfiguracija (kategorije, karakteristike, proizvođači, lokacije, vozila) – samo administrator */}
          <Stack.Protected guard={role === 'admin'}>
            <Stack.Screen name="admin/categories" options={{ title: 'Kategorije' }} />
            <Stack.Screen name="admin/category/[id]" options={{ title: 'Kategorija' }} />
            <Stack.Screen name="admin/attributes" options={{ title: 'Karakteristike' }} />
            <Stack.Screen name="admin/manufacturers" options={{ title: 'Proizvođači' }} />
            <Stack.Screen name="admin/locations" options={{ title: 'Lokacije' }} />
            <Stack.Screen name="admin/vehicles" options={{ title: 'Vozila' }} />
            <Stack.Screen name="admin/make/[id]" options={{ title: 'Modeli' }} />
            <Stack.Screen name="admin/model/[id]" options={{ title: 'Tipovi / motori' }} />
          </Stack.Protected>
        </Stack>
      )}
    </GestureHandlerRootView>
  );
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
      <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: 8 }}>{message}</Text>
      <Empty>Pokušajte ponovno za trenutak.</Empty>
      <Button title="Pokušaj ponovno" onPress={onRetry} />
    </View>
  );
}

/** Neočekivana greška pri prikazu ekrana – umjesto rušenja aplikacije prikazuje poruku. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ErrorScreen message={isUnavailable(error) ? SERVER_UNAVAILABLE : 'Došlo je do greške.'} onRetry={() => { void retry(); }} />;
}
