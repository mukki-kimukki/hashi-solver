import type { Pair, Reason } from "./Reason";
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
export function cutEdges(nums: readonly Num[], mode: CutMode = "extended", allowZero = false, chainEnds?: ReadonlySet<number>): Candidate[] {
    return findCuts(nums, mode, allowZero, chainEnds).cuts;
}

// 白丸の残りは無制限。通過可能性には別の島へ追加できる本数の上界を使う。
export function externalCapacity(nums: readonly Num[], n: Num) {
    return n.getSurNumId().reduce((sum, id, dir) => {
        if (id === hbc.noNumId || nums[id].getParentIslandId() === n.getParentIslandId()) return sum;
        return sum + Math.min(n.getRemain4way()[dir], nums[id].getRemain4way()[hbc.opposite[dir]], nums[id].getRemainSelf());
    }, 0);
}

export function islandBudgets(nums: readonly Num[], basic = false) {
    const budget = new Int32Array(nums.length);
    for (const n of nums) {
        if (basic && n.getOriginalNumber() === 1) continue;
        budget[n.getParentIslandId()] += n.isWhite() ? externalCapacity(nums, n) : n.getRemainSelf();
    }
    return budget;
}

function candidateGraph(nums: readonly Num[], mode: CutMode | "all", chainEnds?: ReadonlySet<number>) {
    const budget = islandBudgets(nums, mode === "basic");
    // 連鎖外から通過可能な島に出られない場合も、拡張切断辺の経路から外す。
    if (mode === "extended" && chainEnds) for (const id of chainEnds) budget[id] = 1;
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

// 島を除いた各連結成分は、少なくとも一つの出口で島につながる必要がある。
// 出口が何辺あっても、根元が残り1本の2数字だけなら、その間で使い切れない。
export function* exitPairs(nums: readonly Num[], allowZero = false) {
    const islands = new Set<number>();
    for (const n of nums) {
        if (n.getRemainSelf() !== 1) continue;
        for (const dir of [Direction.right, Direction.down]) {
            const other = nums[n.getSurNumId()[dir]];
            if (other?.getRemainSelf() === 1 && other.getParentIslandId() === n.getParentIslandId()
                && edge(nums, n.getId(), dir).limit) islands.add(n.getParentIslandId());
        }
    }
    if (!islands.size) return;
    // ①は領域間の通路にはならない。任意の白丸は経路として残す。
    const {adj, edges} = candidateGraph(nums, "basic");
    const required = new Set(nums.filter(n => !allowZero || !n.isWhite() || n.getHands4way().some(Boolean))
        .map(n => n.getParentIslandId()));
    for (const island of islands) {
        const seen = new Set([island]);
        for (const i of adj[island]) {
            const e = edges[i];
            const start = e.a === island ? e.b : e.a;
            if (seen.has(start)) continue;
            const region = new Set([start]);
            const roots = new Set<number>(), exits = new Set<number>();
            let needed = false;
            for (const id of region) {
                seen.add(id);
                if (required.has(id)) needed = true;
                for (const j of adj[id]) {
                    const link = edges[j];
                    const next = link.a === id ? link.b : link.a;
                    if (next !== island) region.add(next);
                    else {
                        roots.add(link.a === island ? link.from : link.to);
                        exits.add(link.a === island ? link.to : link.from);
                    }
                }
            }
            if (!needed || roots.size !== 2) continue;
            const [from, to] = [...roots].sort((a,b) => a-b);
            if (nums[from].getRemainSelf() !== 1 || nums[to].getRemainSelf() !== 1) continue;
            const dir = Directions.find(d => nums[from].getSurNumId()[d] === to);
            if (dir === undefined || !edge(nums,from,dir).limit) continue;
            const outlets: Pair[] = [];
            for (const j of adj[island]) {
                const link = edges[j];
                if (region.has(link.a) || region.has(link.b)) outlets.push([link.from,link.to]);
            }
            const blue = nums.filter(n => region.has(n.getParentIslandId())).map(n => n.getId());
            const reasons: Reason[] = [
                {kind:"roots", values:[], blue, orange:[from,to], candidates:outlets},
                {kind:"result", values:[0,0], blocked:[[from,to]]},
            ];
            yield {from, to, dir, checked:[from,to,...exits], reasons};
        }
    }
}

// 入口が残り1本なら、この数字を通って二つの島をつなぐことはできない。
// 確定橋は島への縮約で残す。入口の未確定辺だけを外して、内部の連結を調べる。
export function singleGate(nums: readonly Num[], allowZero = false) {
    if (allowZero && nums.some(n => n.isWhite() && !n.getHands4way().some(Boolean))) return;
    const gates = nums.filter(n => !n.isWhite() && n.getRemainSelf() === 1 &&
        n.getRemain4way().filter(Boolean).length >= 2);
    if (!gates.length) return;
    const {adj,edges} = candidateGraph(nums,"all");
    for (const gate of gates) {
        const id = gate.getId(), outside = gate.getParentIslandId();
        const incident = adj[outside].filter(i => edges[i].from === id || edges[i].to === id);
        const inner = (i:number) => edges[i].a === outside ? edges[i].b : edges[i].a;
        if (new Set(incident.map(inner)).size < 2) continue;
        const graph = adj.map(list => list.filter(i => !incident.includes(i)));
        // 入口の他の候補が外側に戻る場合、その候補は領域の出口に数えない。
        const exterior = new Set([outside]);
        for (const a of exterior) for (const j of graph[a]) {
            const e = edges[j];
            exterior.add(e.a === a ? e.b : e.a);
        }
        const ports = incident.filter(i => !exterior.has(inner(i)));
        if (new Set(ports.map(inner)).size < 2) continue;
        const start = inner(ports[0]);
        const {order,required} = bridgeIndices(graph,edges,start);
        // 別の出口がある場合と、1本では全領域に届かない場合からは推論しない。
        if (order[outside] || ports.some(i => !order[inner(i)])) continue;
        const region = nums.filter(n => order[n.getParentIslandId()]).map(n => n.getId());
        const outlets: Pair[] = ports.map(i => [edges[i].from,edges[i].to]);
        const reasons: Reason[] = [
            {kind:"singleGate", values:[], blue:region, orange:[id], candidates:outlets},
        ];
        const checked = [id,...region];
        const cut = edges.find((_,i) => required.has(i));
        if (cut) {
            const {from,to,dir} = cut;
            reasons.push({kind:"insideCut",values:[],forced:[[from,to]]});
            return {from,to,dir,checked,reasons,draw:true,max:0};
        }

        // 各島は少なくとも1本を別の内部島に渡す必要がある。
        // その接続候補の根元を全て使い切る辺だけを制限する。
        for (const island of new Set(ports.map(inner))) {
            const links = graph[island].map(i => edges[i]);
            const roots = [...new Set(links.map(e => e.a === island ? e.from : e.to))];
            if (!roots.length || roots.length > 2 || roots.some(r => nums[r].isWhite())) continue;
            const from = roots[0], n = nums[from];
            for (const dir of Directions) {
                const to = n.getSurNumId()[dir];
                if (to === hbc.noNumId || (to !== id && nums[to].getParentIslandId() !== island)) continue;
                if (roots.length === 2 && roots[1] !== to) continue;
                const use = Math.max(...roots.map(r => nums[r].getRemainSelf()));
                if (use < 1 || edge(nums,from,dir).limit < use) continue;
                const max = use - 1;
                reasons.push({kind:"reserveInside",values:[],orange:roots,
                    blue:region.filter(r => nums[r].getParentIslandId() === island),
                    candidates:links.map(e => [e.from,e.to])});
                reasons.push(max ? {kind:"result",values:[0,max],candidates:[[from,to]]}
                    : {kind:"result",values:[0,0],blocked:[[from,to]]});
                return {from,to,dir,checked,reasons,draw:false,max};
            }
        }
    }
}

function findCuts(nums: readonly Num[], mode: CutMode, allowZero: boolean, chainEnds?: ReadonlySet<number>) {
    const { adj, edges, budget, minimum } = candidateGraph(nums, mode, chainEnds);
    const graph = { ...graphCuts(adj, edges, budget, minimum), adj, budget, minimum };
    if (!allowZero) return graph;
    // 未使用の白丸は経路に含めるが、それだけの枝を接続する必要はない。
    const required = new Set(nums.filter(n => !n.isWhite() || n.getHands4way().some(Boolean))
        .map(n => n.getParentIslandId()).filter(id => budget[id] >= minimum));
    graph.cuts = graph.cuts.filter(cut => {
        const side = new Set([cut.a]);
        for (const id of side) {
            for (const i of adj[id]) {
                const e = edges[i];
                if (e !== cut) side.add(e.a === id ? e.b : e.a);
            }
        }
        return [...required].some(id => side.has(id)) && [...required].some(id => !side.has(id));
    });
    return graph;
}

// 最初に採用する切断辺の両側を、判定に使った候補だけで塗り分ける。
export function firstCut(nums: readonly Num[], mode: CutMode, allowZero = false, ends?:ReadonlySet<number>) {
    const {cuts,edges,adj,budget,minimum} = findCuts(nums,mode,allowZero,ends);
    const cut = cuts[0];
    if (!cut) return;
    const side = new Set([cut.a]);
    for (const a of side) for (const i of adj[a]) {
        const e = edges[i];
        if (e !== cut) side.add(e.a === a ? e.b : e.a);
    }
    const blue:number[] = [], orange:number[] = [], excluded:number[] = [];
    for (const n of nums) {
        const a = n.getParentIslandId();
        if (budget[a] < minimum) {
            if (mode === "extended" || n.getOriginalNumber() === 1) excluded.push(n.getId());
        } else (side.has(a) ? blue : orange).push(n.getId());
    }
    const reasons:Reason[] = [];
    if (excluded.length) reasons.push({kind:"terminalIslands",values:[mode === "extended"],orange:excluded});
    reasons.push({kind:"partition",values:[],blue,orange,candidates:[[cut.from,cut.to]]},
        {kind:"add",values:[1],forced:[[cut.from,cut.to]]});
    return {...cut,reasons};
}

function graphCuts(adj: number[][], edges: Candidate[], budget: Int32Array, minimum: number) {
    const start = budget.findIndex(n => n >= minimum);
    if (start < 0) return { cuts: [], edges: [] };
    const { order, required } = bridgeIndices(adj, edges, start);
    // 既に分断した盤面から橋を確定しない。結果は数字ID順、右→下。
    if (budget.some((n, i) => n >= minimum && !order[i])) return { cuts: [], edges: [] };
    return { cuts: edges.filter((_, i) => required.has(i)), edges };
}

export function bridgeIndices(adj: number[][], edges: readonly {a: number; b: number}[], start?: number, articulation?: Set<number>) {
    // 反復DFS。親へ戻る辺も、親に入った辺と別の候補なら迂回路になる。
    const order = new Int32Array(adj.length), low = new Int32Array(adj.length);
    const required = new Set<number>();
    let time = 0, treeEdges = 0;
    // 起点を省略した場合は非連結なグラフの全成分を調べる。
    const end = start === undefined ? adj.length : start + 1;
    for (let root = start ?? 0; root < end; root++) {
        if (order[root]) continue;
        let children = 0;
        const stack = [{ id: root, parentEdge: -1, next: 0 }];
        order[root] = low[root] = ++time;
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
                    if (id === root) children++;
                    treeEdges++;
                    stack.push({ id: next, parentEdge: index, next: 0 });
                }
            } else {
                stack.pop();
                if (!stack.length) break;
                const parent = stack[stack.length - 1].id;
                if (low[id] > order[parent]) required.add(parentEdge);
                // 根は子が複数ある場合のみ。それ以外は子から祖先へ戻れない場合。
                if (articulation && (parent === root ? children > 1 : low[id] >= order[parent]))
                    articulation.add(parent);
                low[parent] = Math.min(low[parent], low[id]);
            }
        }
    }
    return { order, required, treeEdges };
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

