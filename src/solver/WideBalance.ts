import type { Pair, Reason } from "./Reason";
import { Direction, N4way } from "../common/Types";
import { edge, Move } from "./ColorBalance";
import type { Num } from "./Num";

type Link = ReturnType<typeof edge>;
type Bounds = { min: number; max: number; hints?: number[] };
type WideMove = Move & { kind: "wideAB" | "crossingChain" };

// 各数字を「出す側」と「受ける側」に複製し、どちらにも残り本数を割り当てる。
// 実際の1本は u→v, v→u の両方に1ずつ。異色間なら差は0、同色間なら±2。
// ほかの辺では往復の一致を要求しない緩和なので、不可能な本数だけを除外できる。
class BalanceNetwork {
    private readonly arcs: number[][];
    private readonly to: number[] = [];
    private readonly cap: number[] = [];
    private readonly queue: Int32Array;
    private readonly prev: Int32Array;
    private readonly source: number;
    private readonly sink: number;
    private readonly total: number;
    private failed?: { res: Int8Array; end: number };

    private readonly receive: number[];

    constructor(nums: readonly Num[], links: Link[]) {
        const n = nums.length;
        this.source = 2 * n;
        this.sink = this.source + 1;
        this.arcs = Array.from({ length: 2 * n + 2 }, () => []);
        this.queue = new Int32Array(this.arcs.length);
        this.prev = new Int32Array(this.arcs.length);
        // 白丸の出側と受側を同一頂点にする。数字→白丸→数字の流量は可変で、
        // 実際の橋は往復で必ず釣り合う。白丸自身は供給・需要も色の差も持たない。
        this.receive = nums.map((num,id) => num.isWhite() ? id : n + id);
        for (const e of links) {
            this.add(e.from, this.receive[e.to], e.limit);
            this.add(e.to, this.receive[e.from], e.limit);
        }
        this.total = 0;
        for (const num of nums) {
            const r = num.getRemainSelf();
            if (num.isWhite() || !r) continue;
            this.total += r;
            this.add(this.source, num.getId(), r);
            this.add(n + num.getId(), this.sink, r);
        }
    }

    private add(u: number, v: number, cap: number) {
        this.arcs[u].push(this.to.length);
        this.arcs[v].push(this.to.length + 1);
        this.to.push(v, u);
        this.cap.push(cap, 0);
    }

    // 偶数が順辺、次の奇数が逆辺。残余経路で1本だけ配分を移す。
    private augment(res: Int8Array, start: number, end: number): boolean {
        this.prev.fill(-1);
        this.prev[start] = -2;
        this.queue[0] = start;
        let tail = 1;
        for (let i = 0; i < tail; i++) {
            for (const a of this.arcs[this.queue[i]]) {
                const v = this.to[a];
                if (!res[a] || this.prev[v] !== -1) continue;
                this.prev[v] = a;
                if (v === end) {
                    for (let j = end; j !== start;) {
                        const k = this.prev[j];
                        res[k]--;
                        res[k ^ 1]++;
                        j = this.to[k ^ 1];
                    }
                    return true;
                }
                this.queue[tail++] = v;
            }
        }
        this.failed = { res, end };
        return false;
    }

    // 配分に失敗したときの到達集合が収支の境界。両側に現れる数字は差から消える。
    boundary(sides?:number[][]): number[] {
        const n = this.source / 2;
        const hints: number[] = [];
        for (let id = 0; id < n; id++) {
            if ((this.prev[id] !== -1) !== (this.prev[this.receive[id]] !== -1)) hints.push(id);
        }
        // 逆向きに終点へ到達できる側も同じ不足を示す。短い方を履歴に残す。
        const { res, end } = this.failed!;
        const seen = new Uint8Array(this.arcs.length);
        this.queue[0] = end;
        seen[end] = 1;
        let tail = 1;
        for (let i = 0; i < tail; i++) {
            for (const a of this.arcs[this.queue[i]]) {
                const v = this.to[a];
                if (!res[a ^ 1] || seen[v]) continue;
                seen[v] = 1;
                this.queue[tail++] = v;
            }
        }
        const other: number[] = [];
        for (let id = 0; id < n; id++) if (seen[id] !== seen[this.receive[id]]) other.push(id);
        const reverse = other.length < hints.length;
        const ids = reverse ? other : hints;
        if (sides) for (const id of ids) {
            const positive = reverse ? !seen[id] : this.prev[id] !== -1;
            sides[positive ? 0 : 1].push(id);
        }
        return ids;
    }

