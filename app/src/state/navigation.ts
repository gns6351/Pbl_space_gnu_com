import { router } from 'expo-router';

// 닫기: 앞 화면이 있으면 돌아가고, 없으면(웹에서 새로고침했거나 주소로 바로 연 경우) 처음 화면으로 간다
export function closeScreen() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
