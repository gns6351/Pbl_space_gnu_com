import { Gaegu_400Regular, Gaegu_700Bold, useFonts } from '@expo-google-fonts/gaegu';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { ProfileProvider } from '@/state/profile';
import { SessionProvider } from '@/state/session';
import { C } from '@/theme/colors';

export default function RootLayout() {
  // 손글씨 글꼴을 다 읽기 전에는 화면을 그리지 않는다 (글꼴이 깜빡 바뀌는 것 방지)
  const [fontsLoaded] = useFonts({ Gaegu_400Regular, Gaegu_700Bold });
  // 휴대폰 브라우저에서 키보드가 올라오면 화면 높이를 줄여, 앱처럼 입력창과 버튼이 키보드 위로 오게 한다 (Chrome·삼성 인터넷)
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (meta && !meta.content.includes('interactive-widget')) meta.content += ', interactive-widget=resizes-content';
  }, []);
  if (!fontsLoaded) return null;

  return (
    <ProfileProvider>
    <SessionProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="consent" />
        {/* 두 번 눌러도 같은 화면이 겹쳐 열리지 않게 한 개만 둔다 */}
        <Stack.Screen name="settings" dangerouslySingular />
        <Stack.Screen name="character" dangerouslySingular />
        <Stack.Screen name="farewell" />
        <Stack.Screen name="archive" dangerouslySingular />
        <Stack.Screen name="worry" />
        <Stack.Screen name="guest" />
        <Stack.Screen name="talk" />
        <Stack.Screen name="mirror-pick" />
        <Stack.Screen name="mirror-reflect" options={{ gestureEnabled: false }} />
        <Stack.Screen name="mirror-compare" />
        <Stack.Screen name="closing" />
        <Stack.Screen name="safety" options={{ gestureEnabled: false }} />
      </Stack>
    </SessionProvider>
    </ProfileProvider>
  );
}
