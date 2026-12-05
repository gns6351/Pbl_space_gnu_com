import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { C } from '@/theme/colors';

// 홈·설정 화면 아래의 탭 바. 상담 중에는 나오지 않는다 (탭을 잘못 눌러 판이 끊기지 않게).
export function TabBar({ current }: { current: 'home' | 'settings' }) {
  // 설정은 홈 위에 쌓는다: 설정에서 뒤로 가기(Android 뒤로 버튼·웹 뒤로 가기)를 누르면 앱이 닫히지 않고 홈으로 돌아온다
  const go = (to: 'home' | 'settings') => {
    if (to === current) return;
    if (to === 'settings') router.push('/settings');
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      <Tab label="홈" on={current === 'home'} onPress={() => go('home')} icon={(c) => <Path d="M4 11l8-6.5 8 6.5V20h-5v-5.5h-6V20H4z" stroke={c} strokeWidth={1.8} fill="none" strokeLinejoin="round" />} />
      <Tab
        label="설정"
        on={current === 'settings'}
        onPress={() => go('settings')}
        icon={(c) => (
          <>
            <Circle cx={12} cy={12} r={3} stroke={c} strokeWidth={1.8} fill="none" />
            <Path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
          </>
        )}
      />
    </View>
  );
}

function Tab({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon: (color: string) => React.ReactNode }) {
  const color = on ? C.ice : C.sub;
  return (
    <Pressable accessibilityRole="tab" aria-selected={on} onPress={onPress} style={styles.tab}>
      <Svg width={24} height={24} viewBox="0 0 24 24">{icon(color)}</Svg>
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: 'rgba(31,35,59,0.94)', paddingTop: 8, paddingBottom: 6 },
  tab: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 12, fontWeight: '600' },
});
