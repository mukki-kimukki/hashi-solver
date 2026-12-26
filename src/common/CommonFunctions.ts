export namespace CommonFunctions {
    const urlRadix = 36;
    // 1文字の基数36の値とは重ならない白丸の識別子。橋の必要本数ではない。
    export const whiteHint = urlRadix;
    // g〜z は空白マスの連続数 1〜20 を表す。
    const skipOffset = parseInt("g", urlRadix) - 1;
    const emptyHint = -1;

    export function decodeUrl(url: string): number[][] {
        return decodeBoard(url, emptyHint).cells;
    }

    type BoardData = { width: number; height: number; cells: number[][]; count: number };

    /** ソルバーは空白を0、従来の decodeUrl は -1 で受け取る。 */
    export function decodeBoard(url: string, empty: number): BoardData;
    export function decodeBoard(url: string, empty: number, noId: number): BoardData & { ids: number[][] };
    export function decodeBoard(url: string, empty: number, noId?: number) {
        const parts = url.replace(/\/$/, "").split("/");
        const height = parseInt(parts[parts.length - 2], 10);
        const width = parseInt(parts[parts.length - 3]);
        const grid = (value: number) => Array.from({ length: height }, () => Array<number>(width).fill(value));
        const cells = grid(empty);
        const ids = noId === undefined ? undefined : grid(noId);
        let count = 0;
        let pos = 0;
        const code = parts[parts.length - 1];
        for (let i = 0; i < code.length; i++) {
            const value = code[i] === "." ? whiteHint : parseInt(code[i], urlRadix);
            if (!Number.isInteger(value)) throw new Error("Invalid hint");
            if (value !== whiteHint && value > skipOffset) {
                pos += value - skipOffset;
            } else {
                const y = Math.floor(pos / width), x = pos % width;
                cells[y][x] = value;
                // 符号化されたマスだけにIDを付け、空白の連続指定は飛ばす。
                if (ids) ids[y][x] = count;
                count++;
                pos++;
            }
        }
        return { width, height, cells, ids, count };
    }
}
