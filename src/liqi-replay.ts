import protobuf from 'protobufjs/minimal.js';
import type { ReplayEvent, ReplayHead } from './converter.ts';

const { Reader } = protobuf;
type Bytes = Uint8Array<ArrayBufferLike>;
type Scalar = 'uint32' | 'int32' | 'string' | 'bool' | 'bytes';
type Fields = Readonly<Record<number, readonly [name: string, type: Scalar | Fields, repeated?: true]>>;

// Liqi field numbers from the Unity schema: Naki/docs/protocol/liqi.json.
// Only decode fields used by the converter; unrelated client data stays opaque.
const wrapperFields = { 1: ['name', 'string'], 2: ['data', 'bytes'] } as const satisfies Fields;
const level = { 1: ['id', 'uint32'], 2: ['score', 'uint32'] } as const satisfies Fields;
const responseFields = {
  1: ['error', { 1: ['code', 'uint32'] }],
  3: ['head', {
    1: ['uuid', 'string'], 3: ['end_time', 'uint32'],
    5: ['config', {
      2: ['mode', { 1: ['mode', 'uint32'], 6: ['detail_rule', { 3: ['dora_count', 'uint32'] }] }],
      3: ['meta', { 1: ['room_id', 'uint32'], 2: ['mode_id', 'uint32'], 3: ['contest_uid', 'uint32'] }],
    }],
    11: ['accounts', { 2: ['seat', 'uint32'], 3: ['nickname', 'string'], 7: ['level', level], 8: ['level3', level] }, true],
    12: ['result', { 1: ['players', { 1: ['seat', 'uint32'], 2: ['total_point', 'int32'], 3: ['part_point_1', 'int32'] }, true] }],
  }],
  4: ['data', 'bytes'], 5: ['data_url', 'string'],
} as const satisfies Fields;
const detailsFields = {
  1: ['records', 'bytes', true], 3: ['actions', { 3: ['result', 'bytes'] }, true],
} as const satisfies Fields;
const kinds: Record<ReplayEvent['kind'], Fields> = {
  RecordNewRound: { 1: ['chang', 'uint32'], 2: ['ju', 'uint32'], 3: ['ben', 'uint32'], 4: ['dora', 'string'],
    5: ['scores', 'int32', true], 6: ['liqibang', 'uint32'], 7: ['tiles0', 'string', true], 8: ['tiles1', 'string', true],
    9: ['tiles2', 'string', true], 10: ['tiles3', 'string', true], 16: ['doras', 'string', true] },
  RecordDiscardTile: { 1: ['seat', 'uint32'], 2: ['tile', 'string'], 3: ['is_liqi', 'bool'], 5: ['moqie', 'bool'],
    8: ['doras', 'string', true], 9: ['is_wliqi', 'bool'] },
  RecordDealTile: { 1: ['seat', 'uint32'], 2: ['tile', 'string'], 6: ['doras', 'string', true] },
  RecordChiPengGang: { 1: ['seat', 'uint32'], 2: ['type', 'uint32'], 3: ['tiles', 'string', true], 4: ['froms', 'uint32', true] },
  RecordAnGangAddGang: { 1: ['seat', 'uint32'], 2: ['type', 'uint32'], 3: ['tiles', 'string'], 6: ['doras', 'string', true] },
  RecordBaBei: { 1: ['seat', 'uint32'], 6: ['doras', 'string', true] },
  RecordNoTile: { 1: ['liujumanguan', 'bool'], 3: ['scores', { 3: ['delta_scores', 'int32', true] }, true] },
  RecordLiuJu: { 1: ['type', 'uint32'] },
  RecordHule: { 1: ['hules', {
    4: ['seat', 'uint32'], 5: ['zimo', 'bool'], 9: ['li_doras', 'string', true], 10: ['yiman', 'bool'], 11: ['count', 'uint32'],
    12: ['fans', { 1: ['name', 'string'], 2: ['val', 'uint32'], 3: ['id', 'uint32'] }, true], 13: ['fu', 'uint32'],
    15: ['point_rong', 'uint32'], 16: ['point_zimo_qin', 'uint32'], 17: ['point_zimo_xian', 'uint32'],
  }, true], 3: ['delta_scores', 'int32', true], 7: ['doras', 'string', true] },
};

