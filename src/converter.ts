export interface ReplayHead {
  uuid: string;
  end_time: number;
  accounts: { seat: number; nickname: string; level?: { id: number; score: number } }[];
  config: { meta?: { mode_id?: number; room_id?: number; contest_uid?: number };
    mode: { mode: number; detail_rule?: { dora_count?: number } } };
  result: { players: { seat: number; part_point_1: number; total_point: number }[] };
}

interface Win {
  seat: number;
  zimo?: boolean;
  yiman?: boolean;
  count: number;
  fu: number;
  point_rong?: number;
  point_zimo_xian?: number;
  point_zimo_qin?: number;
  li_doras?: string[];
  fans?: { id: number; val: number; name?: string }[];
}

type Event =
  | { kind: 'RecordNewRound'; chang: number; ju: number; ben: number; liqibang: number; scores: number[];
      dora?: string; tiles0: string[]; tiles1: string[]; tiles2: string[]; tiles3?: string[] }
  | { kind: 'RecordDiscardTile'; seat: number; tile: string; moqie?: boolean; is_liqi?: boolean; is_wliqi?: boolean }
  | { kind: 'RecordDealTile'; seat: number; tile: string }
  | { kind: 'RecordChiPengGang'; seat: number; type: number; tiles: string[]; froms?: number[] }
  | { kind: 'RecordAnGangAddGang'; seat: number; type: number; tiles: string }
  | { kind: 'RecordBaBei'; seat: number }
  | { kind: 'RecordNoTile'; liujumanguan?: boolean; scores?: { delta_scores?: number[] }[] }
  | { kind: 'RecordLiuJu'; type: number }
  | { kind: 'RecordHule'; hules: Win[]; delta_scores: number[] };
export type ReplayEvent = Event & { doras?: string[] };

interface Labels {
  fan?: (id: number) => string | undefined;
  rank?: (id: number) => string | undefined;
  room?: (id: number) => string | undefined;
}

type Move = number | string;
type RoundLog = (Move[] | (string | Move[])[])[];
const suits: Record<string, number> = { m: 1, p: 2, s: 3, z: 4 };
function tileCode(tile: string): number {
  const suit = suits[tile[1]];
  const number = Number(tile[0]);
  return number ? suit * 10 + number : 50 + suit;
}

function normal(tile: number): number {
  return tile >= 51 && tile <= 54 ? (tile - 50) * 10 + 5 : tile;
}

const seats = <T>(make: (seat: number) => T) => Array.from({ length: 4 }, (_, seat) => make(seat));
const fourScores = (scores: number[]) => seats(seat => scores[seat] ?? 0);

class Round {
  readonly header: number[];
  readonly scores: number[];
  readonly hands: number[][];
  readonly draws = seats((): Move[] => []);
  readonly discards = seats((): Move[] => []);
  readonly groups = seats(() => new Set<number>());
  readonly responsibility = seats(() => new Map<number, number>());
  readonly dealer: number;
  readonly firstDraw: number;
  readonly players: number;
  doras: number[] = [];
  source!: number;
  riichi = 0;
  kans = 0;

  constructor(event: Extract<ReplayEvent, { kind: 'RecordNewRound' }>) {
    this.header = [event.chang * 4 + event.ju, event.ben, event.liqibang];
    this.scores = fourScores(event.scores);
    this.hands = [event.tiles0, event.tiles1, event.tiles2, event.tiles3 ?? []].map(hand => hand.map(tileCode));
    this.dealer = event.ju;
    this.players = event.scores.length;
    this.firstDraw = this.hands[this.dealer].pop()!;
    this.draws[this.dealer].push(this.firstDraw);
    if (event.dora) this.doras.push(tileCode(event.dora));
  }

  group(seat: number, tile: number, feeder?: number) {
    const value = normal(tile);
    if (value < 41 || value > 47) return;
    const groups = this.groups[seat];
    groups.add(value);
    if (feeder === undefined) return;
    if (value <= 44 && [41, 42, 43, 44].every(t => groups.has(t))) this.responsibility[seat].set(50, feeder);
    if (value >= 45 && [45, 46, 47].every(t => groups.has(t))) this.responsibility[seat].set(37, feeder);
  }

  finish(result: (string | Move[])[], ura: number[] = []): RoundLog {
    const row: RoundLog = [this.header, this.scores, this.doras, ura];
    for (let seat = 0; seat < 4; seat++) row.push(this.hands[seat], this.draws[seat], this.discards[seat]);
    row.push(result);
    return row;
  }
}

