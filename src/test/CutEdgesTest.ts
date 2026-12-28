import { exitPairs, deadEndPairs, cutEdges, cutEnds, oneEdgeCut, twoEdgeCut } from "../solver/CutEdges";
import { HashiBoard } from "../solver/HashiBoard";
import { Level } from "../solver/Difficulty";
import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}
const nums = (input: string) => new HashiBoard(input).getNumDict()[0];
// 2本で両端が行き止まりになる辺。最後の接続なら二重橋が必要な場合もある。
for (const url of ["hashi/3/1/2g2", "hashi/7/1/1g3g3g1"]) {
    const board = new HashiBoard(url);
    check(board.solve(0) === "010" && board.getNumDict()[0].some(n => n.getHands4way()[2] === 2)
        && HashiBoard.analyzeDifficulty(url, { maxTrialDepth: 0 }).solved, "盤面全体をつなぐ二重橋を許す");
}
function notifiedPair(url: string, count = 2) {
    const ns = nums(url);
    ns[1].drawTo(0, 1, ns[0].drawFrom(2, 1));
    ns[2].drawTo(2, 1, ns[3].drawFrom(0, 1));
    const middle = () => [...deadEndPairs(ns)].filter(p => p.from === 1 && p.to === 2);
    ns[1].setIsEndDirTrue(2, count);
    check(!middle().length, "片側の行き止まり通知では制限しない");
    ns[2].setIsEndDirTrue(0, count);
    return middle();
}
check(!notifiedPair("hashi/7/1/1g2g2g1",1).length, "①─②─②─①の最後の1本は残す");
const single = notifiedPair("hashi/7/3/1g2g2g1o1g1h",1);
check(single.length === 1 && single[0].limit === 0, "残り1本の②同士が互いに末端なら上限0");
check(!notifiedPair("hashi/7/3/1g3g3g1o1g1h",1).length, "残り2本で1本だけの通知なら閉じない");
check(!notifiedPair("hashi/7/1/1g3g3g1").length, "両側とも通知済みでも全体完成は許す");
const notified = notifiedPair("hashi/7/3/1g3g3g1o1g1h");
check(notified.length === 1 && notified[0].limit === 1 && notified[0].from === 1 && notified[0].to === 2,
    "別の数字が残る末端③同士は通知後に1回だけ制限");
// 上の2数字を1本で結ぶ。下の領域の出口が上の2数字に限られる。
function upperPair(url:string) {
    const ns = nums(url);
    ns[1].drawTo(0,1,ns[0].drawFrom(2,1));
    ns[1].setParentIslandId(0);
    return ns;
}
const twoRoots = upperPair("hashi/2/2/2222");
check([...exitPairs(twoRoots)].length === 1, "数字だけでも出口を使い切る2本目を禁止");
check(![...exitPairs(upperPair("hashi/2/2/2322"))].length, "一方に余裕があれば禁止しない");
const optional = upperPair("hashi/2/2/22..");
check([...exitPairs(optional)].length === 1 && ![...exitPairs(optional,true)].length,
    "0本許可時は未使用の白丸だけの領域をつなぐ必要がない");
const threeRoots = nums("hashi/3/2/233222");
threeRoots[1].drawTo(0,1,threeRoots[0].drawFrom(2,1));
threeRoots[2].drawTo(0,1,threeRoots[1].drawFrom(2,1));
threeRoots[1].setParentIslandId(0);
threeRoots[2].setParentIslandId(0);
check(![...exitPairs(threeRoots)].length, "3か所目の出口があれば禁止しない");
const square = nums("hashi/3/3/2g2i2g2");
check(!cutEdges(square).length, "環には切断辺がない");
// 上下それぞれを同じ島に縮約。左右の縦辺を並行辺として区別する。
square[1].setParentIslandId(0);
square[3].setParentIslandId(2);
check(!cutEdges(square).length, "並行辺は互いの迂回路");
square[3].setRemain1way(1,0);
const only = cutEdges(square);
check(only.length === 1 && only[0].from === 0 && only[0].to === 2, "逆端の禁止を反映");
const chain = nums("hashi/7/1/2g1g2g2");
check(!cutEdges(chain).length, "数字1を通過・飛び越しできず分断");
chain[1].setParentIslandId(0);
check(cutEdges(chain).length === 2, "数字単体の残り1本でも島の残りが2本以上なら候補");

