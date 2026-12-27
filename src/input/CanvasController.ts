import { BoardAxes } from "./BoardAxes";
import type { Marks } from "../solver/Reason";
import { HashiController } from "../solver/HashiController";
import { Num } from "../solver/Num";
import { ResultLog } from "../solver/ResultLog";
import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";
import { UiConstants as uc } from "./UiConstants";
import { Address, DrawType } from "../common/Types";

export class CanvasController {
    private readonly axes: BoardAxes;
    private readonly numDict: Num[];
    private readonly width: number;
    private readonly height: number;

    private readonly linesCanvas: HTMLCanvasElement;
    private readonly linesContext: CanvasRenderingContext2D;
    private readonly linesMaskCanvas: HTMLCanvasElement;
    private readonly linesMaskContext: CanvasRenderingContext2D;
    private readonly targetCanvas: HTMLCanvasElement;
    private readonly targetContext: CanvasRenderingContext2D;
    private readonly targetMaskCanvas: HTMLCanvasElement;
    private readonly targetMaskContext: CanvasRenderingContext2D;
    private readonly numsBgCanvas: HTMLCanvasElement;
    private readonly numsBgContext: CanvasRenderingContext2D;
    private readonly numsMaskCanvas: HTMLCanvasElement;
    private readonly numsMaskContext: CanvasRenderingContext2D;
    private readonly numsCharCanvas: HTMLCanvasElement;
    private readonly numsCharContext: CanvasRenderingContext2D;

    private readonly numPosById: Map<number, Address> = new Map();
    private readonly numPathById: Map<number, Path2D> = new Map();
    private readonly logsByDepth: ResultLog[][] = [];
    private readonly completedAtByDepth: number[][] = [];
    private readonly pathsByDepth: Path2D[][] = [];
    private readonly maskPathsByDepth: Map<number, Path2D>[] = [];

    constructor(hashiCtrl: HashiController) {
        this.numDict = hashiCtrl.getNumDict()[hbc.rootDepth];
        this.axes = new BoardAxes(hashiCtrl.getWidth(), hashiCtrl.getHeight(), id => this.numDict[id].getAddress());
        this.width = (hashiCtrl.getWidth() + 1) * uc.gridSize;
        this.height = (hashiCtrl.getHeight() + 1) * uc.gridSize;

        this.linesCanvas = this.getCanvas("linesCanvas");
        this.linesContext = this.getContext(this.linesCanvas);
        this.linesMaskCanvas = this.getCanvas("linesMaskCanvas");
        this.linesMaskContext = this.getContext(this.linesMaskCanvas);
        this.targetCanvas = this.getCanvas("targetCanvas");
        this.targetContext = this.getContext(this.targetCanvas);
        this.targetMaskCanvas = this.getCanvas("targetMaskCanvas");
        this.targetMaskContext = this.getContext(this.targetMaskCanvas);
        this.numsBgCanvas = this.getCanvas("numsBgCanvas");
        this.numsBgContext = this.getContext(this.numsBgCanvas);
        this.numsMaskCanvas = this.getCanvas("numsMaskCanvas");
        this.numsMaskContext = this.getContext(this.numsMaskCanvas);
        this.numsCharCanvas = this.getCanvas("numsCharCanvas");
        this.numsCharContext = this.getContext(this.numsCharCanvas);

        // 拡大表示でも数字や橋がにじまないよう、小さな盤面は高解像度で描画する。
        const ratio = this.width * this.height <= 1000000 ? 2 : 1;
        [
            this.linesCanvas,
            this.linesMaskCanvas,
            this.targetCanvas,
            this.targetMaskCanvas,
            this.numsBgCanvas,
            this.numsMaskCanvas,
            this.numsCharCanvas,
        ].forEach((canvas) => {
            canvas.width = this.width * ratio;
            canvas.height = this.height * ratio;
            this.getContext(canvas).scale(ratio, ratio);
        });

        this.linesContext.strokeStyle = uc.lineColor;
        this.linesContext.lineWidth = uc.lineWidth;
        this.targetContext.strokeStyle = uc.tgtColor;
        this.targetContext.lineWidth = uc.lineWidth;
        this.linesMaskContext.fillStyle = uc.bgColor;
        this.targetMaskContext.fillStyle = uc.bgColor;
        this.numsBgContext.fillStyle = uc.bgColor;
        this.numsMaskContext.globalAlpha = uc.highlightAlpha;
        this.numsCharContext.strokeStyle = uc.lineColor;
        this.numsCharContext.fillStyle = uc.lineColor;
        this.numsCharContext.font = uc.hintFont;
        this.numsCharContext.textAlign = "center";
        this.numsCharContext.textBaseline = "middle";

        const divCanvas = document.getElementById("divCanvas") as HTMLElement;
        divCanvas.style.width = String(this.width) + "px";
        divCanvas.style.height = String(this.height) + "px";

        this.drawBoardNumbers(hashiCtrl.getBoardAbst());
    }