function scoreLabel(win: Win, points: string): string {
  const { count, fu } = win;
  const grade = win.yiman ? '役満' : count >= 13 ? '数え役満' : count >= 11 ? '三倍満'
    : count >= 8 ? '倍満' : count >= 6 ? '跳満'
    : count >= 5 || (count >= 3 && fu * 2 ** (count + 2) >= 2000) ? '満貫' : `${fu}符${count}飜`;
  return grade + points;
}

function finishWins(round: Round, event: Extract<ReplayEvent, { kind: 'RecordHule' }>, labels: Labels): RoundLog {
  const result: (string | Move[])[] = ['和了'];
  let ura: string[] = [];
  const honba = round.header[1] * 100;
  // Distributed riichi sticks are the only net gain in the settlement.
  let sticks = event.delta_scores.reduce((sum, points) => sum + points, 0);
  for (const win of event.hules) {
    const { seat } = win;
    const dealer = seat === round.dealer;
    const source = win.zimo ? seat : round.source;
    const liableFans = win.yiman ? win.fans?.filter(fan => round.responsibility[seat].has(fan.id)) : undefined;
    const responsible = liableFans?.length ? round.responsibility[seat].get(liableFans[0].id)! : seat;
    // A single settlement is supplied by the server, including sanma and house-rule adjustments.
    const delta = event.hules.length === 1 ? fourScores(event.delta_scores) : seats(() => 0);
    if (event.hules.length > 1) {
      const gain = event.delta_scores[seat];
      const liability = (liableFans?.reduce((sum, fan) => sum + fan.val, 0) ?? 0) * (dealer ? 24000 : 16000);
      // The first winner takes the riichi pot; it isn't part of the discarder’s payment.
      delta[seat] = gain;
      delta[source] -= gain - sticks - liability;
      if (responsible !== seat) delta[responsible] -= liability;
      sticks = 0;
    }
    let points = `${win.point_rong}点`;
    if (win.zimo) {
      // For pao, use the nominal tsumo values rather than the redistributed payments.
      const child = responsible === seat
        ? -delta.find((_, i) => i < round.players && i !== seat && i !== round.dealer)! - honba
        : win.point_zimo_xian;
      const parent = responsible === seat ? -delta[round.dealer] - honba : win.point_zimo_qin;
      points = dealer ? `${child}点∀` : `${child}-${parent}点`;
    }
    const detail: Move[] = [seat, source, responsible, scoreLabel(win, points)];
    for (const fan of win.fans ?? []) {
      detail.push(`${labels.fan?.(fan.id) ?? (fan.name || `役${fan.id}`)}(${win.yiman ? '役満' : `${fan.val}飜`})`);
    }
    result.push(delta, detail);
    if (win.li_doras && win.li_doras.length > ura.length) ura = win.li_doras;
  }
  return round.finish(result, ura.map(tileCode));
}

