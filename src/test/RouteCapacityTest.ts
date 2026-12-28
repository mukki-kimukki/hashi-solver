import { stepBreakdown } from "../input/ScoreDetails";
import { routeBreakdown } from "../solver/TechniqueScoring";
import { routeEffort } from "../solver/StepEffort";
import { Level } from "../solver/TechniqueStages";
import { HashiBoard } from "../solver/HashiBoard";
import { ratingSummary } from "../solver/RatingSummary";
import { displayStars } from "../solver/Stars";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

const ring = "hashi/10/10/.g4h2g.g2g2g.h2g.g4g2g.h4g3g.g3p4g2g2g.h3g2g3g2g3h.g2g.g2g2j3g.g2g.g3h2g3g2g2g3h2";
const board = new HashiBoard(ring);
const result = ratingSummary(ring,0,{routeContinuation:false});
const moves = result.history.filter(s => s.code === "1G10" || s.code === "1G11");
check(board.solve(0) === "010" && !!result.rating && !result.history.some(s => s.branch) &&
    moves.length === 6 && moves.map(s => displayStars(s.stars!)).join()==="4.2,4,4.3,4.4,4.3,4.2",
    "#164415 数字の本数と接続だけで先読み不要、経路制限の距離を反映");
check(moves.every(s => s.reasons?.some(r => r.kind === "capacity" && r.orange?.length === 1)) &&
    moves.some(s => s.reasons?.at(-1)?.kind === "detour") &&
    moves.some(s => s.reasons?.some(r => r.kind === "split")), "#164415 本数不足と迂回・分断の根拠");
const added = moves.filter(s => s.code === "1G10");
check(added.length === 2 && added.every(s => [26,27,35,30].every(id => s.checked.includes(id))) &&
    added[0].targets[0] === 32 && added[0].draws[0][2] === 1 &&
    added[1].targets[0] === 24 && added[1].draws[0][3] === 1,
    "#164415 H8の③を塞ぐG7–I7–I9を通り道から外し、B9–D9・B7–B9を確定");
check(board.solve(0,{routeCapacity:false,whiteAB:false}) === "091", "#164415 経路制限と白丸ABを無効にすると先読みが必要");
check(!ratingSummary(ring,0,{allowZeroWhite:true}).history.some(s => /^1G1[014]$/.test(s.code)),
    "任意接続の白丸を必須扱いしない");

const example = "hashi/15/15/3i4g3g3g4g2i3g2g2i1g2h22i1g2g2g2g2i2g2g5i2g3i3l3h4g3g4g2j2h2g2l1g2g1h2g3g33k3h4g1j2g1g4g2j2h2n3g4h3g2i3g1s2h4g1h34h4g3g2h2g4n1h4g2i1h2g3g4j4g3";
// 直前の段階で止めた履歴から1手だけ進め、数字の再検査を飛ばさないことを確認。
for (const [url, index, sequence] of [
    [example, 22, "1G11,1G14,1X01"],
    [ring, 3, "1G11,1301,1I31"],
] as const) {
    const until = (maxLevel: Level) => HashiBoard.analyzeDifficulty(url, {maxLevel, maxTrialDepth: 0})
        .steps.map(step => step.code);
    const before = until(Level.oneEdgeCut);
    const after = until(Level.routeCapacity);
    check(before.length === index && after.slice(0,index).join() === before.join(), "経路制限の解禁前の履歴");
    check(after.slice(index,index+3).join() === sequence, "経路制限後の再開順 " + sequence);
}

const ex = ratingSummary(example,0);
const first = ex.history.find(s => s.code === "1G11");
check(!!ex.rating && first?.targets.join() === "47,48" && first.draws[0][2] === -1 &&
    first.draws[1][0] === -1 && first.checked.includes(38) &&
    !ex.history.some(s => /^1C[2-6]/.test(s.code)),
    "#3883 AB原理の前にA10–J10を両端から禁止");
const route = ex.history[23];
check(route.code === "1G14" && displayStars(route.stars!) === 5 &&
    route.targets.join() === "20" && route.draws[0][3] === 1 &&
    route.reasons?.some(r => r.kind === "terminalIslands" && [6,7,18].every(i => r.orange?.includes(i))) === true,
    "#3883 左上の232を通過候補から外し、24手目にF4–F7を確定");
check(!!ex.rating && displayStars(ex.rating.baseStars) === 4.7 && displayStars(ex.rating.stars) === 5 &&
    ex.details.some(s => s.includes("迂回経路") && s.includes("★5.0")), "#3883 迂回経路を根拠に問題を★5.0に補正");
check(ex.history[18].code === "1I31" && route.endDependencies.join() === "18" &&
    route.baseScore === 32 && route.score === 39.8 && ex.rating?.score === 39.8,
    "#3883 24手目は19手目の奇数連鎖を一度だけ継承する");
