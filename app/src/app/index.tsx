import { Redirect, router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Card } from '@/components/card';
import { Mirror } from '@/components/mirror';
import { Screen } from '@/components/screen';
import { Title } from '@/components/text';
import { playerImage } from '@/data/players';
import { useProfile } from '@/state/profile';
import { useStartGame } from '@/state/use-start-game';
import { C } from '@/theme/colors';

// 홈. 처음 실행이면 캐릭터 고르기로, 동의가 저장돼 있으면 바로 걱정 입력으로 간다.
// 거울에는 내가 고른 캐릭터가 비친다. 캐릭터는 설정에서만 바꾼다.
export default function HomeScreen() {
  const { loaded, playerId, cards } = useProfile();
  const start = useStartGame();

  if (loaded && !playerId) return <Redirect href="/character" />;

  return (
    <Screen
      step=""
      action={null}
      tab="home"
      glowAt="50% 42%"
      footer={
        <>
          <Card on onPress={loaded ? start : undefined} label="상담 시작하기" seed={3}>
            <Icon d="M4 6.5C4 5 5 4 6.5 4h11C19 4 20 5 20 6.5v7c0 1.5-1 2.5-2.5 2.5H11l-4 4v-4h-.5C5 16 4 15 4 13.5z" color={C.lilac} />
            <Text style={styles.cardText}>상담 시작하기</Text>
            <Text style={styles.chev}>›</Text>
          </Card>
          <Card onPress={() => router.push('/archive')} label="카드 보관함">
            <Icon d="M7 3.5h10a2 2 0 012 2v13a2 2 0 01-2 2H7a2 2 0 01-2-2v-13a2 2 0 012-2zM12 8.2l1.1 2.3 2.4.3-1.8 1.6.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.6 2.4-.3z" color={C.warm} />
            <Text style={styles.cardText}>
              카드 보관함{cards.length ? <Text style={styles.count}> {cards.length}</Text> : null}
            </Text>
            <Text style={styles.chev}>›</Text>
          </Card>
        </>
      }>
      <Title>오늘은 어떤 손님이{'\n'}찾아올까요?</Title>
      <View style={{ alignItems: 'center', paddingTop: 4 }}>
        <Mirror width={250} reflection={playerImage(playerId)} />
      </View>
    </Screen>
  );
}

function Icon({ d, color }: { d: string; color: string }) {
  return (
    <View style={styles.icon}>
      <Svg width={24} height={24} viewBox="0 0 24 24">
        <Path d={d} stroke={color} strokeWidth={1.8} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 44, height: 44, borderRadius: 15, backgroundColor: 'rgba(230,214,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  cardText: { flex: 1, fontSize: 16, fontWeight: '700', color: C.text },
  count: { fontWeight: '400', color: C.muted },
  chev: { fontSize: 22, color: C.ice },
});
