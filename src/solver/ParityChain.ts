import { Directions } from "../common/Types";
import type { Num } from "./Num";

/** 島の未完成数字が、両端だけ外へ出られる一本の経路なら端から順に返す。 */
export function parityPath(nums: readonly Num[], active: readonly number[]): number[] | undefined {
    if (active.length < 3 || active.some(id => nums[id].getRemainSelf() !== 1)) return;
    const inside = new Map<number, number[]>();
    const ends: number[] = [];
    for (const id of active) {
        const n = nums[id];
        const neighbors: number[] = [];
        let outside = false;
        for (const dir of Directions) {
            if (!n.getRemain4way()[dir]) continue;
            const to = n.getSurNumId()[dir];
            if (nums[to].getParentIslandId() !== n.getParentIslandId()) {
                outside = true;
            } else {
                // 未接続の近道や交差する候補を含む形は対象外。
                if (n.getHands4way()[dir] !== 1) return;
                neighbors.push(to);
            }
        }
        if (neighbors.length !== (outside ? 1 : 2)) return;
        if (outside) ends.push(id);
        inside.set(id, neighbors);
    }
    if (ends.length !== 2) return;

    // 完成数字を介して別の閉路が同じ島に含まれている場合を除く。
    const path = [Math.min(...ends)];
    while (path.length < active.length) {
        const next = inside.get(path.at(-1)!)?.find(id => id !== path.at(-2));
        if (next === undefined) return;
        path.push(next);
    }
    return path.at(-1) === Math.max(...ends) ? path : undefined;
}