const scalarDefaults = { uint32: 0, int32: 0, string: '', bool: false, bytes: undefined };
function decode<T>(fields: Fields, bytes: Bytes, message: Record<string, unknown> = {}): T {
  const reader = Reader.create(bytes);
  while (reader.pos < reader.len) {
    const tag = reader.uint32();
    const wire = tag & 7;
    const field = fields[tag >>> 3];
    if (!field) {
      reader.skipType(wire);
      continue;
    }
    const [name, type, repeated] = field;
    const scalar = typeof type === 'string';
    const numeric = type === 'uint32' || type === 'int32' || type === 'bool';
    if (wire !== (numeric ? 0 : 2) && !(numeric && repeated && wire === 2)) {
      throw new Error(`不正な牌譜フィールド: ${name}`);
    }
    if (repeated) {
      const values = (message[name] ??= []) as unknown[];
      if (numeric && wire === 2) {
        const packed = Reader.create(reader.bytes());
        while (packed.pos < packed.len) values.push(packed[type]());
      } else values.push(scalar ? reader[type]() : decode(type, reader.bytes()));
    } else message[name] = scalar ? reader[type]() : decode(type, reader.bytes());
  }
  for (const [name, type, repeated] of Object.values(fields)) {
    if (message[name] === undefined) message[name] = repeated ? [] : typeof type === 'string' ? scalarDefaults[type] : undefined;
  }
  return message as T;
}

export interface ReplayResponse {
  head: ReplayHead;
  data?: Bytes;
  data_url: string;
}

export function unwrap(bytes: Bytes) {
  return decode<{ name: string; data?: Bytes }>(wrapperFields, bytes);
}

export function decodeReplayResponse(bytes: Bytes): ReplayResponse {
  const outer = unwrap(bytes);
  if (!outer.data || (outer.name && outer.name !== '.lq.ResGameRecord')) throw new Error('牌譜の応答を読み取れません');
  type Response = Omit<ReplayResponse, 'head'> & {
    head?: Omit<ReplayHead, 'accounts'> & { accounts: (ReplayHead['accounts'][number] & {
      level3?: ReplayHead['accounts'][number]['level'];
    })[] };
    error?: { code: number };
  };
  const { error, head, data, data_url } = decode<Response>(responseFields, outer.data);
  if (error?.code) throw new Error(`雀魂から牌譜を取得できませんでした (${error.code})`);
  if (!head?.uuid || !head.config?.mode || !head.result || (!data?.length && !data_url)) throw new Error('牌譜データがありません');
  if (head.result.players.length === 3) {
    for (const account of head.accounts) account.level = account.level3 ?? account.level;
  }
  return { head, data, data_url };
}

export function* replayEvents(bytes: Bytes): Iterable<ReplayEvent> {
  const detail = unwrap(bytes);
  if (detail.name !== '.lq.GameDetailRecords' || !detail.data) throw new Error('牌譜の形式を読み取れません');
  const { actions, records } = decode<{ actions: { result?: Bytes }[]; records: Bytes[] }>(detailsFields, detail.data);
  const events = actions.length ? actions.map(action => action.result) : records;
  for (const payload of events) {
    if (!payload?.length) continue;
    const { name, data } = unwrap(payload);
    const kind = name.slice(4) as ReplayEvent['kind'];
    if (!name.startsWith('.lq.') || !Object.hasOwn(kinds, kind) || !data) throw new Error(`未対応の牌譜イベント: ${name}`);
    yield decode<ReplayEvent>(kinds[kind], data, { kind });
  }
}