const passage = ex.explanations[23].passage;
check(passage?.depth===3 && passage.merges===1 && passage.multipleCrossings && passage.inherited &&
    stepBreakdown(ex,23).stars.some(s=>s.label.includes("合流1か所")), "#3883 上下の迂回、複数交差と232連鎖");
const limits = route.reasons?.filter(r => r.kind === "routeLimit");
check(!!limits?.some(r => r.orange?.[0] === 9 && r.values.join() === "1,0") &&
    limits.some(r => r.orange?.[0] === 25 && r.values.join() === "3,1" && r.blocked?.length === 3),
    "#3883 上回りはJ2の①が孤立、下回りはK5の④の3方向が塞がる");
const normal = new HashiBoard(example);
check(normal.solve(0) === "010" && normal.getResultLogArr()[24].getResultCode() === "1G14",
    "#3883 通常求解でも迂回路の本数制限を適用");
check(!ratingSummary(example,0,{},"lookahead").history.some(s => s.code === "1G14"),
    "先読み優先では拡張経路判定も省く");
const p7143 = "hashi/17/17/3i3i3g3g3i3g3g2g4i3g2g2g3y3h1h2h1g2h2g3h3g3k4h2g2m4g2h2h2g3h2x2g2g3g3h1g2g2g3n5h3g2j3g3i1l3g3h4h2h4g3g3m3i2g2i2i2g6h1l2g3g3g2g3h2h3g2k2g4k1g1i3g3i3g2i2g3g3i3g2i1g3i3";
const second = ratingSummary(p7143,0).history.find(s => s.code === "1G11");
check(second?.targets.join() === "73,74" && second.draws.every(row => row.every(v => !v)),
    "#7143 2本目だけを禁止する場合は既存の橋に×を描かない");
// 連鎖を外すと別の辺が先に見つかるが、元の3辺も引き続き確定できる。
const independent = ratingSummary("hashi/22/22/zi3g2g3g1g3j2j1zk2g1g5g2g2m1zm2g3g2g3g2k1r1g2g4g2g2n3g2g2g2g2g1v4g2g1g2g3n4g2g2g2g4g2v3g1g2g3g2t1g2g3g3g4g2g3n3g2g3g3g2x2g3g3g3g5n3g2g3g2g1r1k3g2g3g2g2zm1m2g2g2g1g2zk1j2j3g2g2g4g2zzl",0)
    .history.filter(s => s.code === "1G14");
check(independent.length === 3 && independent.every(s => !s.endDependencies.length && s.score === s.baseScore),
    "#3792 迂回経路の探索順が変わっても不要な連鎖を継承しない");
console.log("route capacity checks passed");

const loop = "hashi/9/9/2i2g2g2o2i2i2o2g2g2g2g2o2k2g2o2g2i2g2";
const loopBoard = new HashiBoard(loop);
check(loopBoard.solve(0,{loopCapacity:false}) === "091" && loopBoard.solve(0) === "010",
    "#172420 単一ループの判定で仮定なしで完答");
const solvedLoop = ratingSummary(loop,0);
const sixth = solvedLoop.history[5];
check(solvedLoop.history.length === 16 && !solvedLoop.history.some(s => s.branch) &&
    solvedLoop.history[4].code === "1C50" && sixth.code === "1G16" &&
    sixth.targets[0] === 7 && sixth.draws[0][2] === 1 && displayStars(sixth.stars!) === 5,
    "#172420 広域ABの後、6手目にH–Iを★5.0で確定");
check(sixth.reasons?.find(r => r.kind === "loopPath")?.blue?.join() === "2,3,6" &&
    sixth.reasons?.find(r => r.kind === "loopExits")?.candidates?.join() === "9,10,12,13,16,17" &&
    sixth.reasons?.filter(r => r.kind === "loopFull").length === 2 &&
    sixth.reasons?.find(r => r.kind === "conflict")?.blocked?.join() === "12,13",
    "#172420 C–D–Gを除くとJ・Qの完成とM–Nの交差で3出口を失う");
check(!ratingSummary(loop,0,{routeCapacity:false}).history.some(s => s.code === "1G16"),
    "経路判定を無効化したときは単一ループ判定も使わない");

const continued = ratingSummary(ring,0);
const forward = continued.history[8];
check(forward.code==="1G19" && forward.reasons?.at(-1)?.forced?.join()==="31,40" &&
    continued.rating !== null, "#164415 目標へ延伸できる唯一の出口J8–J10を確定");
check(!ratingSummary(ring,0,{allowZeroWhite:true}).history.some(s=>/^1G(19|20)$/.test(s.code)),
    "白丸の0本許可時には目標を必須扱いしない");
