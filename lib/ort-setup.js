// ONNX 추론 엔진 준비. 휴대폰 메모리를 아끼도록 세션을 하나씩 차례로 만들고, 쓰지 않는 출력은 복사하지 않는다.
import * as ort from './ort.wasm.min.mjs';
import { STORE, MT_BASE, MT_DATA, NE_BASE, NE_DATA } from '../models.js';

ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, self.navigator.hardwareConcurrency || 2) : 1;

export async function stored(url) {
  const r = await (await caches.open(STORE)).match(url);
  if (!r) throw new Error('저장된 모델 파일이 없어요. 모델을 다시 내려받아 주세요.');
  return r;
}
function contains(u8, text) {
  const n = new TextEncoder().encode(text);
  next: for (let i = u8.indexOf(n[0]); i >= 0; i = u8.indexOf(n[0], i + 1)) {
    for (let j = 1; j < n.length; j++) if (u8[i + j] !== n[j]) continue next;
    return true;
  }
  return false;
}
// 가중치를 떼어 둔 파일 이름 → 나누어 저장한 조각들의 주소
const DATA = {};
for (const [base, set] of [[MT_BASE, MT_DATA], [NE_BASE, NE_DATA]]) for (const k in set) DATA[k] = set[k].map((f) => base + f);
let chain = Promise.resolve();
export function createSession(buf, opt = {}) {
  const p = chain.then(async () => {
    const o = { ...opt, executionProviders: ['wasm'], enableCpuMemArena: false, enableMemPattern: false,
      extra: { session: { disable_prepacking: '1' } } };
    const name = Object.keys(DATA).find((d) => contains(buf, d));
    if (name) o.externalData = [{ path: name, data: new Blob(await Promise.all(DATA[name].map(async (u) => (await stored(u)).blob()))) }];
    const s = await ort.InferenceSession.create(buf, o), run = s.run.bind(s);
    // 앱에서 쓰지 않는 출력(attention, Whisper에서만 400MB가 넘음)은 만들지 않는다.
    // 두 번째 단계부터 인코더 쪽 present 값은 그대로이므로, 다시 꺼내지 않고 넣었던 것을 돌려준다.
    const need = s.outputNames.filter((x) => !/attentions/.test(x)), enc = need.filter((x) => /^present\..*\.encoder\./.test(x)), rest = need.filter((x) => !enc.includes(x));
    s.run = async (feeds) => {
      if (!enc.length || !feeds.use_cache_branch?.data[0]) return run(feeds, need);
      const out = { ...(await run(feeds, rest)) };
      for (const k of enc) out[k] = feeds[k.replace('present', 'past_key_values')];
      return out;
    };
    return s;
  });
  chain = p.catch(() => {});
  return p;
}
globalThis[Symbol.for('onnxruntime')] = { ...ort, InferenceSession: { create: createSession } };
export { ort };
