import { techniqueLabel } from "./solver/TechniqueLabel";
import { trialLabel, trialName, type TrialHistory, type TrialRow } from "./solver/TrialHistory";
import type { RatingSummary } from "./solver/RatingSummary";
import { starLabel, stepStars } from "./solver/Stars";
import { Level } from "./solver/Difficulty";
import { BoardControls } from "./input/BoardControls";
import { DifficultyPanel } from "./input/DifficultyPanel";
import { HashiController } from "./solver/HashiController";
import { CanvasController } from "./input/CanvasController";
import { BranchOutcome, ResultLog } from "./solver/ResultLog";
import { InputLog } from "./input/inputLog";
import { HashiBaseConstants as hbc } from "./solver/HashiBaseConstants";
import { UiConstants as uc } from "./input/UiConstants";
import { InputType } from "./common/Types";

const bodyElement = document.getElementById("body") as HTMLBodyElement;
const autoImport = document.getElementById("autoImport") as HTMLInputElement;
const importButton = document.getElementById("importButton") as HTMLButtonElement;
const autoSolve = document.getElementById("autoSolve") as HTMLInputElement;
const solveButton = document.getElementById("solveButton") as HTMLButtonElement;
const urlElement = document.getElementById("url") as HTMLInputElement;
const whiteOption = document.querySelector<HTMLLabelElement>("#whiteOption")!;
const allowZeroWhite = document.querySelector<HTMLInputElement>("#allowZeroWhite")!;
const solveDepthElement = document.getElementById("solveDepth") as HTMLInputElement;
const stepElement = document.getElementById("divStep") as HTMLElement;

const trialScroll = document.createElement("div");
trialScroll.id = "trialScroll";
trialScroll.setAttribute("role", "region");
trialScroll.setAttribute("aria-label", "仮定の履歴");
const historyTools = document.getElementById("historyTools")!;
const excludedHelp = document.querySelector<HTMLDetailsElement>("#excludedHelp")!;
const trialNav = document.getElementById("trialNav")!;
const trialRange = document.getElementById("trialRange")!;
const trialLeft = document.querySelector<HTMLButtonElement>("#trialLeft")!;
const trialRight = document.querySelector<HTMLButtonElement>("#trialRight")!;

function trialStride(): number {
    const columns = trialScroll.children;
    return columns.length < 2 ? 0 :
        columns[1].getBoundingClientRect().left - columns[0].getBoundingClientRect().left;
}

function updateTrialNav(): void {
    const stride = trialStride();
    const count = trialScroll.childElementCount;
    const first = stride ? Math.round(trialScroll.scrollLeft / stride) + 1 : 1;
    const last = first + (stride && stride < trialScroll.clientWidth ? 1 : 0);
    trialNav.hidden = trialScroll.scrollWidth <= trialScroll.clientWidth;
    historyTools.hidden = excludedHelp.hidden && trialNav.hidden;
    trialLeft.disabled = first <= 1;
    trialRight.disabled = last >= count;
    trialRange.textContent = (last === first ? first : first + "–" + last) + " / " + count + "段";
}

trialLeft.addEventListener("click", () => trialScroll.scrollLeft -= trialStride());
trialRight.addEventListener("click", () => trialScroll.scrollLeft += trialStride());
trialScroll.addEventListener("scroll", updateTrialNav);
let lastTrialWidth = 0;
new ResizeObserver(() => {
    if (trialScroll.clientWidth !== lastTrialWidth) {
        lastTrialWidth = trialScroll.clientWidth;
        trialScroll.scrollLeft = trialScroll.scrollWidth;
    }
    updateTrialNav();
}).observe(trialScroll);

const normalButton = document.querySelector<HTMLButtonElement>("#normalHistory")!;
const ratedButton = document.querySelector<HTMLButtonElement>("#ratedHistory")!;
const historyControls = document.querySelector<HTMLElement>("#historyControls")!;
let rated: RatingSummary | undefined;
let isRated = false;
let ratedPath: number[] = [];
let normalPath: number[] = [];
let normalBranches: number[] = [];
const historyScrolls = new Map<boolean, { tops: number[]; left: number }>();
const rating = new DifficultyPanel(data => {
    rated = data;
    ratedButton.disabled = !data.history.length;
    ratedButton.textContent = "難易度判定（" + data.history.length + "手）";
}, index => switchHistory(true, index));
let importedUrl = "";
const boardControls = new BoardControls(moveStep);
const errorMessage = document.getElementById("inputError")!;
let autoImportFlg = autoImport.checked;
let autoSolveFlg = autoSolve.checked;

