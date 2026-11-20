/** Account: profile summary, sign in/out. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { stateLabel } from '@bridge/shared';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Loading, Lozenge } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { API_URL, api, setToken } from '@/lib/api';

export default function AccountScreen() {
  const t = useTheme();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.me().then((r) => r.me) });

  async function signOut() {
    await api.logout().catch(() => undefined);
    await setToken(null);
    qc.clear();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.background }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.page}>
        <ThemedText type="overline">Bridge / Account</ThemedText>
        <ThemedText type="title">Account</ThemedText>
        {me.isLoading ? (
          <Loading />
        ) : me.data ? (
          <Card>
            <ThemedText type="heading">{me.data.name ?? me.data.email}</ThemedText>
            <ThemedText themeColor="textSecondary">{me.data.email}</ThemedText>
            {me.data.profile.headline && <ThemedText>{me.data.profile.headline}</ThemedText>}
            {me.data.roles.map((r) => <Lozenge key={r} status={r} />)}
            {me.data.profile.currentStatus && <ThemedText type="small" themeColor="textSubtle">Status: {stateLabel(me.data.profile.currentStatus)}</ThemedText>}
            <Button title="Sign out" kind="default" onPress={signOut} />
          </Card>
        ) : (
          <Card>
            <ThemedText>You are browsing as a guest.</ThemedText>
            <Button title="Sign in" onPress={() => router.push('/login')} />
          </Card>
        )}
        <ThemedText type="small" themeColor="textSubtle">API: {API_URL}</ThemedText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { padding: Spacing.three, gap: Spacing.two, paddingBottom: BottomTabInset + Spacing.four, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
});
