import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { errorMessage, game, GameError, newRequestId, View as GameView } from '@/api/game';
import { Check } from '@/components/consent-notice';
import { useProfile } from '@/state/profile';
import { PrimaryButton } from '@/components/buttons';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Waiting } from '@/components/waiting';
import { useGameConfig } from '@/state/use-game-config';
import { useSession } from '@/state/session';
import { C } from '@/theme/colors';
import { Hint, Lead, Title } from '@/components/text';

type Mode = 'write' | 'example';

// 02 접수 · 걱정 입력 (FR-02: 5~300자 또는 예시 3종). 예시와 저장 선택 문구는 서버 설정(game.json)에서 받는다
export default function WorryScreen() {
  const { set } = useSession();
  const { from } = useLocalSearchParams<{ from?: string }>(); // 동의 화면에서 바로 왔으면 접수 2/2
  const { consent } = useProfile();
  const { examples, consent: notice } = useGameConfig();
  const [storeDialogue, setStoreDialogue] = useState(false);
  const [mode, setMode] = useState<Mode>('write');
  const [text, setText] = useState('');
  const [pickedId, setPickedId] = useState<string | null>(null); // 고른 예시 걱정의 id
  const [sending, setSending] = useState(false);  // 서버가 손님을 만드는 중
  const [error, setError] = useState('');

  const trimmed = text.trim();
  const length = Array.from(trimmed).length;
  const tooShort = mode === 'write' && length > 0 && length < 5; // 쓰기 전에는 경고하지 않는다
  const picked = examples.find((e) => e.id === pickedId) ?? null;
  const valid = mode === 'example' ? !!picked : length >= 5 && length <= 300;
  const worry = mode === 'example' ? picked?.text ?? '' : trimmed;
  // 예시는 서버의 예시 번호로 보낸다 (api.md: worry 또는 exampleId)
  const input = mode === 'example' && picked ? { exampleId: picked.id } : { worry: trimmed };

  // 다시 시도할 때 같은 판과 같은 요청 번호를 쓴다 (FR-12). 걱정을 고치면 걱정 요청 번호만 새로 만든다
  const attempt = useRef<{ id: string | null; createRid: string; worryRid: string; worry: string } | null>(null);

  const next = async () => {
    if (sending || !valid) return;
    if (!consent) { router.replace('/consent'); return; }
    setSending(true);
    setError('');

    let a = attempt.current;
    if (!a) a = attempt.current = { id: null, createRid: newRequestId(), worryRid: newRequestId(), worry };
    else if (a.worry !== worry) Object.assign(a, { worry, worryRid: newRequestId() });

    const go = (v: GameView) => {
      attempt.current = null;
      set({ worry: v.worry ?? worry, game: v, guestId: null, pickedHighlightId: null });
      // 위험이 감지되면 도움 안내로, 아니면 손님 맞이로
      router.replace(v.stage === 'help' ? '/safety' : '/guest');
    };

    try{
      // 이 판에서 명시적으로 선택한 경우에만 서버에 저장한다.
      if (!a.id) a.id = (await game.create(storeDialogue, a.createRid)).id;
      // 2) 걱정을 내보낸다. 서버가 위험 여부를 보고, 손님을 만든다.
      go(await game.worry(a.id, input, a.worryRid));
    } catch (e) {
      // 앞선 요청이 이미 처리됐으면(응답만 못 받았으면) 지금 상태를 받아 이어 간다
      if (e instanceof GameError && e.code === 'WRONG_STAGE' && a.id) {
        try {
          const v = await game.get(a.id);
          if (v.stage === 'guest' || v.stage === 'help') return go(v);
        } catch {}
      }
      if (e instanceof GameError && e.code === 'NOT_FOUND') {
        attempt.current = null;
        setError('이전 접수가 만료됐어요. 입력은 그대로 있으니 다시 시도해 주세요.');
        return;
      }
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  // 동의 체크는 버튼 바로 위에 둔다. 보내는 중·실패 뒤에는 고른 내용을 글로 보여 준다
  const storeRow =
    sending || error ? (
      <Hint>{storeDialogue ? '이번 대화 서버 저장에 동의했어요.' : '이번 대화는 서버 파일에 저장하지 않아요.'}</Hint>
    ) : (
      <Check checked={storeDialogue} onToggle={() => setStoreDialogue(!storeDialogue)} label={notice.store_label} />
    );

  return (
    <Screen
      step={from === 'consent' ? '접수 2/2' : '접수'}
      footer={
        sending ? (
          <>
            {storeRow}
            <Waiting text="손님이 상담소로 오고 있어요" />
          </>
        ) : (
          <>
            {storeRow}
            {error ? <Text style={styles.warn}>{error}</Text> : null}
            <PrimaryButton label={error ? '다시 시도하기' : '손님 맞이하기'} onPress={next} disabled={!valid} />
          </>
        )
    }>
      <View style={{ gap: 6 }}>
        <Title>요즘 마음에 걸리는{'\n'}일이 있나요?</Title>
        <Lead>털어놓은 고민을 닮은 손님이 상담소를 찾아와요.</Lead>
      </View>

      <Segmented<Mode>
        options={[
          { key: 'write', label: '직접 쓰기' },
          { key: 'example', label: '예시에서 고르기' },
        ]}
        value={mode}
        onChange={setMode}
      />

      {mode === 'write' ? (
        <View style={{ gap: 8 }}>
          {/* 안쪽 여백은 바깥 틀에 둔다. 글이 길어 스크롤돼도 테두리 밖으로 나가지 않게 */}
          <View style={styles.inputBox}>
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              placeholder="다음 주 발표가 있는데 준비가 하나도 안 된 것 같아요"
              placeholderTextColor={C.sub}
              style={styles.input}
              textAlignVertical="top"
              accessibilityLabel="고민 입력"
            />
            <Text style={styles.counter}>{length} / 300</Text>
          </View>
          {length > 300 ? <Text style={styles.warn}>300자까지 쓸 수 있어요</Text> : null}
          {tooShort ? <Text style={styles.warn}>5자 이상 써 주세요</Text> : null}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {examples.map((e, i) => {
            const on = pickedId === e.id;
            return (
              // 고르지 않은 카드는 한 줄만, 고른 카드는 걱정 전체를 펼쳐 보여 준다
              <Card key={e.id} role="radio" on={on} onPress={() => setPickedId(on ? null : e.id)} seed={i + 5} style={{ alignItems: on ? 'flex-start' : 'center' }}>
                <View style={styles.icon}>
                  <Svg width={24} height={24} viewBox="0 0 24 24">
                    <Path d={TOPIC_ICON[e.id] ?? TOPIC_ICON.default} stroke={C.lilac} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.exampleKey}>{e.topic}</Text>
                  <Text style={[styles.exampleText, on && styles.exampleTextOn]} numberOfLines={on ? undefined : 1}>{e.text}</Text>
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

// 예시 걱정 주제별 아이콘 (서버 설정에 새 주제가 생기면 기본 아이콘)
const TOPIC_ICON: Record<string, string> = {
  exam: 'M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5zM12 6.5v13',
  team: 'M8 6a3 3 0 110 6 3 3 0 010-6zM16.5 7a2.5 2.5 0 110 5 2.5 2.5 0 010-5zM3 19c.5-3 2.6-4.6 5-4.6s4.5 1.6 5 4.6M13.5 15.2c.9-.6 1.9-.9 3-.9 2 0 3.6 1.4 4 4',
  job: 'M6 7.5h12a2.5 2.5 0 012.5 2.5v7a2.5 2.5 0 01-2.5 2.5H6A2.5 2.5 0 013.5 17v-7A2.5 2.5 0 016 7.5zM9 7.5V6a1.5 1.5 0 011.5-1.5h3A1.5 1.5 0 0115 6v1.5M3.5 12.5h17',
  default: 'M4 6.5C4 5 5 4 6.5 4h11C19 4 20 5 20 6.5v7c0 1.5-1 2.5-2.5 2.5H11l-4 4v-4h-.5C5 16 4 15 4 13.5z',
};

const styles = StyleSheet.create({
  inputBox: {
    height: 170,
    paddingTop: 14,
    paddingBottom: 34,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(191,200,255,0.45)',
    backgroundColor: 'rgba(191,200,255,0.08)',
  },
  input: { flex: 1, padding: 0, color: C.text, fontSize: 15, lineHeight: 24 },
  // 입력칸 안 오른쪽 아래 글자 수
  counter: { position: 'absolute', right: 16, bottom: 10, fontSize: 13, color: C.sub },
  warn: { paddingHorizontal: 12, fontSize: 14, color: C.danger, textAlign: 'center' },
  icon: { width: 44, height: 44, borderRadius: 15, backgroundColor: 'rgba(230,214,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  exampleKey: { fontSize: 16, fontWeight: '700', color: C.text },
  exampleText: { fontSize: 13.5, lineHeight: 20, color: C.muted },
  exampleTextOn: { color: C.text },
});
