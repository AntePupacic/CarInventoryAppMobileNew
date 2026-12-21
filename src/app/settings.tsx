import Constants from 'expo-constants';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { FormModal, SelectModal } from '@/components/modals';
import { Button, Card, Checkbox, colors, confirm, Label, Muted, notify, SectionTitle, showError, Tag, useBottomPadding } from '@/components/ui';
import { createUser, getAppInfo, listUsers, ROLE_LABELS, setUserActive, setUserRole, type Role, type UserListItem } from '@/api';
import { fmtDateTime } from '@/logic/text';
import { useApi, usePermissions, useStore } from '@/store';

const ROLE_TONE = { admin: 'blue', worker: 'green', viewer: 'gray' } as const;
const ROLE_OPTIONS: { value: Role; label: string; subtitle: string }[] = [
  { value: 'admin', label: ROLE_LABELS.admin, subtitle: 'Sve: konfiguracija, uređivanje i brisanje dijelova, korisnici' },
  { value: 'worker', label: ROLE_LABELS.worker, subtitle: 'Pregled, dodavanje novih dijelova i promjena količine' },
  { value: 'viewer', label: ROLE_LABELS.viewer, subtitle: 'Samo pregled, bez ikakvih izmjena' },
];

export default function SettingsScreen() {
  const user = useStore((s) => s.user);
  const logout = useStore((s) => s.logout);
  const changePassword = useStore((s) => s.changePassword);
  const bump = useStore((s) => s.bump);
  const [pwOpen, setPwOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [roleFor, setRoleFor] = useState<UserListItem | null>(null);
  const bottom = useBottomPadding();
  const { role, isAdmin } = usePermissions();
  // popis korisnika smije vidjeti samo administrator (API ostalima vraća 403)
  const users = useApi(isAdmin ? listUsers : null, [isAdmin]);
  const info = useApi(getAppInfo, []);

  const logoutAll = async () => {
    if (!(await confirm('Odjaviti se sa svih uređaja? Svi uređaji (i ovaj) morat će se ponovno prijaviti.', 'Odjavi sve'))) return;
    await logout(true);
  };

  const toggleUser = async (id: number, username: string, active: boolean) => {
    if (!active && !(await confirm(`Deaktivirati korisnika „${username}”? Odmah će biti odjavljen sa svih uređaja.`, 'Deaktiviraj'))) return;
    try { await setUserActive(id, active); bump(); } catch (e) { showError(e); }
  };

  const changeRole = async (u: UserListItem, next: Role) => {
    if (next === u.role) return;
    if (!(await confirm(`Promijeniti ulogu korisnika „${u.username}” u „${ROLE_LABELS[next]}”? Korisnik će biti odjavljen i mora se ponovno prijaviti.`, 'Promijeni', false))) return;
    try {
      await setUserRole(u.id, next);
      bump();
      notify(`${u.username}: ${ROLE_LABELS[next]}`);
    } catch (e) { showError(e); }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: bottom }}>
      <SectionTitle>Korisnik</SectionTitle>
      <Card>
        <Label>Prijavljeni ste kao</Label>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{user?.username}</Text>
          <Tag label={ROLE_LABELS[role]} tone={ROLE_TONE[role]} />
        </View>
        {user?.last_login ? <Muted style={{ marginTop: 4 }}>Prethodna prijava: {fmtDateTime(user.last_login)}</Muted> : null}
        <View style={{ gap: 8, marginTop: 14 }}>
          <Button title="Promijeni lozinku" icon="key-outline" variant="secondary" onPress={() => setPwOpen(true)} />
          <Button title="Odjava" icon="log-out-outline" variant="danger" onPress={() => logout()} />
          <Button title="Odjava sa svih uređaja" icon="phone-portrait-outline" variant="ghost" onPress={logoutAll} />
        </View>
      </Card>

      {isAdmin ? (<>
      <SectionTitle right={<Button title="Novi korisnik" icon="add" variant="ghost" small onPress={() => setUserOpen(true)} />}>Korisnici</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {users.error ? <Muted>{users.error.message}</Muted> : !users.data ? <ActivityIndicator color={colors.primary} style={{ margin: 12 }} /> : users.data.map((u) => (
          <Checkbox
            key={u.id}
            label={u.username}
            value={u.is_active}
            onChange={(v) => toggleUser(u.id, u.username, v)}
            right={
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Pressable onPress={() => (u.id === user?.id ? notify('Ne možete mijenjati vlastitu ulogu.') : setRoleFor(u))} hitSlop={8}
                  accessibilityRole="button" accessibilityLabel={`Uloga korisnika ${u.username}: ${ROLE_LABELS[u.role]}`}>
                  <Tag label={`${ROLE_LABELS[u.role]}${u.id === user?.id ? '' : ' ▾'}`} tone={ROLE_TONE[u.role]} />
                </Pressable>
                <Text style={{ fontSize: 12, color: colors.muted }}>{u.last_login ? fmtDateTime(u.last_login) : 'nije se prijavio'}</Text>
              </View>
            }
          />
        ))}
      </Card>
      <Muted>Kvačica = korisnik se smije prijaviti. Dodirnite ulogu za promjenu. Administrator može sve; djelatnik dodaje nove dijelove i mijenja količine; „samo pregled” ne može ništa mijenjati.</Muted>
      </>) : null}

      <SectionTitle>O aplikaciji</SectionTitle>
      <Card>
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Auto dijelovi Bogdan</Text>
        <Muted>Verzija {Constants.expoConfig?.version ?? '1.0.0'}{info.data ? ` · API ${info.data.version}` : ''}</Muted>
      </Card>

      <FormModal
        visible={pwOpen}
        title="Promjena lozinke"
        okText="Promijeni lozinku"
        onClose={() => setPwOpen(false)}
        fields={[
          { name: 'current', label: 'Trenutna lozinka', type: 'password', required: true },
          { name: 'next', label: 'Nova lozinka', type: 'password', required: true, hint: 'Najmanje 6 znakova. Ostali uređaji bit će odjavljeni.' },
          { name: 'confirm', label: 'Ponovite novu lozinku', type: 'password', required: true },
        ]}
        onSubmit={async (d) => {
          if (d.next !== d.confirm) throw new Error('Nova lozinka i ponovljena lozinka se ne podudaraju.');
          await changePassword(d.current, d.next);
          notify('Lozinka je promijenjena.');
        }}
      />
      <FormModal
        visible={userOpen}
        title="Novi korisnik"
        okText="Dodaj korisnika"
        onClose={() => setUserOpen(false)}
        fields={[
          { name: 'username', label: 'Korisničko ime', required: true },
          { name: 'password', label: 'Lozinka', type: 'password', required: true, hint: 'Najmanje 6 znakova.' },
          { name: 'role', label: 'Uloga', type: 'select', required: true, value: 'worker', options: ROLE_OPTIONS.map(({ value, label }) => ({ value, label })) },
        ]}
        onSubmit={async (d) => {
          await createUser(d.username, d.password, d.role as Role);
          bump();
          notify('Korisnik je dodan.');
        }}
      />
      <SelectModal
        visible={!!roleFor}
        title={roleFor ? `Uloga: ${roleFor.username}` : 'Uloga'}
        options={ROLE_OPTIONS}
        value={roleFor?.role}
        onSelect={(r) => { const u = roleFor; setRoleFor(null); if (u) changeRole(u, r); }}
        onClose={() => setRoleFor(null)}
      />
    </ScrollView>
  );
}
