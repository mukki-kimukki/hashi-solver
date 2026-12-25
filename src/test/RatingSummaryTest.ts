import { trialName } from "../solver/TrialHistory";
import { Level } from "../solver/Difficulty";
import { puzzleStars, starLabel, stepStars } from "../solver/Stars";
import { ratingSummary } from "../solver/RatingSummary";
import { HashiBoard } from "../solver/HashiBoard";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}
const plain = ratingSummary("hashi/3/1/2g2");
check(!plain.preview && plain.title === "通常手筋　1点", "使い切り");
const path = "hashi/9/9/1g1g1g1g1o2g4g3g3g3o1g1g1g1g3o3g3g4g3g3o1g1g1g1g1";
check(HashiBoard.analyzeDifficulty(path).comparison === null, "既定の採点は保留");
const basic = ratingSummary(path);
check(basic.preview && basic.title === "通常手筋　6点" && basic.summary.includes("24手"), "#5784");
const extended = ratingSummary("hashi/9/9/3g3h3h2g2h3h2g3o3g2g2h24i2l2h7g2g3k2g3g1g2g3i2g2g1g2g2");
check(extended.preview && extended.title === "通常手筋　10点" && extended.details[0].includes("1G01"), "#4365");
const invalid = ratingSummary("hashi/3/1/1g2");
check(invalid.warning && invalid.summary.includes("901") && !invalid.title.includes("点"), "矛盾は未採点");


check(basic.top === 17 && basic.history[basic.top].score === 6, "#5784 最難手の位置と得点");
check(basic.history.length === 24 && basic.history[1].checked.length === 2, "判定手順と切断辺の両端");
check(basic.history.filter(s => s.code === "1X01").every(s => s.score === 1), "使い切りの固定点");
check(extended.history[extended.top].score === 10, "切断辺の試算点");
check(invalid.top === -1, "未採点ならジャンプ先なし");
const shared = ratingSummary("hashi/15/15/3i4g3g3g4g2i3g2g2i1g2h22i1g2g2g2g2i2g2g5i2g3i3l3h4g3g4g2j2h2g2l1g2g1h2g3g33k3h4g1j2g1g4g2j2h2n3g4h3g2i3g1s2h4g1h34h4g3g2h2g4n1h4g2i1h2g3g4j4g3");
const notice = shared.history.find(s => s.sharedWith !== undefined);
check(notice?.sharedWith !== undefined && notice.score === 0 &&
    shared.history[notice.sharedWith].score === 5, "同じ仮定の通知は先頭だけ採点");
const exit = shared.history[notice!.sharedWith!].branch!;
check(exit.rows.at(-1)?.code === "singleExit" && exit.rows.at(-1)?.factor === 2 &&
    exit.rows.at(-1)?.points === 4 && exit.removed === 4, "唯一の出口を縮約後の最後の手として加点");
const nested = ratingSummary("hashi/11/11/2g3g3g3g2g2s3g2g3g3g3q3g2g3g2g2g3q2g3i3g3g3q3g2g3g2g2g4q2g3g2i3g2");
const outer = nested.history[nested.top].branch!;
check(outer.multiStage && outer.total === 37 && outer.kept === 6 && outer.removed === 5, "#3396 外側の縮約");
check(outer.rows[3].branch?.excluded === true && outer.rows[3].points === undefined &&
    !outer.rows[3].branch?.rows.some(row => row.points !== undefined), "除外した内側の履歴を残し加点しない");
const inner = outer.rows[4].branch!;
check(outer.rows[4].factor === 1 && outer.rows[4].base === inner.total &&
    inner.rows[3].base === 6 && inner.rows[3].factor === 1 && inner.rows[3].points === 6,
    "多段仮定では内側も外側も倍率1");
for (const branch of [outer, inner, exit]) {
    check(branch.rows.reduce((sum, row) => sum + (row.points ?? 0), 0) === branch.total, "表示点と証明の得点");
}
check(inner.rows[0].kind === "start" && inner.rows.at(-1)?.kind === "contradiction", "開始と矛盾を識別");
check(plain.rating?.leaders.length === 1 && plain.rating.stars === 1, "1手なら1件だけ表示");
check(invalid.rating === null && notice?.stars === null, "未完は総合評価なし、共有通知は星なし");
check(basic.rating?.leaders.map(s => s.index).join() === "17,11,12" &&
    starLabel(basic.rating.stars, basic.rating.score) === "★1.8（6点）", "同点は手順順・丸め前に加重");
check(nested.rating?.leaders.map(s => s.index).join() === "8,9,11", "区分優先・同じ表示の星でも素点を比較");
check(stepStars(Level.local, 10) === 3.1 && stepStars(Level.trial, 100) === 4.2 &&
    stepStars(Level.nestedTrial, 5000) === 5, "換算カーブ");
const pair = puzzleStars([{stars: 4.8, score: 50}, {stars: 1, score: 1}]);
check(pair?.leaders.length === 2 && starLabel(pair.stars, pair.score) === "★4.4（50点）", "2手の低下幅を0.4に制限");
check(puzzleStars([{stars:null,score:0}]) === null, "未採点のみなら順位なし");
check(trialName(1, false) === "先読み" && trialName(2, false) === "二段仮定" && trialName(3, false) === "三段仮定", "多段仮定は最終段も数える");
check(trialName(1, true) === "一段仮定" && trialName(2, true) === "二段仮定", "外側から番号を付ける");
check(shared.summary.includes("先読みまで") && nested.summary.includes("二段仮定まで"), "判定段階の名称");
check(nested.details.some(s => s.includes("先読みの最高点") && s.includes("二段仮定の最高点")), "得点の内訳");
console.log("rating summary checks passed");
