import { CommonFunctions } from "../common/CommonFunctions";
import { HashiBoard } from "../solver/HashiBoard";
import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";
import { cutEdges, exitPairs } from "../solver/CutEdges";
import { hintCost } from "../solver/ThinkingCost";
import { displayStars } from "../solver/Stars";
import { ratingSummary } from "../solver/RatingSummary";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}
const loose = {allowZeroWhite: true};
const line = "hashi/5/1/1g.g1";
const parsed = CommonFunctions.decodeBoard(line + "/", 0, -1);
check(parsed.count === 3 && parsed.ids[0].join() === "0,-1,1,-1,2" &&
    parsed.cells[0][2] === hbc.whiteHint, "白丸はヒントIDを持ち、空きマスと区別する");
const b = new HashiBoard(line);
const ns = b.getNumDict()[0];
check(ns[0].getSurNumId()[2] === 1 && ns[1].isWhite() && ns[1].getSurNumId()[2] === 2,
    "白丸で見通しが止まる");
check(b.solve(0) === "010" && ns[1].getHands4way().join() === "1,0,1,0", "白丸を介して接続");
check(b.solve(4, loose) === "010" && ns[1].getHands4way().join() === "1,0,1,0", "再求解時に二重加算しない");
const star = new HashiBoard("hashi/3/3/g2g2.2g2g");
check(star.solve(0) === "010" && star.getNumDict()[0][2].getHands4way().join() === "2,2,2,2",
    "白丸からは最大8本");
check(new HashiBoard("hashi/2/1/.1").solve(0) === "010", "白丸が1本で完成してよい");
check(new HashiBoard("hashi/3/1/.1.").solve(4) === "9H0", "全白丸をつなげない");
check(new HashiBoard("hashi/3/1/.1.").solve(4, loose) === "093", "どちらの白丸を使うかが一意でない");
check(new HashiBoard("hashi/3/1/1.2").solve(4) === "010", "白丸があると数字の合計が奇数でもよい");
check(new HashiBoard("hashi/3/1/1.1").solve(0, loose) === "010", "0本許可時も白丸を飛び越さない");
check(new HashiBoard("hashi/2/1/..").solve(0) === "091", "1本か2本か未確定なら完解しない");
check(new HashiBoard("hashi/2/1/..").solve(1) === "093", "二重橋との複数解を区別する");
check(new HashiBoard("hashi/3/2/1g.g1g").solve(4, loose) === "9H0", "白丸を外しても数字が分断する");
check(new HashiBoard("hashi/1/1/.").solve(4, loose) === "9H0", "橋が1本もない解は許さない");
check(new HashiBoard("hashi/4/1/11..").solve(4, loose) === "010", "孤立した白丸間に橋を引かない");
const crossing = "hashi/11/11/n.j.n.i3g3h.t3g2g1g3u2g5g2g2t.h3g3i.n.j.n";
const p = new HashiBoard(crossing);
check(p.solve(4) === "9H0", "#179913 全白丸をつなぐと交差する");
check(p.solve(4, loose) === "010" && p.getNumDict()[0].filter(n =>
    n.isWhite() && n.getHands4way().every(v => v === 0)).length === 5, "#179913 5個の白丸が0本");
const rated = ratingSummary(crossing, 4, loose);
check(!!rated.rating && rated.summary.includes("完解"), "#179913 0本許可で採点");
check(!ratingSummary(crossing).rating, "矛盾は採点しない");
check(hintCost(ns,[1]).cost === 1, "白丸には残り本数の計算を加点しない");
const exit = new HashiBoard("hashi/7/1/1g.g3g2").getNumDict()[0];
check(exit[1].getIsEndSur()[0][1] && cutEdges(exit,"basic").some(e => e.from === 1 && e.to === 2),
    "白丸から①以外への唯一の脱出を切断辺で確認");
check(!exit[2].getIsEndSur()[0][1] && !exit[2].getIsEndSur()[0][2], "白丸は行き止まり本数を通知しない");
check(!cutEdges(exit,"basic",true).some(e => e.from === 1 && e.to === 2),
    "任意の白丸を接続必須の起点にしない");
