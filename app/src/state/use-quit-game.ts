import { router } from 'expo-router';
import { useRef } from 'react';
import { errorMessage, quitGame } from '@/api/game';
import { confirm, notify } from '@/components/notify';
import { useSession } from './session';

// 그만하기. 진행 중인 판이 있으면 되돌릴 수 없으니 먼저 묻는다 (끝난 판·도움 안내·판이 아직 없을 때는 묻지 않음)
// ask: false는 서버에 판이 없어 '처음부터 다시 시작'할 때처럼 묻지 않고 바로 나간다
export function useQuitGame({ ask = true }: { ask?: boolean } = {}) {
  const { s, reset } = useSession();
  const pending = useRef(false);
  return async () => {
    if (pending.current) return;
    pending.current = true;
    try {
      const inProgress = ask && !!s.game && !['done', 'quit', 'help'].includes(s.game.stage);
      if (inProgress && !(await confirm('상담을 그만할까요?', '지금까지 나눈 대화는 다시 이어 갈 수 없어요.', '그만하기'))) return;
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