    distribute(blocked: Set<number>): Int8Array | undefined {
        const res = Int8Array.from(this.cap);
        for (const i of blocked) res[4 * i] = res[4 * i + 2] = 0;
        for (let i = 0; i < this.total; i++) {
            if (!this.augment(res, this.source, this.sink)) return;
        }
        return res;
    }

    // 候補の往復を同じ本数に固定できるか、残余経路だけで調べる。
    // 一方を固定した後にもう一方を調べるので、同じ数字の容量を二重に使えない。
    allows(base: Int8Array, i: number, count: number): boolean {
        const res = base.slice();
        for (const a of [4 * i, 4 * i + 2]) {
            const delta = count - res[a + 1];
            res[a] = res[a + 1] = 0;
            const k = delta > 0 ? a : a + 1;
            for (let j = 0; j < Math.abs(delta); j++) {
                if (!this.augment(res, this.to[k], this.to[k ^ 1])) return false;
            }
        }
        return true;
    }
}

export function intersections(nums: readonly Num[], links: Link[]): number[][] {
    const cross = links.map((): number[] => []);
    const down = links.flatMap((e, i) => e.dir === Direction.down ? [i] : []);
    links.forEach((e, i) => {
        if (e.dir !== Direction.right) return;
        const a = nums[e.from].getAddress(), b = nums[e.to].getAddress();
        for (const j of down) {
            const v = links[j];
            const c = nums[v.from].getAddress(), d = nums[v.to].getAddress();
            if (a.x < c.x && c.x < b.x && c.y < a.y && a.y < d.y) {
                cross[i].push(j);
                cross[j].push(i);
            }
        }
    });
    return cross;
}

// ある辺を使わない場合の上下限。別の交点を通る橋が必須になれば、
// それに交差する全候補を除き、領域間で上限が伝わらなくなるまで繰り返す。
function ranges(net: BalanceNetwork, links: Link[], cross: number[][], excluded: number[]) {
    const blocked = new Set(excluded);
    const transitions: {required:number; blocked:number; hints:number[]}[] = [];
    const support = new Set<number>();
    function include(i: number) {
        support.add(links[i].from);
        support.add(links[i].to);
    }
    excluded.forEach(include);
    while (true) {
        const base = net.distribute(blocked);
        if (!base) {
            for (const id of net.boundary()) support.add(id);
            return { support, transitions };
        }
        const bounds: Bounds[] = [];
        let changed = false;
        for (const [i, e] of links.entries()) {
            if (blocked.has(i)) {
                bounds.push({ min: 0, max: 0 });
                continue;
            }
            const min = net.allows(base, i, 0) ? 0 : 1;
            const hints = min ? net.boundary() : undefined;
            const max = net.allows(base, i, e.limit) ? e.limit : e.limit - 1;
            const evidence = max < e.limit ? [...(hints ?? []), ...net.boundary()] : hints;
            if (min > max) {
                include(i);
                for (const id of evidence ?? []) support.add(id);
                return { support, transitions };
            }
            bounds.push({ min, max, hints: evidence });
            if (min) for (const j of cross[i]) {
                if (blocked.has(j)) continue;
                blocked.add(j);
                transitions.push({required:i,blocked:j,hints:hints ?? []});
                include(i);
                include(j);
                for (const id of hints ?? []) support.add(id);
                changed = true;
            }
            if (changed) break;
        }
        if (!changed) return { support, bounds, transitions };
    }
}

