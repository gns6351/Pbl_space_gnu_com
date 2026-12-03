import { useEffect, useState } from 'react';

import { FALLBACK_CONFIG, GameConfig, getConfig } from '@/api/game';

// 서버가 정한 동의 문구·예시 걱정. 받기 전과 서버에 닿지 못할 때는 앱에 넣어 둔 같은 내용
export function useGameConfig(): GameConfig {
  const [config, setConfig] = useState<GameConfig>(FALLBACK_CONFIG);
  useEffect(() => {
    let alive = true;
    getConfig().then((c) => { if (alive) setConfig(c); });
    return () => { alive = false; };
  }, []);
  return config;
}
