import { HashiBoard } from "../solver/HashiBoard";
import { Direction } from "../common/Types";
import { treePlan, treeLimits, crossingTree, crossingChoices, nonCrossingForest, type Edge } from "../solver/SpanningTree";
import { starLabel } from "../solver/Stars";
import { Level } from "../solver/Difficulty";
import { ratingSummary } from "../solver/RatingSummary";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

const nums = (url: string) => new HashiBoard(url).getNumDict()[0];
check(!treeLimits(nums("hashi/2/1/22")).length, "余剰があれば二重橋を許す");
check(!treeLimits(nums("hashi/3/1/111")).length, "残りが不足しても全域木扱いしない");
check(!treeLimits(nums("hashi/2/1/11")).length, "上限変更がなければ記録しない");
const line = nums("hashi/4/1/1221");
const changes = treeLimits(line);
check(changes.length === 1 && changes[0].from === 1 && changes[0].to === 2 && changes[0].max === 1,
    "中央の1辺だけを制限");
line[1].setRemain1way(2, 1);
line[2].setRemain1way(0, 1);
check(!treeLimits(line).length, "同じ変更を繰り返さない");

const partial = nums("hashi/3/2/223113");
partial[1].drawTo(0, 1, partial[0].drawFrom(2, 1));
partial[1].setParentIslandId(0);
check(!treeLimits(partial).length, "島の合流だけでは余剰は減らない");
partial[5].drawTo(1, 2, partial[2].drawFrom(3, 2));
partial[5].setParentIslandId(2);
check(treeLimits(partial).some(e => e.from === 0 && e.to === 1 && e.max === 0),
    "二重橋で余剰が0になれば、別の島内でも2本目を禁止");

// ②─③の両端が残り1本ずつを同じ辺で消費する。余剰が2本なら他の二重橋は許す。
function sharedPair(input:string) {
    const line = nums(input);
    line[1].drawTo(0,1,line[0].drawFrom(2,1));
    line[1].setParentIslandId(0);
    line[1].setRemain1way(2,1);
    line[2].setRemain1way(0,1);
    return treePlan(line);
}
const shared = sharedPair("hashi/5/1/23221");
check(shared?.reserve?.reasons[0].values.join() === "2,1,1,1" &&
    shared.changes.length === 1 && shared.changes[0].from === 2 && shared.changes[0].max === 1,
    "同じ島内の1本を両端から二重計上しない");
check(!sharedPair("hashi/5/1/23232"), "余剰が残るときは別の二重橋を禁止しない");
const two = nums("hashi/6/1/243221");
two[1].drawTo(0,1,two[0].drawFrom(2,1));
two[2].drawTo(0,1,two[1].drawFrom(2,1));
two[1].setParentIslandId(0);
two[2].setParentIslandId(0);
const doubleReserve = treePlan(two);
check(doubleReserve?.reserve?.reasons[0].values[3] === 2 &&
    doubleReserve.changes.every(c => c.from >= 2 && c.max === 1), "④の残り2本を島内に確保");

const reserveUrl = "hashi/25/25/h3i2h4g6i3g2g4i3n1w3g8g2n1g4g3i1h1m2g3o1i2j1h4j3u2t4g5g4g2g2h4h6h2i3g4p2t4g4h4h4zl4g4g3g4i3g3h3j1i1zn1h5m2l6g55j2z2h3h5i2j3i1i1zk3i4h6h2k4i5g6g2o4g3i2o4g4g5g4q4g4i3s3g8g2m5g3g1g3h5g1o1h5s1g4h4g1j2h2h3z1u4h2h32h2k4k3q1i3l1j4h1i";
const reserveBoard = new HashiBoard(reserveUrl);
check(reserveBoard.solve(0,{treeReserve:false,routeContinuation:false}) === "091" && reserveBoard.solve(0,{routeContinuation:false}) === "010",
    "#6963 余剰の予約で通常求解も仮定なし");
const reserved = ratingSummary(reserveUrl,0,{routeContinuation:false});
const step = reserved.history[66];
check(reserved.history.length === 88 && !reserved.history.some(s => s.branch) &&
    step.code === "1G17" && starLabel(step.stars!,step.score!) === "★5.0（64点）" &&
    step.targets.join() === "44,45" && step.draws[0][2] === -1 &&
    step.reasons?.find(r => r.kind === "treeReserve")?.candidates?.join() === "42,41,42,43" &&
    step.reasons?.find(r => r.kind === "treeBalance")?.values.join() === "40,1" &&
    reserved.history[67].code === "1G14" && reserved.history[67].targets[0] === 13,
    "#6963 F10の二択を残しL10–N10の追加だけを禁止。続いてP3–R3が確定");

