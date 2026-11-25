/** Service page + S7 enroll/apply (mobile). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { COST_MODEL_LABELS, SERVICE_TYPE_LABELS, stateLabel } from '@bridge/shared';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, ErrorText, Loading, Lozenge } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { api } from '@/lib/api';

export default function ServiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.me().then((r) => r.me) });
  const q = useQuery({ queryKey: ['service', id], queryFn: () => api.service(id).then((r) => r.service), enabled: !!id });
  const taxonomy = useQuery({ queryKey: ['taxonomy', q.data?.industryId], queryFn: () => api.taxonomy(q.data!.industryId), enabled: !!q.data });
  const enroll = useMutation({
    mutationFn: () => api.enroll(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['service', id] });
      qc.invalidateQueries({ queryKey: ['journey'] });
    },
  });
  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorText error={q.error ?? new Error('Not found')} />;
  const s = q.data;
  const skillNames = Object.fromEntries((taxonomy.data?.skills ?? []).map((k) => [k.id, k.name]));
  const isJob = s.serviceType === 'job_opening' || s.serviceType === 'freelance_project';
  const canApply = (!s.myEnrollment || s.myEnrollment.status === 'recommended') && s.status === 'published';

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <ThemedText type="overline">{SERVICE_TYPE_LABELS[s.serviceType]}</ThemedText>
      <ThemedText type="title">{s.title}</ThemedText>
      <ThemedText type="small" themeColor="textSubtle">By {s.providerNames.join(', ')}{s.providerRating !== null ? ` · ★ ${s.providerRating.toFixed(1)}` : ''}</ThemedText>
      <ThemedText themeColor="textSecondary" style={{ fontSize: 16, lineHeight: 24 }}>{s.summary}</ThemedText>

      <Card>
        {s.myEnrollment && (
          <View style={styles.inline}>
            <ThemedText>Your status</ThemedText>
            <Lozenge status={s.myEnrollment.status} />
          </View>
        )}
        {!me.data ? (
          <Button title={`Sign in to ${isJob ? 'apply' : 'enroll'}`} onPress={() => router.push('/login')} />
        ) : canApply && me.data.roles.includes('seeker') ? (
          <Button title={isJob ? 'Apply' : 'Enroll'} disabled={enroll.isPending} onPress={() => enroll.mutate()} />
        ) : null}
        <ErrorText error={enroll.error} />
        <ThemedText type="small" themeColor="textSubtle">A facilitator reviews every application, confirms your place and adds you to a batch or project.</ThemedText>
      </Card>

      <Card>
        <Detail label="Mode" value={stateLabel(s.mode)} />
        <Detail label="Schedule" value={stateLabel(s.schedule)} />
        {s.duration && <Detail label="Duration" value={s.duration} />}
        {s.location && <Detail label="Location" value={s.location} />}
        {s.seats !== null && <Detail label="Seats" value={`${Math.max(0, s.seats - s.seatsTaken)} of ${s.seats} left`} />}
        <Detail label="Cost" value={s.budget ? `${COST_MODEL_LABELS[s.costModel]}: ${s.budget}` : COST_MODEL_LABELS[s.costModel]} />
      </Card>

      <ThemedText style={{ lineHeight: 22 }}>{s.description}</ThemedText>
      {s.prerequisites && <ThemedText themeColor="textSecondary">Prerequisites: {s.prerequisites}</ThemedText>}
      <View style={styles.chips}>{s.skillIds.map((sid) => <Chip key={sid} label={skillNames[sid] ?? sid} />)}</View>
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.inline}>
      <ThemedText themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="smallBold" style={{ fontSize: 14 }}>{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: Spacing.three, gap: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  inline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
});
