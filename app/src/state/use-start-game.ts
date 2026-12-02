import { router } from 'expo-router';
import { useProfile } from './profile';
import { useSession } from './session';

// 새 상담 시작: 지난 판을 비우고, 쌓인 화면을 닫은 뒤 동의(처음이면) 또는 걱정 입력으로 간다
export function useStartGame() {
  const { reset, set } = useSession();
  const { consent } = useProfile();
  return () => {
    reset();
    if (router.canDismiss()) router.dismissAll();
    if (consent) {
      set({ saveConsent: consent.saveCards });
      router.push('/worry');
    } else {
      router.push('/consent');
    }
  };
}