const easy = "hashi/9/9/1g1g1g1g1o2g4g3g3g3o1g1g1g1g3o3g3g4g3g3o1g1g1g1g1";
const easyReport = ratingSummary(easy, 0);
check(easyReport.rating !== null && !easyReport.history.some(s => s.code === "1G04"),
    "#5784 数字手筋と切断辺で完解するため全域木は不要");
const normalEasy = new HashiBoard(easy);
check(normalEasy.solve(0) === "010" && !normalEasy.getResultLogArr().some(l => l.getResultCode() === "1G04"),
    "通常求解でも全域木を先に使わない");
const hard = "hashi/15/15/2g2g2i2g2g2g2u3g2g2g2g2g1i2u2g2g2g3i2g2g2u2g2i2g3g1g2g2w2i2g2g2i2u2g2g2g1g2g1g2g1u2g2g2g2g2g2g2g2u2g2i2g2g2g2g2";
const report = HashiBoard.analyzeDifficulty(hard, { maxTrialDepth: 0 });
const trees = report.steps.filter(s => s.code === "1G04");
check(!HashiBoard.analyzeDifficulty(hard, { maxLevel: Level.ab }).solved, "ABまでの段階には全域木を含めない");
check(report.solvedAt === Level.spanningTree && trees.length === 1 &&
    report.steps.filter(s => s.code === "1G20").length === 4 &&
    report.steps[5] === trees[0] && trees[0].targets.length === 18 &&
    trees[0].draws.length === 18 && trees[0].draws.flat().filter(v => v < 0).length === 2,
    "#1414 両端の行き止まり制限後、第6手で残り9辺を一括制限し、島内の1辺だけ両端に×を付ける");
check(trees.every(s => report.steps[report.steps.indexOf(s) + 1].level <= Level.local),
    "全域木の適用後は数字手筋に戻る");
check(!HashiBoard.analyzeDifficulty(hard, { maxTrialDepth: 0, spanningTree: false }).solved,
    "無効化した場合は仮定が必要");
// 迂回経路で先に確定する辺も含めて、従来の全域木の点数を検証する。
const rated = ratingSummary(hard, 0, {extendedRouteCapacity:false});
const labels = rated.history.filter(s => s.code === "1G04").map(s => starLabel(s.stars!, s.score!));
check(labels.join() === "★4.5（61点）,★4.5（34点）,★4.5（29点）,★4.5（23点）",
    "入口の通知後に対象辺を再計算し、全域木は表示★4.5で素点を維持");
check(rated.rating !== null && starLabel(rated.rating.stars, rated.rating.score) === "★5.8（52点）" &&
    rated.rating.leaders.map(s => s.index + 1).join() === "5,38,36", "交差連鎖と広域ABの2手が全域木より上位");
const b = new HashiBoard(hard);
check(b.solve(0) === "010" && b.getResultLogArr().findIndex(l => l.getResultCode() === "1G04") === 5,
    "通常求解でも他の手筋が尽きてから適用");

// 横3位置・縦3位置の交差関係を全列挙し、最大集合すべての共通部分と比較する。
for (let mask = 0; mask < 512; mask++) {
    const edges: Edge[] = Array.from({length:6}, (_, i) =>
        ({a:0, b:1, dir:i < 3 ? Direction.right : Direction.down, crosses:[]}));
    for (let i = 0; i < 9; i++) {
        if (!(mask & (1 << i))) continue;
        const h = Math.floor(i / 3), v = 3 + i % 3;
        edges[h].crosses.push(v);
        edges[v].crosses.push(h);
    }
    let best = -1, all = 0, any = 0;
    for (let bits = 0; bits < 64; bits++) {
        const selected = edges.filter((_, i) => bits & (1 << i));
        if (selected.some(e => e.crosses.some(j => bits & (1 << j)))) continue;
        if (selected.length > best) {
            best = selected.length;
            all = any = bits;
        } else if (selected.length === best) {
            all &= bits;
            any |= bits;
        }
    }
    const result = crossingChoices(edges);
    const bitsOf = (set: Set<number>) => [...set].reduce((m, i) => m | (1 << i), 0);
    check(6 - result.matching === best && bitsOf(result.required) === all &&
        bitsOf(result.forbidden) === (63 ^ any), "交差の最大数・必須位置・禁止位置 " + mask);
}

