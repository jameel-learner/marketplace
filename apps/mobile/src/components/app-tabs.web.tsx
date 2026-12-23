/** Web build of the mobile app: a Confluence-style top navigation bar. */
import { Tabs, TabList, TabTrigger, TabSlot, TabTriggerSlotProps, TabListProps } from 'expo-router/ui';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from './themed-text';

export default function AppTabs() {
  return (
    <Tabs>
      <TabList asChild>
        <TopNav>
          <TabTrigger name="index" href="/" asChild>
            <TabButton>Services</TabButton>
          </TabTrigger>
          <TabTrigger name="journey" href="/journey" asChild>
            <TabButton>Job seeker page</TabButton>
          </TabTrigger>
          <TabTrigger name="account" href="/account" asChild>
            <TabButton>Account</TabButton>
          </TabTrigger>
        </TopNav>
      </TabList>
      <TabSlot style={{ flex: 1 }} />
    </Tabs>
  );
}

export function TabButton({ children, isFocused, ...props }: TabTriggerSlotProps) {
  const t = useTheme();
  return (
    <Pressable {...(props as PressableProps)} style={[styles.tab, isFocused && { borderBottomColor: t.brand }]}>
      <ThemedText type="smallBold" style={{ fontSize: 14, color: isFocused ? t.brand : t.textSecondary }}>
        {children}
      </ThemedText>
    </Pressable>
  );
}

function TopNav(props: TabListProps) {
  const t = useTheme();
  return (
    <View {...props} style={[styles.bar, { backgroundColor: t.topNav, borderBottomColor: t.border }]}>
      <View style={styles.inner}>
        <View style={[styles.logo, { backgroundColor: t.brand, borderBottomWidth: 3, borderBottomColor: t.accent }]}>
          <ThemedText type="smallBold" style={{ color: '#fff' }}>B</ThemedText>
        </View>
        <ThemedText type="heading" style={{ marginRight: Spacing.three }}>Bridge</ThemedText>
        {props.children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { width: '100%', borderBottomWidth: 1, alignItems: 'center' },
  inner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, width: '100%', maxWidth: MaxContentWidth, paddingHorizontal: Spacing.three, height: 56 },
  logo: { width: 24, height: 24, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  tab: { height: 56, justifyContent: 'center', paddingHorizontal: Spacing.two, borderBottomWidth: 3, borderBottomColor: 'transparent' },
});
