export const endFactors = [1, 1.3, 1.5] as const;
type Entry = { score:number|null; endDependencies:readonly number[] };

// 履歴番号は0始まり。複数の経路で同じ通知を参照したら最も深い経路で一度だけ数える。
export function endComparison(history:readonly Entry[], index:number) {
    const depths = new Map<number,number>();
    function visit(i:number, depth:number) {
        if ((depths.get(i) ?? -1) >= depth) return;
        depths.set(i,depth);
        for (const parent of history[i].endDependencies) {
            if (parent < 0 || parent >= i) throw new Error("行き止まりの参照先が過去の手順ではありません");
            visit(parent,depth+1);
        }
    }
    visit(index,0);
    const sources = [...depths].sort(([a],[b]) => a-b).map(([step,depth]) =>
        ({step,depth,score:history[step].score}));
    const totals = endFactors.map(k => sources.some(s => s.score === null) ? null :
        sources.reduce((sum,s) => sum + s.score! * k ** s.depth,0));
    return {sources,totals};
}

// 通常手筋の★が頭打ちになる9点を境に、通知元の素点が倍増するごとに2点を加える。
export function inheritedCost(score:number) {
    return score <= 9 ? score : 9 + 2 * Math.log2(score / 9);
}

export function endRating(comparison:ReturnType<typeof endComparison>) {
    let depth = 0, sum = 0;
    for (const source of comparison.sources) {
        if (source.score === null) return null;
        depth = Math.max(depth,source.depth);
        sum += source.depth === 0 ? source.score : inheritedCost(source.score) * 1.3 ** source.depth;
    }
    return {depth, score:Math.round(sum * 100) / 100};
}
