import { avatar, seats, styles, windName } from "./tiles.js";
import { prepareTableArt } from "./tile-art.js";
import { setupLobby } from "./lobby.js";
import { layoutTable } from "./layout.js?v=1.5";
import { clearBoard, hoverTileSelector, renderBoard, showHover, tableTileSelector, refreshTableGeometry, showRivers } from "./table.js?v=1.1";
import { renderResults, skipSettlement, stageAt } from "./settlement.js?v=1.1";
import { ruleSettings } from "./rule-settings.js";
import { decisionAdvisor } from "./advisor.js?v=1.5";

const byId = id => document.getElementById(id);
const home = byId("home");
const game = byId("game");
const board = byId("board");
const tableStage = byId("table-stage");
const intro = byId("intro");
const results = byId("results");
const rulesDialog = byId("rules-dialog");
const riversDialog = byId("rivers-dialog");
const gameSettings = byId("game-settings");
const fullscreenSetting = byId("fullscreen-setting");
const settingsMessage = byId("settings-message");
const responseTime = byId("response-time");
const tableTooltip = byId("table-tooltip");
const startButton = byId("start-button");
const overlayMessage = byId("system-message");
const storageKey = "guiyang-mahjong-table";
const openedRoundKey = storageKey + "-opened-round";
const settingsKey = "guiyang-mahjong-preferences";
const validTableWidths = ["auto", "1920", "1600", "1280"];
const preferences = {
  tableWidth: "auto", simpleEffects: false, hoverHints: true, highlightMatches: false,
  advisor: false, advisorModel: "attack",
};
const defaultLobbyFooter = "首庄随机";
const introDuration = 1500;

let state, key, generation = 0, timer, messageTimer, busy = false, retryAt = 0, expired = false;
let introUntil = 0, awaitingOpen = false, finishAt, finalStage, selectingReport = false;
let responseDeadline;
const autoplayButton = byId("autoplay-button");
const autoplaySetting = byId("autoplay-setting");
let autoplay = false, pendingTurn;
let skippedOptionsStep;
let resultsOpen = false, details = false, hoverTile = -1;
let pinnedTile = -1;
let pointer, pointerTarget = null, pointerFrame = 0, tooltipSize;

const introVisible = () => introUntil > 0;
const roundToken = () => key + "/" + state.number;

try {
  const saved = JSON.parse(localStorage.getItem(settingsKey));
  if (validTableWidths.includes(saved?.tableWidth)) preferences.tableWidth = saved.tableWidth;
  if (typeof saved?.simpleEffects === "boolean") preferences.simpleEffects = saved.simpleEffects;
  if (typeof saved?.hoverHints === "boolean") preferences.hoverHints = saved.hoverHints;
  if (typeof saved?.highlightMatches === "boolean") preferences.highlightMatches = saved.highlightMatches;
  if (typeof saved?.advisor === "boolean") preferences.advisor = saved.advisor;
  if (["attack", "river", "efficiency", "league"].includes(saved?.advisorModel)) preferences.advisorModel = saved.advisorModel;
} catch {
  // The defaults also work when browser storage is unavailable.
}

function storage(name, value) {
  try {
    if (value === undefined) return sessionStorage.getItem(name);
    if (value === null) sessionStorage.removeItem(name);
    else sessionStorage.setItem(name, value);
  } catch {
    return null;
  }
}

import { api } from "./browser.js?v=1.3";

const advancedRules = ruleSettings(api);
const advisor = decisionAdvisor(api, model => {
  preferences.advisorModel = model;
  savePreferences();
  updateAdvisor();
});

function cancelTurn() {
  clearTimeout(pendingTurn?.timer);
  pendingTurn = undefined;
}

function setAutoplay(enabled) {
  cancelTurn();
  autoplay = autoplaySetting.checked = enabled;
  autoplayButton.setAttribute("aria-pressed", String(enabled));
  autoplayButton.querySelector(".autoplay-state").textContent = enabled ? "点击取消" : "关闭";
  clearMode();
  skippedOptionsStep = undefined;
  update();
}

