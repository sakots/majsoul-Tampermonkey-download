import { convertReplay, type ReplayEvent, type ReplayHead } from './converter.ts';

const DOWNLOAD_KEY = 's';

type Bytes = Uint8Array;
interface ReplayResponse { error?: { code: number }; head: ReplayHead; data?: Bytes; data_url?: string }
interface ReplayBody { records?: Bytes[]; actions?: { result?: Bytes }[] }
interface ReplayScene { Inst?: { _enable?: boolean }; _Inst?: { _enable?: boolean } }
type ConfigTable<T> = { map_: Record<number, T | undefined> };
interface GamePage {
  GameMgr?: { Inst?: { record_uuid?: string; getClientVersion(): string } };
  uiscript?: { UI_Replay?: ReplayScene };
  app: { NetAgent: { sendReq2Lobby(service: string, method: string,
    input: { game_uuid: string; client_version_string: string }, callback: (error: unknown, response: ReplayResponse) => void): void } };
  net: { MessageWrapper: { decodeMessage(bytes: Bytes): object } };
  cfg?: {
    fan?: { fan: ConfigTable<{ name_jp: string }> };
    level_definition?: { level_definition: ConfigTable<{ full_name_jp: string }> };
    desktop?: { matchmode: ConfigTable<{ room_name_jp: string }> };
  };
}
declare const unsafeWindow: GamePage;
declare function GM_xmlhttpRequest(options: {
  method: 'GET'; url: string; responseType: 'arraybuffer'; timeout: number;
  onload(response: { status: number; response: ArrayBuffer }): void;
  onerror(): void; ontimeout(): void;
}): void;

async function replayBytes(response: ReplayResponse): Promise<Bytes> {
  if (response.data?.length) return response.data;
  if (!response.data_url) throw new Error('牌譜データがありません');
  const url = new URL(response.data_url, location.href);
  const trusted = ['mahjongsoul.com', 'yo-star.com', 'maj-soul.com', 'majsoul.com', 'union-game.com'];
  if (url.protocol !== 'https:' || !trusted.some(domain => url.hostname === domain || url.hostname.endsWith(`.${domain}`))) {
    throw new Error(`未対応の牌譜配信先: ${url.hostname}`);
  }
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('配信先から牌譜データを取得できませんでした'));
    GM_xmlhttpRequest({ method: 'GET', url: url.href, responseType: 'arraybuffer', timeout: 30_000,
      onload: reply => {
        if (reply.status >= 200 && reply.status < 300) resolve(new Uint8Array(reply.response));
        else fail();
      }, onerror: fail, ontimeout: fail });
  });
}

function* replayEvents(wrapper: GamePage['net']['MessageWrapper'], body: ReplayBody): Iterable<ReplayEvent> {
  const payloads = body.actions?.length ? body.actions.map(action => action.result) : body.records ?? [];
  for (const bytes of payloads) {
    if (!bytes?.length) continue;
    const event = wrapper.decodeMessage(bytes) as { $type?: { name?: string } } & Omit<ReplayEvent, 'kind'>;
    yield Object.assign(event, { kind: event.$type?.name ?? event.constructor.name }) as ReplayEvent;
  }
}

async function download(uuid: string, version: string) {
  const { app, net, cfg } = unsafeWindow;
  const replay = await new Promise<ReplayResponse>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('牌譜取得がタイムアウトしました')), 30_000);
    app.NetAgent.sendReq2Lobby('Lobby', 'fetchGameRecord', { game_uuid: uuid, client_version_string: version }, (error, response) => {
      clearTimeout(timeout);
      if (error || !response?.head || response.error?.code) {
        reject(new Error(`牌譜を取得できませんでした${response?.error?.code ? ` (${response.error.code})` : ''}`));
      } else resolve(response);
    });
  });
  const wrapper = net.MessageWrapper;
  const body = wrapper.decodeMessage(await replayBytes(replay)) as ReplayBody;
  const converted = convertReplay(replay.head, replayEvents(wrapper, body), {
    fan: id => cfg?.fan?.fan.map_[id]?.name_jp,
    rank: id => cfg?.level_definition?.level_definition.map_[id]?.full_name_jp,
    room: id => cfg?.desktop?.matchmode.map_[id]?.room_name_jp,
  });
  const anchor = document.createElement('a');
  const url = URL.createObjectURL(new Blob([JSON.stringify(converted)], { type: 'application/json' }));
  anchor.href = url;
  anchor.download = `${converted.ref}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let busy = false;
document.addEventListener('keydown', event => {
  if (busy || event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.altKey || event.metaKey
      || event.shiftKey || event.key.toLowerCase() !== DOWNLOAD_KEY.toLowerCase()) return;
  const target = event.composedPath()[0];
  if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) return;
  const manager = unsafeWindow.GameMgr?.Inst;
  const replay = unsafeWindow.uiscript?.UI_Replay;
  if (!manager?.record_uuid || !(replay?.Inst?._enable || replay?._Inst?._enable)) return;
  event.preventDefault();
  busy = true;
  void download(manager.record_uuid, manager.getClientVersion())
    .catch((error: unknown) => alert(`雀魂牌譜ダウンロード: ${error instanceof Error ? error.message : String(error)}`))
    .finally(() => { busy = false; });
});