    public drawAllResult(depth: number, logs: ResultLog[], drawType: DrawType): void {
        if (drawType !== DrawType.solver) {
            return;
        }
        this.setResultLogs(depth, logs);
        this.drawSteps([logs.length - 1]);
    }

    public setResultLogs(depth: number, logs: ResultLog[], prior: ResultLog[] = []): void {
        this.logsByDepth[depth] = logs;
        const built = this.buildPaths(logs, prior);
        this.pathsByDepth[depth] = built.paths;
        this.completedAtByDepth[depth] = built.completedAt;
        this.maskPathsByDepth[depth] = built.maskPaths;
    }

    public drawSteps(selectionPath: number[], marks?:Marks): void {
        this.clearLines();
        selectionPath.forEach((selectedStep, depth) => {
            const paths = this.pathsByDepth[depth];
            if (!paths) return;
            const maskPaths = this.maskPathsByDepth[depth];
            const maxStep = Math.min(selectedStep, paths.length - 1);
            for (let i = 0; i <= maxStep; i++) {
                const maskPath = maskPaths.get(i);
                if (maskPath) {
                    this.linesMaskContext.fill(maskPath);
                }
                this.linesContext.stroke(paths[i]);
            }
        });

        const targetDepth = selectionPath.length - 1;
        const targetStep = selectionPath[targetDepth];
        const targetPath = this.pathsByDepth[targetDepth]?.[targetStep];
        if (targetPath && !marks) {
            const targetMaskPath = this.maskPathsByDepth[targetDepth]?.get(targetStep);
            if (targetMaskPath) {
                this.targetMaskContext.fill(targetMaskPath);
            }
            this.targetContext.stroke(targetPath);
        }

        this.drawBoardNumbersFromCache(this.completedAtByDepth[targetDepth], targetStep);
        this.axes.highlight(marks);
        if (marks) this.drawReasons(marks);
        else this.drawHighlights(selectionPath);
    }

    private drawReasons(marks:Marks): void {
        const ctx = this.targetContext;
        ctx.save();
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        for (const [edges,color] of [[marks.candidates,"#8249cb"],[marks.blocked,"#db3545"],[marks.forced,"#008571"]] as const) {
            ctx.strokeStyle = color;
            ctx.setLineDash(edges === marks.blocked ? [5,4] : []);
            for (const [a,b] of edges ?? []) {
                const start = this.numPosById.get(a)!, end = this.numPosById.get(b)!;
                ctx.beginPath();
                ctx.moveTo(start.x,start.y);
                ctx.lineTo(end.x,end.y);
                ctx.stroke();
            }
        }
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "#582996";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([]);
        for (const [column,row] of marks.intersections ?? []) {
            ctx.beginPath();
            ctx.arc(this.numPosById.get(column)!.x,this.numPosById.get(row)!.y,4,0,2*Math.PI);
            ctx.fill();
            ctx.stroke();
        }
        ctx.restore();
        const mask = this.numsMaskContext;
        mask.save();
        mask.globalAlpha = 0.48;
        for (const [ids,color] of [[marks.blue,"#32a6ff"],[marks.orange,"#ffa126"]] as const) {
            mask.fillStyle = color;
            for (const id of new Set(ids)) this.fillNumMask(id);
        }
        mask.restore();
    }

    public clearAll(): void {
        this.axes.highlight();
        this.clearLines();
        this.drawBoardNumbersFromCache();
    }