export function wideBalance(nums: readonly Num[], adj: N4way[], useCrossings: boolean): WideMove | undefined {
    const links: Link[] = [];
    for (const n of nums) {
        for (const dir of [Direction.right, Direction.down] as const) {
            const to = adj[n.getId()][dir];
            if (to >= 0 && !(n.isWhite() && nums[to].isWhite())) links.push(edge(nums, n.getId(), dir));
        }
    }
    if (!links.length) return;
    const net = new BalanceNetwork(nums, links);
    const base = net.distribute(new Set());
    if (!base) return;
    const pair = (i:number):Pair => [links[i].from,links[i].to];
    function move(i: number, min: number, max: number, kind: WideMove["kind"], hints: number[], reasons:Reason[] = []): WideMove {
        const ids = new Set([links[i].from, links[i].to, ...hints]);
        if (kind === "wideAB") {
            const rejected = min ? 0 : links[i].limit;
            reasons.push({kind:"allocation",values:[rejected],candidates:[pair(i)],blue:hints});
            // 到達集合の片側だけに現れた数字に±1を掛ける。異色間は相殺する。
            const blue:number[] = [], orange:number[] = [];
            net.boundary([blue,orange]);
            const sign = new Int8Array(nums.length);
            for (const id of blue) sign[id] = 1;
            for (const id of orange) sign[id] = -1;
            const sum = (ids:number[]) => ids.reduce((s,id) => s+nums[id].getRemainSelf(),0);
            const diff = sum(blue)-sum(orange);
            let maximum = 0;
            const candidates:Pair[] = [];
            links.forEach((link,k) => {
                const weight = sign[link.from]+sign[link.to];
                maximum += k === i ? weight*rejected : Math.max(0,weight)*link.limit;
                if (weight > 0 && k !== i) candidates.push(pair(k));
            });
            const white = links.filter(e => (nums[e.from].isWhite() || nums[e.to].isWhite()) && (sign[e.from] || sign[e.to]));
            if (white.length) {
                const positive = white.filter(e => sign[e.from]+sign[e.to] > 0).length;
                reasons.push({kind:"whiteExits",values:[positive,white.length-positive],blue,orange,
                    candidates:white.map(e => [e.from,e.to])});
            }
            if (diff > maximum) reasons.push({kind:"shortage",values:[sum(blue),sum(orange),maximum],
                blue,orange,candidates,...(rejected ? {forced:[pair(i)]} : {blocked:[pair(i)]})});
        }
        reasons.push({kind:"result",values:[min,max],...(min ? {forced:[pair(i)]} :
            max ? {candidates:[pair(i)]} : {blocked:[pair(i)]})});
        return { ...links[i], min, max, kind, checked: [...ids].sort((a, b) => a - b), reasons };
    }
    for (const [i, e] of links.entries()) {
        if (!net.allows(base, i, 0)) return move(i, 1, e.limit, "wideAB", net.boundary());
        if (!net.allows(base, i, e.limit)) return move(i, 0, e.limit - 1, "wideAB", net.boundary());
    }
    if (!useCrossings) return;
    const cross = intersections(nums, links);
    // 一つの候補と、それを横切る全候補は同時には使えない。
    const cache = new Map<string, ReturnType<typeof ranges>>();
    function excluding(indices: number[]) {
        const key = indices.join(",");
        const saved = cache.get(key);
        if (saved) return saved;
        const result = ranges(net, links, cross, indices);
        cache.set(key, result);
        return result;
    }
    for (const [i, others] of cross.entries()) {
        if (!others.length || (others.length === 1 && others[0] < i && cross[others[0]].length === 1)) continue;
        const a = excluding([i]), b = excluding(others);
        if (!a.bounds && !b.bounds) return;
        for (const [j, e] of links.entries()) {
            const left = a.bounds?.[j], right = b.bounds?.[j];
            const min = Math.min(left?.min ?? Infinity, right?.min ?? Infinity);
            const max = Math.max(left?.max ?? -1, right?.max ?? -1);
            if (min || max < e.limit) {
                const reasons:Reason[] = [{kind:"alternatives",values:[],candidates:[pair(i)],blocked:others.map(pair)}];
                for (const [excluded,branch,bound] of [[[i],a,left],[others,b,right]] as const) {
                    reasons.push({kind:"omit",values:[!!bound],blocked:excluded.map(pair),blue:[...branch.support]});
                    for (const t of branch.transitions) {
                        reasons.push({kind:"propagation",values:[],forced:[pair(t.required)],blocked:[pair(t.blocked)],blue:t.hints});
                    }
                    if (bound) reasons.push({kind:"interval",values:[bound.min,bound.max],candidates:[pair(j)],blue:bound.hints});
                }
                return move(j, min, max, "crossingChain",
                    [...a.support, ...b.support, ...(left?.hints ?? []), ...(right?.hints ?? [])], reasons);
            }
        }
    }
}
