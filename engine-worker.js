// 오프라인 엔진: 번역(NLLB)과 음성 인식(네팔어 IndicConformer, 한국어·영어 Whisper)을 한 작업자에서 돌린다.
// 작업자를 나누면 껐던 쪽의 메모리가 2~3초 뒤에야 돌아와 두 배로 겹친다. 하나로 합쳐 같은 메모리를 돌려 쓴다.
import { ort, createSession, stored } from './lib/ort-setup.js';
import { MT_NAME, WH_NAME, NE_BASE } from './models.js';

let lib = null;
async function transformers(remote) {
  lib ||= await import('./lib/transformers.min.js'); // 추론 엔진을 먼저 준비한 뒤 불러와야 한다
  const { env } = lib; env.allowLocalModels = false; env.useBrowserCache = true;
  if (remote) { env.remoteHost = 'https://huggingface.co/'; env.remotePathTemplate = '{model}/resolve/{revision}/'; }
  else { env.remoteHost = new URL('./', self.location).href; env.remotePathTemplate = 'models/{model}/'; }
  return lib.pipeline;
}

/* ---- 번역 ---- */
let mt = null;
async function translate(text, src, tgt) {
  mt ||= await (await transformers(false))('translation', MT_NAME, { dtype: 'q8', device: 'auto' });
  self.postMessage({ type: 'ready' });
  return (await mt(text, { src_lang: src, tgt_lang: tgt, max_new_tokens: 200 }))[0].translation_text;
}

/* ---- 한국어·영어 음성 인식(Whisper) ---- */
async function runWhisper(audio, language) {
  const p = await (await transformers(true))('automatic-speech-recognition', WH_NAME, { dtype: 'q8', device: 'auto' });
  try { return (await p(audio, { language, task: 'transcribe', chunk_length_s: 30 })).text || ''; }
  finally { await p.dispose(); } // 다 들으면 바로 내려 번역이 쓸 자리를 남긴다
}

/* ---- 네팔어 음성 인식(IndicConformer) ---- */
const N = 512, HOP = 160, WIN = 400, MEL = 80, BINS = N / 2 + 1;
const hz2mel = (f) => (f < 1000 ? f * 3 / 200 : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27));
const mel2hz = (m) => (m < 15 ? m * 200 / 3 : 1000 * Math.exp((m - 15) * Math.log(6.4) / 27));
function filters() {
  const top = hz2mel(8000), p = Array.from({ length: MEL + 2 }, (_, i) => mel2hz(top * i / (MEL + 1)));
  return Array.from({ length: MEL }, (_, m) => {
    const [a, b, c] = [p[m], p[m + 1], p[m + 2]], w = [];
    for (let k = 0; k < BINS; k++) { const f = k * 16000 / N, v = Math.min((f - a) / (b - a), (c - f) / (c - b)); if (v > 0) w.push([k, v * 2 / (c - a)]); }
    return w;
  });
}
function fft(re, im) {
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= N; len <<= 1) {
    const h = len >> 1, ang = -2 * Math.PI / len;
    for (let k = 0; k < h; k++) {
      const c = Math.cos(ang * k), s = Math.sin(ang * k);
      for (let i = k; i < N; i += len) { const j = i + h, xr = re[j] * c - im[j] * s, xi = re[j] * s + im[j] * c; re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi; }
    }
  }
}
function features(x) {
  const T = 1 + Math.floor(x.length / HOP), F = filters(), out = new Float32Array(MEL * T), off = (N - WIN) / 2;
  const win = Float64Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WIN - 1)));
  const re = new Float64Array(N), im = new Float64Array(N), pw = new Float64Array(BINS);
  const at = (i) => (i < 0 || i >= x.length ? 0 : i === 0 ? x[0] : x[i] - 0.97 * x[i - 1]);
  for (let t = 0; t < T; t++) {
    re.fill(0); im.fill(0);
    for (let i = 0; i < WIN; i++) re[off + i] = at(t * HOP - N / 2 + off + i) * win[i];
    fft(re, im);
    for (let k = 0; k < BINS; k++) pw[k] = re[k] * re[k] + im[k] * im[k];
    for (let m = 0; m < MEL; m++) { let s = 0; for (const [k, v] of F[m]) s += pw[k] * v; out[m * T + t] = Math.log(s + 2 ** -24); }
  }
  for (let m = 0; m < MEL; m++) { // 대역마다 평균 0, 표준편차 1
    let a = 0, v = 0; for (let t = 0; t < T; t++) a += out[m * T + t]; a /= T;
    for (let t = 0; t < T; t++) v += (out[m * T + t] - a) ** 2; const sd = Math.sqrt(v / Math.max(1, T - 1)) + 1e-5;
    for (let t = 0; t < T; t++) out[m * T + t] = (out[m * T + t] - a) / sd;
  }
  return { data: out, T };
}
async function runNepali(audio) {
  const vocab = []; for (const l of (await (await stored(NE_BASE + 'vocab.txt')).text()).split('\n')) { const i = l.lastIndexOf(' '); if (i > 0) vocab[+l.slice(i + 1)] = l.slice(0, i); }
  const s = await createSession(new Uint8Array(await (await stored(NE_BASE + 'model.onnx')).arrayBuffer()));
  try {
    const { data, T } = features(audio), blank = vocab.length - 1;
    const r = await s.run({ audio_signal: new ort.Tensor('float32', data, [1, MEL, T]), length: new ort.Tensor('int64', [BigInt(T)], [1]) });
    const p = r[s.outputNames[0]], [, steps, V] = p.dims; let prev = blank, out = '';
    for (let t = 0; t < steps; t++) { let b = 0; for (let k = 1; k < V; k++) if (p.data[t * V + k] > p.data[t * V + b]) b = k; if (b !== prev && b !== blank && b !== 0) out += vocab[b]; prev = b; }
    return out.replace(/▁/g, ' ');
  } finally { await s.release(); }
}

/* ---- 요청은 하나씩 차례로 처리한다 ---- */
let queue = Promise.resolve();
self.onmessage = (e) => {
  const { type, id, text, src, tgt, audio, lang, tight } = e.data;
  queue = queue.then(async () => {
    try {
      if (type === 'asr' && tight && mt) { const m = mt; mt = null; await m.dispose(); } // 메모리가 적은 휴대폰: 듣는 동안 번역 모델을 내려 둔다
      const out = type === 'asr' ? (lang === 'nepali' ? await runNepali(audio) : await runWhisper(audio, lang)) : await translate(text, src, tgt);
      self.postMessage({ type: 'result', id, text: out.trim() });
    } catch (err) { self.postMessage({ type: 'error', id, message: String(err && err.message || err) }); }
  });
};
