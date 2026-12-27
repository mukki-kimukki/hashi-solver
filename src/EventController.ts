import { restoreLog, type HistoryRow } from "./solver/HistoryTransfer";
import { BoardInputError } from "./common/CommonFunctions";
import { techniqueLabel } from "./solver/TechniqueLabel";
import { trialLabel, trialName, type TrialHistory, type TrialRow } from "./solver/TrialHistory";
import { ratingModes, type RatingMode, type RatingSummary } from "./solver/RatingSummary";
import { loopStars } from "./solver/TechniqueScoring";
import { starLabel, stepStars } from "./solver/Stars";
import { Level } from "./solver/Difficulty";
import { BoardControls } from "./input/BoardControls";
import { proofNote, scoreDetails } from "./input/ScoreDetails";
import { DifficultyPanel } from "./input/DifficultyPanel";
import { HashiController } from "./solver/HashiController";
import { reasonPanel } from "./input/ReasonPanel";
import type { Reason } from "./solver/Reason";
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
const noLoop = document.querySelector<HTMLInputElement>("#noLoop")!;
const allowZeroWhite = document.querySelector<HTMLInputElement>("#allowZeroWhite")!;
const solveDepthElement = document.getElementById("solveDepth") as HTMLInputElement;
const stepElement = document.getElementById("divStep") as HTMLElement;

let reasons: ReturnType<typeof reasonPanel> | undefined;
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
    const hasReason = trialScroll.lastElementChild?.classList.contains("reasonPanel");
    const first = stride ? Math.round(trialScroll.scrollLeft / stride) + 1 : 1;
    const last = first + (stride && stride < trialScroll.clientWidth ? 1 : 0);
    trialNav.hidden = trialScroll.scrollWidth <= trialScroll.clientWidth;
    historyTools.hidden = !stepElement.classList.contains("expanded");
    trialLeft.disabled = first <= 1;
    trialRight.disabled = last >= count;
    const range = last === first ? first : first + "–" + last;
    trialRange.textContent = hasReason && last === count ? (first === last ? "根拠" : first + "段・根拠")
        : range + " / " + (hasReason ? count-1 : count) + "段";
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

type HistoryMode = "normal" | RatingMode;
const labels = { normal: "通常解答", technique: "手筋難易度", lookahead: "先読み難易度" };
const buttons = {
    normal: document.querySelector<HTMLButtonElement>("#normalHistory")!,
    technique: document.querySelector<HTMLButtonElement>("#ratedHistory")!,
    lookahead: document.querySelector<HTMLButtonElement>("#lookaheadHistory")!,
};
const historyControls = document.querySelector<HTMLElement>("#historyControls")!;
const summaries = new Map<RatingMode, RatingSummary>();
const positions = new Map<HistoryMode, { path: number[]; branches: number[]; tops: number[]; left: number }>();
let mode: HistoryMode = "normal";
let rated: RatingSummary | undefined;
let isRated = false;
let showScore = false;
const ratings = ratingModes.map(key => new DifficultyPanel(key, labels[key], data => {
    summaries.set(key, data);
    if (data.history.length) historyControls.hidden = false;
    buttons[key].disabled = !data.history.length;
    buttons[key].textContent = labels[key] + "（" + data.history.length + "手）";
}, index => switchHistory(key, index)));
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

function importUrl(forceSolve = false, example?: HTMLButtonElement): void {
    const url = urlElement.value.trim();
    errorMessage.hidden = true;
    resetHistory();
    solvedFlg = false;
    resetStepState();
    importedUrl = "";
    whiteOption.hidden = true;
    boardControls.load(0, 0);
    if (initFlg) {
        inputLog.splice(0);
        drawer.clearAll();
    }
    if (!url) {
        if (forceSolve) urlElement.focus();
        return;
    }

    try {
        hashiCtrl = new HashiController(url);
    } catch (error) {
        errorMessage.textContent = error instanceof BoardInputError ? error.message :
            "盤面を読み込めません。URLと盤面サイズを確認してください。";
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
        solve(example);
    }
}

let normalWorker: Worker | undefined;
let normalLogs: ResultLog[] = [];
const cancelSolve = document.getElementById("cancelSolve")!;
const solveStatus = document.getElementById("solveStatus")!;

function updateProgress(): void {
    const active = ratings.flatMap((panel, i) => panel.busy ? [labels[ratingModes[i]]] : []);
    if (normalWorker) active.unshift("通常解答");
    solveButton.hidden = active.length > 0;
    cancelSolve.hidden = solveStatus.hidden = !active.length;
    solveStatus.textContent = active.length ? active.join("・") + "を計算中…" : "";
}

