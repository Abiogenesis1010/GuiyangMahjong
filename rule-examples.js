import { tileFace } from "./tiles.js";

const group = (tiles, label, emphasized = false) => ({ tiles, label, emphasized });
const flatSets = ["123m", "456m", "789p", "555s"];
const flatHand = [...flatSets, group("88p", "将牌")];
const waitOnEight = [...flatSets, group("8p", "手中单张")];
const winOnEight = [...waitOnEight, group("8p", "胡牌张", true)];

const examples = {
  "patterns.flat": ["四组面子加一对将。这手牌有三组顺子、一组刻子，8 筒是将牌。", flatHand],
  "patterns.all_pongs": ["四组全部是刻子或杠，再加一对将。", [
    "222m", "666m", "333p", "777s", group("99s", "将牌"),
  ]],
  "patterns.seven_pairs": ["手牌里有七个不同的对子，没有碰杠。", [
    "11m", "33m", "55m", "22p", "88p", "44s", "99s",
  ]],
  "patterns.dragon_pairs": ["七对中有一组四张相同的牌。这四张留在手里，算两个对子。", [
    group("1111m", "四张作两对"), "33m", "55m", "22p", "88p", "44s",
  ]],
  "patterns.pure": ["手牌和已有的碰杠都属于同一花色。这手牌全是万。", [
    "123m", "234m", "456m", "678m", group("99m", "将牌"),
  ]],
  "patterns.pure_pongs": ["四组刻子或杠和一对将都属于同一花色。", [
    "111m", "333m", "555m", "777m", group("99m", "将牌"),
  ]],
  "patterns.single_wait": ["已有四组公开碰杠，手里只剩一张 8 筒，再来一张 8 筒作将。", [
    group("111m", "碰"), group("555m", "碰"), group("333p", "碰"), group("777s", "碰"),
    group("8p", "手中单张"), group("8p", "胡牌张", true),
  ]],
  "patterns.pure_single_wait": ["四组公开碰杠和最后凑成的将牌都属于同一花色。", [
    group("111m", "碰"), group("333m", "碰"), group("555m", "碰"), group("777m", "碰"),
    group("9m", "手中单张"), group("9m", "胡牌张", true),
  ]],
  "patterns.pure_pairs": ["七个对子都属于同一花色。", [
    "11m", "22m", "33m", "44m", "55m", "77m", "99m",
  ]],
  "patterns.pure_dragon_pairs": ["清一色七对中有一组四张相同的牌。", [
    group("1111m", "四张作两对"), "22m", "44m", "55m", "77m", "99m",
  ]],
  "patterns.double_dragon_pairs": ["手里有两组四张相同的牌，每组算两个对子，再加三个普通对子。", [
    group("1111m", "四张作两对"), group("3333p", "四张作两对"), "55m", "77s", "99s",
  ]],
  "patterns.triple_dragon_pairs": ["手里有三组四张相同的牌，每组算两个对子，再加一个普通对子。", [
    group("1111m", "四张作两对"), group("3333p", "四张作两对"), group("5555s", "四张作两对"), "99s",
  ]],
  "patterns.pure_double_dragon_pairs": ["同一花色的双龙七对。", [
    group("1111m", "四张作两对"), group("3333m", "四张作两对"), "55m", "77m", "99m",
  ]],
  "patterns.pure_triple_dragon_pairs": ["同一花色的三龙七对。", [
    group("1111m", "四张作两对"), group("3333m", "四张作两对"), group("5555m", "四张作两对"), "99m",
  ]],
  "patterns.heaven": ["庄家拿到起手 14 张时就已成胡，可以直接胡。", flatHand],
  "patterns.earth": ["按默认规则，闲家第一次正常摸牌就摸到 8 筒自摸，且此前无人碰杠。", [
    ...waitOnEight, group("8p", "首次摸牌", true),
  ]],
  allow_report: ["起手时打出 1 条，这副手牌就听 8 筒。", [
    ...waitOnEight, group("1s", "报听时打出", true),
  ]],
  kill_report_enabled: ["你听 8 筒作将，报听玩家打出 8 筒让你胡，这时由放炮的报听者额外赔分。", winOnEight],
  allow_rob: ["你等 9 万和手里的 7、8 万组成顺子。对方拿第四张 9 万补杠时，这张牌可以抢胡。", [
    group("78m", "你的搭子"), group("999m", "对方已碰"), group("9m", "对方要补的牌", true),
  ]],
  allow_kong_draw_bonus: ["暗杠 8 条后，从牌墙另一端补到 8 筒，正好组成将牌并自摸。", [
    "123m", "456m", "789p", group("8888s", "已杠"), group("8p", "手中单张"), group("8p", "补摸并自摸", true),
  ]],
  allow_hot: ["对方杠完 8 条并补摸后，第一手打出的 8 筒正好是你等着作将的牌。", [
    group("8888s", "对方刚杠"), group("8p", "手中单张"), group("8p", "杠后首打", true),
  ]],
  last_draw_bonus: ["从牌墙摸到最后一张 8 筒，正好组成将牌并自摸。", [
    ...waitOnEight, group("8p", "牌墙最后一张", true),
  ]],
  last_discard_bonus: ["牌墙已摸空，对方最后打出 8 筒，你用这张牌接炮。", [
    ...waitOnEight, group("8p", "最后一张弃牌", true),
  ]],
  flip_mode: ["默认按同花色下一点数定鸡。例如翻开 5 筒，6 筒就是本局翻牌鸡。", [
    group("5p", "指示牌"), group("6p", "翻牌鸡", true),
  ]],
  gold_mode: ["翻开 9 条时，同花色下一张是 1 条。按默认规则，幺鸡升级为金幺鸡。", [
    group("9s", "指示牌"), group("1s", "金幺鸡", true),
  ]],
  "charge_tiles.18": ["全桌第一张打出的一条留在牌河时，按冲锋鸡计。", [group("1s", "首打幺鸡", true)]],
  "charge_tiles.16": ["全桌第一张打出的八筒留在牌河时，按乌骨冲锋鸡计。", [group("8p", "首打乌骨鸡", true)]],
  draw_ready_payment: ["这手牌只差 8 筒就能凑成将牌，属于听牌。黄庄时由未听的人按规则向其赔付。", winOnEight],
  minimum_ready_payment: ["这手牌来 1 万能和 1 鸡的平胡，来 4 万或 1 筒能和 5 鸡的大对子。流局或别人和牌时，每家未听者付给这家 1 鸡。", [
    "111m", "222m", "333m", "44m", "11p", group("1m", "最低牌型的和牌张", true),
  ]],
  kong_open: ["手里有三张 6 万，别人打出第四张时可以明杠。", [
    group("666m", "手里三张"), group("6m", "别人打出", true),
  ]],
  kong_concealed: ["四张 6 万都在自己手里，可以暗杠。", [group("6666m", "手里四张")]],
  kong_added: ["已经碰出三张 6 万，后来拿到第四张，可以补成杠。", [
    group("666m", "原来的碰"), group("6m", "拿到第四张", true),
  ]],
};

export function createRuleExample(key) {
  const example = examples[key];
  if (!example) return null;
  const [description, groups] = example;
  const figure = document.createElement("figure");
  figure.className = "rule-example";
  figure.dataset.ruleExample = key;

  const caption = document.createElement("figcaption");
  caption.id = "rule-example-" + key;
  caption.textContent = description;
  figure.append(caption);

  const hand = document.createElement("div");
  hand.className = "rule-example-hand";
  for (const item of groups) {
    const { tiles, label, emphasized } = typeof item === "string" ? { tiles: item } : item;
    const suit = "mps".indexOf(tiles.at(-1));
    const block = document.createElement("div");
    block.className = "rule-example-group";
    const row = document.createElement("div");
    row.className = "rule-example-tiles";
    row.innerHTML = [...tiles.slice(0, -1)].map(rank =>
      tileFace(suit * 9 + Number(rank) - 1, { cls: emphasized ? "rule-example-highlight" : "" })).join("");
    block.append(row);
    if (label) {
      const tag = document.createElement("span");
      tag.textContent = label;
      block.append(tag);
    }
    hand.append(block);
  }
  figure.append(hand);
  return figure;
}
