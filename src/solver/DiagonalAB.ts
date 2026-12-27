import { allocations } from "./Distributions";
import { Direction, Directions, type N4way } from "../common/Types";
import { edge, regionBalance, type Move } from "./ColorBalance";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";
import type { Pair, Reason } from "./Reason";
import { intersections } from "./WideBalance";

type Link = ReturnType<typeof edge>;
interface Proof {
    parents: Proof[];
    rows: Reason[];
}
interface Arm {
    index: number;
    to: number;
    limit: number;
}
interface Region {
    donors: number[];
    need: number;
    arms: Arm[];
}

// 同一盤面内だけで共有する。辺は両端のどちらから見ても同じ番号。
// 必須の2択を直接の橋と区別し、その2択を同時に遮る角に禁止条件を渡す。
export function diagonalAB(nums: readonly Num[], adj: readonly N4way[], regionsAB: readonly ReadonlyMap<number,number>[] = []) {
    const links: Link[] = [];
    const arms: Arm[][] = nums.map(() => []);
    for (const n of nums) {
        const from = n.getId();
        for (const dir of [Direction.right, Direction.down] as const) {
            if (adj[from][dir] < 0) continue;
            const e = edge(nums, from, dir);
            const index = links.push(e) - 1;
            arms[from].push({index, to:e.to, limit:e.limit});
            arms[e.to].push({index, to:from, limit:e.limit});
        }
    }
    const cross = intersections(nums, links);
    if (!cross.some(list => list.length)) return;
    const pair = (i:number): Pair => [links[i].from, links[i].to];
    const key = (i:number,j:number) => Math.min(i,j)*links.length + Math.max(i,j);
    const bans = new Map<number, Proof>();
    // 角の両腕を横切る2辺を逆引き。ひとつの必須条件が複数の角に届く場合も拾う。
    const destinations = new Map<number, Pair[]>();
    for (const list of arms) {
        for (const {index:i} of list) for (const {index:j} of list) {
            if (links[i].dir !== Direction.right || links[j].dir !== Direction.down) continue;
            for (const a of cross[i]) for (const b of cross[j]) {
                const k = key(a,b);
                const dest = destinations.get(k) ?? [];
                dest.push([i,j]);
                destinations.set(k,dest);
            }
        }
    }
    if (!destinations.size) return;
    // 自分の向かいの角にも渡せるよう、交差先のない隣接2方向も保持する。
    const opposite = new Map<number, Pair>();
    const required = new Map<number, Proof>();
    for (const list of arms) {
        if (list.length !== 4) continue;
        for (const {index:i} of list) for (const {index:j} of list) {
            if (links[i].dir !== Direction.right || links[j].dir !== Direction.down) continue;
            const [x,y] = list.filter(a => a.index !== i && a.index !== j);
            opposite.set(key(i,j),[x.index,y.index]);
        }
    }
    function requirePair(i:number,j:number,proof:Proof) {
        const k = key(i,j);
        if (required.has(k)) return;
        required.set(k,proof);
        const dest = destinations.get(k) ?? [];
        for (const [x,y] of dest) {
            if (bans.has(key(x,y))) continue;
            const row:Reason = {kind:"diagonalPair",values:[],candidates:[pair(i),pair(j)],blocked:[pair(x),pair(y)]};
            bans.set(key(x,y),{parents:[proof],rows:[row]});
        }
    }

    // 数字単体の最低本数は既存の斜め連鎖と共通。
    const regions: Region[] = [];
    const active = nums.filter(n => !n.isWhite() && n.getRemainSelf());
    for (const n of active) {
        const id = n.getId(), list = arms[id];
        regions.push({donors:[id], need:n.getRemainSelf(), arms:list});
        for (const d of Directions) {
            if (n.checkMin1(d) !== hbc.minBridge.required) continue;
            const a = list.find(e => e.to === adj[id][d]);
            const b = list.find(e => e.to === adj[id][hbc.next[d]]);
            if (!a || !b) continue;
            const caps = n.getRemain4way(), back = hbc.opposite[d];
            const min = n.getRemainSelf()-caps[back]-caps[hbc.next[back]];
            if (min <= 0) continue; // 使い切りによる孤立は下の収支判定で実際の外部接続も確認する。
            requirePair(a.index,b.index,{parents:[],rows:[{kind:"diagonal",values:[false,min],
                blue:[id],candidates:[pair(a.index),pair(b.index)]}]});
        }
    }
    // 同色の2数字を、共通の受け先から列挙。両者間に追加可能な辺がある場合は収支に含めない。
    for (const n of active) {
        const id = n.getId();
        const others = new Set<number>();
        for (const a of arms[id]) for (const {to} of arms[a.to]) {
            if (to > id && !nums[to].isWhite() && !adj[id].includes(to)) others.add(to);
        }
        for (const j of others) regions.push({donors:[id,j],need:n.getRemainSelf()+nums[j].getRemainSelf(),
            arms:arms[id].concat(arms[j])});
    }

    // 制約を追加したときだけ再走査。親の根拠は確定手に到達したものだけを展開する。
    let previous: number;
    do {
        previous = bans.size;
        for (const r of regions) {
            const list = r.arms;
            for (let i=0;i<list.length;i++) for (let j=0;j<i;j++) {
                const a = list[i].index, b = list[j].index;
                const k = key(a,b);
                if (required.has(k) || (!destinations.has(k) && !opposite.has(k))) continue;
                const proof = shortage(r,[a,b]);
                if (proof) requirePair(a,b,proof);
            }
        }
        // 例：左か上が必要で、左＋下、上＋右がそれぞれ禁止なら、右＋下も禁止。
        // 「左か上が必要」だけでは右＋下を禁止できない。
        for (const [k,[x,y]] of opposite) {
            const source = required.get(k);
            if (!source || bans.has(key(x,y))) continue;
            const i = Math.floor(k/links.length), j = k%links.length;
            for (const [a,b] of [[x,y],[y,x]]) {
                const first = bans.get(key(i,a)), second = bans.get(key(j,b));
                if (!first || !second) continue;
                const row:Reason = {kind:"diagonalMerge",values:[],candidates:[pair(i),pair(j)],blocked:[pair(a),pair(b)]};
                bans.set(key(x,y),{parents:[source,first,second],rows:[row]});
                break;
            }
        }
    } while (previous !== bans.size);

    return {conflict, move, distributions: () => allocations(nums,links,cross,conflict)};

    function move():Move | undefined {
        for (const r of regions) {
            if (!r.arms.some(a => r.arms.some(b => bans.has(key(a.index,b.index))))) continue;
            for (const {index} of r.arms) {
                const proof = shortage(r,[index]);
                if (!proof || !proof.parents.length) continue;
                // 単純な収支だけで確定する場合は従来の手筋に任せる。
                if (shortage(r,[index],false)) continue;
                const reasons = explain(proof);
                reasons.push({kind:"result",values:[1,links[index].limit],forced:[pair(index)]});
                return withSupport({...links[index], min:1, max:links[index].limit, checked:[], reasons});
            }
        }

        // 同じ禁止条件を長方形・拡張領域の出口にも適用する。
        if (bans.size) for (const colors of regionsAB) {
            const move = regionBalance(nums,colors,conflict);
            if (move) return withSupport(move);
        }
    }

    function conflict([a,b]:Pair,[c,d]:Pair) {
        const i = arms[a].find(e=>e.to===b), j = arms[c].find(e=>e.to===d);
        if (!i || !j) return;
        const proof = bans.get(key(i.index,j.index));
        if (proof) return explain(proof);
    }

    function withSupport(move:Move) {
        const checked = new Set(move.checked);
        for (const row of move.reasons ?? []) {
            for (const id of [...row.blue ?? [], ...row.orange ?? []]) checked.add(id);
            for (const [a,b] of [...row.candidates ?? [], ...row.blocked ?? []]) {
                checked.add(a);
                checked.add(b);
            }
        }
        return {...move,checked:[...checked].sort((a,b)=>a-b),
            crossing:move.reasons?.some(row => row.kind === "exclusive")};
    }

    // 対象辺を除いた場合の受け入れ上限を計算。最大8辺。交差と斜め禁止は
    // 同じ辺を二度減算しないよう、片方を除く両ケースの大きい方を採る。
    function shortage(r:Region, omitted:number[], useBans=true): Proof | undefined {
        const rest = r.arms.filter(a => !omitted.includes(a.index));
        const parents = new Set<Proof>(), physical = new Set<number>();
        const receivers = [...new Set(rest.map(a=>a.to))];
        let tight = false;
        function capacity(mask:number):number {
            const incoming = new Map<number,number>();
            for (let i=0;i<rest.length;i++) {
                if (!(mask & (1<<i))) continue;
                const a = rest[i];
                for (let j=0;j<i;j++) {
                    if (!(mask & (1<<j))) continue;
                    const b = rest[j], k = key(a.index,b.index);
                    const proof = useBans && bans.get(k);
                    if (proof) parents.add(proof);
                    else if (cross[a.index].includes(b.index)) physical.add(k);
                    else continue;
                    const left = capacity(mask ^ (1<<i));
                    if (left >= r.need) return left;
                    return Math.max(left,capacity(mask ^ (1<<j)));
                }
                incoming.set(a.to,(incoming.get(a.to) ?? 0)+a.limit);
            }
            let sum = 0, full = true;
            for (const [id,count] of incoming) {
                const need = nums[id].getRemainSelf();
                sum += Math.min(need,count);
                if (count < need) full = false;
            }
            // 全受け先が埋まり、既存橋も外へ出ていなければこの集合だけで孤立。
            if (sum === r.need && full) {
                const inside = new Set([...r.donors,...incoming.keys()]);
                if (inside.size < nums.length && [...inside].every(id =>
                    nums[id].getHands4way().every((v,d)=>!v || inside.has(nums[id].getSurNumId()[d])))) {
                    tight = true;
                    return sum-1;
                }
            }
            return sum;
        }
        const max = capacity((1<<rest.length)-1);
        if (max >= r.need) return;
        const rows: Reason[] = [...physical].map(k => ({kind:"exclusive",values:[],
            candidates:[pair(Math.floor(k/links.length)),pair(k%links.length)]}));
        rows.push({kind:"diagonalAB",values:[r.need,max,tight],blue:r.donors,orange:receivers,
            candidates:omitted.map(pair)});
        return {parents:[...parents],rows};
    }
}

function explain(root:Proof): Reason[] {
    const reasons:Reason[] = [];
    const depths = new Map<Proof,number>();
    function append(p:Proof): number {
        const known = depths.get(p);
        if (known !== undefined) return known;
        const parents = [...new Set(p.parents)];
        const prior = Math.max(0,...parents.map(append));
        const row = p.rows[p.rows.length-1];
        // 必須の2辺を同時使用禁止に読み替えるだけなら、同じ推論の一部。
        const depth = row.kind === "diagonalPair" ? prior : prior + 1;
        if (depth > 1 && row.kind !== "diagonalPair")
            row.derivation = {depth, merged:parents.length >= 2};
        depths.set(p,depth);
        reasons.push(...p.rows);
        return depth;
    }
    append(root);
    return reasons;
}
