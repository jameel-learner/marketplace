/**
 * Bridge design tokens, Confluence-inspired (Atlassian Design System style:
 * neutral surfaces, blue brand, uppercase status lozenges). Mirrors the web
 * tokens in apps/web/src/index.css. Bridge keeps its own name and logo.
 * Colour flavour (U2): ocean blue #0273BE brand, sun gold #E8BD51 accent, cream #FDF6CC.
 * @feature U1 U2
 */
import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#10304F',
    textSecondary: '#3F5670',
    textSubtle: '#5F7186',
    background: '#FFFFFF',
    backgroundElement: '#F5F8FA',
    backgroundSelected: '#E6F2FA',
    border: '#D9E1E8',
    brand: '#0273BE',
    brandBold: '#025C98',
    topNav: '#FFFFFF',
    accent: '#E8BD51',
    accentSoft: '#FDF6CC',
  },
  dark: {
    text: '#DEE4EA',
    textSecondary: '#9FADBC',
    textSubtle: '#8C9BAB',
    background: '#1D2125',
    backgroundElement: '#22272B',
    backgroundSelected: '#1C2B41',
    border: '#38414A',
    brand: '#4BA6E8',
    brandBold: '#8CC8F0',
    topNav: '#1D2125',
    accent: '#E8BD51',
    accentSoft: '#3A3320',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Lozenge tones keyed by flow state (FL1-FL4), same mapping as the web. */
export const LozengeTones = {
  success: { bg: '#DCFFF1', fg: '#216E4E' },
  inprogress: { bg: '#E9F2FF', fg: '#0055CC' },
  moved: { bg: '#FFF7D6', fg: '#A54800' },
  removed: { bg: '#FFECEB', fg: '#AE2E24' },
  new: { bg: '#F3F0FF', fg: '#5E4DB2' },
  default: { bg: '#DCDFE4', fg: '#44546F' },
} as const;

export const STATE_TONE: Record<string, keyof typeof LozengeTones> = {
  published: 'success', accepted: 'success', completed: 'success', verified: 'success', converted: 'success', approved: 'success',
  in_progress: 'inprogress', in_delivery: 'inprogress', in_design: 'inprogress', under_review: 'inprogress',
  applied: 'moved', submitted: 'moved', pending_approval: 'moved', reported: 'moved', waitlisted: 'moved',
  rejected: 'removed', declined: 'removed', dropped: 'removed',
  recommended: 'new', draft: 'default', archived: 'default', enrollment_closed: 'default',
  planned: 'new', cancelled: 'removed',
};

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', serif: 'ui-serif', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', serif: 'serif', rounded: 'normal', mono: 'monospace' },
  web: { sans: 'var(--font-display)', serif: 'var(--font-serif)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
});

export const Spacing = { half: 2, one: 4, two: 8, three: 16, four: 24, five: 32, six: 64 } as const;
export const Radius = { sm: 3, md: 6, lg: 8 } as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
