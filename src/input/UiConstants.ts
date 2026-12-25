export namespace UiConstants {
    export const bgColor = "white";
    export const lineColor = "#172c3c";
    export const completedColor = "#a0aab2";
    export const tryColor = "gray";
    export const tgtColor = "#008571";
    export const tgtFillColor = tgtColor;
    export const checkColor = "#f5ac36";
    export const checkFillColor = checkColor;
    export const highlightAlpha = 0.25;

    // 30の倍数にすると各寸法が整数になる。
    export const gridSize = 30;
    export const lineWidth = gridSize / 15;
    export const lineSpacing = gridSize / 5;
    export const maskWidth = lineSpacing - lineWidth;
    export const hintRadius = gridSize / 3;
    export const hintFont = "600 " + (gridSize / 2) + "px Arial";
    export const crossOffset = gridSize / 2;
    export const crossHalfSize = gridSize / 6;

    export const defaultSolveDepth = 4;
    export const noStep = -1;
    export const column = { main: "main", parent: "parent", current: "current" } as const;
    export type StepColumnKind = (typeof column)[keyof typeof column];
}
