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

function routeGraph(nums: readonly Num[], crossings = true) {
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
    if (crossings) indexCrossings(nums,edges);
    const links = edges.map(e => ({a:island[e.a], b:island[e.b]}));
    const adj = nums.map((): number[] => []);
    links.forEach(({a,b},i) => {
        if (a === b) return;
        adj[a].push(i);
        adj[b].push(i);
    });
    return {island,roots,edges,incident,links,adj};
}

export interface RouteFollow {
    from:number;
    to:number;
    step:number;
    goal:number;
    front:number[];
}

// 合流前に進入先を避けて到達できる範囲を除く。島IDは合流で変わるので数字IDで保持する。
export function routeDirections(nums:readonly Num[], from:number, to:number, step:number, reasons?:readonly Reason[]) {
    const {island,links,adj}=routeGraph(nums,false), budget=islandBudgets(nums);
    const known=reasons?.find(r=>r.kind==="routeGoal");
    const directions:RouteFollow[]=[];
    function walk(start:number, avoid:number) {
        const queue=[start], seen=new Set([start,avoid]);
        for (const r of queue) for (const i of adj[r]) {
            const next=links[i].a===r ? links[i].b : links[i].a;
            if (seen.has(next) || budget[next]<2) continue;
            seen.add(next);
            queue.push(next);
        }
        return queue;
    }
    for (const [a,b] of [[from,to],[to,from]]) {
        const source=island[a], entry=island[b];
        if (source===entry || budget[entry]<2 || (known && !known.blue?.includes(a))) continue;
        const back=new Set(walk(source,entry));
        const ahead=walk(entry,source).filter(r=>r!==entry && !back.has(r));
        // 既存の目標を差し替えない。最初の切断辺では進入先の奥にある最遠の島を選ぶ。
        const goal=known ? known.orange?.[0] : ahead.at(-1);
        if (goal===undefined || !ahead.includes(island[goal])) continue;
        directions.push({from:a,to:b,step,goal,front:island.flatMap((r,id)=>r===entry?[id]:[])});
    }
    return directions;
}

// 必須の島だけを対象にする。白丸の0本を許可する場合は呼ばない。
export function routeCapacity(nums: readonly Num[], chainEnds?: ReadonlySet<number>, extended = true, replayEdge?: Pair, continuation = true,
    follow?:RouteFollow) {
    const graph = routeGraph(nums);
    const {island,roots,edges,incident,links,adj} = graph;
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
    if (!follow && !replayEdge) for (const root of roots) {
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
    if (!follow && !replayEdge) for (const [i, edge] of edges.entries()) {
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
                // 使い切りの検査では、先頭の辺だけ2本予約することがある。
                const reserved = path[0] === t && path[1] === t ? 2 : Number(path.includes(t));
                available += Math.min(e.limit - reserved, left[e.a === k ? e.b : e.a]);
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

    if (follow) return extendRoutes(graph,budget,blocked,left,path,failure,conflict,follow);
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
            let depth = 0, merges = 0, multipleCrossings = false;
            function possible(r:number):boolean {
                if (r === target || path.length >= 4) return true;
                for (const i of adj[r]) {
                    const next = other(i,r);
                    if (!active(next)) terminals.add(next);
                }
                let alternatives = 0;
                for (const i of routes[r]) {
                    const next = other(i,r);
                    if (i === omit || seen.has(next)) continue;
                    if (--remaining < 0) return true;
                    const {a,b} = edges[i];
                    path.push(i);
                    seen.add(next);
                    left[a]--; left[b]--;
                    const priorReasons = reasons.length;
                    const failed = failure(omit);
                    const open = !failed && possible(next);
                    left[a]++; left[b]++;
                    seen.delete(next);
                    path.pop();
                    if (open) return true;
                    if (failed || reasons.length>priorReasons) alternatives++;
                    // 失敗点の直前まで同時に予約していた辺だけを深さに数える。
                    if (failed) {
                        depth = Math.max(depth,path.length);
                        for (const row of failed) {
                            if (row.kind === "capacity" && (row.blocked?.length ?? 0)>=2) multipleCrossings = true;
                            if (row.kind === "routeLimit") {
                                const crossed = incident[row.orange![0]].filter(t=>t!==omit &&
                                    (edges[i].crosses.includes(t) || path.some(j=>edges[j].crosses.includes(t))));
                                if (crossed.length>=2) multipleCrossings = true;
                            }
                        }
                        reasons.push(...failed);
                    }
                }
                // 同じ接頭経路を共有する分岐を、失敗した辺ごとに重複計上しない。
                if (alternatives>=2) merges++;
                return false;
            }
            if (possible(root) || !reasons.length) continue;
            if (terminals.size) reasons.unshift({kind:"terminalIslands",values:[true],orange:[...terminals].flatMap(members)});
            reasons.unshift({kind:"routeStart",values:[],blue:members(root),blocked:[pair(edges[omit])]});
            reasons.push({kind:"routeRequired",values:[depth,merges,multipleCrossings],forced:[pair(edges[omit])]});
            const checked = [...new Set(reasons.flatMap(r => [
                ...(r.blue ?? []), ...(r.orange ?? []), ...(r.candidates?.flat() ?? []), ...(r.blocked?.flat() ?? []),
            ]))];
            return {edge:edges[omit],checked,draw:true,extended:true,reasons};
        }
    }
    if (!replayEdge && continuation)
        return extendRoutes(graph,budget,blocked,left,path,failure,conflict);
}

