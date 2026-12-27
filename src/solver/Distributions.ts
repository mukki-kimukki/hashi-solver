import { Direction, Directions, type N4way } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";
import type { Reason, Pair } from "./Reason";
import type { Move, edge, ExitConflict } from "./ColorBalance";

type Link = ReturnType<typeof edge>;
type Domains = N4way[][];
interface StraightGroup {
    ids: number[];
    // bit i が1なら ids[i] は縦、0なら横。二重橋がどちら側かは固定しない。
    local: number[];
    adjacent: number[];
    masks: number[];
}
const vertical = (row:N4way) => row[Direction.up] > 0;
const straight = ([left,up,right,down]:N4way) =>
    (left > 0 && right > 0 && !up && !down) || (up > 0 && down > 0 && !left && !right);

// 辺の両端が同じ追加本数を取れること、交差の一方が0であることを反復して照合。
// ドメインの配列だけを差し替え、共有する81通りの配分や盤面には書き込まない。
function propagate(domains:Domains, links:Link[], cross?:number[][]):boolean {
    if (domains.some(rows => !rows.length)) return false;
    let changed:boolean;
    do {
        changed = false;
        for (let i=0;i<links.length;i++) {
            const {from,to,dir} = links[i], back = hbc.opposite[dir];
            const left = domains[from].reduce((bits,row)=>bits | (1<<row[dir]),0);
            const right = domains[to].reduce((bits,row)=>bits | (1<<row[back]),0);
            const common = left & right;
            if (!common) return false;
            if (left !== common) {
                domains[from] = domains[from].filter(row=>common & (1<<row[dir]));
                changed = true;
            }
            if (right !== common) {
                domains[to] = domains[to].filter(row=>common & (1<<row[back]));
                changed = true;
            }
            if (cross && !(common & 1)) for (const j of cross[i]) {
                const e = links[j];
                const old = domains[e.from];
                if (!old.some(row=>row[e.dir])) continue;
                domains[e.from] = old.filter(row=>!row[e.dir]);
                if (!domains[e.from].length) return false;
                changed = true;
            }
        }
    } while (changed);
    return true;
}

// 一つの数字を介して配分が影響し合う直線型をまとめる。巨大な成分では
// 縦横の組み合わせ検査だけ省き、通常の隣接照合はそのまま利用する。
function groups(nums:readonly Num[], domains:Domains, links:Link[]) {
    const neighbors = nums.map(():number[]=>[]);
    for (const {from,to} of links) {
        neighbors[from].push(to);
        neighbors[to].push(from);
    }
    const pending = new Set<number>();
    domains.forEach((rows,id)=>{
        if (nums[id].isWhite() || nums[id].getHands4way().some(Boolean)) return;
        if (rows.every(straight) && rows.some(vertical) && rows.some(row=>!vertical(row))) pending.add(id);
    });
    const result:number[][] = [];
    for (const id of pending) {
        pending.delete(id);
        const ids = [id];
        for (const i of ids) for (const via of neighbors[i]) {
            if (pending.delete(via)) ids.push(via);
            for (const j of neighbors[via]) if (pending.delete(j)) ids.push(j);
        }
        if (ids.length >= 2 && ids.length <= 8) result.push(ids);
    }
    return result;
}

