import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { Bubble } from '@/components/bubble';
import { PrimaryButton } from '@/components/buttons';
import { Mirror } from '@/components/mirror';
import { Screen } from '@/components/screen';
import { guestImage } from '@/data/guests';
import { useSession } from '@/state/session';
import { Title } from '@/components/text';

// 04-3 손님 배웅. 조언이 적절했는지와 상관없이 모든 판에서 편해진 표정으로 배웅한다.
export default function FarewellScreen() {
  const { s } = useSession();
  if (!s.game) return <Redirect href="/" />; // 웹에서 새로고침하면 판 정보가 없다
  // 서버가 조언이 있었으면 mirror, 없었으면 done 단계를 준다.
  const hasAdvice = s.game?.stage === 'mirror';
  const next = () => router.replace(hasAdvice ? '/mirror-pick' : '/closing');

  return (
    <Screen step="손님 배웅" glowAt="50% 42%" footer={<PrimaryButton label={hasAdvice ? '거울 앞에 서기' : '마무리하기'} onPress={next} />}>
      <Title>{s.game?.guest?.name ? `${s.game.guest.name} 님이` : '손님이'}{'\n'}한결 편해 보여요</Title>
      <View style={{ alignItems: 'center', gap: 16 }}>
        <Mirror width={260} reflection={s.guestId ? guestImage(s.guestId, 'relieved') : undefined} />
        {/* 손님이 직접 건네는 인사 */}
        <Bubble from="guest" text="오늘 이야기 들어 줘서 고마워요." seed={4} style={{ alignSelf: 'center' }} />
      </View>
    </Screen>
  );
}
