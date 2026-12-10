// `next build` ke baad chalta hai: out/ folder ki har file ko precache list me daal kar out/sw.js banata hai.
/** @type {import("@serwist/build").InjectManifestOptions} */
const config = {
  swSrc: "src/sw.ts",
  swDest: "out/sw.js",
  globDirectory: "out",
  globPatterns: ["**/*.{html,txt,js,css,woff,woff2,png,svg,ico,json,webmanifest}"],
  globIgnores: ["sw.js", "sw.js.map"],
  maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
};

export default config;
