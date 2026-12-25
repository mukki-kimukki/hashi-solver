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
const trial = HashiBoard.analyzeDifficulty("hashi/9/9/1i3i4s2s2g1g5g3g6s2s3i2i2", { cutEdges: false });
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
const draws = chain.steps.filter(s => s.code === rc.rc1M00).map(s => s.draws[0]);
check(draws.length > 0 && draws.every(d => d.every(n => n >= 0) && d.some(n => n > 0)), "連鎖は必ず橋を追加");
check(chain.solved && chain.stages.every(s => Number.isInteger(s.remainingBridges)), "#100206 の残り橋数と完解");
check(chainBoard.solve(2) === rc.rc010, "#100206 の通常求解");

console.log("difficulty checks passed");
