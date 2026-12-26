// 表示と既存の公開関数。順位と集計には表示補正前の値を使う。
export { abStars, chainStars, fiveStarReason, stepStars, wallStars } from "./TechniqueScoring";
export { lookaheadAdjustment, puzzleStars, searchFloor } from "./PuzzleRating";

// 表示だけを補正する。両端の半区間を広げ、丸めで次の区分に繰り上がらないようにする。
export function displayStars(stars: number): number {
    const value = Math.max(1, Math.min(5, stars));
    const grade = Math.round(value);
    const fraction = grade === 1 ? (value - 1) * 2
        : grade === 5 ? (value - 4.5) * 2
        : value - grade + 0.5;
    const tenths = Math.min(9, Math.round(fraction * 10 + 1e-10));
    return grade + tenths / 10;
}

export function starLabel(stars: number, score: number): string {
    return "★" + displayStars(stars).toFixed(1) + "（" + score + "点）";
}
