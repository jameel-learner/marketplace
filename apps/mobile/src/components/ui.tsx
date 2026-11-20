/** Confluence-style primitives for mobile: lozenge, button, card, input, rows. */
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View, type TextInputProps, type ViewProps } from 'react-native';
import { router } from 'expo-router';
import { SERVICE_TYPE_LABELS, stateLabel, type ServiceSummary } from '@bridge/shared';

import { LozengeTones, Radius, STATE_TONE, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from './themed-text';

export function Lozenge({ status }: { status: string }) {
  const tone = LozengeTones[STATE_TONE[status] ?? 'default'];
  return (
    <View style={[styles.lozenge, { backgroundColor: tone.bg }]}>
      <ThemedText type="overline" style={{ color: tone.fg }}>{stateLabel(status)}</ThemedText>
    </View>
  );
}

export function Button({ title, onPress, kind = 'primary', disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'default' | 'subtle'; disabled?: boolean }) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.brand : kind === 'default' ? t.backgroundElement : 'transparent';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, kind === 'default' && { borderWidth: 1, borderColor: t.border }]}>
      <ThemedText type="smallBold" style={{ color: kind === 'primary' ? '#FFFFFF' : t.text, fontSize: 14 }}>{title}</ThemedText>
    </Pressable>
  );
}

export function Card({ style, ...rest }: ViewProps) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.background, borderColor: t.border }, style]} {...rest} />;
}

export function Input(props: TextInputProps) {
  const t = useTheme();
  return (
    <TextInput
      placeholderTextColor={t.textSubtle}
      {...props}
      style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.backgroundElement }, props.style]}
    />
  );
}

export function Loading() {
  const t = useTheme();
  return <ActivityIndicator style={{ padding: Spacing.five }} color={t.brand} />;
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <View style={[styles.banner, { backgroundColor: LozengeTones.removed.bg }]}>
      <ThemedText style={{ color: LozengeTones.removed.fg }}>{error instanceof Error ? error.message : 'Something went wrong'}</ThemedText>
    </View>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <ThemedText type="heading" style={{ marginTop: Spacing.four, marginBottom: Spacing.two }}>{children}</ThemedText>;
}

export function Chip({ label }: { label: string }) {
  const t = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: t.backgroundElement, borderColor: t.border }]}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
    </View>
  );
}

/** A catalogue entry styled like a page row in a space. */
export function ServiceRow({ service, skillNames }: { service: ServiceSummary; skillNames: Record<string, string> }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => router.push(`/service/${service.id}`)} style={({ pressed }) => [styles.row, { borderColor: t.border, backgroundColor: pressed ? t.backgroundSelected : t.background }]}>
      <ThemedText type="overline">{SERVICE_TYPE_LABELS[service.serviceType]}</ThemedText>
      <ThemedText type="heading" themeColor="text">{service.title}</ThemedText>
      <ThemedText numberOfLines={2} themeColor="textSecondary">{service.summary}</ThemedText>
      <View style={styles.chips}>
        {service.skillIds.slice(0, 3).map((id) => <Chip key={id} label={skillNames[id] ?? id} />)}
      </View>
      <ThemedText type="small" themeColor="textSubtle">
        {[stateLabel(service.mode), service.duration, service.providerNames[0] && `by ${service.providerNames[0]}`].filter(Boolean).join(' · ')}
      </ThemedText>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  lozenge: { alignSelf: 'flex-start', paddingHorizontal: 4, paddingVertical: 1, borderRadius: Radius.sm },
  button: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.two },
  input: { borderWidth: 2, borderRadius: Radius.sm, paddingHorizontal: 8, paddingVertical: 8, fontSize: 14 },
  banner: { borderRadius: Radius.sm, padding: Spacing.two },
  chip: { borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: 6, paddingVertical: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  row: { borderBottomWidth: 1, paddingVertical: Spacing.three, paddingHorizontal: Spacing.three, gap: Spacing.one },
});
