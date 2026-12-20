import { convertReplay, replayFilename } from './converter.ts';
import { replayEvents, type ReplayResponse } from './liqi-replay.ts';
import { isMajsoulHost, watchReplay } from './replay-capture.ts';

const DOWNLOAD_KEY = 's';

type ConfigTable<T> = { map_: Record<number, T | undefined> };
declare const unsafeWindow: Pick<typeof globalThis, 'WebSocket' | 'ArrayBuffer' | 'Blob'> & {
  cfg?: {
    fan?: { fan: ConfigTable<{ name_jp: string }> };
    level_definition?: { level_definition: ConfigTable<{ full_name_jp: string }> };
    desktop?: { matchmode: ConfigTable<{ room_name_jp: string }> };
  };
};
declare function GM_xmlhttpRequest(options: {
  method: 'GET'; url: string; responseType: 'arraybuffer'; timeout: number; anonymous: true;
  onload(response: { status: number; response: ArrayBuffer }): void;
  onerror(): void; ontimeout(): void;
}): void;

async function replayBytes(response: ReplayResponse): Promise<Uint8Array<ArrayBufferLike>> {
  if (response.data?.length) return response.data;
  const url = new URL(response.data_url, location.href);
  if (url.protocol !== 'https:' || !isMajsoulHost(url.hostname)) throw new Error(`未対応の牌譜配信先: ${url.hostname}`);
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('配信先から牌譜データを取得できませんでした'));
    GM_xmlhttpRequest({ method: 'GET', url: url.href, responseType: 'arraybuffer', timeout: 30_000, anonymous: true,
      onload: reply => {
        if (reply.status >= 200 && reply.status < 300) resolve(new Uint8Array(reply.response));
        else fail();
      }, onerror: fail, ontimeout: fail });
  });
}

async function download(replay: ReplayResponse) {
  const { cfg } = unsafeWindow;
  const converted = convertReplay(replay.head, replayEvents(await replayBytes(replay)), {
    fan: id => cfg?.fan?.fan.map_[id]?.name_jp,
    rank: id => cfg?.level_definition?.level_definition.map_[id]?.full_name_jp,
    room: id => cfg?.desktop?.matchmode.map_[id]?.room_name_jp,
  });
  const anchor = document.createElement('a');
  const url = URL.createObjectURL(new Blob([JSON.stringify(converted)], { type: 'application/json' }));
  anchor.href = url;
  anchor.download = replayFilename(replay.head.end_time, replay.head.result.players.length, replay.head.config.mode.mode);
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const latestReplay = watchReplay(unsafeWindow.WebSocket.prototype, unsafeWindow.ArrayBuffer, unsafeWindow.Blob);
let busy = false;
window.addEventListener('keydown', event => {
  if (busy || event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.altKey || event.metaKey
      || event.shiftKey || event.key.toLowerCase() !== DOWNLOAD_KEY.toLowerCase()) return;
  const target = event.composedPath()[0];
  if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) return;
  const replay = latestReplay();
  if (!replay) {
    if (document.getElementById('unity-canvas')) alert('雀魂牌譜ダウンロード: 牌譜を受信していません。ページを再読み込みして牌譜を開いてください');
    return;
  }
  event.preventDefault();
  if (replay.state !== 'ready') {
    alert(`雀魂牌譜ダウンロード: ${replay.state === 'pending' ? '牌譜を受信中です。再生が始まってから押してください' : replay.message}`);
    return;
  }
  busy = true;
  void download(replay.response)
    .catch((error: unknown) => alert(`雀魂牌譜ダウンロード: ${error instanceof Error ? error.message : String(error)}`))
    .finally(() => { busy = false; });
}, true);
