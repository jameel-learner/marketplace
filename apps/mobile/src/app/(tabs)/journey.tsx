/** S8 My Journey (mobile): goal, recommendations (S6), enrollments (FL3), outcomes. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ENROLLMENT_FLOW, GOAL_TYPE_LABELS, nextStates, stateLabel } from '@bridge/shared';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Loading, Lozenge, SectionTitle } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';

export default function JourneyScreen() {
  const t = useTheme();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.me().then((r) => r.me) });
  const isSeeker = !!me.data?.roles.includes('seeker');
  const journey = useQuery({ queryKey: ['journey'], queryFn: api.journey, enabled: isSeeker });
  const recs = useQuery({ queryKey: ['recommendations'], queryFn: api.recommendations, enabled: !!journey.data?.need });
  const act = useMutation({
    mutationFn: async ({ id, serviceId, to }: { id: string; serviceId: string; to: string }) => {
      if (to === 'applied') await api.enroll(serviceId);
      else await api.transition('enrollment', id, to);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['journey'] }),
  });

  let body;
  if (me.isLoading || journey.isLoading) body = <Loading />;
  else if (!me.data)
    body = (
      <Card>
        <ThemedText>Sign in to see your plan and applications.</ThemedText>
        <Button title="Sign in" onPress={() => router.push('/login')} />
      </Card>
    );
  else if (!isSeeker) body = <ThemedText themeColor="textSecondary">Your account does not have the seeker role.</ThemedText>;
  else {
    const need = journey.data?.need;
    body = (
      <>
        {need ? (
          <Card>
            <ThemedText type="overline">My goal</ThemedText>
            <ThemedText type="heading">{GOAL_TYPE_LABELS[need.goalType]}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">Urgency {need.urgency} · {need.availability.map(stateLabel).join(', ')}</ThemedText>
          </Card>
        ) : (
          <ThemedText themeColor="textSecondary">Set your goal on the web app to get matches (mobile intake is planned in Phase 1.6).</ThemedText>
        )}

        {need && <SectionTitle>Recommended for you</SectionTitle>}
        {recs.data?.matches.slice(0, 5).map((m) => (
          <Pressable key={m.serviceId} onPress={() => router.push(`/service/${m.serviceId}`)}>
            <Card>
              <View style={styles.inline}>
                <ThemedText type="heading" style={{ flex: 1 }}>{m.title}</ThemedText>
                <ThemedText type="smallBold" style={{ color: t.brandBold }}>{m.score}% fit</ThemedText>
              </View>
              {m.reasons.slice(0, 2).map((r) => <ThemedText key={r} type="small" themeColor="textSecondary">• {r}</ThemedText>)}
            </Card>
          </Pressable>
        ))}

        <SectionTitle>My services</SectionTitle>
        <ErrorText error={act.error} />
        {journey.data?.enrollments.map((e) => (
          <Card key={e.id}>
            <Pressable onPress={() => router.push(`/service/${e.serviceId}`)}>
              <ThemedText type="heading">{e.serviceTitle}</ThemedText>
            </Pressable>
            <Lozenge status={e.status} />
            {e.adminNote && <ThemedText type="small" themeColor="textSecondary">Coordinator: {e.adminNote}</ThemedText>}
            <View style={styles.inline}>
              {nextStates(ENROLLMENT_FLOW, e.status, 'seeker').map((to) => (
                <Button key={to} kind={to === 'dropped' ? 'default' : 'primary'} title={to === 'applied' ? 'Apply' : to === 'dropped' ? 'Drop out' : stateLabel(to)} disabled={act.isPending} onPress={() => act.mutate({ id: e.id, serviceId: e.serviceId, to })} />
              ))}
            </View>
          </Card>
        ))}

        {!!journey.data?.outcomes.length && <SectionTitle>Outcomes</SectionTitle>}
        {journey.data?.outcomes.map((o) => (
          <Card key={o.id}>
            <ThemedText type="heading">{stateLabel(o.kind)}</ThemedText>
            {o.detail && <ThemedText themeColor="textSecondary">{o.detail}</ThemedText>}
            <Lozenge status={o.status} />
          </Card>
        ))}
      </>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.background }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.page}>
        <ThemedText type="overline">Bridge / My journey</ThemedText>
        <ThemedText type="title">My journey</ThemedText>
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { padding: Spacing.three, gap: Spacing.two, paddingBottom: BottomTabInset + Spacing.four, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
});