    private getCanvas(id: string): HTMLCanvasElement {
        return document.getElementById(id) as HTMLCanvasElement;
    }

    private getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
        return canvas.getContext("2d") as CanvasRenderingContext2D;
    }

    private drawBoardNumbers(boardAbst: number[][]): void {
        this.numPosById.clear();
        this.numPathById.clear();
        this.clearNumbers();

        let id = 0;
        boardAbst.forEach((row, y) => {
            row.forEach((hintNumber, x) => {
                if (hintNumber > hbc.emptyCell) {
                    const center = this.toCanvasAddress({ x, y });
                    const numPath = new Path2D();
                    numPath.arc(center.x, center.y, uc.hintRadius, 0, Math.PI * 2);
                    numPath.closePath();
                    this.numPosById.set(id, center);
                    this.numPathById.set(id, numPath);
                    this.numsBgContext.fill(numPath);
                    this.numsCharContext.stroke(numPath);
                    if (hintNumber !== hbc.whiteHint) this.numsCharContext.fillText(String(hintNumber), center.x, center.y + 0.6);
                    id += 1;
                }
            });
        });
    }

    private drawBoardNumbersFromCache(completedAt: readonly number[] = [], step = uc.noStep): void {
        this.clearNumbers();
        this.numPathById.forEach((path, id) => {
            const num = this.numDict[id];
            const pos = this.numPosById.get(id);
            if (!pos) {
                return;
            }
            const color = completedAt[id] <= step ? uc.completedColor : uc.lineColor;
            this.numsCharContext.fillStyle = color;
            this.numsCharContext.strokeStyle = color;
            this.numsBgContext.fill(path);
            this.numsCharContext.stroke(path);
            if (!num.isWhite()) this.numsCharContext.fillText(String(num.getOriginalNumber()), pos.x, pos.y + 0.6);
        });
    }

    private buildPaths(logs: ResultLog[], prior: ResultLog[]) {
        const paths: Path2D[] = [];
        const maskPaths: Map<number, Path2D> = new Map();
        const edgeCounts = new Map<string, number>();
        // 最終盤面ではなく、表示中の分岐で両端の数字を使い切った手順を記録する。
        const remaining = this.numDict.map(n => n.isWhite() ? Infinity : n.getOriginalNumber());
        const completedAt = remaining.map(() => Infinity);
        const addBridge = (from: number, to: number, count: number, step: number) => {
            const key = this.edgeKey(from, to);
            const previous = edgeCounts.get(key) ?? 0;
            edgeCounts.set(key, previous + count);
            for (const id of [from, to]) {
                remaining[id] -= count;
                if (remaining[id] === 0) completedAt[id] = step;
            }
            return previous;
        };

        // 仮定に入る直前に既に1本あった辺への追加は二重橋として描く。
        for (const log of prior) {
            log.getResult4wayList().forEach((draw, index) => {
                const from = log.getTargetNumIdList()[index];
                draw.forEach((value, dir) => {
                    if (value <= 0) return;
                    addBridge(from, this.numDict[from].getSurNumId()[dir], value, uc.noStep);
                });
            });
        }
        logs.forEach((log, step) => {
            const path = new Path2D();
            const maskPath = new Path2D();
            let masked = false;
            const targetIds = log.getTargetNumIdList();

            log.getResult4wayList().forEach((result4way, resultIndex) => {
                const rootNumId = targetIds[resultIndex];
                if (typeof rootNumId !== "number" || rootNumId <= hbc.noNumId) {
                    return;
                }
                const rootNum = this.numDict[rootNumId];
                const rootPos = this.numPosById.get(rootNumId);
                if (!rootNum || !rootPos) {
                    return;
                }

                result4way.forEach((value: number, dir: number) => {
                    if (value > 0) {
                        const toId = rootNum.getSurNumId()[dir];
                        const toPos = this.numPosById.get(toId);
                        if (!toPos) {
                            return;
                        }
                        const currentCount = addBridge(rootNumId, toId, value, step);
                        this.addLinePath(path, maskPath, rootPos, toPos, value, currentCount);
                        masked = masked || currentCount > 0 || value === hbc.maxBridges;
                    } else if (value < 0) {
                        // 既存の1本は残し、2本目の禁止を橋の脇に示す。
                        const toId = rootNum.getSurNumId()[dir];
                        const count = edgeCounts.get(this.edgeKey(rootNumId, toId)) ?? 0;
                        this.addCrossPath(path, rootPos, dir, count > 0);
                    }
                });
            });

            paths[step] = path;
            if (masked) {
                maskPaths.set(step, maskPath);
            }
        });

        return { paths, maskPaths, completedAt };
    }

    private addLinePath(path: Path2D, maskPath: Path2D, from: Address, to: Address, count: number, currentCount: number): void {
        if (currentCount > 0 || count === hbc.maxBridges) {
            if (from.x === to.x) {
                path.rect(from.x - uc.lineSpacing / 2, Math.min(from.y, to.y), uc.lineSpacing, Math.abs(from.y - to.y));
                maskPath.rect(from.x - uc.maskWidth / 2, Math.min(from.y, to.y), uc.maskWidth, Math.abs(from.y - to.y));
            } else {
                path.rect(Math.min(from.x, to.x), from.y - uc.lineSpacing / 2, Math.abs(from.x - to.x), uc.lineSpacing);
                maskPath.rect(Math.min(from.x, to.x), from.y - uc.maskWidth / 2, Math.abs(from.x - to.x), uc.maskWidth);
            }
        } else {
            path.moveTo(from.x, from.y);
            path.lineTo(to.x, to.y);
        }
    }

    private addCrossPath(path: Path2D, root: Address, dir: number, besideBridge: boolean): void {
        const offset = besideBridge ? uc.crossHalfSize + uc.lineWidth * 2 : 0;
        const xPosAdd = hbc.dirX[dir] * uc.crossOffset + (hbc.dirX[dir] === 0 ? offset : 0);
        const yPosAdd = hbc.dirY[dir] * uc.crossOffset - (hbc.dirY[dir] === 0 ? offset : 0);
        const diff = uc.crossHalfSize;
        path.moveTo(root.x + xPosAdd - diff, root.y + yPosAdd - diff);
        path.lineTo(root.x + xPosAdd + diff, root.y + yPosAdd + diff);
        path.moveTo(root.x + xPosAdd - diff, root.y + yPosAdd + diff);
        path.lineTo(root.x + xPosAdd + diff, root.y + yPosAdd - diff);
    }

    private drawHighlights(selectionPath: number[]): void {
        const depth = selectionPath.length - 1;
        const step = selectionPath[depth];
        const log = this.logsByDepth[depth]?.[step];
        if (!log) {
            return;
        }

        const checkNumIds = log.getCheckedNumIdList().concat();
        const targetNumIds = log.getTargetNumIdList().concat();
        targetNumIds.forEach((id) => {
            const index = checkNumIds.indexOf(id);
            if (index >= 0) {
                checkNumIds.splice(index, 1);
            }
        });

        this.numsMaskContext.fillStyle = uc.checkFillColor;
        checkNumIds.forEach((id) => this.fillNumMask(id));
        this.numsMaskContext.fillStyle = uc.tgtFillColor;
        targetNumIds.forEach((id) => this.fillNumMask(id));
    }

    private fillNumMask(id: number): void {
        const path = this.numPathById.get(id);
        if (path) {
            this.numsMaskContext.fill(path);
        }
    }

    private toCanvasAddress(address: Address): Address {
        return {
            x: (address.x + 1) * uc.gridSize,
            y: (address.y + 1) * uc.gridSize,
        };
    }

    private edgeKey(id1: number, id2: number): string {
        return id1 < id2 ? `${id1}:${id2}` : `${id2}:${id1}`;
    }

    private clearNumbers(): void {
        this.numsBgContext.clearRect(0, 0, this.width, this.height);
        this.numsCharContext.clearRect(0, 0, this.width, this.height);
    }

    private clearLines(): void {
        this.linesContext.clearRect(0, 0, this.width, this.height);
        this.linesMaskContext.clearRect(0, 0, this.width, this.height);
        this.targetContext.clearRect(0, 0, this.width, this.height);
        this.targetMaskContext.clearRect(0, 0, this.width, this.height);
        this.numsMaskContext.clearRect(0, 0, this.width, this.height);
    }
}