const squares = "hashi/10/10/2h4h3h2h.g.q2g.g.g2g2j3l2g.h.g2l4j2g2g4g.g2q.g.h3h3h.h3";
const squareResult = ratingSummary(squares,4);
const cap = squareResult.history[4];
check(cap.code==="1G20" && cap.targets.join()==="4,9" && cap.draws.every(row=>row.every(n=>!n)) &&
    cap.reasons?.filter(r=>r.kind==="routeReserve").length===5 &&
    cap.reasons.at(-1)?.values[0]===1, "#172320 5辺を延伸し、C2–C4は1本まで。×は描かない");
const repeat = new HashiBoard(squares);
const hands = ()=>repeat.getNumDict()[0].map(n=>n.getHands4way().join()).join();
check(repeat.solve(4)==="010", "延伸ありで完解");
const finalHands=hands();
check(repeat.solve(4,{routeContinuation:false})==="010" && hands()===finalHands &&
    !repeat.getResultLogArr().some(s=>/^1G(19|20)$/.test(s.getResultCode())), "予約は次の求解に残らない");
check(!ratingSummary(squares,4,{},"lookahead").history.some(s=>/^1G(19|20)$/.test(s.code)),
    "先読み優先は延伸を省く");

const nearby = new HashiBoard("hashi/9/1/2g2g2g2g2").getNumDict()[0];
const basic = routeEffort(nearby,[
    {kind:"routeGoal",values:[],blue:[0],orange:[4]},
    {kind:"routeSpent",values:[],orange:[2],blocked:[[1,2]]},
    {kind:"routeForward",values:[],forced:[[0,1]]}
]);
check(basic.routeLoad.distance===1 && !basic.effort.hints.includes(4) &&
    displayStars(routeBreakdown(basic.routeLoad,basic.effort.cost).stars)===2.5,
    "遠い目標を選んだだけなら隣接型のまま");
check([1,2,3,4,5,6,7].map(distance=>displayStars(routeBreakdown({distance,reserved:0,crossings:0},6).stars))
    .join()==="2.5,3.5,4,4.5,4.8,5,5", "距離別の表示基準");
check(routeBreakdown({distance:1,reserved:4,crossings:0},6).range===5, "延伸が長ければ辺数＋1");
const load = squareResult.explanations[4].routeLoad;
check(load?.distance===7 && load.reserved===5 && load.crossings===3 && displayStars(cap.stars!)===5.4 &&
    stepBreakdown(squareResult,4).stars.some(r=>r.label.includes("交差3組") && r.value==="＋0.1"),
    "#172320 重複する交差を除き、離れた根拠までの距離を表示");
check([8,10,11].map(i=>displayStars(continued.history[i].stars!)).join()==="4.6,3.6,4.8",
    "#164415 橋の確定と使い切り禁止に共通の距離換算を使う");

const withExtension = ratingSummary(p7143,0,{routeFollow:false});
const short = withExtension.explanations[83].passage;
const long = withExtension.explanations[92].passage;
check(short?.inherited===true && long?.inherited===true && short.depth===0 && short.merges===0 &&
    long.depth===3 && long.merges===2 && withExtension.guarantee?.index===92 &&
    [83,92].map(i=>displayStars(withExtension.history[i].stars!)).join()==="4.1,5.2",
    "#7143 同じ通知を利用しても、1辺で破綻する84手目と複数の経路を追う93手目を区別");

const inherited = "hashi/6/6/2g2g2j1g.3g.g.j.g3h2g1g3h3g2";
const follow = ratingSummary(inherited,0);
for (const [i,source,edge] of [[9,7,"9,14"],[10,10,"5,6"]] as const) {
    const s = follow.history[i];
    check(s.code==="1G21" && s.reasons?.[0].kind==="routeSource" && s.reasons[0].values[0]===source &&
        s.reasons[1].kind==="routeGoal" && s.reasons[1].orange?.join()==="6,10" &&
        s.reasons.at(-1)?.forced?.join()===edge && displayStars(s.stars!)===2 &&
        stepBreakdown(follow,i).stars.some(r=>r.value==="固定 ★2.0"), "#172589 同じ目標へ2回延伸");
}
check(follow.history[6].code==="1G00" && follow.history[7].code==="1I12" && follow.history[8].code==="12112" &&
    follow.history.length===15 && displayStars(follow.rating!.stars)===2.7, "#172589 数字と島を優先してから方向を継承");
const again = new HashiBoard(inherited);
for (const routeFollow of [true,false,true]) {
    check(again.solve(0,{routeFollow})==="010" &&
        again.getResultLogArr().filter(l=>l.getResultCode()==="1G21").length===(routeFollow?2:0),
        "再求解で引き継ぎを初期化");
}
check(!ratingSummary(inherited,4,{},"lookahead").history.some(s=>/^1G2[12]$/.test(s.code)),
    "先読み優先では引き継ぎを省く");
const followCap = ratingSummary(p7143,0).history[21];
check(followCap.code==="1G22" && displayStars(followCap.stars!)===2 && followCap.reasons?.[0].values[0]===16,
    "#7143 使い切り禁止も固定★2.0");
