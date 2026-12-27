import { proofNote, puzzleBreakdown, stepBreakdown } from "../input/ScoreDetails";
import { techniqueLabel } from "../solver/TechniqueLabel";
import { trialName } from "../solver/TrialHistory";
import { Level } from "../solver/Difficulty";
import { lookaheadAdjustment, chainStars, displayStars, searchFloor, puzzleStars, starLabel, stepStars, wallStars } from "../solver/Stars";
import { ratingSummary } from "../solver/RatingSummary";
import { HashiBoard } from "../solver/HashiBoard";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}
for (const [score, expected] of [[1, 4.5], [6, 4.5], [12, 4.7], [24, 4.9], [48, 5.2], [192, 5.9]]) {
    check(displayStars(stepStars(Level.boardBalance, score)) === expected, "市松塗りの星 " + score);
}
check(displayStars(stepStars(Level.oneEdgeCut, 3)) === 4.5 &&
    displayStars(stepStars(Level.oneEdgeCut, 24)) === 5.2, "1辺カットの偶奇は★4.5から領域の負荷で加点");
check(stepStars(Level.islandBalance, 48) === 3.1, "島の塗り分けは通常手筋のまま");
check(techniqueLabel("901-2") === "矛盾・本数が合わない", "深度を含む矛盾");
check(techniqueLabel("1121") === "残り1・2方向が行き止まり" &&
    techniqueLabel("1122") === "残り1・3方向が行き止まり", "行き止まりの方向数");
check(techniqueLabel("1T39") === "多段仮定で1本追加" && techniqueLabel("singleExit") === "島の出口が1つ", "仮定の結論");
for (const [raw, expected] of [
    [1, 1], [1.2, 1.4], [1.49, 1.9], [1.5, 2], [2.49, 2.9], [2.5, 3], [2.6, 3.1],
    [3.49, 3.9], [3.5, 4], [4.49, 4.9], [4.5, 5], [4.8, 5.6], [5, 5.9],
]) {
    check(displayStars(raw) === expected, "表示補正 " + raw);
}
let previous = 0;
for (let i = 1000; i <= 5000; i++) {
    const raw = i / 1000;
    const shown = displayStars(raw);
    check(shown >= previous && Math.floor(shown) === Math.round(raw), "区分の維持 " + raw);
    previous = shown;
}
check(displayStars(stepStars(Level.trial, 1)) === 3.5, "単独先読みの基準");
const small = ratingSummary("hashi/7/7/3g3g3g3m.i2g2m2g3i3m2g3g4g2",4,{trialPriority:false},"lookahead");
check(small.rating?.adjustment.hintCount === 14 && small.rating.adjustment.proofHints.length === 5 &&
    small.rating.adjustment.total === 44 && displayStars(small.rating.stars) === 4.7 &&
    small.rating.score === 486, "#17305 証明内は重複排除、別の先読みでは再計上");
const p19683 = "hashi/30/11/h4g6i3r3g6i4zr4g4k3g6n6g3k4g4j4g4v4g4zx4g4v4g4zx4g2v4g2j4g4k3g6n6g3k4g4zr4k3r3k4h";
const byTechnique = ratingSummary(p19683);
const byLookahead = ratingSummary(p19683, 4, {}, "lookahead");
check(!!byTechnique.rating && displayStars(byTechnique.rating.stars) === 3.6 &&
    !byTechnique.history.some(s => s.branch), "#19683 手筋優先で完解");
check(lookaheadAdjustment(10, []).delta === 0 && lookaheadAdjustment(30, [30,40]).delta === 0 &&
    lookaheadAdjustment(90, [70,80]).delta === 0.1, "先読みなし・基準値・補正上限");
check(!!byLookahead.rating && displayStars(byLookahead.rating.baseStars) === 3.5 &&
    displayStars(byLookahead.rating.stars) === 3.4 && byLookahead.rating.adjustment.total === 7 &&
    byLookahead.rating.adjustment.delta === -0.055 && byTechnique.rating?.adjustment.delta === 0 &&
    byLookahead.history[byLookahead.top].branch?.kept === 3 && byLookahead.rating.score === 6,
    "#19683 先読み3手の加重を維持");
check(!ratingSummary(p19683, 0, {routeCapacity:true}, "lookahead").rating,
    "深度0では先読みも後回し手筋も使わない");

