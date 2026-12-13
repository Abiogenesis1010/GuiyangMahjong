const engine = new Worker(new URL("./worker.js?v=1.3", import.meta.url), {type: "module"});
let sequence = 0, failed = false;
const calls = new Map();
engine.onmessage = ({data: {id, value, error, status}}) => {
  const {resolve, reject} = calls.get(id);
  calls.delete(id);
  if (error) reject(Object.assign(new Error(error), {status}));
  else resolve(value);
};
engine.onerror = () => {
  failed = true;
  for (const {reject} of calls.values()) reject(new Error("浏览器引擎已停止，请刷新重试。"));
  calls.clear();
};
export function api(path, data = {}) {
  return new Promise((resolve, reject) => {
    if (failed) return reject(new Error("请刷新页面重试。"));
    const id = ++sequence;
    calls.set(id, {resolve, reject});
    engine.postMessage({id, path, data});
  });
}
