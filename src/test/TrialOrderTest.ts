import { restoreLog, serializeLog } from "../solver/HistoryTransfer";
import { HashiBoard } from "../solver/HashiBoard";
import { ratingSummary } from "../solver/RatingSummary";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

const white = "hashi/10/10/2h4h3h2h.g.q2g.g.g2g2j3l2g.h.g2l4j2g2g4g.g2q.g.h3h3h.h3";
for (const mode of ["technique", "lookahead"] as const) {
    const report = ratingSummary(white, 4, {}, mode);
    const trials = report.history.filter(s => s.branch && s.sharedWith == null);
    check(!!report.rating && trials.length === 9 && trials.reduce((sum,s) => sum + s.branch!.kept, 0) === 97,
        "#172320 採用した仮定と縮約後の証明手数");
    const rows = trials[0].branch!.rows[0].reasons!;
    check(rows[0].kind === "trialRank" && rows[0].values.join() === "1,36,18,false" &&
        rows[0].candidates?.[0].join() === "11,19", "J4–J7 を36候補の先頭に表示");
    check(rows.reduce((sum,r) => sum + (r.kind === "trialBonus" ? r.values[1] : 0),0) === 18 &&
        rows.some(r => r.kind === "trialOther" && r.values[0] === 2 && r.values[1] === 16),
        "優先度の内訳と比較候補");
    check(trials[3].branch!.rows[0].reasons?.some(r => r.kind === "trialBonus" &&
        r.values[0] === "second" && r.values[1] === 5) === true, "2本目の加点を記録");
    check([5,6].every(i => report.history[i].code === "1T19" &&
        report.history[i].checked.join() === "0,1"), "#172320 A1–D1 の2本目を続けて確定");
}
const board = new HashiBoard(white);
for (const [trialPriority, count] of [[true,9],[false,4],[true,9]] as const) {
    check(board.solve(4,{trialPriority}) === "010" &&
        board.getResultLogArr().filter(l => l.getBranches().length).length === count,
        "再求解時に探索順と直前の仮定を初期化");
    const first = board.getResultLogArr().find(l => l.hasBranches())!.getBranches()[0];
    check((first.assumption?.reasons?.[0].kind === "trialRank") === trialPriority,
        "通常解答でも優先度を記録し、旧順には表示しない");
}
const digits = "hashi/13/13/2g3g4i2g3g3u3g2g2g5g4u3g4i5i2g4s3g2g4g3g2g4g2s4i3i5i4u2g5g5g3g4g4s2i3g3i4g2";
const result = ratingSummary(digits,4,{},"lookahead");
check(!!result.rating && result.history.filter(s => s.branch && s.sharedWith == null).length === 4,
    "#3292 数字盤面でも分断の効果を優先");
check(result.history.some(s => s.branch?.rows[0].reasons?.[0].kind === "trialRank"),
    "数字盤面の優先度を記録");
const corner = "hashi/9/9/.g3g3g3g.g2g.g.g2g3g.i.g3g3g3g3g3g3m3g3h3h3g3g3i2g3g.g2g2g.g3g3i3g3";
const corners = ratingSummary(corner,4,{},"lookahead").history.filter(s => s.branch);
check(corners.some(s => s.branch!.rows[0].reasons?.some(r => r.kind === "trialBonus" &&
    r.values[0] === "corner" && r.orange?.length && r.forced?.length && r.blocked?.length)),
    "L字の対象数字と橋、消える候補を強調できる");
check(corners.length === 5,
    "#158407 L字の加点は囲まれた数字の余裕に応じて変える");

const rows = board.getResultLogArr().map(serializeLog);
const restored = structuredClone(rows).map(restoreLog);
check(JSON.stringify(restored.map(serializeLog)) === JSON.stringify(rows) &&
    restored.some(log => log.getBranches().some(b => b.assumption && b.assumption === b.logs[0])),
    "Workerから通常履歴の仮定と根拠を復元");
