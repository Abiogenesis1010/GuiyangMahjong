import {
  avatar, direction, markName, meldNames, seats, signed, tileFace, tileName, windName, winText,
} from "./tiles.js";

const replyPhases = new Set(["response", "rob"]);
const orient = ["bottom", "right", "top", "left"];
const drawArtwork = '黄庄';
const actionLabels = { hu: "和", rob_kong: "抢杠和", self_draw: "自摸", pass: "跳过", report: "报听" };
const winActionKind = { self: "self_draw", rob: "rob_kong" };

export function flipName(tile, result) {
  if (result.gold_chickens?.includes(tile)) {
    if (tile === 16) return "金乌骨鸡";
    if (tile === 18) return "金幺鸡";
  }
  return "普通捉鸡牌";
}

export function resultHeading(result, dealer) {
  if (!result.winners.length) return drawArtwork;
  const winner = result.winners[0];
  const tile = tileName(result.tile);
  const kind = result.details[winner].kind;
  const winnerWind = result.winners.map(seat => windName(seat, dealer)).join("、");
  if (result.outcome === "self_draw") return winnerWind + (kind === "杠上开花" ? "杠上开花 · " : "自摸 ") + tile;
  const sourceWind = windName(result.source, dealer);
  if (result.outcome === "rob_kong") return winnerWind + "抢" + sourceWind + "补杠 " + tile + " 和";
  return sourceWind + "打 " + tile + "，" + winnerWind + (kind === "杠上炮" ? "荣和 · 杠上炮" : "荣和");
}

function profile(state, seat, status) {
  const current = state.phase !== "terminal" && state.current === seat;
  const badge = state.result ? (state.result.winners.includes(seat) ? "和" : state.result.waits[seat].length ? "听" : "") :
    (state.reported.includes(seat) ? "听" : "");
  const nearbyDiscards = seat === 0 ? state.rivers[0].length : seat === 2 ?
    Math.max(state.rivers[1].length, state.rivers[2].length) : 0;
  const clearance = nearbyDiscards > 24 ? ' widest-river' : nearbyDiscards > 18 ? ' wide-river' : '';
  return '<div class="profile profile-' + orient[seat] + clearance + (current ? ' current-profile' : '') +
    '" data-seat="' + seat + '" data-tooltip="' + seats[seat].name + ' · ' +
    windName(seat, state.dealer) + (state.result ? ' · 悬停查看本局净输赢' : '') + '">' + avatar(seat) +
    '<strong class="profile-name">' + seats[seat].name + '</strong>' +
    '<span class="seat-score">' + windName(seat, state.dealer)[0] + ' ' +
    (state.result?.points.totals ?? state.points.start)[seat] + '</span>' +
    (badge ? '<small class="seat-report">' + badge + '</small>' : '') + status + '</div>';
}

function scoreDial(state, stage, opening) {
  const points = stage && stage.name !== "ready" ? state.result.points.totals : state.points.start;
  const scores = points.map((value, seat) => {
    const delta = stage?.name === "score" ? state.result.points.net[seat] : 0;
    return '<div class="dial-seat dial-' + orient[seat] + '" data-dial-seat="' + seat + '">' +
      '<span role="img" aria-label="' + windName(seat, state.dealer) + ' ' + value + ' 分">' +
      '<b class="dial-point-digits" style="--digits:' + String(value).length + '">' + value + '</b></span>' +
      (delta ? '<span class="dial-change" role="img" aria-label="' + signed(delta) + ' 分">' +
        signed(delta) + '</span>' : '') + '</div>';
  }).join("");
  const activeSide = !stage && !opening ? orient[state.current] : undefined;
  const turnName = state.current === 0 ? "你" : windName(state.current, state.dealer);
  const turnAction = replyPhases.has(state.phase) ? "响应" : "出牌";
  const turnLight = activeSide ? '<span class="dial-turn-light dial-' + activeSide + '" role="img" aria-label="轮到' +
    turnName + turnAction + '" data-turn-seat="' + state.current + '"></span>' : '';
  return '<section class="round-hub score-dial" aria-label="中央计分盘">' +
    orient.map((side, seat) => '<span class="dial-wind dial-' + side +
      (seat === state.dealer ? ' is-dealer' : '') + '" aria-hidden="true">' +
      windName(seat, state.dealer)[0] + '</span>').join("") + scores +
    '<div class="dial-readout"><div>第 ' + state.number + ' 局</div>' +
    '<strong aria-label="余牌 ' + state.wall + ' 张">' + state.wall + '</strong><small>余牌</small></div>' +
    turnLight + '</section>';
}

