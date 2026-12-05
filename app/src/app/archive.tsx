import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { PrimaryButton } from '@/components/buttons';
import { confirm, notify } from '@/components/notify';
import { Screen } from '@/components/screen';
import { Lead, Title } from '@/components/text';
import { Card, useProfile } from '@/state/profile';
import { closeScreen } from '@/state/navigation';
import { useStartGame } from '@/state/use-start-game';
import { C, glow, primaryGradient } from '@/theme/colors';
import { HAND } from '@/theme/fonts';

// 엽서 배경 4장 (가운데·오른쪽 위는 비어 있고 아래쪽에만 장식). 카드 id로 정해 같은 카드는 늘 같은 엽서
const POSTCARDS = [
  require('../../assets/postcards/postcard-1.jpg'),
  require('../../assets/postcards/postcard-2.jpg'),
  require('../../assets/postcards/postcard-3.jpg'),
  require('../../assets/postcards/postcard-4.jpg'),
];
const SHEET_TOP = require('../../assets/postcards/sheet-top.png');
const TAPES = ['rgba(230,214,255,0.85)', 'rgba(255,233,160,0.9)', 'rgba(200,230,210,0.9)'];
const TILT = [-2.5, 2, -1.5, 2.5, -2, 1.5];
const INK = '#3A3355';

function formatDate(iso: string) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

const hash = (s: string) => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7);

// 08 카드 보관함 (FR-14). 기기에만 저장된 카드를 엽서 벽으로 보여 주고, 누르면 아래에서 상세 카드가 올라온다.
export default function ArchiveScreen() {
  const { cards, removeCard, consent, toggleBookmark } = useProfile();
  const start = useStartGame();
  const [filter, setFilter] = useState<'all' | 'bookmark'>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const marked = cards.filter((c) => c.bookmarked);
  const shown = filter === 'all' ? cards : marked;
  const open = cards.find((c) => c.id === openId) ?? null;

  const remove = async (id: string) => {
    if (!(await confirm('이 카드를 삭제할까요?', '삭제한 카드는 되돌릴 수 없어요.', '삭제'))) return;
    setOpenId(null);
    removeCard(id).catch(() => notify('카드를 삭제하지 못했어요', '다시 시도해 주세요.'));
  };
  const bookmark = (id: string) => toggleBookmark(id).catch(() => notify('북마크를 바꾸지 못했어요', '다시 시도해 주세요.'));

  return (
    <Screen
      step="카드 보관함"
      action="닫기"
      onAction={closeScreen}
      glowAt="50% 10%"
      footer={<PrimaryButton label="새 상담 시작하기" onPress={start} />}>
      <View style={{ gap: 6 }}>
        <Title>거울이 돌려준 말들</Title>
        <Lead>지금까지 모은 카드예요</Lead>
      </View>

      {cards.length === 0 ? (
        <View style={{ paddingVertical: 40, gap: 8 }}>
          <Text style={styles.empty}>아직 보관한 카드가 없어요.</Text>
          {consent && !consent.saveCards ? (
            <Text style={styles.empty}>카드 저장이 꺼져 있어요. 설정에서 &apos;돌려받은 문장 카드 저장&apos;을 켜면 다음 상담부터 이 폰에 카드가 남아요.</Text>
          ) : null}
        </View>
      ) : (
        <>
          <View style={styles.chips} accessibilityRole="tablist">
            <Chip label={`전체 ${cards.length}`} on={filter === 'all'} onPress={() => setFilter('all')} />
            <Chip label={`북마크 ${marked.length}`} on={filter === 'bookmark'} onPress={() => setFilter('bookmark')} icon />
          </View>
          {shown.length === 0 ? (
            <Text style={styles.empty}>책갈피를 누르면 북마크에 모여요</Text>
          ) : (
            <View style={styles.grid}>
              {shown.map((c, i) => (
                <Postcard key={c.id} card={c} index={i} selected={c.id === openId} onOpen={() => setOpenId(c.id)} onBookmark={() => bookmark(c.id)} />
              ))}
            </View>
          )}
        </>
      )}
      <Text style={styles.note}>이 폰에 저장한 카드예요. 서버에 보관한 상담 기록은 설정 → 서버에 보관한 상담에서 보고 지울 수 있어요.</Text>

      <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpenId(null)}>
        <Pressable style={styles.dim} onPress={() => setOpenId(null)} accessibilityLabel="상세 카드 닫기" />
        {open ? <Detail card={open} onClose={() => setOpenId(null)} onDelete={() => remove(open.id)} onBookmark={() => bookmark(open.id)} /> : null}
      </Modal>
    </Screen>
  );
}

