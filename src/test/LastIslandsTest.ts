import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";
import { HashiBoard } from "../solver/HashiBoard";
import { ratingSummary } from "../solver/RatingSummary";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

// 自作の盤面。どれも解が複数あるので、手筋だけでは完解にも矛盾にもならない。
// 行き止まりに入って閉じる範囲が盤面全体になる場合は、孤立ではなく全体の接続になる。
const multiple = [
    // 奇数連鎖の外に残る①は、どちらの端につないでも全体がつながる。
    "hashi/6/6/m3h2t2h1m",
    "hashi/6/6/m2h3t1h2m",
    // 通知を受けた後で島が合併し、二つだけになる。
    "hashi/6/6/g2i3m3i2i1o3g3g1",
    "hashi/6/6/l1h3g3l2h2m23h2h",
    // 仮定の中で同じ矛盾になり、橋を確定して完解としていた。
    "hashi/9/9/3h3i2p5i4h3q3g2k2o4h2h2g1o4h4h2g",
    "hashi/9/9/j4g2h3g2k1o2g2g3i3o2g3h4g1p3g3h4h2o",
    // 島が三つ。残り2本の数字が両側の奇数連鎖へ1本ずつ引くと全体がつながる。
    "hashi/7/7/2n2g3g33n1j3i2g3m3i2g1",
    "hashi/9/9/q2h2g2p1l3p2g5h4g2h2j1g3h1m4g3g4h3",
    // 入口の使い切り(1G02)。引き元の島・入口・その奥で盤面全体になる。
    "hashi/10/10/1h2g3g3g2u1j4h4i2g1p2h1i5g3r1h2g4g23h3h3g2q",
];
for (const url of multiple) {
    const result = new HashiBoard(url).solve(4);
    check(!result.startsWith(hbc.resultKind.contradiction), "解のある盤面の矛盾 " + url);
    check(result !== hbc.resultCode.rc010, "複数解の盤面の完解 " + url);
    const rating = ratingSummary(url);
    check(rating.title === "未完", "難易度判定 " + rating.title + " " + url);
}

// 島が三つ以上残る間の通知は従来どおり使う（自作の唯一解の盤面）。
for (const [url, code, steps, score] of [
    ["hashi/7/7/g3g2g1g2m2i2g5h4w1h3g3g", hbc.resultCode.rc1I31, 11, 3 + 6 * 1.3],
    ["hashi/6/6/g1g1g1m2g2o2g3g2l", hbc.resultCode.rc1I12, 10, 4],
] as const) {
    const rating = ratingSummary(url);
    check(rating.title === `通常手筋　${score}点` && rating.history.length === steps, "唯一解の判定 " + url);
    check(rating.history.some(step => step.code === code), "行き止まりの通知 " + code + " " + url);
}
console.log("last islands checks passed");
