// Keep the table in its original 800-unit coordinate system. The hand and
// controls on small screens use screen pixels, independent of the table tilt.
export function layoutTable(stage, board, widthLimit, advisor = false) {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  const stacked = w / h < 1.17;
  const mode = stacked ? "stacked" : w < 1080 || h < 590 ? "wide" : "desktop";
  board.dataset.layout = mode;
  if (mode === "desktop") {
    board.style.setProperty("--board-scale", Math.min(Math.min(w, widthLimit) / 1120, h / 630));
    return;
  }
  const px = (key, n) => board.style.setProperty("--" + key, n.toFixed(2) + "px");
  const rows = stacked && w < 625 && h >= 480 ? 2 : 1;
  const columns = 14 / rows;
  const gap = w < 430 ? 2 : 3;
  const tile = Math.floor(Math.min(70, (w - 16 - gap * columns - 7) / columns,
    h * (rows === 2 ? .071 : stacked ? .085 : .115)));
  const tileHeight = Math.round(tile * 1.47);
  const hand = rows * (tileHeight + 4) + 10;
  px("face-width", tile);
  px("face-height", tileHeight);
  px("hand-space", hand);
  px("face-gap", gap);
  board.style.setProperty("--columns", columns);
  // Portrait has a top status strip and room above the hand for decisions.
  // In landscape the side rails carry scores, actions and the last discard.
  const top = stacked ? (advisor ? 161 : h < 580 ? 89 : 108) : 4;
  const bottom = hand + (stacked ? 54 : 4);
  const height = Math.max(80, h - top - bottom);
  const rail = Math.min(150, Math.max(82, w * .155));
  const width = stacked ? w - 10 : w - rail * 2;
  const scale = Math.min(width / 812, height / (stacked ? 515 : 457));
  const tilt = Math.acos(Math.min(stacked ? .96 : .87, height / (812 * scale)));
  px("plane-center", top + height / 2);
  px("rail", (w - 800 * scale) / 2);
  board.style.setProperty("--plane-scale", scale);
  board.style.setProperty("--tilt", tilt + "rad");
}