// 行き止まり同士の制限を数字手筋の途中で先取りすると再現できない証明。
for (const [id, input, cases] of [
    [17341, "hashi/11/11/3g2g4g2g2g2q2g2g3g2g3g2q4g2g1g3g1g2q3g2g4g2g2g3q4g6g2g3g2g2q2g4g2g4g2g3", [[17, "903"]]],
    [1414, "hashi/15/15/2g2g2i2g2g2g2u3g2g2g2g2g1i2u2g2g2g3i2g2g2u2g2i2g3g1g2g2w2i2g2g2i2u2g2g2g1g2g1g2g1u2g2g2g2g2g2g2g2u2g2i2g2g2g2g2", [[29, "9221"]]],
    [3756, "hashi/18/18/y1g2g2g3z1g2g2g3h3g2g2g2z2g3g1g3h3g2g5g2x3g4g2i2h2g1g2g1z1g2g3g2l2h6h3l2g3g2g2z1g3g2g2h2g1i4g3x3g2g1g4h3g2g2g2z4g3g2g3h2g1g3g2z2g1g3g2h", [[61, "902"]]],
    [3792, "hashi/22/22/zi3g2g3g1g3j2j1zk2g1g5g2g2m1zm2g3g2g3g2k1r1g2g4g2g2n3g2g2g2g2g1v4g2g1g2g3n4g2g2g2g4g2v3g1g2g3g2t1g2g3g3g4g2g3n3g2g3g3g2x2g3g3g3g5n3g2g3g2g1r1k3g2g3g2g2zm1m2g2g2g1g2zk1j2j3g2g2g4g2zzl", [[35, "901"]]],
    [3883, "hashi/15/15/3i4g3g3g4g2i3g2g2i1g2h22i1g2g2g2g2i2g2g5i2g3i3l3h4g3g4g2j2h2g2l1g2g1h2g3g33k3h4g1j2g1g4g2j2h2n3g4h3g2i3g1s2h4g1h34h4g3g2h2g4n1h4g2i1h2g3g4j4g3", [[27, "901"], [50, "902"]]],
] as const) {
    const report = ratingSummary(input, 4, {trialPriority:false}, "lookahead");
    check(!!report.rating, "#" + id + " 先読み優先で採点");
    for (const [step, terminal] of cases) {
        const { branch, score } = report.history[step - 1];
        check(branch?.terminal === terminal && branch.kept > 0 && branch.removed > 0 &&
            score !== null && score === branch.total, "#" + id + " 縮約後の矛盾を再現 " + step);
    }
}

const localBoard = new HashiBoard("hashi/3/3/3g3i3g3");
localBoard.solve(0);
const firstNumber = localBoard.getResultLogArr().find(log => log.getResultCode() === "1301");
check(firstNumber?.reasons?.[0].kind === "hint" && firstNumber.reasons[0].values[1] === 3 &&
    firstNumber.reasons.some(r => r.kind === "minimum" && r.values[0].length === 2),
    "通常履歴は数字の更新前に両方向の下限を記録");
const plain = ratingSummary("hashi/3/1/2g2");
check(!plain.preview && plain.title === "通常手筋　1点", "使い切り");
const path = "hashi/9/9/1g1g1g1g1o2g4g3g3g3o1g1g1g1g3o3g3g4g3g3o1g1g1g1g1";
check(HashiBoard.analyzeDifficulty(path, { spanningTree: false }).comparison === null, "既定の採点は保留");
const current = ratingSummary(path,4,{spanningTree:false});
check(current.top === 5 && current.history[current.top].score === 6 &&
    current.history.filter(s => s.code === "1X01").every(s => s.score === 1), "#5784 ①同士の制限後も使い切りは1点");
const basic = ratingSummary(path, 4, { spanningTree: false, singleEndPairs:false });
check(basic.preview && basic.title === "通常手筋　4点" && basic.summary.includes("24手"), "#5784");
const extended = ratingSummary("hashi/9/9/3g3h3h2g2h3h2g3o3g2g2h24i2l2h7g2g3k2g3g1g2g3i2g2g1g2g2");
check(extended.preview && extended.title === "通常手筋　10点" && extended.details[0].includes("拡張切断辺") && !extended.details[0].includes("1G01"), "#4365");
check(extended.explanations[19].cutRadius===5 && displayStars(extended.history[19].stars!)===3.6,
    "#4365 末端距離1の10点を残し、5段先の行き止まりを認識する");
const invalid = ratingSummary("hashi/3/1/1g2");
check(invalid.warning && invalid.summary.includes("本数が合わない") && !invalid.title.includes("点"), "矛盾は未採点");