function stopNormal(): void {
    normalWorker?.terminate();
    normalWorker = undefined;
}

cancelSolve.addEventListener("click", () => {
    stopNormal();
    for (const panel of ratings) if (panel.busy) panel.reset();
    updateProgress();
    solveStatus.hidden = false;
    solveStatus.textContent = "計算を中断しました。";
});

function solve(example?: HTMLButtonElement): void {
    if (!importedUrl) return;
    if (!solveDepthElement.reportValidity()) return;
    const depthStr = solveDepthElement.value;
    const depth = depthStr.length === 0 ? uc.defaultSolveDepth : Number(depthStr);
    const allowZero = allowZeroWhite.checked;
    const forbidLoop = noLoop.checked;
    const fail = () => {
        stopNormal();
        updateProgress();
        errorMessage.textContent = "通常解答を計算できませんでした。ページを再読み込みして再試行してください。";
        errorMessage.hidden = false;
    };
    try {
        const worker = new Worker(new URL("./rating.worker.ts", import.meta.url));
        normalWorker = worker;
        worker.onerror = worker.onmessageerror = () => { if (worker === normalWorker) fail(); };
        worker.onmessage = (event: MessageEvent<HistoryRow[]>) => {
            if (worker !== normalWorker) return;
            stopNormal();
            updateProgress();
            normalLogs = event.data.map(restoreLog);
            buttons.normal.textContent = "通常解答（" + normalLogs.length + "手）";
            buttons.normal.disabled = false;
            historyControls.hidden = false;
            // 先に完了した難易度履歴を閲覧中なら、表示を奪わない。
            if (solvedFlg) return;
            switchHistory("normal");
            if (example === trialExample) {
                const first = normalLogs.findIndex(log => log.hasBranches());
                if (first >= 0) {
                    displayStep(0, first, false);
                    enterBranch();
                }
            } else if (example?.id === "loopExample") {
                const first = normalLogs.findIndex(log => log.getResultCode() === "1V01");
                if (first >= 0) {
                    displayStep(0, first, false);
                    openDetail();
                }
            }
        };
        worker.postMessage({mode:"normal", url:importedUrl, maxTrialDepth:depth, allowZeroWhite:allowZero, noLoop:forbidLoop});
    } catch {
        fail();
    }
    for (const panel of ratings) panel.analyze(importedUrl, depth, allowZero, forbidLoop, updateProgress);
    updateProgress();
}

function selectHistory(next: HistoryMode): void {
    mode = next;
    rated = next === "normal" ? undefined : summaries.get(next);
    isRated = !!rated;
    for (const [key, button] of Object.entries(buttons)) {
        button.setAttribute("aria-pressed", String(key === mode));
    }
    stepElement.classList.toggle("rated", isRated);
}

function resetHistory(): void {
    stepElement.classList.remove("expanded");
    stopNormal();
    normalLogs = [];
    buttons.normal.disabled = true;
    buttons.normal.textContent = "通常解答";
    positions.clear();
    summaries.clear();
    for (const panel of ratings) panel.reset();
    updateProgress();
    for (const key of ratingModes) {
        buttons[key].disabled = true;
        buttons[key].textContent = labels[key];
    }
    excludedHelp.open = false;
    historyControls.hidden = true;
    showScore = false;
    selectHistory("normal");
}

function switchHistory(next: HistoryMode, jump?: number): void {
    if (buttons[next].disabled) return;
    if (solvedFlg && mode === next) {
        if (jump !== undefined) displayStep(0, jump, false);
        return;
    }
    if (solvedFlg) positions.set(mode, {
        path: currentTargetStepIdAtDepth.slice(0, currentTargetDepth + 1),
        branches: currentBranchIndexAtDepth.slice(0, currentTargetDepth + 1),
        tops: stepListAtDepth.map(list => list.scrollTop),
        left: trialScroll.scrollLeft,
    });
    solvedFlg = true;
    selectHistory(next);
    resetStepState();
    const saved = jump === undefined ? positions.get(next) : undefined;
    currentTargetStepIdAtDepth = saved?.path ?? [jump ?? (rated?.history.length ?? normalLogs.length) - 1];
    currentBranchIndexAtDepth = saved?.branches ?? [0];
    currentTargetDepth = currentTargetStepIdAtDepth.length - 1;
    for (let d = 0; d <= currentTargetDepth; d++) ensureLogsForDepth(d);
    displayStep(currentTargetDepth, currentTargetStepIdAtDepth[currentTargetDepth], false);
    if (saved) {
        stepListAtDepth.forEach((list, i) => list.scrollTop = saved.tops[i] ?? 0);
        trialScroll.scrollLeft = saved.left;
        updateTrialNav();
    }
}