const multi = "hashi/3/3/32gg.4.42";
check(new HashiBoard(multi).solve(4) === "093" && !ratingSummary(multi).rating,
    "全体接続後に二出口の島手筋で複数解を消さない");
const chain = "hashi/10/10/4k4h.g3g2j.i2i.j2p.h3j64h.l4i4i2q3i2h3g4n4";
const chainBoard = new HashiBoard(chain);
check(chainBoard.solve(0,{routeCapacity:false,parityChains:false, crossingTree:false}) === "091" && chainBoard.solve(0,{routeFollow:false}) === "010",
    "#17241 奇数連鎖により仮定なしで完解");
check(chainBoard.solve(0,{routeCapacity:false,parityChains:false}) === "010" && chainBoard.getResultLogArr().some(s => s.getResultCode() === "1G08"),
    "#17241 奇数連鎖なしでも交差による全域木で代替できる");
const ratedChain = ratingSummary(chain,0,{routeFollow:false});
const index = ratedChain.history.findIndex(step => step.code === "1I31");
const exitStep = ratedChain.history[index + 1];
check(!!ratedChain.rating && index >= 0 && ratedChain.history[index].checked.join() === "4,3,8" &&
    exitStep.code === "1G01" && exitStep.targets[0] === 1 && exitStep.draws[0][3] === 1 &&
    !ratedChain.history.some(step => step.branch), "#17241 左上の232を末端として上辺の④から下へ脱出");
check(!ratingSummary(chain,4,loose).rating, "#17241 0本許可では複数解を維持");
const exits = "hashi/6/6/2g2g2j1g.3g.g.j.g3h2g1g3h3g2";
const exitBoard = new HashiBoard(exits);
check(exitBoard.solve(0,{routeCapacity:false,exitPairs:false}) === "091" &&
    exitBoard.getResultLogArr().some(l => l.getResultCode() === "1G09"),
    "#172589 使い切り禁止を切ると閉路減算まで進むが未完");
check(exitBoard.solve(0,{routeCapacity:false,exitPairs:false,crossingTree:false}) === "091", "#172589 閉路減算の直前で止める");
const pairs = [...exitPairs(exitBoard.getNumDict()[0])];
check(pairs.map(p => p.checked.join()).join("/") === "0,5,1,6/13,14,8,9",
    "#172589 同じ局面で左上・右下の両方が候補");
check(exitBoard.solve(0) === "010", "#172589 通常解答も仮定なしで完解");
const solvedExits = ratingSummary(exits,0,{routeFollow:false});
const pairSteps = solvedExits.history.filter(s => s.code === "1G07");
check(!!solvedExits.rating && pairSteps.length === 1 && pairSteps[0].targets.join() === "0,5" &&
    pairSteps[0].draws.every(draw => draw.every(v => v === 0)), "左上だけで十分。既存の橋に×は重ねない");
const gates = "hashi/8/8/x.211j1.2.j32h1.h32h33h.1442.h4.2.21";
const gateBoard = new HashiBoard(gates);
check(gateBoard.solve(0,{routeCapacity:false,cutEnds:false,whiteAB:false}) === "091" && gateBoard.solve(0) === "010", "#172240 入口通知だけで仮定不要");
const gateSteps = ratingSummary(gates,0,{routeFollow:false});
check(!!gateSteps.rating && !gateSteps.history.some(s => s.branch), "#172240 難易度判定でも先読みなし");
for (const [gate,source,dir] of [[9,13,0],[15,14,3]]) {
    const at = gateSteps.history.findIndex(s => s.code === "1G02" && s.checked[0] === gate && s.targets.includes(source));
    const next = gateSteps.history[at+1];
    check(at >= 0 && next.code === "1221" && next.targets[0] === source && next.draws[0][dir] === 1,
        "#172240 ①中央②から左、②左③から下を確定");
}
check(!ratingSummary(gates,0,loose).history.some(s => s.code === "1G02"), "任意の白丸を孤立の根拠に使わない");
for (const grid of ["2.g212343","3g.g21242",".gg.43212","g.2g13243"]) {
    check(new HashiBoard("hashi/3/3/" + grid).solve(6) === "093", "最後の①への接続は複数解を残す " + grid);
}
const bent = "hashi/13/13/2k1k.u2i4i3y2g3g2w4g5g3i6g2g3w.g2g.y2i2i.u.k1k1";
const bentSteps = ratingSummary(bent,0);
const stalled = new HashiBoard(bent);
check(stalled.solve(0,{routeCapacity:false,singleEndPairs:false}) === "010" &&
    stalled.getResultLogArr().some(l => /^1G1[23]$/.test(l.getResultCode())), "#104173 相互通知の代わりに単一出口で完解");
