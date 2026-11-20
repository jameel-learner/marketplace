/** S5 browse services (mobile). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SERVICE_TYPE_LABELS, SERVICE_TYPES } from '@bridge/shared';

import { ThemedText } from '@/components/themed-text';
import { ErrorText, Input, Loading, ServiceRow } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';

export default function ServicesScreen() {
  const t = useTheme();
  const [industry, setIndustry] = useState('it');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const industries = useQuery({ queryKey: ['industries'], queryFn: () => api.industries().then((r) => r.industries) });
  const taxonomy = useQuery({ queryKey: ['taxonomy', industry], queryFn: () => api.taxonomy(industry) });
  const services = useQuery({ queryKey: ['services', industry, type, q], queryFn: () => api.services({ industry, type, q }) });
  const skillNames = Object.fromEntries((taxonomy.data?.skills ?? []).map((s) => [s.id, s.name]));

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: t.background }]} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <ThemedText type="overline">Bridge / Services</ThemedText>
          <ThemedText type="title">Services</ThemedText>
          <ThemedText themeColor="textSecondary">Curated by coordinators, delivered by practitioners who adapted.</ThemedText>
          <Input placeholder="Search services" value={q} onChangeText={setQ} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            {industries.data?.map((i) => (
              <Pill key={i.id} label={i.name} active={industry === i.id} onPress={() => setIndustry(i.id)} />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            <Pill label="All types" active={type === ''} onPress={() => setType('')} />
            {SERVICE_TYPES.map((st) => (
              <Pill key={st} label={SERVICE_TYPE_LABELS[st]} active={type === st} onPress={() => setType(st)} />
            ))}
          </ScrollView>
        </View>
        <ErrorText error={services.error} />
        {services.isLoading ? (
          <Loading />
        ) : (
          <FlatList
            data={services.data?.services ?? []}
            keyExtractor={(s) => s.id}
            renderItem={({ item }) => <ServiceRow service={item} skillNames={skillNames} />}
            contentContainerStyle={{ paddingBottom: BottomTabInset + Spacing.four, borderTopWidth: 1, borderColor: t.border }}
            ListEmptyComponent={<ThemedText style={{ padding: Spacing.three }} themeColor="textSecondary">No services match yet.</ThemedText>}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

function Pill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={[styles.pill, { borderColor: active ? t.brand : t.border, backgroundColor: active ? t.backgroundSelected : t.background }]}>
      <ThemedText type="smallBold" style={{ color: active ? t.brandBold : t.textSecondary }}>{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  container: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  header: { padding: Spacing.three, gap: Spacing.two },
  pills: { gap: Spacing.one },
  pill: { borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: 10, paddingVertical: 6 },
});
