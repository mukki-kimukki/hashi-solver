import { HashiBoard } from "../solver/HashiBoard";
import { wideBalance } from "../solver/WideBalance";
import { abBalance } from "../solver/AB";
import { abStars, displayStars, fiveStarReason } from "../solver/Stars";
import { ratingSummary } from "../solver/RatingSummary";

function check(ok: boolean, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

const square = new HashiBoard("hashi/3/2/221221").getNumDict()[0];
const basic = abBalance(square);
check(basic?.kind === "basicAB" && basic.from === 1 && basic.to === 2 && basic.min === 1,
    "外に未接続の長方形は両色から最低1本ずつ必要");
check(!abBalance(square, { basicAB: false, localAB: false }), "差が0のとき拡張は発動しない");
check(!abBalance(new HashiBoard("hashi/2/2/2222").getNumDict()[0]), "盤面全体には出口不要");

const linked = new HashiBoard("hashi/3/2/231221").getNumDict()[0];
linked[2].drawTo(0, 1, linked[1].drawFrom(2, 1));
const block = abBalance(linked);
check(block?.kind === "basicAB" && block.from === 4 && block.to === 5 && block.max === 0,
    "既存橋で接続済みなら追加の出口は不要。残り合計が等しく片色は外に出られない");

const p3279 = "hashi/11/11/2g3g4g3i2s4g2g5g2g4q3g4i2w4i3g3g3q2g3g4g5i2s2g2g3g2h";
const steps = ratingSummary(p3279, 0).history;
check(steps.some(s => s.code === "1C32" && s.checked.join() === "1,2,5,6" &&
    s.name === "拡張AB原理で上限を1本に限定"), "長方形の差から上限を決定");
check(steps.some(s => s.code === "1C40" && s.checked.join() === "1,2,3,5,6,7"), "辺から拡大");
const crossing = steps.find(s => s.code === "1C40" && s.reasons?.some(r => r.kind === "exclusive"));
check(crossing?.reasons?.[0].kind === "colors" &&
    crossing.reasons.filter(r => r.kind === "without").length === 2 &&
    crossing.reasons.at(-1)?.forced?.length === 1, "#3279 交差の両場合と共通の結論を記録");
const p3292 = "hashi/13/13/2g3g4i2g3g3u3g2g2g5g4u3g4i5i2g4s3g2g4g3g2g4g2s4i3i5i4u2g5g5g3g4g4s2i3g3i4g2";
const local = ratingSummary(p3292, 0, { basicAB: false, extendedAB: false }).history.find(s => s.code === "1C40");
check(local?.checked.join() === "1,2,3,6,7" && local.targets[0] === 6 &&
    local.draws[0].join() === "0,0,0,1", "局所だけでも角の5数字からB2の下に1本");

// #3292 F5で交差するF4→F6とG5→E5は合計最大2本。F3の外向き候補を両方消せる。
const cross = HashiBoard.analyzeDifficulty(p3292, { maxTrialDepth: 0 });
check(cross.solved, "交差を考慮して#3292を仮定なしで完解");
for (const pair of ["14,13", "14,10"]) {
    check(cross.steps.some(s => s.code === "1C41" && s.checked.join() === "14,15,21,22,26" &&
        s.targets.join() === pair), "交差のどちらを使ってもF3から外には出せない " + pair);
}
check(cross.steps.some(s => s.code === "1C40" && s.targets[0] === 21 && s.draws[0].join() === "2,0,0,0"),
    "F4からE4に2本確定");
check(new HashiBoard(p3292).solve(0) === "010", "通常求解でも交差を考慮");

const p3396 = "hashi/11/11/2g3g3g3g2g2s3g2g3g3g3q3g2g3g2g2g3q2g3i3g3g3q3g2g3g2g2g4q2g3g2i3g2";
const off = { basicAB: false, extendedAB: false, localAB: false };
check(!HashiBoard.analyzeDifficulty(p3396, { maxTrialDepth: 0, ...off }).solved, "従来は仮定が必要");
check(HashiBoard.analyzeDifficulty(p3396, { maxTrialDepth: 0 }).solved, "仮定なしで完解");
check(new HashiBoard(p3396).solve(0) === "010", "通常求解にも反映");
// #3279 紫同士のD1–F1は残り合計の差を2増やす。長方形だけでは未完。
const wide = HashiBoard.analyzeDifficulty(p3279, { maxTrialDepth: 0 });
check(!HashiBoard.analyzeDifficulty(p3279, { wideAB: false, maxTrialDepth: 0 }).solved,
    "広域ABを切ると従来の局所ABまで");
check(wide.steps.some(s => s.code === "1C51" && s.reasons?.some(r =>
    r.kind === "shortage" && r.values[0] - r.values[1] > r.values[2])), "広域ABの収支不足を記録");
check(wide.solved && wide.steps.some(s => s.code === "1C51" && s.targets.join() === "3,4"),
    "同色間の橋の禁止から仮定なしで完解");
check(new HashiBoard(p3279).solve(0) === "010", "通常求解の広域AB");

// B1–B3 と A2–C2 は交差。1数字の複数方向の合計上限を組み合わせる。
const tiny = new HashiBoard("hashi/4/3/12g11g32g231").getNumDict()[0];
const adj = tiny.map(n => n.getSurNumId());
check(!wideBalance(tiny, adj, false), "交差を考えない配分では確定しない");
const forced = wideBalance(tiny, adj, true);
check(forced?.reasons?.filter(r => r.kind === "omit").length === 2, "交差連鎖で両方の場合を記録");
check(forced?.kind === "crossingChain" && forced.from === 4 && forced.to === 5 &&
    forced.min === 1 && forced.max === 2, "交差制約と本数上限でC2からD2へ最低1本");

const p3883 = "hashi/15/15/3i4g3g3g4g2i3g2g2i1g2h22i1g2g2g2g2i2g2g5i2g3i3l3h4g3g4g2j2h2g2l1g2g1h2g3g33k3h4g1j2g1g4g2j2h2n3g4h3g2i3g1s2h4g1h34h4g3g2h2g4n1h4g2i1h2g3g4j4g3";
check(!HashiBoard.analyzeDifficulty(p3883, { extendedRouteCapacity:false, maxTrialDepth: 0, crossingChain: false }).solved,
    "広域ABだけでは未完");
const chain = ratingSummary(p3883, 0, {extendedRouteCapacity:false});
check(!chain.warning && chain.history.some(s => s.code === "1C62" &&
    s.name === "AB原理の交差連鎖で上限を1本に限定"), "交差連鎖で上限を絞って完解");
check(new HashiBoard(p3883).solve(0, {extendedRouteCapacity:false}) === "010", "通常求解の交差連鎖");
check(!fiveStarReason("wideAB",15,1) && !!fiveStarReason("wideAB",16,1) &&
    !!fiveStarReason("wideAB",8,2) && !!fiveStarReason("crossingChain",4,0) &&
    !fiveStarReason("detour",15,2) && !!fiveStarReason("detour",16,0) &&
    !fiveStarReason("localAB",16,2), "広域ABの回数と16ヒントの境界");
check(displayStars(abStars("localAB",6,false)) === 4.8 &&
    displayStars(abStars("wideAB",6,false,true)) === 5.2 &&
    displayStars(abStars("crossingChain",6,false)) === 5.4, "AB原理の表示基準");
const smallWide = ratingSummary("hashi/11/11/3g2g4g2g2g2q2g2g3g2g3g2q4g2g1g3g1g2q3g2g4g2g2g3q4g6g2g3g2g2q2g4g2g4g2g3",0);
check(smallWide.rating?.techniqueFloor === 0 && displayStars(smallWide.rating.stars) === 4.9 &&
    smallWide.rating.leaders.map(s => s.index + 1).join() === "21,20,17",
    "#17341 広域ABが1回、迂回経路は各16ヒント未満で最低保証なし");
check(displayStars(abStars("basicAB", 4, false)) === 4.5, "基本ABは表示★4.5");
check(abStars("localAB", 12, false) > abStars("localAB", 6, false), "素点の増加は星にも反映");
check(abStars("crossingChain", 12, true) === abStars("crossingChain", 12, false),
    "交差連鎖は交差の加点を重複させない");
const rated = ratingSummary(p3292, 0);
check(rated.rating !== null && displayStars(rated.rating.stars) === 5.2 &&
    rated.rating.leaders.map(s => s.index + 1).join() === "5,7,10", "交差を使う局所ABが上位3手");
check(rated.history.filter(s => s.name.endsWith("（交差考慮）")).length === 3 &&
    !rated.history[3].name.endsWith("（交差考慮）"), "交差の有無を局所ABごとに区別");
console.log("AB checks passed");