// 基本グラフから近い末端島を順に除いたとき、対象辺の代替経路が消える最小半径。
// 対象辺の両端を起点としたヒント間距離は呼び出し側で求める。
export function terminalRadius(nums:readonly Num[], from:number, to:number, distances:readonly number[],
    chainEnds?:ReadonlySet<number>) {
    const {adj,edges} = candidateGraph(nums,"basic");
    const budget = islandBudgets(nums);
    const start = nums[from].getParentIslandId(), goal = nums[to].getParentIslandId();
    const radius = nums.map(()=>Infinity);
    for (const {a,b,from:i,to:j} of edges) {
        if (budget[a]<2 || chainEnds?.has(a)) radius[a] = Math.min(radius[a],distances[i]);
        if (budget[b]<2 || chainEnds?.has(b)) radius[b] = Math.min(radius[b],distances[j]);
    }
    function connected(limit:number) {
        const seen = new Set([start]);
        for (const id of seen) for (const i of adj[id]) {
            const e = edges[i];
            if (e.from===from && e.to===to) continue;
            const next = e.a===id ? e.b : e.a;
            if (radius[next]<=limit) continue;
            if (next===goal) return true;
            seen.add(next);
        }
        return false;
    }
    let lo=0, hi=nums.length;
    while (lo<hi) {
        const mid=Math.floor((lo+hi)/2);
        if (connected(mid)) lo=mid+1;
        else hi=mid;
    }
    return lo;
}

