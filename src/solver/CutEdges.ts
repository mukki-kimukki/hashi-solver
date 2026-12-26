import { Direction, Directions } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { edge } from "./ColorBalance";
import { Num } from "./Num";

interface Candidate {
    from: number;
    to: number;
    dir: Direction;
    a: number;
    b: number;
}

export type CutMode = "basic" | "extended";

// 基本では元の①だけを末端扱いする。拡張では確定橋でつながる島全体の
// 残りが1本なら通過できない。完成数字はどちらでも新しい橋を受け取れない。
export function cutEdges(nums: readonly Num[], mode: CutMode = "extended"): Candidate[] {
    return findCuts(nums, mode).cuts;
}

function candidateGraph(nums: readonly Num[], mode: CutMode | "all") {
    const budget = new Int32Array(nums.length);
    for (const n of nums) {
        if (mode === "basic" && n.getOriginalNumber() === 1) continue;
        budget[n.getParentIslandId()] += n.getRemainSelf();
    }
    const minimum = mode === "extended" ? 2 : 1;

    const adj = Array.from(nums, () => [] as number[]);
    const edges: Candidate[] = [];
    for (const n of nums) {
        const a = n.getParentIslandId();
        if (budget[a] < minimum || !n.getRemainSelf()) continue;
        for (const dir of [Direction.right, Direction.down] as const) {
            const to = n.getSurNumId()[dir];
            if (to === hbc.noNumId || n.getRemain4way()[dir] <= 0) continue;
            const other = nums[to], b = other.getParentIslandId();
            if (a === b || budget[b] < minimum || !other.getRemainSelf() ||
                other.getRemain4way()[hbc.opposite[dir]] <= 0) continue;
            adj[a].push(edges.length);
            adj[b].push(edges.length);
            edges.push({ from: n.getId(), to, dir, a, b });
        }
    }

    return { adj, edges, budget, minimum };
}

function findCuts(nums: readonly Num[], mode: CutMode) {
    const { adj, edges, budget, minimum } = candidateGraph(nums, mode);
    return graphCuts(adj, edges, budget, minimum);
}

function graphCuts(adj: number[][], edges: Candidate[], budget: Int32Array, minimum: number) {
    const start = budget.findIndex(n => n >= minimum);
    if (start < 0) return { cuts: [], edges: [] };
    // 反復DFS。親へ戻る辺も、親に入った辺と別の候補なら迂回路になる。
    const order = new Int32Array(adj.length), low = new Int32Array(adj.length);
    const stack = [{ id: start, parentEdge: -1, next: 0 }];
    const required = new Set<number>();
    let time = 1;
    order[start] = low[start] = time;
    while (stack.length) {
        const frame = stack[stack.length - 1];
        const { id, parentEdge } = frame;
        if (frame.next < adj[id].length) {
            const index = adj[id][frame.next++];
            if (index === parentEdge) continue;
            const edge = edges[index];
            const next = edge.a === id ? edge.b : edge.a;
            if (order[next]) {
                low[id] = Math.min(low[id], order[next]);
            } else {
                order[next] = low[next] = ++time;
                stack.push({ id: next, parentEdge: index, next: 0 });
            }
        } else {
            stack.pop();
            if (!stack.length) break;
            const parent = stack[stack.length - 1].id;
            if (low[id] > order[parent]) required.add(parentEdge);
            low[parent] = Math.min(low[parent], low[id]);
        }
    }
    // 既に分断した盤面から橋を確定しない。結果は数字ID順、右→下。
    if (budget.some((n, i) => n >= minimum && !order[i])) return { cuts: [], edges: [] };
    return { cuts: edges.filter((_, i) => required.has(i)), edges };
}