autoplayButton.addEventListener("click", () => setAutoplay(!autoplay));
autoplaySetting.addEventListener("change", () => setAutoplay(autoplaySetting.checked));

function updateAdvisor() {
  const opening = introVisible();
  const model = preferences.advisorModel;
  byId("advisor-stack").hidden = !state || opening || resultsOpen || Boolean(state.result);
  autoplayButton.disabled = expired;
  const analysis = advisor.update({ enabled: preferences.advisor, autoplay, opening, resultsOpen,
    ready: !awaitingOpen && !busy && !expired && !retryAt, state, key, model });

  // Share the hint request, including the opening prefetch. A hand, turn or
  // model change invalidates both late predictions and queued clicks.
  if (!autoplay || !analysis) return cancelTurn();
  if (pendingTurn?.analysis === analysis) return;
  cancelTurn();
  const turn = { analysis, state, key, model };
  pendingTurn = turn;
  const current = () => turn === pendingTurn && autoplay && turn.state === state && key === turn.key &&
    model === preferences.advisorModel && !busy && !expired && !retryAt && !awaitingOpen &&
    !introVisible() && !state.result && state.current === 0;
  analysis.then(data => {
    if (!current()) return;
    const action = data.actions[0]?.id;
    if (data.number !== state.number || data.step !== state.step || data.model !== model ||
        !state.legal.some(a => a.id === action)) throw Error("Invalid recommendation");
    const delay = responseDeadline === undefined ? 520 :
      Math.max(0, Math.min(320, responseDeadline - performance.now() - 250));
    turn.timer = setTimeout(() => {
      if (current()) void move("action", action);
    }, delay);
  }).catch(() => {
    if (!current()) return;
    setAutoplay(false);
    message("AI 分析暂时不可用，已取消托管，请手动操作。");
  });
}

function message(text, indefinite = false) {
  clearTimeout(messageTimer);
  overlayMessage.hidden = !text;
  overlayMessage.textContent = text;
  if (text && !indefinite) messageTimer = setTimeout(() => message(""), 4200);
}

function clearMode() {
  selectingReport = false;
  pinnedTile = -1;
}

function setView() {
  home.hidden = !!state;
  game.hidden = !state;
  if (!state) byId("lobby-footer").textContent = defaultLobbyFooter;
}

function fitBoard() {
  if (!state) return;
  const mode = board.dataset.layout;
  layoutTable(tableStage, board, Number(preferences.tableWidth) || Infinity, preferences.advisor);
  if (mode !== board.dataset.layout) refreshTableGeometry(board);
  tooltipSize = undefined;
  if (pointer) {
    pointerTarget = null;
    schedulePointerFrame();
  }
}

function syncFullscreen() {
  fullscreenSetting.checked = !!document.fullscreenElement;
  byId("home-fullscreen").setAttribute("aria-pressed", String(fullscreenSetting.checked));
  fitBoard();
}

async function changeFullscreen() {
  settingsMessage.textContent = "";
  fullscreenSetting.disabled = true;
  try {
    if (fullscreenSetting.checked) await document.documentElement.requestFullscreen();
    else if (document.fullscreenElement) await document.exitFullscreen();
  } catch {
    settingsMessage.textContent = "浏览器未切换全屏。";
    if (!gameSettings.open) message(settingsMessage.textContent);
  } finally {
    syncFullscreen();
    fullscreenSetting.disabled = !document.fullscreenEnabled;
  }
}

function savePreferences() {
  try {
    localStorage.setItem(settingsKey, JSON.stringify(preferences));
  } catch {
    // Keep the change active in this page if browser storage is unavailable.
  }
}