function convertRounds(events: Iterable<ReplayEvent>, labels: Labels) {
  const log: RoundLog[] = [];
  let round: Round | undefined;
  for (const event of events) {
    if (event.kind === 'RecordNewRound') {
      if (round) throw new Error('前の局の結果がありません');
      round = new Round(event);
    }
    if (!round) throw new Error(`局の開始情報がありません: ${event.kind}`);
    if (event.doras && event.doras.length > round.doras.length) round.doras = event.doras.map(tileCode);
    switch (event.kind) {
      case 'RecordNewRound': break;
      case 'RecordDealTile': round.draws[event.seat].push(tileCode(event.tile)); break;
      case 'RecordDiscardTile': {
        const { seat } = event;
        const tile = tileCode(event.tile);
        const first = seat === round.dealer && round.discards[seat].length === 0;
        const discard = event.moqie || (first && tile === round.firstDraw) ? 60 : tile;
        const riichi = event.is_liqi || event.is_wliqi;
        if (riichi) round.riichi++;
        round.discards[seat].push(riichi ? `r${discard}` : discard);
        round.source = seat;
        break;
      }
      case 'RecordChiPengGang': {
        const { seat, type } = event;
        const tiles: Move[] = event.tiles.map(tileCode);
        const calledIndex = event.froms?.findIndex(from => from !== seat) ?? -1;
        const feeder = calledIndex < 0 ? round.source : event.froms![calledIndex];
        const [called] = tiles.splice(calledIndex, 1);
        // Tenhou encodes call direction in four seat slots, even with North vacant in sanma.
        const relative = (seat - feeder + 4) % 4;
        const index = type === 0 || relative === 1 ? 0 : relative === 3 ? tiles.length : 1;
        const marker = ['c', 'p', 'm'][type];
        if (!marker) throw new Error(`不明な副露: ${type}`);
        tiles.splice(index, 0, marker + called);
        round.draws[seat].push(tiles.join(''));
        if (type !== 0) round.group(seat, Number(called), feeder);
        if (type === 2) {
          round.kans++;
          round.discards[seat].push(0);
        }
        break;
      }
      case 'RecordAnGangAddGang': {
        const { seat } = event;
        const tile = tileCode(event.tiles);
        if (event.type === 3) {
          const matches = (value: Move) => typeof value === 'number' && normal(value) === normal(tile);
          const tiles = [...round.hands[seat].filter(matches), ...round.draws[seat].filter(matches)];
          const last = tiles.pop();
          round.discards[seat].push(`${tiles.join('')}a${last}`);
          round.group(seat, tile);
        } else if (event.type === 2) {
          const pon = round.draws[seat].find((move): move is string => {
            if (typeof move !== 'string') return false;
            const index = move.indexOf('p');
            return index >= 0 && normal(Number(move.slice(index + 1, index + 3))) === normal(tile);
          });
          if (!pon) throw new Error('加槓に対応するポンがありません');
          round.discards[seat].push(pon.replace('p', `k${tile}`));
        } else throw new Error(`不明な槓: ${event.type}`);
        round.kans++;
        round.source = seat;
        break;
      }
      case 'RecordBaBei':
        round.discards[event.seat].push('f44');
        round.source = event.seat;
        break;
      case 'RecordHule': log.push(finishWins(round, event, labels)); round = undefined; break;
      case 'RecordNoTile': {
        const totals = seats(() => 0);
        for (const score of event.scores ?? []) score.delta_scores?.forEach((delta, seat) => { totals[seat] += delta; });
        log.push(round.finish([event.liujumanguan ? '流し満貫' : '流局', totals]));
        round = undefined;
        break;
      }
      case 'RecordLiuJu': {
        const reason = event.type === 1 ? '九種九牌' : event.type === 2 ? '四風連打'
          : round.riichi === 4 ? '四家立直' : round.kans >= 4 ? '四開槓' : '三家和';
        log.push(round.finish([reason]));
        round = undefined;
        break;
      }
      default: throw new Error(`未対応の牌譜イベント: ${(event as ReplayEvent).kind}`);
    }
  }
  if (round || !log.length) throw new Error('牌譜に局の結果がありません');
  return log;
}

const isEastOnly = (mode: number) => mode % 10 === 1;

export function replayFilename(endTime: number, players: number, mode: number): string {
  const jst = new Date(endTime * 1000 + 9 * 60 * 60 * 1000).toISOString();
  return `${jst.slice(0, 19).replace(/[T:]/g, '-')}-${players}players-${isEastOnly(mode) ? 'East' : 'South'}.json`;
}

export function convertReplay(head: ReplayHead, events: Iterable<ReplayEvent>, labels: Labels = {}) {
  const players = head.result.players.length;
  if (players !== 3 && players !== 4) throw new Error(`未対応の人数: ${players}`);
  const { meta, mode } = head.config;
  const red = meta?.mode_id ? players - 1 : mode.detail_rule?.dora_count ?? players - 1;
  const roomId = meta?.room_id || meta?.contest_uid;
  const room = meta?.mode_id ? labels.room?.(meta.mode_id) ?? '段位戦'
    : meta?.room_id ? '友人戦' : meta?.contest_uid ? '大会戦' : '';
  const disp = `${players === 3 ? '三' : ''}${room}${isEastOnly(mode.mode) ? '東喰' : '南喰'}${red ? '赤' : ''}`;
  const name = seats<string>(seat => seat < players ? 'AI' : '');
  const dan = seats(() => '');
  const rate = seats<number | string>(() => '');
  const sc = Array<number>(8).fill(0);
  for (const account of head.accounts) {
    name[account.seat] = account.nickname;
    if (account.level) {
      dan[account.seat] = labels.rank?.(account.level.id) ?? '';
      rate[account.seat] = account.level.score;
    }
  }
  for (const player of head.result.players) {
    sc[2 * player.seat] = player.part_point_1;
    sc[2 * player.seat + 1] = player.total_point / 1000;
  }
  return {
    ver: '2.3', ref: head.uuid, log: convertRounds(events, labels), ratingc: `PF${players}`,
    rule: { disp, aka51: Number(red > 0 && players === 4), aka52: red === 4 ? 2 : Number(red > 0), aka53: Number(red > 0) },
    lobby: 0, dan, rate, name, sx: seats(seat => seat < players ? 'C' : ''), sc,
    title: [roomId ? `${disp}: ${roomId}` : disp, new Date(head.end_time * 1000).toLocaleString('ja-JP')],
  };
}