// 切断辺以外を縮約した木で、葉に接する辺を距離1とする。
export function firstCutDistance(nums: readonly Num[], mode: CutMode, allowZero = false, chainEnds?: ReadonlySet<number>): number {
    const { cuts, edges } = findCuts(nums, mode, allowZero, chainEnds);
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

/** 両端が同じ本数で行き止まりになり、使い切ると外に数字が残る辺。 */
export function* deadEndPairs(nums: readonly Num[], singles = true) {
    for (const a of nums) {
        const count = a.getRemainSelf();
        if (count !== 2 && !(singles && count === 1)) continue;
        const from = a.getId();
        for (const dir of Directions) {
            const to = a.getSurNumId()[dir];
            if (to <= from || a.getRemain4way()[dir] < count || !a.getIsEndSur()[dir][count]) continue;
            const b = nums[to], back = hbc.opposite[dir];
            if (b.getRemainSelf() !== count || b.getRemain4way()[back] < count || !b.getIsEndSur()[back][count]) continue;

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
            if (reached.size < nums.length) yield { from, to, dir, limit: count - 1 };
        }
    }
}

/** 入口を一方向から使い切ると、その奥から外へ抜けられない領域を探す。 */
export function cutEnds(nums: readonly Num[], chainEnds?: ReadonlySet<number>) {
    // 別の島に入る橋で最後の1本を使う場合、そこから先へは抜けられない。
    // 同じ島の中では既存橋を通れるため、個々の数字の残りだけでは止めない。
    const members = new Map<number, number[]>();
    const budget = islandBudgets(nums);
    for (const n of nums) {
        const island = n.getParentIslandId();
        if (!members.has(island)) members.set(island, []);
        members.get(island)!.push(n.getId());
    }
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
            // 既存橋は入口を使い切った後も残る。白丸を背にした2本目は別に調べる。
            if (gate.getHands4way()[dir]) {
                rear.add(from);
                continue;
            }
            const n = nums[from];
            if (gate.getRemain4way()[dir] < count || n.getRemainSelf() < count ||
                n.getRemain4way()[back] < count || n.getIsEndSur()[back][count]) continue;
            candidates.push({ id: from, dir: back });
        }
        // 入口の確定橋の先だけを調べる。別の島を通る経路が残れば従来の探索へ戻す。
        const localEnd = (seeds: number[], targets: typeof candidates) => {
            const core = new Set(seeds);
            for (const v of core) {
                const n = nums[v];
                for (const dir of Directions) {
                    const to = n.getSurNumId()[dir];
                    if (to !== id && n.getHands4way()[dir]) core.add(to);
                }
            }
            const checked = new Set([id,...core]);
            for (const v of core) {
                for (const to of adj[v]) {
                    if (to === id || core.has(to)) continue;
                    const island = nums[to].getParentIslandId();
                    if (island === gate.getParentIslandId() || (budget[island] > 1 && !chainEnds?.has(island))) return;
                    for (const member of members.get(island)!) checked.add(member);
                }
            }
            // 引き元の所属島を含めて全体がつながる最後の橋は除外する。
            const valid = targets.filter(t => !checked.has(t.id) && nums.some(other =>
                other.getParentIslandId() !== nums[t.id].getParentIslandId() &&
                other.getParentIslandId() !== gate.getParentIslandId() && !checked.has(other.getId())));
            if (valid.length) return {count, targets:valid, checked:[...checked]};
        };
        // 既存橋を介した通知は、反対側が白丸だけで、その先がすべて末端の場合に限る。
        if (count === 1 && rear.size === 2) {
            const white = [...rear].find(v => nums[v].isWhite());
            const from = [...rear].find(v => !nums[v].isWhite());
            if (white !== undefined && from !== undefined && nums[white].getHands4way().filter(Boolean).length === 1) {
                const dir = Directions.find(d => nums[from].getSurNumId()[d] === id)!;
                if (edge(nums,from,dir).limit && !nums[from].getIsEndSur()[dir][1]) {
                    const end = localEnd([white],[{id:from,dir}]);
                    if (end) return end;
                }
            }
        }
        if (!rear.size || !candidates.length) continue;
        const local = localEnd([...rear],candidates);
        if (local) return local;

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
        const targets = candidates.filter(t => !rear.has(t.id) &&
            members.get(nums[t.id].getParentIslandId())!.length + 1 + rear.size < nums.length);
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

interface AllocationGraph {
    edges: Candidate[];
    adj: number[][];
    links: ReturnType<typeof edge>[];
    canFill: boolean[];
}

// 境界の2辺だけ本数を固定する。既存の島は分割せず、使い切った数字から
// 出る未確定辺だけを除く。同じ島の別の数字を経由できる配分は残す。
function cutAllocations(nums: readonly Num[], graph: AllocationGraph,
    count: number, i: number, j: number, odd: number) {
    const {edges,adj} = graph;
    const a = edges[i], b = edges[j];
    const maxA = graph.links[i].limit, maxB = graph.links[j].limit;
    // 両端に必ず余裕があり、根元を共有しなければ、使い切りによる分断は起こらない。
    if (!graph.canFill[i] && !graph.canFill[j] && a.from !== b.from && a.from !== b.to &&
        a.to !== b.from && a.to !== b.to) return;
    const ids = [...new Set([a.from,a.to,b.from,b.to])];
    const rejected: Reason[] = [];
    const pairs: Pair[] = [[a.from,a.to],[b.from,b.to]];
    let loA = 3, loB = 3, hiA = -1, hiB = -1;
    for (let x = 0; x <= maxA; x++) for (let y = 0; y <= maxB; y++) {
        if ((!x && !y) || (x+y)%2 !== odd) continue;
        const full: number[] = [], over: number[] = [];
        for (const id of ids) {
            const used = (a.from === id || a.to === id ? x : 0) + (b.from === id || b.to === id ? y : 0);
            const remain = nums[id].getRemainSelf();
            if (used > remain) over.push(id);
            else if (used === remain) full.push(id);
        }
        if (over.length) {
            rejected.push({kind:"cutOver",values:[x,y],orange:over,candidates:pairs});
            continue;
        }
        if (full.length) {
            const seen = new Set([a.a]);
            for (const id of seen) for (const k of adj[id]) {
                const e = edges[k];
                if (k === i ? !x : k === j ? !y : full.includes(e.from) || full.includes(e.to)) continue;
                seen.add(e.a === id ? e.b : e.a);
            }
            if (seen.size !== count) {
                rejected.push({kind:"cutClosed",values:[x,y],orange:full,
                    blue:nums.filter(n => !seen.has(n.getParentIslandId())).map(n => n.getId()),
                    forced:pairs.filter((_,k) => k ? y : x),blocked:pairs.filter((_,k) => k ? !y : !x)});
                continue;
            }
        }
        loA = Math.min(loA,x); hiA = Math.max(hiA,x);
        loB = Math.min(loB,y); hiB = Math.max(hiB,y);
    }
    // 全配分が破綻する場合は、この手筋から橋を引かない。
    if (hiA < 0) return null;
    if (!rejected.length) return;
    // 偶奇と上限だけで引ける1本は従来の1G03に任せる。
    if (loA === Number(!odd && maxB === 1) && loB === Number(!odd && maxA === 1) &&
        hiA === maxA && hiB === maxB) return;
    const bounds = [{...a,min:loA,max:hiA,limit:maxA},{...b,min:loB,max:hiB,limit:maxB}];
    return {bounds,rejected};
}

// 全域木に、木に含まれない辺を1本ずつ足してできる閉路にビットを割り当てる。
// 同じ閉路群に属する2辺は、片方を除くと他方が切断辺になる。0は元から切断辺。
// 並行辺も辺番号で区別する。残り1本の島も領域の残り合計に含める。
export function cutSpace(nums: readonly Num[]) {
    if (nums.some(n => n.isWhite())) return;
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
    function smallerSide(boundary: readonly number[]) {
        const side = new Uint8Array(nums.length);
        for (const id of order) {
            if (id === start) continue;
            const k = parent[id], e = edges[k];
            side[id] = side[e.a === id ? e.b : e.a] ^ Number(boundary.includes(k));
        }
        const halves: number[][] = [[], []];
        for (const n of nums) halves[side[n.getParentIslandId()]].push(n.getId());
        const region = halves[0].length < halves[1].length ? halves[0] : halves[1];
        return region;
    }
    return {adj,edges,order,groups,parity,smallerSide};
}

export function twoEdgeCut(nums: readonly Num[], checkAllocations = true) {
    const space = cutSpace(nums);
    if (!space) return;
    const {adj,edges,order,groups,parity,smallerSide} = space;
    const links = edges.map(e => edge(nums, e.from, e.dir));
    const canFill = links.map(e => nums[e.from].getRemainSelf() === e.limit || nums[e.to].getRemainSelf() === e.limit);
    const graph = {adj,edges,links,canFill};
    function result(i:number,j:number,extra?:NonNullable<ReturnType<typeof cutAllocations>>) {
        // 木の2辺を境に色を反転し、小さい側の数字と両方の出口を履歴に残す。
        const region = smallerSide([i,j]);
        const checked = new Set([...region, links[i].from, links[i].to, links[j].from, links[j].to]);
        return { ...links[j], checked: [...checked], region, other: links[i], extra };
    }
    // 元の選択順を維持。この組で追加の確定があれば、島の合併前に両辺を記録する。
    for (const group of groups.values()) {
        if (group.length < 2) continue;
        for (const i of group) {
            if (links[i].limit !== 1) continue;
            const j = group.find(k => k !== i && parity[k] === parity[i]);
            if (j === undefined) continue;
            const extra = checkAllocations ? cutAllocations(nums,graph,order.length,i,j,0) : undefined;
            if (extra !== null) return result(i,j,extra);
        }
    }
    if (!checkAllocations) return;
    // 部分木の偶奇のXORが、2辺で囲まれた領域の偶奇になる。
    for (const group of groups.values()) {
        for (let p=0;p<group.length;p++) for (let q=p+1;q<group.length;q++) {
            const i = group[p], j = group[q];
            const extra = cutAllocations(nums,graph,order.length,i,j,parity[i]^parity[j]);
            if (extra) return result(i,j,extra);
        }
    }
}
