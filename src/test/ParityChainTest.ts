import { displayStars, stepStars } from "../solver/Stars";
import { Level } from "../solver/Difficulty";
import { HashiBoard } from "../solver/HashiBoard";
import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";
import { isEndAny, parityPath, partialOddPath } from "../solver/ParityChain";
import { ratingSummary } from "../solver/RatingSummary";

function check(ok: boolean, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

// ②③…③②の列に1本ずつ引き、両端には島外の候補を残す。
function line(count: number) {
    const nums = new HashiBoard("hashi/" + (count + 2) + "/1/12" + "3".repeat(count - 2) + "21").getNumDict()[0];
    const active = Array.from({ length: count }, (_, i) => i + 1);
    for (const id of active) {
        nums[id].setParentIslandId(1);
        if (id < count) {
            const remain = nums[id].drawFrom(2, 1);
            nums[id + 1].drawTo(0, 1, remain);
        }
    }
    return { nums, active };
}
for (const size of [3, 4, 5, 6, 10]) {
    const { nums, active } = line(size);
    check(parityPath(nums, [...active].reverse())?.join() === active.join(), "経路順 " + size);
    nums[1].setRemain1way(0, 0);
    check(!parityPath(nums, active), "出口が片側だけの経路を除外");
}
for (const middle of [3, 4]) {
    const fork = new HashiBoard("hashi/5/2/1g2g112" + middle + "21").getNumDict()[0];
    for (const id of [4, 5, 6]) fork[id].setParentIslandId(4);
    for (const id of [4, 5]) fork[id + 1].drawTo(0, 1, fork[id].drawFrom(2, 1));
    if (middle === 4) fork[5].setRemain1way(1, 0);
    check(!parityPath(fork, [4, 5, 6]), middle === 3 ? "途中の外部候補を除外" : "残り2本の数字を除外");
}
// 完成した橋で④に付く枝は、白丸・数字のどちらでも同じ条件で調べる。
function branch(side: string, outlet: string, block: boolean) {
    const nums = new HashiBoard("hashi/5/2/gg" + side + outlet + "g12421").getNumDict()[0];
    const members = [0,3,4,5];
    for (const id of members) nums[id].setParentIslandId(3);
    for (const id of [3,4]) nums[id+1].drawTo(0,1,nums[id].drawFrom(2,1));
    nums[0].drawTo(3,1,nums[4].drawFrom(1,1));
    if (block) {
        nums[0].setRemain1way(3,0);
        nums[4].setRemain1way(1,0);
    }
    return {nums,members};
}
for (const hint of [".","2"]) {
    const {nums,members} = branch(hint,"1",true);
    check(partialOddPath(nums,members)?.join() === "3,4,5", "枝が①にしか出られない場合は奇数連鎖 " + hint);
    const open = branch(hint,"1",false);
    check(!partialOddPath(open.nums,open.members), "枝との間に追加可能な橋があれば不可");
    const bypass = branch(hint,"3",true);
    check(!partialOddPath(bypass.nums,bypass.members), "通過可能な出口があれば不可");
}
const both = branch(".","3",true);
both.nums[0].setIsEndDirTrue(2,1);
check(!isEndAny(both.nums,0,2) && !partialOddPath(both.nums,both.members), "2本引ける方向で1本だけ末端は不可");
both.nums[0].setIsEndDirTrue(2,2);
check(isEndAny(both.nums,0,2) && !!partialOddPath(both.nums,both.members), "全ての追加本数で末端");
both.nums[0].setRemain1way(2,0);
check(!isEndAny(both.nums,0,2), "上限0は出口なし");

const ring = new HashiBoard("hashi/2/2/3333").getNumDict()[0];
for (const n of ring) n.setParentIslandId(0);
for (const [id, dir] of [[0, 2], [1, 3], [3, 0], [2, 1]]) {
    const to = ring[id].getSurNumId()[dir];
    ring[to].drawTo(hbc.opposite[dir], 1, ring[id].drawFrom(dir, 1));
}
check(!parityPath(ring, [0, 1, 2, 3]), "閉路を除外");

check(displayStars(stepStars(Level.parity, 8)) === 3.3 && displayStars(stepStars(Level.parity, 10)) === 3.6,
    "4数字以上は通常の換算を維持");
check(displayStars(stepStars(Level.island, 6)) === 2.6, "他の島手筋は補正しない");
const odd = "hashi/11/11/3g3h3h4g2g3h2h1g2g3m2g1g2i3g3g3r3g1h3h2g3g3h2q3g5g1g1g3g3i2g3g2k2i2g4h3h3g2";
const even = "hashi/10/10/3h3g3i3g3h5g3g3g3h1g1g3g3j3g3g3h3g3i3g33j1h3m2j2g5g7g3n1g2g2h2g3i2";
for (const [url, code, label, path] of [
    [odd, "1I31", "奇数連鎖の行き止まり", "6,5,12"],
    [even, "1I32", "偶数連鎖の孤立回避", "30,20,8,0,1,2,3,12,19,33"],
] as const) {
    // 相互に1本で行き止まりの場合、偶数連鎖より先に上限だけで解ける。
    const options = {singleEndPairs:false, routeCapacity:false};
    check(new HashiBoard(url).solve(0) === "010", "標準設定でも仮定なしで完解");
    const board = new HashiBoard(url);
    check(board.solve(0,options) === hbc.resultCode.rc010, "通常求解で仮定なし");
    check(board.getResultLogArr().some(l => l.getResultCode() === code), "通常履歴に連鎖");
    const report = HashiBoard.analyzeDifficulty(url, { ...options, maxTrialDepth: 0 });
    check(report.solvedAt === Level.parity && report.counts[code] === 1, "連鎖で完解・通知の反復なし");
    check(!HashiBoard.analyzeDifficulty(url, { ...options, maxTrialDepth: 0, parityChains: false, exitPairs: false, twoEdgeCut: false, threeEdgeCut:false, boardBalance: false, islandBalance: false, basicAB: false, extendedAB: false, localAB: false }).solved, "従来は仮定が必要");
    const step = ratingSummary(url, 0, options).history.find(s => s.code === code);
    check(step?.checked.join() === path && step.name === label, "折れ曲がった連鎖の表示順");
    check(step.reasons?.[0].candidates?.length === step.checked.length - 1 &&
        step.reasons.some(r => r.kind === (code === "1I31" ? "odd" : "even")), "連鎖の辺と偶奇の根拠");
    check(step.score === step.checked.length * 2 && !step.branch, "島の認識負荷のみ");
    check(step.stars === (code === "1I31" ? 2.5 : 3.1), "3数字は表示★3.0、10数字は表示★3.6");
    if (code === "1I31") {
        check(step.targets.join() === "22,13,21" && step.draws.every(d => d.every(n => !n)), "両端から通知だけを行う");
    } else {
        check(step.targets.join() === "20" && step.draws[0].join() === "0,1,0,0", "内側の橋を1本だけ追加");
    }
}
console.log("parity chain checks passed");