function statusBubble(seat, result, stage) {
  if (!result) return "";
  if (result.winners.includes(seat)) {
    const details = result.details[seat];
    const selfDraw = result.outcome === "self_draw";
    const label = selfDraw ? "自摸" : "荣和";
    return '<div class="hand-status winning"><b>' + label + '</b><span class="hand-patterns">' +
      [details.pattern, ...details.qualifiers].map(winText).join(" · ") + '</span></div>';
  }
  if (!stage?.ready) return "";
  const waits = result.waits[seat];
  if (!waits.length) {
    return '<div class="hand-status not-ready">未听牌</div>';
  }
  return '<div class="hand-status waiting"><b>听牌</b>' +
    '<span class="wait-tiles">' +
    waits.map(tile => tileFace(tile)).join("") + '</span></div>';
}

function targetTile(face, won) {
  return '<span class="tile-target' + (won ? ' won-target' : '') + '">' + face + '</span>';
}

function handFor(state, seat, stage, interaction, marks) {
  const own = seat === 0;
  if (own && interaction.awaitingOpen) return null;
  const result = state.result;
  const winner = result?.winners.includes(seat);
  const revealed = (winner || stage?.ready) ? result?.hands[seat] : null;
  const hand = own ? [...state.hand] : revealed ? [...revealed] : Array(state.sizes[seat]).fill(-1);
  const winningDraw = winner && result.outcome === "self_draw" ? result.tile : -1;
  const drawn = own || winningDraw >= 0 ? winningDraw >= 0 ? winningDraw : state.drawn : -1;
  if (drawn >= 0 && hand.includes(drawn)) {
    hand.splice(hand.lastIndexOf(drawn), 1);
    hand.push(drawn);
  }
  const legalKind = interaction.selectingReport ? "report" : "discard";
  const actions = new Map(state.legal.filter(a => a.kind === legalKind).map(a => [a.tile, a.id]));
  const canAct = !interaction.paused && state.phase === "self" && state.current === 0 &&
    !state.reported.includes(0) && !interaction.intro && !interaction.awaitingOpen;
  const highlightDraw = !winner && !interaction.skipOptions && !interaction.selectingReport && state.phase === "self" &&
    state.legal.some(a => a.kind === "hu");
  const solid = seat !== 0 || !!stage?.ready;
  const standing = solid && !revealed && !stage?.ready;
  const ownsClaim = winner && result.claim_owner === seat;
  const missingHu = winner && result.outcome !== "self_draw"
    ? targetTile(tileFace(result.tile, {
      cls: "added-draw winning-tile" + (ownsClaim ? " owned-claim" : " loan-tile"),
      mark: ownsClaim ? marks.get(seat + "/claim/0") : undefined, solid,
    }), true) : "";
  const label = windName(seat, state.dealer) + (own || revealed ? "手牌" : "暗手 " + state.sizes[seat] + " 张");
  const faces = hand.map((tile, index) => {
    const isDraw = drawn >= 0 && index === hand.length - 1;
    const hot = isDraw && (highlightDraw || winningDraw >= 0);
    const canClick = own && canAct && actions.has(tile);
    let cls = (isDraw ? "added-draw" : "") + (hot ? " winning-tile" : "");
    if (own && interaction.selectingReport) cls += canClick ? " report-choice" : " report-blocked";
    const face = tileFace(tile, { cls, action: canClick ? actions.get(tile) : undefined,
      index, mark: marks.get(seat + "/hand/" + tile), solid });
    return hot ? targetTile(face, winner) : face;
  });
  if (missingHu) faces.push(missingHu);
  const handStyle = !solid ? " screen-hand" : standing ? "" : " flat-hand";
  const shell = '<div class="hand-anchor anchor-' + direction[seat] + handStyle + '"><div class="hand-set' +
    (standing ? ' standing-hand' : '') +
    (solid && stage?.name === "ready" && !winner ? ' laying-hand' : '') + '">' +
    '<div class="hand" data-hand-seat="' + seat + '"></div></div></div>';
  return { shell, faces, label };
}

