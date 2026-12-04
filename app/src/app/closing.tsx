import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { deleteSession, errorMessage } from '@/api/game';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { Mirror, mirrorFit, mirrorPanel } from '@/components/mirror';
import { Screen } from '@/components/screen';
import { guestImage } from '@/data/guests';
import { playerImage } from '@/data/players';
import { useProfile } from '@/state/profile';
import { useSession } from '@/state/session';
import { C } from '@/theme/colors';
import { HAND } from '@/theme/fonts';
import { confirm, notify } from '@/components/notify';

const LABEL = { 수용: '받아들이기', 수정: '고쳐서 받기', 보류: '나중에 생각하기', 거부: '지금은 아니에요' } as const;

// 07 마무리 (FR-07, FR-11, FR-14)
export default function ClosingScreen() {
  const { s, reset } = useSession();
  const { playerId, addCard, removeCard, cards } = useProfile();
  const [deleting, setDeleting] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saved, setSaved] = useState(false); // 한 번 저장됐으면, 나중에 보관함에서 지워도 '저장하는 중'으로 보이지 않게
  const id = s.game?.id;
  const hasCard = !!s.highlight && !!s.returned;
  // 문장이 길면 거울을 키워 잘리지 않게 한다 (라벨 두 줄 몫으로 20자 여유)
  const originalOnly = s.game?.mirror?.shown === 'original_only';
  // 점검에 실패해 원문만 보였어도 플레이어가 직접 고쳐 썼으면 그 문장을 보여 준다 (FR-09)
  const selfWritten = originalOnly && hasCard;
  const displayed = originalOnly && !selfWritten ? s.game?.mirror?.original : s.returned;
  const fit = mirrorFit((displayed ?? '').length + 20);
  const savedId = useRef<string | null>(null);

  // 저장에 동의한 판만 카드 보관함(기기)에 한 번 저장한다
  useEffect(() => {
    if (!id || !hasCard || !s.saveConsent || savedId.current || saveFailed) return;
    savedId.current = 'pending';
    addCard({ id, worry: s.worry, text: s.returned ?? '', advice: s.highlight ?? undefined, decision: s.decision ? LABEL[s.decision] : null }).then(() => setSaved(true), () => { savedId.current = null; setSaveFailed(true); });
  }, [id, saveFailed, hasCard, s.saveConsent, s.worry, s.returned, s.highlight, s.decision, addCard]);

  const restart = () => {
    reset();
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  };

  const remove = async () => {
    if (!id || deleting) return;
    if (!(await confirm('이 상담 기록을 삭제할까요?', '대화 기록과 이 상담의 카드가 함께 지워지고, 되돌릴 수 없어요.', '삭제'))) return;
    setDeleting(true);
    try {
      await deleteSession(id);
      await removeCard(id);
      restart();
    } catch (error) {
      notify('기록을 삭제하지 못했어요', errorMessage(error));
    } finally { setDeleting(false); }
  };

  if (!id) return <Redirect href="/" />; // 웹에서 새로고침하면 판 정보가 없다

  return (
    <Screen
      step="마무리"
      glowAt="50% 36%"
      footer={
        <>
          <PrimaryButton label="처음으로" onPress={restart} />
          {hasCard && s.saveConsent ? <SecondaryButton label="카드 보관함 보기" onPress={() => router.push('/archive')} /> : null}
          <SecondaryButton label="이 상담 기록 삭제하기" tone="danger" disabled={deleting} onPress={remove} />
        </>
      }>
      <View style={{ gap: 6 }}>
        <Text style={styles.title}>오늘의 상담을 마쳤어요</Text>
      </View>
      <View style={{ alignItems: 'center' }}>
        {hasCard || originalOnly ? (
          <Mirror width={fit.width} height={fit.height} reflection={playerImage(playerId)} reflectionOpacity={fit.reflectionOpacity} style={{ paddingHorizontal: fit.width * 0.11, gap: 10 }}>
            <Text style={styles.mirrorLabel}>{selfWritten ? '오늘 내가 고쳐 쓴 말' : originalOnly ? '손님에게 한 말 · 원문' : '오늘 거울이 돌려준 말'}</Text>
            <Text style={[styles.mirrorText, fit.text, mirrorPanel]}>{displayed}</Text>
            {s.decision ? <Text style={styles.mirrorLabel}>내 선택 · {LABEL[s.decision]}</Text> : null}
          </Mirror>
        ) : (
          <Mirror width={200} height={260} style={{ justifyContent: 'flex-end' }}>
            {s.guestId ? <Image source={guestImage(s.guestId, 'relieved')} style={{ width: '100%', height: '92%' }} resizeMode="contain" /> : null}
          </Mirror>
        )}
      </View>
      {hasCard ? (
        <View style={styles.original}>
          <Text style={styles.originalLabel}>손님에게 한 말 · 원문</Text>
          <Text style={styles.originalText}>{s.highlight}</Text>
        </View>
      ) : null}
      {!hasCard && !originalOnly ? <Text style={[styles.body, { textAlign: 'center' }]}>오늘은 손님 이야기를 들어 준 날이에요.</Text> : null}
      {saveFailed && <SecondaryButton label="카드 저장 다시 시도" onPress={() => setSaveFailed(false)} />}
      <Text style={styles.note}>
        {hasCard && s.saveConsent ? (cards.some((card) => card.id === id) ? '카드 보관함에 저장했어요.' : saved ? '카드를 보관함에서 지웠어요.' : saveFailed ? '카드 저장에 실패했어요.' : '카드를 저장하고 있어요.') : !hasCard ? '돌아온 문장이 없어 카드를 남기지 않았어요.' : `${s.game?.store ? '이번 대화는 서버에 보관했지만, 카드 보관함은 이 폰에 저장한 카드만 보여 줘요.' : '이 폰 저장에 동의하지 않아 카드는 남지 않아요.'} 다음 상담부터 카드를 남기려면 설정에서 '돌려받은 문장 카드 저장'을 켜 주세요.`}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 25, fontFamily: HAND, fontWeight: 'normal', color: C.text, textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 22, color: C.muted, textAlign: 'center' },
  mirrorLabel: { fontSize: 17, fontFamily: HAND, color: '#3E5366', textAlign: 'center' },
  mirrorText: { color: C.onGlass, textAlign: 'center' },
  note: { fontSize: 14, color: C.sub, textAlign: 'center' },
  original: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: 'rgba(255,255,255,0.04)', gap: 2 },
  originalLabel: { fontSize: 14, fontWeight: '500', color: C.sub },
  originalText: { fontSize: 14, lineHeight: 21, color: C.text },
});