check(stalled.solve(0,{routeCapacity:false,singleEndPairs:false,singleGate:false,whiteAB:false}) === "091","相互通知と単一出口を切ると#104173は未完");
const [upper,lower] = [16,19].map(id => stalled.getNumDict()[0][id]);
check(upper.getIsEndSur()[3][1] && lower.getIsEndSur()[1][1], "縦の②同士が互いに1本で行き止まり");
check(stalled.solve(0) === "010" && stalled.getNumDict()[0][16].getHands4way()[3] === 0 &&
    stalled.getNumDict()[0][19].getHands4way()[1] === 0, "相互通知で縦辺を閉じて先読みなしで完解");
const oddAt = bentSteps.history.findIndex(s => s.code === "1I31" && s.checked.join() === "4,7,6");
check(!!bentSteps.rating && oddAt >= 0 && bentSteps.history[oddAt+1].code === "1G01" &&
    bentSteps.history[oddAt+1].targets[0] === 10 && !bentSteps.history.some(s => s.branch),
    "#104173 右上の白丸が①にしか出られないので④③②が行き止まり、⑤から右へ確定");
// 部分連鎖の外の白丸B1から、末端のB2へ接続できる。D4側の入口を閉じると誤ってA4から上に引いてしまう。
const partialGate = "hashi/5/7/2.2g3g2g.gg2gg51gg32ggg64g1152g2g31";
const partialBoard = new HashiBoard(partialGate);
check(partialBoard.solve(0) === "091" && partialBoard.solve(4) === "093",
    "部分連鎖を島全体の出口制限に使わず、2通りの解を残す");
const partialReport = ratingSummary(partialGate,4,{routeFollow:false});
check(partialReport.rating === null && partialReport.history.some(s =>
    s.code === "1I31" && s.checked.join() === "6,7,10" && s.targets.join() === "4,13") &&
    !partialReport.history.some(s => s.code === "1G02" && s.targets.includes(8)) &&
    partialBoard.getNumDict()[0][8].getHands4way().join() === "0,0,1,0",
    "B3・E3・E4の両端通知は維持し、A4の①は右へ接続");
check(!ratingSummary(partialGate,4).rating, "引き継ぎでも複数解を維持");
const extra = "hashi/16/12/j2j.g1g1g2zk2g1g2g3zk3g2i41i.h2w3g2g3g2g2h2g2zl2j3zk3i3h2k1h";
check(new HashiBoard(extra).solve(0) === "010" && !!ratingSummary(extra,0).rating,
    "#167110 部分的な奇数連鎖を使い通常解答・難易度判定とも先読み不要");
const trial = "hashi/7/7/3g3g3g3m.i2g2m2g3i3m2g3g4g2";
const withAB = ratingSummary(trial,0,{routeContinuation:false});
const whiteBoard = new HashiBoard(trial);
check(whiteBoard.solve(0) === "010" && withAB.rating !== null && withAB.history.length === 15 &&
    !withAB.history.some(s => s.branch), "#17305 通常解答も難易度判定も仮定なし");
const moves = withAB.history.slice(4,7);
check(moves.map(s => s.code).join() === "1C22,1C42,1C50" &&
    moves.map(s => displayStars(s.stars!)).join() === "4.5,5.3,4.9" &&
    moves[2].targets[0] === 8 && moves[2].draws[0][2] === 1,
    "#17305 基本、交差を使う局所、広域の順で既存の星換算を適用しC5–G5を確定");
check(moves[2].reasons?.some(r => r.kind === "shortage" && r.values.join() === "12,9,2") === true &&
    moves.every(s => s.reasons?.some(r => r.kind === "whiteExits") &&
        s.reasons.every(r => !r.blue?.includes(4) && !r.orange?.includes(4))),
    "#17305 白丸は色の合計から外して出口に含める");
