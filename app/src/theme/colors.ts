// 거울상담소 색상 · 밤하늘 테마 (남색 바탕 + 라벤더 포인트 + 노란 달빛 강조)
export const C = {
  bg: '#1F233B', // 메인 배경
  bg2: '#2D3557', // 서브 배경
  bgGlow: '#39406A', // 거울 주변이 밝아지는 색
  panel: 'rgba(191,200,255,0.10)', // 카드·목록 바탕 (테두리 없이 옅은 칠로 구분)
  panelOn: 'rgba(191,200,255,0.20)', // 고른 카드 바탕
  line: 'rgba(191,200,255,0.14)',
  border: 'rgba(191,200,255,0.28)',
  borderStrong: 'rgba(191,200,255,0.5)',
  text: '#F3F1FF',
  muted: '#B9BCE0',
  sub: '#9EA3CC',
  ice: '#BFC8FF', // 포인트 (강조 글자·고른 테두리)
  lilac: '#E6D6FF', // 보조 포인트 (아이콘·태그)
  glass: '#C6CEFF', // 주요 버튼 배경
  onGlass: '#262B4C', // 거울·버튼 위 글자
  danger: '#F4B8C8',
  warm: '#FFF4C7', // 달빛 강조 (거울이 기억한 말, 돌려받은 말)
} as const;

// 빛 (boxShadow 문자열)
export const glow = {
  soft: '0 0 20px rgba(191,200,255,0.35)',
  mirror: '0 0 34px rgba(191,200,255,0.55), 0 0 90px rgba(150,160,240,0.25)',
  warm: '0 0 22px rgba(255,244,199,0.45)',
};

// 주요 버튼의 매끈한 그라데이션
export const primaryGradient = 'linear-gradient(180deg, #D0D6FF 0%, #AEB8F6 100%)';
