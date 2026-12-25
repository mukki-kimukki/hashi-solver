import { ratingSummary } from "./solver/RatingSummary";

self.onmessage = (event: MessageEvent<{ url: string; maxTrialDepth: number }>) => {
    self.postMessage(ratingSummary(event.data.url, event.data.maxTrialDepth));
};
