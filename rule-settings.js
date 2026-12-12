import { createRuleExample } from "./rule-examples.js";

const storageKey = "guiyang-mahjong-rule-options-v1";

function loadSaved() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey));
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {
    // The recommended rules still work when browser storage is unavailable.
  }
  return {};
}

export function ruleSettings(api) {
  const byId = id => document.getElementById(id);
  const form = byId("rule-settings-form");
  const fields = byId("rule-setting-fields");
  const status = byId("rule-settings-status");
  const file = byId("rule-options-file");
  let saved = loadSaved();
  let specification;
  let loading;
  const inputs = new Map();

  function fill(options) {
    for (const [key, { field, input }] of inputs) {
      const value = options[key] ?? field.default;
      if (field.type === "checkbox") input.checked = value;
      else input.value = value;
    }
  }

  function createField(field, section) {
    const label = document.createElement("label");
    const text = document.createElement("span");
    text.textContent = field.label;
    const input = document.createElement(field.type === "select" ? "select" : "input");
    input.name = field.key;
    if (field.type === "select") {
      for (const [value, name] of Object.entries(field.options)) input.add(new Option(name, value));
    } else {
      input.type = field.type;
      if (field.type === "number") {
        input.min = field.min;
        input.max = field.max;
        input.step = 1;
        input.required = true;
      }
    }
    input.addEventListener("invalid", () => { section.open = true; });
    label.append(text, input);
    inputs.set(field.key, { field, input });
    return label;
  }

  function build(groups) {
    for (const group of groups) {
      const section = document.createElement("details");
      const heading = document.createElement("summary");
      heading.textContent = group.label;
      section.append(heading);
      for (const field of group.fields) {
        const label = createField(field, section);
        let row = label;
        if (field.toggle) {
          row = document.createElement("div");
          const enabled = createField(field.toggle, section);
          enabled.firstElementChild.textContent = "启用";
          inputs.get(field.toggle.key).input.setAttribute("aria-label", field.toggle.label);
          row.classList.add("rule-pattern-controls");
          row.append(label, enabled);
        }
        row.classList.add("settings-row", "rule-setting-row");
        section.append(row);
        const example = createRuleExample(field.key);
        if (example) {
          for (const input of row.querySelectorAll("input, select")) {
            input.setAttribute("aria-describedby", example.firstElementChild.id);
          }
          section.append(example);
        }
      }
      fields.append(section);
    }
    if (fields.firstElementChild) fields.firstElementChild.open = true;
  }

  function changedOptions() {
    const options = {};
    for (const [key, { field, input }] of inputs) {
      const value = field.type === "checkbox" ? input.checked :
        field.type === "number" ? input.valueAsNumber : input.value;
      if (value !== field.default) options[key] = value;
    }
    return options;
  }

  function setControls(enabled) {
    for (const control of form.querySelectorAll("button, input, select")) control.disabled = !enabled;
  }

  async function validate(options) {
    const validated = await api("rules", { options });
    return validated.options;
  }

  async function open() {
    if (specification || loading) return;
    setControls(false);
    status.textContent = "正在读取规则…";
    try {
      loading = api("schema");
      specification = await loading;
      if (!inputs.size) build(specification.groups);
      fill(saved);
      if (Object.hasOwn(saved, "allow_seven_pairs") || Object.hasOwn(saved, "multi_dragon")) {
        saved = await validate(saved);
        fill(saved);
      }
      setControls(true);
      status.textContent = "";
    } catch (error) {
      loading = undefined;
      if (specification) setControls(true);
      status.textContent = error.message;
    }
  }
  byId("game-settings").addEventListener("close", () => {
    if (specification) fill(saved);
    status.textContent = "";
  });
  byId("reset-rule-options").addEventListener("click", () => {
    fill({});
    status.textContent = "已恢复推荐值。保存后用于下次开桌。";
  });
  byId("import-rule-options").addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const selected = file.files[0];
    file.value = "";
    if (!selected) return;
    try {
      if (selected.size > 16384) throw new Error("规则文件须小于 16 KB。");
      const preset = JSON.parse(await selected.text());
      if (preset?.format !== specification.format || preset?.ruleset !== specification.version) {
        throw new Error("规则文件的版本不匹配。");
      }
      fill(await validate(preset.options));
      status.textContent = "已载入文件。保存后用于下次开桌。";
    } catch (error) {
      status.textContent = "载入失败。 " + error.message;
    }
  });
  byId("export-rule-options").addEventListener("click", async () => {
    if (!form.reportValidity()) return;
    try {
      const options = await validate(changedOptions());
      const preset = { format: specification.format, ruleset: specification.version, options };
      const url = URL.createObjectURL(new Blob([JSON.stringify(preset, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "贵阳捉鸡麻将规则.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      status.textContent = "已导出规则。";
    } catch (error) {
      status.textContent = "导出失败。 " + error.message;
    }
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const options = changedOptions();
    setControls(false);
    try {
      saved = await validate(options);
      fill(saved);
      try {
        localStorage.setItem(storageKey, JSON.stringify(saved));
        status.textContent = "已保存。新桌将使用这套规则。";
      } catch {
        status.textContent = "浏览器无法持久保存。本页可继续使用，也可导出 JSON。";
      }
    } catch (error) {
      status.textContent = "保存失败。 " + error.message;
    } finally {
      setControls(true);
    }
  });
  return { open, options: () => saved };
}