function Chip({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: boolean }) {
  return (
    <Pressable accessibilityRole="tab" aria-selected={on} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      {icon ? <BookmarkIcon on size={12} color={on ? C.onGlass : C.muted} /> : null}
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function BookmarkIcon({ on, size = 18, color }: { on: boolean; size?: number; color?: string }) {
  const stroke = color ?? (on ? '#7B6FD0' : '#8A80A8');
  return (
    <Svg width={size} height={size * 1.22} viewBox="0 0 18 22">
      <Path d="M3 2h12v18l-6-4.5L3 20z" fill={on ? (color ?? '#9B8FE0') : 'none'} stroke={stroke} strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
  );
}

// 엽서 한 장: 배경 그림 + 마스킹 테이프 + 손글씨 문장(최대 4줄) + 날짜·선택 + 책갈피
function Postcard({ card, index, selected, onOpen, onBookmark }: { card: Card; index: number; selected: boolean; onOpen: () => void; onBookmark: () => void }) {
  const h = hash(card.id);
  return (
    <View style={[styles.postWrap, { transform: [{ rotate: `${TILT[index % TILT.length]}deg` }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`카드 열기: ${card.text}`} onPress={onOpen} style={[styles.post, selected && styles.postOn]}>
        {/* 배경은 패딩 없는 틀에 넣어 엽서를 꽉 채운다 (iOS는 패딩 안쪽 기준으로 100%를 계산한다) */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image source={POSTCARDS[h % POSTCARDS.length]} style={styles.postBg} resizeMode="cover" accessibilityIgnoresInvertColors />
        </View>
        <Text style={styles.postText} numberOfLines={4}>{card.text}</Text>
        <View style={styles.postMeta}>
          <Text style={styles.metaChip}>{formatDate(card.createdAt)}</Text>
          {card.decision ? <Text style={styles.metaChip} numberOfLines={1}>{card.decision}</Text> : null}
        </View>
      </Pressable>
      <View pointerEvents="none" style={[styles.tape, { backgroundColor: TAPES[h % TAPES.length] }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={card.bookmarked ? '북마크 해제' : '북마크'}
        aria-selected={!!card.bookmarked}
        onPress={onBookmark}
        hitSlop={8}
        style={styles.bookmark}>
        <BookmarkIcon on={!!card.bookmarked} />
      </Pressable>
    </View>
  );
}

// 엽서를 누르면 아래에서 올라오는 상세 카드: 돌려받은 말 전체 + 손님에게 한 말 + 처음 걱정(잘리지 않게)
function Detail({ card, onClose, onDelete, onBookmark }: { card: Card; onClose: () => void; onDelete: () => void; onBookmark: () => void }) {
  const { width } = useWindowDimensions();
  return (
    <View style={styles.sheet}>
      {/* 위쪽 장식 띠 (구름·달·별, 투명 배경). 그림 비율 그대로 화면 폭에 맞춘다 */}
      <Image source={SHEET_TOP} style={{ position: 'absolute', top: 0, left: 0, width, height: (width * 400) / 1080 }} resizeMode="stretch" accessibilityIgnoresInvertColors />
      <View style={styles.handle} />
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 6 }}>
        <View style={styles.sheetHead}>
          <Text style={styles.sheetDate}>{formatDate(card.createdAt)}</Text>
          {card.decision ? <Text style={styles.label}>{card.decision}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={card.bookmarked ? '북마크 해제' : '북마크'} aria-selected={!!card.bookmarked} onPress={onBookmark} hitSlop={8} style={{ marginLeft: 'auto' }}>
            <BookmarkIcon on={!!card.bookmarked} size={20} />
          </Pressable>
        </View>
        <Text style={styles.sheetQuote}>“{card.text}”</Text>
        <View style={styles.rule} />
        {card.advice ? (
          <View style={{ gap: 4 }}>
            <Text style={[styles.label, { alignSelf: 'flex-start' }]}>손님에게 한 말</Text>
            <Text style={styles.sheetBody}>{card.advice}</Text>
          </View>
        ) : null}
        <View style={{ gap: 4 }}>
          <Text style={[styles.label, { alignSelf: 'flex-start' }]}>처음 걱정</Text>
          <Text style={styles.sheetBody}>{card.worry}</Text>
        </View>
      </ScrollView>
      <View style={styles.sheetActions}>
        <Pressable accessibilityRole="button" accessibilityLabel="이 카드 삭제" onPress={onDelete} hitSlop={8} style={styles.sheetBtn}>
          <Text style={styles.deleteText}>삭제</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.sheetBtn}>
          <Text style={styles.closeText}>닫기</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { fontSize: 14, lineHeight: 22, color: C.muted, textAlign: 'center' },
  note: { fontSize: 12.5, lineHeight: 19, color: C.sub, textAlign: 'center', paddingTop: 4 },
  chips: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  chip: { minHeight: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: C.panel, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: C.glass, backgroundImage: primaryGradient },
  chipText: { fontSize: 13.5, color: C.muted },
  chipTextOn: { color: C.onGlass, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 22, paddingTop: 8 },
  postWrap: { width: '47.5%' },
  post: { height: 158, borderRadius: 12, overflow: 'hidden', paddingTop: 18, paddingHorizontal: 12, paddingBottom: 10, justifyContent: 'space-between', backgroundColor: '#FFF8DA', boxShadow: '0 6px 14px rgba(0,0,0,0.28)' },
  postOn: { borderWidth: 3, borderColor: '#E8EBFF', boxShadow: glow.soft },
  postBg: { width: '100%', height: '100%' },
  postText: { fontFamily: HAND, fontSize: 16, lineHeight: 21, color: INK, paddingRight: 16 },
  postMeta: { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  metaChip: { fontSize: 10.5, color: '#5A4F80', backgroundColor: 'rgba(255,250,232,0.85)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
  tape: { position: 'absolute', top: -8, left: '50%', width: 46, height: 15, marginLeft: -23, transform: [{ rotate: '-4deg' }] },
  bookmark: { position: 'absolute', top: 8, right: 8, padding: 2 },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,12,30,0.45)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '78%',
    paddingTop: 16,
    paddingHorizontal: 22,
    paddingBottom: 26,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#FAF1D2',
    backgroundImage: 'radial-gradient(ellipse 90% 60% at 50% 20%, #FFFBEA 0%, #F5EBC8 100%)',
    boxShadow: '0 -12px 30px rgba(0,0,0,0.35)',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(90,80,130,0.3)', marginBottom: 74 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetDate: { fontSize: 13, color: '#7A6F98' },
  label: { fontSize: 12, fontWeight: '600', color: '#5A4F80', backgroundColor: 'rgba(191,180,240,0.35)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 2, overflow: 'hidden' },
  sheetQuote: { fontFamily: HAND, fontSize: 24, lineHeight: 32, color: INK, textAlign: 'center', paddingHorizontal: 6, paddingVertical: 6 },
  rule: { height: 1, backgroundColor: 'rgba(90,80,130,0.18)' },
  sheetBody: { fontSize: 14.5, lineHeight: 23, color: INK },
  sheetActions: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 14 },
  sheetBtn: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 4 },
  deleteText: { fontSize: 14, color: '#A0475E' },
  closeText: { fontSize: 14, fontWeight: '600', color: '#5A4F80' },
});