let stepListAtDepth: HTMLElement[] = [];
let currentTargetLiAtDepth: HTMLElement[] = [];
let currentTargetStepIdAtDepth: number[] = [uc.noStep];
let currentBranchIndexAtDepth: number[] = [];
let currentTargetDepth: number = hbc.rootDepth;
let maxStepIdAtDepth: number[] = [0];
let logsAtDepth: ResultLog[][] = [];

let inputLog: InputLog[] = [];
let hashiCtrl: HashiController;
let solvedFlg = false;
let drawer: CanvasController;
let initFlg = false;

function initialDisplay(): void {
    autoImport.checked = true;
    changeAutoImport();
    autoSolve.checked = true;
    changeAutoSolve();
}

function changeAutoImport(): void {
    autoImportFlg = autoImport.checked;
    importButton.hidden = autoImportFlg;
}

function changeAutoSolve(): void {
    autoSolveFlg = autoSolve.checked;
}

function importUrl(forceSolve = false): void {
    const url = urlElement.value.trim().replace(/\/$/, "");
    errorMessage.hidden = true;
    if (url && !/(?:^|\/)[1-9]\d*\/[1-9]\d*\/[^/]+$/.test(url)) {
        errorMessage.textContent = "橋をかけろのパズルURLを確認してください。";
        errorMessage.hidden = false;
        return;
    }
    resetHistory();
    solvedFlg = false;
    resetStepState();
    importedUrl = "";
    whiteOption.hidden = true;
    boardControls.load(0, 0);
    if (!url) {
        if (forceSolve) urlElement.focus();
        return;
    }

    if (initFlg) {
        inputLog.splice(0);
        drawer.clearAll();
    }

    try {
        hashiCtrl = new HashiController(url);
    } catch {
        errorMessage.textContent = "盤面を読み込めません。URLと盤面サイズを確認してください。";
        errorMessage.hidden = false;
        return;
    }
    whiteOption.hidden = !hashiCtrl.getNumDict()[0].some(n => n.isWhite());
    importedUrl = url;
    inputLog.push(new InputLog(hbc.resultCode.rcI00, InputType.url, url));
    drawer = new CanvasController(hashiCtrl);
    boardControls.load(hashiCtrl.getWidth(), hashiCtrl.getHeight());
    initFlg = true;

    if (forceSolve || autoSolveFlg) {
        solve();
    }
}

function solve(): void {
    if (!importedUrl) return;
    if (!solveDepthElement.reportValidity()) return;
    const depthStr = solveDepthElement.value;
    const depth = depthStr.length === 0 ? uc.defaultSolveDepth : Number(depthStr);
    hashiCtrl.solve(depth, allowZeroWhite.checked);
    resetHistory();
    historyControls.hidden = false;
    rating.analyze(importedUrl, depth, allowZeroWhite.checked);
    solvedFlg = true;
    resetStepState();
    const rootLogs = ensureLogsForDepth(hbc.rootDepth);
    normalButton.textContent = "通常解答（" + rootLogs.length + "手）";
    renderVisibleColumns();
    if (rootLogs.length > 0) {
        const lastStep = rootLogs.length - 1;
        displayStep(hbc.rootDepth, lastStep, false);
    }
}

function selectHistory(ratedMode: boolean): void {
    isRated = ratedMode;
    normalButton.setAttribute("aria-pressed", String(!isRated));
    ratedButton.setAttribute("aria-pressed", String(isRated));
    stepElement.classList.toggle("rated", isRated);
}

function resetHistory(): void {
    historyScrolls.clear();
    rating.reset();
    excludedHelp.open = false;
    rated = undefined;
    normalPath = [];
    normalBranches = [];
    ratedPath = [];
    ratedButton.disabled = true;
    ratedButton.textContent = "難易度判定";
    historyControls.hidden = true;
    selectHistory(false);
}

