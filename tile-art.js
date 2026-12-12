export const facePaths = ["m", "p", "s"].flatMap(suit =>
  Array.from({ length: 9 }, (_, index) => `assets/tile-${index + 1}${suit}.png`));

// Keep a single image per URL across rounds. A failed request can retry next round.
const images = new Map();
function prepareImage(path, priority) {
  if (images.has(path)) return;
  const image = new Image();
  images.set(path, image);
  image.decoding = "async";
  image.fetchPriority = priority;
  image.onerror = () => images.delete(path);
  image.src = path;
  image.decode?.().catch(() => {});
}

export function prepareTableArt(hand) {
  for (const tile of hand) prepareImage(facePaths[tile], "high");
  prepareImage("assets/guiyang.webp", "high");
  if (navigator.connection?.saveData || images.size === facePaths.length + 1) return;

  // Let the intro paint first. Never make play depend on optional artwork.
  const remaining = () => {
    for (const path of facePaths) prepareImage(path, "low");
  };
  if (window.requestIdleCallback) window.requestIdleCallback(remaining, { timeout: 350 });
  else setTimeout(remaining, 80);
}
