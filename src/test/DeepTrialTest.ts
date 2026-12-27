import { ratingSummary } from "../solver/RatingSummary";
import type { TrialHistory } from "../solver/TrialHistory";

function check(ok: boolean, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

// 両端の行き止まり上限を導入する前の三段仮定を再現する。
const legacy = { trialPriority:false, threeEdgeCut:false, cutAllocations:false, routeCapacity:false, exitPairs: false, singleGate: false, deadEndPairs: false, spanningTree: false };
const input = "hashi/15/15/2g2g2i2g2g2g2u3g2g2g2g2g1i2u2g2g2g3i2g2g2u2g2i2g3g1g2g2w2i2g2g2i2u2g2g2g1g2g1g2g2u2g2g2g2g2g2g2g2u2g2i2g2g2g2g1";
check(ratingSummary(input, 2, legacy).title === "未完", "深度2の上限");
// 塗り分けが入る前の特定の分岐も、同じ手順と点数で再現できることを確認する。
const result = ratingSummary(input, 3, { ...legacy, boardBalance: false, islandBalance: false, basicAB: false, extendedAB: false, localAB: false });
check(!result.warning && result.history.length === 64 && result.top === 12, "深度3で完解");
check(result.title === "三段仮定　2889点", "最深段と最大値");
const root = result.history[10].branch;
const child = root?.rows[4].branch;
const leaf = child?.rows[7].branch;
check(root?.depth === 3 && root.total === 2619 && child?.multiStage === true && child.total === 671 &&
    leaf?.depth === 1 && leaf.multiStage && leaf.total === 34, "各段の証明");

function verify(branch: TrialHistory) {
    let total = 0, order = 0;
    for (const row of branch.rows) {
        if (row.branch) verify(row.branch);
        if (row.kind !== "kept") {
            check(row.points === undefined && !row.branch?.total, "除外手は加算しない");
            continue;
        }
        order++;
        check(row.base !== undefined && row.factor === (branch.multiStage ? 1 : order), "単独の先読みだけ採用順で加重");
        check(!row.branch || row.base === row.branch.total, "子の合計を1回だけ反映");
        check(row.points === row.base * row.factor, "加重後の点数");
        total += row.points;
    }
    check(order === branch.kept && (branch.excluded ? branch.total === undefined : branch.total === total), "各段の集計");
}
for (const step of result.history) if (step.branch) verify(step.branch);
const balanced = ratingSummary(input, 3, legacy);
check(!balanced.warning && balanced.title.startsWith("三段仮定") &&
    balanced.history.some(s => s.code.startsWith("1C")), "塗り分けを含む三段仮定でも完解");
for (const step of balanced.history) if (step.branch) verify(step.branch);
console.log("deep trial checks passed");