function switchHistory(toRated: boolean, jump?: number): void {
    if (!solvedFlg || (toRated && !rated?.history.length)) return;
    if (isRated === toRated) {
        if (jump !== undefined) displayStep(0, jump, false);
        return;
    }
    if (isRated) {
        ratedPath = currentTargetStepIdAtDepth.slice(0, currentTargetDepth + 1);
    } else {
        normalPath = currentTargetStepIdAtDepth.slice(0, currentTargetDepth + 1);
        normalBranches = currentBranchIndexAtDepth.slice(0, currentTargetDepth + 1);
    }
    historyScrolls.set(isRated, {
        tops: stepListAtDepth.map(list => list.scrollTop),
        left: trialScroll.scrollLeft,
    });
    selectHistory(toRated);
    resetStepState();
    // 分岐のログを親から順に読み直し、キャンバスの描画用パスも切り替える。
    currentTargetStepIdAtDepth = isRated
        ? (jump !== undefined || !ratedPath.length ? [jump ?? rated!.history.length - 1] : ratedPath.slice())
        : normalPath.slice();
    currentBranchIndexAtDepth = isRated ? currentTargetStepIdAtDepth.map(() => 0) : normalBranches.slice();
    currentTargetDepth = currentTargetStepIdAtDepth.length - 1;
    for (let d = 0; d <= currentTargetDepth; d++) ensureLogsForDepth(d);
    displayStep(currentTargetDepth, currentTargetStepIdAtDepth[currentTargetDepth], false);
    const saved = historyScrolls.get(isRated);
    if (saved && jump === undefined) {
        stepListAtDepth.forEach((list, i) => list.scrollTop = saved.tops[i] ?? 0);
        trialScroll.scrollLeft = saved.left;
        updateTrialNav();
    }
}

normalButton.addEventListener("click", () => switchHistory(false));
ratedButton.addEventListener("click", () => switchHistory(true));

function resetStepState(): void {
    trialScroll.replaceChildren();
    excludedHelp.hidden = historyTools.hidden = true;
    stepElement.replaceChildren();
    stepListAtDepth = [];
    currentTargetLiAtDepth = [];
    currentTargetStepIdAtDepth = [uc.noStep];
    currentBranchIndexAtDepth = [];
    currentTargetDepth = hbc.rootDepth;
    maxStepIdAtDepth = [0];
    logsAtDepth = [];
}

function ratedLog(row: Pick<TrialRow, "code" | "checked" | "targets" | "draws" | "branch">): ResultLog {
    const detail = row.branch;
    const branches = detail ? [ResultLog.branch("仮定の詳細", detail.rows.map(ratedLog),
        detail.terminal === "singleExit" ? BranchOutcome.continued : BranchOutcome.contradiction)] : [];
    return new ResultLog(row.checked, row.targets, row.draws, row.code, branches);
}

function trialAt(depth: number): TrialHistory | undefined {
    if (!isRated || !rated || !depth) return undefined;
    let trial = rated.history[currentTargetStepIdAtDepth[0]]?.branch;
    for (let i = 1; i < depth; i++) trial = trial?.rows[currentTargetStepIdAtDepth[i]]?.branch;
    return trial;
}

// 仮定の結論は分岐を出てから確定する。仮定中は各親の直前までを再生する。
function setCanvasLogs(depth: number, logs: ResultLog[]): void {
    const prior = logsAtDepth.slice(0, depth).flatMap((parent, i) =>
        parent.slice(0, currentTargetStepIdAtDepth[i]));
    drawer.setResultLogs(depth, logs, prior);
}

function branchName(depth: number): string {
    if (!depth) return "";
    const hasInner = logsAtDepth[depth].some(log => log.hasBranches());
    return trialName(depth, hasInner);
}

function drawSelection(depth: number): void {
    const path = currentTargetStepIdAtDepth.slice(0, depth + 1);
    // どちらの履歴でも親の選択行は仮定から得た結論。仮定中はまだ描かない。
    for (let i = 0; i < depth; i++) path[i]--;
    drawer.drawSteps(path);
    boardControls.update(branchName(depth), currentTargetStepIdAtDepth[depth], logsAtDepth[depth].length);
}

function getLogsForDepth(depth: number): ResultLog[] {
    if (depth === hbc.rootDepth) {
        if (isRated && rated) {
            return rated.history.map(ratedLog);
        }
        return hashiCtrl.getResultLog();
    }

    const parentLogs = logsAtDepth[depth - 1] ?? [];
    const parentStep = currentTargetStepIdAtDepth[depth - 1];
    const parentLog = parentLogs[parentStep];
    if (!parentLog) {
        return [];
    }

    const branchIndex = currentBranchIndexAtDepth[depth] ?? 0;
    return parentLog.getBranches()[branchIndex]?.logs ?? [];
}

function ensureLogsForDepth(depth: number): ResultLog[] {
    if (logsAtDepth[depth]) {
        return logsAtDepth[depth];
    }

    const targetLogs = getLogsForDepth(depth);
    logsAtDepth[depth] = targetLogs;
    maxStepIdAtDepth[depth] = targetLogs.length - 1;
    setCanvasLogs(depth, targetLogs);
    return targetLogs;
}