function handStatusFor(state, seat, stage) {
  const status = state.result ? statusBubble(seat, state.result, stage) :
    state.reported.includes(seat) ? '<div class="hand-status report-status">报听</div>' : "";
  return status ? '<div class="status-anchor anchor-' + direction[seat] + (state.result ? ' result-status' : '') +
    '" data-status-seat="' + seat +
    '">' + status + '</div>' : "";
}

function meldsFor(state, seat, marks) {
  return '<div class="meld-anchor anchor-' + direction[seat] + '"><div class="melds" data-meld-seat="' + seat + '">' +
    state.melds[seat].map((meld, index) => {
      const mark = marks.get(seat + "/meld/" + index);
      const concealed = meld.kind === "kong_concealed";
      const description = meldNames[meld.kind] + (meld.tile >= 0 ? " " + tileName(meld.tile) : "") +
        (concealed ? "" : " · 来自" + windName(meld.source, state.dealer)) +
        (mark ? " · " + markName(mark) : "");
      const source = (meld.source - seat + seats.length) % seats.length;
      const calledIndex = concealed ? -1 : [0, meld.size - 1, 1, 0][source];
      const tiles = Array.from({ length: meld.size }, (_, i) => {
        const called = i === calledIndex;
        const face = tileFace(meld.tile, { mark, tag: i === meld.size - 1, solid: true });
        return called ? '<span class="called-tile-slot">' + face + '</span>' : face;
      }).join("");
      return '<div class="meld" data-kind="' + meld.kind + '" data-tooltip="' + description + '">' +
        '<small class="meld-label">' + meldNames[meld.kind] + (mark?.responsibility ? ' · 责任' : '') +
        '</small><div class="meld-tiles">' + tiles + '</div></div>';
    }).join("") + '</div></div>';
}

function riverFor(state, seat, marks) {
  const tiles = state.rivers[seat];
  const last = state.latest?.[0] === seat ? state.latest[1] : -1;
  const response = state.phase === "response" && state.source === seat;
  const target = response && state.current === 0 && state.legal.length > 1;
  const resultClaim = state.result?.winners.length && state.result.outcome !== "self_draw" && state.result.source === seat;
  const faces = tiles.map((tile, index) => {
    const hot = index === last && (target || resultClaim);
    const face = tileFace(tile, { cls: index === last ? "last-discard" + (hot ? " response-discard" : "") : "",
      index, mark: marks.get(seat + "/river/" + index), solid: true });
    return hot ? targetTile(face, resultClaim) : face;
  });
  const shell = '<div class="river-anchor anchor-' + direction[seat] + '"><div class="river" data-river-seat="' + seat +
    '"></div></div>';
  return { shell, faces, label: windName(seat, state.dealer) + "牌河" };
}

function recentMoveText(move, dealer, phase) {
  if (!move) return "发牌完成";
  const seat = windName(move.seat, dealer);
  if (move.kind === "report") return seat + "报听 · 打出";
  if (move.kind === "discard") return seat + "打出";
  if (move.kind === "opening_kong") return seat + "憨包杠";
  if (move.kind === "kong_added" && phase === "rob") return seat + "待补杠";
  return seat + meldNames[move.kind];
}

function roundNotice(state, interaction) {
  const { result, dealer } = state;
  let heading, detail, keyTile = "";
  if (!result) {
    const current = state.current === 0 ? "你" : windName(state.current, dealer);
    heading = interaction.awaitingOpen ? "等待" + current + "开牌" :
      "轮到" + current + (replyPhases.has(state.phase) ? "响应" : "出牌");
    detail = recentMoveText(state.last_move, dealer, state.phase);
    if (state.last_move) keyTile = tileFace(state.last_move.tile);
  } else if (result.winners.length) {
    const winners = result.winners.map(seat => windName(seat, dealer)).join("、");
    heading = winners + winText(result.details[result.winners[0]].kind);
    detail = result.outcome === "self_draw" ? "" :
      (result.outcome === "rob_kong" ? "补杠方：" : "放炮方：") + windName(result.source, dealer);
    keyTile = tileFace(result.tile);
  } else {
    heading = drawArtwork;
    const waiting = result.waits.flatMap((tiles, seat) => tiles.length ? [windName(seat, dealer)] : []);
    detail = waiting.length ? waiting.join("、") + "听牌" : "无人听牌";
  }
  return '<section class="round-notice" role="status"><h2>' + heading + '</h2>' +
    (detail ? '<p>' + detail + '</p>' : '') + keyTile + '</section>';
}