check(!ratingSummary(trial,0,{wideAB:false,routeContinuation:false}).rating, "広域ABを切ると未完");
check(!ratingSummary(trial,0,loose).history.some(s => /^1C[2-6]/.test(s.code)), "白丸0本許可では適用しない");
// 白丸ABを切って従来の仮定証明の検査を残す。
const summary = ratingSummary(trial,4,{whiteAB:false,routeContinuation:false});
const branch = summary.history.find(s => s.branch)?.branch;
check(!!summary.rating && branch?.terminal === "9H0" && branch.total !== undefined &&
    branch.rows.reduce((sum,row) => sum + (row.points ?? 0),0) === branch.total, "#17305 先読みの再現と加重");
check(!!branch?.rows.some(row => row.reasons?.[0].kind === "degree"), "白丸入り先読みで数字の本数制約を記録");
check(!ratingSummary(trial,0,{whiteAB:false,routeContinuation:false}).rating, "深度0では先読みを使わない");
check(HashiBoard.analyzeDifficulty("hashi/2/1/11", loose).solved, "数字だけの盤面は従来どおり");
const diagonal = "hashi/9/9/p2g2g3g.i2g.g2i.g4g.g4i.g2g4i4g6g.g4i2g.g2i4g2g2g.h.h2j";
const six = new HashiBoard(diagonal);
const steps = ratingSummary(diagonal,0).history;
const at = steps.findIndex(s => s.code === "1M00");
check(six.solve(0) === "010" && at >= 0 && six.getResultLogArr()[at].getResultCode() === "1M00" &&
    steps[at].checked.join() === "15,18" && steps[at].targets.join() === "15" &&
    steps[at].draws[0].join() === "0,2,2,0" && steps[at].stars === 2.5 &&
    at < steps.findIndex(s => s.code === "1G08" || s.code === "1G10"), "#180086 C7の②でD6の⑥の上と右に各2本");
const whiteEnd = diagonal.replace("4i2g.g2","4i.g.g2");
check(!ratingSummary(whiteEnd,0,loose).history.some(s => s.code === "1M00" && s.checked.includes(18)),
    "0本を許す白丸に数字の最低本数を要求しない");
console.log("white hint checks passed");

// 交差は必要性が分かった手で止め、2辺目を実際には引かない。
const crossingInput = "hashi/10/10/2h4h3h2h.g.q2g.g.g2g2j3l2g.h.g2l4j2g2g4g.g2q.g.h3h3h.h3";
const crossingBoard = new HashiBoard(crossingInput);
check(crossingBoard.solve(4) === "010", "#172320 完解");
const blockedBranch = crossingBoard.getResultLogArr().find(log => log.hasBranches())!.getBranches()[0];
check(blockedBranch.logs.length === 18 && blockedBranch.logs[17].getResultCode() === "9H1" &&
    blockedBranch.logs[16].getResult4wayList()[0].every(n => n === 0), "#172320 通常履歴でも交差直前で停止");
for (const mode of ["technique","lookahead"] as const) {
    const trial = ratingSummary(crossingInput,4,{},mode).history[3].branch!;
    const end = trial.rows.at(-1)!;
    const mark = end.reasons?.[0];
    check(trial.kept === 7 && trial.removed === 9 && trial.total === 91 &&
        trial.terminal === "9H1" && end.kind === "contradiction" && trial.rows.length === 18 &&
        trial.rows[16].draws[0].every(n => n === 0), "#172320 交差後の10手を記録しない");
    check(mark?.kind === "bridgeConflict" && mark.values[0] && mark.forced?.[0].join() === "22,23" &&
        mark.blocked?.[0].join() === "12,26", "F9–H9 と G5–G10 を区別");
}
const degreeCross = ratingSummary("hashi/9/9/.g3g3g3g.g2g.g.g2g3g.i.g3g3g3g3g3g3m3g3h3h3g3g3i2g3g.g2g2g.g3g3i3g3",
    4,{},"lookahead").history[7].branch!;
check(degreeCross.terminal === "9H2" && degreeCross.rows.at(-2)!.draws[0].every(n => n === 0) &&
    degreeCross.kept === 8 && degreeCross.total === 127, "#158407 数字から必須になった2辺の交差を縮約後も再現");
