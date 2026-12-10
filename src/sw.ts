/// <reference lib="webworker" />
// Serwist service worker: app ke saare pages, JS, CSS aur icons cache karta hai,
// taake pehli dafa internet ke saath kholne ke baad app bina internet ke bhi khule.
import { Serwist, type PrecacheEntry } from "serwist";

declare const self: ServiceWorkerGlobalScope & {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
};

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: {
    // /order/?id=abc aur RSC (?_rsc=...) requests bhi cache wale page se mil jayein.
    ignoreURLParametersMatching: [/.*/],
    cleanupOutdatedCaches: true,
    directoryIndex: "index.html",
    cleanURLs: true,
    navigateFallback: "/index.html",
    navigateFallbackDenylist: [/^\/__\//],
  },
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  disableDevLogs: true,
});

serwist.addEventListeners();