check(basic.top === 17 && basic.history[basic.top].score === 4, "#5784 最難手の位置と得点");
check(basic.history.length === 24 && basic.history[1].checked.length === 2, "判定手順と切断辺の両端");
check(basic.history.filter(s => s.code === "1X01").every(s => s.score === 1), "使い切りの固定点");
check(extended.history[extended.top].score === 10, "切断辺の試算点");
check(invalid.top === -1, "未採点ならジャンプ先なし");
check(displayStars(wallStars(3, 0)) === 3.5 && displayStars(wallStars(3, 2)) === 3.7,
    "壁際はさみうちの基本形と③④以外の加点");
// ②同士の上限が先に決まり、壁際で引き先の孤立を調べる必要がなくなる。
const pinchInput = "hashi/15/15/3i4g3g3g4g2i3g2g2i1g2h22i1g2g2g2g2i2g2g5i2g3i3l3h4g3g4g2j2h2g2l1g2g1h2g3g33k3h4g1j2g1g4g2j2h2n3g4h3g2i3g1s2h4g1h34h4g3g2h2g4n1h4g2i1h2g3g4j4g3";
const currentPinch = ratingSummary(pinchInput);
check(currentPinch.history.some(s => s.code === "1W00" && s.checked.join() === "23,38,28" && s.score === 3)
    && !currentPinch.history.some(s => s.code === "1T41"), "#3883 上限が確定済みの引き先は加点しない");
const pinch = ratingSummary(pinchInput, 4, { deadEndPairs: false });
check(pinch.history.some(s => s.name === "壁際はさみうち" && s.checked.join() === "23,38,28,29") &&
    !pinch.history.some(s => s.code === "1T41"), "#3883 孤立する引き先まで表示し、行き止まり仮定を省く");
const repeatedPinch = pinch.history.filter(s => s.code === "1W00" && s.checked.join() === "23,38,28,29");
check(repeatedPinch.length === 2 && repeatedPinch[0].stars === 3.2 && repeatedPinch[1].stars === 3.4 &&
    repeatedPinch[0].score === 4 && repeatedPinch[1].score === 6,
    "#3883 中央の②と孤立確認の引き先を各1回、2本目では両端の読み替えも加点");
// #100206 では壁際はさみうちの後にも共有通知が残る。
// 局所ABで省略される共有証明を再現する。
const shared = ratingSummary("hashi/21/21/2g3h2i3g2i3h4g3zg3i3g2h3g2h3g2i2zi2g5g4g2i3g2g2g3h3j3j2j3j3h4g5g2g3i3g2g5g3q1g1s3g2g2i2g2g3j3g6j2g3g4g2j2g3k2j3j2k1g2j1g5g4g2j3g2j2g2g2i2g1g2s3g2q2g4g4g3i3g3g5g2h2j3j2j3j2h2g4g4g2i3g2g2g2zi3i2g2h2g2h3g3i2zg2g3h3i2g4i2h3g3", 4, { trialPriority:false, routeCapacity:false, localAB: false });
const notice = shared.history.find(s => s.sharedWith !== undefined);
check(notice?.sharedWith !== undefined && notice.score === 0 &&
    shared.history[notice.sharedWith].score === 5, "同じ仮定の通知は先頭だけ採点");
const exit = shared.history[notice!.sharedWith!].branch!;
check(exit.rows.at(-1)?.code === "singleExit" && exit.rows.at(-1)?.factor === 2 &&
    exit.rows.at(-1)?.points === 4 && exit.removed === 2, "唯一の出口を縮約後の最後の手として加点");
// #3396 は格子の塗り分けで二段仮定が不要になる。旧経路で縮約も引き続き検証する。
const grid = "hashi/11/11/2g3g3g3g2g2s3g2g3g3g3q3g2g3g2g2g3q2g3i3g3g3q3g2g3g2g2g4q2g3g2i3g2";
const gridResult = ratingSummary(grid, 1, { trialPriority:false, islandBalance: false, basicAB: false, extendedAB: false, localAB: false });
check(!gridResult.warning && gridResult.history[2].code === "1C00" &&
    gridResult.history[2].targets[0] === 0 && gridResult.history[2].draws[0][3] === 1,
    "#3396 同じ穴を通る縦横を重複して数えず、左上から下へ1本");
check(gridResult.history[3].code === "1C02" && gridResult.history[3].draws[0].every(n => n === 0) &&
    gridResult.history.some(s => s.code === "1C01"), "上限1本と追加禁止は表示を区別");