for (const [url, index, count] of [
    ["hashi/9/9/h.h2t4i.h2h.g4j.g5h2g.h.h.j2h.h2j2i.g.g3i.g2", 0, 17],
    ["hashi/9/9/h2h.t.i2h2h.g2j2g2h.g2h2h.j.h2h.j.i2g.g2i.g2", 3, 14],
] as const) {
    const board = new HashiBoard(url);
    // 交差全域木の従来の適用順と星を単独で検証する。
    const treeOnly = {routeCapacity:false,whiteAB:false};
    const history = ratingSummary(url, 0, treeOnly).history;
    const step = history[index];
    check(board.solve(0,treeOnly) === "010" && board.getResultLogArr()[index].getResultCode() === "1G08" &&
        step.code === "1G08" && step.draws.length === count &&
        starLabel(step.stars!, step.score!).startsWith("★4.5"), "交差による全域木で仮定なし完解");
    check(new HashiBoard(url).solve(0, {...treeOnly,crossingTree:false}) === "091", "無効化時には仮定が必要");
    check(!ratingSummary(url, 0, {allowZeroWhite:true}).history.some(s => s.code === "1G08"),
        "0本の白を許すときは全頂点の接続を要求しない");
}

// 2つの三角形が辺を共有し、別の成分には縮約で生じる平行辺がある。
const forest = nonCrossingForest([0,1,2,3,4,5,6,5,8],
    [[0,1],[1,2],[2,0],[1,3],[3,2],[3,4],[5,6],[7,6],[6,8],[0,4],[5,8]]
        .map(([a,b],i) => ({a,b,dir:Direction.right,crosses:i < 9 ? [] : [19-i]})));
check(forest.cycles === 3 && [...forest.bridges].sort().join() === "5,8",
    "独立閉路数を全成分で合算し、交差候補と閉路上の辺を必須にしない");

const ring = "hashi/10/10/.g4h2g.g2g2g.h2g.g4g2g.h4g3g.g3p4g2g2g.h3g2g3g2g3h.g2g.g2g2j3g.g2g.g3h2g3g2g2g3h2";
const initial = crossingTree(nums(ring));
check(initial?.cycles === 1 && initial.edges.map(e => e.a).join() === "6,11,14,15,16,24,25,29,33,34",
    "#164415 外周を保留し、内側の10辺だけを確定");
const ringBoard = new HashiBoard(ring);
const ringSteps = ratingSummary(ring,4,{routeCapacity:false,whiteAB:false}).history;
check(ringBoard.solve(4,{routeCapacity:false,whiteAB:false}) === "010" && ringBoard.getResultLogArr()[3].getResultCode() === "1G09" &&
    ringSteps[3].code === "1G09" && ringSteps[3].draws.length === 10 &&
    starLabel(ringSteps[3].stars!,ringSteps[3].score!) === "★5.0（45点）" &&
    ringSteps[9].code === "1G08" && ringSteps[9].stars === 4 &&
    ringSteps.filter(s => s.branch).length === 1 && ringSteps[25].code === "1T19",
    "#164415 閉路減算の手だけを★5.0とし、先読みは26手目のみ");
const treeReasons = ringSteps[3].reasons;
check(!!treeReasons?.some(r => r.kind === "cycles" && r.values[0] === 1 && !!r.blocked?.length) &&
    treeReasons.at(-1)?.forced?.length === 10 &&
    JSON.stringify(treeReasons) === JSON.stringify(ringBoard.getResultLogArr()[3].reasons),
    "#164415 通常履歴と判定履歴の両方で閉路と必須辺を記録");
const secondRing = "hashi/9/9/.g3g3g3g.g2g.g.g2g3g.i.g3g3g3g3g3g3m3g3h3h3g3g3i2g3g.g2g2g.g3g3i3g3";
const secondSteps = ratingSummary(secondRing,0).history;
check(new HashiBoard(secondRing).solve(0) === "010" && secondSteps[5].code === "1G22" &&
    secondSteps.slice(8,11).every(s => s.code === "1G20") &&
    secondSteps[11].code === "1G09",
    "#158407 引き継ぎ1回・独立延伸3回に続く12手目の閉路減算で仮定なし完解");
console.log("spanning tree checks passed");