const input = "hashi/13/13/3g2g1g3g1g2g3s3g1g3g5g4g1g3s3g4g3g1g3g4g3s2g1g4g2g1g3g1s1g2g5g1g2g1g2s3g1g4g3g5g4g3s3g3g3g1g2g1g2";
const board = new HashiBoard(input);
check(cutEdges(board.getNumDict()[0]).length === 34, "初期盤面の35頂点・34辺");
// 従来の仮定を検証するため、後段で代替できる塗り分けと島内消費の減算も無効にする。
const old = HashiBoard.analyzeDifficulty(input, { trialPriority:false, treeReserve:false, singleEndPairs:false, cutEdges:false, boardBalance:false, islandBalance:false, basicAB: false, extendedAB: false, localAB: false });
check(old.solved && old.steps.filter(s => s.level >= Level.trial).length === 15, "切断辺なしでは仮定15回で完解");
check(old.steps.some(s => s.code === hbc.resultCode.rc1T19 && s.targets[0] === 11 &&
    s.proof?.terminal === hbc.resultCode.rc9123 && s.proof.target === 26),
    "#156785 残り1本の孤立を仮定の証明でも再現");
const report = HashiBoard.analyzeDifficulty(input, { maxLevel:Level.cutEdge });
check(report.solved && report.solvedAt === Level.basicCutEdge && report.comparison === null, "仮定なしで完解、採点保留");
const cuts = report.steps.filter(s => s.code === hbc.resultCode.rc1G00);
check(cuts.length === 13 && cuts.every(s => s.effort === null &&
    s.draws[0].reduce((sum,n) => sum+n,0) === 1), "切断辺は1回1本、認識負荷は未設定");
check(board.solve(0) === hbc.resultCode.rc010, "通常求解も仮定なしで完解");
// 同じ四角形でも一つの②の残りが1になると、拡張だけが迂回路を除外する。
const loop = nums("hashi/3/5/1k2g2i2g2");
loop[0].execLogic([0,0,0,1]);
loop[1].drawTo(1,1,0);
loop[0].setParentIslandId(1);
check(!cutEdges(loop,"basic").length && cutEdges(loop,"extended").length === 2, "非1の残り1本は拡張だけで除外");
const easy = "hashi/9/9/1g1g1g1g1o2g4g3g3g3o1g1g1g1g3o3g3g4g3g3o1g1g1g1g1";
// 全域木で省略される切断辺を従来の順序で検証する。
const path = HashiBoard.analyzeDifficulty(easy, { singleEndPairs:false, spanningTree: false });
const normal = new HashiBoard(easy);
check(normal.solve(0, { spanningTree: false }) === "010" && normal.getResultLogArr().some(l => l.getResultCode() === "1G00"), "通常求解の基本切断辺");
const disabled = new HashiBoard(easy);
check(disabled.solve(0,{cutEdges:false, spanningTree:false}) === "010" &&
    !disabled.getResultLogArr().some(l => l.getResultCode().startsWith("1G")), "通常求解で両段階を無効化");
check(path.solvedAt === Level.local && path.counts["1G00"] === 9 && path.steps.length === 24, "#5784 の一本道");
const prefix = HashiBoard.analyzeDifficulty(easy, {maxLevel:Level.basicCutEdge, singleEndPairs:false, spanningTree:false});
check(!prefix.solved && prefix.steps.length === 10 &&
    JSON.stringify(prefix.steps) === JSON.stringify(path.steps.slice(0,10)), "基本段階までの手順一致");
