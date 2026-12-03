import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { errorMessage, game, GameError, newRequestId, View as GameView } from '@/api/game';
import { Check } from '@/components/consent-notice';
import { useProfile } from '@/state/profile';
import { PrimaryButton } from '@/components/buttons';
import { CrayonFrame, plain } from '@/components/crayon';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Waiting } from '@/components/waiting';
import { useGameConfig } from '@/state/use-game-config';
import { useSession } from '@/state/session';
import { C } from '@/theme/colors';
import { CRAYON, HAND } from '@/theme/fonts';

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

  return (
    <Screen
      step={from === 'consent' ? '접수 2/2' : '접수'}
      footer={
        sending ? (
          <Waiting text="손님이 상담소로 오고 있어요" />
        ) : (
          <>
            {error ? <Text style={styles.warn}>{error}</Text> : null}
            <PrimaryButton label={error ? '다시 시도하기' : '손님 맞이하기'} onPress={next} disabled={!valid} />
          </>
        )
    }>
      <View style={{ gap: 6 }}>
        <Text style={styles.title}>요즘 마음에 걸리는 일이 있나요?</Text>
        <Text style={styles.body}>털어놓은 고민을 닮은 손님이 상담소를 찾아올 거예요.</Text>
      </View>

      {sending || error ? (
        <Text style={styles.body}>{storeDialogue ? '이번 대화 서버 저장에 동의했어요.' : '이번 대화는 서버 파일에 저장하지 않아요.'}</Text>
      ) : (
        <Check checked={storeDialogue} onToggle={() => setStoreDialogue(!storeDialogue)} label={notice.store_label} />
      )}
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
          <View style={[styles.inputBox, CRAYON && plain]}>
            {CRAYON ? <CrayonFrame fill="rgba(234,244,255,0.06)" stroke="#CFE3F5" radius={20} seed={9} grainOpacity={0.05} grainTone="light" /> : null}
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
        <View style={{ gap: 8 }}>
          {examples.map((e) => {
            const on = pickedId === e.id;
            return (
              <Pressable
                key={e.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setPickedId(on ? null : e.id)}
                style={[styles.example, on && styles.exampleOn, CRAYON && plain]}>
                {CRAYON ? (
                  <CrayonFrame
                    fill={on ? 'rgba(234,244,255,0.1)' : 'rgba(255,255,255,0.04)'}
                    stroke={on ? '#CFE3F5' : '#5A6470'}
                    strokeWidth={on ? 2 : 1.6}
                    radius={14}
                    seed={e.text.length}
                    grainOpacity={0.06}
                    grainTone="light"
                  />
                ) : null}
                <Text style={styles.exampleKey}>{e.topic}</Text>
                <Text style={styles.exampleText}>{e.text}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 25, fontFamily: HAND, color: C.text },
  body: { fontSize: 17, lineHeight: 24, fontFamily: HAND, color: C.muted },
  inputBox: {
    height: 170,
    paddingTop: 14,
    paddingBottom: 34,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#CFE3F5',
    backgroundColor: 'rgba(234,244,255,0.06)',
    boxShadow: '0 0 18px rgba(170,215,255,0.18)',
  },
  input: { flex: 1, padding: 0, color: C.text, fontSize: 15, lineHeight: 24 },
  // 입력칸 안 오른쪽 아래 글자 수
  counter: { position: 'absolute', right: 16, bottom: 10, fontSize: 15, fontFamily: HAND, color: C.sub },
  warn: { paddingHorizontal: 12, fontSize: 15, fontFamily: HAND, color: C.danger },
  example: {
    minHeight: 56,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: 'rgba(255,255,255,0.04)',
    gap: 2,
  },
  exampleOn: { borderColor: '#CFE3F5', borderWidth: 1.5, backgroundColor: 'rgba(234,244,255,0.1)', boxShadow: '0 0 16px rgba(170,215,255,0.25)' },
  exampleKey: { fontSize: 17, fontFamily: HAND, color: C.text },
  exampleText: { fontSize: 14, color: C.muted },
});
