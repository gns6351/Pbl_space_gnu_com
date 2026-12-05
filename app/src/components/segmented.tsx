import { Pressable, StyleSheet, Text, View } from 'react-native';

import { C, primaryGradient } from '@/theme/colors';

type Props<T extends string> = { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void };

// 두세 가지 방법 중 하나를 고르는 탭 (예: 직접 쓰기 / 예시에서 고르기)
export function Segmented<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <View style={styles.wrap} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={[styles.tab, on && styles.tabOn]}>
            <Text style={[styles.label, on && styles.labelOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', padding: 4, borderRadius: 24, backgroundColor: C.panel, gap: 4 },
  tab: { flex: 1, minHeight: 44, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: C.glass, backgroundImage: primaryGradient },
  label: { fontSize: 15, color: C.muted },
  labelOn: { color: C.onGlass, fontWeight: '700' },
});
