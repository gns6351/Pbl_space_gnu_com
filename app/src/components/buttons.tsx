import { Pressable, StyleSheet, Text } from 'react-native';

import { C, glow, primaryGradient } from '@/theme/colors';

type Props = { label: string; onPress?: () => void; disabled?: boolean; tone?: 'default' | 'danger' };

// 다음 단계로 넘어가는 주요 버튼. 매끈한 라벤더 그라데이션 (크레파스 결 없음)
export function PrimaryButton({ label, onPress, disabled }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.primary, disabled && styles.disabled, pressed && { opacity: 0.85 }]}>
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

// 보조 버튼. 테두리 없이 옅은 라벤더 칠로 구분한다
export function SecondaryButton({ label, onPress, disabled, tone = 'default' }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.secondary, disabled && styles.disabled, pressed && { opacity: 0.7 }]}>
      <Text style={[styles.secondaryText, tone === 'danger' && { color: C.danger }]}>{label}</Text>
    </Pressable>
  );
}

// 밑줄 글자 버튼 (다른 손님 맞이하기, 기록 삭제처럼 덜 중요한 동작)
export function TextButton({ label, onPress, disabled, tone = 'default' }: Props) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.text, disabled && styles.disabled]} hitSlop={4}>
      <Text style={[styles.textLabel, tone === 'danger' && { color: C.danger }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  primary: {
    height: 56,
    borderRadius: 28,
    backgroundColor: C.glass, // 그라데이션을 못 그리는 환경용
    backgroundImage: primaryGradient,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: glow.soft,
  },
  primaryText: { fontSize: 16, fontWeight: '700', color: C.onGlass },
  secondary: {
    minHeight: 50,
    paddingHorizontal: 12,
    borderRadius: 25,
    backgroundColor: C.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 15, fontWeight: '600', color: C.text },
  text: { minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  textLabel: { fontSize: 14, color: C.ice, textDecorationLine: 'underline' },
  disabled: { opacity: 0.4, boxShadow: 'none' },
});
