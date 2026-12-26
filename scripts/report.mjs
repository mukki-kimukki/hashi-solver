import { writeFileSync } from "node:fs";
import { compare } from "./compare.mjs";

const groupName = {normal:"通常", white:"白丸"};
const modeName = {normal:"通常求解", technique:"手筋優先", lookahead:"先読み優先"};
const label = {result:"結果・盤面",steps:"手順",proof:"仮定証明",rating:"難易度",dependencies:"依存関係"};
const status = {"010":"完解","091":"未完","093":"複数解","9H0":"解なし"};
const escape = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const preview = value => escape((JSON.stringify(value) ?? "なし").slice(0,240));
const time = x => x.toFixed(2);
const gap = row => row.currentMs-row.baseMs;
const delta = row => (gap(row)>0 ? "+" : "") + time(gap(row));
const change = (a,b) => a===b ? a : a+" → "+b;
const rating = r => r.stars == null ? "—" : "★"+r.stars.toFixed(1)+"（"+r.score+"点）";
const summary = m => escape(m.revision.slice(0,8)+(m.dirty?"＋変更":"")+" / "+m.node+" / "+m.repeats+"回");

function detail(d) {
    const title = label[d.category]+(d.step ? " "+d.step+"手目" : "");
    return `<details><summary>${title}</summary><code>${escape(d.path.join("."))}<br>− ${preview(d.before)}<br>＋ ${preview(d.after)}</code></details>`;
}

function html({baseline,current,totals,rows}) {
    const changed = new Set(rows.filter(r=>r.diff.length).map(r=>r.id)).size;
    const times = t=>`<td>${time(t.baseMs)}</td><td>${time(t.currentMs)}</td><td>${delta(t)}</td>`;
    const overview = totals.map(t=>`<tr><td>${groupName[t.group]} ${t.count}問</td><td>${modeName[t.mode]}</td>
        <td>${t.changed}</td>${times(t)}</tr>`).join("");
    const cases = rows.map(r=>{
        const a=r.before,b=r.after;
        return `<tr data-id="${r.id}" data-group="${r.group}" data-mode="${r.mode}" data-ms="${r.currentMs}" data-delta="${gap(r)}"
            class="${r.diff.length?"changed":""}" data-status="${b.status==="010"?"done":"other"}">
            <td>#${r.id}</td><td>${groupName[r.group]}</td><td>${modeName[r.mode]}</td>
            <td>${escape(change(status[a.status]??a.status,status[b.status]??b.status))}</td>
            <td>${change(a.steps,b.steps)}</td><td>${change(a.proofs,b.proofs)}</td><td>${change(a.dependencies,b.dependencies)}</td>
            <td>${change(rating(a),rating(b))}</td><td>${change(a.leaders?.join("・")??"—",b.leaders?.join("・")??"—")}</td>
            ${times(r)}<td>${r.diff.map(detail).join("")||"一致"}</td></tr>`;
    }).join("");
    return `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>橋をかけろ｜回帰テスト</title><style>
body{font:14px/1.6 system-ui;background:#f3f6fa;color:#183044;margin:3vw;font-variant-numeric:tabular-nums}
h1{font-size:24px}section{background:white;border-radius:10px;overflow:auto;max-height:66vh}
table{width:100%;border-collapse:collapse;white-space:nowrap}th,td{padding:7px 10px;border-bottom:1px solid #e1e7ed;text-align:right}
th{position:sticky;top:0;background:#14334a;color:white}td:first-child,th:first-child{text-align:left}
strong{color:${changed?"#ad4015":"#006959"}}.changed{background:#fff1de}summary{cursor:pointer;color:#923613}
code{display:block;width:350px;white-space:normal;overflow-wrap:anywhere;text-align:left}
nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}input,select{font:inherit;padding:6px}input{width:100px}
</style><h1>橋をかけろ　173問の回帰テスト　<strong>${changed}問に差分</strong></h1>
<p>基準　${summary(baseline)}　→　今回　${summary(current)}　／　仮定深度 ${current.depth}・白丸は接続必須</p>
<section><table><thead><tr><th>区分</th><th>履歴</th><th>差分のある問題数</th><th>基準 ms</th><th>今回 ms</th><th>増減 ms</th></tr></thead><tbody>${overview}</tbody></table></section>
<p>時間は各問の中央値を合計。通常は solve、評価は ratingSummary を計測。時間の変動は合否に含めません。</p>
<nav><input id="query" placeholder="問題番号" aria-label="問題番号">
<select id="group" aria-label="問題区分"><option value="">全問題</option><option value="normal">通常</option><option value="white">白丸</option></select>
<select id="mode" aria-label="履歴"><option value="">全履歴</option><option value="normal">通常求解</option><option value="technique">手筋優先</option><option value="lookahead">先読み優先</option></select>
<select id="filter" aria-label="結果"><option value="">全結果</option><option value="changed">差分あり</option><option value="other">未完・解なし等</option></select>
<select id="order" aria-label="並べ替え"><option value="id">問題番号順</option><option value="ms">時間が長い順</option><option value="delta">増加が大きい順</option></select><span id="count"></span></nav>
<section><table><thead><tr><th>問題</th><th>区分</th><th>履歴</th><th>結果</th><th>ログ数</th><th>仮定関連</th><th>依存あり</th><th>評価</th><th>上位3手</th><th>基準 ms</th><th>今回 ms</th><th>増減 ms</th><th>差分</th></tr></thead><tbody id="cases">${cases}</tbody></table></section>
<p>通常求解は終了ログを含みます。仮定関連は分岐・証明・共有参照のある本線ログ数、依存ありは通知元を持つ評価手順数です。差分欄で各区分の最初の相違を開けます。手順表示は1始まり、配列の添字は0始まりです。</p>
<script>
const el=id=>document.getElementById(id), body=el("cases"), rows=Array.from(body.rows);
function update(){
    const q=el("query").value.trim().replace(/^#/,""), key=el("order").value, f=el("filter").value;
    let n=0;
    for(const row of rows.sort((a,b)=>key==="id"?a.dataset.id-b.dataset.id:b.dataset[key]-a.dataset[key])){
        row.hidden=!row.dataset.id.includes(q)||["mode","group"].some(k=>el(k).value&&row.dataset[k]!==el(k).value)||
            (f==="changed"&&!row.classList.contains("changed"))||(f==="other"&&row.dataset.status==="done");
        if(!row.hidden)n++;
        body.append(row);
    }
    el("count").textContent=n+"件";
}
document.querySelector("nav").addEventListener("input",update);update();
</script></html>`;
}

export function report(before,after,dir) {
    const data = compare(before,after);
    writeFileSync(dir+"diff.json",JSON.stringify(data,null,2));
    writeFileSync(dir+"report.html",html(data));
    for (const t of data.totals)
        console.log(groupName[t.group],modeName[t.mode],t.count+"問", "差分 "+t.changed+"問",
            time(t.baseMs)+" → "+time(t.currentMs)+" ms");
    const changed = data.rows.filter(r=>r.diff.length);
    for (const r of changed.slice(0,20))
        console.log("#"+r.id,modeName[r.mode],r.diff.map(d=>d.path.join(".")).join(", "));
    console.log(dir+"report.html",dir+"diff.json");
    return changed.length;
}