// 既存の迂回路判定で決まらなかった場合だけ、必須の島間で経路の延伸を調べる。
// ここでの通過不可は目標に依存する。isEndSur や盤面の候補には書き戻さない。
function extendRoutes({island,roots,edges,links,adj}:ReturnType<typeof routeGraph>, budget:Int32Array,
    blocked:ReadonlyMap<number,unknown>[], left:number[], path:number[],
    failure:(omit:number)=>Reason[]|undefined, conflict:(a:number,b:number)=>Reason, follow?:RouteFollow) {
    // 奇数連鎖の通知には依存せず、残り本数だけで通過不能と分かる末端を除く。
    const core = roots.filter(r=>budget[r]>=2);
    if (core.length<2) return;
    const other = (i:number,r:number)=>links[i].a===r ? links[i].b : links[i].a;
    const graph = adj.map((row,r)=>budget[r]<2 ? [] : row.filter(i=>budget[other(i,r)]>=2));
    const gates = new Set<number>();
    const cuts = bridgeIndices(graph,links,core[0],gates);
    if (core.some(r=>!cuts.order[r])) return;
    const members = (r:number)=>island.flatMap((v,id)=>v===r ? [id] : []);
    const line = (i:number)=>pair(edges[i]);
    const clashes = (i:number,j:number)=>edges[i].crosses.includes(j) || blocked[i].has(j);
    // 判定の打ち切りでは確定しない。一本道に手数上限は設けない。
    let scans = 100000;
    function goal(start:Set<number>) {
        const queue = [...start];
        const known = new Set(start);
        for (const r of queue) for (const i of graph[r]) {
            const next = other(i,r);
            if (known.has(next)) continue;
            if (cuts.required.has(i) || gates.has(next)) return next;
            known.add(next);
            queue.push(next);
        }
        // 関節点のない領域でも、最遠の必須島には必ず届く。
        if (queue.length>start.size) return queue[queue.length-1];
    }

    // 目標側から「この入口を通って到達できる可能性」を逆伝播する。
    // 同じ島に別の入口から入る場合を区別し、予約済みの経路へは戻らない。
    function exits(front:Set<number>, visited:Set<number>, target:number, reasons:Reason[]) {
        const queue = [{r:target,out:-1}];
        const seen = new Set<number>(), exits = new Set<number>();
        const key = (i:number,to:number)=>i*2 + +(links[i].a===to);
        const spent = (i:number)=>left[edges[i].a]<1 || left[edges[i].b]<1;
        const incompatible = (i:number,out:number)=>path.find(j=>clashes(i,j)) ??
            (out>=0 && clashes(i,out) ? out : undefined);
        for (const {r,out} of queue) for (const i of graph[r]) {
            if (--scans<0) return;
            const from = other(i,r);
            if (i===out || seen.has(key(i,r)) || visited.has(from) && !front.has(from)) continue;
            if (spent(i) || incompatible(i,out)!==undefined) continue;
            seen.add(key(i,r));
            if (front.has(from)) exits.add(i);
            else queue.push({r:from,out:i});
        }

        // 逆探索中に見た全ての衝突を列挙せず、届かない出口側から説明する。
        const dead = [...front].map(r=>({r,entry:-1}));
        const walked = new Set<number>();
        for (const {r,entry} of dead) for (const i of graph[r]) {
            if (--scans<0) return;
            const next=other(i,r);
            if (i===entry || visited.has(next) || seen.has(key(i,next)) && entry<0) continue;
            const e=edges[i];
            if (spent(i)) {
                reasons.push({kind:"routeSpent",values:[],orange:[left[e.a]<1?e.a:e.b],blocked:[line(i)]});
                continue;
            }
            const prev=incompatible(i,entry);
            if (prev!==undefined) {
                reasons.push(conflict(prev,i));
                continue;
            }
            if (!walked.has(key(i,next))) {
                walked.add(key(i,next));
                dead.push({r:next,entry:i});
            }
        }
        return exits;
    }

    function reserve(i:number) {
        const {a,b}=edges[i];
        path.push(i);
        left[a]--; left[b]--;
    }
    function release() {
        const {a,b}=edges[path.pop()!];
        left[a]++; left[b]++;
    }

    // 使い切りを調べる場合は、予約した辺の両側をまとめて起点にする。
    // 予約辺そのものが接続経路になる場合も残し、延伸が一意の間だけ先に進む。
    function trace(start:Set<number>, hold=-1, count=0) {
        const target=follow ? island[follow.goal] : goal(start);
        if (target===undefined || start.has(target) || budget[target]<2) return;
        const reasons:Reason[]=[{kind:"routeGoal",values:[],blue:[...start].flatMap(members),orange:members(target)}];
        if (follow) reasons.unshift({kind:"routeSource",values:[follow.step],blue:[follow.from],orange:[follow.to],
            candidates:[[follow.from,follow.to]]});
        const visited=new Set(start);
        let front=start;
        if (count) reasons.push({kind:"routeHold",values:[count],candidates:[line(hold)]});
        for (let n=0;n<count;n++) reserve(hold);
        function result(i:number,draw:boolean) {
            const limit:0|1 = count===2 ? 1 : 0;
            reasons.push(draw ? {kind:"routeForward",values:[],forced:[line(i)]} :
                {kind:"routeCap",values:[limit],...(limit ? {candidates:[line(i)]} : {blocked:[line(i)]})});
            const checked=[...new Set(reasons.flatMap(r=>[...r.blue??[],...r.orange??[],
                ...r.candidates?.flat()??[],...r.blocked?.flat()??[],...r.forced?.flat()??[]]))];
            return {edge:edges[i],draw,limit,checked,reasons,continuation:true};
        }
        try {
            while (!front.has(target)) {
                const choices=exits(front,visited,target,reasons);
                if (!choices) return;
                let nextEdge=-1;
                for (const i of choices) {
                    reserve(i);
                    const failed=failure(-1);
                    release();
                    if (failed) reasons.push(...failed);
                    else if (nextEdge>=0) return; // 分岐の先の共通部分は調べない
                    else nextEdge=i;
                }
                const rejected=[...front].flatMap(r=>adj[r].filter(i=>!visited.has(other(i,r)) && i!==nextEdge));
                if (rejected.length) reasons.push({kind:"routeDead",values:[],blocked:rejected.map(line)});
                if (nextEdge<0) return count ? result(hold,false) : undefined;
                if (!count) return result(nextEdge,true);
                const link=links[nextEdge], next=front.has(link.a) ? link.b : link.a;
                reserve(nextEdge);
                reasons.push({kind:"routeReserve",values:[],candidates:[line(nextEdge)]});
                visited.add(next);
                front=new Set([next]);
            }
        } finally {
            while (path.length) release();
        }
    }

    // 引き継ぎは進入先の島に接する辺だけ。同じ目標への到達可能性は現在盤面で再検査する。
    if (follow) {
        const entry=island[follow.to];
        if (entry!==island[follow.from] || entry===island[follow.goal] || budget[entry]<2) return;
    }
    const front = follow && new Set(follow.front);
    const touches = (e:Candidate) => !front || front.has(e.a) || front.has(e.b);
    for (const r of core) {
        if (follow && r!==island[follow.to]) continue;
        if (scans<0) return;
        if (graph[r].length<2) continue;
        const move=trace(new Set([r]));
        if (move && touches(move.edge)) return move;
    }
    for (const [i,e] of edges.entries()) {
        if (!touches(e)) continue;
        const start=new Set([links[i].a,links[i].b].filter(r=>budget[r]>=2));
        if (!start.size) continue;
        for (let n=1;n<=e.limit;n++) {
            if (scans<0) return;
            if (left[e.a]!==n && left[e.b]!==n) continue;
            const move=trace(start,i,n);
            if (move) return move;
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
