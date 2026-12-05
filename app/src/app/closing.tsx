import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { deleteSession, errorMessage } from '@/api/game';
import { PrimaryButton, SecondaryButton, TextButton } from '@/components/buttons';
import { Lead, Title } from '@/components/text';
import { Mirror, mirrorFit, mirrorPanel } from '@/components/mirror';
import { Screen } from '@/components/screen';
import { guestImage } from '@/data/guests';
import { playerImage } from '@/data/players';
import { useProfile } from '@/state/profile';
import { useSession } from '@/state/session';
import { C } from '@/theme/colors';
import { confirm, notify } from '@/components/notify';

const LABEL = { 수용: '받아들이기', 수정: '고쳐서 받기', 보류: '나중에 생각하기', 거부: '지금은 아니에요' } as const;

// 07 마무리 (FR-07, FR-11, FR-14)
export default function ClosingScreen() {
  const { s, reset } = useSession();
  const { playerId, addCard, removeCard, cards } = useProfile();
  const [deleting, setDeleting] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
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
          <TextButton label="이 상담 기록 삭제하기" tone="danger" disabled={deleting} onPress={remove} />
        </>
      }>
      <View style={{ gap: 6 }}>
        <Title>오늘의 상담을 마쳤어요</Title>
        {!hasCard && !originalOnly ? <Lead>오늘은 손님 이야기를 들어 준 날이에요.</Lead> : null}
      </View>
      <View style={{ alignItems: 'center', gap: 10 }}>
        {hasCard || originalOnly ? (
          // 거울 속 내 모습 위에 돌려받은 말이 노란 달빛 글상자로 뜬다
          <Mirror width={fit.width} reflection={playerImage(playerId)} reflectionOpacity={fit.reflectionOpacity}>
            <View style={[mirrorPanel, styles.warmPanel]}>
              <Text style={styles.mirrorLabel}>{selfWritten ? '오늘 내가 고쳐 쓴 말' : originalOnly ? '손님에게 한 말 · 원문' : '오늘 거울이 돌려준 말'}</Text>
              <Text style={[styles.mirrorText, fit.text]}>{displayed}</Text>
            </View>
          </Mirror>
        ) : (
          <Mirror width={240} reflection={s.guestId ? guestImage(s.guestId, 'relieved') : undefined} />
        )}
        {s.decision ? (
          <View style={styles.decision}>
            <Text style={styles.decisionText}>내 선택 · {LABEL[s.decision]}</Text>
          </View>
        ) : null}
      </View>
      {hasCard ? (
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showOriginal }} onPress={() => setShowOriginal(!showOriginal)} style={styles.chip}>
            <Text style={styles.chipText}>손님에게 한 말 · 원문 {showOriginal ? '▴' : '▾'}</Text>
          </Pressable>
          {showOriginal ? (
            <View style={styles.original}>
              <Text style={styles.originalText}>{s.highlight}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {saveFailed && <SecondaryButton label="카드 저장 다시 시도" onPress={() => setSaveFailed(false)} />}
      <Text style={styles.note}>
        {hasCard && s.saveConsent ? (cards.some((card) => card.id === id) ? '카드 보관함에 저장했어요.' : saved ? '카드를 보관함에서 지웠어요.' : saveFailed ? '카드 저장에 실패했어요.' : '카드를 저장하고 있어요.') : !hasCard ? '돌아온 문장이 없어 카드를 남기지 않았어요.' : `${s.game?.store ? '이번 대화는 서버에 보관했지만, 카드 보관함은 이 폰에 저장한 카드만 보여 줘요.' : '이 폰 저장에 동의하지 않아 카드는 남지 않아요.'} 다음 상담부터 카드를 남기려면 설정에서 '돌려받은 문장 카드 저장'을 켜 주세요.`}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  warmPanel: { backgroundColor: 'rgba(255,248,218,0.9)', gap: 4, alignItems: 'center' },
  mirrorLabel: { fontSize: 12, fontWeight: '600', color: '#7A6F98', textAlign: 'center' },
  mirrorText: { color: '#3A3355', textAlign: 'center' },
  decision: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, backgroundColor: 'rgba(255,244,199,0.15)' },
  decisionText: { fontSize: 13, fontWeight: '600', color: C.warm },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.panel, justifyContent: 'center' },
  chipText: { fontSize: 13, color: C.ice },
  note: { fontSize: 13, lineHeight: 19, color: C.sub, textAlign: 'center' },
  original: { alignSelf: 'stretch', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: C.panel },
  originalText: { fontSize: 14, lineHeight: 21, color: C.text },
});
