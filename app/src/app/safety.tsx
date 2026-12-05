import { router } from 'expo-router';
import { useEffect } from 'react';
import { BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/buttons';
import { Screen } from '@/components/screen';
import { useSession } from '@/state/session';
import { C } from '@/theme/colors';
import { Lead, Title } from '@/components/text';
import Svg, { Path } from 'react-native-svg';

// 위험 발화 안내 (FR-10). 거울 연출 없이 연락처만 또렷하게. 이 세션의 역할극은 다시 이어지지 않는다.
export default function SafetyScreen() {
  const { s, reset } = useSession();
  // 서버가 위험을 감지하면 보내 주는 공식 안내 (ai-server/content/game.json의 help)
  const help = s.game?.help;
  const home = () => {
    reset();
    // 쌓인 화면(손님 맞이 등)을 모두 닫고 처음 화면으로
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  };

  // 안드로이드 뒤로 가기로 상담에 돌아가지 못하게, 뒤로 가기는 처음 화면으로 보낸다
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      home();
      return true;
    });
    return () => sub.remove();
  });

  return (
    <Screen step="안내" action="닫기" onAction={home} glowAt="50% -20%" footer={<PrimaryButton label="처음 화면으로" onPress={home} />}>
      <View style={{ gap: 8, paddingTop: 8 }}>
        <Title>{help?.title ?? '잠시 상담을 멈출게요'}</Title>
        <Lead style={{ fontSize: 15, lineHeight: 23 }}>
          {help?.lines[0] ?? '힘든 마음이 느껴져요. 혼자 견디지 않아도 괜찮아요.'} 이야기를 들어 줄 수 있는 곳에 연락해 보세요.
        </Lead>
      </View>
      <Call no="109" name="자살예방상담전화 109" desc="24시간 상담" tel="109" strong />
      <Call no="1577-0199" name="정신건강위기상담전화 1577-0199" desc="24시간 상담" tel="15770199" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Call no="112" name="112" desc="긴급 상황 · 경찰" tel="112" />
        <Call no="119" name="119" desc="긴급 상황 · 구급" tel="119" />
      </View>
      <Text style={styles.note}>이번 상담은 여기서 끝나요. 같은 판의 역할극은 다시 이어지지 않아요.</Text>
    </Screen>
  );
}

// 바로 거는 전화 카드: 이름·설명 + 오른쪽 전화 버튼
function Call({ name, desc, tel, strong }: { no: string; name: string; desc: string; tel: string; strong?: boolean }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`tel:${tel}`)} style={({ pressed }) => [styles.call, strong && styles.callStrong, pressed && { opacity: 0.8 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.callName}>{name}</Text>
        <Text style={styles.callDesc}>{desc}</Text>
      </View>
      <View style={styles.phone}>
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Path d="M6.5 3.5h3l1.5 4-2 1.2a11 11 0 005.3 5.3l1.2-2 4 1.5v3a2 2 0 01-2.2 2A16 16 0 014.5 5.7a2 2 0 012-2.2z" stroke={C.onGlass} strokeWidth={2} fill="none" strokeLinejoin="round" />
        </Svg>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  call: { flex: 1, minHeight: 68, paddingVertical: 12, paddingLeft: 18, paddingRight: 12, borderRadius: 20, backgroundColor: C.panel, flexDirection: 'row', alignItems: 'center', gap: 10 },
  callStrong: { backgroundColor: C.panelOn },
  callName: { fontSize: 16, fontWeight: '700', color: C.text },
  callDesc: { fontSize: 13, color: C.muted },
  phone: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.glass, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 13, lineHeight: 19, color: C.muted, textAlign: 'center' },
});
