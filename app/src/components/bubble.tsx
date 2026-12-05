import { StyleSheet, Text, View, ViewStyle } from 'react-native';

import { CrayonFrame, plain } from '@/components/crayon';
import { C, glow } from '@/theme/colors';
import { CRAYON, HAND } from '@/theme/fonts';

type Props = {
  from: 'guest' | 'me';
  text: string;
  /** 거울이 기억한 말 (직접 쓴 조언). 거울빛으로 칠한다 */
  highlight?: boolean;
  seed?: number;
  style?: ViewStyle;
};

// 상담 말풍선. 손님 말은 왼쪽, 내 말은 오른쪽. 손님 배웅 화면에서도 쓴다.
export function Bubble({ from, text, highlight, seed = 1, style }: Props) {
  const guest = from === 'guest';
  const fill = guest ? 'rgba(242,242,255,0.94)' : highlight ? '#C9D0FB' : '#B9C2FA';
  const stroke = highlight ? C.warm : undefined;
  return (
    <View
      style={[
        styles.box,
        guest ? styles.guest : styles.me,
        highlight && styles.highlight,
        CRAYON && plain,
        CRAYON && highlight && { boxShadow: glow.warm },
        style,
      ]}>
      {CRAYON ? (
        <CrayonFrame
          fill={fill}
          stroke={stroke}
          strokeWidth={2.4}
          radius={18}
          seed={seed}
          grainOpacity={0}
        />
      ) : null}
      <Text style={[styles.text, highlight && styles.highlightText]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { maxWidth: 280, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18 },
  guest: { alignSelf: 'flex-start', borderTopLeftRadius: 6, backgroundColor: 'rgba(242,242,255,0.94)' },
  me: { alignSelf: 'flex-end', borderTopRightRadius: 6, backgroundColor: '#B9C2FA' },
  highlight: { backgroundColor: '#C9D0FB', borderWidth: 2, borderColor: C.warm, boxShadow: glow.warm },
  text: { color: C.onGlass, fontSize: 15, lineHeight: 23 },
  highlightText: { color: C.onGlass, fontFamily: HAND, fontSize: 18, lineHeight: 24 },
});
