import { decodeReplayResponse, unwrap, type ReplayResponse } from './liqi-replay.ts';

const domains = ['mahjongsoul.com', 'yo-star.com', 'maj-soul.com', 'maj-soul.net', 'majsoul.com', 'union-game.com'];
export const isMajsoulHost = (host: string) => domains.some(domain => host === domain || host.endsWith(`.${domain}`));

type Capture = { state: 'pending' } | { state: 'ready'; response: ReplayResponse } | { state: 'error'; message: string };

const requestId = (bytes: Uint8Array) => bytes[1] | (bytes[2] << 8);

export function watchReplay(prototype: WebSocket, bufferType = ArrayBuffer, blobType = Blob): () => Capture | undefined {
  const send = prototype.send;
  const watched = new WeakSet<WebSocket>();
  let pending: { socket: WebSocket; id: number; deadline: number } | undefined;
  let latest: Capture | undefined;

  function receive(this: WebSocket, { data }: MessageEvent<unknown>) {
    const request = pending;
    if (request?.socket !== this) return;
    const matches = (bytes: Uint8Array) => bytes.length >= 3 && bytes[0] === 3 && requestId(bytes) === request.id;
    const finish = (bytes: Uint8Array) => {
      if (pending !== request || !matches(bytes)) return;
      pending = undefined;
      try {
        latest = { state: 'ready', response: decodeReplayResponse(bytes.subarray(3)) };
      } catch (error) {
        latest = { state: 'error', message: error instanceof Error ? error.message : String(error) };
      }
    };
    if (data instanceof bufferType) finish(new Uint8Array(data));
    else if (data instanceof blobType) {
      // Keep the standard binaryType unchanged and read only the header of unrelated responses.
      void data.slice(0, 3).arrayBuffer().then(async header => {
        if (pending === request && matches(new Uint8Array(header))) finish(new Uint8Array(await data.arrayBuffer()));
      }).catch(() => {
        if (pending !== request) return;
        pending = undefined;
        latest = { state: 'error', message: '牌譜の受信データを読み取れません' };
      });
    }
  }

  prototype.send = function (data) {
    send.call(this, data);
    const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : data instanceof bufferType ? new Uint8Array(data) : undefined;
    if (!bytes || bytes.length < 4 || bytes[0] !== 2) return;
    let name: string;
    try {
      ({ name } = unwrap(bytes.subarray(3)));
    } catch {
      return; // Not a Liqi request; don't interfere with the page's socket.
    }
    if (name !== '.lq.Lobby.fetchGameRecord') return;
    const url = new URL(this.url);
    if (url.protocol !== 'wss:' || !isMajsoulHost(url.hostname)) return;
    if (!watched.has(this)) {
      this.addEventListener('message', receive);
      watched.add(this);
    }
    pending = { socket: this, id: requestId(bytes), deadline: Date.now() + 30_000 };
    latest = { state: 'pending' };
  };

  return () => {
    if (pending && Date.now() >= pending.deadline) {
      pending = undefined;
      latest = { state: 'error', message: '牌譜の受信がタイムアウトしました。もう一度牌譜を開いてください' };
    }
    return latest;
  };
}
