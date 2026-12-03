const assets = [
  "/models/nokia3310-v3.glb",
  "/draco/draco_wasm_wrapper.js",
  "/draco/draco_decoder.wasm",
];

// The preload must match the model loader's CORS mode to reuse the response.
export const phoneAssetLinks = assets.map((href) => ({
  rel: "preload",
  as: "fetch",
  crossOrigin: "anonymous" as const,
  href,
}));
