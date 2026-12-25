import { Level } from "./Difficulty";

// 表示まで丸めない。範囲は通常1.0〜3.1、一段3.2〜4.7、二段4.8〜5.0。
export function stepStars(level: Level, score: number): number {
    if (level === Level.nestedTrial) return 4.8 + Math.min(0.2, 0.1 * Math.log10(Math.max(1, score / 50)));
    if (level === Level.trial) return 3.2 + Math.min(1.5, 0.5 * Math.log10(Math.max(1, score)));
    return Math.min(3.1, 1 + 0.36 * Math.max(0, score - 3));
}

export function starLabel(stars: number, score: number): string {
    return "★" + (Math.round(stars * 10) / 10).toFixed(1) + "（" + score + "点）";
}

interface RatedStep {
    stars: number | null;
    score: number | null;
}

export function puzzleStars(history: readonly RatedStep[]) {
    // 区分ごとの星の範囲は重ならない。上下限で星が並んだ場合は素点、次に手順順。
    const leaders = history.flatMap(({stars, score}, index) =>
        stars === null || score === null ? [] : [{ index, stars, score }]
    ).sort((a, b) => b.stars - a.stars || b.score - a.score || a.index - b.index).slice(0, 3);
    if (!leaders.length) return null;
    // 3手に満たない場合は試算と同じく最後の実在手に残りの重みをまとめる。
    const [first, second = first, third = second] = leaders;
    const mean = first.stars * 0.6 + second.stars * 0.25 + third.stars * 0.15;
    return { stars: Math.max(first.stars - 0.4, mean), score: first.score, leaders };
}
