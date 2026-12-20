import assert from 'node:assert/strict';
import test from 'node:test';
import protobuf from 'protobufjs/minimal.js';
import { convertReplay } from '../src/converter.ts';
import { replayEvents } from '../src/liqi-replay.ts';
import { watchReplay } from '../src/replay-capture.ts';

const { Writer } = protobuf;
const wrapper = (name: string, data: Uint8Array) => Writer.create().uint32(10).string(name).uint32(18).bytes(data).finish();
const frame = (kind: number, id: number, name: string, bytes = new Uint8Array()) =>
  Uint8Array.of(kind, id & 255, id >> 8, ...wrapper(name, bytes));
const request = (id: number) => frame(2, id, '.lq.Lobby.fetchGameRecord');

class ClientSocket extends EventTarget {
  url = 'wss://gateway-v2.majsoul.com/gateway';
  sent?: Uint8Array;
  send(bytes: Uint8Array) { this.sent = bytes; }
  receive(data: ArrayBuffer | Blob) { this.dispatchEvent(new MessageEvent('message', { data })); }
}

function replay(id: string, useActions: boolean) {
  const round = Writer.create().uint32(42).fork().int32(35000).int32(35000).int32(35000).ldelim()
    .uint32(58).string('1m').uint32(58).string('9m').uint32(66).string('2s').uint32(74).string('3s')
    .uint32(130).string('6s').finish();
  const discard = Writer.create().uint32(18).string('9m').uint32(40).bool(true).finish();
  const win = Writer.create().uint32(10).fork().uint32(32).uint32(2).uint32(88).uint32(1).uint32(104).uint32(30)
    .uint32(120).uint32(1000).ldelim().uint32(26).fork().int32(-1000).int32(0).int32(1000).ldelim().finish();
  const details = Writer.create();
  if (useActions) details.uint32(26).fork().uint32(8).uint32(5).ldelim(); // UI action with no tile event
  for (const [name, payload] of [['RecordNewRound', round], ['RecordDiscardTile', discard], ['RecordHule', win]] as const) {
    const event = wrapper(`.lq.${name}`, payload);
    if (useActions) details.uint32(26).fork().uint32(26).bytes(event).ldelim();
    else details.uint32(10).bytes(event);
  }
  const record = Writer.create().uint32(26).fork().uint32(10).string(id).uint32(24).uint32(1)
    .uint32(42).fork().uint32(18).fork().uint32(8).uint32(11).uint32(50).fork().ldelim().ldelim()
    .uint32(26).fork().uint32(16).uint32(22).ldelim().ldelim()
    .uint32(90).fork().uint32(26).string('東家').ldelim().uint32(98).fork();
  for (let seat = 0; seat < 3; seat++) {
    record.uint32(10).fork().uint32(8).uint32(seat).uint32(16).int32((seat - 1) * 10000)
      .uint32(24).int32(35000).ldelim();
  }
  return record.ldelim().ldelim().uint32(34).bytes(wrapper('.lq.GameDetailRecords', details.finish())).finish();
}

test('Unityの牌譜応答だけを捕捉し、Protobufの三麻牌譜を天鳳形式に変換する', () => {
  const latest = watchReplay(ClientSocket.prototype as unknown as WebSocket);
  const lobby = new ClientSocket();
  const other = new ClientSocket();
  lobby.send(frame(2, 239, '.lq.Lobby.heatbeat'));
  assert.equal(latest(), undefined);
  const outgoing = request(0x1234);
  lobby.send(outgoing);
  assert.equal(lobby.sent, outgoing);
  other.receive(frame(3, 0x1234, '', replay('wrong-socket', true)).buffer);
  lobby.receive(frame(3, 0x1235, '', replay('wrong-id', true)).buffer);
  assert.equal(latest()?.state, 'pending');
  lobby.receive(frame(3, 0x1234, '', replay('unity-sanma', true)).buffer);
  const capture = latest();
  assert.equal(capture?.state, 'ready');
  const output = convertReplay(capture.response.head, replayEvents(capture.response.data!));
  assert.equal(output.ref, 'unity-sanma');
  assert.equal(output.ratingc, 'PF3');
  assert.deepEqual(output.rule, { disp: '三段位戦東喰赤', aka51: 0, aka52: 1, aka53: 1 });
  assert.deepEqual(output.name, ['東家', 'AI', 'AI', '']);
  assert.deepEqual(output.sc.slice(0, 6), [35000, -10, 35000, 0, 35000, 10]);
  assert.deepEqual(output.log[0][0], [0, 0, 0]);
  assert.deepEqual(output.log[0][6], [60]);
  assert.deepEqual(output.log[0][16], ['和了', [-1000, 0, 1000, 0], [2, 0, 2, '30符1飜1000点']]);
});

test('次に開いた牌譜を優先し、Blobの遅着応答で上書きしない', async () => {
  class Socket extends ClientSocket { override send(bytes: Uint8Array) { this.sent = bytes; } }
  const latest = watchReplay(Socket.prototype as unknown as WebSocket);
  const lobby = new Socket();
  lobby.send(request(1));
  lobby.receive(new Blob([frame(3, 1, '', replay('old', true))]));
  lobby.send(request(2));
  assert.equal(latest()?.state, 'pending');
  lobby.receive(frame(3, 2, '', replay('new', false)).buffer);
  await new Promise(resolve => setImmediate(resolve));
  const capture = latest();
  assert.equal(capture?.state, 'ready');
  const output = convertReplay(capture.response.head, replayEvents(capture.response.data!));
  assert.equal(output.ref, 'new');
  assert.deepEqual(output.log[0][16], ['和了', [-1000, 0, 1000, 0], [2, 0, 2, '30符1飜1000点']]);
});