function getColumnKind(depth: number): uc.StepColumnKind {
    if (depth === hbc.rootDepth) {
        return uc.column.main;
    }
    if (depth === currentTargetDepth) {
        return uc.column.current;
    }
    return uc.column.parent;
}

function getColumnTitle(depth: number, kind: uc.StepColumnKind): string {
    if (kind === uc.column.main) {
        return isRated ? "判定手順　／　点数" : "通常の解答手順";
    }

    const branchIndex = currentBranchIndexAtDepth[depth] ?? 0;
    const parentLog = logsAtDepth[depth - 1]?.[currentTargetStepIdAtDepth[depth - 1]];
    const branch = parentLog?.getBranches()[branchIndex];
    if (!branch) {
        return kind;
    }
    const outcome = { contradiction: "矛盾", solved: "完解", continued: "継続", unknown: "未確定" };
    return branchName(depth) + "　分岐 " + (branchIndex + 1) + "　" + outcome[branch.outcome];
}

function renderVisibleColumns(): void {
    const scrolls = stepListAtDepth.map(ul => ul.scrollTop);
    stepElement.replaceChildren();
    stepListAtDepth = [];
    currentTargetLiAtDepth = [];

    trialScroll.replaceChildren();
    renderStepColumn(0, uc.column.main);
    if (currentTargetDepth > 0) stepElement.appendChild(trialScroll);
    for (let depth = 1; depth <= currentTargetDepth; depth++) {
        renderStepColumn(depth, getColumnKind(depth));
    }
    excludedHelp.hidden = !isRated || currentTargetDepth === 0;
    lastTrialWidth = trialScroll.clientWidth;
    trialScroll.scrollLeft = trialScroll.scrollWidth;
    updateTrialNav();
    // 列幅と高さが決まってから、親の選択位置と縦スクロールを復元する。
    for (let depth = 0; depth <= currentTargetDepth; depth++) {
        const list = stepListAtDepth[depth];
        list.scrollTop = scrolls[depth] ?? 0;
        const active = currentTargetLiAtDepth[depth];
        if (active && depth < currentTargetDepth) {
            const y = active.offsetTop;
            if (y < list.scrollTop + list.firstElementChild!.clientHeight || y > list.scrollTop + list.clientHeight - active.offsetHeight) {
                list.scrollTop = y - list.clientHeight / 2;
            }
        }
    }
}