function changePreference(event) {
  const input = event.target;
  if (!input.dataset.preference) return;
  preferences[input.dataset.preference] = input.type === "checkbox" ? input.checked : input.value;
  savePreferences();
  if (input === byId("highlight-setting") && !preferences.highlightMatches) {
    hoverTile = pinnedTile = -1;
    showHover(board, -1, false);
  }
  if (input === byId("advisor-setting")) updateAdvisor();
  game.classList.toggle("simple-effects", preferences.simpleEffects);
  home.classList.toggle("simple-effects", preferences.simpleEffects);
  tableTooltip.hidden = true;
  fitBoard();
  if (input === byId("effects-setting")) {
    if (preferences.simpleEffects) introUntil = 0;
    update();
  }
}

function renderIntro() {
  intro.style.setProperty("--intro-duration", `${introDuration}ms`);
  intro.innerHTML = '<div class="intro-title"><span>// ROUND ' + String(state.number).padStart(2, "0") +
    '</span><h2>第 ' + state.number + ' 局</h2></div><div class="intro-lineup">' +
    seats.map((seat, index) => {
      const dealer = state.dealer === index;
      return '<section class="intro-seat' + (dealer ? ' intro-dealer' : '') + '" style="--seat:' + index + '">' +
        avatar(index) + '<div class="intro-name"><span>' + windName(index, state.dealer) + '</span><b>' +
        seat.name + '</b>' + (dealer ? '<small>庄家</small>' : '') + '</div></section>';
    }).join("") + '</div><div class="intro-progress"></div>' +
    '<button class="intro-skip" type="button" data-ui="skip-intro">跳过 →</button>';
}

function enterRound(newState, showIntro) {
  state = newState;
  setResponseDeadline();
  skippedOptionsStep = undefined;
  retryAt = 0;
  expired = false;
  clearMode();
  finishAt = undefined;
  finalStage = newState.result ? skipSettlement() : undefined;
  resultsOpen = false;
  details = false;
  awaitingOpen = newState.dealer === 0 && newState.step === 0 &&
    !newState.result && storage(openedRoundKey) !== roundToken();
  introUntil = showIntro && !preferences.simpleEffects &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
    ? performance.now() + introDuration : 0;
  setView();
  if (introVisible()) {
    renderIntro();
    prepareTableArt(state.hand);
  }
  fitBoard();
  update();
  if (awaitingOpen && !introVisible()) board.querySelector('[data-ui="open-round"]')?.focus();
}

function accept(newState) {
  if (riversDialog.open && (newState.current === 0 || newState.result)) riversDialog.close();
  state = newState;
  setResponseDeadline();
  clearMode();
  if (state.result && finishAt === undefined) finishAt = performance.now();
}

function setResponseDeadline() {
  responseDeadline = Number.isFinite(state.response_ms) ? performance.now() + state.response_ms : undefined;
}

function finishIntro() {
  if (!introUntil) return;
  introUntil = 0;
  update();
}

function setTimer(callback, delay) {
  timer = setTimeout(callback, Math.max(0, delay));
}

// The turn is unchanged while the clock runs. Only update the displayed second.
function tickResponse() {
  const remaining = Math.max(0, responseDeadline - performance.now());
  const seconds = Math.ceil(remaining / 1000);
  responseTime.value = "响应剩余 " + seconds + " 秒";
  if (seconds === 0) {
    const pass = state.legal.find(action => action.kind === "pass");
    void move("action", pass.id);
    return;
  }
  setTimer(tickResponse, Math.ceil(remaining - (seconds - 1) * 1000));
}

