import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useGameConfig } from './use-game-config';

// 기기에만 저장되는 값: 내 캐릭터, 동의 상태, 카드 보관함 (FR-01, FR-13, FR-14). 서버로 보내지 않는다.
export type Card = {
  id: string;
  createdAt: string; // ISO 날짜
  worry: string;
  text: string; // 거울이 돌려준 말 (사용자가 고친 최종본)
  advice?: string; // 손님에게 한 말 (원문, NFR-03). 예전에 저장한 카드에는 없다
  decision: string | null;
  bookmarked?: boolean; // 보관함에서 책갈피를 눌러 북마크한 카드
};

export type Consent = {
  version: number; // 동의한 고지 내용의 버전. 서버 설정의 consent.version이 바뀌면 다시 묻는다
  saveCards: boolean; // (선택) 카드 저장 동의
  agreedAt: string; // ISO 날짜
};

// 동의 화면의 고지 내용(수집 목적·전송·보관·삭제)은 서버 설정(game.json의 consent)이 기준이고, 그 version과 같아야 유효한 동의다.

const KEY_PLAYER = 'mirror.playerId';
const KEY_CARDS = 'mirror.cards';
const KEY_CONSENT = 'mirror.consent';

type Ctx = {
  loaded: boolean;
  playerId: string | null;
  setPlayer: (id: string) => Promise<void>;
  consent: Consent | null; // 유효한 동의만 들어 있다 (버전이 다르면 null)
  agree: (saveCards: boolean) => Promise<void>;
  setSaveCards: (saveCards: boolean) => Promise<void>;
  withdraw: () => Promise<void>;
  cards: Card[];
  addCard: (card: Omit<Card, 'createdAt'>) => Promise<void>;
  removeCard: (id: string) => Promise<void>;
  clearCards: () => Promise<void>;
  toggleBookmark: (id: string) => Promise<void>;
};

const ProfileContext = createContext<Ctx | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [saved, setConsentState] = useState<Consent | null>(null); // 기기에 저장된 동의 (버전은 아래에서 확인)
  const version = useGameConfig().consent.version;
  const consent = saved && saved.version === version ? saved : null;
  const [cards, setCards] = useState<Card[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const [p, c, k] = await Promise.all([
          AsyncStorage.getItem(KEY_PLAYER),
          AsyncStorage.getItem(KEY_CARDS),
          AsyncStorage.getItem(KEY_CONSENT),
        ]);
        setPlayerId(p);
        setCards(c ? (JSON.parse(c) as Card[]) : []);
        setConsentState(k ? (JSON.parse(k) as Consent) : null);
      } catch {
        // 읽기 실패 시 빈 상태로 시작 (동의도 다시 묻는다)
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const cardWrites = useRef(Promise.resolve());
  const updateCards = useCallback((change: (current: Card[]) => Card[]) => {
    const write = cardWrites.current.then(async () => {
      const stored = await AsyncStorage.getItem(KEY_CARDS);
      const next = change(stored ? JSON.parse(stored) as Card[] : []);
      await AsyncStorage.setItem(KEY_CARDS, JSON.stringify(next));
      setCards(next);
    });
    cardWrites.current = write.catch(() => {});
    return write;
  }, []);

  const saveConsent = useCallback(async (next: Consent | null) => {
    if (next) await AsyncStorage.setItem(KEY_CONSENT, JSON.stringify(next));
    else await AsyncStorage.removeItem(KEY_CONSENT);
    setConsentState(next);
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      loaded,
      playerId,
      consent,
      cards,
      setPlayer: async (id) => {
        await AsyncStorage.setItem(KEY_PLAYER, id);
        setPlayerId(id);
      },
      agree: (save) => saveConsent({ version, saveCards: save, agreedAt: new Date().toISOString() }),
      setSaveCards: async (save) => {
        if (consent) await saveConsent({ ...consent, saveCards: save });
      },
      withdraw: () => saveConsent(null),
      addCard: (card) => updateCards((list) => list.some((c) => c.id === card.id)
        ? list : [{ ...card, createdAt: new Date().toISOString() }, ...list]),
      removeCard: (id) => updateCards((list) => list.filter((c) => c.id !== id)),
      clearCards: () => updateCards(() => []),
      toggleBookmark: (id) => updateCards((list) => list.map((c) => (c.id === id ? { ...c, bookmarked: !c.bookmarked } : c))),
    }),
    [loaded, playerId, consent, version, cards, updateCards, saveConsent],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile은 ProfileProvider 안에서만 쓸 수 있어요');
  return ctx;
}