const nested = ratingSummary(grid, 4, { trialPriority:false, routeCapacity:false, singleEndPairs:false, boardBalance: false, islandBalance: false, basicAB: false, extendedAB: false, localAB: false });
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
check(basic.rating?.leaders.map(s => s.index).join() === "17,0,11" &&
    starLabel(basic.rating.baseStars, basic.rating.score) === "★1.4（4点）" &&
    basic.rating.load === 1 && starLabel(basic.rating.stars, basic.rating.score) === "★1.8（4点）",
    "同点は手順順・丸め前に加重し、探索下限は問題だけに適用");
check(searchFloor(0) === 1 && searchFloor(1) === 1.4 && searchFloor(100) === 3.1, "探索負荷の下限と上限");
const remote = ratingSummary("hashi/9/9/g2g3p.g2q.i2zh1k.j.g2r");
const single = remote.history[3].search;
check(single?.points === 5 && single.already && single.candidates === 1 && remote.rating?.load === 5 &&
    displayStars(remote.rating.stars) === 2.5, "#14191 遠方に直前から成立する唯一の起点");
const spread = ratingSummary("hashi/10/10/3h3g5i3l1g3g4h3g7g2g3g2h1n2g5h3g1l1g4g4g4g5h4k1l4g3g2h3g2i4j4");
check(spread.history.flatMap((s,i) => s.search ? [[i+1,s.search.points]] : []).join() === "17,1,18,2,27,2" &&
    spread.rating?.load === 5, "#100520 近くにも候補があれば加点せず、離れた起点の数を区別");
check(current.rating?.stars === current.rating?.baseStars && current.rating?.load === 2,
    "基本評価が下限以上なら維持");
check(nested.rating?.leaders.map(s => s.index).join() === "8,9,11", "区分優先・同じ表示の星でも素点を比較");
check(stepStars(Level.local, 10) === 3.1 && stepStars(Level.trial, 100) === 4.0 &&
    stepStars(Level.nestedTrial, 5000) === 5, "換算カーブ");
for (const [i, expected] of [3, 4, 4.3, 4.5, 4.6, 4.7, 4.8, 4.8].entries()) {
    check(displayStars(chainStars(i + 2, 0)) === expected, "斜めの連鎖 " + (i + 2) + "数字");
}
check(chainStars(3, 1) === 3.6 && chainStars(3, 2) === 3.7 &&
    displayStars(chainStars(8, 2)) === 4.9, "読み替えは1数字ごとに加点し、★4.9まで");
const diagonal = ratingSummary("hashi/15/15/4g4i4g4g4i4w4k4i4g4u4i4i4g4i4w4i4k4g4u4g4g4g4i4g4zg4g4g4k4w4i4g4i4w4m4g4g4g4");
const links = diagonal.history.filter(s => s.code === "1M00");
check(links.length === 3 && links.slice(0,2).every(s => s.score === 2 && s.stars === 2.5) &&
    links[2].score === 3 && links[2].stars === 2.6, "#172512 連鎖の素点と内部評価");
const pair = puzzleStars([{stars: 4.8, score: 50}, {stars: 1, score: 1}]);
check(pair?.leaders.length === 2 && starLabel(pair.stars, pair.score) === "★4.9（50点）", "2手の低下幅を0.4に制限");
check(puzzleStars([{stars:null,score:0}]) === null, "未採点のみなら順位なし");
check(trialName(1, false) === "先読み" && trialName(2, false) === "二段仮定" && trialName(3, false) === "三段仮定", "多段仮定は最終段も数える");
check(trialName(1, true) === "一段仮定" && trialName(2, true) === "二段仮定", "外側から番号を付ける");
check(shared.summary.includes("先読みまで") && nested.summary.includes("二段仮定まで"), "判定段階の名称");
check(nested.details.some(s => s.includes("先読みの最高点") && s.includes("二段仮定の最高点")), "得点の内訳");


const singleLines = stepBreakdown(byLookahead,byLookahead.top);
check(singleLines.proof.length === 3 && singleLines.proof[2].value.includes("× 3") &&
    singleLines.costs.at(-1)?.value === "6点", "採用順で先読みを加重");
check(puzzleBreakdown(byLookahead).at(-1)?.value.endsWith("★3.4") === true, "問題全体の補正後の星");
const nestedLines = stepBreakdown(nested,nested.history.findIndex(s=>s.branch?.multiStage));
check(nestedLines.proof.every(r=>r.value.includes("× 1 ")) && nestedLines.costs[1].value.includes("全段"), "多段仮定の等倍");
check(stepBreakdown(extended,extended.top).costs[0].value === "10点","拡張切断辺の距離");
check(proofNote(byLookahead,[byLookahead.top,1])?.includes("使い切り固定1点") === true, "仮定内の基礎点");
console.log("rating summary checks passed");
