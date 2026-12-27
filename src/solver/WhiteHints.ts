import { pathReason } from "./NoLoop";
import { orderTrials, type TrialEdge } from "./TrialOrder";
import { pair, type Reason } from "./Reason";
import { indexCrossings, type Edge } from "./SpanningTree";
import { Direction } from "../common/Types";
import { bridgeIndices } from "./CutEdges";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { BranchLabel, BranchOutcome, ResultLog } from "./ResultLog";
import { explainWhiteTrial } from "./WhiteTrialProof";
import type { Num } from "./Num";

const rc = hbc.resultCode;

export type Crossing = { existing: number; required: number; terminal: "9H1" | "9H2" };
type Bounds = { lo: Uint8Array; hi: Uint8Array };
export type Change = { reasons?:Reason[]; edge: Edge; add: number; max: number; code: string; checked: number[] };
type Status = "unique" | "multiple" | "unknown" | "impossible";

// 白には次数の等式を置かない。数字と同じく橋を止め、0本を許す場合も橋があれば全体につなぐ。
type Probe = { index: number; draw: boolean };
export function solveWhite(nums: readonly Num[], maxDepth: number, allowZero: boolean,
    {probe, accept, connectivity = true, noLoop = false}: {
        probe?: Probe; accept?: (change: Change) => boolean; connectivity?: boolean; noLoop?: boolean;
    } = {}) {
    const edges: Edge[] = [];
    const incident = nums.map((): number[] => []);
    const changes: Change[] = [];
    for (const n of nums) {
        const a = n.getId();
        for (const dir of [Direction.right, Direction.down] as const) {
            const b = n.getSurNumId()[dir];
            if (b === hbc.noNumId) continue;
            incident[a].push(edges.length);
            incident[b].push(edges.length);
            edges.push({ a, b, dir, crosses: [] });
        }
    }
    indexCrossings(nums, edges);
    const root: Bounds = { lo: new Uint8Array(edges.length), hi: new Uint8Array(edges.length).fill(hbc.maxBridges) };
    edges.forEach(({a,b,dir}, i) => {
        root.lo[i] = nums[a].getHands4way()[dir];
        root.hi[i] = root.lo[i] + Math.min(nums[a].getRemain4way()[dir], nums[b].getRemain4way()[hbc.opposite[dir]],
            nums[a].getRemainSelf(), nums[b].getRemainSelf());
    });
    if (probe) {
        if (probe.draw) root.lo[probe.index]++;
        else root.hi[probe.index] = root.lo[probe.index];
    }
    let crossing: Crossing | undefined;
    function tighten(s: Bounds, i: number, low: number, high: number, code: string, checked: number[]) {
        const add = low - s.lo[i];
        if (!add && high === s.hi[i]) return false;
        if (s === root) {
            const change = {edge: edges[i], add, max: high, code, checked};
            if (accept && !accept(change)) return false;
            changes.push(change);
        }
        // 縮約で採用された制約だけを検査する。必要性は記録し、交差する橋は置かない。
        if (low > 0 && !s.lo[i]) {
            const existing = edges[i].crosses.find(j => s.lo[j] > 0);
            if (existing !== undefined) {
                if (s === root) {
                    const both = code === rc.rc1H02 && changes.some(c =>
                        c.edge === edges[existing] && c.add > 0 && c.code === rc.rc1H02);
                    crossing = {existing, required:i, terminal:both ? rc.rc9H1 : rc.rc9H2};
                }
                return "crossing";
            }
        }
        s.lo[i] = low;
        s.hi[i] = high;
        return true;
    }

    function propagate(s: Bounds): Status {
        const {lo, hi} = s;
        while (true) {
            let changed = false;
            for (const n of nums) {
                if (n.isWhite()) continue;
                const id = n.getId(), hint = n.getOriginalNumber();
                let min = 0, max = 0;
                for (const i of incident[id]) { min += lo[i]; max += hi[i]; }
                if (hint < min || hint > max) return "impossible";
                for (const i of incident[id]) {
                    const low = Math.max(lo[i], hint - max + hi[i]);
                    const high = Math.min(hi[i], hint - min + lo[i]);
                    const before = lo[i];
                    const other = low > before ? max-hi[i] : min-before;
                    const update = tighten(s, i, low, high, rc.rc1H00, [id]);
                    if (update === "crossing") return "impossible";
                    if (!update) continue;
                    changed = true;
                    if (s === root && !accept) {
                        const {a,b} = edges[i];
                        const add = low-before;
                        const limit = high-before;
                        changes.at(-1)!.reasons = [
                            {kind:"degree",values:[hint,other,add > 0],blue:[id],candidates:[[a,b]]},
                            {kind:"result",values:[add,limit],...(add ? {forced:[[a,b]]} :
                                limit ? {candidates:[[a,b]]} : {blocked:[[a,b]]})},
                        ];
                    }
                }
            }
            for (let i = 0; i < edges.length; i++) {
                if (!lo[i]) continue;
                for (const j of edges[i].crosses) {
                    if (lo[j]) return "impossible";
                    if (tighten(s, j, 0, 0, rc.rc1H01, [edges[i].a, edges[i].b])) changed = true;
                }
            }
            if (noLoop) {
                // 白丸の伝播・範囲探索中は Num の島が未更新なので、下限から連結成分を作り直す。
                const parent = nums.map((_,id) => id);
                const rootOf = (id:number) => {
                    while (parent[id] !== id) {
                        parent[id] = parent[parent[id]];
                        id = parent[id];
                    }
                    return id;
                };
                for (const [i,e] of edges.entries()) {
                    if (!lo[i]) continue;
                    const a = rootOf(e.a), b = rootOf(e.b);
                    if (a === b) return "impossible";
                    parent[a] = b;
                }
                for (const [i,{a,b}] of edges.entries()) {
                    if (lo[i] || !hi[i] || rootOf(a) !== rootOf(b)) continue;
                    if (!tighten(s,i,0,0,rc.rc1V01,[a,b])) continue;
                    changed = true;
                    if (s === root && !accept) changes.at(-1)!.reasons = [
                        pathReason(a,b,id => incident[id].filter(j => lo[j]).map(j => edges[j].a + edges[j].b - id))
                    ];
                }
            }
            if (changed) continue;
            const adj = incident.map(ids => ids.filter(i => hi[i] > 0));
            // 0本を許すとき、白丸が必須になるのは最初の橋が確定したとき。
            const active = nums.map((n, id) => !allowZero || !n.isWhite() || adj[id].some(i => lo[i] > 0));
            const start = active.indexOf(true);
            if (!hi.some(Boolean)) return "impossible";
            if (start < 0) return "unknown";
            const { order, required } = bridgeIndices(adj, edges, start);
            if (active.some((must,id) => must && !order[id])) return "impossible";
            // 全体から切り離された任意の白丸だけの成分には橋を引けない。
            if (allowZero) {
                for (let i = 0; i < edges.length; i++) {
                    const e = edges[i];
                    if (hi[i] && !order[e.a] && tighten(s, i, 0, 0, rc.rc1H04, [e.a, e.b])) changed = true;
                }
            }
            if (connectivity) for (const i of required) {
                if (lo[i]) continue;
                const e = edges[i];
                // DFSの根と反対側にも必須の島があるときだけ、この辺を通す。
                if (allowZero) {
                    const side = new Set([order[e.a] > order[e.b] ? e.a : e.b]);
                    let needed = false;
                    for (const id of side) {
                        if (active[id]) { needed = true; break; }
                        for (const k of adj[id]) {
                            if (k !== i) side.add(edges[k].a === id ? edges[k].b : edges[k].a);
                        }
                    }
                    if (!needed) continue;
                }
                const update = tighten(s, i, 1, hi[i], rc.rc1H02, [e.a, e.b]);
                if (update === "crossing") return "impossible";
                if (update) changed = true;
            }
            if (!changed) return lo.every((v,i) => v === hi[i]) ? "unique" : "unknown";
        }
    }

    // 深さ・探索量の上限に届いた枝も可能性として残す。最初に見つけた解では確定しない。
    // 大盤面で候補配列を複製し続けないよう、辺数に応じて探索回数を制限する。
    let budget = Math.min(20000, Math.floor(2000000 / Math.max(1, edges.length))), usedDepth = 0;
    // 両端に等式がある辺、さらに交差候補の多い辺を先に調べる。
    const priority = edges.map(e => (Number(!nums[e.a].isWhite()) + Number(!nums[e.b].isWhite())) * (edges.length + 1) + e.crosses.length);
    const candidates = edges.map((_, i) => i).sort((a, b) => priority[b] - priority[a]);
    function search(s: Bounds, depth: number, level: number): Status {
        const status = propagate(s);
        if (status !== "unknown" || !depth || !budget) return status;
        const {lo, hi} = s;
        for (let pos = 0; pos < candidates.length; pos++) {
            const i = candidates[pos];
            if (lo[i] === hi[i]) continue;
            const possible: Bounds[] = [];
            let solved = 0;
            for (let v = lo[i]; v <= hi[i]; v++) {
                if (!budget) return "unknown";
                budget--;
                usedDepth = Math.max(usedDepth, level + 1);
                const child = {lo: lo.slice(), hi: hi.slice()};
                child.lo[i] = child.hi[i] = v;
                const result = search(child, depth - 1, level + 1);
                if (result === "impossible") continue;
                if (result === "multiple" || (result === "unique" && ++solved >= 2)) return "multiple";
                possible.push(child);
            }
            if (!possible.length) return "impossible";
            // 全ての残存候補で共通する範囲だけを親に反映する。
            let changed = false;
            for (let j = 0; j < edges.length; j++) {
                const low = Math.min(...possible.map(p => p.lo[j]));
                const high = Math.max(...possible.map(p => p.hi[j]));
                const update = tighten(s, j, low, high, rc.rc1H03, [edges[i].a, edges[i].b]);
                if (update === "crossing") return "impossible";
                if (update) changed = true;
            }
            if (changed) {
                const after = propagate(s);
                if (after !== "unknown") return after;
                pos = -1;
            }
            // 深い探索では同じ分割の順列を重ねず、次の深さに進む。
            if (depth > 1 && !changed) break;
        }
        return "unknown";
    }
    let status: Status = "unknown";
    for (let d = 0; d <= maxDepth && budget && status === "unknown"; d++) {
        status = search(root, d, 0);
    }
    const result = status === "unique" ? rc.rc010 : status === "multiple" ? rc.rc093
        : status === "impossible" ? rc.rc9H0 : rc.rc091;
    return { result, changes: status === "impossible" && !probe ? [] : changes, usedDepth, edges, root, crossing, noLoop };
}

