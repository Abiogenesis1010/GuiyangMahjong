import { avatar, seats, styleDefaults, styles } from "./tiles.js";

const byId = id => document.getElementById(id);

function buildSeats() {
  byId("lobby-seats").innerHTML = seats.map((seat, index) => {
    const options = Object.entries(styles).map(([id, style]) =>
      '<option value="' + id + '"' + (styleDefaults[index - 1] === id ? " selected" : "") + '>' +
      style.label + '</option>'
    ).join("");
    return '<div class="lobby-seat"><div class="lobby-photo">' + avatar(index) +
      '</div><div class="lobby-person"><b>' + seat.name + '</b><small id="style-help-' +
      index + '">' + (index ? styles[styleDefaults[index - 1]].hint : "真人玩家 · 固定下方") + '</small></div>' +
      (index ? '<label class="style-select"><span class="visually-hidden">' + seat.name + ' AI 策略</span><select data-ai="' +
        index + '" aria-describedby="style-help-' + index + '">' + options + '</select></label>' :
        '<span class="personal-seat">本家</span>') + '</div>';
  }).join("");
  byId("lobby-seats").addEventListener("change", event => {
    if (event.target.matches("select[data-ai]")) {
      byId("style-help-" + event.target.dataset.ai).textContent = styles[event.target.value].hint;
    }
  });
}

function setupGallery(gallery) {
  const scenes = [...gallery.querySelectorAll(".scenes img")];
  const [previous, next] = gallery.querySelectorAll("button");
  let current = 0;
  function change(step) {
    scenes[current].hidden = true;
    current = (current + step + scenes.length) % scenes.length;
    scenes[current].hidden = false;
    gallery.style.setProperty("--slide", current);
    gallery.querySelector(".slide-number").textContent = String(current + 1).padStart(2, "0");
  }
  previous.addEventListener("click", () => change(-1));
  next.addEventListener("click", () => change(1));
  gallery.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft") change(-1);
    if (event.key === "ArrowRight") change(1);
  });

  const frame = gallery.querySelector(".scenes");
  let start;
  frame.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    start = event;
    frame.setPointerCapture(event.pointerId);
  });
  frame.addEventListener("pointerup", event => {
    if (start?.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.clientX;
    const dy = event.clientY - start.clientY;
    if (Math.abs(dx) > Math.max(45, Math.abs(dy))) change(dx < 0 ? 1 : -1);
  });
  frame.addEventListener("lostpointercapture", () => { start = null; });
}

export function setupLobby(home) {
  buildSeats();
  setupGallery(byId("overview"));
  const menu = home.querySelector(".lobby-tabs");
  const tabs = [...menu.querySelectorAll('[role="tab"]')];
  const narrow = matchMedia("(max-width: 760px)");
  const orient = () => menu.setAttribute("aria-orientation", narrow.matches ? "horizontal" : "vertical");
  narrow.addEventListener("change", orient);
  orient();
  function select(active) {
    for (const tab of tabs) {
      const selected = tab === active;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      byId(tab.getAttribute("aria-controls")).hidden = !selected;
    }
  }
  for (const tab of tabs) tab.addEventListener("click", () => select(tab));
  menu.addEventListener("keydown", event => {
    const i = tabs.indexOf(event.target);
    const index = {
      ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1,
      Home: 0, End: tabs.length - 1,
    }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    const target = tabs[(index + tabs.length) % tabs.length];
    select(target);
    target.focus();
  });
  byId("brand").addEventListener("click", () => select(tabs[0]));
  home.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.target.matches("select")) {
      select(tabs[0]);
      tabs[0].focus();
    }
  });
  byId("reset-points").addEventListener("click", () => {
    for (const input of byId("points").querySelectorAll("input")) input.value = input.defaultValue;
  });
}
