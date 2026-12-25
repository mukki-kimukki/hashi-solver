import { Direction } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";

interface TreeLimit {
    from: number;
    to: number;
    dir: Direction;
    max: 0 | 1;
}

// 確定橋を縮約した島が V 個なら、全体接続には最低 V−1 本が必要。
// 余剰が0なら、島内の橋も同じ2島を再びつなぐ橋も追加できない。
export function treeLimits(nums: readonly Num[]): TreeLimit[] {
    const islands = new Set<number>();
    let remaining = 0;
    for (const n of nums) {
        islands.add(n.getParentIslandId());
        remaining += n.getRemainSelf();
    }
    if (!remaining || remaining !== 2 * (islands.size - 1)) return [];

    const changes: TreeLimit[] = [];
    for (const n of nums) {
        if (!n.getRemainSelf()) continue;
        for (const dir of [Direction.right, Direction.down] as const) {
            const to = n.getSurNumId()[dir];
            if (to === hbc.noNumId) continue;
            const other = nums[to];
            const max = n.getParentIslandId() === other.getParentIslandId() ? 0 : 1;
            const limit = Math.min(n.getRemainSelf(), other.getRemainSelf(),
                n.getRemain4way()[dir], other.getRemain4way()[hbc.opposite[dir]]);
            if (limit > max) changes.push({ from: n.getId(), to, dir, max });
        }
    }
    return changes;
}
