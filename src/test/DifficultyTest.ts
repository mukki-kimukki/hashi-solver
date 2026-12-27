import { CandidateQueue, Level } from "../solver/Difficulty";
import { HashiBoard } from "../solver/HashiBoard";
import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

const rc = hbc.resultCode;
const pair = "hashi/3/1/2g2";
const nums = new HashiBoard(pair).getNumDict()[hbc.rootDepth];
const queue = new CandidateQueue(nums, { levels: { [rc.rc1X01]: Level.local } });
check(!queue.take(Level.capacity).next, "上限を超えた候補は保留する");
check(queue.take(Level.local).next?.id === 0, "上限を上げたら保留したIDを取り出す");
nums[1].checkLogics(true);
queue.invalidate([1, 1]);
check(!queue.take(Level.local).next, "既に確定した橋を再び選択しない");
check(nums[1].getIsLogicChecked(), "通常探索のフラグを維持する");

for (const order of ["ascending", "descending"] as const) {
    const r = HashiBoard.analyzeDifficulty(pair, { order });
    check(r.solvedAt === Level.capacity && r.steps.length === 1, "両端からの二重確定を防ぐ");
    check(r.steps[0].targets[0] === (order === "ascending" ? 0 : 1), "同レベルの順序");
}

const url = "hashi/9/9/2i3i4s2s5g3g4g1g2s1s2i3i2";
// 数字手筋だけの優先順位を検証する。基本切断辺ありでは local の前に完解する。
const full = HashiBoard.analyzeDifficulty(url, { cutEdges:false });
check(HashiBoard.analyzeDifficulty(url).solvedAt === Level.basicCutEdge, "基本切断辺を数字の行き止まり手筋より優先");
const basic = HashiBoard.analyzeDifficulty(url, { maxLevel: Level.capacity, cutEdges:false });
check(!basic.solved && basic.solvedAt === null && !!basic.counts[rc.rc1B00], "下限だけ先に確定");
check(full.solved && full.steps.some(s => s.level === Level.local), "残った手筋で完解");
check(JSON.stringify(basic.steps) === JSON.stringify(full.steps.slice(0, basic.steps.length)), "手順の先頭一致");
const trialInput = "hashi/9/9/1i3i4s2s2g1g5g3g6s2s3i2i2";
check(HashiBoard.analyzeDifficulty(trialInput, { cutEdges: false }).solvedAt === Level.parity,
    "奇数連鎖が使える場合は仮定前に完解");
const trial = HashiBoard.analyzeDifficulty(trialInput, { cutEdges: false, parityChains: false });
check(trial.solvedAt === Level.trial, "仮定で進む盤面");
check(HashiBoard.analyzeDifficulty("hashi/3/1/1g2").result === rc.rc901, "破綻を上限停止と区別");
// 二つの出口が残る島で、正しい仮定を棄却して二重橋にしていた4問。
for (const [id, input, from, dir] of [
    [12793, "hashi/9/9/2g2g4g2g2o3g1g2g1g1o2g1g1g5g3o3g2g1g2g2o2g3g3g2g2", 0, 3],
    [10978, "hashi/23/23/4g3g3g5g2k1g2g2g3g3m2g2g3g3g3m3g1g1g3g3k2g4g2g1g2zi1g2g2g2g3h1h3g4g1g3g4zi3g3g2g2g2k3g2g2g1g2g3k6g2g2g3g4k1g3g2g3g2g2k3g2g3g2g3g3k4g1g2g1g2k3zk3h1h5g3g3g2g2h1h3zk2k3g5g3g4g3k4g3g2g3g1g3k3g4g2g2g2g1k3g1g2g7g3k1g2g1g4g2g3k1g2g1g3g2zi3g3g1g3g3h2h3g1g3g4g2zi1g3g2g4g1k3g3g2g1g4m3g3g3g3g1m2g3g1g2g3k5g3g1g2g3", 50, 0],
    [17535, "hashi/11/11/3g2g3g2g3g2q3g3g2i2g2q1g3g3i4g1q3g2i1g3g2q3g3i2g3g3q3g2g3g3g3g2", 24, 3],
    [10977, "hashi/13/13/2g3g3g2g3g3g3s2g2i2i2g1s3g2g3g2g3g2g3s2i2i3i3s3g2g4g1g2g1g3s2g2i4i2g2s2g3g4g3g2g2g2", 2, 0],
] as const) {
    const report = HashiBoard.analyzeDifficulty(input);
    check(report.solved, '#' + id + ' 島の外への接続を残して完解');
    const to = new HashiBoard(input).getNumDict()[0][from].getSurNumId()[dir];
    let bridges = 0;
    for (const step of report.steps) {
        step.targets.forEach((target, i) => {
            const draw = step.draws[i];
            if (!draw) return;
            if (target === from) bridges += Math.max(0, draw[dir]);
            if (target === to) bridges += Math.max(0, draw[hbc.opposite[dir]]);
        });
    }
    check(bridges === 1, '#' + id + ' 正解の橋は1本');
}

