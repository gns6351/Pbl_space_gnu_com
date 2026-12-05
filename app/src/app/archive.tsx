import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/buttons';
import { Screen } from '@/components/screen';
import { useProfile } from '@/state/profile';
import { closeScreen } from '@/state/navigation';
import { useStartGame } from '@/state/use-start-game';
import { C, glow } from '@/theme/colors';
import { HAND } from '@/theme/fonts';
import { Title } from '@/components/text';
import { confirm, notify } from '@/components/notify';

function formatDate(iso: string) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

// 08 카드 보관함 (FR-14). 기기에만 저장된 카드를 보여 주고 지울 수 있다.
export default function ArchiveScreen() {
  const { cards, removeCard, consent } = useProfile();
  const start = useStartGame();
  const remove = async (id: string) => {
    if (!(await confirm('이 카드를 삭제할까요?', '삭제한 카드는 되돌릴 수 없어요.', '삭제'))) return;
    removeCard(id).catch(() => notify('카드를 삭제하지 못했어요', '다시 시도해 주세요.'));
  };

  return (
    <Screen
      step="카드 보관함"
      action="닫기"
      onAction={closeScreen}
      glowAt="50% 10%"
      footer={<PrimaryButton label="새 상담 시작하기" onPress={start} />}>
      <Title>거울이 돌려준 말들</Title>
      {cards.length === 0 ? (
        <View style={{ paddingVertical: 40, gap: 8 }}>
          <Text style={[styles.body, { textAlign: 'center' }]}>아직 보관한 카드가 없어요.</Text>
          {consent && !consent.saveCards ? (
            <Text style={[styles.body, { textAlign: 'center' }]}>카드 저장이 꺼져 있어요. 설정에서 &apos;돌려받은 문장 카드 저장&apos;을 켜면 다음 상담부터 이 폰에 카드가 남아요.</Text>
          ) : null}
        </View>
      ) : (
        // 모아 두는 기념 카드: 노란 달빛 카드에 돌려받은 말을 손글씨로
        cards.map((c) => (
          <View key={c.id} style={styles.card}>
            <Text style={styles.text}>{c.text}</Text>
            {c.advice ? <Text style={styles.worry}>손님에게 한 말: {c.advice}</Text> : null}
            <Text style={styles.worry} numberOfLines={1}>
              처음 걱정: {c.worry}
            </Text>
            <View style={styles.meta}>
              {c.decision ? <Text style={styles.chip}>{c.decision}</Text> : null}
              <Text style={styles.metaText}>{formatDate(c.createdAt)}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="이 카드 삭제" onPress={() => remove(c.id)} style={styles.delete} hitSlop={6}>
                <Text style={styles.deleteText}>삭제</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
      <Text style={styles.note}>이 폰에 저장한 카드예요. 서버에 보관한 상담 기록은 설정 → 서버에 보관한 상담에서 보고 지울 수 있어요.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 14, lineHeight: 22, color: C.muted },
  note: { fontSize: 13, lineHeight: 19, color: C.sub, textAlign: 'center', paddingTop: 4 },
  card: { paddingVertical: 16, paddingHorizontal: 18, borderRadius: 22, backgroundColor: '#F8EFCB', backgroundImage: 'radial-gradient(ellipse 90% 90% at 50% 40%, #FFF8DA 0%, #F3E6B5 100%)', boxShadow: glow.warm, gap: 6 },
  text: { fontSize: 20, lineHeight: 27, fontFamily: HAND, color: '#3A3355' },
  worry: { fontSize: 13, lineHeight: 19, color: '#6E6590' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  chip: { fontSize: 12, color: '#5A4F80', backgroundColor: 'rgba(58,51,85,0.1)', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, overflow: 'hidden' },
  metaText: { fontSize: 12, color: '#8A80A8' },
  delete: { marginLeft: 'auto', minHeight: 36, paddingHorizontal: 8, justifyContent: 'center' },
  deleteText: { fontSize: 13, color: '#A0475E' },
});
