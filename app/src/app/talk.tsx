import { Redirect, router } from 'expo-router';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ATTITUDE_LABEL, errorMessage, game, GameError, isSessionGone, newRequestId, View as GameView } from '@/api/game';
import { Bubble } from '@/components/bubble';
import { PrimaryButton } from '@/components/buttons';
import { confirm } from '@/components/notify';
import { RetryCard } from '@/components/retry';
import { TypingBubble } from '@/components/waiting';
import { guestImage } from '@/data/guests';
import { useQuitGame } from '@/state/use-quit-game';
import { useSession } from '@/state/session';
import { C, glow, primaryGradient } from '@/theme/colors';
import { HAND } from '@/theme/fonts';

const sky = require('../../assets/images/night-sky.jpg');

type Pending = { input: { choiceId: string } | { text: string }; text: string, rid: string };

// 04 상담 (FR-04~07). 손님 대사·선택지·조언 판정·위험 감지는 모두 서버가 한다.
export default function TalkScreen() {
  const quit = useQuitGame(); // 그만하기 (진행 중이면 확인 팝업)
  const restart = useQuitGame({ ask: false }); // 서버에 판이 없을 때 처음부터
  const { s, set } = useSession();
  const [draft, setDraft] = useState('');
  const [freeMode, setFreeMode] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null); // 서버 대답을 기다리는 내 말
  const [waiting, setWaiting] = useState(false);  // 기다리는 동안 입력 잠금 (FR-04)
  const [failed, setFailed] = useState('');
  const [gone, setGone] = useState(false); // 서버에 이 판이 없으면 처음부터 다시
  const endRid = useRef(newRequestId()).current; // 마무리를 다시 시도할 때 같은 요청 번호 (FR-12)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // 입력창을 눌러 키보드가 올라오면 마지막 대화가 보이게 아래로 내린다
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50));
    return () => sub.remove();
  }, []);

  const v = s.game;
  if (!v || !v.turn) return <Redirect href="/" />;
  const id = v.id;
  const turn = v.turn;
  const askAdvice = turn.kind === 'advice';
  const showInput = askAdvice || freeMode;
  const scrollDown = () => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);

  // 서버가 돌려준 상태에 따라 다음 화면으로
  const apply = (next: GameView) => {
    set({ game: next});
    if (next.stage === 'help') router.replace('/safety'); // 위험 감지 (FR-10)
    else if (next.stage === 'mirror' || next.stage === 'done') router.replace('/farewell'); // 12턴 자동 종료
  };

  const request = async (p: Pending) => {
    setPending(p);
    setWaiting(true);
    setFailed('');
    setDraft('');
    scrollDown();

    try {
      apply(await game.turn(id, turn.n, p.input, p.rid));
      setPending(null);
      setFreeMode(false); // 직접 쓴 말을 보냈으면 다음 턴은 다시 선택지로 (FR-05: 서술형 입력은 필요할 때만)

    } catch (e) {
      // 이미 처리된 턴이면 최신 상태를 다시 받아 온다
      if (e instanceof GameError && (e.code === 'STALE_TURN' || e.code === 'WRONG_STAGE' || e.code === 'HELP_LOCKED')) {
        try {
          apply(await game.get(id));
          setPending(null);
          setFreeMode(false);
          return;

        } catch {}
      }
      setGone(isSessionGone(e));
      setFailed(errorMessage(e));
    } finally {
      setWaiting(false);
      scrollDown();
    }
  };

  // 실패한 말을 입력창으로 돌려준다. 선택지였으면 선택지로 돌아간다
  const backToInput = () => {
    if (pending && 'text' in pending.input) {
      setDraft(pending.text);
      setFreeMode(true);
    }
    setPending(null);
    setFailed('');
  };

  const pick = (c: { id: string; text: string }) => request({ input: { choiceId: c.id }, text: c.text, rid: newRequestId() });
  const sendText = () => {
    const text = draft;

    if (text.trim()) request({ input: { text }, text, rid: newRequestId() });
  };

  // 마무리 (언제든, FR-07). 조언이 있었으면 거울로, 없으면 마무리 화면으로 
  const finish = async () => {
    if (waiting) return;
    setPending(null);
    setFailed('');
    setWaiting(true);

    try{
      apply(await game.end(id, endRid));
    } catch (e) {
      if (e instanceof GameError && (e.code === 'WRONG_STAGE' || e.code === 'HELP_LOCKED')) {
        try {
          apply(await game.get(id));
          return;
        } catch {}
      }
      setGone(isSessionGone(e));
      setFailed(errorMessage(e));
    } finally {
      setWaiting(false);
    }
  };

  // 위쪽 '마무리'는 되돌릴 수 없으니 먼저 묻는다. 손님이 마무리를 제안했을 때의 큰 버튼은 바로 마무리한다
  const askFinish = async () => {
    if (waiting) return;
    if (await confirm('상담을 마무리할까요?', '마무리하면 이 손님과 대화를 더 이어 갈 수 없어요.', '마무리하기')) finish();
  };

  const canSend = !!draft.trim() && !waiting;

  return (
    <SafeAreaView style={styles.root}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        <Image source={sky} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors />
      </View>
      <View style={styles.header}>
        {s.guestId ? (
          <View style={styles.avatar}>
            <Image source={guestImage(s.guestId)} style={{ width: '100%', height: '125%' }} resizeMode="cover" />
          </View>
        ) : null}
      
        <View style={{ flex: 1}}>
          <Text style={styles.name}>{v.guest?.name ?? '손님'}</Text>
          <Text style={styles.meta}>{waiting ? '대답하는 중...' : `상담 중 · ${turn.n}번째 대화`}</Text>
        </View>

        <Pressable accessibilityRole='button' onPress={askFinish} style={styles.pill}>
          <Text style={styles.pillText}>마무리</Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={quit} style={styles.pill}>
          <Text style={styles.pillText}>그만하기</Text>
        </Pressable>
      </View>

      {/* 키보드가 올라오면 입력창과 선택지가 키보드 위로 올라가고 대화 목록은 그만큼 줄어든다.
          Android도 화면 끝까지 그리는 방식(edge-to-edge)이라 창이 저절로 줄지 않아서 padding을 쓴다. 웹은 브라우저가 맞춘다 */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <ScrollView ref={scroll} contentContainerStyle={styles.list} onContentSizeChange={scrollDown}>
          {/* 지난 대화 */}
          {(v.transcript ?? []).map((t) => (
            <View key={t.n} style={{ gap: 12 }}>
              <Bubble from="guest" text={t.guest} seed={t.n * 2} />
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Bubble from="me" text={t.player.text} highlight={t.highlighted} seed={t.n * 2 + 1} />
                {t.highlighted ? <Text style={styles.remember}>✦ 거울이 기억할게요</Text> : null}
              </View>
            </View>
          ))}
          {/* 지금 손님 대사 */}
          <Bubble from="guest" text={turn.guest} seed={turn.n * 2} />
          {/* 보내는 중인 내 말 + 손님이 대답하는 중 */}
          {pending ? <Bubble from="me" text={pending.text} seed={turn.n * 2 + 1} /> : null}
          {waiting && pending ? <TypingBubble /> : null}
        </ScrollView>

        {failed ? (
          <View style={styles.composer}>
            <RetryCard
              title="손님이 잠깐 말을 잇지 못했어요"
              message={failed}
              retryLabel={gone ? '처음부터 다시 시작' : pending ? '다시 보내기' : '다시 시도하기'}
              onRetry={() => (gone ? restart() : pending ? request(pending) : finish())}
              // 같은 말이 계속 실패하면 고쳐 쓰거나 다른 답을 고를 수 있게 (FR-12). 다음 전송은 새 요청 번호를 쓴다
              onQuit={gone ? undefined : backToInput}
              quitLabel={!pending ? '대화 이어 가기' : 'text' in pending.input ? '고쳐 쓰기' : '다른 답 고르기'}
            />
          </View>
        ) : (
          <View style={[styles.composer, waiting && { opacity: 0.45 }]} pointerEvents={waiting ? 'none' : 'auto'}>
            {/* 손님이 마무리를 제안하면 마무리 버튼을 크게 보여 준다. 대화를 이어 가도 된다 */}
            {turn.suggestEnd ? <PrimaryButton label="마무리하기" onPress={finish} /> : null}
            {showInput ? (
              <>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                  {/* 안쪽 여백은 바깥 틀에 둔다. 여러 줄이 되어 스크롤돼도 글이 테두리 밖으로 나가지 않게 */}
                  <View style={styles.inputBox}>
                    <TextInput
                      value={draft}
                      onChangeText={(value) => setDraft(Array.from(value).slice(0, 300).join(''))}
                      placeholder={askAdvice ? '손님에게 조언해 주세요' : '손님에게 하고 싶은 말'}
                      placeholderTextColor={C.sub}
                      multiline
                      editable={!waiting}
                      style={styles.input}
                      textAlignVertical="center"
                      accessibilityLabel="답장 입력"
                    />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="보내기"
                    onPress={sendText}
                    disabled={!canSend}
                    accessibilityState={{ disabled: !canSend }}
                    style={[styles.send, !canSend && { opacity: 0.4 }]}>
                    <Text style={{ color: C.onGlass, fontSize: 18, fontWeight: '700' }}>→</Text>
                  </Pressable>
                </View>
                {/* 조언 요청 턴이 아니면, 직접 쓰다가도 선택지로 돌아갈 수 있다 */}
                {!askAdvice ? (
                  <Pressable accessibilityRole="button" onPress={() => { setFreeMode(false); setDraft(''); }} style={styles.textBtn}>
                    <Text style={{ color: C.ice, fontSize: 14 }}>선택지에서 고르기</Text>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <View style={{ gap: 8 }}>
                {turn.choices.map((c) => (
                  <Pressable key={c.id} accessibilityRole="button" onPress={() => pick(c)} style={({ pressed }) => [styles.choice, pressed && { opacity: 0.8 }]}>
                    {c.attitude ? <View style={styles.choiceTag}><Text style={styles.choiceTagText}>{ATTITUDE_LABEL[c.attitude]}</Text></View> : null}
                    <Text style={styles.choiceText}>{c.text}</Text>
                  </Pressable>
                ))}
                <Pressable accessibilityRole="button" onPress={() => setFreeMode(true)} style={styles.textBtn}>
                  <Text style={{ color: C.ice, fontSize: 14 }}>직접 쓰기</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, overflow: 'hidden' },
  header: { height: 64, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#DCE1FF', overflow: 'hidden' },
  name: { fontSize: 19, fontFamily: HAND, fontWeight: 'normal', color: C.text },
  meta: { fontSize: 13, color: C.sub },
  pill: { height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: C.panel, justifyContent: 'center' },
  pillText: { fontSize: 14, color: C.text },
  textBtn: { minHeight: 40, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 12 },
  remember: { fontSize: 15, fontFamily: HAND, color: C.warm },
  composer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, backgroundColor: 'rgba(31,35,59,0.88)', gap: 8 },
  inputBox: { flex: 1, minHeight: 52, justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 26, borderWidth: 1.5, borderColor: 'rgba(191,200,255,0.45)', backgroundColor: 'rgba(191,200,255,0.08)' },
  input: { maxHeight: 100, padding: 0, color: C.text, fontSize: 15, lineHeight: 22 },
  send: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.glass, backgroundImage: primaryGradient, alignItems: 'center', justifyContent: 'center', boxShadow: glow.soft },
  choice: { minHeight: 52, paddingHorizontal: 16, paddingVertical: 11, gap: 5, borderRadius: 20, backgroundColor: C.panel, justifyContent: 'center' },
  choiceTag: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: C.lilac },
  choiceTagText: { fontSize: 11, fontWeight: '600', color: C.onGlass },
  choiceText: { fontSize: 14.5, lineHeight: 21, color: C.text },
});
