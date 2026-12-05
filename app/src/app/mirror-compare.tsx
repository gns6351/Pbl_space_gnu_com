import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { errorMessage, game, isSessionGone, newRequestId } from '@/api/game';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { Mirror, mirrorFit, mirrorPanel } from '@/components/mirror';
import { Screen } from '@/components/screen';
import { playerImage } from '@/data/players';
import { useProfile } from '@/state/profile';
import { useSession } from '@/state/session';
import { useQuitGame } from '@/state/use-quit-game';
import { C } from '@/theme/colors';
import { Title } from '@/components/text';

const DECISIONS = [
  { key: '수용', label: '받아들이기' },
  { key: '수정', label: '고쳐서 받기' },
  { key: '보류', label: '나중에 생각하기' },
  { key: '거부', label: '지금은 아니에요' },
] as const;

// 06 거울 · 비교와 판단 (FR-09)
export default function MirrorCompareScreen() {
  const { s, set } = useSession();
  const { playerId } = useProfile();
  const [text, setText] = useState(s.returned ?? s.highlight ?? '');
  const [decision, setDecision] = useState<(typeof DECISIONS)[number]['key'] | null>(null);
  const failed = s.returned === null; // 점검 실패: 새 문장 없이 원문만 비춘다
  // 거울에 보인 문장. 점검에 실패했으면 원문이고, 이것도 직접 고쳐 나에게 하는 말로 바꿀 수 있다 (FR-09)
  const shown = s.returned ?? s.highlight ?? '';
  // FR-09: 문장을 실제로 고쳤을 때만 '고쳐서 받기'. 고치면 판단이 '고쳐서 받기'로 바뀐다
  const changed = text.trim() !== shown.trim();
  const options = DECISIONS;
  const [showPast, setShowPast] = useState(false);
  const [inputHeight, setInputHeight] = useState<number | null>(null); // 웹은 여러 줄 입력칸이 저절로 늘지 않는다
  const fit = mirrorFit(text.length); // 점검 실패: 새 문장 없이 원문만

  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [gone, setGone] = useState(false); // 서버에 이 판이 없으면 처음부터 다시
  const restart = useQuitGame({ ask: false }); // 서버에 판이 없을 때 처음부터
  const decisionRid = useRef(newRequestId()).current; // 다시 시도할 때 같은 요청 번호 (FR-12)

  // 판단을 서버에 보낸다 (FR-09). 문장을 고쳤으면 고친 문장도 함께
  const finish = async () => {
    if (!decision || !s.game || sending) return;
    setSending(true);
    setError('');
    try {
      if (!text.trim()) { setError('받아들일 문장을 입력해 주세요.'); return; }
      if (decision === '수정' && !changed) { setError('문장을 고친 뒤 고쳐서 받기를 골라 주세요.'); return; }
      const edited = changed ? text.trim() : undefined;
      const v = await game.decision(s.game.id, VERDICT[decision], edited, decisionRid);
      if (v.stage === 'help') {
        set({ game: v });
        router.push('/safety');
        return;
      }
      const stored = v.decision;
      const choice = DECISIONS.find((d) => VERDICT[d.key] === stored?.verdict);
      if (!stored || !choice) {
        setError('저장된 판단을 확인하지 못했어요. 다시 시도해 주세요.');
        return;
      }
      // 점검에 실패했어도 직접 고친 문장이 있으면 그것이 돌려받는 말이다
      set({ game: v, decision: choice.key, returned: stored.aiDraft === null && stored.edited == null ? null : stored.final });
      router.replace('/closing');
    } catch (e) {
      setGone(isSessionGone(e));
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const edit = (value: string) => {
    setText(value);
    if (value.trim() !== shown.trim()) setDecision('수정');
    else if (decision === '수정') setDecision(null);
  };

  if (!s.game) return <Redirect href="/" />; // 웹에서 새로고침하면 판 정보가 없다

  return (
    <Screen
      step="거울 2/2"
      glowAt="50% 46%"
      footer={
        <>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <PrimaryButton label={sending ? '기록하는 중…' : gone ? '처음부터 다시 시작' : error ? '다시 시도하기' : '마무리하기'} onPress={gone ? restart : finish} disabled={(!decision && !gone) || sending} />
        </>
      }>

      <Title>이 말을 나에게{'\n'}어떻게 할까요?</Title>
      {/* 지난 대화(처음 걱정·손님에게 한 말)는 접어 두고, 필요할 때 펼쳐 본다 */}
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showPast }} onPress={() => setShowPast(!showPast)} style={styles.chip}>
          <Text style={styles.chipText}>지난 대화 보기 {showPast ? '▴' : '▾'}</Text>
        </Pressable>
        {showPast ? (
          <View style={{ gap: 8, alignSelf: 'stretch' }}>
            <Ctx label="처음 적은 걱정" text={s.worry} />
            <Ctx label="손님에게 한 말" text={s.highlight ?? ''} />
          </View>
        ) : null}
      </View>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Mirror width={fit.width} reflection={playerImage(playerId)} reflectionOpacity={fit.reflectionOpacity}>
          <Text style={styles.mirrorLabel}>{failed ? '거울에 비친 말' : '거울이 돌려준 말'}</Text>
          <TextInput
            value={text}
            onChangeText={edit}
            onContentSizeChange={(e) => setInputHeight(e.nativeEvent.contentSize.height)}
            editable={!sending}
            multiline
            accessibilityLabel={failed ? '손님에게 한 말 원문' : '거울이 돌려준 말'}
            style={[styles.mirrorText, fit.text, mirrorPanel, { maxHeight: fit.height * 0.55 }, Platform.OS === 'web' && inputHeight ? { height: inputHeight } : null]}
          />
        </Mirror>
        <Text style={styles.hint}>
          {failed ? '이번에는 새 문장을 만들지 못해 원래 했던 말을 비춰요. 눌러서 나에게 하는 말로 고칠 수 있어요' : "✎ 거울 속 문장을 고치면 '고쳐서 받기'를 고를 수 있어요"}
        </Text>
      </View>
      <View style={styles.grid}>
        {options.map((d) => {
          // 고친 문장은 '고쳐서 받기'로만, 고치지 않았으면 '고쳐서 받기'를 고를 수 없다
          const off = sending || (d.key === '수정' ? !changed : changed);
          return (
            <View key={d.key} style={{ width: '48%' }}>
              {decision === d.key ? (
                <PrimaryButton label={d.label} onPress={() => setDecision(d.key)} disabled={off} />
              ) : (
                <SecondaryButton label={d.label} onPress={() => setDecision(d.key)} disabled={off} />
              )}
            </View>
          );
        })}
      </View>
      {changed ? (
        <>
          <Text style={styles.hint}>{"고친 문장은 '고쳐서 받기'로 기록돼요. 다른 선택을 하려면 원래 문장으로 되돌려 주세요."}</Text>
          <SecondaryButton label="원래 문장으로 되돌리기" disabled={sending} onPress={() => edit(shown)} />
        </>
      ) : null}
      <Text style={styles.hint}>어떤 선택이든 똑같이 오늘 상담의 마무리로 기록돼요</Text>
    </Screen>
  );
}

function Ctx({ label, text }: { label: string; text: string }) {
  return (
    <View style={styles.ctx}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: C.lilac }}>{label}</Text>
      <Text style={{ fontSize: 14, lineHeight: 21, color: C.text }}>{text}</Text>
    </View>
  );
}

// 앱의 선택 → 서버의 verdict
const VERDICT = { 수용: 'accept', 수정: 'modify', 보류: 'hold', 거부: 'reject' } as const;

const styles = StyleSheet.create({
  error: { fontSize: 14, lineHeight: 21, color: C.danger, textAlign: 'center' },
  ctx: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: C.panel, gap: 2 },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.panel, justifyContent: 'center' },
  chipText: { fontSize: 13, color: C.ice },
  mirrorLabel: { fontSize: 13, fontWeight: '600', color: '#4A5190' },
  mirrorText: { width: '100%', minHeight: 110, color: C.onGlass, textAlign: 'center', textAlignVertical: 'center' },
  hint: { fontSize: 13, lineHeight: 19, color: C.sub, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
});
