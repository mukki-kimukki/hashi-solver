import { ratingSummary } from "../solver/RatingSummary";
import type { TrialHistory } from "../solver/TrialHistory";

function check(ok: boolean, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

// 三段仮定が必要な検証盤面。
const input = "hashi/15/15/2g2g2i2g2g2g2u3g2g2g2g2g1i2u2g2g2g3i2g2g2u2g2i2g3g1g2g2w2i2g2g2i2u2g2g2g1g2g1g2g2u2g2g2g2g2g2g2g2u2g2i2g2g2g2g1";
check(ratingSummary(input, 2).title === "未完", "深度2の上限");
const result = ratingSummary(input, 3);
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
console.log("deep trial checks passed");
