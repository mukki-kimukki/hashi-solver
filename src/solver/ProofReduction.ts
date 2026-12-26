// 再現の成否は各パズルの判定に委ねる。採用インデックスは元の履歴に対する位置。
export function reduceSteps<T>(logs: readonly {getResultCode(): string}[],
    replay: (indices: number[]) => T[] | null, fixed?: number[]) {
    let kept = fixed ?? logs.map((_, i) => i);
    let steps = replay(kept);
    if (!steps) return null;
    // 省略後も同じ結論（矛盾または島の唯一の出口）が再現し、残った手がすべて合法であることを検証する。
    // 後の削除で不要になる手があるため、不動点まで繰り返す。

    // 外側の手を省く試行中は、縮約済みの内側を現在盤面から再検証する。
    while (!fixed) {
        let changed = false;
        for (const index of [...kept].reverse()) {
            const trial = kept.filter(i => i !== index);
            const candidate = replay(trial);
            if (candidate) {
                steps = candidate;
                kept = trial;
                changed = true;
            }
        }
        if (!changed) break;
    }
    const removed = logs.flatMap((log, i) => kept.includes(i) ? [] : [{ index: i, code: log.getResultCode() }]);
    return { steps, removed };
}
