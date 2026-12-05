import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { PrimaryButton } from '@/components/buttons';
import { Mirror } from '@/components/mirror';
import { Screen } from '@/components/screen';
import { players } from '@/data/players';
import { useProfile } from '@/state/profile';
import { glow } from '@/theme/colors';
import { Lead, Title } from '@/components/text';
import { notify } from '@/components/notify';
import { closeScreen } from '@/state/navigation';

// 00 내 캐릭터 고르기 (FR-13). 처음 실행 때 나오고, 첫 화면에서 다시 바꿀 수 있다.
export default function CharacterScreen() {
  const { playerId, setPlayer } = useProfile();
  const [picked, setPicked] = useState(playerId ?? players[0].id);
  const current = players.find((p) => p.id === picked) ?? players[0];
  const first = !playerId;

  const done = async () => {
    try { await setPlayer(picked); }
    catch { notify('캐릭터를 저장하지 못했어요', '다시 시도해 주세요.'); return; }
    if (first) router.replace('/');
    else closeScreen();
  };

  return (
    <Screen
      step={first ? '처음 한 번만' : '내 캐릭터'}
      action={first ? '건너뛰기' : '닫기'}
      onAction={first ? done : closeScreen}
      glowAt="50% 24%"
      footer={<PrimaryButton label={first ? '이 모습으로 시작하기' : '저장하기'} onPress={done} />}>
      <View style={{ gap: 6 }}>
        <Title>거울에 비칠 내 모습을{'\n'}골라 주세요</Title>
        <Lead>거울 장면마다 이 캐릭터가 비춰요. 나중에 설정에서 바꿀 수 있어요.</Lead>
      </View>
      <View style={{ alignItems: 'center' }}>
        <Mirror width={190} reflection={current.image} />
      </View>
      <View style={styles.grid}>
        {players.map((p, i) => {
          const on = p.id === picked;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={`캐릭터 ${i + 1}`}
              accessibilityState={{ selected: on }}
              onPress={() => setPicked(p.id)}
              style={[styles.cell, on && styles.cellOn]}>
              {/* 얼굴이 잘 보이게 위쪽을 기준으로 동그랗게 자른다 */}
              <Image source={p.image} style={styles.face} resizeMode="cover" />
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  cell: { width: '22%', aspectRatio: 1, borderRadius: 999, backgroundColor: 'rgba(191,200,255,0.16)', overflow: 'hidden' },
  cellOn: { borderWidth: 3, borderColor: '#E8EBFF', boxShadow: glow.soft },
  face: { width: '100%', height: '125%' },
});
