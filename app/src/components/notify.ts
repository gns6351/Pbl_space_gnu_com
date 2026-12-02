import { Alert, Platform } from 'react-native';

// 오류 알림. 웹(react-native-web)에서는 Alert.alert가 아무것도 띄우지 않아서 브라우저 알림창을 쓴다
export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') {
    window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}