function endHub(state) {
  const { winners, indicator, chicken, chicken_types: chickenTypes } = state.result;
  const heading = winners.length ? winners.map(seat => windName(seat, state.dealer)).join("、") + "和牌" : drawArtwork;
  const flip = !winners.length ? "" : indicator < 0 ? '<p class="end-hub-no-flip">无翻牌鸡</p>' :
    '<div class="end-hub-tiles" role="group" aria-label="翻牌定鸡">' + tileFace(indicator) +
    '<span class="end-hub-arrow" aria-hidden="true">→</span>' +
    (chickenTypes?.length ? chickenTypes : [chicken]).map(tile =>
      tileFace(tile, { cls: "result-chicken" })).join("") + '</div>';
  const multiWinner = winners.length > 1 ? " end-hub-multi" : "";
  return '<section class="round-hub end-hub' + multiWinner + '"><div class="end-hub-main"><h2>' + heading + '</h2>' + flip +
    '</div><button type="button" class="inline-button" data-ui="results">本局结算</button></section>';
}

function actionsFor(state, interaction) {
  if (state.phase === "terminal" || state.current !== 0 || interaction.intro) return "";
  if (interaction.awaitingOpen) {
    return '<aside class="action-tray" aria-label="合法操作"><div class="action-options">' +
      '<button type="button" class="action-btn primary-action" data-ui="open-round">开牌</button></div></aside>';
  }
  const selfTurn = state.phase === "self";
  if (selfTurn && interaction.skipOptions) return "";
  const selfDraw = selfTurn && state.legal.find(a => a.kind === "hu");
  const report = state.legal.find(a => a.kind === "report");
  const actions = interaction.selectingReport ? [] : state.legal.filter(a =>
    a.kind !== "discard" && a !== selfDraw && (a.kind !== "report" || a === report));
  if (selfDraw && !interaction.selectingReport) actions.push(selfDraw);
  const skipOptions = selfTurn && (interaction.selectingReport || selfDraw || report);
  if (skipOptions) actions.push({ kind: "pass" });
  if (!actions.length || (!skipOptions && actions.length === 1 && actions[0].kind === "pass")) return "";
  const buttons = actions.map(a => {
    const kind = a.kind === "hu" ? winActionKind[state.phase] || a.kind : a.kind;
    const baseLabel = interaction.selectingReport ? "取消报听" : actionLabels[kind] || meldNames[a.kind] || a.label;
    const label = kind.startsWith("kong_") && actions.some(other => other !== a && other.kind === a.kind)
      ? baseLabel + " · " + tileName(a.tile) : baseLabel;
    const attr = a.kind === "pass" && selfTurn ? 'data-ui="skip-self-options"' :
      a.kind === "report" ? 'data-ui="report"' : 'data-action="' + a.id + '"';
    const variant = a.kind === "pass" ? " pass-action" : a.kind === "hu" || a.kind === "report" ? " primary-action" : "";
    return '<button type="button" class="action-btn' + variant + '" ' + attr +
      (interaction.paused ? " disabled" : "") + '>' + label + '</button>';
  }).join("");
  const label = interaction.selectingReport ? "选择要打出的报听牌" : "合法操作";
  return '<aside class="action-tray" aria-label="' + label + '">' +
    (interaction.selectingReport ? '<div class="report-prompt">' + label + '</div>' : '') +
    '<div class="action-options">' + buttons + '</div></aside>';
}

function alignActionTray(board, tray) {
  if (!tray) return;
  // The right-hand row runs from bottom to top on screen.
  const tile = board.querySelector('[data-hand-seat="1"] .tile-3d');
  if (!tile) return;
  const bounds = board.getBoundingClientRect();
  const scale = bounds.width / board.offsetWidth;
  if (!scale) return;
  const bottom = Math.max(...Array.from(tile.querySelectorAll('.tile-top,.tile-underside'),
    face => face.getBoundingClientRect().bottom));
  tray.style.setProperty("--right-hand-bottom", (bounds.bottom - bottom) / scale + "px");
}

