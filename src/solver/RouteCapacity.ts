import { pair, type Pair, type Reason } from "./Reason";
import { Direction } from "../common/Types";
import { bridgeIndices, islandBudgets } from "./CutEdges";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";
import { indexCrossings, type Edge } from "./SpanningTree";

type Candidate = Edge & { limit: number };

// 2位置に各1本を使った後、数字kを満たせるかを上界だけで調べる。
// 同じ島内の追加橋や2本目も、数字を満たす候補には含める。
function conflicts(nums: readonly Num[], edges: Candidate[], incident: number[][]) {
    const blocked = edges.map(() => new Map<number, {k:number; need:number; available:number}>());
    const left = nums.map(n => n.getRemainSelf());
    const cost = (e: Edge, id: number) => +(e.a === id || e.b === id);
    function shortage(k: number, i: number, j: number) {
        const x = edges[i], y = edges[j];
        const rest = (id: number) => left[id] - cost(x,id) - cost(y,id);
        const need = rest(k);
        let available = 0;
        if (need < 0) return {k,need,available};
        for (const t of incident[k]) {
            if (x.crosses.includes(t) || y.crosses.includes(t)) continue;
            const e = edges[t];
            available += Math.min(e.limit - +(t === i || t === j), rest(e.a === k ? e.b : e.a));
            if (available >= need) return;
        }
        if (available < need) return {k,need,available};
    }
    for (const [k, ends] of incident.entries()) {
        if (!ends.length || nums[k].isWhite()) continue;
        // kの候補を横切る辺と、候補の端点を消費する辺だけが影響する。
        const related = new Set(ends);
        for (const t of ends) {
            const e = edges[t];
            for (const i of e.crosses) related.add(i);
            for (const i of incident[e.a === k ? e.b : e.a]) related.add(i);
        }
        for (const i of related) for (const j of related) {
            if (i >= j || blocked[i].has(j) || edges[i].crosses.includes(j)) continue;
            const failure = shortage(k,i,j);
            if (failure) {
                blocked[i].set(j,failure);
                blocked[j].set(i,failure);
            }
        }
    }
    return blocked;
}

function routeGraph(nums: readonly Num[]) {
    const island = nums.map(n => n.getParentIslandId());
    const roots = [...new Set(island)];
    const edges: Candidate[] = [];
    const incident = nums.map((): number[] => []);
    for (const n of nums) {
        const a = n.getId();
        for (const dir of [Direction.right, Direction.down] as const) {
            const b = n.getSurNumId()[dir];
            if (b === hbc.noNumId) continue;
            const limit = Math.min(n.getRemainSelf(), nums[b].getRemainSelf(),
                n.getRemain4way()[dir], nums[b].getRemain4way()[hbc.opposite[dir]]);
            if (limit <= 0) continue;
            incident[a].push(edges.length);
            incident[b].push(edges.length);
            edges.push({a,b,dir,limit,crosses:[]});
        }
    }
    indexCrossings(nums,edges);
    const links = edges.map(e => ({a:island[e.a], b:island[e.b]}));
    const adj = nums.map((): number[] => []);
    links.forEach(({a,b},i) => {
        if (a === b) return;
        adj[a].push(i);
        adj[b].push(i);
    });
    return {island,roots,edges,incident,links,adj};
}