// 一段だけ先読みし、反対の選択が破綻した辺を一つ返す。白丸の次数は仮定しない。
function findWhiteTrial(nums: readonly Num[], allowZero: boolean, state: ReturnType<typeof solveWhite>,
    connectivity: boolean, previous?: TrialEdge, prioritize = true) {
    const {edges, root} = state;
    // 大盤面では本探索の予算を超える総当たりを避け、残りは通常の範囲探索に任せる。
    let budget = Math.min(20000, Math.floor(2000000 / Math.max(1, edges.length)));
    const candidates = edges.map(({a,b,dir}, index) => ({a,b,dir,index}))
        .filter(({index}) => root.lo[index] < root.hi[index]);
    for (const {candidate:{index,a,b,dir},explain} of orderTrials(nums,candidates,previous,prioritize)) {
        for (const draw of [false, true]) {
            if (!budget--) return;
            const probe = {index, draw};
            const test = solveWhite(nums, 0, allowZero, {probe, connectivity, noLoop:state.noLoop});
            if (test.result !== rc.rc9H0) continue;
            const assumption = draw ? rc.rc1T2S : rc.rc1T1S;
            const block = root.lo[index] ? hbc.logDraws.unchanged : hbc.logDraws.blocked[dir];
            const start = draw ? new ResultLog([a,b],[a],hbc.logDraws.plus1[dir],assumption)
                : new ResultLog([a,b],[a,b],block,assumption);
            start.reasons = explain?.();
            const {crossing} = test;
            const terminal = crossing?.terminal ?? rc.rc9H0;
            const conflict: Reason | undefined = crossing && {
                kind:"bridgeConflict",values:[terminal === rc.rc9H1],
                forced:[pair(edges[crossing.existing])],blocked:[pair(edges[crossing.required])],
            };
            const logs = test.changes.map(({edge,add,max,code,checked,reasons}) => {
                const {a,b,dir} = edge;
                if (crossing && edge === test.edges[crossing.required] && add && conflict) {
                    return new ResultLog(checked,[a],hbc.logDraws.unchanged,code).withReasons([conflict]);
                }
                const log = add ? new ResultLog(checked,[a],[hbc.byDirection(k => k === dir ? add : 0)],code)
                    : new ResultLog(checked,[a,b],max === 0 ? hbc.logDraws.blocked[dir] : hbc.logDraws.unchanged,max === 1 ? rc.rc1H05 : code);
                log.reasons = reasons;
                return log;
            });
            // 通常解答にも終端を残す。最後の必須辺の認識は採点し、矛盾行は採点しない。
            const history = [start,...logs];
            if (conflict) history.push(new ResultLog([],[],[],terminal).withReasons([conflict]));
            const branch = {...ResultLog.branch(draw ? BranchLabel.draw : BranchLabel.remain0,
                history, BranchOutcome.contradiction), terminal};
            const conclusion = draw ? new ResultLog([a,b],[a,b],block,root.lo[index] ? rc.rc1H06 : rc.rc1T29,[branch])
                : new ResultLog([a,b],[a],hbc.logDraws.plus1[dir],rc.rc1T19,[branch]);
            return {a,b,dir,draw,conclusion,probe,start,logs,crossing,changes:test.changes};
        }
    }
}

// 通常求解は採用した結論だけを使用し、難易度判定時だけ同じ仮定を再現する。
export function whiteTrial(nums: readonly Num[], allowZero: boolean, state: ReturnType<typeof solveWhite>,
    rate: boolean, connectivity: boolean, previous?: TrialEdge, prioritize = true) {
    const trial = findWhiteTrial(nums,allowZero,state,connectivity,previous,prioritize);
    if (!trial) return;
    const {a,b,dir,draw,conclusion,probe} = trial;
    const proof = rate ? explainWhiteTrial(nums,trial,accept =>
        solveWhite(nums,0,allowZero,{probe,connectivity,accept,noLoop:state.noLoop})) : undefined;
    return {a,b,dir,draw,conclusion,proof};
}
