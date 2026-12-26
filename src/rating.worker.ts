import { ratingSummary } from "./solver/RatingSummary";

self.onmessage = (event: MessageEvent<{ url: string; maxTrialDepth: number; allowZeroWhite: boolean }>) => {
    self.postMessage(ratingSummary(event.data.url, event.data.maxTrialDepth, {allowZeroWhite: event.data.allowZeroWhite}));
};
