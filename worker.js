// Queue calls so a delayed neural inference cannot race the next turn.
let model, runtime;
async function loadLeague() {
  runtime = await import("./vendor/ort.wasm.min.mjs");
  runtime.env.wasm.numThreads = 1;
  runtime.env.wasm.wasmPaths = new URL("./vendor/", location.href).href;
  return runtime.InferenceSession.create(new URL("league.onnx", location.href).href,
    {executionProviders: ["wasm"]});
}
self.prepareLeague = async () => {
  model ??= loadLeague();
  try { await model; } catch (error) { model = null; throw error; }
};
self.predictLeague = async payload => {
  await self.prepareLeague();
  const session = await model;
  const [tiles, globalState, melds, history, legal] = JSON.parse(payload);
  const matrix = (rows, integer = false) => new runtime.Tensor(integer ? "int64" : "float32",
    integer ? BigInt64Array.from(rows.flat(), BigInt) : new Float32Array(rows.flat()),
    [1, rows.length, rows[0].length]);
  const output = await session.run({
    tiles: matrix(tiles), melds: matrix(melds, true), history: matrix(history, true),
    global_state: new runtime.Tensor("float32", new Float32Array(globalState), [1, globalState.length]),
    legal: new runtime.Tensor("bool", new Uint8Array(legal), [1, legal.length])
  });
  return JSON.stringify(session.outputNames.map(name => Array.from(output[name].data)));
};

// The CPU build uses NumPy. Run the same dense layers in the existing worker
// so the browser can use the bundled parameters without another WASM runtime.
const attackNets = new Map();
self.registerAttackNetwork = (key, json) => {
  const {mean, std, layers} = JSON.parse(json);
  attackNets.set(key, {mean, std, layers: layers.map(({w, b}) => ({
    weights: Float32Array.from(w.flat()), bias: Float32Array.from(b)
  }))});
};
self.predictAttack = (key, payload) => {
  const {mean, std, layers} = attackNets.get(key);
  return JSON.stringify(JSON.parse(payload).map(row => {
    let x = Float32Array.from(row, (v, i) => Math.max(-6, Math.min(6, (v - mean[i]) / std[i])));
    for (const [index, {weights, bias}] of layers.entries()) {
      const y = new Float32Array(bias.length);
      for (let i = 0, k = 0; i < y.length; i++) {
        let total = bias[i];
        for (let j = 0; j < x.length; j++) total += weights[k++] * x[j];
        y[i] = index === layers.length - 1 ? total : Math.max(0, total);
      }
      x = y;
    }
    const max = Math.max(...x);
    const mass = Array.from(x, v => Math.exp(v - max));
    const sum = mass.reduce((a, b) => a + b, 0);
    return mass.map(v => v / sum);
  }));
};

async function initialize() {
  const {loadPyodide} = await import("./vendor/pyodide.mjs");
  const [py, archive] = await Promise.all([
    loadPyodide({indexURL: new URL("./vendor/", location.href).href}),
    fetch("./engine.zip?v=1.3").then(response => {
      if (!response.ok) throw Error("无法下载游戏引擎");
      return response.arrayBuffer();
    })
  ]);
  py.unpackArchive(archive, "zip");
  return py.runPython("from bridge import request\nrequest");
}
let ready, queue = Promise.resolve();
self.onmessage = ({data: {id, path, data}}) => {
  queue = queue.then(async () => {
    try {
      ready ??= initialize();
      const request = await ready;
      const result = JSON.parse(await request(path, JSON.stringify(data)));
      postMessage({id, ...result});
    } catch (cause) {
      console.error(cause);
      postMessage({id, status: 500, error: path === "health" ?
        "引擎加载失败，请刷新网页重试。" : "运算失败，请检查网络或换用其他 AI。"});
    }
  });
};
