import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { canChangeServer, deleteSession, errorMessage, getServerUrl, listSavedSessions, normalizeServerUrl, SavedSession, serverCheckMessage, setServerUrl, testServer } from '@/api/game';
import { SecondaryButton } from '@/components/buttons';
import { ConsentNotice } from '@/components/consent-notice';
import { Screen } from '@/components/screen';
import { playerImage } from '@/data/players';
import { useProfile } from '@/state/profile';
import { C } from '@/theme/colors';
import { CrayonFrame, plain } from '@/components/crayon';
import { CRAYON } from '@/theme/fonts';
import { confirm as ask, notify } from '@/components/notify';
import { closeScreen } from '@/state/navigation';

function formatDate(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

// 설정: 내 캐릭터, 동의 상태 변경·철회, 보관한 카드 전체 삭제 (FR-01, FR-11, FR-13, FR-14), 서버 주소
export default function SettingsScreen() {
  const { playerId, consent, setSaveCards, withdraw, cards, clearCards, removeCard } = useProfile();
  const [confirm, setConfirm] = useState<'withdraw' | null>(null);

  const [records, setRecords] = useState<SavedSession[] | null>(null);
  const [recordsError, setRecordsError] = useState('');
  const [working, setWorking] = useState(false);
  // 보관한 카드 모두 삭제: 확인 팝업 뒤 지운다
  const clearAll = async () => {
    if (!(await ask('보관한 카드를 모두 지울까요?', `이 폰에 보관한 카드 ${cards.length}장이 지워지고, 되돌릴 수 없어요.`, '모두 삭제'))) return;
    try { await clearCards(); } catch { notify('카드를 삭제하지 못했어요', '다시 시도해 주세요.'); }
  };

  const serverRecords = async (id?: string) => {
    if (working) return;
    const record = id ? records?.find((r) => r.id === id) : null;
    if (id && !(await ask(`${record ? new Date(record.createdAt).toLocaleString() + ' ' : ''}상담을 삭제할까요?`, '대화와 이 상담의 카드가 함께 지워지고, 되돌릴 수 없어요.', '삭제'))) return;
    setWorking(true);
    setRecordsError('');
    try {
      if (id) {
        await deleteSession(id);
        await removeCard(id);
        setRecords((current) => current?.filter((record) => record.id !== id) ?? null);
      } else {
        setRecords((await listSavedSessions()).sessions);
      }
    } catch (error) {
      setRecordsError(`${id ? '기록 삭제를 완료하지 못했어요.' : '서버 기록을 확인하지 못했어요.'} ${errorMessage(error)}`);
    }
    finally { setWorking(false); }
  };

  return (
    <Screen step="" action="닫기" onAction={closeScreen} glowAt="50% -20%">
      <ServerSection />

      {/* 내 캐릭터 */}
      <Section title="내 캐릭터">
        <Pressable accessibilityRole="button" onPress={() => router.push('/character')} style={styles.row}>
          <View style={styles.avatar}>
            <Image source={playerImage(playerId)} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          </View>
          <Text style={[styles.rowText, { flex: 1 }]}>거울에 비칠 캐릭터 바꾸기</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </Section>

      {/* 동의 */}
      <Section title="개인정보 동의">
        {consent ? (
          <>
            <Text style={styles.body}>{formatDate(consent.agreedAt)}에 동의했어요. 새 상담을 시작할 때 다시 묻지 않아요.</Text>
            <View style={styles.row}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.rowText}>돌려받은 문장 카드 저장</Text>
                <Text style={styles.small}>켜 두면 상담이 끝날 때 카드가 이 폰에 저장돼요.</Text>
              </View>
              <Switch
                value={consent.saveCards}
                onValueChange={(value) => setSaveCards(value).catch(() => notify('저장 설정을 바꾸지 못했어요', '다시 시도해 주세요.'))}
                accessibilityLabel="돌려받은 문장 카드 저장"
                trackColor={{ false: C.borderStrong, true: C.ice }}
                thumbColor={C.text}
              />
            </View>
            <ConsentNotice />
            {confirm === 'withdraw' ? (
              <View style={[styles.confirm, CRAYON && plain]}>
                {CRAYON ? <CrayonFrame fill={C.panel} stroke={C.borderStrong} radius={14} seed={6} grainOpacity={0} /> : null}
                <Text style={styles.body}>동의를 철회하면 다음 상담을 시작할 때 다시 동의를 물어요. 보관한 카드는 그대로 남아요.</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}><SecondaryButton label="취소" onPress={() => setConfirm(null)} /></View>
                  <View style={{ flex: 1 }}><SecondaryButton label="철회하기" tone="danger" onPress={async () => { try { await withdraw(); setConfirm(null); } catch { notify('동의 철회에 실패했어요', '다시 시도해 주세요.'); } }} /></View>
                </View>
              </View>
            ) : (
              <SecondaryButton label="동의 철회하기" tone="danger" onPress={() => setConfirm('withdraw')} />
            )}
          </>
        ) : (
          <Text style={styles.body}>아직 동의하지 않았어요. 다음 상담을 시작할 때 동의 화면이 나와요.</Text>
        )}
      </Section>

      {/* 카드 보관함 */}
      <Section title="카드 보관함">
        <Text style={styles.body}>이 폰에 보관한 카드 {cards.length}장</Text>
        <SecondaryButton label="보관한 카드 모두 삭제" tone="danger" disabled={cards.length === 0} onPress={clearAll} />
      </Section>
      <Section title="서버에 보관한 상담">
        <SecondaryButton label="이 기기로 저장한 상담 조회" disabled={working} onPress={() => serverRecords()} />
        {recordsError ? <Text style={styles.body} accessibilityRole="alert">{recordsError}</Text> : null}
        {records?.length === 0 && <Text style={styles.body}>저장된 서버 기록이 없어요.</Text>}
        {records?.map((record) => (
          <SecondaryButton key={record.id} label={new Date(record.createdAt).toLocaleString() + ' 상담 삭제'} disabled={working} onPress={() => serverRecords(record.id)} />
        ))}
      </Section>
    </Screen>
  );
}

