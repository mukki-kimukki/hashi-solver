export namespace UiConstants {
    export const bgColor = "white";
    export const lineColor = "black";
    export const tryColor = "gray";
    export const tgtColor = "red";
    export const tgtFillColor = tgtColor;
    export const checkColor = "rgb(30,200,200)";
    export const checkFillColor = checkColor;
    export const highlightAlpha = 0.25;

    // 30の倍数にすると各寸法が整数になる。
    export const gridSize = 30;
    export const lineWidth = gridSize / 15;
    export const lineSpacing = gridSize / 5;
    export const maskWidth = lineSpacing - lineWidth;
    export const hintRadius = gridSize / 3;
    export const hintTextOffset = gridSize / 5;
    export const hintFont = (gridSize * 3 / 5) + "px Meiryo";
    export const crossOffset = gridSize / 2;
    export const crossHalfSize = gridSize / 6;

    export const defaultSolveDepth = 4;
    export const noStep = -1;
    export const column = { main: "main", parent: "parent", current: "current" } as const;
    export type StepColumnKind = (typeof column)[keyof typeof column];
}
