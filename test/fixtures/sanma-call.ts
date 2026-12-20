import type { ReplayEvent, ReplayHead } from '../../src/converter.ts';

export function sanmaCall(feeder: 0 | 2, type: 1 | 2): [ReplayHead, ReplayEvent[]] {
  const caller = feeder === 0 ? 2 : 0;
  const pon = type === 1;
  const called = '5z';
  const feedHand = ['1p', '2p', '3p', '6p', '7p', '8p', '1s', '3s', '7z', '7z', '7z', '1z', '1z', called];
  const callHand = pon
    ? [called, called, '2s', '4p', '0p', '8p', '9p', '5s', '6s', '7s', '2z', '3z', '4z']
    : [called, called, called, '1p', '2p', '3p', '7p', '8p', '9p', '1s', '3s', '2z', '2z'];
  const head: ReplayHead = { uuid: `sanma-${feeder}-${type}`, end_time: 1, accounts: [],
    config: { mode: { mode: 11 } },
    result: { players: [0, 1, 2].map(seat => ({ seat, part_point_1: 35000, total_point: 0 })) } };
  return [head, [
    { kind: 'RecordNewRound', chang: 0, ju: feeder, ben: 0, liqibang: 0, scores: [35000, 35000, 35000],
      doras: ['8s'], tiles0: feeder === 0 ? feedHand : callHand, tiles2: feeder === 2 ? feedHand : callHand,
      tiles1: ['1m', '1m', '9m', '9m', '1p', '4p', '6p', '7p', '4s', '7s', '9s', '6z', '6z'] },
    { kind: 'RecordDiscardTile', seat: feeder, tile: called, moqie: true },
    { kind: 'RecordChiPengGang', seat: caller, type, tiles: Array(type + 2).fill(called),
      froms: [...Array(type + 1).fill(caller), feeder] },
    pon ? { kind: 'RecordDiscardTile', seat: caller, tile: '2s' }
      : { kind: 'RecordDealTile', seat: caller, tile: '2s', doras: ['8s', '9s'] },
    { kind: 'RecordHule', delta_scores: [0, 1, 2].map(seat => pon ? (seat === feeder ? 2000 : seat === caller ? -2000 : 0)
      : (seat === caller ? 2000 : seat === feeder ? -1300 : -700)),
      hules: [pon ? { seat: feeder, fu: 40, count: 1, point_rong: 2000, fans: [{ id: 13, val: 1, name: '役牌 中' }] }
        : { seat: caller, zimo: true, fu: 40, count: 2, point_zimo_xian: 700, point_zimo_qin: 1300,
          fans: [{ id: 11, val: 1, name: '役牌 白' }, { id: 7, val: 1, name: '嶺上開花' }] }] },
  ]];
}