function robMarker(state) {
  return state.phase === "rob" ? '<div class="rob-marker rob-' + orient[state.source] +
    '"><span>' + windName(state.source, state.dealer) + '待补杠</span><span class="tile-target">' +
    tileFace(state.pending, { cls: "response-discard" }) + '</span></div>' : "";
}

let paymentLayerId = 0;
const degrees = (x, y) => Math.atan2(y, x) * 180 / Math.PI;

function paymentArrowGraphic(length, bend) {
  const angle = degrees(length, -2 * bend);
  return `<path class="payment-shaft" d="M0 0 Q${length / 2} ${bend} ${length} 0"/>` +
    `<path class="payment-tip" transform="translate(${length} 0) rotate(${angle})" d="M-14 -8 0 0 -14 8Z"/>`;
}

function paymentLabel(x, y, ux, uy, length, bend, amount, obstacles) {
  const halfWidth = (String(amount).length * 10 + 21) / 2;
  const halfHeight = 11;
  const gap = Math.abs(uy) * halfWidth + Math.abs(ux) * halfHeight + 5;
  const offset = bend > 0 ? -gap : gap;
  const positions = [.5, .34, .66, .2, .8].map(t => {
    const across = 2 * (1 - t) * t * bend + offset;
    return [x + ux * length * t - uy * across, y + uy * length * t + ux * across];
  });
  const clears = ([x, y], rect) => x + halfWidth < rect.left || x - halfWidth > rect.right ||
    y + halfHeight < rect.top || y - halfHeight > rect.bottom;
  return positions.find(point => obstacles.every(rect => clears(point, rect))) ??
    positions.find(point => clears(point, obstacles[0])) ?? positions.at(-1);
}

function paymentArrow(from, to, payer, receiver, amount, obstacles, clipId) {
  const step = (receiver - payer + seats.length) % seats.length;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  const ux = dx / distance;
  const uy = dy / distance;
  const edge = (x, y) => Math.min(x / Math.abs(ux), y / Math.abs(uy)) + 3;
  const start = edge(from.halfWidth, from.halfHeight);
  const length = distance - start - edge(to.halfWidth, to.halfHeight);
  const x = from.localX + ux * start;
  const y = from.localY + uy * start;
  const bend = step === 2 ? 0 : (step === 1 ? 1 : -1) * Math.min(80, length * .24);
  const [labelX, labelY] = paymentLabel(x, y, ux, uy, length, bend, amount, obstacles);
  return `<g role="img" data-receiver="${receiver}" aria-label="${seats[payer].name}与${seats[receiver].name}的净输赢为 ${amount} 鸡">` +
    `<g clip-path="url(#${clipId})"><g transform="translate(${x} ${y}) rotate(${degrees(dx, dy)})">` +
    paymentArrowGraphic(length, bend) + '</g></g>' +
    `<text x="${labelX}" y="${labelY}">${amount} 鸡</text></g>`;
}

function addPaymentArrows(board, ledger) {
  const netChickens = seats.map(() => seats.map(() => 0));
  for (const { payer, receiver, amount } of ledger) {
    netChickens[payer][receiver] -= amount;
    netChickens[receiver][payer] += amount;
  }
  const boardRect = board.getBoundingClientRect();
  const occupied = [".score-dial", ".end-hub", ".round-notice"]
    .map(selector => board.querySelector(selector).getBoundingClientRect());
  const scale = boardRect.width / board.offsetWidth;
  const layer = ++paymentLayerId;
  const profiles = [...board.querySelectorAll(".profile")];
  const centers = profiles.map(profile => {
    const avatar = profile.querySelector(".avatar");
    const halfWidth = avatar.offsetWidth / 2;
    const halfHeight = avatar.offsetHeight / 2;
    const localX = avatar.offsetLeft + halfWidth;
    const localY = avatar.offsetTop + halfHeight;
    return { x: profile.offsetLeft + localX, y: profile.offsetTop + localY, localX, localY, halfWidth, halfHeight };
  });
  profiles.forEach((profile, payer) => {
    const left = profile.offsetLeft;
    const top = profile.offsetTop;
    const obstacles = occupied.map(rect => ({
      left: (rect.left - boardRect.left) / scale - left - 5,
      top: (rect.top - boardRect.top) / scale - top - 5,
      right: (rect.right - boardRect.left) / scale - left + 5,
      bottom: (rect.bottom - boardRect.top) / scale - top + 5,
    }));
    const [dial] = obstacles;
    const clipId = `payment-dial-${layer}-${payer}`;
    const clip = `M${-left} ${-top} h${board.offsetWidth} v${board.offsetHeight} h${-board.offsetWidth} Z ` +
      `M${dial.left} ${dial.top} H${dial.right} V${dial.bottom} H${dial.left} Z`;
    const arrows = netChickens[payer].map((amount, receiver) => payer === receiver ? "" :
      paymentArrow(centers[payer], centers[receiver], payer, receiver, amount, obstacles, clipId)).join("");
    profile.tabIndex = 0;
    profile.insertAdjacentHTML("beforeend", '<svg class="payment-arrows" width="1" height="1">' +
      `<defs><clipPath id="${clipId}"><path clip-rule="evenodd" d="${clip}"/></clipPath></defs>` + arrows + '</svg>');
  });
}

