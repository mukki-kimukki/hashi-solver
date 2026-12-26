import { edge } from "./ColorBalance";
import { Direction, Directions } from "../common/Types";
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

// 方向の両端を見て、追加可能な正の本数がすべて行き止まりか判定する。
// 白丸などに通知を書き込まず、追加上限が変化するたびに現在の盤面で調べる。
export function isEndAny(nums: readonly Num[], id: number, dir: Direction): boolean {
    const n = nums[id];
    if (!n.getRemain4way()[dir]) return false;
    const {limit} = edge(nums,id,dir);
    const flags = n.getIsEndSur()[dir];
    return limit > 0 && flags[1] && (limit === 1 || flags[2]);
}

/** 島内で追加できる辺をたどり、残り本数を独立して数えられる奇数連鎖を探す。 */
export function partialOddPath(nums: readonly Num[], members: readonly number[]) {
    const remaining = members.filter(id => nums[id].getRemainSelf() > 0);
    if (remaining.length < 4) return;
    const visited = new Set<number>();
    for (const start of remaining) {
        if (visited.has(start) || nums[start].getRemainSelf() !== 1) continue;
        // 白丸も含めて探索する。連鎖外の数字へ追加できるときは切り離さない。
        const group = new Set([start]);
        for (const id of group) {
            visited.add(id);
            const n = nums[id];
            for (const dir of Directions) {
                if (!n.getRemain4way()[dir]) continue;
                const {to,limit} = edge(nums,id,dir);
                if (limit && nums[to].getParentIslandId() === n.getParentIslandId()) group.add(to);
            }
        }
        if (group.size < 3 || group.size % 2 === 0 || group.size === remaining.length) continue;
        const path = parityPath(nums,[...group]);
        if (!path) continue;
        const terminals = new Set([nums[start].getParentIslandId()]);
        const closed = remaining.every(id => group.has(id) || Directions.every(dir => {
            const n = nums[id];
            if (!n.getRemain4way()[dir]) return true;
            const {to,limit} = edge(nums,id,dir);
            if (!limit || nums[to].getParentIslandId() === n.getParentIslandId()) return true;
            if (!isEndAny(nums,id,dir)) return false;
            terminals.add(nums[to].getParentIslandId());
            return true;
        }));
        if (!closed) continue;
        // 末端を含めて最後の接続になり得るときは、孤立を理由に候補を消さない。
        const outside = new Set<number>();
        for (const n of nums) {
            if (!terminals.has(n.getParentIslandId())) outside.add(n.getParentIslandId());
            if (outside.size >= 2) return path;
        }
    }
}
