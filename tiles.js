export const seats = [
  { name: "你", image: "you" },
  { name: "青禾", image: "lobby-jiaxiu" },
  { name: "温先生", image: "lobby-towers" },
  { name: "小宁", image: "lobby-bridge" },
];

export const styles = {
  tempo: { label: "牌效", hint: "优先减向听、扩大进张" },
  guard: { label: "稳健", hint: "看牌河、控制点炮风险" },
  harvest: { label: "重鸡分", hint: "更看重常鸡、冲锋与责任鸡" },
  river: { label: "AI · 牌河", hint: "训练模型结合各家弃牌估计收益" },
  efficiency: { label: "AI · 牌效", hint: "训练模型结合进张与牌型估计收益" },
};

export const styleDefaults = ["tempo", "guard", "harvest"];
export const windIndex = (seat, dealer) => (seat - dealer + seats.length) % seats.length;
export const windName = (seat, dealer) => "东南西北"[windIndex(seat, dealer)] + "家";
export const signed = number => number > 0 ? "+" + number : String(number).replace("-", "−");
export const direction = ["south", "east", "north", "west"];
export const tileName = tile => tile >= 0 ? (tile % 9 + 1) + ["万", "筒", "条"][Math.floor(tile / 9)] : "暗牌";
export const winText = label => label.replaceAll("点胡", "荣和").replaceAll("胡", "和");
export const categoryNames = { hu: "和牌", chicken: "鸡牌", golden: "金鸡增量", kong: "豆", other: "其他" };
export const meldNames = { pong: "碰", kong_open: "明杠", kong_added: "补杠", kong_concealed: "暗杠" };

export function avatar(seat, extra = "") {
  return '<span class="avatar portrait-' + seat + ' ' + extra + '" aria-hidden="true"><img src="assets/' +
    seats[seat].image + '.webp" alt="" draggable="false"></span>';
}

const suitFiles = ["m", "p", "s"];
const faces = Array.from({ length: 27 }, (_, tile) => {
  const rank = tile % 9 + 1;
  const suit = suitFiles[Math.floor(tile / 9)];
  return '<img class="tile-face" src="assets/tile-' + rank + suit + '.png" alt="" draggable="false">';
});
const roundedCorners = ["ne", "se", "sw", "nw"].flatMap(corner => [15, 45, 75].map(angle =>
  `<i class="tile-edge edge-corner corner-${corner}" style="--corner-angle:${angle}deg"></i>`)).join("");
const tileBody = '<i class="tile-underside"></i><i class="tile-edge edge-near"></i>' +
  '<i class="tile-edge edge-far"></i><i class="tile-edge edge-left"></i><i class="tile-edge edge-right"></i>' +
  roundedCorners;

const shortMarks = { common: "鸡", flip: "捉", gold: "金", charge: "冲" };
const markNames = { common: "常鸡", flip: "捉鸡牌", gold: "金鸡", charge: "冲锋鸡" };
export function markName(mark) {
  return (mark.bao ? "包鸡 · " : "") + markNames[mark.kind] +
    (mark.responsibility ? " · 另计责任鸡" : "") + " · 每张 " + mark.rate + " 鸡";
}

export function tileFace(tile, options = {}) {
  const { cls = "", action, index, mark, tag = true, solid = false } = options;
  const back = tile < 0;
  const button = action !== undefined;
  const element = button ? "button" : "span";
  const name = tileName(tile) + (mark ? " · " + markName(mark) : "");
  const art = back ? '' : faces[tile];
  return '<' + element + ' class="tile ' + (back ? "tile-back " : "") + cls +
    (solid ? ' tile-3d' : '') +
    (mark ? ' chicken-mark ' + (mark.bao ? 'bao-mark' : mark.kind + '-mark') : '') + '"' +
    (button ? ' type="button" data-action="' + action + '"' : ' role="img"') +
    ' aria-label="' + name + '"' +
    (back ? '' : ' data-tile="' + tile + '"') +
    (index !== undefined ? ' data-index="' + index + '"' : '') + '>' +
    (solid ? '<span class="tile-top" aria-hidden="true">' + art + '</span>' + tileBody : art) +
    (mark && tag ? '<small class="tile-tag">' + (mark.bao ? "包" : shortMarks[mark.kind]) + '</small>' : '') +
    '</' + element + '>';
}
