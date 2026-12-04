import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { deleteServerCard, errorMessage, getServerUrl, listServerCards, ServerCard } from '@/api/game';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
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

const VERDICT: Record<string, string> = { accept: '받아들이기', modify: '고쳐서 받기', hold: '나중에 생각하기', reject: '지금은 아니에요' };

type Item = {
  key: string;
  createdAt: string;
  worry: string;
  text: string;
  advice?: string;
  decision: string | null;
  localId: string | null; // 이 폰에 저장한 카드 id (= 상담 id)
  serverId: string | null; // 서버에 보관한 카드 id
};

// 서버 상태: 서버 주소가 없으면 none, 불러오는 중 loading, 실패하면 error
type ServerState = { status: 'none' | 'loading' | 'ok' } | { status: 'error'; message: string };

// 08 카드 보관함 (FR-11, FR-14). 이 폰에 저장한 카드와 서버에 보관한 카드를 함께 보여 주고 지울 수 있다.
// 같은 상담의 카드가 양쪽에 있으면 한 장으로 보인다(폰 카드 id = 상담 id = 서버 카드의 sessionId).
export default function ArchiveScreen() {
  const { cards, removeCard } = useProfile();
  const start = useStartGame();
  const [serverCards, setServerCards] = useState<ServerCard[]>([]);
  const [server, setServer] = useState<ServerState>({ status: 'none' });
  const [busy, setBusy] = useState<string | null>(null);
  const loadNo = useRef(0);

  const load = useCallback(async () => {
    const no = ++loadNo.current;
    if (!(await getServerUrl().catch(() => ''))) {
      if (no === loadNo.current) { setServerCards([]); setServer({ status: 'none' }); }
      return;
    }
    setServer({ status: 'loading' });
    try {
      const list = (await listServerCards()).cards;
      if (no !== loadNo.current) return;
      setServerCards(Array.isArray(list) ? list : []);
      setServer({ status: 'ok' });
    } catch (error) {
      if (no !== loadNo.current) return;
      setServer({ status: 'error', message: errorMessage(error) });
    }
  }, []);

  // 화면에 돌아올 때마다(설정에서 지운 뒤 등) 서버 카드를 다시 불러온다
  useFocusEffect(useCallback(() => {
    load();
    return () => { loadNo.current++; };
  }, [load]));

  const bySession = new Map(serverCards.map((c) => [c.sessionId, c]));
  const items: Item[] = [
    ...cards.map((c) => {
      const sc = bySession.get(c.id);
      return { key: 'p' + c.id, createdAt: c.createdAt, worry: c.worry, text: c.text, advice: c.advice, decision: c.decision, localId: c.id, serverId: sc?.id ?? null };
    }),
    ...serverCards.filter((c) => !cards.some((p) => p.id === c.sessionId)).map((c) => ({
      key: 's' + c.id, createdAt: c.createdAt, worry: c.worry, text: c.final ?? c.returned ?? '', advice: c.advice ?? undefined,
      decision: c.verdict ? VERDICT[c.verdict] ?? null : null, localId: null, serverId: c.id,
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const remove = async (item: Item) => {
    if (busy) return;
    const body = item.serverId ? '서버에 보관한 이 상담의 대화 기록도 함께 지워지고, 되돌릴 수 없어요.' : '삭제한 카드는 되돌릴 수 없어요.';
    if (!(await confirm('이 카드를 삭제할까요?', body, '삭제'))) return;
    setBusy(item.key);
    try {
      if (item.serverId) {
        await deleteServerCard(item.serverId);
        setServerCards((list) => list.filter((c) => c.id !== item.serverId));
      }
      if (item.localId) await removeCard(item.localId);
    } catch (error) {
      notify('카드를 삭제하지 못했어요', item.serverId ? errorMessage(error) : '다시 시도해 주세요.');
    } finally {
      setBusy(null);
    }
  };
  const place = (item: Item) => (item.localId && item.serverId ? '이 폰 · 서버' : item.serverId ? '서버' : '이 폰');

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
      {items.length === 0 ? (
        <Text style={[styles.body, { paddingVertical: 40, textAlign: 'center' }]}>
          {server.status === 'loading' ? '서버에 보관한 카드를 불러오고 있어요.' : '아직 보관한 카드가 없어요.'}
        </Text>
      ) : (
        items.map((c, i) => (
          <View key={c.key} style={[styles.card, i === 0 && styles.cardLatest, CRAYON && plain]}>
            {CRAYON ? <CrayonFrame fill={i === 0 ? '#E3F0FC' : 'rgba(255,255,255,0.06)'} stroke={i === 0 ? '#3E5366' : C.border} radius={20} seed={i + 1} grainOpacity={i === 0 ? 0.07 : 0.03} /> : null}
            <View style={styles.meta}>
              <Text style={[styles.metaText, i === 0 && { color: '#3E5366' }]}>{formatDate(c.createdAt)} · {place(c)}</Text>
              {c.decision ? <Text style={[styles.metaText, i === 0 && { color: '#3E5366' }]}>{c.decision}</Text> : null}
            </View>
            <Text style={[styles.text, i === 0 && { color: C.onGlass }]}>{c.text}</Text>
            {c.advice ? (
              <Text style={[styles.worry, i === 0 && { color: '#3E5366' }]}>손님에게 한 말: {c.advice}</Text>
            ) : null}
            <Text style={[styles.worry, i === 0 && { color: '#3E5366' }]} numberOfLines={1}>
              처음 걱정: {c.worry}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="이 카드 삭제" accessibilityState={{ disabled: !!busy }} disabled={!!busy} onPress={() => remove(c)} style={[styles.delete, busy === c.key && { opacity: 0.4 }]}>
              <Text style={{ fontSize: 14, color: i === 0 ? '#8A3A2C' : C.danger }}>{busy === c.key ? '삭제하는 중' : '삭제'}</Text>
            </Pressable>
          </View>
        ))
      )}
      {server.status === 'error' ? (
        <View style={{ gap: 8 }}>
          <Text style={[styles.note, { color: C.danger }]}>서버에 보관한 카드를 불러오지 못했어요. {server.message}</Text>
          <SecondaryButton label="서버 카드 다시 불러오기" onPress={load} />
        </View>
      ) : null}
      <Text style={styles.note}>
        {server.status === 'none'
          ? '이 폰에 저장한 카드예요. 서버 주소를 넣으면 서버에 보관한 카드도 함께 보여요.'
          : '이 폰에 저장한 카드와 서버에 보관한 카드를 함께 보여 줘요. 서버 카드를 지우면 그 상담 기록도 함께 지워져요.'}
      </Text>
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
