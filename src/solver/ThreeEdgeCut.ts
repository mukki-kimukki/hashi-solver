import { Direction } from "../common/Types";
import { edge } from "./ColorBalance";
import { cutSpace } from "./CutEdges";
import type { Num } from "./Num";
import { pair, type Reason } from "./Reason";
import { indexCrossings, type Edge } from "./SpanningTree";

type Link = Edge & {limit:number};

// 必要な出口は1本または2本。1辺に2本、または共存できる2辺があれば足りる。
function capacity(nums: readonly Num[], links: Link[], exits: number[], target: Link, use: number) {
    const left = (id:number) => nums[id].getRemainSelf() - (id === target.a || id === target.b ? use : 0);
    const open: number[] = [];
    for (const i of exits) {
        if (use && target.crosses.includes(i)) continue;
        const {a,b,limit} = links[i];
        const max = Math.min(limit,left(a),left(b));
        if (max >= 2) return 2;
        if (!max) continue;
        for (const j of open) {
            if (links[i].crosses.includes(j)) continue;
            const other = links[j];
            if ((other.a === a || other.b === a) && left(a) < 2) continue;
            if ((other.a === b || other.b === b) && left(b) < 2) continue;
            return 2;
        }
        open.push(i);
    }
    return Number(open.length > 0);
}

export function threeEdgeCut(nums: readonly Num[]) {
    const space = cutSpace(nums);
    if (!space || space.groups.size < 3) return;
    const {edges,groups,parity,smallerSide} = space;
    const links: Link[] = [];
    const incident = nums.map((): number[] => []);
    function add(a:number,dir:Direction) {
        const {to:b,limit} = edge(nums,a,dir);
        if (!limit) return;
        incident[a].push(links.length);
        incident[b].push(links.length);
        links.push({a,b,dir,limit,crosses:[]});
    }
    // 先頭はカットと同じ辺番号。島内への追加も出口を塞ぐので検査対象に含める。
    for (const e of edges) add(e.from,e.dir);
    for (const n of nums) for (const dir of [Direction.right,Direction.down] as const) {
        const other = nums[n.getSurNumId()[dir]];
        if (other && n.getParentIslandId() === other.getParentIslandId()) add(n.getId(),dir);
    }
    indexCrossings(nums,links);

    function check(exits: number[]) {
        const minimum = (parity[exits[0]] ^ parity[exits[1]] ^ parity[exits[2]]) ? 1 : 2;
        const affected = new Set<number>();
        for (const i of exits) {
            const e = links[i];
            for (const j of e.crosses) affected.add(j);
            for (const j of incident[e.a]) affected.add(j);
            for (const j of incident[e.b]) affected.add(j);
        }
        for (const j of affected) {
            if (exits.includes(j)) continue;
            const target = links[j];
            if (capacity(nums,links,exits,target,target.limit) >= minimum) continue;
            if (capacity(nums,links,exits,target,0) < minimum) return;
            const limit = target.limit === 2 && capacity(nums,links,exits,target,1) >= minimum ? 1 : 0;
            const available = capacity(nums,links,exits,target,limit+1);
            const region = smallerSide(exits);
            const sum = region.reduce((s,id) => s+nums[id].getRemainSelf(),0);
            const candidates = exits.map(i => pair(links[i]));
            const checked = [...new Set([...region,...candidates.flat(),target.a,target.b])];
            const crossed = exits.filter(i => target.crosses.includes(i)).map(i => pair(links[i]));
            const full = [target.a,target.b].filter(id => nums[id].getRemainSelf() === limit+1);
            const closed = exits.filter(i => full.some(id => incident[id].includes(i))).map(i => pair(links[i]));
            const reasons: Reason[] = [
                {kind:"threeExits",values:[sum,minimum],blue:region,candidates},
            ];
            if (closed.length) reasons.push({kind:"exitFull",values:[limit+1],orange:full,
                candidates:[pair(target)],blocked:closed});
            if (crossed.length) reasons.push({kind:"conflict",values:[],candidates:[pair(target)],blocked:crossed});
            reasons.push({kind:"exitCapacity",values:[limit+1,available,minimum],candidates:[pair(target)],
                orange:[target.a,target.b],blocked:[...closed,...crossed]},
                {kind:"cutBound",values:[0,limit],...(limit ? {candidates:[pair(target)]} : {blocked:[pair(target)]})});
            return {from:target.a,to:target.b,dir:target.dir,limit,checked,reasons};
        }
    }

    // 境界は全ての基本閉路を偶数回横切る。非零の異なる3マスクのXORが0なら
    // 1辺・2辺カットを含まない最小の3辺カット。マスクの順序で重複を除く。
    const masks = [...groups.keys()];
    for (const x of masks) for (const y of masks) {
        if (x >= y) continue;
        const z = x ^ y;
        if (z <= y) continue;
        const third = groups.get(z);
        if (!third) continue;
        for (const i of groups.get(x)!) for (const j of groups.get(y)!) for (const k of third) {
            const move = check([i,j,k]);
            if (move) return move;
        }
    }
}
