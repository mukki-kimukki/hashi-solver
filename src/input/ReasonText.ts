import { columnName } from "./BoardAxes";
import type { Address } from "../common/Types";
import type { Reason } from "../solver/Reason";

function range(min:number, max:number) {
    return (min === max ? min : min + "〜" + max) + "本";
}

const directions = ["左","上","右","下"];
function amounts(counts:readonly number[]) {
    return counts.flatMap((n,d) => n ? [directions[d] + n + "本"] : []).join("・");
}

export function describeReason(row:Reason): string {
    switch (row.kind) {
        case "noLoopPath": return "緑の経路（" + row.values[0] + "区間）で既に接続済み。赤の破線に橋を引くとループができます";
        case "bridgeConflict":
            return row.values[0] ? "緑の橋も赤の破線も全体接続に必要ですが、交差するため両立できません" :
                "赤の破線に橋が必要ですが、緑の橋と交差するため引けません";
        case "trialRank": {
            const [rank,count,points,short] = row.values;
            return "採用　" + rank + "位 / " + count + "候補　" + points + "点" + (short ? "（本数不足を優先）" : "");
        }
        case "trialOther": {
            const [rank,points,short] = row.values;
            return rank + "位　" + points + "点" + (short ? "（本数不足）" : "");
        }
        case "trialBonus": {
            const [kind,points,slack] = row.values;
            const text = {
                walls: "新たに橋が通る位置 " + row.forced?.length + "か所",
                cross: "交差で消える候補 " + row.blocked?.length + "辺",
                end: "対象辺の端点が完成 " + row.blue?.length + "個",
                near: "周囲の数字が完成 " + row.blue?.length + "個",
                closed: "使い切りで追加できなくなる " + row.blocked?.length + "辺",
                corner: "L字で縦横を遮断（余裕 " + slack + "本）",
                second: "直前に1本目が決まった辺の2本目",
            };
            return "＋" + points + "　" + text[kind];
        }
        case "hint": {
            const [original,remaining] = row.values;
            return original === remaining ? "青の数字には" + remaining + "本必要" :
                "青の数字は" + original + "。すでに" + (original-remaining) + "本あるので残り" + remaining + "本";
        }
        case "limits": {
            const [limits,total] = row.values;
            return "追加できる上限は" + amounts(limits) + "。合計" + total + "本";
        }
        case "minimum": {
            const [dirs,other,need] = row.values;
            const which = dirs.map(d => directions[d]).join("・");
            return which + (dirs.length === 1 ? "を省くと" : "のどれを省いても") +
                "他の方向だけでは最大" + other + "本。必要な" + need + "本に" + (need-other) + "本足りない";
        }
        case "noExit":
        case "localFlags": {
            const [omitted,bounds] = row.values;
            const ends = bounds.flatMap((counts,d) => counts.length ?
                [directions[d] + "は" + counts.map(n => n ? n + "本追加" : "追加なし").join("または")] : []);
            return directions[omitted] + "に追加しない場合、" + ends.join("、") +
                "で行き止まり" + (row.kind === "noExit" ? "。どの配分でも外へつながらない" : "");
        }
        case "digitResult": return amounts(row.values[0]) + "を追加する";
        case "degree": {
            const [hint,other,lower] = row.values;
            return "青の数字は" + hint + "。紫以外に" + (lower ? "最大" : "最低") + other +
                "本なので、紫は合計" + (lower ? "最低" : "最大") + (hint-other) + "本";
        }
        case "terminalIslands": return row.values[0] ?
            "橙の島は残り本数や連鎖の制限で通り抜けられない。接続経路から外す" :
            "橙の①は1本で完成するので、島同士をつなぐ通路にはならない";
        case "partition": return "紫の辺を除くと青と橙を結ぶ経路がなくなる。この2領域をつなぐには紫の辺が必要";
        case "gate": return "橙の入口は残り" + row.values[0] + "本。紫のどれか1方向で使い切る場合を考える";
        case "add": return "緑の位置に" + row.values[0] + "本追加する";
        case "rear": return "青の領域は橙の入口を通らずに外へ抜けられない。末端への橋も迂回路にはならない";
        case "singleGate": return "青の領域から外へ出る橋は橙の残り1本だけ。青の中だけで全ての島をつなぐ";
        case "insideCut": return "緑の辺を除くと青の領域が分断されるため、最低1本を引く";
        case "reserveInside": return "青の島から領域内の別の島へ渡れるのは橙の数字だけ。紫の候補に最低1本を残す";
        case "roots": return "青の領域への出口は橙の2数字に集中。どちらも残り1本で、互いに結ぶと全出口が消える";
        case "cutSum": return "青の数字の合計は" + row.values[0] + "。内部の橋は2ずつ消費するので、唯一の出口も" +
            (row.values[0] % 2 ? "奇数" : "偶数") + "本";
        case "parityOne": return "外につなぐには1本以上必要。合計" + row.values[0] + "本に確定し、" +
            (row.values[0] === row.values[1] ? "これ以上は引けない" : "あと" + (row.values[0]-row.values[1]) + "本引く");
        case "parityTwo": return "青の領域の残りは合計" + row.values[0] + "本。内部で2本ずつ使うため、2出口の合計は正の偶数で最低2本";
        case "cutOptions": {
            const [sum,a,b] = row.values;
            return "青の残りは"+sum+"本。出口①・②の上限は"+a+"本・"+b+"本。合計は正の"+(sum%2?"奇数":"偶数");
        }
        case "cutClosed": return "①に"+row.values[0]+"本、②に"+row.values[1]+"本では橙の残りを使い切り、青とそれ以外が分断される";
        case "cutOver": return "①に"+row.values[0]+"本、②に"+row.values[1]+"本では橙の残り本数を超える";
        case "threeExits": {
            const [sum, minimum] = row.values;
            return "青の領域の残りは計" + sum + "本。内部では2本ずつ消費するため、紫の3出口に最低" + minimum + "本必要";
        }
        case "exitFull": return "紫の辺に" + row.values[0] + "本追加すると橙の数字を使い切り、赤の出口が消える";
        case "exitCapacity": {
            const [use, available, minimum] = row.values;
            return "紫の辺に" + use + "本追加すると、交差と端点の残りを考慮した出口は最大" + available + "本。必要な" + minimum + "本に届かない";
        }
        case "cutBound": {
            const [min,max] = row.values;
            return min === max ? (min ? "緑の位置は"+min+"本で確定" : "赤の位置には引けない")
                : min ? "緑の位置に最低"+min+"本引く" : "紫の位置は最大"+max+"本";
        }
        case "smaller": return "この出口には最大1本。もう一方からも最低1本出す必要がある";
        case "activeHints": return "確定橋でつながった島のうち、未完成なのは橙の" + row.values[0] + "か所だけ";
        case "onlyExit": return "この数字の残り" + row.values[0] + "本を使うと島が完成する。追加できない方向も行き止まりとして扱う";
        case "notifyEnd": return "紫の各方向から個別に" + row.values[0] + "本入ると、その先は行き止まり。引き元に伝える";
        case "pairEnd": return "青から橙へ" + row.values[0] + "本追加すると橙が完成する。青以外の出口がなくなる";
        case "path": return "紫の経路上の" + row.values[0] + "数字は各残り1本。内部に1本追加すると残りは2減る";
        case "partial": return "連鎖の外にある同じ島の数字も、島外の候補はすべて行き止まり。連鎖部分だけで収支を数える";
        case "odd": return "両端から出せるのは合計最大2本。奇数なので1本に限られ、通り抜けられない";
        case "even": return "外へ出る本数は偶数。0本なら孤立するので両端から1本ずつ必要。端の内側には追加できない";
        case "pinch": return "赤の位置に追加しないと両端とも他の方向では足りず、紫の方向へそれぞれ最低" +
            row.values[0] + "本と" + row.values[1] + "本が必要";
        case "pinched": return "交差で赤の2方向を失うと、橙は残り" + row.values[0] + "本に対して最大" + row.values[1] + "本しか引けない";
        case "isolated": return "赤の2方向を失うと、残った相手と使い切って橙の2数字を含む島が孤立する";
        case "diagonal": return row.values[0] ? "連鎖の末端には既に紫の方向の橋がある" :
            row.values[1] > 0 ? "末端は反対側だけでは不足し、紫の2方向に最低" + row.values[1] + "本必要" :
            "末端は反対側だけで使い切ると孤立するため、紫の方向が必要";
        case "relay": return "赤の2方向は両方使えず最大" + row.values[1] + "本。残り" + row.values[0] + "本を満たすには紫の側にも橋が必要";
        case "distribution": return "隣と本数が一致する配分は" + row.values[0] + "通り。追加候補は" +
            row.values[1].map((v,i)=>"左上右下"[i]+v.join("・")).join("、") + "本";
        case "straightGroup": return "青の直線型の縦横" + row.values[0] + "通りを、中継数字で" +
            row.values[1] + "通り、全隣接で" + row.values[2] + "通り、交差禁止で" + row.values[3] + "通りに絞る";
        case "diagonalMerge": return "赤の2辺を両方使うと、先の制約で紫の必須候補がどちらも使えなくなる";
        case "diagonalPair": return "紫の2辺の少なくとも一方が必要なので、両方を遮る赤の2辺は同時に使えない";
        case "diagonalAB": return "青の残り" + row.values[0] + "本に対し、紫を除くと橙が受けられるのは最大" +
            row.values[1] + "本" + (row.values[2] ? "（使い切ると孤立する場合を除外）" : "") +
            "。紫に最低1本必要";
        case "diagonalLimit": return "起点の紫の2方向を両方使うと先の橋を塞ぐ。最大" + row.values[1] +
            "本なので反対側に最低" + (row.values[0]-row.values[1]) + "本必要";
        case "grid": return "横" + row.values[0] + "・縦" + row.values[1] + "マス単位で市松に塗る。残りの青 − 橙は" +
            row.values[2] + "本。同色間の橋の差はその半分の" + row.values[2]/2 + "本";
        case "holes": return (row.values[0] ? "橙" : "青") + "同士を結ぶ候補は最大" + row.values[1] +
            "本、収支から最低" + row.values[2] + "本必要。同じ中点では縦横を重複して数えない";
        case "hole": return "他の位置を最大限使っても、この中点を通る橋は最低" + row.values[0] + "本必要";
        case "whiteExits": {
            const [a,b] = row.values;
            return "白丸は合計に含めない。白丸への候補は青から" + a + "か所（1本ごとに差＋1）、橙から" + b + "か所（差−1）";
        }
        case "shortage": {
            const [a,b,max] = row.values;
            return "必要な差は青 " + a + " − 橙 " + b + " ＝ " + (a-b) +
                "。異色間は相殺し、青同士は＋2、青から色のないヒントへは＋1。差は最大" + max + "で不足";
        }
        case "allocation": return "紫の辺を追加" + row.values[0] + "本に固定すると、青の境界で残り本数を配り切れない";
        case "alternatives": return "紫の辺を使わない場合と、それに交差する赤の全辺を使わない場合に分ける";
        case "omit": return "赤の候補を除くと" + (row.values[0] ? "残りの候補の上下限を絞れる" : "本数の収支が成立しない");
        case "propagation": return "本数の収支から緑の辺が必要。交差する赤の辺が使えなくなる";
        case "interval": return "この場合、紫の位置に追加できるのは" + range(...row.values);
        case "islands": {
            const [a] = row.values;
            return "島は" + a + "個。各島の代表を青で表示。接続には最低" + (a-1) + "辺が必要";
        }
        case "remaining": {
            const [a] = row.values;
            return "残り合計 " + a + " ÷ 2 ＝ " + a/2 + "本。すべて島同士の接続に必要";
        }
        case "positions": {
            const [a] = row.values;
            return "別の島へ引ける候補は" + a + "辺。二重橋も1辺と数える";
        }
        case "crossings": {
            const [a, b] = row.values;
            return "印の交点は辺を重複させず" + b + "組。各組で少なくとも1辺を失い、最大" + (a-b) + "辺";
        }
        case "cycles": {
            const [a] = row.values;
            return "赤の候補に独立な閉路が" + a + "個。接続に使える辺をさらに" + a + "辺引く";
        }
        case "tight": {
            const [a, b, c] = row.values;
            return a + " − " + b + (c ? " − " + c : "") + " ＝ " + (a-b-c) + "辺。必要数と一致し、余裕はない";
        }
        case "treeReserve": {
            const [sum, largest, shared, minimum] = row.values;
            return "青の数字は島外に上限まで引いても計" + sum + "本不足。" +
                (shared ? "個別の最大不足" + largest + "本と両端での重複を考慮し、" : "") +
                "紫の島内候補で最低" + minimum + "本を使う";
        }
        case "treeBalance": {
            const [remaining, reserved] = row.values;
            return "残り" + remaining + " ÷ 2 − 島内消費" + reserved + " ＝ " +
                (remaining/2-reserved) + "本。残りはすべて島同士の接続に必要";
        }
        case "treeLimit": {
            const [a] = row.values;
            return a ? "異なる島をつなぐ各位置は最大1本。2本目は引けない" : "同じ島の中では接続先が増えないので追加禁止";
        }
        case "required": {
            const [a] = row.values;
            return "最大数を保つため必ず使う" + a + "辺に1本ずつ引く";
        }
        case "passage": return "青の島の出口は2か所。通り抜けるには両方を使う必要がある";
        case "trying": return "紫の位置に1本追加した場合を調べる";
        case "capacity": {
            const [a, b] = row.values;
            return a < 0 ? "紫の2辺を使うと橙の数字で" + (-a) + "本超過する" :
            "紫の2辺を使うと橙の数字に残り" + a + "本必要だが、最大" + b + "本しか引けない";
        }
        case "conflict": return "紫の辺と交差する赤の辺は使えない";
        case "split": {
            const [a, b] = row.values;
            return b + "島のうち青の" + a + "島にしか届かず、橙の領域と分断される";
        }
        case "loopPath": return "すべて②なので全体は1つのループ。青の確定経路を除いても残りは1本の道になる";
        case "loopExits": return "青と橙を直接つなぐ紫の" + row.values[0] + "辺のうち、少なくとも1辺が必要";
        case "loopOmit": return "紫の2辺で青の②を使い切ると、赤の辺は使えない";
        case "loopFull": return "紫の辺で橙の②が完成し、赤の辺は使えない";
        case "loopRequired": return "紫の2辺を併用すると領域間の接続が消える。青の②から緑の辺に1本引く";
        case "routeSource": return row.values[0] + "手目の紫の橋で青から橙へ進んだ方向を引き継ぐ";
        case "routeGoal": return "青の島から橙の島まで、途中で行き止まりにならない経路が必要";
        case "routeSpent": return "橙の数字は予約した橋で使い切るので、赤の辺に進めない";
        case "routeHold": return "紫の辺に" + row.values[0] + "本追加したとき、つながった側の出口をまとめて調べる";
        case "routeForward": return "目標へ進める出口は緑の辺だけなので1本引く";
        case "routeCap": return row.values[0] ? "目標に届かないため、紫の辺への追加は1本まで" : "目標に届かないため、赤の辺への追加を禁止";
        case "routeDead": return "赤の出口からは目標に到達できない。枝として使える場合は残す";
        case "routeReserve": return "目標へ向かう唯一の出口に1本を予約し、その先の出口を調べる";
        case "routeStart": return "青の島から赤の辺を使わずに、その先の島までつながるか調べる";
        case "routeLimit": {
            const [need, available] = row.values;
            return need < 0 ? "紫の経路を通ると橙の数字で" + (-need) + "本超過する" :
                "紫の経路を通ると橙の数字に残り" + need + "本必要だが、最大" + available + "本しか引けない";
        }
        case "routeRequired": return "どの迂回経路も使えないため、緑の辺に1本引く";
        case "detour": return "赤の2辺を同時に使えず、この島は通り抜けられない。残る経路で必須の緑の辺に1本引く";
        case "colors": {
            const [a, b] = row.values;
            return "領域内の残りは青のAが" + a + "本、橙のBが" + b + "本。内部の橋は両色を1本ずつ使う";
        }
        case "exits": {
            const [a, b, c] = row.values;
            return (a ? "B" : "A") + "側の出口は合計" + range(b,c) + "。各数字の残りと内外の候補から算出";
        }
        case "balance": {
            const [a, b, c, d, e, f] = row.values;
            return "外に出る本数も A − B ＝ " + a + "。" + (b && !a ? "外とつなぐため両色1本以上。" : "") +
            "Aは" + range(c,d) + "、Bは" + range(e,f);
        }
        case "vertex": {
            const [a, b, c] = row.values;
            return "注目した数字は残り" + a + "本。同色の他の出口を考慮すると外へ" + range(b,c);
        }
        case "group": {
            const [a, b, c, d] = row.values;
            return (a ? "外向き" : "内向き") + "の合計は" + range(b,c) + "。対象以外の候補は最大" + d + "本";
        }
        case "exclusive": return "この2つの出口は交差する。少なくとも一方は使えない";
        case "without": {
            const [a] = row.values;
            return "赤の出口を使わない場合" + (a ? "の制限を調べる" : "は本数の収支が成立しない");
        }
        case "result": {
            const [a, b] = row.values;
            return a ? "緑の位置に最低" + a + "本追加する" : b ? "紫の位置への追加は最大" + b + "本" : "赤の位置には追加できない";
        }
    }
}

