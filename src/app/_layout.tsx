import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { LoginScreen } from '@/components/LoginScreen';
import { Button, colors, Empty, Loading } from '@/components/ui';
import { useStore } from '@/store';
import { View } from 'react-native';

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const user = useStore((s) => s.user);

  const [attempt, setAttempt] = useState(0);

  // Pri pokretanju: zapamćena prijava (obnavlja se token na poslužitelju)
  useEffect(() => {
    let alive = true;
    useStore.getState().restoreSession().then(
      () => { if (alive) setReady(true); },
      (e) => { if (alive) setError(e instanceof Error ? e.message : String(e)); },
    );
    return () => { alive = false; };
  }, [attempt]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" />
      {error ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
          <Empty>Nije moguće spojiti se na poslužitelj: {error}</Empty>
          <Button title="Pokušaj ponovno" onPress={() => { setError(null); setAttempt((n) => n + 1); }} />
          <Button title="Prijava / promjena poslužitelja" variant="secondary" style={{ marginTop: 8 }}
            onPress={() => { useStore.getState().logout().finally(() => { setError(null); setReady(true); }); }} />
        </View>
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
          }}
        >
          <Stack.Screen name="index" options={{ title: 'Auto dijelovi' }} />
          <Stack.Screen name="category/[id]" options={{ title: 'Kategorija' }} />
          <Stack.Screen name="part/[id]" options={{ title: 'Dio' }} />
          <Stack.Screen name="part/edit" options={{ title: 'Dio' }} />
          <Stack.Screen name="stock" options={{ title: 'Povijest zaliha' }} />
          <Stack.Screen name="donors" options={{ title: 'Vozila za dijelove' }} />
          <Stack.Screen name="donors/new" options={{ title: 'Novo vozilo za dijelove' }} />
          <Stack.Screen name="donors/[id]" options={{ title: 'Vozilo za dijelove' }} />
          <Stack.Screen name="settings" options={{ title: 'Postavke' }} />
          <Stack.Screen name="admin/categories" options={{ title: 'Kategorije' }} />
          <Stack.Screen name="admin/category/[id]" options={{ title: 'Kategorija' }} />
          <Stack.Screen name="admin/attributes" options={{ title: 'Karakteristike' }} />
          <Stack.Screen name="admin/manufacturers" options={{ title: 'Proizvođači' }} />
          <Stack.Screen name="admin/vehicles" options={{ title: 'Vozila' }} />
          <Stack.Screen name="admin/make/[id]" options={{ title: 'Modeli' }} />
          <Stack.Screen name="admin/model/[id]" options={{ title: 'Tipovi / motori' }} />
        </Stack>
      )}
    </GestureHandlerRootView>
  );
}
