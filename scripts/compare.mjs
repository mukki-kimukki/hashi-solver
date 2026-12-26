import { isDeepStrictEqual as equal } from "node:util";
import { modes } from "./snapshot.mjs";

const median = values => [...values].sort((a,b) => a-b)[Math.floor(values.length/2)];

// 配列挿入で大量の差分が出ても、各区分の先頭の相違と元データを追えるようにする。
function firstDifference(a,b,path) {
    if (a && b && typeof a === "object" && typeof b === "object") {
        for (const key of new Set([...Object.keys(a),...Object.keys(b)])) {
            if (!equal(a[key], b[key])) return firstDifference(a[key],b[key],path.concat(key));
        }
    }
    return {path, before:a, after:b};
}

export function changes(a,b) {
    const diff = [];
    for (const category of new Set([...Object.keys(a),...Object.keys(b)])) {
        const left = a[category], right = b[category];
        if (equal(left,right)) continue;
        const first = firstDifference(left,right,[category]);
        const step = category === "steps" ? Number(first.path[1])+1 :
            category === "rating" && first.path[1] === "scores" ? Number(first.path[2])+1 :
            category === "proof" || category === "dependencies" ? Number(first.path[1]) : null;
        diff.push({category, step, ...first});
    }
    return diff;
}

function brief({result,steps,proof,rating,dependencies}) {
    return {
        status:result.code, steps:steps.length, proofs:Object.keys(proof).length,
        dependencies:Object.keys(dependencies ?? {}).length,
        stars:rating?.shown, score:rating?.rating?.score,
        leaders:rating?.rating?.leaders.map(s=>s.index+1),
    };
}

export function compare(before,after) {
    if (before.rows.length !== after.rows.length) throw new Error("問題数が異なります");
    const rows = after.rows.flatMap((row,i) => modes.map(mode => {
        const prev = before.rows[i];
        if (prev.id !== row.id || prev.group !== row.group) throw new Error("問題番号または区分が異なります");
        const a = prev[mode], b = row[mode];
        return {id:row.id,group:row.group,mode,
            before:brief(a.result), after:brief(b.result), diff:changes(a.result,b.result),
            baseMs:median(a.samples), currentMs:median(b.samples)};
    }));
    const totals = ["normal","white"].flatMap(group=>modes.map(mode=>{
        const part = rows.filter(r=>r.group===group && r.mode===mode);
        const sum = key=>part.reduce((n,r)=>n+r[key],0);
        return {group, mode, count:part.length, changed:part.filter(r=>r.diff.length).length,
            baseMs:sum("baseMs"),currentMs:sum("currentMs")};
    }));
    return {baseline:before.meta,current:after.meta,totals,rows};
}
