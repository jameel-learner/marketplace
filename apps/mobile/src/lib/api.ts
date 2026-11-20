/**
 * Mobile API access: same typed client as the web, but with a bearer token
 * kept in the device keychain (expo-secure-store), or localStorage on web.
 */
import { QueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createApiClient } from '@bridge/shared';

const TOKEN_KEY = 'bridge_token';

const defaultUrl = Platform.OS === 'android' ? 'http://10.0.2.2:8787' : 'http://localhost:8787';
export const API_URL = process.env.EXPO_PUBLIC_API_URL || defaultUrl;

let cached: string | null | undefined;

export async function getToken(): Promise<string | null> {
  if (cached !== undefined) return cached;
  if (Platform.OS === 'web') cached = globalThis.localStorage?.getItem(TOKEN_KEY) ?? null;
  else cached = await SecureStore.getItemAsync(TOKEN_KEY);
  return cached;
}

export async function setToken(token: string | null): Promise<void> {
  cached = token;
  if (Platform.OS === 'web') {
    if (token) globalThis.localStorage?.setItem(TOKEN_KEY, token);
    else globalThis.localStorage?.removeItem(TOKEN_KEY);
    return;
  }
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export const api = createApiClient({ baseUrl: API_URL, getToken });

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});