// 必須の島だけを対象にする。白丸の0本を許可する場合は呼ばない。
export function routeCapacity(nums: readonly Num[], chainEnds?: ReadonlySet<number>, extended = true, replayEdge?: Pair) {
    const {island,roots,edges,incident,links,adj} = routeGraph(nums);
    if (roots.length < 2) return;
    const blocked = conflicts(nums,edges,incident);
    const initial = bridgeIndices(adj,links,roots[0]);
    if (roots.some(a => !initial.order[a])) return;
    const ids = (i: number) => [edges[i].a,edges[i].b];

    function conflict(i:number,j:number): Reason {
        const candidates = [pair(edges[i]),pair(edges[j])];
        const fail = blocked[i].get(j);
        if (!fail) return {kind:"conflict", values:[], candidates:[candidates[0]], blocked:[candidates[1]]};
        const {k,need,available} = fail;
        return {kind:"capacity", values:[need,available], orange:[k], candidates,
            blocked:incident[k].filter(t => edges[i].crosses.includes(t) || edges[j].crosses.includes(t)).map(t => pair(edges[t]))};
    }

    // 出口が2つで同時使用できない島は通り道にならない。
    // この島を除いたとき初めて切断辺になる位置を確定する。
    if (!replayEdge) for (const root of roots) {
        if (adj[root].length !== 2) continue;
        const [i,j] = adj[root], witness = blocked[i].get(j);
        if (witness === undefined) continue;
        const rest = adj.map(row => row.filter(t => t !== i && t !== j));
        const { required } = bridgeIndices(rest,links);
        for (const t of required) {
            if (initial.required.has(t)) continue;
            const checked = [...new Set([...ids(i),...ids(j),witness.k,...ids(t)])];
            const reasons: Reason[] = [
                {kind:"passage", values:[], blue:nums.filter(n => island[n.getId()] === root).map(n => n.getId()),
                    candidates:[pair(edges[i]),pair(edges[j])]},
                conflict(i,j),
                {kind:"detour", values:[], blocked:[pair(edges[i]),pair(edges[j])], forced:[pair(edges[t])]},
            ];
            return {edge:edges[t], checked, draw:true, reasons};
        }
    }

    // iを使うなら交差辺と本数不足を起こす相手を同時に除ける。
    // それでも全島に届くことが必要。実盤面の変更や仮定内の再求解は行わない。
    if (!replayEdge) for (const [i, edge] of edges.entries()) {
        if (!blocked[i].size && !edge.crosses.length) continue;
        const seen = new Set([roots[0]]);
        const checked = new Set(ids(i));
        for (const a of seen) {
            for (const j of adj[a]) {
                const link = links[j], b = link.a === a ? link.b : link.a;
                if (blocked[i].has(j) || edge.crosses.includes(j)) continue;
                seen.add(b);
            }
        }
        if (seen.size === roots.length) continue;
        const reasons: Reason[] = [{kind:"trying", values:[], candidates:[pair(edge)]}];
        links.forEach(({a,b},j) => {
            if (seen.has(a) === seen.has(b)) return;
            for (const id of ids(j)) checked.add(id);
            const witness = blocked[i].get(j);
            if (witness !== undefined) checked.add(witness.k);
            reasons.push(conflict(i,j));
        });
        const group = (reachable:boolean) => nums.filter(n => seen.has(island[n.getId()]) === reachable).map(n => n.getId());
        reasons.push({kind:"split", values:[seen.size,roots.length], blue:group(true), orange:group(false)},
            {kind:"result", values:[0,0], blocked:[pair(edge)]});
        return {edge,checked:[...checked],draw:false,reasons};
    }

    if (!extended) return;

    // 通過可能な島同士では、どの2島間にも末端を通らない単純路が必要。
    // 出口を一つ除き、その先の島までの迂回路がすべて破綻するかを調べる。
    const budget = islandBudgets(nums);
    const active = (r:number) => budget[r] >= 2 && !chainEnds?.has(r);
    const other = (i:number,r:number) => links[i].a === r ? links[i].b : links[i].a;
    const routes = adj.map((row,r) => active(r) ? row.filter(i => active(other(i,r))) : []);
    const left = nums.map(n => n.getRemainSelf());
    const path:number[] = [];
    const members = (r:number) => nums.flatMap((_,i) => island[i] === r ? [i] : []);

    // 経路の各辺に1本ずつ予約。末端も数字を満たす候補には残す。
    function failure(omit:number): Reason[] | undefined {
        const last = path[path.length-1];
        for (const i of path) {
            if (edges[i].crosses.includes(last) || blocked[i].has(last)) return [conflict(i,last)];
        }
        for (let k=0; k<nums.length; k++) {
            if (nums[k].isWhite()) continue;
            const need = left[k];
            if (need === 0) continue;
            let available = 0;
            for (const t of incident[k]) {
                if (t === omit || path.some(i => edges[i].crosses.includes(t) || blocked[i].has(t))) continue;
                const e = edges[t];
                available += Math.min(e.limit - (path.includes(t) ? 1 : 0), left[e.a === k ? e.b : e.a]);
                if (available >= need) break;
            }
            if (need < 0 || available < need) {
                const reasons:Reason[] = [];
                const excluded = incident[k].filter(t => {
                    if (t === omit || path.some(i => edges[i].crosses.includes(t))) return true;
                    const i = path.find(j => blocked[j].has(t));
                    if (i === undefined) return false;
                    reasons.push(conflict(i,t));
                    return true;
                });
                reasons.push({kind:"routeLimit",values:[need,available],orange:[k],
                    candidates:path.map(i => pair(edges[i])),blocked:excluded.map(i => pair(edges[i]))});
                return reasons;
            }
        }
    }

    for (const root of roots) {
        if (routes[root].length !== 2) continue;
        for (const omit of routes[root]) {
            // 連鎖を外すと別の手が先に見つかる場合も、元の辺を両側から検査する。
            if (replayEdge && (edges[omit].a !== replayEdge[0] || edges[omit].b !== replayEdge[1])) continue;
            const target = other(omit,root);
            const seen = new Set([root]);
            const terminals = new Set<number>();
            const reasons:Reason[] = [];
            // 打ち切りは「通れるかもしれない」。経路数の多い盤面での過剰な探索を避ける。
            let remaining = 32;
            function possible(r:number):boolean {
                if (r === target || path.length >= 4) return true;
                for (const i of adj[r]) {
                    const next = other(i,r);
                    if (!active(next)) terminals.add(next);
                }
                for (const i of routes[r]) {
                    const next = other(i,r);
                    if (i === omit || seen.has(next)) continue;
                    if (--remaining < 0) return true;
                    const {a,b} = edges[i];
                    path.push(i);
                    seen.add(next);
                    left[a]--; left[b]--;
                    const failed = failure(omit);
                    const open = !failed && possible(next);
                    left[a]++; left[b]++;
                    seen.delete(next);
                    path.pop();
                    if (open) return true;
                    if (failed) reasons.push(...failed);
                }
                return false;
            }
            if (possible(root) || !reasons.length) continue;
            if (terminals.size) reasons.unshift({kind:"terminalIslands",values:[true],orange:[...terminals].flatMap(members)});
            reasons.unshift({kind:"routeStart",values:[],blue:members(root),blocked:[pair(edges[omit])]});
            reasons.push({kind:"routeRequired",values:[],forced:[pair(edges[omit])]});
            const checked = [...new Set(reasons.flatMap(r => [
                ...(r.blue ?? []), ...(r.orange ?? []), ...(r.candidates?.flat() ?? []), ...(r.blocked?.flat() ?? []),
            ]))];
            return {edge:edges[omit],checked,draw:true,extended:true,reasons};
        }
    }
}

