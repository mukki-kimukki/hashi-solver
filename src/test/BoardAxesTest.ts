import { columnName, markedAxes } from "../input/BoardAxes";

function check(ok: boolean) {
    if (!ok) throw new Error("盤面の行列番号");
}
check([0,25,26,51,52,255].map(columnName).join() === "A,Z,AA,AZ,BA,IV");
const address = (id:number) => [{x:9,y:3},{x:9,y:6},{x:26,y:99}][id];
const edge = markedAxes({candidates:[[0,1]]},address);
check([...edge.columns].join() === "9" && [...edge.rows].join() === "3,6");
const cross = markedAxes({intersections:[[2,1]]},address);
check([...cross.columns].join() === "26" && [...cross.rows].join() === "6");
const all = markedAxes({blue:[0],orange:[1],forced:[[0,1]],blocked:[[0,2]]},address);
check(all.columns.size === 2 && all.rows.size === 3);
