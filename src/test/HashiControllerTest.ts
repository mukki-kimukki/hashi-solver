import { HashiController } from "../solver/HashiController";

// 出力の末尾は盤面の各行。隣接数字を橋で上書きせず、盤端で止める。
function outputRows(url: string): string[] {
    const controller = new HashiController(url);
    const lines: string[] = [];
    const log = console.log;
    try {
        console.log = value => lines.push(String(value));
        controller.solve(4);
    } finally {
        console.log = log;
    }
    return lines.slice(-controller.getHeight()).map(row => row.replace(/\n$/, ""));
}

for (const [url, expected] of [
    ["hashi/5/1/1g.g1", ["1-○-1"]],
    ["hashi/2/1/22", ["22"]],
    ["hashi/1/2/22", ["2", "2"]],
    ["hashi/4/1/12g1", ["12-1"]],
    ["hashi/1/4/12g1", ["1", "2", "|", "1"]],
] as const) {
    const rows = outputRows(url);
    if (JSON.stringify(rows) !== JSON.stringify(expected)) throw new Error(url + " " + JSON.stringify(rows));
}

// #19079 は右端の縦橋が最下段の数字に直接つながる。未完でもヒントを保持する。
const rows = outputRows("hashi/4/9/3343i3i3i3336j3i3i33233");
const hints = ["3343", "...3", "...3", "...3", "336.", "...3", "...3", "...3", "3233"];
if (rows.length !== hints.length || hints.some((row, y) =>
    rows[y].length !== row.length || [...row].some((c, x) => c !== "." && rows[y][x] !== c))) {
    throw new Error("#19079 の盤面出力が不正です");
}
console.log("HashiController output checks passed");
