import { numberLog } from "../solver/NumberReasons";
import { DefResult } from "../common/Types";
import { generateNumLogicCases } from "./numLogicCaseGenerator";
import { NumLogicCase } from "./numLogicTestBuilder";
import { expectResult } from "./numLogicOracle";

function hasDifferentDraw(actual: DefResult, expected: DefResult): boolean {
  return actual[0].some((cur, i) => cur !== expected[0][i]);
}

function printFailure(
  testCase: NumLogicCase,
  actual: DefResult,
  expected: DefResult
): void {
  console.log(`case ${testCase.caseId} remain=${testCase.remainSelf}`);
  console.log(" expected " + expected);
  console.log(" actual   " + actual);
  console.log("-------------------------");
}

function runCase(testCase: NumLogicCase): number {
  try {
    const actual = testCase.num.checkLogics(false)[0];
    const expected = expectResult(testCase.num, testCase.patterns);
    if (actual[1].startsWith("1")) {
      const { reasons } = numberLog(testCase.num, ...actual);
      if (actual[1] === "1X01") {
        if (reasons) throw new Error("使い切りには根拠を付けない");
      } else {
        const explained = new Set<number>();
        for (const row of reasons ?? []) {
          if (row.kind === "minimum" && row.values[1] < row.values[2]) {
            row.values[0].forEach(d => explained.add(d));
          }
          if (row.kind === "noExit") explained.add(row.values[0]);
        }
        const last = reasons?.at(-1);
        if (last?.kind !== "digitResult" || last.values[0].join() !== expected[0].join() ||
            actual[0].some((n,d) => (n > 0) !== explained.has(d))) throw new Error("数字手筋の根拠と確定方向が不一致");
      }
    }

    if (actual[1].charAt(0) !== expected[1].charAt(0)) {
      printFailure(testCase, actual, expected);
      return 1;
    }

    if (hasDifferentDraw(actual, expected)) {
      printFailure(testCase, actual, expected);
      return 1;
    }

    return 0;
  } catch (_error) {
    throw new Error(`error at ${testCase.caseId} remain=${testCase.remainSelf}`);
  }
}

let totalCount = 0;
let errorCount = 0;

for (const testCase of generateNumLogicCases()) {
  totalCount += 1;
  errorCount += runCase(testCase);
}

console.log(`checked cases = ${totalCount}`);
console.log(`error count = ${errorCount}`);
if (errorCount) throw new Error("NumTest failed: " + errorCount);
