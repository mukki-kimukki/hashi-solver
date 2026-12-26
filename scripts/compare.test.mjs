import assert from "node:assert/strict";
import { changes, compare } from "./compare.mjs";

const result = {
    result:{code:"010",bridges:[[1,0,0,0]]},
    steps:[{code:"1I31"},{code:"1G14"}],
    proof:{2:{evidence:{steps:[{inner:{weighted:12}}]}}},
    dependencies:{2:{endDependencies:[0]}},
    rating:{scores:[{score:6},{score:39.8}]},
};
const copy = structuredClone(result);
copy.steps[1].code = "1G10";
copy.proof[2].evidence.steps[0].inner.weighted++;
copy.dependencies[2].endDependencies = [];
copy.rating.scores[1].score = 32;
assert.deepEqual(changes(result,copy).map(x=>[x.category,x.step]),
    [["steps",2],["proof",2],["dependencies",2],["rating",2]]);
assert.equal(changes(result,copy)[1].before,12);
assert.equal(changes(result,copy)[1].after,13);
const run = {result,samples:[3,4,1]};
const before = {rows:[{id:1,group:"normal",normal:run,technique:run,lookahead:run}]};
const after = structuredClone(before);
after.rows[0].normal.samples = [9,1,5];
const [row] = compare(before,after).rows;
assert.equal(row.baseMs,3);
assert.equal(row.currentMs,5);
assert.deepEqual(row.diff,[]);
after.rows[0].technique.result = copy;
assert.equal(compare(before,after).rows[1].diff.length,4);
console.log("検証ツールの差分・時間集計テスト成功");
