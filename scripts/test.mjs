import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

// ソースから列挙し、削除・改名したテストの古い生成物は実行しない。
const tests = readdirSync("src/test").filter(f => f.endsWith("Test.ts")).sort();
if (!tests.length) throw new Error("テストが見つかりません");
let failures = 0;
for (const file of tests) {
    console.log("\n" + file);
    const run = spawnSync(process.execPath, [".verification/build/test/" + file.replace(/\.ts$/, ".js")],
        { stdio: "inherit" });
    if (run.error) throw run.error;
    if (run.status !== 0) failures++;
}
console.log("\nテスト " + tests.length + " 件中 " + failures + " 件失敗");
if (failures) process.exitCode = 1;
await import("./compare.test.mjs");
