import type { Address } from "../common/Types";
import type { Marks } from "../solver/Reason";
import { UiConstants as uc } from "./UiConstants";

export function columnName(x: number): string {
    let name = "";
    for (let n = x + 1; n > 0; n = Math.floor((n - 1) / 26)) {
        name = String.fromCharCode(65 + (n - 1) % 26) + name;
    }
    return name;
}

export function markedAxes(marks: Marks, address: (id: number) => Address) {
    const columns = new Set<number>(), rows = new Set<number>();
    function add(id: number) {
        const {x, y} = address(id);
        columns.add(x);
        rows.add(y);
    }
    for (const ids of [marks.blue, marks.orange]) ids?.forEach(add);
    for (const edges of [marks.candidates, marks.forced, marks.blocked]) {
        for (const [a,b] of edges ?? []) { add(a); add(b); }
    }
    for (const [column,row] of marks.intersections ?? []) {
        columns.add(address(column).x);
        rows.add(address(row).y);
    }
    return {columns, rows};
}

// Canvasと同じ座標系で既存の余白に配置し、表示切替時も盤面を動かさない。
export class BoardAxes {
    private readonly columns: SVGGElement[];
    private readonly rows: SVGGElement[];
    private active: SVGGElement[] = [];

    constructor(width: number, height: number, private readonly address: (id: number) => Address) {
        const svg = document.getElementById("boardAxes")!;
        const ns = "http://www.w3.org/2000/svg";
        const grid = uc.gridSize;
        const margin = (grid - uc.hintRadius) / 2;
        svg.setAttribute("viewBox", [0,0,(width+1)*grid,(height+1)*grid].join(" "));
        svg.replaceChildren();
        function label(value: string, x: number, y: number) {
            const group = document.createElementNS(ns,"g");
            group.setAttribute("transform","translate(" + x + " " + y + ")");
            const bg = document.createElementNS(ns,"rect");
            bg.setAttribute("x","-9");
            bg.setAttribute("y","-8");
            bg.setAttribute("width","18");
            bg.setAttribute("height","16");
            bg.setAttribute("rx","4");
            const text = document.createElementNS(ns,"text");
            text.setAttribute("font-size",value.length >= 3 ? "8" : "10");
            text.setAttribute("y","0.5");
            text.textContent = value;
            group.append(bg,text);
            svg.append(group);
            return group;
        }
        this.columns = Array.from({length:width}, (_,i) => label(columnName(i),(i+1)*grid,margin));
        this.rows = Array.from({length:height}, (_,i) => label(String(i+1),margin,(i+1)*grid));
    }

    highlight(marks?: Marks) {
        for (const label of this.active) label.classList.remove("marked");
        this.active = [];
        if (!marks) return;
        const {columns,rows} = markedAxes(marks,this.address);
        for (const x of columns) this.active.push(this.columns[x]);
        for (const y of rows) this.active.push(this.rows[y]);
        for (const label of this.active) label.classList.add("marked");
    }
}
