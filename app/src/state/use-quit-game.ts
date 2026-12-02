import { router } from 'expo-router';
import { useRef } from 'react';
import { errorMessage, quitGame } from '@/api/game';
import { notify } from '@/components/notify';
import { useSession } from './session';

export function useQuitGame() {
  const { s, reset } = useSession();
  const pending = useRef(false);
  return async () => {
    if (pending.current) return;
    pending.current = true;
    try {
      await quitGame(s.game?.id);
      reset();
      if (router.canDismiss()) router.dismissAll();
      router.replace('/');
    } catch (error) {
      notify('상담을 닫지 못했어요', errorMessage(error));
    } finally {
      pending.current = false;
    }
  };
}