// 基本切断辺で引いた1本も境界に残すため、島に縮約せず数字単位で調べる。
// 内部の橋は両端で数える。唯一の出口は合計が奇数なら1本、偶数なら2本。
export function oneEdgeCut(nums: readonly Num[]) {
    const adj = nums.map((): number[] => []);
    const edges: Candidate[] = [];
    const hints = Int32Array.from(nums, n => n.getOriginalNumber());
    if (hints.reduce((s, h) => s + h, 0) % 2) return;
    for (const n of nums) {
        const from = n.getId();
        for (const dir of [Direction.right, Direction.down] as const) {
            const to = n.getSurNumId()[dir];
            if (to === hbc.noNumId || (!n.getHands4way()[dir] && !edge(nums, from, dir).limit)) continue;
            adj[from].push(edges.length);
            adj[to].push(edges.length);
            edges.push({ from, to, dir, a: from, b: to });
        }
    }
    const { cuts } = graphCuts(adj, edges, hints, 1);
    for (const cut of cuts) {
        const { from, to, dir } = cut;
        const existing = nums[from].getHands4way()[dir];
        const { limit } = edge(nums, from, dir);
        if (!limit) continue;
        const side = new Set([from]);
        for (const id of side) {
            for (const i of adj[id]) {
                const e = edges[i];
                if (e !== cut) side.add(e.a === id ? e.b : e.a);
            }
        }
        const region = side.size <= nums.length / 2 ? [...side]
            : nums.map(n => n.getId()).filter(id => !side.has(id));
        const sum = region.reduce((s, id) => s + hints[id], 0);
        const total = sum % 2 ? 1 : 2;
        const add = total - existing;
        if (add < 0 || add > limit) continue;
        const checked = [...new Set([...region, from, to])];
        return { from, to, dir, checked, region, sum, total, add };
    }
}

// C方式の試算のみ。切断辺以外を縮約した木で、葉に接する辺を距離1とする。
export function firstCutDistance(nums: readonly Num[], mode: CutMode): number {
    const { cuts, edges } = findCuts(nums, mode);
    if (!cuts.length) throw new Error("切断辺を再現できません");
    const bridges = new Set(cuts);
    const parent = nums.map((_, i) => i);
    function root(i: number) {
        while (parent[i] !== i) {
            parent[i] = parent[parent[i]];
            i = parent[i];
        }
        return i;
    }
    for (const edge of edges) {
        if (!bridges.has(edge)) parent[root(edge.a)] = root(edge.b);
    }
    const tree = nums.map(() => [] as number[]);
    for (const edge of cuts) {
        const a = root(edge.a), b = root(edge.b);
        tree[a].push(b);
        tree[b].push(a);
    }
    const queue = [root(cuts[0].a), root(cuts[0].b)];
    const depth = new Int32Array(nums.length);
    depth[queue[0]] = depth[queue[1]] = 1;
    for (const id of queue) {
        if (tree[id].length === 1) return depth[id];
        for (const next of tree[id]) {
            if (depth[next]) continue;
            depth[next] = depth[id] + 1;
            queue.push(next);
        }
    }
    throw new Error("切断辺の木に末端がありません");
}

/** 両端が2本で行き止まりになり、なお外に数字が残る辺。 */
export function* deadEndPairs(nums: readonly Num[]) {
    for (const a of nums) {
        if (a.getRemainSelf() !== 2) continue;
        const from = a.getId();
        for (const dir of Directions) {
            const to = a.getSurNumId()[dir];
            if (to <= from || a.getRemain4way()[dir] < 2 || !a.getIsEndSur()[dir][2]) continue;
            const b = nums[to], back = hbc.opposite[dir];
            if (b.getRemainSelf() !== 2 || b.getRemain4way()[back] < 2 || !b.getIsEndSur()[back][2]) continue;

            // 両端の既存橋は残る。①─③＝③─① のように全体がつながる最後の辺を除く。
            // 島以外の通知もあるため、既存橋の先は未確定の候補も含めてたどる。
            const reached = new Set([from, to]);
            for (const id of reached) {
                const n = nums[id];
                for (const side of Directions) {
                    const next = n.getSurNumId()[side];
                    if (next === hbc.noNumId || reached.has(next)) continue;
                    if (n.getHands4way()[side] || (id !== from && id !== to &&
                        n.getRemainSelf() && n.getRemain4way()[side] &&
                        nums[next].getRemainSelf() && nums[next].getRemain4way()[hbc.opposite[side]])) {
                        reached.add(next);
                    }
                }
            }
            if (reached.size < nums.length) yield { from, to, dir };
        }
    }
}

