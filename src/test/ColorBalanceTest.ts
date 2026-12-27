import { HashiBoard } from "../solver/HashiBoard";
import { boardBalance, islandBalance } from "../solver/ColorBalance";
import { Level } from "../solver/Difficulty";
import { ratingSummary } from "../solver/RatingSummary";

function check(ok: boolean, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

// 上辺の中央だけが空きマス。同色の数字を結ぶ唯一の橋の本数は黒白差の半分。
for (const [grid, count] of [["2g2434111", 0], ["2g2322111", 1], ["3g3322111", 2]] as const) {
    const b = new HashiBoard("hashi/3/3/" + grid);
    const result = boardBalance(b.getNumDict()[0]);
    check(result?.reasons?.[0].kind === "grid" && result.reasons.at(-1)?.kind === "result", "市松の収支と結論");
    check(result?.from === 0 && result.to === 1 && result.min === count && result.max === count,
        "市松塗りで通過本数を確定 " + count);
}

const small = "hashi/3/3/2g1343221";
// 同じ小盤面は複数出口の使い切り禁止でも解ける。ここでは市松塗りも単独で検証する。
const exits = HashiBoard.analyzeDifficulty(small, { maxTrialDepth: 0 });
check(exits.solvedAt === Level.exitPair && exits.counts["1G07"] === 1, "市松塗りの前に出口を確保");
const noColors = { threeEdgeCut:false, routeCapacity:false, exitPairs: false, singleGate: false, boardBalance: false, islandBalance: false, basicAB: false, extendedAB: false, localAB: false };
const a = HashiBoard.analyzeDifficulty(small, { routeCapacity:false, maxTrialDepth: 0, exitPairs: false, singleGate: false, islandBalance: false });
check(a.solvedAt === Level.boardBalance && a.counts["1C00"] === 1, "Aだけで完解");
check(!HashiBoard.analyzeDifficulty(small, { ...noColors, maxTrialDepth: 0 }).solved, "市松塗りと3辺カットなしでは未完");
const plain = new HashiBoard(small);
check(plain.solve(0, { routeCapacity:false, exitPairs: false, singleGate: false, islandBalance: false }) === "010" &&
    plain.getResultLogArr().some(l => l.getResultCode() === "1C00"), "通常求解の市松塗り");

// #17338 右下の4数字。色別の残りが等しく、片方の色では35だけに出口がある。
const input = "hashi/11/11/3g3g3g3i3g1g2m4g2g2g3g1i2g4g2j24g3g1g2k2g1g3h4g23g2o3h3g3g2g23g1h1g2j2h2l3g3h3g3h3";
const c = ratingSummary(input, 0, { routeCapacity:false, boardBalance: false });
const step = c.history.find(s => s.code === "1C10");
check(step?.reasons?.[0].kind === "colors" && step.reasons.some(r => r.kind === "balance"), "島の塗り分けの収支");
check(!c.warning && step?.targets[0] === 35 && step.draws[0].join() === "1,0,0,0" &&
    step.checked.join() === "31,42,41,35" && step.name === "島の塗り分けで橋を追加", "Cで左に1本");
check(!HashiBoard.analyzeDifficulty(input, { threeEdgeCut:false, routeCapacity:false, maxTrialDepth: 0, islandBalance: false, basicAB: false, extendedAB: false, localAB: false }).solved, "Cなしでは未完");
const board = new HashiBoard(input);
check(board.solve(0, { routeCapacity:false, boardBalance: false }) === "010", "通常求解でもCで完解");

// 既存橋の両端が残り1本ずつ。2本目を足すと孤立するため禁止。
const pair = new HashiBoard("hashi/4/2/1221g11g").getNumDict()[0];
pair[2].drawTo(0, 1, pair[1].drawFrom(2, 1));
pair[2].setParentIslandId(1);
const block = islandBalance(pair);
check(block?.from === 1 && block.to === 2 && block.max === 0, "内部の2本目だけを禁止");
const last = new HashiBoard("hashi/2/1/22").getNumDict()[0];
last[1].drawTo(0, 1, last[0].drawFrom(2, 1));
last[1].setParentIslandId(0);
check(islandBalance(last)?.min === 1, "全体がつながっていれば外部への接続は不要");
console.log("color balance checks passed");
