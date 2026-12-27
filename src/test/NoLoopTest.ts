import { HashiBoard } from "../solver/HashiBoard";
import { ratingSummary } from "../solver/RatingSummary";
import { loopStars } from "../solver/TechniqueScoring";
import { displayStars } from "../solver/Stars";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}
const variant = {noLoop:true};
const square = new HashiBoard("hashi/2/2/2222");
check(square.solve(4) === "010" && square.solve(4,variant) === "9V0" && square.solve(4) === "010",
    "再求解時にループ禁止を切り替える");
check(new HashiBoard("hashi/2/1/22").solve(4,variant) === "010", "二重橋は1経路");
check(new HashiBoard("hashi/2/2/3.33").solve(4,variant) === "9H0", "白丸の伝播でも閉路を禁止");
check(new HashiBoard("hashi/3/1/.1.").solve(4,{...variant,allowZeroWhite:true}) === "093",
    "不使用の白丸は接続不要");
check([3,4,5,6,10,11,20,21].map(n => displayStars(loopStars(n))).join() === "1.5,2,2,2.5,2.5,3,3,3.5",
    "経路長の星換算");
const intro = new HashiBoard("hashi/5/5/1g2g3k3g6g3k2g5g1");
check(intro.solve(0,variant) === "010" && intro.getResultLogArr()[4].getResultCode() === "1V01",
    "入門例題は仮定なしで5手目にループ禁止");

const url = "https://puzz.link/p?hashi/20/20/2g3h3g3g2g3g2g3g3g3p2g5g3g2g3g3g6g2g2h3g2i3g2g3i2g3g2h1g3g3g1i2g1i3h2g2i1h3j2g3g3h3g3g3h3g35g2p2g3h3h2g2h2h4g2n3g2h4g2h2g5h4g2g3g4h3g1l2h3g3g3g1h3g5g4g2i3g2i3h2g4g2g1g4i2h42g4h2g2i4g3g2h2h2p3m4g4g2g4g3h3g4g2g3g3t1g2g3g2g3g4g3g4i2l3q3g4h2g2i2g3u2h3h4g3h4g3g2g2g3";
const board = new HashiBoard(url);
check(board.solve(4,variant) === "010", "#5550 完解");
const nums = board.getNumDict()[0];
const links = nums.flatMap(n => n.getHands4way().slice(2)).filter(Boolean);
check(nums.length === 132 && links.length === 131 && links.filter(n => n === 2).length === 50,
    "#5550 全体が木で二重橋50か所");
const original = ratingSummary(url,4,{...variant,diagonalAB:false});
check(original.history.length === 216 && original.rating?.score === 184, "#5550 斜めABなしの基準");
const withoutDistributions = ratingSummary(url,4,{...variant,distributions:false});
check(withoutDistributions.history.length === 215 && withoutDistributions.rating?.score === 150,
    "#5550 配分候補なしの基準");
for (const mode of ["technique","lookahead"] as const) {
    const r = ratingSummary(url,4,variant,mode);
    const full = mode === "technique";
    const trials = r.history.filter(s => s.branch && s.sharedWith === undefined);
    check(r.history.filter(s=>s.reasons?.some(reason=>reason.kind==="diagonalPair")).length === (full ? 10 : 0),
        "#5550 斜め制約は手筋優先だけで使う");
    check(r.history.length === (full ? 219 : 197) && trials.length === (full ? 2 : 21) &&
        trials.reduce((sum,s) => sum + s.branch!.kept,0) === (full ? 26 : 215), "#5550 仮定と証明");
    check(!!r.rating && displayStars(r.rating.stars) === (full ? 5.9 : 5.1) &&
        r.rating.score === (full ? 157 : 1404), "#5550 難易度");
    check(r.history.filter(s=>s.reasons?.some(reason=>reason.kind==="distribution")).length === (full ? 1 : 0),
        "#5550 配分候補による禁止");
    const bans = r.history.filter(s => s.code === "1V01");
    check(bans.length === 8 && bans[0].reasons?.[0].forced?.length === 3 &&
        bans[0].reasons[0].blocked?.[0].join() === "28,29", "M4–O4を禁止する根拠");
    check(trials.some(t => t.branch!.rows.some(row => row.code === "1V01" && row.kind === "kept")),
        "仮定内のループ禁止も縮約後に再現");
}
