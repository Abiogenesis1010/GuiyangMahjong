import { avatar, categoryNames, seats, signed, tileFace, tileName, windName, winText } from "./tiles.js";
import { flipName, resultHeading } from "./table.js?v=1.1";

const finalStage = { name: "final", ready: true, marks: true };
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function stageAt(result, elapsed, simpleEffects = false) {
  if (simpleEffects || reducedMotion()) return finalStage;
  const revealDuration = 1450;
  if (elapsed < revealDuration) {
    return { name: "ready", ready: true, marks: true, remaining: revealDuration - elapsed };
  }
  elapsed -= revealDuration;
  const scoreDuration = 1000;
  if (elapsed < scoreDuration && result.points.net.some(change => change !== 0)) {
    return { name: "score", ready: true, marks: true, remaining: scoreDuration - elapsed };
  }
  return finalStage;
}

export function skipSettlement() {
  return finalStage;
}

function ledgerView(ledger, rate, dealer) {
  if (!ledger.length) return '<p class="empty-ledger">四家均为 0 鸡，本局无转账。</p>';
  return '<ol class="ledger-list">' + ledger.map(entry =>
    '<li><span class="ledger-category ledger-' + entry.category + '">' + categoryNames[entry.category] + '</span>' +
    '<div><b>' + windName(entry.payer, dealer) + ' → ' + windName(entry.receiver, dealer) + ' · ' + winText(entry.reason) +
    '</b>' + (entry.details ? '<small>' + winText(entry.details) + '</small>' : '') + '</div>' +
    '<strong>' + entry.amount + ' 鸡<small>' + entry.amount * rate + ' 分</small></strong></li>'
  ).join("") + '</ol>';
}

function resultSummary(result) {
  if (!result.winners.length) {
    const draw = result.draw_rules || { ready_payment: true };
    const readyPayment = draw.minimum_ready_payment || draw.ready_payment;
    const charges = [readyPayment && (draw.minimum_ready_payment ? "按最低基础牌型查叫" : "按最高基础牌型查叫"), draw.chickens && "结算常鸡",
      draw.kongs && "结算豆分"].filter(Boolean);
    return '<div class="result-flip no-flip"><b>黄庄' + (readyPayment ? '查叫' : '') +
      '</b><p>' + (charges.join(" · ") || "本局无黄庄转账") + '</p></div>';
  }
  if (result.indicator < 0) return '<div class="result-flip no-flip"><b>本局无翻牌鸡</b></div>';
  const chickenTypes = result.chicken_types?.length ? result.chicken_types : [result.chicken];
  const extraGold = (result.gold_chickens || []).filter(tile => !chickenTypes.includes(tile));
  const goldSummary = extraGold.length
    ? '<p class="result-extra-gold">' + extraGold.map(tile => tileName(tile) + ' 为' + flipName(tile, result)).join("、") + '</p>'
    : "";
  return '<div class="result-flip">' + tileFace(result.indicator) + '<span>→</span>' +
    chickenTypes.map(tile => tileFace(tile, { cls: "result-chicken" })).join("") +
    '<div><small>翻 ' + tileName(result.indicator) + ' → ' + chickenTypes.map(tileName).join("、") +
    '</small><b>' + chickenTypes.map(tile => flipName(tile, result)).join("、") + '</b>' + goldSummary + '</div></div>';
}

function seatCards(state) {
  const { result } = state;
  return '<div class="score-grid">' + seats.map((seat, index) => {
    const winner = result.winners.includes(index);
    const status = winner ? "和牌" : result.waits[index].length ? "听牌" : "未听";
    return '<article class="score-card' + (winner ? " top-score-card" : "") + '">' +
      '<div class="score-identity">' + avatar(index) + '<div><b>' + windName(index, state.dealer)[0] + ' · ' + seat.name +
      '</b><small>' + status + '</small></div></div><div class="net-score ' +
      (result.net[index] > 0 ? 'positive' : result.net[index] < 0 ? 'negative' : '') + '">' +
      signed(result.points.net[index]) + '<small> 分</small><small class="net-chickens">' +
      signed(result.net[index]) + ' 鸡</small></div><div class="score-flow"><span>开局 <b>' +
      state.points.start[index] + '</b></span><span>结算 <b>' + result.points.totals[index] + '</b></span></div></article>';
  }).join("") + '</div>';
}

function breakdown(result, dealer) {
  return '<table class="breakdown"><caption class="visually-hidden">四家结算项目净鸡</caption><thead><tr><th scope="col">项目</th>' +
    seats.map((_, seat) => '<th scope="col">' + windName(seat, dealer) + '</th>').join("") +
    '</tr></thead><tbody>' + Object.entries(categoryNames).map(([key, label]) =>
      '<tr><th scope="row">' + label + '</th>' +
      result.breakdown[key].map(value => '<td>' + signed(value) + '</td>').join("") + '</tr>'
    ).join("") + '</tbody></table>';
}

export function renderResults(element, state, details, busy) {
  const result = state.result;
  const detail = result.winners.length ?
    result.winners.map(seat => {
      const { pattern, qualifiers } = result.details[seat];
      const label = [pattern, ...qualifiers].map(winText).join(" · ");
      return result.winners.length > 1 ? windName(seat, state.dealer) + " " + label : label;
    }).join(" ／ ") :
    result.waits.flatMap((tiles, seat) => tiles.length ? [windName(seat, state.dealer)] : []).join("、") || "无人听牌";
  const subLine = result.winners.length || detail === "无人听牌" ? detail : detail + "听牌";
  element.innerHTML = '<div class="results-card" role="dialog" aria-modal="true" aria-labelledby="results-title">' +
    '<header class="results-header"><div><small>// ROUND ' + String(state.number).padStart(2, '0') + ' &nbsp; 本局结算</small>' +
    '<h2 id="results-title">' + resultHeading(result, state.dealer) + '</h2><p>' + subLine + '</p></div>' +
    resultSummary(result) + '</header>' + seatCards(state) +
    '<section class="detail-section"><div class="detail-heading"><h3>净鸡明细</h3>' +
    '<span>1 鸡 = ' + state.points.rate + ' 分 · 全桌合计 ' +
    signed(result.net.reduce((sum, value) => sum + value, 0)) + ' 鸡</span></div>' +
    breakdown(result, state.dealer) + (details ? '<div class="ledger-heading"><h3>逐笔转账</h3><span>' + result.ledger.length +
      ' 笔</span></div>' + ledgerView(result.ledger, state.points.rate, state.dealer) : '') + '</section>' +
    '<footer class="results-footer"><div><button class="card-button" type="button" data-ui="details" aria-expanded="' +
    details + '">' + (details ? '收起明细' : '结算明细') + '</button>' +
    '<button class="card-button" type="button" data-ui="hide-results">查看牌桌</button>' +
    '<button class="card-button replay-button" type="button" data-ui="replay">保存牌谱</button></div>' +
    '<div class="next-dealer"><small>下局 ' + seats[result.next_dealer].name + '坐庄</small>' +
    '<button class="next-button" type="button" data-ui="next"' + (busy ? ' disabled' : '') +
    '>下一局 <span aria-hidden="true">→</span></button></div></footer></div>';
}