const mixed = "hashi/9/9/3g3h3h2g2h3h2g3o3g2g2h24i2l2h7g2g3k2g3g1g2g3i2g2g1g2g2";
const both = HashiBoard.analyzeDifficulty(mixed);
check(both.solvedAt === Level.cutEdge && both.counts["1G00"] === 1 && both.counts["1G01"] === 1, "#4365 両段階を使う");
check(!HashiBoard.analyzeDifficulty(mixed,{maxLevel:Level.chain}).solved, "連鎖段階では拡張を使わない");
const plain = HashiBoard.analyzeDifficulty(mixed,{cutEdges:false});
check(!plain.counts["1G00"] && !plain.counts["1G01"], "両段階を無効化");
// 入口の通知は橋を引く切断辺手筋とは別に検証する。

// 左上から下に1本。下段から右を経由して引き元に戻れる間は末端ではない。
for (const count of [1, 2]) {
    const cells = nums("hashi/2/2/" + (count + 1) + "232");
    cells[2].drawTo(1, 1, cells[0].drawFrom(3, 1));
    check(!cutEnds(cells), "裏から回り込める");
    cells[3].setRemain1way(0, 0);
    const end = cutEnds(cells);
    if (!end) throw new Error("入口を検出できない");
    check(end.checked.join() === "0,2" && end.count === count && end.targets.length === 1 &&
        end.targets[0].id === 1 && end.targets[0].dir === 0, "引き元から見た左方向に残り本数を通知");
    if (count === 2) {
        cells[1].setRemain1way(0, 1);
        check(!cutEnds(cells), "上限1本では残り2本を使い切れない");
    } else {
        cells[1].setIsEndDirTrue(0, 1);
        check(!cutEnds(cells), "通知済みの方向を再登録しない");
    }
}

// 入口の奥にある①は領域に含むが、そこを通って引き元へは戻れない。
const leaf = nums("hashi/3/2/222211");
leaf[3].drawTo(1, 1, leaf[0].drawFrom(3, 1));
const leafEnd = cutEnds(leaf);
check(leafEnd?.count === 1 && leafEnd.targets[0].id === 1 && leafEnd.targets[0].dir === 0 &&
    leafEnd.checked.join() === "0,3,4", "①を通る見かけの迂回路を除外");
const bypass = nums("hashi/3/2/222222");
bypass[3].drawTo(1, 1, bypass[0].drawFrom(3, 1));
check(!cutEnds(bypass), "確定橋を持つ残り1本の②からは迂回できる");

// 右の③を入口とする。白丸から左上に抜けられる場合は2本目を末端扱いしない。
function whiteRear(top: string) {
    const ns = nums("hashi/2/3/" + top + ".3322");
    ns[3].drawTo(1,1,ns[1].drawFrom(3,1));
    ns[3].drawTo(0,1,ns[2].drawFrom(2,1));
    ns[2].setParentIslandId(1);
    ns[3].setParentIslandId(1);
    return cutEnds(ns);
}
check(!!whiteRear("1")?.targets.some(t => t.id === 2 && t.dir === 2),
    "背後の白丸からは①にしか出られないため右の③に追加1本で末端");
check(!whiteRear("2")?.targets.some(t => t.id === 2 && t.dir === 2),
    "白丸から②を経由して迂回できる場合は通知しない");

const p173614 = "hashi/10/10/m3g2q2i1g2s2h1h4g2zg2h2h2s2h3h3g1";
const right = HashiBoard.analyzeDifficulty(p173614, { routeFollow:false, maxLevel: Level.cutEnd });
const at = right.steps.findIndex(s => s.code === "1G02" && s.checked[0] === 11 && s.targets.includes(10));
check(right.solved && at >= 0 && right.steps[at].checked.includes(6) && right.steps[at].checked.includes(15) &&
    right.steps[at + 1].code === "1226" && right.steps[at + 1].targets[0] === 10 &&
    right.steps[at + 1].draws[0][3] === 1, "#173614 中央②の右も行き止まりとなり下へ1本");
const normalRight = new HashiBoard(p173614);
check(normalRight.solve(0,{routeFollow:false}) === "010" && normalRight.getResultLogArr().some(l =>
    l.getResultCode() === "1226" && l.getTargetNumIdList()[0] === 10 && l.getResult4wayList()[0][3] === 1) &&
    !normalRight.getResultLogArr().some(l => /^1C[2-6]/.test(l.getResultCode())),
    "#173614 通常求解でもAB原理を使わず中央②から下へ確定");

