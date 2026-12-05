import { ReactNode } from 'react';
import { Image, ImageSourcePropType, StyleSheet, TextStyle, View, ViewStyle } from 'react-native';

import { HAND } from '@/theme/fonts';

const frame = require('../../assets/mirror/frame.png');

// 아치형 거울 테두리(손그림 PNG)에서 안쪽 창이 차지하는 비율. 그림을 바꾸면 이 값도 다시 잰다.
const RATIO = 1197 / 946; // 세로 / 가로
const WIN = { left: 57 / 946, right: 888 / 946, top: 161 / 1197, bottom: 1139 / 1197 };
const CHAR_RATIO = 754 / 720; // 캐릭터 그림 세로 / 가로

type Props = {
  width: number;
  /** 예전 타원 거울용. 이제 높이는 테두리 비율로 정해져서 쓰지 않는다 */
  height?: number;
  /** 거울 안쪽(창) 가운데에 올리는 내용. 예: 돌려받은 문장 */
  children?: ReactNode;
  style?: ViewStyle;
  /** 거울에 비치는 캐릭터 이미지. 아래쪽을 거울 바닥에 붙여 그린다 */
  reflection?: ImageSourcePropType;
  /** 1이면 또렷하게, 0.5 정도면 글자 뒤로 은은하게 */
  reflectionOpacity?: number;
};

// 달과 별이 달린 아치형 거울. 안쪽 유리와 캐릭터는 코드로 그리고, 그 위에 손그림 테두리를 덮는다.
export function Mirror({ width, children, style, reflection, reflectionOpacity = 1 }: Props) {
  const height = width * RATIO;
  const winL = width * WIN.left;
  const winW = width * (WIN.right - WIN.left);
  const winT = height * WIN.top;
  const winB = height * WIN.bottom;
  const e = width * 0.025; // 유리를 테두리 띠 아래로 조금 넣어, 틈으로 배경이 비치지 않게 한다
  const glassW = winW + e * 2;
  return (
    <View style={[{ width, height }, style]}>
      <View pointerEvents="none" style={[styles.glow, { width: width * 1.35, height: width * 1.35, borderRadius: width, left: -width * 0.175, top: height * 0.5 - width * 0.675 }]} />
      <View
        pointerEvents="none"
        style={[styles.glass, { left: winL - e, top: winT - e, width: glassW, height: winB - winT + e * 2, borderTopLeftRadius: glassW / 2, borderTopRightRadius: glassW / 2 }]}>
        {reflection ? (
          <Image
            source={reflection}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
            style={{ position: 'absolute', left: e, bottom: e - 2, width: winW, height: winW * CHAR_RATIO, opacity: reflectionOpacity }}
          />
        ) : null}
      </View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        <Image source={frame} style={{ position: 'absolute', left: 0, top: 0, width, height }} resizeMode="stretch" accessibilityIgnoresInvertColors />
      </View>
      {children ? (
        <View style={[styles.inside, { left: winL, top: winT, width: winW, height: winB - winT }]}>{children}</View>
      ) : null}
    </View>
  );
}

// 거울 속 글자를 받쳐 주는 반투명 유리판
export const mirrorPanel: ViewStyle = {
  paddingVertical: 10,
  paddingHorizontal: 12,
  borderRadius: 16,
  backgroundColor: 'rgba(255,255,255,0.8)',
};

// 거울 속 문장 길이에 맞춰 거울 크기·비침 세기·글자를 정한다.
// 길수록 거울을 키우고 내 모습은 흐리게, 아주 길면 읽기 쉬운 기본 글꼴로 바꾼다.
export function mirrorFit(length: number): { width: number; height: number; reflectionOpacity: number; text: TextStyle } {
  if (length <= 40) return { width: 270, height: 270 * RATIO, reflectionOpacity: 0.55, text: { fontFamily: HAND, fontSize: 20, lineHeight: 27 } };
  if (length <= 90) return { width: 300, height: 300 * RATIO, reflectionOpacity: 0.45, text: { fontFamily: HAND, fontSize: 18, lineHeight: 24 } };
  return { width: 320, height: 320 * RATIO, reflectionOpacity: 0.35, text: { fontSize: 15, lineHeight: 22, fontWeight: '500' } };
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', backgroundImage: 'radial-gradient(circle, rgba(191,200,255,0.38) 0%, rgba(191,200,255,0) 68%)' },
  glass: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: '#D7DCFF', // 그라데이션을 못 그리는 환경용
    backgroundImage: 'radial-gradient(ellipse 70% 55% at 44% 36%, #F3F4FF 0%, #D7DCFF 45%, #9FA9E8 100%)',
  },
  inside: { position: 'absolute', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, gap: 6 },
});
