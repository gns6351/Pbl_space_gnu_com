import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/buttons';
import { Card } from '@/components/card';
import { Hint, Lead, Title } from '@/components/text';
import { Screen } from '@/components/screen';
import { useSession } from '@/state/session';
import { C } from '@/theme/colors';

// 05 거울 · 조언 고르기 (FR-08). 한 판 동안 직접 쓴 조언 중 하나를 고른다.
export default function MirrorPickScreen() {
  const { s, set } = useSession();
  // 하나뿐이면 미리 골라 둔다
  const options = s.game?.mirrorOptions ?? []; // 서버가 준 기록장 (직접 쓴 조언들)
  const [pickedId, setPickedId] = useState<string | null>(options.length === 1 ? options[0].id : null);
  const picked = options.find((h) => h.id === pickedId) ?? null;
  if (!s.game || options.length === 0) return <Redirect href="/" />; // 웹에서 새로고침하면 판 정보가 없다

  const go = () => {
    if (!picked) return;
    // 고른 말을 들고 거울이 비추는 화면으로. 반환 API는 그 화면에서 기다린다
        set({ highlight: picked.text, pickedHighlightId: picked.id, returned: null });
    router.replace('/mirror-reflect');
  };

  return (
    <Screen
      step="거울 1/2"
      glowAt="50% 20%"
      footer={
        <>
          <Hint>✦ 돌아올 말을 만드는 데 최대 20초 걸려요</Hint>
          <PrimaryButton label="거울에 비춰 보기" onPress={go} disabled={!picked} />
        </>
      }>
      <View style={{ gap: 6 }}>
        <Title>손님에게 건넨 말 중{'\n'}하나를 골라 보세요</Title>
        <Lead>내가 직접 써서 건넨 말만 거울에 비출 수 있어요.</Lead>
      </View>
      <View style={{ gap: 10 }}>
        {options.map((h, i) => {
          const on = h.id === pickedId;
          return (
            // 그 말을 건넨 앞뒤 손님 대사를 작게 함께 보여 준다 (어떤 순간이었는지 떠올리게)
            <Card key={h.id} role="radio" on={on} onPress={() => setPickedId(h.id)} seed={i + 7} style={{ alignItems: 'flex-start' }}>
              <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.before} numberOfLines={2}>손님: {h.guestBefore}</Text>
                <Text style={styles.said}>“{h.text}”</Text>
                {h.guestAfter ? <Text style={styles.before} numberOfLines={2}>손님: {h.guestAfter}</Text> : null}
              </View>
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.ice, marginTop: 24, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: '#E8EBFF' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#E8EBFF' },
  before: { fontSize: 13, lineHeight: 19, color: C.sub },
  said: { fontSize: 15.5, lineHeight: 23, fontWeight: '500', color: C.text },
});
