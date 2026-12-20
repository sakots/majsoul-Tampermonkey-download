import assert from 'node:assert/strict';
import test from 'node:test';
import { convertReplay, type ReplayHead } from '../src/converter.ts';
import { sanmaCall } from './fixtures/sanma-call.ts';

const hand = ['1p','2p','3p','4p','0p','6p','7p','8p','9p','1s','2s','3s','4z'];
const initial = (players: number) => ({ kind: 'RecordNewRound', chang: 1, ju: 0, ben: 1, liqibang: 0,
  scores: Array(players).fill(players === 3 ? 35000 : 25000), doras: ['1z'],
  tiles0: [...hand, '4z'], tiles1: hand, tiles2: hand, ...(players === 4 ? { tiles3: hand } : {}) });
const head = (players: number): ReplayHead => ({ uuid: 'test', end_time: 1, accounts: [{ seat: 1, nickname: '雀士' }],
  config: { mode: { mode: players === 3 ? 12 : 2 } },
  result: { players: Array.from({ length: players }, (_, seat) => ({ seat, part_point_1: 25000, total_point: 5000 })) } });

test('三麻: 抜きドラ、赤牌、空席、ツモの実際の支払い', () => {
  const result = convertReplay(head(3), [initial(3), { kind: 'RecordBaBei', seat: 0 },
    { kind: 'RecordDealTile', seat: 0, tile: '4z' }, { kind: 'RecordHule',
      delta_scores: [6200, -3100, -3100], hules: [{ seat: 0, zimo: true, fu: 30, count: 3,
        point_zimo_xian: 2000, fans: [{ id: 1, val: 1 }] }] }], { fan: () => '門前清自摸和' });
  assert.equal(result.ratingc, 'PF3');
  assert.equal(result.rule.aka51, 0);
  assert.deepEqual(result.name, ['AI', '雀士', 'AI', '']);
  const [round] = result.log;
  assert.deepEqual(round.slice(0, 2), [[4, 1, 0], [35000, 35000, 35000, 0]]);
  assert.equal((round[4] as number[])[4], 52);
  assert.deepEqual(round.slice(5, 7), [[44, 44], ['f44']]);
  assert.deepEqual(round.slice(13), [[], [], [], ['和了', [6200, -3100, -3100, 0], [0, 0, 0, '30符3飜3000点∀', '門前清自摸和(1飜)']]]);
});

test('三麻: 東西間のポン・大明槓は空席を飛ばさず対面として記録', () => {
  for (const feeder of [0, 2] as const) {
    const caller = feeder === 0 ? 2 : 0;
    const pon = convertReplay(...sanmaCall(feeder, 1)).log[0];
    const kan = convertReplay(...sanmaCall(feeder, 2)).log[0];
    assert.deepEqual(pon[5 + caller * 3], ['45p4545'], `ポン: seat ${feeder} → ${caller}`);
    assert.deepEqual(kan[5 + caller * 3], ['45m454545', 32], `大明槓: seat ${feeder} → ${caller}`);
  }
});

test('四麻: リーチ宣言直後のダブロンを勝者別に記録', () => {
  const result = convertReplay(head(4), [initial(4), { kind: 'RecordDiscardTile', seat: 0, tile: '4z', is_liqi: true },
    { kind: 'RecordHule', delta_scores: [-9200, 4200, 5000, 0], hules: [
      { seat: 1, count: 3, fu: 30, point_rong: 3900 }, { seat: 2, count: 4, fu: 30, point_rong: 5000, li_doras: ['4s'] },
    ] }]);
  assert.equal(result.ratingc, 'PF4');
  assert.deepEqual(result.log[0][3], [34]);
  assert.deepEqual(result.log[0][6], ['r60']);
  assert.deepEqual(result.log[0][16], ['和了', [-4200, 4200, 0, 0], [1, 0, 1, '30符3飜3900点'],
    [-5000, 0, 5000, 0], [2, 0, 2, '30符4飜5000点']]);
});

test('四麻: 赤牌を含むポンを加槓して、新しいドラを記録', () => {
  const result = convertReplay(head(4), [initial(4), { kind: 'RecordDiscardTile', seat: 0, tile: '0p' },
    { kind: 'RecordChiPengGang', type: 1, seat: 1, tiles: ['5p', '5p', '0p'], froms: [1, 1, 0] },
    { kind: 'RecordAnGangAddGang', type: 2, seat: 1, tiles: '5p' },
    { kind: 'RecordDealTile', seat: 1, tile: '5s', doras: ['1z', '2z'] },
    { kind: 'RecordNoTile', scores: [{ delta_scores: [1000, -1000, 1000, -1000] }] }]);
  assert.deepEqual(result.log[0][2], [41, 42]);
  assert.deepEqual(result.log[0][8], ['p522525', 35]);
  assert.deepEqual(result.log[0][9], ['k25522525']);
  assert.deepEqual(result.log[0][16], ['流局', [1000, -1000, 1000, -1000]]);
});