function update() {
  clearTimeout(timer);
  if (!state) return;
  if (introUntil && performance.now() >= introUntil) introUntil = 0;
  const elapsed = performance.now() - (finishAt ?? performance.now());
  const stage = state.result ? finalStage || stageAt(state.result, elapsed, preferences.simpleEffects) : null;
  if (stage?.name === "final") finalStage = stage;

  const opening = introVisible();
  responseTime.hidden = responseDeadline === undefined || opening || Boolean(state.result);
  const introClosed = !opening && !intro.hidden;
  intro.hidden = !opening;
  results.hidden = !resultsOpen;
  board.inert = opening || resultsOpen;
  if (board.inert) tableTooltip.hidden = true;
  if (!busy) board.removeAttribute("aria-busy");
  const paused = busy || retryAt > 0 || expired;
  const skipOptions = skippedOptionsStep === state.step;
  board.classList.toggle("is-managed", autoplay && !state.result && !awaitingOpen && !opening);
  renderBoard(board, state, stage, {
    selectingReport, skipOptions, paused: paused || autoplay, intro: opening, awaitingOpen,
  });
  updateAdvisor();
  if (introClosed && awaitingOpen && !gameSettings.open) {
    board.querySelector('[data-ui="open-round"]')?.focus();
  }
  if (pointer && !pointerTarget?.isConnected) {
    hoverTile = -1;
    schedulePointerFrame();
  }
  refreshTileHighlight();
  if (resultsOpen) renderResults(results, state, details, paused);

  if (busy || expired) return;
  if (retryAt) {
    const request = generation;
    setTimer(() => void reconnect(request), retryAt - performance.now());
  } else if (introUntil) {
    setTimer(finishIntro, introUntil - performance.now());
  } else if (stage?.remaining !== undefined) {
    setTimer(update, stage.remaining + 2);
  } else if (!awaitingOpen && !state.result) {
    if (responseDeadline !== undefined) return tickResponse();
    const autoDiscard = state.current === 0 && state.phase === "self" && state.reported.includes(0) &&
      (skipOptions || !state.legal.some(action => action.kind === "hu")) &&
      state.legal.find(action => action.kind === "discard");
    const forcedPass = state.legal.length === 1 && state.legal[0].kind === "pass";
    if ((!autoplay && autoDiscard) || state.current !== 0 || forcedPass) {
      const wait = state.phase === "self" ? 220 : state.phase === "rob" ? 125 : 100;
      setTimer(() => move("action", autoDiscard ? autoDiscard.id : undefined), wait);
    }
  }
}

async function startGame() {
  if (busy || state) return;
  const openingPoints = [...home.querySelectorAll("[data-opening-points]")];
  const pointsPerChicken = byId("points-per-chicken");
  const invalid = [...openingPoints, pointsPerChicken].find(input => !input.validity.valid);
  if (invalid) {
    byId("points-tab").click();
    invalid.reportValidity();
    return;
  }
  busy = true;
  startButton.disabled = true;
  byId("lobby-footer").textContent = "正在开桌…";
  const request = ++generation;
  const data = {
    styles: [...home.querySelectorAll("select[data-ai]")].map(select => select.value),
    opening_points: openingPoints.map(input => input.valueAsNumber),
    points_per_chicken: pointsPerChicken.valueAsNumber,
    rules: advancedRules.options(),
  };
  try {
    const opened = await api("start", data);
    if (request !== generation) {
      void api("leave", { key: opened.key }).catch(() => {});
      return;
    }
    key = opened.key;

    busy = false;
    enterRound(opened.state, true);
  } catch (error) {
    if (request === generation) message(error.status ? error.message : "无法开桌，请刷新网页重试。");
  } finally {
    if (request === generation) {
      busy = startButton.disabled = false;
      if (!state) byId("lobby-footer").textContent = defaultLobbyFooter;
    }
  }
}

async function move(path, action) {
  if (busy || retryAt || expired || !state || (state.result && path === "action") || introVisible() || awaitingOpen) return;
  const request = generation;
  const payload = { key, number: state.number, step: state.step, action };
  busy = true;
  clearMode();
  clearTimeout(timer);
  board.setAttribute("aria-busy", "true");
  updateAdvisor();
  refreshTileHighlight();
  try {
    const updated = await api(path, payload);
    if (request !== generation) return;
    busy = false;
    message("");
    if (path === "next") enterRound(updated, true);
    else {
      accept(updated);
      update();
    }
  } catch (error) {
    if (request !== generation) return;
    try {
      const current = await api("state", { key });
      if (request !== generation) return;
      busy = false;
      if (current.number !== state.number) enterRound(current, false);
      else accept(current);
      if (current.step === payload.step && error.status !== 409) {
        if (autoplay && path === "action" && current.current === 0) setAutoplay(false);
        message(error.message);
      }
      update();
    } catch (syncError) {
      if (request !== generation) return;
      busy = false;
      expired = syncError.status === 404;
      retryAt = expired ? 0 : performance.now() + 1600;
      message(expired ? syncError.message : "正在恢复牌桌…", true);
      update();
    }
  }
}

