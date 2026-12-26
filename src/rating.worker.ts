import { type RatingMode, ratingSummary } from "./solver/RatingSummary";

self.onmessage = (event: MessageEvent<{ mode: RatingMode; url: string; maxTrialDepth: number; allowZeroWhite: boolean }>) => {
    self.postMessage(ratingSummary(event.data.url, event.data.maxTrialDepth, {allowZeroWhite: event.data.allowZeroWhite}, event.data.mode));
};