/** 入口を未接続の一方向から使い切ると、その奥から外へ抜けられない領域を探す。 */
export function cutEnds(nums: readonly Num[]) {
    // 島を縮約すると入口が埋もれるため、確定橋と追加可能な辺を数字単位でたどる。
    const adj = nums.map(n => n.getSurNumId().filter((to, dir) => {
        if (to === hbc.noNumId) return false;
        if (n.getHands4way()[dir]) return true;
        return n.getRemainSelf() > 0 && nums[to].getRemainSelf() > 0 &&
            n.getRemain4way()[dir] > 0 && nums[to].getRemain4way()[hbc.opposite[dir]] > 0;
    }));
    for (const gate of nums) {
        const count = gate.getRemainSelf();
        if (!count || count > hbc.maxBridges) continue;
        const id = gate.getId();
        const rear = new Set<number>();
        const candidates: { id: number; dir: Direction }[] = [];
        for (const dir of Directions) {
            const from = gate.getSurNumId()[dir], back = hbc.opposite[dir];
            if (from === hbc.noNumId) continue;
            // 既存橋への追加は対象外。使い切ってもこの接続は残る。
            if (gate.getHands4way()[dir]) {
                rear.add(from);
                continue;
            }
            const n = nums[from];
            if (gate.getRemain4way()[dir] < count || n.getRemainSelf() < count ||
                n.getRemain4way()[back] < count || n.getIsEndSur()[back][count]) continue;
            candidates.push({ id: from, dir: back });
        }
        if (!rear.size || !candidates.length) continue;

        // 入口を除いたグラフで確定橋の先から到達できる数字は、迂回できるので除外。
        for (const v of rear) {
            // ①は領域の末端に含めるが、2方向へ橋を出せず迂回路にはならない。
            if (nums[v].getOriginalNumber() === 1) continue;
            for (const to of adj[v]) if (to !== id) rear.add(to);
            if (candidates.every(t => rear.has(t.id))) break;
        }
        // 入口と引き元だけで残りの盤面全体を含む場合は、孤立とはいえない。
        if (rear.size + 2 >= nums.length) continue;
        // 引き元の島・入口・その奥で盤面全体になる場合も、入口へ引けば全体がつながる。
        const island = (from: number) => nums.filter(n => n.getParentIslandId() === nums[from].getParentIslandId()).length;
        const targets = candidates.filter(t => !rear.has(t.id) && island(t.id) + 1 + rear.size < nums.length);
        if (targets.length) return { count, targets, checked: [id, ...rear] };
    }
}

/** 残りの橋の引き方のうち、全ての数字を一つの島につなぐものがあるか。 */
export function canJoinAll(nums: readonly Num[], id: number) {
    const n = nums[id], near = n.getSurNumId();
    const cap = Directions.map(dir => near[dir] === hbc.noNumId ? 0
        : Math.min(n.getRemain4way()[dir], nums[near[dir]].getRemainSelf()));
    const size = new Map<number, number>();
    for (const m of nums) size.set(m.getParentIslandId(), (size.get(m.getParentIslandId()) ?? 0) + 1);
    for (let a = 0; a <= cap[0]; a++) {
        for (let b = 0; b <= cap[1]; b++) {
            for (let c = 0; c <= cap[2]; c++) {
                const last = n.getRemainSelf() - a - b - c;
                if (last < 0 || last > cap[3]) continue;
                const islands = new Set([n.getParentIslandId()]);
                [a, b, c, last].forEach((hon, dir) => { if (hon) islands.add(nums[near[dir]].getParentIslandId()); });
                let joined = 0;
                for (const island of islands) joined += size.get(island)!;
                if (joined === nums.length) return true;
            }
        }
    }
    return false;
}

