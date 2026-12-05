import { ReactNode } from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';

import { CrayonFrame } from '@/components/crayon';
import { C, glow } from '@/theme/colors';
import { CRAYON } from '@/theme/fonts';

type Props = {
  children: ReactNode;
  /** 고른 카드: 라벤더 크레파스 테두리 + 빛. 고르지 않은 카드는 테두리 없이 옅은 칠만 */
  on?: boolean;
  onPress?: () => void;
  role?: 'button' | 'radio';
  label?: string;
  style?: ViewStyle;
  seed?: number;
};

// 메뉴·예시·선택지 카드. 테두리는 고른 것에만 그린다
export function Card({ children, on, onPress, role = 'button', label, style, seed = 1 }: Props) {
  const body = (
    <>
      {on && CRAYON ? <CrayonFrame stroke="#E1E5FF" strokeWidth={2.2} radius={22} seed={seed} grainOpacity={0} /> : null}
      {children}
    </>
  );
  const s = [styles.card, on && styles.on, style];
  if (!onPress) return <View style={s}>{body}</View>;
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === 'radio' ? { selected: !!on } : undefined}
      onPress={onPress}
      style={({ pressed }) => [...s, pressed && { opacity: 0.85 }]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, backgroundColor: C.panel, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  on: { backgroundColor: C.panelOn, boxShadow: glow.soft },
});