buttons.normal.addEventListener("click", () => switchHistory("normal"));
for (const key of ratingModes) buttons[key].addEventListener("click", () => switchHistory(key));

function resetStepState(): void {
    reasons = undefined;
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

function ratedLog(row: Pick<TrialRow, "code" | "checked" | "targets" | "draws" | "branch"> & {reasons?:Reason[]}): ResultLog {
    const detail = row.branch;
    const branches = detail ? [ResultLog.branch("仮定の詳細", detail.rows.map(ratedLog),
        detail.terminal === "singleExit" ? BranchOutcome.continued : BranchOutcome.contradiction)] : [];
    const log = new ResultLog(row.checked, row.targets, row.draws, row.code, branches);
    log.reasons = row.reasons;
    return log;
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

function drawSelection(depth: number, reason?:Reason): void {
    const path = currentTargetStepIdAtDepth.slice(0, depth + 1);
    // どちらの履歴でも親の選択行は仮定から得た結論。仮定中はまだ描かない。
    for (let i = 0; i < depth; i++) path[i]--;
    if (reason) path[depth]--;
    const mark = logsAtDepth[depth]?.[currentTargetStepIdAtDepth[depth]]?.reasons?.[0];
    drawer.drawSteps(path,reason ?? (mark?.kind === "bridgeConflict" || mark?.kind === "noLoopPath" ? mark : undefined));
    boardControls.update(branchName(depth), currentTargetStepIdAtDepth[depth], logsAtDepth[depth].length);
}

function getLogsForDepth(depth: number): ResultLog[] {
    if (depth === hbc.rootDepth) {
        if (isRated && rated) {
            return rated.history.map(ratedLog);
        }
        return normalLogs;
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
        return isRated ? labels[mode] + "　／　思考負荷" : "通常の解答手順";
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

// 仮定中の根拠は必要なときだけ末尾に開き、仮定の段数・手順には含めない。
function openDetail(): void {
    const depth = currentTargetDepth;
    const step = currentTargetStepIdAtDepth[depth];
    const rows = logsAtDepth[depth]?.[step]?.reasons;
    if (!rows?.length) {
        enterBranch();
        return;
    }
    if (depth > 0 && !reasons) {
        reasons = reasonPanel(rows, step + (isRated ? 0 : 1), id => hashiCtrl.getNumDict()[0][id].getAddress(), reason => {
            drawSelection(depth,reason);
            if (!reason) {
                reasons?.panel.remove();
                reasons = undefined;
                trialScroll.scrollLeft = trialScroll.scrollWidth;
                updateTrialNav();
            }
        });
        reasons.panel.classList.add("stepListDiv");
        trialScroll.append(reasons.panel);
        trialScroll.scrollLeft = trialScroll.scrollWidth;
        updateTrialNav();
    }
    reasons?.enter();
}

function renderVisibleColumns(): void {
    const scrolls = stepListAtDepth.map(ul => ul.scrollTop);
    stepElement.replaceChildren();
    stepListAtDepth = [];
    currentTargetLiAtDepth = [];

    trialScroll.replaceChildren();
    renderStepColumn(0, uc.column.main);
    reasons = undefined;
    const step = currentTargetStepIdAtDepth[0];
    const rows = logsAtDepth[0]?.[step]?.reasons;
    if (currentTargetDepth > 0) {
        stepElement.appendChild(trialScroll);
    } else if (rows?.length) {
        reasons = reasonPanel(rows, step+1, id => hashiCtrl.getNumDict()[0][id].getAddress(), reason => {
            drawSelection(0,reason);
        });
        stepElement.append(reasons.panel);
    }
    if (rated && currentTargetDepth === 0 && rated.history[step]) {
        const panel = reasons?.panel ?? document.createElement("section");
        if (!reasons) {
            panel.className = "reasonPanel";
            stepElement.append(panel);
        }
        const detail = scoreDetails(rated,step,index => {
            showScore = true;
            displayStep(0,index,false);
        });
        detail.open = showScore || !reasons;
        detail.ontoggle = () => { if (detail.isConnected) showScore = detail.open; };
        panel.prepend(detail);
    }
    // 同じ問題の履歴間では、詳細がない手でも盤面とメイン列の幅を維持する。
    if (currentTargetDepth > 0 || reasons || rated) stepElement.classList.add("expanded");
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
        if (log.reasons?.length) {
            const explain = document.createElement("button");
            explain.type = "button";
            explain.className = "branchButton reasonOpen";
            const priority = log.reasons[0].kind === "trialRank";
            explain.textContent = priority ? "優先度" : "根拠";
            explain.setAttribute("aria-label", priority ? "探索優先度とこの辺を選んだ理由" : label + "の判定の詳細");
            explain.addEventListener("click", event => {
                event.stopPropagation();
                showScore = false;
                displayStep(depth, i, true);
                openDetail();
            });
            li.append(explain);
        }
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
                const path = row.reasons?.find(reason => reason.kind === "noLoopPath");
                points.textContent = row.kind === "excluded" ? "除外　＋0点" :
                    row.base === undefined ? "未採点" :
                    starLabel(path ? loopStars(path.values[0]) : stepStars(row.branch?.multiStage ? Level.nestedTrial : row.branch ? Level.trial : Level.capacity, row.base), row.base) +
                        (detail.multiStage ? "" : "×" + row.factor + "→" + row.points + "点");
            }
            li.title += "　" + points.textContent;
            li.appendChild(points);
            if (rated && currentTargetStepIdAtDepth[depth] === i && row.kind === "kept") {
                const text = proofNote(rated,currentTargetStepIdAtDepth.slice(0,depth+1));
                if (text) {
                    const note = document.createElement("small");
                    note.className = "proofNote";
                    note.textContent = text;
                    li.append(note);
                }
            }
        } else if (isRated && rated) {
            const row = rated.history[i];
            const points = document.createElement("button");
            points.type = "button";
            points.title = "思考負荷の内訳と★への換算理由を表示";
            points.onclick = event => {
                event.stopPropagation();
                showScore = true;
                displayStep(0,i,true);
            };
            points.className = "stepPoints";
            points.textContent = row.score === null || row.stars === null ? "未採点" : starLabel(row.stars, row.score);
            if (row.sharedWith !== undefined) {
                points.textContent = (row.sharedWith + 1) + "手目で計上済";
            }
            if (row.search) {
                li.title += "　探索負荷 " + row.search.points + "点（近くに候補なし、同じ段階の候補" +
                    row.search.candidates + "か所" + (row.search.already ? "、直前から成立" : "") + "）";
            }
            if (row.endComparison && row.score !== row.baseScore) {
                const sources = row.endComparison.sources.filter(s => s.depth > 0)
                    .map(s => (s.step + 1) + "手目（素点" + s.score + "・深さ" + s.depth + "）");
                li.title += "　素点" + row.baseScore + " ＋ 行き止まりの継承元 " + sources.join("、");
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
        // 詳細欄が開くと列幅が変わり、同じスクロール量では選択行が隠れることがある。
        const offset = active.getBoundingClientRect().top - list.getBoundingClientRect().top;
        if (offset < headerHeight || offset + active.offsetHeight > list.clientHeight) {
            list.scrollTop += offset - center;
        }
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
noLoop.addEventListener("change", () => { if (urlElement.value.trim()) importUrl(true); });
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
        noLoop.checked = button.hasAttribute("data-no-loop");
        urlElement.value = button.dataset.url!;
        importUrl(true, button);
    });
});

function bindImportField(field: HTMLInputElement, next: HTMLInputElement): void {
    let initialValue = "";
    field.addEventListener("focusin", () => { initialValue = field.value; });
    field.addEventListener("focusout", event => {
        if (event.relatedTarget === cancelSolve || event.relatedTarget === solveButton || event.relatedTarget === importButton) return;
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
    const key = keyEvent.key.toLowerCase();
    switch (key) {
        case "w":
        case "arrowup":
        case "s":
        case "arrowdown": {
            const offset = key === "w" || key === "arrowup" ? -1 : 1;
            if (!reasons?.move(offset)) moveStep(offset);
            break;
        }
        case "a":
        case "arrowleft":
            if (reasons) {
                reasons.leave();
            } else if (currentTargetDepth > hbc.rootDepth) {
                currentTargetDepth -= 1;
                drawSelection(currentTargetDepth);
                renderVisibleColumns();
            }
            break;
        case "d":
        case "arrowright":
            openDetail();
            break;
        default:
            if (!/^[1-9]$/.test(key)) return;
            enterBranch(Number(key) - 1);
    }
    keyEvent.preventDefault();
});

bodyElement.dataset.initialized = "true";


