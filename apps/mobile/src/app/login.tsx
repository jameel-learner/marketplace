/**
 * P1/S1 email OTP sign-in (mobile: bearer token in the keychain).
 * T6 (temporary): sample accounts sign in without a code while demo login is on.
 * @feature P1 S1 T6
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Input } from '@/components/ui';
import { LozengeTones, MaxContentWidth, Spacing } from '@/constants/theme';
import { api, setToken } from '@/lib/api';

export default function LoginScreen() {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [demoTo, setDemoTo] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const config = useQuery({ queryKey: ['auth-config'], queryFn: api.authConfig });
  const demo = config.data?.demoLogin ?? false;
  const isSeed = (addr: string) => (config.data?.seedDomains ?? []).includes(addr.split('@')[1]?.toLowerCase() ?? '');

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const request = (address = email) =>
    run(async () => {
      const addr = address.trim();
      setEmail(addr);
      if (demo && isSeed(addr)) {
        const d = await api.demoLogin(addr, 'mobile');
        if (d.token) await setToken(d.token);
        qc.clear();
        router.back();
        return;
      }
      const r = await api.requestOtp(addr);
      setDevCode(r.devCode ?? null);
      setDemoTo(r.demo ? (r.deliveredTo ?? null) : null);
      setStep('code');
    });

  const verify = () =>
    run(async () => {
      const r = await api.verifyOtp(email.trim(), code, 'mobile');
      if (r.token) await setToken(r.token);
      qc.clear();
      router.back();
    });

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <ThemedText type="title">Sign in to Bridge</ThemedText>
      <Card>
        {step === 'email' ? (
          <>
            <ThemedText type="smallBold">Email</ThemedText>
            <Input autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} placeholder="you@example.com" />
            <Button title="Email me a code" disabled={busy || !email.includes('@')} onPress={() => request()} />
            <ThemedText type="small" themeColor="textSubtle">{demo ? 'Demo mode: sample accounts sign in without a code.' : 'Sample accounts:'}</ThemedText>
            {['bilal.chaudhry@example.com', 'mehwish.akhtar@example.com', 'samina.qadri@example.com', 'rizwan.khan@example.com', 'junaid.malik@example.com'].map((a) => (
              <Button key={a} kind="subtle" title={a} disabled={busy} onPress={() => request(a)} />
            ))}
          </>
        ) : (
          <>
            <ThemedText>{demoTo ? `Sample account: the code was sent to the demo inbox ${demoTo}.` : `We sent a 6-digit code to ${email}.`}</ThemedText>
            {devCode && (
              <View style={[styles.dev, { backgroundColor: LozengeTones.moved.bg }]}>
                <ThemedText style={{ color: LozengeTones.moved.fg }}>Development mode: code {devCode}</ThemedText>
              </View>
            )}
            <Input keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ''))} placeholder="123456" />
            <Button title="Sign in" disabled={busy || code.length !== 6} onPress={verify} />
            <Button title="Use another email" kind="subtle" onPress={() => setStep('email')} />
          </>
        )}
        <ErrorText error={error} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: Spacing.three, gap: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  dev: { padding: Spacing.two, borderRadius: 3 },
});
