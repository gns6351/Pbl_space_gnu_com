import { ReactNode } from 'react';
import { StyleSheet, Text, TextStyle } from 'react-native';

import { C } from '@/theme/colors';
import { HAND } from '@/theme/fonts';

// 화면마다 질문 하나: 큰 손글씨 제목 + 짧은 설명 한 줄. 둘 다 가운데 정렬
export function Title({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <Text style={[styles.title, style]} accessibilityRole="header">{children}</Text>;
}

export function Lead({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <Text style={[styles.lead, style]}>{children}</Text>;
}

// 작은 안내 (가운데)
export function Hint({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <Text style={[styles.hint, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  title: { fontSize: 29, lineHeight: 36, fontFamily: HAND, fontWeight: 'normal', color: C.text, textAlign: 'center' },
  lead: { fontSize: 14, lineHeight: 21, color: C.muted, textAlign: 'center' },
  hint: { fontSize: 13, lineHeight: 19, color: C.sub, textAlign: 'center' },
});
