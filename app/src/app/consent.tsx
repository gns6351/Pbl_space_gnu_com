import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { PrimaryButton } from '@/components/buttons';
import { Caution } from '@/components/caution';
import { Check, ConsentNotice } from '@/components/consent-notice';
import { Screen } from '@/components/screen';
import { useProfile } from '@/state/profile';
import { useSession } from '@/state/session';
import { Hint, Lead, Title } from '@/components/text';
import { notify } from '@/components/notify';

// 01 접수 · 동의 (FR-01). 처음 한 번만 묻고 기기에 저장한다. 바꾸려면 설정 화면에서.
export default function ConsentScreen() {
  const { agree } = useProfile();
  const { set } = useSession();
  const [required, setRequired] = useState(false);
  const [save, setSave] = useState(false);

  const next = async () => {
    try { await agree(save); }
    catch { notify('동의를 저장하지 못했어요', '다시 시도해 주세요.'); return; }
    set({ saveConsent: save });
    router.replace({ pathname: '/worry', params: { from: 'consent' } });
  };

  return (
    <Screen
      step="접수 1/2"
      footer={
        <>
          <PrimaryButton label="동의하고 시작하기" onPress={next} disabled={!required} />
          <Hint>동의는 한 번만 받고, 설정에서 바꿀 수 있어요.</Hint>
        </>
      }>
      <View style={{ gap: 6 }}>
        <Title>시작하기 전에{'\n'}확인해 주세요</Title>
        <Lead>상담에서 나눈 이야기가 어떻게 쓰이는지 알려 드려요.</Lead>
      </View>
      <ConsentNotice />
      <Caution items={['실명, 연락처 같은 개인정보는 입력하지 마세요.', '이 게임은 자기성찰을 위한 역할극이에요.']} />
      <View>
        <Check checked={required} onToggle={() => setRequired(!required)} label="(필수) 위 내용에 동의해요" />
        <Check checked={save} onToggle={() => setSave(!save)} label="(선택) 돌려받은 문장 카드를 이 폰에 저장할게요" />
      </View>
    </Screen>
  );
}