/** 数字手筋の「孤立」の矛盾は、その数字が全ての島を一度につなげるなら成り立たない。 */
export function isFalseIsolation(nums: readonly Num[], id: number, code: string) {
    return code.startsWith(hbc.resultKind.contradiction) && code !== hbc.resultCode.rc901 && canJoinAll(nums, id);
}

// 全域木に、木に含まれない辺を1本ずつ足してできる閉路にビットを割り当てる。
// 同じ閉路群に属する2辺は、片方を除くと他方が切断辺になる。0は元から切断辺。
// 並行辺も辺番号で区別する。残り1本の島も領域の残り合計に含める。
export function twoEdgeCut(nums: readonly Num[]) {
    const { adj, edges, budget } = candidateGraph(nums, "all");
    if (edges.length < 2) return;
    const start = edges[0].a;
    const parent = new Int32Array(nums.length).fill(-1);
    const order = [start];
    parent[start] = -2;
    const tree = new Set<number>();
    for (const id of order) {
        for (const i of adj[id]) {
            const e = edges[i], next = e.a === id ? e.b : e.a;
            if (parent[next] !== -1) continue;
            parent[next] = i;
            tree.add(i);
            order.push(next);
        }
    }
    if (nums.some(n => parent[n.getParentIslandId()] === -1)) return;

    const cycles = edges.map((): bigint => 0n);
    const masks = nums.map((): bigint => 0n);
    const parity = new Int8Array(edges.length);
    let bit = 1n;
    edges.forEach(({ a, b }, i) => {
        if (tree.has(i)) return;
        cycles[i] = bit;
        masks[a] ^= bit;
        masks[b] ^= bit;
        bit <<= 1n;
    });
    // 部分木の両端が中にある辺は相殺され、境界を横切る辺だけが残る。
    for (let k = order.length - 1; k > 0; k--) {
        const id = order[k], i = parent[id], e = edges[i];
        const up = e.a === id ? e.b : e.a;
        cycles[i] = masks[id];
        masks[up] ^= masks[id];
        parity[i] = budget[id] % 2;
        budget[up] += budget[id];
    }
    if (budget[start] % 2) return;

    const groups = new Map<bigint, number[]>();
    for (const [i, mask] of cycles.entries()) {
        if (!mask) continue;
        const group = groups.get(mask);
        if (group) group.push(i);
        else groups.set(mask, [i]);
    }
    const links = edges.map(e => edge(nums, e.from, e.dir));
    for (const group of groups.values()) {
        if (group.length < 2) continue;
        // 2辺の間の領域の偶奇は部分木の偶奇のXORに等しい。
        // 同じ偶奇の2辺なら合計は正の偶数。相方が最大1本なら自分は必ず1本以上。
        // 異なる偶奇なら合計は1本または3本で、これだけでは引く方向は決まらない。
        for (const i of group) {
            if (links[i].limit !== 1) continue;
            const j = group.find(k => k !== i && parity[k] === parity[i]);
            if (j === undefined) continue;
            // 木の2辺を境に色を反転し、小さい側の数字と両方の出口を履歴に残す。
            const side = new Uint8Array(nums.length);
            for (const id of order) {
                if (id === start) continue;
                const k = parent[id], e = edges[k];
                side[id] = side[e.a === id ? e.b : e.a] ^ Number(k === i || k === j);
            }
            const halves: number[][] = [[], []];
            for (const n of nums) halves[side[n.getParentIslandId()]].push(n.getId());
            const region = halves[0].length < halves[1].length ? halves[0] : halves[1];
            const checked = new Set([...region, links[i].from, links[i].to, links[j].from, links[j].to]);
            return { ...links[j], checked: [...checked], region, other: links[i] };
        }
    }
}