const gateInput = "hashi/7/7/2g1g2g3g2g3g1n3h3h3n1g3g2g2g3g3g3";
const gateReport = HashiBoard.analyzeDifficulty(gateInput, { routeFollow:false, maxTrialDepth: 0 });
const index = gateReport.steps.findIndex(s => s.code === "1G02");
const notice = gateReport.steps[index];
check(gateReport.solved && notice?.checked[0] === 8 && notice.targets.join() === "7,9" &&
    notice.draws.every(draw => draw.every(v => v === 0)), "#172158 一つの入口を両側へ通知");
check(gateReport.steps[index + 1].code === "1221" && gateReport.steps[index + 1].targets[0] === 7,
    "通知後は数字手筋を再判定");
const normalGate = new HashiBoard(gateInput);
check(normalGate.solve(0,{routeFollow:false}) === "010" && normalGate.getResultLogArr().some(l => l.getResultCode() === "1G02"),
    "通常求解にも反映");
check(!HashiBoard.analyzeDifficulty(gateInput, { cutEnds: false }).counts["1G02"], "入口通知を単独で無効化");
// 既存橋の2本目まで末端扱いすると奇数連鎖の通知と重なり、誤って矛盾する。
const existing = HashiBoard.analyzeDifficulty("hashi/4/3/352243254532", { maxTrialDepth: 0, wideAB: false });
check(existing.result === "091" && !existing.steps.some(s => s.code === "1G02" && s.targets.includes(10)), "既存橋への追加は通知しない");
// 上下をそれぞれ島にして、左右の縦辺だけを出口にする。
function pairOfIslands(grid: string) {
    const cells = nums("hashi/2/2/" + grid);
    for (const id of [0, 2]) {
        cells[id + 1].drawTo(0, 1, cells[id].drawFrom(2, 1));
        cells[id + 1].setParentIslandId(id);
    }
    return cells;
}
// 既存の橋で島がつながっていても、唯一の境界なら2本目を確定できる。
function narrowLink(input: string) {
    const ns = nums(input);
    ns[1].drawTo(0, 1, ns[0].drawFrom(2, 1));
    ns[2].drawTo(2, 1, ns[3].drawFrom(0, 1));
    return ns;
}
const even = narrowLink("hashi/7/1/1g3g3g1");
check(oneEdgeCut(even)?.add === 2, "偶数側の出口は2本");
even[2].drawTo(0, 1, even[1].drawFrom(2, 1));
even.forEach(n => n.setParentIslandId(0));
check(oneEdgeCut(even)?.add === 1 && oneEdgeCut(even)?.total === 2, "島に縮約せず2本目を追加");
const odd = nums("hashi/7/5/2g2q2g3g3g2q2g2");
check(oneEdgeCut(odd)?.total === 1, "奇数側の出口は1本");
odd[4].drawTo(0, 1, odd[3].drawFrom(2, 1));
check(oneEdgeCut(odd)?.add === 0, "1本引いた後は2本目だけを禁止");
odd[3].setRemain1way(2, 0);
check(!oneEdgeCut(odd), "上限が確定済みの辺は再検出しない");
check(!oneEdgeCut(nums("hashi/3/3/3g3i3g3")), "環は1辺カットにならない");
check(!oneEdgeCut(nums("hashi/3/1/1g2")), "総和が奇数の盤面から確定しない");

const p3756 = "hashi/18/18/y1g2g2g3z1g2g2g3h3g2g2g2z2g3g1g3h3g2g5g2x3g4g2i2h2g1g2g1z1g2g3g2l2h6h3l2g3g2g2z1g3g2g2h2g1i4g3x3g2g1g4h3g2g2g2z4g3g2g3h2g1g3g2z2g1g3g2h";
const central = HashiBoard.analyzeDifficulty(p3756, { routeCapacity:false, cutPreview: "C" });
const oldCentral = HashiBoard.analyzeDifficulty(p3756, { routeCapacity:false, cutPreview: "C", oneEdgeCut: false });
check(central.solved && oldCentral.solved && central.steps.filter(s => s.ab).length === 8 &&
    oldCentral.steps.filter(s => s.ab).length === 16, "#3756 偶奇判定によるAB手順の短縮");