async function reconnect(request) {
  if (request !== generation || busy || !key) return;
  busy = true;
  try {
    const current = await api("state", { key });
    if (request !== generation) return;
    busy = false;
    retryAt = 0;
    message("");
    if (current.number !== state.number) enterRound(current, false);
    else {
      accept(current);
      update();
    }
  } catch (error) {
    if (request !== generation) return;
    busy = false;
    expired = error.status === 404;
    retryAt = expired ? 0 : performance.now() + 2200;
    if (expired) message(error.message, true);
    update();
  }
}

function leaveGame() {
  if (!state && !busy) return;
  gameSettings.close();
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  leaveBoardPointer();
  board.removeAttribute("aria-busy");
  const previous = key;
  generation++;
  clearTimeout(timer);
  clearMode();
  busy = startButton.disabled = false;
  retryAt = 0;
  expired = false;
  state = key = undefined;
  setAutoplay(false);
  resultsOpen = false;
  awaitingOpen = false;
  introUntil = 0;
  intro.hidden = results.hidden = true;
  clearBoard(board);
  advisor.collapse();
  updateAdvisor();

  storage(openedRoundKey, null);
  message("");
  setView();
  if (previous) void api("leave", { key: previous }).catch(() => {});
  startButton.focus();
}

async function saveReplay() {
  const request = generation;
  try {
    const data = await api("replay", { key });
    if (request !== generation) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "guiyang-round-" + state.number + "-seed-" + data.seed + ".json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch (error) {
    if (request === generation) message(error.message);
  }
}

function act(button) {
  const ui = button.dataset.ui;
  if (ui === "rivers") return showRivers(riversDialog, state);
  if (ui === "open-round" && awaitingOpen && !introVisible()) {
    storage(openedRoundKey, roundToken());
    awaitingOpen = false;
    update();
    board.focus();
    return;
  }
  if (ui === "skip-intro") return finishIntro();
  if (ui === "skip-result") {
    finalStage = skipSettlement();
    update();
    board.querySelector('[data-ui="results"]')?.focus();
    return;
  }
  if (ui === "details") {
    details = !details;
    update();
    results.querySelector('[data-ui="details"]')?.focus({ preventScroll: true });
    if (details) results.querySelector(".ledger-heading")?.scrollIntoView({ block: "start" });
    return;
  }
  if (ui === "hide-results") {
    resultsOpen = false;
    update();
    board.querySelector('[data-ui="results"]')?.focus();
    return;
  }
  if (ui === "results") {
    resultsOpen = true;
    update();
    results.querySelector('[data-ui="next"]')?.focus();
    return;
  }
  if (ui === "replay") return void saveReplay();
  if (busy || retryAt || expired || introVisible() || awaitingOpen) return;
  if (ui === "next") return void move("next");
  if (autoplay) return;
  if (ui === "skip-self-options" && state.phase === "self") {
    clearMode();
    skippedOptionsStep = state.step;
    update();
    board.focus();
    return;
  }
  if (ui === "report") {
    clearMode();
    selectingReport = true;
    update();
    board.querySelector(".report-choice")?.focus();
    return;
  }
  if (button.dataset.action === undefined || state.current !== 0) return;
  const chosen = state.legal.find(action => action.id === Number(button.dataset.action));
  if (chosen && (chosen.kind === "report") === selectingReport) void move("action", chosen.id);
}

