import { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TabBar } from '@/components/tab-bar';
import { useQuitGame } from '@/state/use-quit-game';
import { C } from '@/theme/colors';
import { HAND } from '@/theme/fonts';

const sky = require('../../assets/images/night-sky.jpg');

type Props = {
  step: string;
  /** 오른쪽 위 버튼 글자 (기본: 그만하기). null이면 버튼을 숨긴다 (홈·설정처럼 탭 바가 있는 화면) */
  action?: string | null;
  onAction?: () => void;
  footer?: ReactNode;
  children: ReactNode;
  glowAt?: string; // 배경이 밝아지는 위치, 예: '50% 30%'
  /** 아래 탭 바 (홈·설정 화면만) */
  tab?: 'home' | 'settings';
};

// 모든 화면 공통 틀: 밤하늘 배경 + 상단 바 + 내용 + 하단 버튼 영역 (FR-11: 상담 중 모든 화면에 그만하기)
export function Screen({ step, action = '그만하기', onAction, footer, children, glowAt = '50% 30%', tab }: Props) {
  const quitGame = useQuitGame();
  const quit = onAction ?? quitGame;

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        <Image source={sky} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors />
      </View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: `radial-gradient(ellipse 85% 40% at ${glowAt}, rgba(80,88,150,0.55) 0%, rgba(80,88,150,0) 100%)` }]} />
      <SafeAreaView style={{ flex: 1 }} edges={tab ? ['top'] : ['top', 'bottom']}>
        {step || action ? (
          <View style={styles.header}>
            <Text style={styles.step}>{step}</Text>
            {action ? (
              <Pressable accessibilityRole="button" onPress={quit} style={styles.pill} hitSlop={4}>
                <Text style={styles.pillText}>{action}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {/* 입력창을 누르면 아래 버튼(손님 맞이하기 등)까지 키보드 위로 올린다. 웹은 브라우저가 맞춘다 */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
          <ScrollView contentContainerStyle={[styles.content, !(step || action) && { paddingTop: 28 }]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
      {tab ? (
        <SafeAreaView edges={['bottom']} style={{ backgroundColor: 'rgba(31,35,59,0.94)' }}>
          <TabBar current={tab} />
        </SafeAreaView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, overflow: 'hidden' },
  header: {
    height: 56,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  step: { fontSize: 20, fontFamily: HAND, color: C.ice },
  pill: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: C.panel, justifyContent: 'center' },
  pillText: { fontSize: 14, color: C.text },
  content: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 16, gap: 18 },
  footer: { paddingHorizontal: 22, paddingTop: 10, paddingBottom: 22, gap: 10 },
});