const beforeOne = HashiBoard.analyzeDifficulty(p3756, { routeCapacity:false, maxLevel: Level.twoEdgeCut });
const firstOne = central.steps.findIndex(s => s.level === Level.oneEdgeCut);
check(firstOne === beforeOne.steps.length && !beforeOne.steps.some(s => s.level === Level.oneEdgeCut),
    "#3756 2辺カットまでの手筋を使い切ってから1辺カットの偶奇を適用");
check(central.steps[firstOne].reasons?.[0].kind === "cutSum" &&
    central.steps[firstOne].reasons?.at(-1)?.kind === "parityOne", "1辺カットの元の数字の合計を記録");
check(central.steps[firstOne].code === "1G05" && central.steps[firstOne].targets.join() === "20,21" &&
    central.steps[firstOne + 2].code === "1G05" && central.steps[firstOne + 2].targets.join() === "33,34" &&
    central.steps[firstOne + 3].targets[0] === 33 && central.steps[firstOne + 3].draws[0][3] === 1,
    "#3756 2本目の禁止を2回使い、中央の下を使い切る");
const normal3756 = new HashiBoard(p3756);
check(normal3756.solve(1) === "010" && normal3756.getResultLogArr().filter(l => l.getResultCode() === "1G05").length === 2,
    "#3756 通常解答でも1辺カットを適用");
const evenCut = twoEdgeCut(pairOfIslands("2222"));
check(evenCut?.limit === 1 && evenCut.other.limit === 1 && evenCut.from !== evenCut.other.from &&
    evenCut.region.length === 2, "並行辺を区別し、偶数ならどちらも1本必要");
const oddPair = pairOfIslands("2323");
oddPair[3].setRemain1way(1, 1);
check(!twoEdgeCut(oddPair), "奇数で出口上限が1本ずつなら片方を決めない");
check(!twoEdgeCut(pairOfIslands("3333")), "2本ずつ引ければ一方を0本にできる");
const mixedLimits = twoEdgeCut(pairOfIslands("2424"));
check(mixedLimits?.from === 1 && mixedLimits.to === 3 && mixedLimits.limit === 2 && mixedLimits.other.limit === 1,
    "上限1と2なら、2本引ける側のみ必須");
check(!twoEdgeCut(nums("hashi/3/1/121")), "元から切断辺の2本は対象外");
const broken = pairOfIslands("2222");
broken[0].setRemain1way(3, 0);
broken[3].setRemain1way(1, 0);
check(!oneEdgeCut(broken), "分断済みの盤面では1辺カットを適用しない");
check(!twoEdgeCut(broken), "既に分断した盤面では確定しない");

const p100206 = "hashi/21/21/2g3h2i3g2i3h4g3zg3i3g2h3g2h3g2i2zi2g5g4g2i3g2g2g3h3j3j2j3j3h4g5g2g3i3g2g5g3q1g1s3g2g2i2g2g3j3g6j2g3g4g2j2g3k2j3j2k1g2j1g5g4g2j3g2j2g2g2i2g1g2s3g2q2g4g4g3i3g3g5g2h2j3j2j3j2h2g4g4g2i3g2g2g2zi3i2g2h2g2h3g3i2zg2g3h3i2g4i2h3g3";
const withChain = HashiBoard.analyzeDifficulty(p100206, { routeCapacity:false, maxTrialDepth: 0, twoEdgeCut: false });
check(withChain.solved && withChain.steps.some(s => s.code === "1G01" && s.targets[0] === 10 && s.draws[0][2] === 1),
    "#100206 奇数連鎖を通過せず拡張切断辺でG3–J3を確定");
