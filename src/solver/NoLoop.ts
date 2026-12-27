import type { Num } from "./Num";
import type { Pair, Reason } from "./Reason";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { Direction } from "../common/Types";

// 島ごとの確定経路数の合計は、閉路がなければヒント数－島数。二重橋も1経路。
export function hasLoop(nums: readonly Num[]) {
    const roots = new Set<number>();
    let links = 0;
    for (const n of nums) {
        roots.add(n.getParentIslandId());
        const hands = n.getHands4way();
        links += Number(hands[Direction.right] > 0) + Number(hands[Direction.down] > 0);
    }
    return links > nums.length - roots.size;
}

export function closesLoop(nums: readonly Num[], from: number, dir: number) {
    const a = nums[from], b = nums[a.getSurNumId()[dir]];
    return !!b && !a.getHands4way()[dir] && a.getParentIslandId() === b.getParentIslandId() &&
        Math.min(a.getRemainSelf(), b.getRemainSelf(), a.getRemain4way()[dir], b.getRemain4way()[hbc.opposite[dir]]) > 0;
}

export function* loopLimits(nums: readonly Num[]) {
    for (const n of nums) {
        const from = n.getId();
        for (const dir of [Direction.right, Direction.down] as const) {
            if (closesLoop(nums,from,dir)) yield {from,to:n.getSurNumId()[dir],dir,limit:0};
        }
    }
}

// 既存の経路だけをたどる。履歴には数字IDの対だけを残す。
export function loopReason(nums: readonly Num[], from: number, to: number): Reason {
    return pathReason(from,to,id => {
        const n = nums[id];
        return n.getSurNumId().filter((_,d) => n.getHands4way()[d] > 0);
    });
}

export function pathReason(from:number, to:number, neighbors:(id:number) => number[]): Reason {
    const parent = new Map([[from,-1]]);
    for (const id of parent.keys()) {
        if (id === to) break;
        for (const next of neighbors(id)) if (!parent.has(next)) parent.set(next,id);
    }
    if (!parent.has(to)) throw new Error("同じ島の確定経路が見つかりません");
    const forced: Pair[] = [];
    for (let i = to; i !== from; i = parent.get(i)!) forced.push([parent.get(i)!,i]);
    return {kind:"noLoopPath",values:[forced.length],forced,blocked:[[from,to]]};
}
