import {displayStars} from "../solver/Stars";
import {singleGate} from "../solver/CutEdges";
import {HashiBoard} from "../solver/HashiBoard";
import {ratingSummary} from "../solver/RatingSummary";

function check(ok:unknown, message:string) {
    if (!ok) throw new Error(message);
}
const nums = (url:string) => new HashiBoard(url).getNumDict()[0];
const square = nums("hashi/3/3/1g2i2g3");
const bridge = singleGate(square);
check(bridge?.draw && bridge.from === 1 && bridge.to === 3, "①を経由しない内部の道");
check(!singleGate(nums("hashi/3/3/2g2i2g2")), "残り2本なら入口を経由できる");
check(!singleGate(nums("hashi/3/3/1g.i2g3"),true), "任意の白丸を必須にしない");
// 入口と右の数字が既につながっていれば迂回路を削除してはいけない。
const bypass = nums("hashi/3/3/2g3i2g3");
bypass[1].drawTo(0,1,bypass[0].drawFrom(2,1));
bypass[1].setParentIslandId(0);
check(!singleGate(bypass), "既存橋は消さない");

// ① ③─②
//     │
// ② ③─②
// ③ ②
// 右上の島は中央の③からしか他の内部島へ渡れない。上の③との二重橋を禁止。
const loop = nums("hashi/5/5/1g3g2k2g3g2k3g2h");
for (const [a,b,d,reverse] of [[1,2,2,0],[2,5,3,1],[5,4,0,2]] as const) {
    loop[b].drawTo(reverse,1,loop[a].drawFrom(d,1));
    loop[b].setParentIslandId(1);
}
const limit = singleGate(loop);
check(limit && !limit.draw && limit.from === 4 && limit.to === 1 && limit.max === 1, "島内の2本目だけ禁止");
loop[4].setRemain1way(1,1);
loop[1].setRemain1way(3,1);
check(!singleGate(loop), "変更済みの上限を反復しない");

const puzzle = "hashi/11/11/3g3g3g3i3g1g2m4g2g2g3g1i2g4g2j24g3g1g2k2g1g3h4g23g2o3h3g3g2g23g1h1g2j2h2l3g3h3g3h3";
const white = "hashi/10/10/r.2.243j382232j13n321.1.j212222n11j43.733j112422r";
for (const [url,i,code,expected] of [[puzzle,41,"1G12",2],[white,37,"1G13",4]] as const) {
    // 旧探索順に固定し、単一出口の有無だけを比較する。
    const before = ratingSummary(url,4,{trialPriority:false,singleGate:false},"lookahead");
    const after = ratingSummary(url,4,{trialPriority:false},"lookahead");
    const trials = (r:typeof after) => r.history.filter(s => s.branch && s.sharedWith === undefined).length;
    check(before.rating && after.rating && trials(before) === expected+1 && trials(after) === expected, "仮定を1回削減");
    const s = after.history[i];
    check(s.stars !== null && displayStars(s.stars) === 4.5, code + " は表示★4.5");
    check(s.code === code && s.reasons?.[0].kind === "singleGate" && s.reasons[0].candidates?.length === 2,
        "内部接続の根拠と出口候補を履歴に残す");
    check(!before.history.some(s => s.code === code), "単一出口の無効化");
}
const regular = new HashiBoard(puzzle);
check(regular.solve(0) === "010" && regular.getResultLogArr().some(l => l.getResultCode() === "1G12"),
    "#17338 通常求解でも2辺カットより先に確定");
console.log("single gate checks passed");
