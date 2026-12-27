import { HashiBoard } from "../solver/HashiBoard";
import { Level } from "../solver/Difficulty";
import { islandCost, localCost, scoreProof } from "../solver/ThinkingCost";

function assert(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

const pair = new HashiBoard("hashi/3/1/2g2").getNumDict()[0];
assert(localCost(pair, 0, [0,0,2,0], "1X01").cost === 1, "位置だけで2本を確定できる");
// ①同士の制限が入る前の使い切りと根拠を再現する。
const easy = HashiBoard.analyzeDifficulty("hashi/9/9/1g1g1g1g1o2g4g3g3g3o1g1g1g1g3o3g3g4g3g3o1g1g1g1g1", { spanningTree: false, singleEndPairs:false });
const useAll = easy.steps.filter(s => s.code === "1X01");
assert(useAll.length === 5 && useAll.every(s => s.effort?.cost === 1), "#5784 の使い切りはすべて固定1点");
assert(easy.steps[13].effort?.adjusted.length === 4, "固定点でも根拠は保持する");
assert(Math.max(...easy.steps.map(s => s.effort?.cost ?? 0)) === 4, "基本手筋は未完成の隣だけ読み替え加点");
const completed = HashiBoard.analyzeDifficulty("hashi/3/5/g1g13h2h2g131").steps[2].effort;
assert(completed?.adjusted.length === 3 && completed.hints.length === 3 && completed.cost === 3,
    "#19077 起点と完成した隣2個は各1点、読み替えの履歴は残す");
const partial = HashiBoard.analyzeDifficulty("hashi/7/7/g1j.2h.g2h.k.h2h2k.h2g3h.2j.g").steps[3].effort;
assert(partial?.adjusted.length === 2 && partial.hints.length === 3 && partial.cost === 7,
    "#172634 未完成の隣2個の読み替えは各2点加算");
const urlA = "hashi/9/9/2i4i3s2s4g1g2g3g5s1s2i1i2";
const urlB = "hashi/9/9/1i2i1s3s2g1g5g2g3s1s2i3i4";
// 切断辺や奇数・偶数連鎖で仮定が不要になる例も、従来の経路を指定して証明の縮約と採点を検査する。
const noBalance = { trialPriority:false, deadEndPairs: false, spanningTree: false, boardBalance: false, islandBalance: false, basicAB: false, extendedAB: false, localAB: false };
function proof(url: string) {
    const report = HashiBoard.analyzeDifficulty(url, { ...noBalance, cutEdges: false, parityChains: false });
    const trial = report.steps.find(step => step.level === Level.trial);
    if (!report.solved || !trial?.proof) throw new Error("証明なし");
    return trial.proof;
}
const a = proof(urlA), b = proof(urlB);
assert(a.witness.length === 8 && a.removed.length === 1, "島が閉じた後の手は不要");
assert(b.target === 4 && b.steps.map(s => s.index).join() === "0,2", "途中の不要な手を除く");
assert(b.steps[0].adjusted.length === 1 && b.steps[0].cost === 1, "仮定内の使い切りも残り本数加点なし");
assert(a.product === "1" && a.weighted === 6, "1×1×1 と 1+2+3");
assert(b.product === "2" && b.weighted === 5, "1×2 と 1+4");
assert(scoreProof([...b.steps].reverse()).weighted === 4, "証明内の順番で再加重");
assert(scoreProof(Array(80).fill(b.steps[1])).product === (2n ** 80n).toString(), "大きな積");
assert(b.steps[1].hints.join() === "4" && b.steps[1].adjusted.join() === "4", "島の未完成の出口だけを加点");
assert(HashiBoard.analyzeDifficulty(urlB, { ...noBalance, cutEdges: false, parityChains: false }).comparison?.score === 5, "仮定は手順加重を採用");
assert(HashiBoard.analyzeDifficulty("hashi/3/1/2g2").comparison?.score === 1, "通常手筋の最大負荷");
pair[0].drawFrom(2, 2);
assert(islandCost(pair, [0,1]).cost === 1 && pair[0].getRemainSelf() === 0, "完成した数字は両加点から除外");
// 通知の履歴は残し、同じ仮定の証明は一度だけ作る。
for (const [id, input, exit, neighbors, remain, costs, weighted, product] of [
    [7143,"hashi/17/17/3i3i3g3g3i3g3g2g4i3g2g2g3y3h1h2h1g2h2g3h3g3k4h2g2m4g2h2h2g3h2x2g2g3g3h1g2g2g3n5h3g2j3g3i1l3g3h4h2h4g3g3m3i2g2i2i2g6h1l2g3g3g2g3h2h3g2k2g4k1g1i3g3i3g2i2g3g3i3g2i1g3i3",19,[20,29],2,[1,1,2],9,"2"],
    [17334,"hashi/9/9/2g3g2g3g2o2g3g3g2s3g4g3g3o4g4g2g4g2o2g3g4g2g2",2,[1,7],1,[1,2],5,"2"],
    [3883,"hashi/15/15/3i4g3g3g4g2i3g2g2i1g2h22i1g2g2g2g2i2g2g5i2g3i3l3h4g3g4g2j2h2g2l1g2g1h2g3g33k3h4g1j2g1g4g2j2h2n3g4h3g2i3g1s2h4g1h34h4g3g2h2g4n1h4g2i1h2g3g4j4g3",37,[36,50],2,[1,2],5,"2"],
    [100206,"hashi/21/21/2g3h2i3g2i3h4g3zg3i3g2h3g2h3g2i2zi2g5g4g2i3g2g2g3h3j3j2j3j3h4g5g2g3i3g2g5g3q1g1s3g2g2i2g2g3j3g6j2g3g4g2j2g3k2j3j2k1g2j1g5g4g2j3g2j2g2g2i2g1g2s3g2q2g4g4g3i3g3g5g2h2j3j2j3j2h2g4g4g2i3g2g2g2zi3i2g2h2g2h3g3i2zg2g3h3i2g4i2h3g3",76,[75,77,89],2,[1,2],5,"2"],
] as const) {
    // #7143・#3883 は壁際はさみうちで元の仮定が不要になる。ここでは従来の証明を検証する。
    const report = HashiBoard.analyzeDifficulty(input, { ...noBalance, shortChainEnds:false, cutEdges: false, wallPinch: false, parityChains: false });
    const notices = report.steps.filter(s => s.code === "1T41");
    const first = report.steps.indexOf(notices[0]);
    const proof = notices[0]?.proof;
    if (!proof || !report.solved || report.comparison?.tier !== "trial") throw new Error("#" + id + " 未採点");
    assert(report.counts["1T41"] === neighbors.length && notices.length === neighbors.length, "通知件数");
    assert(notices.every((s, i) => s.level === Level.trial && s.targets[0] === neighbors[i] &&
        s.proofIndex === first && s.proof === proof), "同一仮定からの各通知で証明を共有");
    assert(proof.notifications?.join() === neighbors.join() && proof.remain === remain, "通知先と残り本数");
    assert(proof.terminal === "singleExit" && proof.origin === exit && proof.witness.includes(exit), "出口を再現");
    const last = proof.steps.at(-1)!;
    assert(last.code === "singleExit" && last.hints.join() === String(exit) &&
        last.adjusted.join() === String(exit), "最終手では未完成の出口のみ加点");
    assert(proof.steps.map(s => s.cost).join() === costs.join(), "不要手を除外して出口認識を一度加点");
    assert(proof.weighted === weighted && proof.product === product, "出口認識を含む両方式の得点");
}

// 全履歴と、二段仮定の採点に使う縮約後の証明を別々に検査する。
for (const [id, input, count, max, total, before, after] of [
    [6963,"hashi/25/25/h3i2h4g6i3g2g4i3n1w3g8g2n1g4g3i1h1m2g3o1i2j1h4j3u2t4g5g4g2g2h4h6h2i3g4p2t4g4h4h4zl4g4g3g4i3g3h3j1i1zn1h5m2l6g55j2z2h3h5i2j3i1i1zk3i4h6h2k4i5g6g2o4g3i2o4g4g5g4q4g4i3s3g8g2m5g3g1g3h5g1o1h5s1g4h4g1j2h2h3z1u4h2h32h2k4k3q1i3l1j4h1i",1,35,35,3,3],
    [1414,"hashi/15/15/2g2g2i2g2g2g2u3g2g2g2g2g1i2u2g2g2g3i2g2g2u2g2i2g3g1g2g2w2i2g2g2i2u2g2g2g1g2g1g2g1u2g2g2g2g2g2g2g2u2g2i2g2g2g2g2",14,553,3291,140,100],
    [3279,"hashi/11/11/2g3g4g3i2s4g2g5g2g4q3g4i2w4i3g3g3q2g3g4g5i2s2g2g3g2h",1,106,106,4,4],
    [3396,"hashi/11/11/2g3g3g3g2g2s3g2g3g3g3q3g2g3g2g2g3q2g3i3g3g3q3g2g3g2g2g4q2g3g2i3g2",4,37,125,17,10],
] as const) {
    const report = HashiBoard.analyzeDifficulty(input, { ...noBalance, cutEdges: false, parityChains: false });
    const comparison = report.comparison;
    if (!comparison || report.solvedAt !== Level.nestedTrial) throw new Error("#" + id + " 未採点");
    assert(comparison.tier === "nestedTrial" && comparison.score === max &&
        comparison.nestedMax === max && comparison.nestedTotal === total, "二段の最大値を採用し合計を併記");
    const nested = report.steps.filter(s => s.level === Level.nestedTrial);
    assert(nested.length === count, "二段仮定の回数");
    let raw = 0, kept = 0;
    for (const { proof, history } of nested) {
        if (proof?.nestedScore === undefined || !history) throw new Error("二段仮定の履歴または証明なし");
        const branches = history.logs.flatMap(log => log.getBranches());
        raw += branches.length;
        assert(branches.length === proof.counts.before.trials &&
            branches.every(b => b.terminal?.startsWith("9")), "省いた仮定も矛盾とともに保持");
        assert(proof.nestedScore === proof.steps.reduce((sum, s) => sum + s.cost, 0), "外側は単純加算");
        assert(proof.steps.length + proof.removed.length === proof.counts.before.outer, "外側の履歴件数");
        for (const s of proof.steps) {
            if (s.code !== "1T19" && s.code !== "1T29") continue;
            if (!s.inner) throw new Error("内側の証明なし");
            kept++;
            assert(s.cost === s.inner.nestedScore && s.cost === s.inner.steps.reduce((sum, step) => sum + step.cost, 0), "最終段も単純加算");
            const branch = history.logs[s.index + 1].getBranches()[0];
            assert(branch.terminal === s.inner.terminal, "内側で同じ矛盾を再現");
        }
    }
    assert(raw === before && kept === after, "内側の仮定数");
}

console.log("thinking cost checks passed");