export const tableTileSelector = ":is(.hand,.river,.meld-tiles) .tile[data-tile]";
export const hoverTileSelector = tableTileSelector + ", :is(.wait-tiles,.round-notice) .tile[data-tile]";
const boardViews = new WeakMap();
const noTiles = [];

export function clearBoard(board) {
  boardViews.delete(board);
  board.replaceChildren();
}

// Desktop connectors depend on avatar positions. Recreate them after rotation.
export function refreshTableGeometry(board) {
  const view = boardViews.get(board);
  if (!view) return;
  const desktop = board.dataset.layout === "desktop";
  if (desktop) alignActionTray(board, view.regions.get("actions")?.element);
  board.querySelectorAll(".payment-arrows").forEach(arrows => {
    arrows.parentElement.removeAttribute("tabindex");
    arrows.remove();
  });
  if (desktop && view.ledger) addPaymentArrows(board, view.ledger);
}

function boardView(board) {
  const retained = boardViews.get(board);
  if (retained?.plane.parentNode === board) return retained;
  const plane = document.createElement("div");
  plane.className = "table-plane";
  plane.innerHTML = '<div class="felt" aria-hidden="true"><div class="inlay"></div>' +
    '<span class="table-print">// MAHJONG</span><i></i><i></i><i></i><i></i></div>';
  board.replaceChildren(plane);
  const view = { plane, regions: new Map(), template: document.createElement("template"), highlighted: noTiles };
  boardViews.set(board, view);
  return view;
}

function renderRegion(view, parent, name, markup) {
  let region = view.regions.get(name);
  if (!region) {
    const end = document.createComment(name);
    parent.append(end);
    region = { end, markup: "", element: null };
    view.regions.set(name, region);
  }
  if (region.markup === markup) return false;
  region.element?.remove();
  view.template.innerHTML = markup;
  region.element = view.template.content.firstElementChild;
  region.end.before(view.template.content);
  region.markup = markup;
  return true;
}

// Keep unchanged 3D tiles (including all their edge panels) in the document.
// Each entry is one complete tile or target wrapper, with marks and actions.
function renderTileRow(view, parent, name, row) {
  const rebuilt = renderRegion(view, parent, name, row?.shell ?? "");
  const region = view.regions.get(name);
  if (rebuilt) {
    region.row = region.element?.querySelector(".hand,.river");
    region.faces = [];
    view.tileIndex = undefined;
  }
  if (!row) return;
  const { faces } = row;
  const previous = region.faces;
  const container = region.row;
  if (rebuilt || region.label !== row.label) {
    region.label = row.label;
    container.setAttribute("aria-label", row.label);
  }
  let first = 0;
  while (first < faces.length && faces[first] === previous[first]) first++;
  if (first === faces.length && first === previous.length) return;

  // Drawing or discarding usually changes only the tail. Keep the rest untouched.
  while (container.childElementCount > faces.length) container.lastElementChild.remove();
  for (let i = first; i < Math.min(previous.length, faces.length); i++) {
    if (faces[i] === previous[i]) continue;
    view.template.innerHTML = faces[i];
    container.children[i].replaceWith(view.template.content);
  }
  if (faces.length > previous.length) {
    view.template.innerHTML = faces.slice(previous.length).join("");
    container.append(view.template.content);
  }
  region.faces = faces;
  view.tileIndex = undefined;
}

