import { signed, windName, winText } from "./tiles.js";

const byId = id => document.getElementById(id);
const percent = n => (n * 100).toFixed(1) + "%";
const chickens = n => signed(Math.abs(n) < 0.005 ? "0.00" : n.toFixed(2));

export function decisionAdvisor(api, onModelChange) {
  const panel = byId("advisor-panel");
  const modelInput = byId("advisor-model");
  const sort = byId("advisor-sort");
  const summary = byId("advisor-summary");
  const value = byId("advisor-value");
  const details = byId("advisor-details");
  let scope, requested, rendered, prepared;
  let latest, shown, delta, dealer;

  function renderDetails() {
    if (!shown) return;
    const { actions, distribution, readiness, latency_ms, rounds, custom_rules } = shown;
    const attack = shown.model === "attack";
    if (shown.immediate_win) {
      details.innerHTML = '<p class="advisor-meta">已满足和牌条件，建议直接和牌。实际净鸡以本局结算为准。</p>';
      return;
    }
    const ordered = [...actions].sort((a, b) => b[sort.value] - a[sort.value]);
    const bestValue = actions.reduce((best, a) => a.value > best.value ? a : best);
    const tallest = Math.max(...distribution.map(([, probability]) => probability));
    const positive = distribution.reduce((sum, [net, p]) => sum + (net > 0 ? p : 0), 0);
    details.innerHTML = '<dl class="advisor-metrics"><div><dt>预计净鸡</dt><dd>' + chickens(shown.value) +
      '</dd></div><div><dt>较上次决策</dt><dd>' + (delta === undefined ? '—' : chickens(delta)) + '</dd></div></dl>' +
      '<p class="advisor-meta">' + rounds.toLocaleString("zh-CN") + ' 局训练样本 · ' + latency_ms.toFixed(1) + ' ms' +
      (custom_rules ? ' · 收益按推荐规则训练' : '') + ' · 模型估计</p>' +
      (attack ? '<p class="advisor-meta">权重表示推荐强度。风险综合放炮可能性与牌型分值，低风险仍可能放炮。</p>' : '') +
      '<p class="advisor-readiness"><b>对手听牌估计</b>' + readiness.map(item =>
        '<span>' + windName(item.seat, dealer) + ' ' + (item.reported ? '已报听' : percent(item.probability)) + '</span>'
      ).join("") + '</p><div class="advisor-table-scroll"><table><thead><tr><th scope="col">合法动作</th>' +
      (attack ? '<th scope="col">风险</th><th scope="col">权重</th>' : '<th scope="col">规则</th><th scope="col">模型</th>') +
      '<th scope="col">净鸡</th><th scope="col">相对</th></tr></thead><tbody>' +
      ordered.map(a => '<tr><th scope="row" class="advisor-action"><span>' + winText(a.label) + '</span>' +
        (a.id === actions[0].id ? '<small class="advisor-rank">推荐</small>' : '') +
        (a.id === bestValue.id && a.id !== actions[0].id ? '<small class="advisor-rank">最高收益</small>' : '') +
        (a.kind === "discard" || a.kind === "report" ? '<small>' + a.shanten + ' 向听 · ' + a.improvements + ' 张进张</small>' : '') +
        '</th><td>' + (attack ? a.risk_level ?? '—' : percent(a.rule_probability)) + '</td><td><span>' + percent(a.probability) +
        '</span><span aria-hidden="true" class="advisor-probability" style="--chance:' + a.probability + '"></span></td><td>' +
        chickens(a.value) + '</td><td>' + chickens(a.advantage) + '</td></tr>').join("") + '</tbody></table></div>' +
      '<h3>收益分布估计</h3><div class="advisor-chart" role="img" aria-label="净鸡数概率分布，正收益区间约 ' +
      percent(positive) + '">' + distribution.map(([net, p]) =>
        '<span class="' + (net < 0 ? 'advisor-loss' : '') + '" style="--height:' + (p / tallest * 100) +
        '%" title="约 ' + signed(Math.round(net * 10) / 10) + ' 鸡，' + percent(p) + '"></span>'
      ).join("") + '</div><div class="advisor-chart-axis" aria-hidden="true"><span>' +
      signed(Math.round(distribution[0][0])) + '</span><span>0</span><span>' +
      signed(Math.round(distribution.at(-1)[0])) + ' 鸡</span></div>';
  }

  function show(message, data = null) {
    shown = data;
    if (data) panel.dataset.model = data.model;
    else delete panel.dataset.model;
    if (data?.actions.length) {
      // The engine returns all legal actions in descending probability order.
      // Keep their original shares, even when the remaining choices are hidden.
      summary.replaceChildren(...data.actions.slice(0, 3).map(action => {
        const row = document.createElement("span");
        row.className = "advisor-choice";
        const label = document.createElement("span");
        label.textContent = winText(action.label);
        const chance = document.createElement("span");
        chance.textContent = percent(action.probability);
        row.append(label, chance);
        return row;
      }));
    } else {
      summary.textContent = message;
    }
    value.textContent = data && !data.immediate_win ? chickens(data.value) + ' 鸡' : '';
    if (!data) details.textContent = message;
    else if (panel.open) renderDetails();
  }

  function update({ enabled, autoplay, opening, resultsOpen, ready, state, key, model }) {
    panel.hidden = !enabled || opening || resultsOpen || !state || Boolean(state.result);
    modelInput.value = model;
    const weight = sort.querySelector('option[value="probability"]');
    const title = model === "attack" ? "推荐权重" : "模型概率";
    if (weight.textContent !== title) weight.textContent = title;
    const needed = enabled || autoplay;
    const nextScope = state && needed ? `${key}/${state.number}/${model}` : undefined;
    const id = nextScope && `${nextScope}/${state.step}`;
    if (prepared?.id !== id) prepared = undefined;
    if (scope !== nextScope) {
      scope = nextScope;
      requested = rendered = latest = undefined;
    }
    const decision = needed && state && !state.result && state.current === 0 && state.legal.length &&
      !(state.legal.length === 1 && state.legal[0].kind === "pass");
    const analyze = () => api("analyze", { key, number: state.number, step: state.step, model });
    // Keep the first hint private until the player opens the hand. Never block
    // the worker's action queue with a speculative league model download.
    if (opening && decision && !prepared && (model !== "league" || state.styles.includes("league"))) {
      const promise = analyze();
      prepared = { id, promise };
      promise.catch(() => {
        if (prepared?.promise === promise) prepared = undefined;
      });
    }
    if (opening || resultsOpen || !ready || !decision) {
      requested = undefined;
      const waiting = autoplay && state?.current !== 0 ? "托管中 · 等待对手" : "等待你操作";
      if (rendered !== waiting) {
        rendered = waiting;
        show(waiting);
      }
      return;
    }
    dealer = state.dealer;
    if (requested?.id === id) return requested.analysis;
    const ticket = { id };
    requested = ticket;
    rendered = id;
    show("正在分析…");
    ticket.analysis = prepared?.promise ?? analyze();
    prepared = undefined;
    ticket.analysis.then(data => {
      if (ticket !== requested || data.step !== state.step || data.number !== state.number) return;
      delta = latest && latest.step !== data.step ? data.value - latest.value : undefined;
      latest = data;
      show("", data);
    }).catch(error => {
      if (ticket !== requested) return;
      requested = undefined;
      show(error.status === 409 ? "局面已更新" : "AI 分析暂时不可用");
    });
    return ticket.analysis;
  }

  panel.addEventListener("toggle", () => {
    if (panel.open && shown && !details.childElementCount) renderDetails();
  });
  modelInput.addEventListener("change", () => onModelChange(modelInput.value));
  sort.addEventListener("change", renderDetails);
  return { update, collapse: () => { panel.open = false; } };
}
