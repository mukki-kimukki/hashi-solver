import type { RatingSummary } from "../solver/RatingSummary";
import { abBreakdown, extendedCutStars, passageBreakdown, routeBreakdown } from "../solver/TechniqueScoring";
import { Level, stages } from "../solver/TechniqueStages";
import { chainStars, displayStars, stepStars } from "../solver/Stars";
import { inheritedCost } from "../solver/EndScoring";
import { trialLabel } from "../solver/TrialHistory";

type Line = {label:string; value:string; index?:number};
const fmt = (n:number, places=3) => String(Number(n.toFixed(places)));
const star = (n:number) => "★" + displayStars(n).toFixed(1);
const points = (n:number) => fmt(n,2) + "点";
const plus = (n:number) => (n > 0 ? "＋" : "") + points(n);

function displayRule(stars:number) {
    if (stars < 1.5) return "★1帯は1を超えた分を2倍";
    if (stars >= 4.5) return "★5帯は4.5からの差を2倍（上限★5.9）";
    return "内部評価に0.5を加えて表示";
}

export function proofNote(data:RatingSummary,path:number[]) {
    const [first,...indices] = path;
    let hints = data.explanations[first].proofHints;
    let branch = data.history[first].branch;
    for (const [depth,index] of indices.entries()) {
        const part = hints?.[index];
        const row = branch?.rows[index];
        if (!part || !row || row.base === undefined) return;
        if (depth === indices.length-1) {
            const base = row.branch ? "内側の合計を1回計上" : row.code === "1X01" ? "使い切り固定1点" :
                "ヒント"+part.hints+"個 ＋ 読み替え"+part.adjusted+"個";
            const scale = row.branch ? (row.branch.multiStage ? "多段仮定" : "先読み") : "通常手筋";
            return base+"。"+scale+"の換算で加重前の"+row.base+"点を★に反映。";
        }
        hints = part.children;
        branch = row.branch;
    }
}