function renderStepColumn(depth: number, kind: uc.StepColumnKind): void {
    const targetLogs = ensureLogsForDepth(depth);
    const targetDiv = document.createElement("div");
    targetDiv.classList.add("stepListDiv", "stepListDiv-" + kind);
    (depth === 0 ? stepElement : trialScroll).appendChild(targetDiv);

    const targetUl = document.createElement("ul");
    targetUl.classList.add("stepList");
    stepListAtDepth[depth] = targetUl;
    targetDiv.appendChild(targetUl);

    const columnLabel = document.createElement("li");
    columnLabel.classList.add("branchHeader", "branchHeader-" + kind);
    columnLabel.appendChild(document.createTextNode(getColumnTitle(depth, kind)));
    const detail = trialAt(depth);
    if (detail) {
        targetDiv.classList.add("trialColumn");
        const label = detail.excluded ? "外側で除外・採点なし"
            : detail.total === undefined ? "未採点"
            : starLabel(stepStars(detail.multiStage ? Level.nestedTrial : Level.trial, detail.total), detail.total);
        columnLabel.textContent = branchName(depth) + "　" + label;
        const info = document.createElement("div");
        info.textContent = detail.total === undefined ? "元の履歴" :
            (detail.multiStage ? "単純加算" : "手順加重") + "　採用 " + detail.kept + "手 ・ 除外 " + detail.removed + "手";
        const legend = document.createElement("div");
        legend.textContent = detail.excluded ? "元の仮定を再生中" :
            detail.multiStage ? "手順　★（得点）" : "手順　★（基礎点）×重み→得点";
        columnLabel.append(info, legend);
    }
    targetUl.appendChild(columnLabel);

    maxStepIdAtDepth[depth] = targetLogs.length - 1;
    const stepLength = String(Math.max(maxStepIdAtDepth[depth] + 1, 1)).length;

    targetLogs.forEach((log, i) => {
        const li = document.createElement("li");
        li.id = "depth" + String(depth) + "step" + String(i);
        li.setAttribute("depth", String(depth));
        li.addEventListener("click", () => displayStep(depth, i, true));
        li.classList.add("step", "step-" + kind);

        if (currentTargetStepIdAtDepth[depth] === i) {
            li.classList.add("targetStep");
            currentTargetLiAtDepth[depth] = li;
        }

        const stepText = document.createElement("span");
        stepText.classList.add("stepText");
        const code = log.getResultCode();
        const label = detail ? trialLabel(detail.rows[i]) : techniqueLabel(code);
        const number = detail ? i : i + 1;
        if (number > 0) {
            const index = document.createElement("span");
            index.className = "stepNumber";
            index.textContent = String(number).padStart(stepLength, "0");
            stepText.appendChild(index);
        }
        stepText.append(label);
        li.title = label + "（" + code + "）";
        li.appendChild(stepText);
        if (detail) {
            const row = detail.rows[i];
            li.classList.add("trial-" + row.kind);
            const points = document.createElement("span");
            points.className = "stepPoints";
            if (row.kind === "start") {
                points.textContent = "開始";
            } else if (row.kind === "contradiction") {
                // 矛盾の理由は手筋名に表示し、採点対象から外す。
                points.hidden = true;
            } else {
                points.textContent = row.kind === "excluded" ? "除外　＋0点" :
                    row.base === undefined ? "未採点" :
                    starLabel(stepStars(row.branch?.multiStage ? Level.nestedTrial : row.branch ? Level.trial : Level.capacity, row.base), row.base) +
                        (detail.multiStage ? "" : "×" + row.factor + "→" + row.points + "点");
            }
            li.title += "　" + points.textContent;
            li.appendChild(points);
        } else if (isRated && rated) {
            const row = rated.history[i];
            const points = document.createElement("span");
            points.className = "stepPoints";
            points.textContent = row.score === null || row.stars === null ? "未採点" : starLabel(row.stars, row.score);
            if (row.sharedWith !== undefined) {
                points.textContent = (row.sharedWith + 1) + "手目で計上済";
            }
            if (rated.top === i) {
                li.classList.add("hardest");
                points.setAttribute("aria-label", "最難手 " + points.textContent);
            }
            li.title += "　" + points.textContent;
            li.appendChild(points);
        }

        const branches = log.getBranches();
        if (branches.length > 0) {
            const branchControls = document.createElement("span");
            branchControls.classList.add("branchControls");
            branches.forEach((branch, branchIndex) => {
                const button = document.createElement("button");
                button.type = "button";
                button.classList.add("branchButton", "branchButton-" + branch.outcome);
                button.title = label + "の分岐 " + (branchIndex + 1) + " を表示";
                if (isRated) {
                    button.textContent = "詳細";
                    button.title = trialName(depth + 1, branch.logs.some(log => log.hasBranches())) + "の手順と得点を表示";
                } else {
                    button.appendChild(document.createTextNode(String(branchIndex + 1)));
                }
                button.addEventListener("click", (ev) => {
                    ev.stopPropagation();
                    displayStep(depth, i, true);
                    enterBranch(branchIndex);
                });
                branchControls.appendChild(button);
            });
            const points = li.querySelector(".stepPoints");
            if (points) {
                const actions = document.createElement("span");
                actions.className = "stepActions";
                actions.append(points, branchControls);
                li.appendChild(actions);
            } else {
                li.appendChild(branchControls);
            }
        }
        targetUl.appendChild(li);
    });
}

function trimStateAfterDepth(depth: number): void {
    currentTargetLiAtDepth.splice(depth);
    currentTargetStepIdAtDepth.splice(depth);
    currentBranchIndexAtDepth.splice(depth);
    maxStepIdAtDepth.splice(depth);
    logsAtDepth.splice(depth);
}

function displayStep(depth: number, step: number, clickFlg: boolean): void {
    const previousScroll = stepListAtDepth[depth]?.scrollTop ?? 0;
    ensureLogsForDepth(depth);
    currentTargetStepIdAtDepth[depth] = step;
    currentTargetDepth = depth;
    trimStateAfterDepth(depth + 1);
    drawSelection(depth);
    renderVisibleColumns();

    const active = currentTargetLiAtDepth[depth];
    if (active) {
        const list = stepListAtDepth[depth];
        const headerHeight = list.firstElementChild!.clientHeight;
        const center = (list.clientHeight + headerHeight - active.offsetHeight) / 2;
        list.scrollTop = clickFlg ? previousScroll : active.offsetTop - center;
    }
}

