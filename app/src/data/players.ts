import { ImageSourcePropType } from 'react-native';

// sameAsGuest: 이 캐릭터가 손님 일러스트와 같은 그림이면 그 손님 id. 손님을 뽑을 때 제외한다.
export type Player = { id: string; image: ImageSourcePropType; sameAsGuest?: string };

// 캐릭터 8명은 손님 그림(편해진 표정)과 같다. 내 캐릭터와 같은 손님은 손님으로 나오지 않는다.
export const players: Player[] = [
  { id: 'player_01', image: require('../../assets/guests/guest_01_relieved.png'), sameAsGuest: 'guest_01' },
  { id: 'player_02', image: require('../../assets/guests/guest_02_relieved.png'), sameAsGuest: 'guest_02' },
  { id: 'player_03', image: require('../../assets/guests/guest_03_relieved.png'), sameAsGuest: 'guest_03' },
  { id: 'player_04', image: require('../../assets/guests/guest_04_relieved.png'), sameAsGuest: 'guest_04' },
  { id: 'player_05', image: require('../../assets/guests/guest_05_relieved.png'), sameAsGuest: 'guest_05' },
  { id: 'player_06', image: require('../../assets/guests/guest_06_relieved.png'), sameAsGuest: 'guest_06' },
  { id: 'player_07', image: require('../../assets/guests/guest_07_relieved.png'), sameAsGuest: 'guest_07' },
  { id: 'player_08', image: require('../../assets/guests/guest_08_relieved.png'), sameAsGuest: 'guest_08' },
];

// 캐릭터를 고르기 전 첫 화면 거울에 보이는 대표 캐릭터
export const mascot: ImageSourcePropType = require('../../assets/guests/guest_03_relieved.png');

export function playerImage(id: string | null): ImageSourcePropType {
  return players.find((p) => p.id === id)?.image ?? mascot;
}

// 손님 뽑기에서 빼야 할 손님 id (내 캐릭터와 같은 그림)
export function guestIdOfPlayer(id: string | null): string | undefined {
  return players.find((p) => p.id === id)?.sameAsGuest;
}
