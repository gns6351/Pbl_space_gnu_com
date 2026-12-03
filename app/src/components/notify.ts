import { Alert, Platform } from 'react-native';

// 오류 알림. 웹(react-native-web)에서는 Alert.alert가 아무것도 띄우지 않아서 브라우저 알림창을 쓴다
export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') {
    window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}

/** 확인 팝업. 되돌릴 수 없는 동작(삭제·그만하기 등) 전에 묻는다. 확인을 누르면 true */
export function confirm(title: string, message: string, okLabel: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: '취소', style: 'cancel', onPress: () => resolve(false) },
      { text: okLabel, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