function conversion(data:RatingSummary, i:number) {
    const {code,baseScore,score,stars,endComparison} = data.history[i];
    const {level,ab,cutRadius,passage,routeLoad,hints=0,adjusted=0,wallNonStandard} = data.explanations[i];
    if (stars === null || score === null || baseScore === null) return [];
    const lines:Line[] = [];
    const rule = (label:string,value:string) => lines.push({label,value});
    const fixed = stages[level].fixedStars;
    if (ab) {
        const large = ab.kind === "wideAB" && (hints >= 16 ||
            data.explanations.filter(e => e.ab?.kind === "wideAB").length >= 2);
        const {bonus,extra,load,region,depth,merges,combination} =
            abBreakdown(ab.kind,baseScore,ab.crossing,large,data.history[i].reasons);
        rule("AB原理の基準", "4.0");
        rule(large ? "広域AB（16ヒント以上または複数回）" : "種類による加点", "＋" + bonus);
        if (extra) rule("交差の考慮","＋"+fmt(extra));
        rule("6点から倍ごとに＋0.1","＋"+fmt(load));
        if (region) rule("斜め制約に使う局所領域の選択","＋"+fmt(region));
        if (combination) rule("追加の依存"+depth+"段 × 0.1 ＋ 合流"+merges+"か所 × 0.15（上限0.5）","＋"+fmt(combination));
        rule("AB原理の内部評価","上限5.0");
        if (level === Level.abChain) rule("AB原理から最低本数の連鎖", "下限4.5（★5.0）");
    } else if (code === "1M00") {
        rule("斜め連鎖の長さと読み替え（上限4.4）",hints+"数字で"+fmt(chainStars(hints,0))+" ＋ "+fmt(adjusted*0.1));
    } else if (wallNonStandard !== undefined) {
        rule("壁際の基準3.0に、3点を超えた分と③④以外の数字ごとに＋0.1", "③④以外 "+wallNonStandard+"個");
    } else if (code === "1V01") {
        const path = data.history[i].reasons?.find(r => r.kind === "noLoopPath");
        if (path) rule("ループ禁止・既存経路 " + path.values[0] + "区間", "内部評価 " + fmt(stars));
    } else if (code === "1G15") {
        rule("2辺カットと出口の使い切り禁止","基準 4.0（★4.5）");
        rule("関与ヒントは4個から倍ごとに＋0.25（上限5.0）",hints+"個で＋"+fmt(stars-4));
        rule("残り本数の読み替え","思考負荷のみ");
    } else if (code === "1G18") {
        rule("3辺カットの領域の出口本数制限","固定 4.5（★5.0）");
    } else if (code === "1G17") {
        rule("全域木で島内消費を差し引く","固定 4.5（★5.0）");
    } else if (code === "1G16") {
        rule("単一ループの接続経路の本数制限","固定 4.5（★5.0）");
    } else if (level === Level.routeFollow) {
        rule("方向と目標を引き継ぐため距離・交差の加点なし", "固定 "+star(stars));
    } else if (routeLoad) {
        const {distance,reserved,crossings} = routeLoad;
        const {range,base,reading,extra} = routeBreakdown(routeLoad,baseScore);
        rule("根拠まで"+distance+"段と延伸"+reserved+"辺＋1の大きい方","距離"+range);
        rule("距離による基準",fmt(base)+"（"+star(base)+"）");
        rule("読み取り6点から倍ごとに＋0.05（上限0.15）","＋"+fmt(reading));
        if (crossings) rule("交差"+crossings+"組、2組目から＋0.05（上限0.15）","＋"+fmt(extra));
    } else if (cutRadius !== undefined) {
        const tree = baseScore/5-1;
        rule("末端距離"+tree+"と行き止まりの必要半径"+cutRadius+"の大きい方","距離"+Math.max(tree,cutRadius));
        rule("2.5から1段ごとに＋0.15（上限3.1）",fmt(extendedCutStars(tree,cutRadius)));
    } else if (passage) {
        const {distance,depth,merges,multipleCrossings,inherited} = passage;
        const {span} = passageBreakdown(passage);
        rule("接続経路の基準（上限5.0）","3.5（★4.0）");
        rule("根拠距離"+distance+"と経路長"+(depth+1)+"の大きい方、2段目から＋0.1（最大0.5）","＋"+fmt(span*0.1));
        if (depth) rule("予約の深さ"+depth+"段 × 0.1","＋"+fmt(depth*0.1));
        if (merges) rule("迂回路の合流"+merges+"か所 × 0.15","＋"+fmt(merges*0.15));
        if (multipleCrossings) rule("同じ数字の候補を複数遮る","＋0.15");
        if (inherited) rule("行き止まり情報を利用","＋0.1");
    } else if (code === "1G09") {
        rule("全域木で閉路を差し引く","固定 4.5");
    } else if (fixed !== undefined) {
        rule(stages[level].name+"の基準", "固定 "+fixed.toFixed(1));
    } else if (level === Level.boardBalance || level === Level.oneEdgeCut) {
        rule(stages[level].name+"は4.0から最大5.0", (level===Level.boardBalance?6:3)+"点から倍ごとに＋0.2");
    } else if (level === Level.trial || level === Level.nestedTrial) {
        rule(level === Level.trial ? "先読みは1点から10倍ごとに＋0.5" : "多段仮定は50点から10倍ごとに＋0.1",
            level === Level.trial ? "3.0〜4.5" : "4.8〜5.0");
    } else {
        rule("通常手筋は3点まで1.0、以降1点ごとに＋0.36","上限 3.1");
        if (level === Level.parity) rule("奇数・偶数連鎖の下限","2.5");
    }
    if (endComparison && score !== baseScore)
        rule("継承後の換算も比較し、高い方を採用",fmt(stepStars(level,score)));
    if (endComparison?.sources.some(s => s.depth >= 2))
        rule("依存が2段以上のため下限を適用","4.0（★4.5）");
    rule(displayRule(stars),fmt(stars)+" → "+star(stars));
    return lines;
}

export function stepBreakdown(data:RatingSummary,i:number) {
    const row = data.history[i];
    const {branch,code,baseScore,score,endComparison,sharedWith} = row;
    const {level,hints=0,adjusted=0,cutScore} = data.explanations[i];
    const costs:Line[] = [], proof:Line[] = [];
    const add = (label:string,value:string,index?:number) => costs.push({label,value,index});
    if (sharedWith !== undefined) {
        add("同じ仮定の証明を共有", (sharedWith+1)+"手目で計上済み",sharedWith);
    } else if (baseScore === null) {
        add("証明の点数を確定できません","未採点");
    } else if (branch) {
        const base = branch.rows.reduce((n,r) => n+(r.base??0),0);
        add("採用"+branch.kept+"手の基礎点（除外"+branch.removed+"手）",points(base));
        if (!branch.multiStage) add("採用順に ×1、×2、… と加重",plus(baseScore-base));
        else add("多段仮定は子の合計を1回だけ加算","全段 ×1");
        branch.rows.forEach((r,index) => {
            if (r.kind === "kept" && r.base !== undefined && r.points !== undefined)
                proof.push({label:index+"手目　"+trialLabel(r),value:r.base+" × "+r.factor+" ＝ "+points(r.points)});
        });
    } else if (code === "1X01") {
        add("使い切りの固定点","1点");
    } else if (cutScore !== undefined) {
        add(level === Level.basicCutEdge ? "末端からの距離 "+cutScore :
            "（距離 "+(cutScore/5-1)+" ＋ 1）× 5",points(cutScore));
    } else {
        add("基礎点　関与ヒント "+hints+"個 × 1点",points(hints));
        const basic = (level === Level.local || level === Level.capacity) && !row.endDependencies.length && !code.startsWith("1H");
        const extra = baseScore-hints;
        add(basic ? "未完成の隣の読み替え "+extra/2+"個 × 2点" : "残り本数の読み替え "+adjusted+"個 × 1点",plus(extra));
    }
    const sources = endComparison?.sources.filter(s => s.depth > 0) ?? [];
    if (sources.length && baseScore !== null) {
        add("継承前の小計",points(baseScore));
        const ignore = code === "1X01" && sources.every(s=>s.depth<2);
        for (const s of sources) {
            const prefix = (s.step+1)+"手目・深さ"+s.depth+"　";
            if (s.score === null || ignore) {
                add(prefix+data.history[s.step].name,ignore?"固定点を優先":"未採点",s.step);
                continue;
            }
            const cost = inheritedCost(s.score);
            const term = cost === s.score ? String(cost) : s.score+" → "+fmt(cost);
            add(prefix+term+" × 1.3"+(s.depth === 1 ? "" : "^"+s.depth),plus(cost*1.3**s.depth),s.step);
        }
    }
    if (score !== null && sharedWith === undefined) add("思考負荷の合計",points(score));
    return {costs,proof,stars:conversion(data,i)};
}

