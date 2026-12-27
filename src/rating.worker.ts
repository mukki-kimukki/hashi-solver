import { type RatingMode, ratingSummary } from "./solver/RatingSummary";

import { HashiBoard } from "./solver/HashiBoard";
import { serializeLog } from "./solver/HistoryTransfer";

interface SolveRequest {
    mode: RatingMode | "normal";
    url: string;
    maxTrialDepth: number;
    allowZeroWhite: boolean;
    noLoop: boolean;
}

self.onmessage = (event: MessageEvent<SolveRequest>) => {
    const {mode, url, maxTrialDepth, ...options} = event.data;
    if (mode === "normal") {
        const board = new HashiBoard(url);
        board.solve(maxTrialDepth, options);
        self.postMessage(board.getResultLogArr().map(serializeLog));
    } else {
        self.postMessage(ratingSummary(url, maxTrialDepth, options, mode));
    }
};
