import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/buttons';
import { Screen } from '@/components/screen';
import { useProfile } from '@/state/profile';
import { closeScreen } from '@/state/navigation';
import { useStartGame } from '@/state/use-start-game';
import { C, glow } from '@/theme/colors';
import { CRAYON, HAND } from '@/theme/fonts';
import { CrayonFrame, plain } from '@/components/crayon';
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
      <View style={{ gap: 6 }}>
        <Text style={styles.title}>거울이 돌려준 말들</Text>
      </View>
      {cards.length === 0 ? (
        <View style={{ paddingVertical: 40, gap: 8 }}>
          <Text style={[styles.body, { textAlign: 'center' }]}>아직 보관한 카드가 없어요.</Text>
          {consent && !consent.saveCards ? (
            <Text style={[styles.body, { textAlign: 'center' }]}>카드 저장이 꺼져 있어요. 설정에서 &apos;돌려받은 문장 카드 저장&apos;을 켜면 다음 상담부터 이 폰에 카드가 남아요.</Text>
          ) : null}
        </View>
      ) : (
        cards.map((c, i) => (
          <View key={c.id} style={[styles.card, i === 0 && styles.cardLatest, CRAYON && plain]}>
            {CRAYON ? <CrayonFrame fill={i === 0 ? '#E3F0FC' : 'rgba(255,255,255,0.06)'} stroke={i === 0 ? '#3E5366' : C.border} radius={20} seed={i + 1} grainOpacity={i === 0 ? 0.07 : 0.03} /> : null}
            <View style={styles.meta}>
              <Text style={[styles.metaText, i === 0 && { color: '#3E5366' }]}>{formatDate(c.createdAt)}</Text>
              {c.decision ? <Text style={[styles.metaText, i === 0 && { color: '#3E5366' }]}>{c.decision}</Text> : null}
            </View>
            <Text style={[styles.text, i === 0 && { color: C.onGlass }]}>{c.text}</Text>
            {c.advice ? (
              <Text style={[styles.worry, i === 0 && { color: '#3E5366' }]}>손님에게 한 말: {c.advice}</Text>
            ) : null}
            <Text style={[styles.worry, i === 0 && { color: '#3E5366' }]} numberOfLines={1}>
              처음 걱정: {c.worry}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="이 카드 삭제" onPress={() => remove(c.id)} style={styles.delete}>
              <Text style={{ fontSize: 14, color: i === 0 ? '#8A3A2C' : C.danger }}>삭제</Text>
            </Pressable>
          </View>
        ))
      )}
      <Text style={styles.note}>이 폰에 저장한 카드예요. 서버에 보관한 상담 기록은 설정 → 서버에 보관한 상담에서 보고 지울 수 있어요.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 25, fontFamily: HAND, fontWeight: 'normal', color: C.text },
  body: { fontSize: 14, lineHeight: 22, color: C.muted },
  note: { fontSize: 14, lineHeight: 21, color: C.sub, textAlign: 'center', paddingTop: 4 },
  card: { padding: 18, borderRadius: 20, borderWidth: 1, borderColor: C.border, backgroundColor: 'rgba(255,255,255,0.06)', gap: 8 },
  cardLatest: { borderWidth: 0, backgroundColor: '#E3F0FC', backgroundImage: 'linear-gradient(160deg, #F6FBFF 0%, #D6E8F8 100%)', boxShadow: glow.soft },
  meta: { flexDirection: 'row', justifyContent: 'space-between' },
  metaText: { fontSize: 14, color: C.muted },
  text: { fontSize: 16, lineHeight: 26, fontWeight: '500', color: C.text },
  worry: { fontSize: 14, color: C.sub },
  delete: { alignSelf: 'flex-end', minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
});