export function puzzleBreakdown(data:RatingSummary) {
    const rating = data.rating;
    const lines:Line[] = [];
    if (!rating) return lines;
    const {leaders,baseStars,adjustment,floor,load,stars} = rating;
    let mean = 0;
    leaders.forEach(({index,stars},rank) => {
        const weight = [[100],[60,40],[60,25,15]][leaders.length-1][rank];
        mean += stars*weight/100;
        lines.push({label:(index+1)+"手目　"+data.history[index].name,value:fmt(stars)+" × "+weight+"%",index});
    });
    lines.push({label:"上位手の加重平均",value:fmt(mean)},
        {label:"最難手からの低下は最大0.4",value:"基本評価 "+fmt(baseStars)});
    if (adjustment.proofHints.length) lines.push({label:"先読み補正（盤面"+adjustment.hintCount+"個＋証明"+adjustment.total+"個）",
        value:(adjustment.delta>0?"＋":"")+fmt(adjustment.delta)});
    lines.push({label:"探索負荷 "+load+"点による下限",value:fmt(floor)});
    if (data.guarantee) lines.push({label:(data.guarantee.index+1)+"手目　"+data.guarantee.reason,
        value:"下限 "+fmt(rating.techniqueFloor),index:data.guarantee.index});
    lines.push({label:"補正後の評価と下限の最大値",value:fmt(stars)},
        {label:displayRule(stars),value:fmt(stars)+" → "+star(stars)});
    return lines;
}

type Jump = (index:number)=>void;
export function lineList(lines:Line[],jump:Jump) {
    const list = document.createElement("div");
    list.className = "scoreLines";
    for (const {label,value,index} of lines) {
        const item = document.createElement(index === undefined ? "div" : "button");
        if (item instanceof HTMLButtonElement && index !== undefined) {
            item.type = "button";
            item.title = (index+1)+"手目の盤面へ移動";
            item.onclick = () => jump(index);
        }
        const name = document.createElement("span"), amount = document.createElement("b");
        name.textContent = label;
        amount.textContent = value;
        item.append(name,amount);
        list.append(item);
    }
    return list;
}

export function scoreDetails(data:RatingSummary,i:number,jump:Jump) {
    const row = data.history[i];
    const detail = document.createElement("details");
    detail.className = "scoreDetails";
    const summary = document.createElement("summary");
    summary.textContent = (i+1)+"手目の思考負荷と★の内訳"+(row.score !== null && row.sharedWith === undefined ? "　"+points(row.score) : "");
    detail.append(summary);
    const {costs,proof,stars} = stepBreakdown(data,i);
    const note = (text:string) => {
        const p = document.createElement("p");
        p.textContent = text;
        detail.append(p);
    };
    note("思考負荷は、ヒントを読み取ったり先を読んだりする手間の目安です。");
    detail.append(lineList(costs,jump));
    if (row.endComparison) note("継承元を選ぶとその盤面に移動します。9点を超える分を圧縮し、同じ出典は最も深い経路で1回だけ数えます。合計は丸める前の値で計算します。");
    if (proof.length) {
        const sub = document.createElement("details"), title = document.createElement("summary");
        title.textContent = "証明の採用手と重み";
        sub.append(title,lineList(proof,jump));
        detail.append(sub);
    }
    if (stars.length) {
        note("★への換算　手筋ごとに基準が異なります。");
        detail.append(lineList(stars,jump));
    }
    if (row.search) note("探索負荷 ＋"+row.search.points+"点（近くに候補なし、全体で"+row.search.candidates+"か所）。問題全体の下限にだけ使います。");
    return detail;
}