function refreshTileHighlight() {
  if (!preferences.highlightMatches) return;
  showHover(board, board.inert ? -1 : hoverTile >= 0 ? hoverTile : pinnedTile, !!state?.result);
}

function highlightFrom(target) {
  if (!preferences.highlightMatches) return;
  const value = Number(target?.closest(hoverTileSelector)?.dataset.tile ?? -1);
  if (value === hoverTile) return;
  hoverTile = value;
  refreshTileHighlight();
}

function schedulePointerFrame() {
  if (!pointerFrame) pointerFrame = requestAnimationFrame(renderPointerFrame);
}

function trackBoardPointer(event) {
  if (event.pointerType === "touch") return;
  pointer = { x: event.clientX, y: event.clientY };
  if (pointerTarget !== event.target) {
    pointerTarget = event.target;
    highlightFrom(pointerTarget);
  }
  if (preferences.hoverHints) schedulePointerFrame();
}

function leaveBoardPointer() {
  pointer = undefined;
  pointerTarget = null;
  highlightFrom(null);
  tableTooltip.hidden = true;
}

function renderPointerFrame() {
  pointerFrame = 0;
  if (!pointer || board.inert || gameSettings.open) return;
  if (!pointerTarget?.isConnected) {
    pointerTarget = document.elementFromPoint(pointer.x, pointer.y);
    if (!board.contains(pointerTarget)) return leaveBoardPointer();
    highlightFrom(pointerTarget);
  }
  const target = pointerTarget.closest("[data-tooltip], .tile[aria-label], .score-dial, .score-dial [aria-label], .action-tray button[aria-label]");
  const label = target?.dataset.tooltip ?? target?.getAttribute("aria-label");
  if (!preferences.hoverHints || !label) {
    tableTooltip.hidden = true;
    return;
  }
  if (tableTooltip.textContent !== label) {
    tableTooltip.textContent = label;
    tooltipSize = undefined;
  }
  if (tableTooltip.hidden) tableTooltip.hidden = false;
  tooltipSize ??= { width: tableTooltip.offsetWidth, height: tableTooltip.offsetHeight };
  const x = Math.max(8, Math.min(pointer.x + 14, innerWidth - tooltipSize.width - 8));
  const y = pointer.y + 16 + tooltipSize.height < innerHeight ? pointer.y + 16 : pointer.y - tooltipSize.height - 12;
  tableTooltip.style.transform = `translate(${x}px, ${y}px)`;
}

game.addEventListener("click", event => {
  const button = event.target.closest("button[data-ui],button[data-action]");
  if (button && !button.disabled && state) act(button);
});
board.addEventListener("click", event => {
  if (!preferences.highlightMatches || board.inert || busy || event.target.closest("button,.wait-tiles,.round-notice")) return;
  const tile = event.target.closest(tableTileSelector);
  const value = tile ? Number(tile.dataset.tile) : -1;
  pinnedTile = pinnedTile === value ? -1 : value;
  refreshTileHighlight();
});
for (const type of ["pointerover", "pointermove"]) board.addEventListener(type, trackBoardPointer);
board.addEventListener("pointerleave", leaveBoardPointer);
board.addEventListener("focusin", event => {
  if (event.target.matches(":focus-visible")) highlightFrom(event.target);
});
board.addEventListener("focusout", () => highlightFrom(pointerTarget));
startButton.addEventListener("click", startGame);

const settingsTabs = [...gameSettings.querySelectorAll('[role="tab"]')];
function selectSettingsTab(selected) {
  for (const tab of settingsTabs) {
    const active = tab === selected;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    byId(tab.getAttribute("aria-controls")).hidden = !active;
  }
  if (selected.id === "advanced-settings-button") void advancedRules.open();
}

settingsTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectSettingsTab(tab));
  tab.addEventListener("keydown", event => {
    const count = settingsTabs.length;
    const next = {
      ArrowUp: (index + count - 1) % count, ArrowDown: (index + 1) % count,
      Home: 0, End: count - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectSettingsTab(settingsTabs[next]);
    settingsTabs[next].focus();
  });
});

function openSettings() {
  tableTooltip.hidden = true;
  settingsMessage.textContent = "";
  byId("leave-button").hidden = !state;
  selectSettingsTab(settingsTabs[0]);
  syncFullscreen();
  gameSettings.showModal();
}
byId("settings-button").addEventListener("click", openSettings);
byId("home-settings-button").addEventListener("click", openSettings);
byId("settings-close").addEventListener("click", () => gameSettings.close());
gameSettings.addEventListener("click", event => {
  const choice = event.target.closest(".settings-switch span");
  if (!choice) return;
  event.preventDefault();
  const switchLabel = choice.parentElement;
  const input = switchLabel.previousElementSibling;
  const checked = choice === switchLabel.lastElementChild;
  if (input.disabled || input.checked === checked) return;
  input.focus();
  input.checked = checked;
  input.dispatchEvent(new Event("change", { bubbles: true }));
});
gameSettings.addEventListener("change", changePreference);
fullscreenSetting.addEventListener("change", changeFullscreen);
document.addEventListener("fullscreenchange", syncFullscreen);
fullscreenSetting.disabled = !document.fullscreenEnabled;
byId("home-fullscreen").hidden = !document.fullscreenEnabled;
byId("home-fullscreen").addEventListener("click", () => fullscreenSetting.click());
syncFullscreen();
for (const input of gameSettings.querySelectorAll("[data-preference]")) {
  const value = preferences[input.dataset.preference];
  if (input.type === "checkbox") input.checked = value;
  else input.value = value;
}
game.classList.toggle("simple-effects", preferences.simpleEffects);
home.classList.toggle("simple-effects", preferences.simpleEffects);
byId("leave-button").addEventListener("click", leaveGame);
byId("rules-button").addEventListener("click", () => rulesDialog.showModal());
byId("close-rules").addEventListener("click", () => rulesDialog.close());
new ResizeObserver(fitBoard).observe(tableStage);
window.addEventListener("resize", fitBoard);
window.visualViewport?.addEventListener("resize", fitBoard);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  fitBoard();
  if (state && !busy) update();
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || rulesDialog.open || gameSettings.open || !state) return;
  if (introVisible()) finishIntro();
  else if (selectingReport) act({ dataset: { ui: "skip-self-options" } });
  else if (resultsOpen) act({ dataset: { ui: "hide-results" } });
  else advisor.collapse();
});
setupLobby(home);

api("health").then(info => {
  startButton.querySelector("b").textContent = "开始游戏";
  startButton.disabled = false;
  byId("rule-version").textContent = info.version;
  if (info.models?.attack) {
    styles.attack = { label: "AI · 攻守", hint: "兼顾进张、净鸡收益和大牌放炮风险" };
    for (const select of home.querySelectorAll("[data-ai]")) select.add(new Option(styles.attack.label, "attack"));
    byId("advisor-model").add(new Option(info.models.attack, "attack"), 0);
  } else if (preferences.advisorModel === "attack") {
    preferences.advisorModel = "river";
  }
  if (info.models?.league) {
    styles.league = { label: "AI · 联赛", hint: "使用四人联赛训练的神经网络策略" };
    for (const select of home.querySelectorAll("[data-ai]")) select.add(new Option(styles.league.label, "league"));
    byId("advisor-model").add(new Option(info.models.league, "league"));
  } else if (preferences.advisorModel === "league") {
    preferences.advisorModel = "river";
  }
  updateAdvisor();
}).catch(() => {
  message("引擎加载失败，请检查网络后刷新网页。", true);
  startButton.querySelector("b").textContent = "加载失败";
});

window.addEventListener("beforeunload", event => {
  if (state && !state.result) {
    event.preventDefault();
    event.returnValue = true;
  }
});
