/**
 * Recipient page (mobile): short- and long-term needs (S17), matches (S6), my batches and
 * projects with timeline progress (A19), my services (FL3) and outcomes. The route stays
 * "journey" so existing deep links keep working; the tab is labelled "Job seeker".
 * @feature S6 S8 S17 A19
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  DELIVERY_KIND_LABELS,
  ENROLLMENT_FLOW,
  GOAL_TYPE_LABELS,
  NEED_HORIZON_LABELS,
  NEED_HORIZONS,
  nextStates,
  stateLabel,
  type Delivery,
} from '@bridge/shared';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Loading, Lozenge, SectionTitle } from '@/components/ui';
import { BottomTabInset, LozengeTones, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';

export default function RecipientScreen() {
  const t = useTheme();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.me().then((r) => r.me) });
  const isRecipient = !!me.data?.roles.includes('seeker');
  const journey = useQuery({ queryKey: ['journey'], queryFn: api.journey, enabled: isRecipient });
  const hasNeed = !!(journey.data?.needs?.short || journey.data?.needs?.long || journey.data?.need);
  const recs = useQuery({ queryKey: ['recommendations'], queryFn: api.recommendations, enabled: hasNeed });
  const deliveries = useQuery({ queryKey: ['deliveries', 'mine'], queryFn: api.myDeliveries, enabled: isRecipient });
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
        <ThemedText>Need something? Sign in to see your needs, matches and batches.</ThemedText>
        <Button title="Sign in" onPress={() => router.push('/login')} />
      </Card>
    );
  else if (!isRecipient) body = <ThemedText themeColor="textSecondary">This page is for job seekers and learners. Opportunity providers and facilitators use the web app.</ThemedText>;
  else {
    const needs = journey.data?.needs ?? { short: journey.data?.need ?? null, long: null };
    const mine = (deliveries.data?.deliveries ?? []).filter((d) => d.members === null);
    body = (
      <>
        <SectionTitle>My needs</SectionTitle>
        {NEED_HORIZONS.map((h) => {
          const need = needs[h];
          return (
            <Card key={h}>
              <ThemedText type="overline" style={{ color: h === 'short' ? t.brandBold : LozengeTones.moved.fg }}>{NEED_HORIZON_LABELS[h]}</ThemedText>
              {need ? (
                <>
                  <ThemedText type="heading">{GOAL_TYPE_LABELS[need.goalType]}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">Urgency {need.urgency} · {need.availability.map(stateLabel).join(', ')}</ThemedText>
                </>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">Not added yet. Add it on the web Job seeker page (mobile intake is task 1.6).</ThemedText>
              )}
            </Card>
          );
        })}

        {hasNeed && <SectionTitle>Matched for your needs</SectionTitle>}
        {recs.data?.matches.slice(0, 5).map((m) => (
          <Pressable key={m.serviceId} onPress={() => router.push(`/service/${m.serviceId}`)}>
            <Card>
              <View style={styles.inline}>
                <ThemedText type="heading" style={{ flex: 1 }}>{m.title}</ThemedText>
                <ThemedText type="smallBold" style={{ color: t.brandBold }}>{m.score}% fit</ThemedText>
              </View>
              {m.horizon && <ThemedText type="overline">{NEED_HORIZON_LABELS[m.horizon]}</ThemedText>}
              {m.reasons.slice(0, 2).map((r) => <ThemedText key={r} type="small" themeColor="textSecondary">• {r}</ThemedText>)}
            </Card>
          </Pressable>
        ))}

        <SectionTitle>My batches & projects</SectionTitle>
        {mine.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">Once a facilitator finalizes your match, your batch or project appears here with its timeline.</ThemedText>
        ) : (
          mine.map((d) => <DeliveryRow key={d.id} delivery={d} />)
        )}

        <SectionTitle>My services</SectionTitle>
        <ErrorText error={act.error} />
        {journey.data?.enrollments.map((e) => (
          <Card key={e.id}>
            <Pressable onPress={() => router.push(`/service/${e.serviceId}`)}>
              <ThemedText type="heading">{e.serviceTitle}</ThemedText>
            </Pressable>
            <Lozenge status={e.status} />
            {e.adminNote && <ThemedText type="small" themeColor="textSecondary">Facilitator: {e.adminNote}</ThemedText>}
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
        <ThemedText type="overline">Bridge / Job seeker page</ThemedText>
        <ThemedText type="title">{me.data?.name ?? 'Job seeker page'}</ThemedText>
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

/** A batch or project: kind, status, elapsed-time bar and the next milestone. */
function DeliveryRow({ delivery: d }: { delivery: Delivery }) {
  const t = useTheme();
  const day = 86_400_000;
  const start = Date.parse(`${d.startsOn}T00:00:00Z`);
  const end = Date.parse(`${d.endsOn}T00:00:00Z`) + day;
  const pct = d.status === 'completed' ? 100 : Math.min(100, Math.max(0, ((Date.now() - start) / Math.max(end - start, day)) * 100));
  const next = d.milestones.find((m) => !m.doneAt);
  const done = d.milestones.filter((m) => m.doneAt).length;
  return (
    <Card>
      <View style={styles.inline}>
        <ThemedText type="overline" style={{ flex: 1 }}>{DELIVERY_KIND_LABELS[d.kind]}</ThemedText>
        <Lozenge status={d.status} />
      </View>
      <ThemedText type="heading">{d.title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{d.serviceTitle}</ThemedText>
      <View style={[styles.track, { backgroundColor: t.backgroundElement }]}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: t.brand }]} />
      </View>
      <ThemedText type="small" themeColor="textSubtle">
        {d.startsOn} → {d.endsOn} · {done} of {d.milestones.length} milestones done
      </ThemedText>
      {next && <ThemedText type="small">Next: {next.title} ({next.dueOn})</ThemedText>}
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { padding: Spacing.three, gap: Spacing.two, paddingBottom: BottomTabInset + Spacing.four, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  track: { height: 6, borderRadius: Radius.sm, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.sm },
});
