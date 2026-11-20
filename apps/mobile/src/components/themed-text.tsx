import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'heading' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code' | 'overline';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const color = type === 'linkPrimary' ? theme.brand : theme[themeColor ?? (type === 'overline' ? 'textSubtle' : 'text')];
  return <Text style={[{ color }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  default: { fontSize: 14, lineHeight: 20, fontWeight: 400 },
  small: { fontSize: 12, lineHeight: 16, fontWeight: 400 },
  smallBold: { fontSize: 12, lineHeight: 16, fontWeight: 600 },
  title: { fontSize: 24, lineHeight: 28, fontWeight: 600 },
  heading: { fontSize: 16, lineHeight: 20, fontWeight: 600 },
  subtitle: { fontSize: 20, lineHeight: 24, fontWeight: 600 },
  overline: { fontSize: 11, lineHeight: 16, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.3 },
  link: { lineHeight: 20, fontSize: 14 },
  linkPrimary: { lineHeight: 20, fontSize: 14, fontWeight: 500 },
  code: { fontFamily: Fonts.mono, fontWeight: Platform.select({ android: 700 }) ?? 500, fontSize: 12 },
});