// 文言の組み立てはDOM操作や盤面の選択処理に依存しない。
export function reasonLabels(rows:readonly Reason[], address:(id:number) => Address) {
    const point = (id:number) => {
        const {x,y} = address(id);
        return (y+1) + "行" + (x+1) + "列";
    };
    let alternative = 0;
    return rows.map((reason,i) => {
        if (reason.kind === "trialRank" || reason.kind === "trialOther") {
            const cell = (id:number) => {
                const {x,y} = address(id);
                return columnName(x)+(y+1);
            };
            const edge = reason.candidates?.[0];
            return describeReason(reason) + (edge ? "　" + edge.map(cell).join("–") : "");
        }
        if (reason.kind === "trialBonus") return describeReason(reason);
        const conclusion = i === rows.length-1;
        let prefix = "";
        if (reason.kind === "without" || reason.kind === "omit") prefix = "場合" + (++alternative) + "　";
        if (reason.kind === "cutOptions" && reason.candidates) {
            prefix = reason.candidates.map(([a,b],k)=>(k?"②":"①")+point(a)+"〜"+point(b)).join("　")+"　";
        }
        if (reason.kind === "capacity" && reason.orange) prefix = point(reason.orange[0]) + "　";
        if (reason.kind === "vertex" && reason.blue) prefix = point(reason.blue[0]) + "　";
        if (conclusion) prefix = alternative ? "両場合からの結論　" : "結論　";
        return prefix + describeReason(reason);
    });
}