// 全て②なら解は単一ループ。確定経路を縮約した各頂点を除いても残りは連結。
// 残り2本・候補3方向の数字で、2方向を併用すると関節点が生じるなら第3方向が必須。
export function loopCapacity(nums: readonly Num[]) {
    if (nums.length < 3 || !nums.every(n => n.getOriginalNumber() === 2)) return;
    const {island,roots,edges,incident,links,adj} = routeGraph(nums);
    if (roots.length < 3) return;
    const paths = nums.map((): number[] => []);
    island.forEach((r,k) => paths[r].push(k));
    if (!paths.some(p => p.length > 1)) return;
    for (const [k, options] of incident.entries()) {
        if (options.length !== 3 || nums[k].getRemainSelf() !== 2) continue;
        for (const omit of options) {
            const used = options.filter(i => i !== omit);
            const closed = new Map<number,{by:number; full?:number}>();
            for (const i of used) {
                const e = edges[i], end = e.a === k ? e.b : e.a;
                for (const j of e.crosses) closed.set(j,{by:i});
                if (nums[end].getRemainSelf() === 1)
                    for (const j of incident[end]) if (j !== i) closed.set(j,{by:i,full:end});
            }
            const graph = adj.map(row => row.filter(i => i !== omit && !closed.has(i)));
            const cuts = new Set<number>();
            const {order} = bridgeIndices(graph,links,roots[0],cuts);
            if (roots.some(r => !order[r])) continue;
            // 単独の数字ではなく、実際に橋でつながった経路を根拠とする。
            const path = roots.find(r => cuts.has(r) && paths[r].length > 1);
            if (path === undefined) continue;
            const seen = new Set([island[k]]);
            for (const r of seen) for (const i of graph[r]) {
                const {a,b} = links[i], next = a === r ? b : a;
                if (next !== path) seen.add(next);
            }
            const blue = nums.flatMap((_,i) => seen.has(island[i]) ? [i] : []);
            const orange = nums.flatMap((_,i) => island[i] !== path && !seen.has(island[i]) ? [i] : []);
            const exits = links.flatMap(({a,b},i) => a !== path && b !== path && seen.has(a) !== seen.has(b) ? [i] : []);
            if (!exits.length) continue;
            const reasons: Reason[] = [
                {kind:"loopPath",values:[],blue:paths[path]},
                {kind:"loopExits",values:[exits.length],blue,orange,candidates:exits.map(i => pair(edges[i]))},
            ];
            for (const j of exits) {
                if (j === omit) {
                    reasons.push({kind:"loopOmit",values:[],blue:[k],candidates:used.map(i => pair(edges[i])),blocked:[pair(edges[j])]});
                    continue;
                }
                const {by,full} = closed.get(j)!;
                const marks = {candidates:[pair(edges[by])],blocked:[pair(edges[j])]};
                reasons.push(full === undefined ? {kind:"conflict",values:[],...marks}
                    : {kind:"loopFull",values:[],orange:[full],...marks});
            }
            reasons.push({kind:"loopRequired",values:[],blue:[k],candidates:used.map(i => pair(edges[i])),forced:[pair(edges[omit])]});
            return {edge:edges[omit],checked:nums.map(n => n.getId()),reasons};
        }
    }
}