function indexTiles(board) {
  const index = new Map();
  for (const tile of board.querySelectorAll(tableTileSelector)) {
    const id = Number(tile.dataset.tile);
    if (!index.has(id)) index.set(id, { all: [], river: [] });
    const matches = index.get(id);
    matches.all.push(tile);
    if (tile.closest(".river")) matches.river.push(tile);
  }
  return index;
}

export function showHover(board, tile, roundEnded) {
  const view = boardViews.get(board);
  if (!view) return;
  if (tile >= 0) view.tileIndex ??= indexTiles(board);
  const matches = (tile >= 0 && view.tileIndex.get(tile)?.[roundEnded ? "all" : "river"]) || noTiles;
  if (matches === view.highlighted) return;
  for (const element of view.highlighted) if (!matches.includes(element)) element.classList.remove("is-match");
  for (const element of matches) if (!view.highlighted.includes(element)) element.classList.add("is-match");
  view.highlighted = matches;
}

export function renderBoard(board, state, stage, interaction) {
  const view = boardView(board);
  const { plane } = view;
  const marks = new Map();
  if (stage?.marks) {
    state.result.marks.forEach(mark => marks.set([mark.seat, mark.zone, mark.index].join("/"), mark));
  }
  const settled = stage?.name === "final";
  const statuses = seats.map((_, seat) => ({
    markup: handStatusFor(state, seat, stage),
    underAvatar: state.result && seat % 2 === 1,
  }));
  seats.forEach((_, seat) => renderTileRow(view, plane, "hand-" + seat,
    seat !== 0 || stage?.ready ? handFor(state, seat, stage, interaction, marks) : null));
  seats.forEach((_, seat) => renderTileRow(view, plane, "river-" + seat, riverFor(state, seat, marks)));
  seats.forEach((_, seat) => {
    if (renderRegion(view, plane, "melds-" + seat, meldsFor(state, seat, marks))) view.tileIndex = undefined;
  });
  const dialChanged = renderRegion(view, plane, "dial", scoreDial(state, stage, interaction.intro));
  renderTileRow(view, board, "screen-hand", stage?.ready ? null : handFor(state, 0, stage, interaction, marks));
  statuses.forEach((status, seat) => renderRegion(view, board, "status-" + seat,
    status.underAvatar ? "" : status.markup));
  let profilesChanged = false;
  statuses.forEach((status, seat) => {
    if (renderRegion(view, board, "profile-" + seat, profile(state, seat, status.underAvatar ? status.markup : ""))) {
      profilesChanged = true;
    }
  });
  renderRegion(view, board, "round-notice", roundNotice(state, interaction));
  renderRegion(view, board, "compact-info",
    '<div class="compact-info"><span>第 ' + state.number + ' 局 · 余 ' + state.wall +
    ' 张</span><button type="button" data-ui="rivers">查看牌河</button></div>');
  const hubChanged = renderRegion(view, board, "hub", settled ? endHub(state) : "");
  renderRegion(view, board, "rob", robMarker(state));
  if (renderRegion(view, board, "actions", actionsFor(state, interaction)) && board.dataset.layout === "desktop") {
    alignActionTray(board, view.regions.get("actions").element);
  }
  renderRegion(view, board, "skip", stage && !settled
    ? '<button type="button" class="skip-results line-button" data-ui="skip-result">跳过结算动画 →</button>' : "");

  const ledger = settled ? state.result.ledger : null;
  if (ledger !== view.ledger || (ledger && (profilesChanged || dialChanged || hubChanged))) {
    view.ledger = ledger;
    refreshTableGeometry(board);
  }
}

export function showRivers(dialog, state) {
  dialog.querySelector(".river-list").innerHTML = seats.map(({name}, seat) => {
    const river = state.rivers[seat];
    const faces = river.map((tile, index) => tileFace(tile, {
      cls: state.latest?.[0] === seat && state.latest[1] === index ? "last-discard" : ""
    })).join("");
    const melds = state.melds[seat].map(m => meldNames[m.kind] +
      (m.tile < 0 ? "" : " " + tileName(m.tile))).join(" · ");
    return '<section><h3>' + windName(seat, state.dealer) + ' · ' + name +
      '<small>' + river.length + ' 张</small></h3>' +
      (melds ? '<p>' + melds + '</p>' : '') +
      '<div>' + (faces || "暂无弃牌") + '</div></section>';
  }).join("");
  dialog.showModal();
  dialog.scrollTop = 0;
}