// 連鎖を使わない場合は元の2辺カットの根拠も検証する。
const pairReport = HashiBoard.analyzeDifficulty(p100206, { routeCapacity:false, maxTrialDepth: 0, parityChains: false });
check(pairReport.steps.some(s => s.code === "1G03" && s.reasons?.[0].kind === "parityTwo" &&
    s.reasons[0].values[0] % 2 === 0 && s.reasons[0].candidates?.length === 2), "2出口と偶数の残り本数");
check(pairReport.solved && pairReport.steps.some(s => s.code === "1G03" &&
    s.targets[0] === 10 && s.draws[0][2] === 1 && s.checked.includes(2)),
    "#100206 右上の2辺カットからG3–J3を確定して完解");
check(!pairReport.steps.some(s => s.level === Level.oneEdgeCut),
    "#100206 2辺カットまでで進める間は1辺カットの偶奇を使わない");
const withoutPair = {routeCapacity:false, maxTrialDepth:0, twoEdgeCut:false, parityChains:false};
check(!HashiBoard.analyzeDifficulty(p100206, {...withoutPair, treeReserve:false}).solved,
    "2辺カットと島内消費の減算なしでは先読みが必要");
const substitute = HashiBoard.analyzeDifficulty(p100206, withoutPair);
check(substitute.solved && substitute.steps.some(s => s.code === "1G17"),
    "#100206 2辺カットを省いた場合は島内消費の減算で代替できる");
check(new HashiBoard(p100206).solve(0) === "010", "通常求解でも先読み不要");

// 共有する出口の合計が残り本数を超える配分と、使い切りで孤立する配分を分ける。
const shared = twoEdgeCut(nums("hashi/2/2/2222"))?.extra;
check(!!shared?.bounds.every(b=>b.min===1 && b.max===1) &&
    shared.rejected.some(r=>r.kind==="cutOver") && shared.rejected.some(r=>r.kind==="cutClosed"),
    "共有端点の二重消費を禁止");
const oddBound = twoEdgeCut(nums("hashi/2/2/3322"))?.extra;
check(!!oddBound?.bounds.some(b=>b.min===0 && b.max===1 && b.limit===2), "奇数の2出口で上限だけを更新");
check(!twoEdgeCut(nums("hashi/2/2/22.2")), "次数の定まらない白丸には偶奇を使わない");
const p3792 = "hashi/22/22/zi3g2g3g1g3j2j1zk2g1g5g2g2m1zm2g3g2g3g2k1r1g2g4g2g2n3g2g2g2g2g1v4g2g1g2g3n4g2g2g2g4g2v3g1g2g3g2t1g2g3g3g4g2g3n3g2g3g3g2x2g3g3g3g5n3g2g3g2g1r1k3g2g3g2g2zm1m2g2g2g1g2zk1j2j3g2g2g4g2zzl";
const initial = twoEdgeCut(nums(p3792));
check(initial?.region.length===25 && !!initial.extra?.bounds.every(e=>e.min===1 && e.max===1) &&
    initial.extra.rejected.length===3, "#3792 初期盤面で2本ずつの上限から1本ずつに確定");
check(!twoEdgeCut(nums(p3792),false), "#3792 偶奇だけでは初手で決まらない");
const joined = HashiBoard.analyzeDifficulty(p3792,{maxTrialDepth:0});
const joinedCut = joined.steps.find(s=>s.code==="1G15");
check(joined.solved && !joined.steps.some(s=>s.ab) && joinedCut?.targets.join()==="5,63" &&
    joinedCut.draws.every(d=>d[3]===1) && !!joinedCut.reasons?.some(r=>r.kind==="cutClosed" && r.orange?.includes(81)),
    "#3792 両方の縦辺を確定し、ABも仮定も使わず完解");
const parityOnly = HashiBoard.analyzeDifficulty(p3792,{maxTrialDepth:0,cutAllocations:false,routeContinuation:false});
check(parityOnly.solved && parityOnly.steps.filter(s=>s.ab).length===5 &&
    !parityOnly.steps.some(s=>s.code==="1G15"), "#3792 旧手順の比較");
console.log("cut edge checks passed");