export function allocations(nums:readonly Num[], links:Link[], cross:number[][], conflict:ExitConflict) {
    const limits = nums.map(()=>[0,0,0,0]);
    for (const {from,to,dir,limit} of links) {
        limits[from][dir] = limits[to][hbc.opposite[dir]] = limit;
    }
    const sources:Reason[][] = nums.map(()=>[]);
    const domains = nums.map((n,id)=>{
        const need = n.getRemainSelf();
        let rows = hbc.draws.filter(row=>row.every((count,d)=>count<=limits[id][d]) &&
            (n.isWhite() || row[0]+row[1]+row[2]+row[3]===need));
        for (const d of Directions) {
            const next = hbc.next[d];
            if (!rows.some(row=>row[d] && row[next])) continue;
            const adj = n.getSurNumId();
            const proof = conflict([id,adj[d]],[id,adj[next]]);
            if (!proof) continue;
            sources[id].push(...proof);
            rows = rows.filter(row=>!row[d] || !row[next]);
        }
        return rows;
    });
    const initial = domains.slice();
    if (!propagate(domains,links,cross)) return;
    const patterns:StraightGroup[] = [];
    for (const ids of groups(nums,domains,links)) {
        // 同じ中継数字につながる腕だけ、全隣接、交差込みの順で絞る。
        const hubs = new Set(ids);
        const contacts = new Map<number,number>();
        for (const {from,to} of links) {
            if (hubs.has(from)) contacts.set(to,(contacts.get(to) ?? 0)+1);
            if (hubs.has(to)) contacts.set(from,(contacts.get(from) ?? 0)+1);
        }
        const inside = links.filter(({from,to}) =>
            (hubs.has(from) && (hubs.has(to) || (contacts.get(to) ?? 0)>=2)) ||
            (hubs.has(to) && (contacts.get(from) ?? 0)>=2));
        const local:number[] = [], adjacent:number[] = [], masks:number[] = [];
        const possible = nums.map(()=>new Set<N4way>());
        for (let mask=0;mask<1<<ids.length;mask++) {
            // 各段の除外理由を混ぜないよう、局所照合は外側から伝播する前の配分で始める。
            const reduced = initial.slice();
            ids.forEach((id,k)=>{
                reduced[id] = initial[id].filter(row=>vertical(row) === !!(mask & (1<<k)));
            });
            if (!propagate(reduced,inside)) continue;
            local.push(mask);
            if (!propagate(reduced,links)) continue;
            adjacent.push(mask);
            // 先に処理した成分で消えた候補を戻さない。
            if (patterns.length) reduced.forEach((rows,id)=>{
                reduced[id] = rows.filter(row=>domains[id].includes(row));
            });
            if (!propagate(reduced,links,cross)) continue;
            masks.push(mask);
            reduced.forEach((rows,id)=>rows.forEach(row=>possible[id].add(row)));
        }
        if (!masks.length) return;
        patterns.push({ids,local,adjacent,masks});
        // 全ての向きに共通して消える配分だけを除く。
        domains.forEach((rows,id)=>{ domains[id] = rows.filter(row=>possible[id].has(row)); });
    }

    function move(): Move | undefined {
        for (const e of links) {
            const counts = domains[e.from].map(row=>row[e.dir]);
            const min = Math.min(...counts), max = Math.max(...counts);
            if (!min && max === e.limit) continue;
            const target:Pair = [e.from,e.to];
            const checked = new Set([e.from,e.to]);
            const reasons:Reason[] = [];
            for (const {ids,local,adjacent,masks} of patterns) {
                ids.forEach(id=>checked.add(id));
                reasons.push({kind:"straightGroup",values:[1<<ids.length,local.length,adjacent.length,masks.length],blue:ids});
            }
            for (const [id,rows] of domains.entries()) {
                if (initial[id].length !== rows.length) checked.add(id);
            }
            // 自身の配分が変わらなくても、隣の候補を消した斜め制約を根拠に残す。
            for (const id of [...checked]) for (const next of nums[id].getSurNumId()) {
                if (sources[next]?.length) checked.add(next);
            }
            const printed = new Set<Reason>();
            for (const [id,rows] of domains.entries()) {
                if (!checked.has(id)) continue;
                for (const reason of sources[id]) if (!printed.has(reason)) {
                    reasons.push(reason);
                    printed.add(reason);
                }
                reasons.push({kind:"distribution",values:[rows.length,
                    Directions.map(d=>[...new Set(rows.map(row=>row[d]))].sort())],blue:[id]});
            }
            reasons.push({kind:"result",values:[min,max],...(min ? {forced:[target]} :
                max ? {candidates:[target]} : {blocked:[target]})});
            return {...e,min,max,checked:[...checked],reasons};
        }
    }
    return {domains,patterns,move};
}