function enterBranch(branchIndex = 0): void {
    const currentLogs = logsAtDepth[currentTargetDepth] ?? [];
    const currentStep = currentTargetStepIdAtDepth[currentTargetDepth];
    const currentLog = currentLogs[currentStep];
    const branch = currentLog?.getBranches()[branchIndex];
    if (!branch) {
        return;
    }

    const nextDepth = currentTargetDepth + 1;
    currentBranchIndexAtDepth[nextDepth] = branchIndex;
    logsAtDepth[nextDepth] = branch.logs;
    maxStepIdAtDepth[nextDepth] = branch.logs.length - 1;
    setCanvasLogs(nextDepth, branch.logs);
    currentTargetDepth = nextDepth;

    currentTargetStepIdAtDepth[nextDepth] = maxStepIdAtDepth[nextDepth];
    drawSelection(nextDepth);
    renderVisibleColumns();
    stepListAtDepth[nextDepth].scrollTop = stepListAtDepth[nextDepth].scrollHeight;
}

function moveStep(offset: number): void {
    if (!solvedFlg) {
        return;
    }
    const currentStep = currentTargetStepIdAtDepth[currentTargetDepth];
    const nextStep = currentStep === uc.noStep ? 0 : currentStep + offset;
    if (nextStep >= 0 && nextStep <= maxStepIdAtDepth[currentTargetDepth]) {
        displayStep(currentTargetDepth, nextStep, false);
    }
}

initialDisplay();

autoImport.addEventListener("change", changeAutoImport);
autoSolve.addEventListener("change", changeAutoSolve);
importButton.addEventListener("click", () => importUrl());
allowZeroWhite.addEventListener("change", () => importUrl(true));
solveButton.addEventListener("click", () => importUrl(true));
const exampleDialog = document.querySelector<HTMLDialogElement>("#exampleDialog")!;
const trialExample = document.querySelector<HTMLButtonElement>("#trialExample")!;
function openExamples(): void {
    trialExample.disabled = solveDepthElement.valueAsNumber === 0;
    document.getElementById("trialHint")!.textContent = trialExample.disabled
        ? "仮定の詳細を見るには仮定深度を1以上にしてください"
        : "通常解答の最初の仮定を開きます";
    exampleDialog.showModal();
}
document.getElementById("example")!.addEventListener("click", openExamples);
document.getElementById("chooseExample")!.addEventListener("click", openExamples);
document.getElementById("closeExamples")!.addEventListener("click", () => exampleDialog.close());
exampleDialog.querySelectorAll<HTMLButtonElement>("button[data-url]").forEach(button => {
    button.addEventListener("click", () => {
        exampleDialog.close();
        if (!solveDepthElement.reportValidity()) return;
        urlElement.value = button.dataset.url!;
        importUrl(true);
        if (button !== trialExample || !solvedFlg) return;
        const first = logsAtDepth[0].findIndex(log => log.hasBranches());
        if (first >= 0) {
            displayStep(0, first, false);
            enterBranch();
        }
    });
});

function bindImportField(field: HTMLInputElement, next: HTMLInputElement): void {
    let initialValue = "";
    field.addEventListener("focusin", () => { initialValue = field.value; });
    field.addEventListener("focusout", event => {
        if (event.relatedTarget === solveButton || event.relatedTarget === importButton) return;
        if (initialValue !== field.value && autoImportFlg) importUrl();
    });
    field.addEventListener("keydown", event => {
        if (event.key === "Enter") next.focus();
    });
}

bindImportField(urlElement, solveDepthElement);
bindImportField(solveDepthElement, urlElement);

document.addEventListener("keydown", (keyEvent) => {
    if (exampleDialog.open || !solvedFlg || keyEvent.target instanceof HTMLInputElement || keyEvent.ctrlKey || keyEvent.metaKey || keyEvent.altKey) {
        return;
    }
    switch (keyEvent.key) {
        case "w":
            moveStep(-1);
            break;
        case "s":
            moveStep(1);
            break;
        case "a":
            if (currentTargetDepth > hbc.rootDepth) {
                currentTargetDepth -= 1;
                drawSelection(currentTargetDepth);
                renderVisibleColumns();
            }
            break;
        case "d":
            enterBranch(0);
            break;
        default:
            if (/^[1-9]$/.test(keyEvent.key)) {
                enterBranch(Number(keyEvent.key) - 1);
            }
            break;
    }
});

bodyElement.dataset.initialized = "true";