// 서버 주소·연결 테스트
//   앱: APK를 다시 빌드하지 않고 PC 서버 주소(IP)를 바꾸고, 저장 전에 연결을 시험할 수 있다
//   웹: 주소는 바꾸지 않고(같은 주소의 /api/game) 연결 테스트만 한다
function ServerSection() {
  const [current, setCurrent] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<'test' | 'save' | null>(null);

  useEffect(() => {
    getServerUrl().then((url) => { setCurrent(url); setInput(url); }).catch(() => setCurrent(''));
  }, []);

  // 저장하지 않고 연결만 시험한다 (앱: 입력한 주소, 웹: 지금 주소)
  const test = async () => {
    const url = canChangeServer ? normalizeServerUrl(input) : current;
    if (!url) { setStatus({ ok: false, text: '주소 형식이 맞지 않아요. 예: 192.168.0.10' }); return; }
    setBusy('test');
    setStatus({ ok: true, text: '연결을 확인하는 중…' });
    const result = await testServer(url);
    const unsaved = canChangeServer && url !== current;
    setStatus({ ok: result.ok, text: serverCheckMessage(result) + (result.ok && unsaved ? ' 이 주소를 쓰려면 저장해 주세요.' : '') });
    setBusy(null);
  };

  const save = async () => {
    const url = normalizeServerUrl(input);
    if (!url) { setStatus({ ok: false, text: '주소 형식이 맞지 않아요. 예: 192.168.0.10' }); return; }
    setBusy('save');
    setStatus({ ok: true, text: '연결을 확인하는 중…' });
    try {
      const result = await testServer(url);
      await setServerUrl(url);
      setCurrent(url);
      setInput(url);
      setStatus(result.ok
        ? { ok: true, text: '연결됐어요. 이 주소로 상담을 시작해요.' }
        : { ok: false, text: '저장했지만 연결되지 않았어요. ' + serverCheckMessage(result) });
    } catch {
      setStatus({ ok: false, text: '주소를 저장하지 못했어요. 다시 시도해 주세요.' });
    } finally {
      setBusy(null);
    }
  };

  const statusView = status ? (
    <Text style={[styles.body, !status.ok && { color: C.danger }]} accessibilityLiveRegion="polite">{status.text}</Text>
  ) : null;

  if (!canChangeServer) {
    return (
      <Section title="서버 연결">
        <Text style={styles.body}>이 웹 주소의 {current ?? '/api/game'} 로 상담소 서버에 연결해요.</Text>
        <SecondaryButton label={busy ? '확인 중…' : '서버 연결 테스트'} disabled={!!busy || current === null} onPress={test} />
        {statusView}
      </Section>
    );
  }

  return (
    <Section title="서버 주소">
      <Text style={styles.body}>{current ? `지금 주소: ${current}` : current === '' ? '아직 서버 주소가 없어요.' : ' '}</Text>
      <TextInput
        value={input}
        onChangeText={(text) => { setInput(text); setStatus(null); }}
        placeholder="예: 192.168.0.10 (PC의 와이파이 IP)"
        placeholderTextColor={C.sub}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        accessibilityLabel="서버 주소"
        style={styles.input}
      />
      <Text style={styles.small}>IP만 넣으면 http://IP:3000/api/game 으로 맞춰요. 상담 중에는 바꾸지 마세요.</Text>
      <SecondaryButton label={busy === 'test' ? '확인 중…' : '연결 테스트'} disabled={!!busy || !input.trim()} onPress={test} />
      <SecondaryButton label={busy === 'save' ? '확인 중…' : '저장하고 연결 확인'} disabled={!!busy || !input.trim()} onPress={save} />
      {statusView}
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12, paddingBottom: 20, borderBottomWidth: 1, borderBottomColor: C.line },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: C.ice },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { fontSize: 15, color: C.text },
  chevron: { fontSize: 22, color: C.sub },
  avatar: { width: 40, height: 52, borderRadius: 26, borderWidth: 2, borderColor: '#F2F8FF', backgroundColor: '#DCEBF8', overflow: 'hidden' },
  body: { fontSize: 14, lineHeight: 22, color: C.muted },
  small: { fontSize: 14, lineHeight: 20, color: C.sub },
  input: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: C.borderStrong, backgroundColor: C.panel, color: C.text, fontSize: 15 },
  confirm: { gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.borderStrong, backgroundColor: C.panel },
});