// #100206 の ID 48 は左・上・右・下の上限が 2,1,2,2。右下を調べても追加はない。
const chainInput = "hashi/21/21/2g3h2i3g2i3h4g3zg3i3g2h3g2h3g2i2zi2g5g4g2i3g2g2g3h3j3j2j3j3h4g5g2g3i3g2g5g3q1g1s3g2g2i2g2g3j3g6j2g3g4g2j2g3k2j3j2k1g2j1g5g4g2j3g2j2g2g2i2g1g2s3g2q2g4g4g3i3g3g5g2h2j3j2j3j2h2g4g4g2i3g2g2g2zi3i2g2h2g2h3g3i2zg2g3h3i2g4i2h3g3";
const chainBoard = new HashiBoard(chainInput);
check(chainBoard.getNumDict()[0][48].getExecMin1result(2).every(n => n === 0), "下限を負にしない");
const chain = HashiBoard.analyzeDifficulty(chainInput);
const minimumSteps = chain.steps.filter(s => s.code === rc.rc1M00);
const chains = minimumSteps.filter(s => !s.ab);
// AB由来の末端は数字1個ではなく、収支に使った集合。根拠の各数字を履歴に残す。
const abSteps = minimumSteps.filter(s => s.ab);
check(abSteps.length === 4 && abSteps.every(s => s.checked[0] === s.targets[0] &&
    s.reasons?.some(r=>r.kind==="diagonalAB") &&
    s.reasons.every(r=>[...r.blue ?? [], ...r.orange ?? []].every(id=>s.checked.includes(id)))),
    "AB由来の連鎖では収支の両色を記録");

check(chains.some(s => s.reasons?.some(r => r.kind === "relay")) &&
    chains.every(s => s.reasons?.[0].blue?.[0] === s.checked.at(-1)), "斜め連鎖を末端から説明");
const draws = minimumSteps.map(s => s.draws[0]);
check(chains.some(s => s.checked.join() === "54,48"), "直接の連鎖にも末端を記録");
check(chains.some(s => s.checked.join() === "49,54,59" && s.effort?.cost === 3), "起点から末端まで各数字を1回ずつ採点");
check(chains.some(s => s.checked.join() === "59,54,49" && s.effort?.adjusted.join() === "49" &&
    s.effort.cost === 4), "逆向きの連鎖では直前に引いた末端の残り本数も加点");
check(draws.length > 0 && draws.every(d => d.every(n => n >= 0) && d.some(n => n > 0)), "連鎖は必ず橋を追加");
check(chain.solved && chain.stages.every(s => Number.isInteger(s.remainingBridges)), "#100206 の残り橋数と完解");
check(chainBoard.solve(2) === rc.rc010, "#100206 の通常求解");
check(chainBoard.getResultLogArr().some(log => log.getResultCode() === rc.rc1M00 &&
    log.getCheckedNumIdList().join() === "30,25,18" && log.getTargetNumIdList().join() === "30"),
    "通常履歴でも連鎖全体を記録し、橋の追加対象は起点だけ");

// #4347 は上下から同じ数字を挟み、先読みを使わずに完解する。
const wallInput = "hashi/9/9/2g3h2h2i2h2h4g2o3g2i2g1g3g5g3g2g2g1i2o3h3g2h3g2k2";
// 通常は斜めの連鎖で先に解けるので、壁際手筋単独の検査では短い末端を外す。
check(HashiBoard.analyzeDifficulty(wallInput, {maxTrialDepth:0}).steps.some(s=>s.code === rc.rc1M00),
    "数字だけの盤面でも残り2本の末端を使う");
const wall = HashiBoard.analyzeDifficulty(wallInput, { maxTrialDepth: 0, shortChainEnds:false });
const pinches = wall.steps.filter(s => s.code === rc.rc1W00);
check(pinches.every(s => s.reasons?.[0].candidates?.length === 2 &&
    s.reasons[1].blocked?.length === 2), "壁際はさみうちの両端と塞がれる2方向");
check(wall.solved && pinches.length === 2 && pinches[0].checked.join() === "8,9,12" &&
    pinches[1].checked.join() === "16,17,12", "壁際はさみうちの両端と挟まれた数字");
check(!HashiBoard.analyzeDifficulty(wallInput, { maxTrialDepth: 0, threeEdgeCut:false, routeCapacity:false, localAB: false, wallPinch: false, shortChainEnds:false }).solved,
    "3辺カット、局所ABと壁際はさみうちを無効にすると先読みが必要");
const wallBoard = new HashiBoard(wallInput);
check(wallBoard.solve(0,{shortChainEnds:false}) === rc.rc010 && wallBoard.getResultLogArr().some(log => log.getResultCode() === rc.rc1W00),
    "通常求解でも壁際はさみうちを使う");

// #4340 の右下の3同士は1本で接続済み。残り2本は左と上に各1本。
const exitInput = "hashi/9/9/2h3i1k3g3g3g2g3k2g1g2g1g2g1m3h1m3g2g3g3o3g2g1g2g2";
const exitReport = HashiBoard.analyzeDifficulty(exitInput, { cutPreview: "C" });
check(exitReport.solved && exitReport.comparison !== null, "#4340 の難易度判定で完解");
let horizontal = 0;
for (const step of exitReport.steps) {
    step.draws.forEach((draw, i) => {
        if (step.targets[i] === 18) horizontal += Math.max(0, draw[2]);
        if (step.targets[i] === 19) horizontal += Math.max(0, draw[0]);
    });
}
check(horizontal === 1, "#4340 の出口を二重橋にしない");
check(new HashiBoard(exitInput).solve(2) === rc.rc010, "#4340 の通常求解");

console.log("difficulty checks passed");
