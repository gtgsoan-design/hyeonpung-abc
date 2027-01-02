import { STORE, MT_BASE, MT_FILES, MT_MB, WH_BASE, WH_FILES, WH_MB, NE_BASE, NE_FILES, NE_MB, OLD_PREFIX } from './models.js';
import { initTransit } from './transit.js';
import { initKtm } from './ktm.js';
import { CATEGORIES, ANSWERS, NUMBERS, TRIP_CARD, FX } from './phrases.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ALL = CATEGORIES.flatMap((c) => c.items.filter((it) => !it.sep).map((it) => ({ ...it, cat: c.id })));

function toast(msg, warn) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on'); t.classList.toggle('warn', !!warn);
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), warn ? 3800 : 2200);
}
// 인터넷이 있어야만 되는 기능을 오프라인에서 누르면 바로 알려 준다
function onlineOnly(extra) { toast('📵 이 기능은 온라인에서만 가능합니다' + (extra ? '\n' + extra : ''), true); }

/* ---------- 탭 ---------- */
document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => go({ tab: b.dataset.v })));

/* ---------- 온라인 표시 ---------- */
function net() { $('#net').textContent = navigator.onLine ? '온라인' : '오프라인'; $('#net').classList.toggle('off', !navigator.onLine); }
addEventListener('online', net); addEventListener('offline', () => { net(); toast('📵 오프라인이에요. 회화집·대답 카드·숫자' + (mcached && asrCached ? '·번역·음성 대화는' : '는') + ' 그대로 쓸 수 있어요.', true); }); net();

/* ---------- 즐겨찾기 ---------- */
const favs = new Set(JSON.parse(localStorage.getItem('favs') || '[]'));
const saveFavs = () => localStorage.setItem('favs', JSON.stringify([...favs]));

/* ---------- 음성 ---------- */
// lang: 'ne' | 'ko' | 'en'
function pickVoice(lang) {
  if (!('speechSynthesis' in window)) return {};
  const vs = speechSynthesis.getVoices();
  let v = vs.find((x) => x.lang.toLowerCase().startsWith(lang));
  if (!v && lang === 'ne') { v = vs.find((x) => /^hi/i.test(x.lang)); if (v) return { v, note: '네팔어 음성이 없어 힌디어 음성으로 읽습니다(발음이 다를 수 있음)' }; }
  return { v };
}
if ('speechSynthesis' in window) { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); }
function say(text, lang = 'ne', quiet = false) {
  const { v, note } = pickVoice(lang);
  if (!v) { if (!quiet) toast(lang === 'ne' ? '이 휴대폰에는 네팔어 음성이 없어요. 화면을 보여 주세요.' : '이 휴대폰에는 이 언어 음성이 없어요.'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = lang === 'ko' ? 1 : 0.85;
  speechSynthesis.speak(u);
  if (note && !quiet) toast(note);
}

/* ---------- 크게 보여주기 ---------- */
function show(p) {
  const main = p.en && !p.ne ? p.en : p.ne, lang = p.en && !p.ne ? 'en' : (p.lang || 'ne');
  $('#s-ne').textContent = main; $('#s-pr').textContent = p.pr || ''; $('#s-ko').textContent = p.ko || '';
  $('#s-ne').classList.toggle('latin', lang === 'en');
  $('#s-say').onclick = () => say(main, lang);
  $('#show').classList.add('on');
  cur.show = true; history.pushState({ ...cur }, ''); // 뒤로 가기로 닫히게
}
$('#s-close').onclick = () => history.back();

/* ---------- 회화집 ---------- */
let cat = 'emergency';
function renderCats() {
  const chips = [{ id: 'fav', icon: '★', title: '즐겨찾기' }, ...CATEGORIES];
  $('#cats').innerHTML = chips.map((c) =>
    `<button class="chip ${c.urgent ? 'urgent' : ''} ${c.id === cat ? 'on' : ''}" data-c="${c.id}"><span class="ci" aria-hidden="true">${esc(c.icon)}</span>${esc(c.title)}</button>`).join('');
  $('#cats').querySelectorAll('.chip').forEach((b) => b.onclick = () => {
    cat = b.dataset.c; $('#q').value = ''; renderCats(); renderList();
    $('#cats .chip.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
    const m = $('main'); if (m.scrollTop > 0) m.scrollTo({ top: 0, behavior: 'smooth' });
  });
}
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.8l2.75 5.7 6.25.85-4.55 4.37 1.12 6.2L12 16.9l-5.57 3.02 1.12-6.2L3 9.35l6.25-.85Z"/></svg>';
function phraseHTML(p) {
  if (p.sep) return `<h2>${esc(p.sep)}</h2>`;
  if (p.q) {
    return `<div class="qhead"><span class="qtag">심사관</span><div><div class="en">${esc(p.en)}</div><div class="pr">${esc(p.ko)}</div></div></div>`;
  }
  if (p.en && !p.ne) {
    return `<div class="phrase ${p.a ? 'reply' : ''}" data-ko="${esc(p.ko)}">
    <div class="t">${p.a ? '<div class="atag">↳ 이렇게 대답하세요</div>' : ''}<div class="en">${esc(p.en)}</div><div class="pr">${esc(p.pr || '')}</div><div class="ko2">${esc(p.ko)}</div></div>
    <button class="star ${favs.has(p.ko) ? 'on' : ''}" aria-label="즐겨찾기" aria-pressed="${favs.has(p.ko)}">${STAR}</button></div>`;
  }
  return `<div class="phrase" data-ko="${esc(p.ko)}">
    <div class="t"><div class="ko">${esc(p.ko)}</div><div class="ne" lang="ne">${esc(p.ne)}</div><div class="pr">${esc(p.pr)}</div></div>
    <button class="star ${favs.has(p.ko) ? 'on' : ''}" aria-label="즐겨찾기" aria-pressed="${favs.has(p.ko)}">${STAR}</button></div>`;
}
function bindPhrases(root, items) {
  root.querySelectorAll('.phrase').forEach((el) => {
    const p = items.find((x) => x.ko === el.dataset.ko);
    el.onclick = () => show(p);
    el.querySelector('.star').onclick = (e) => {
      e.stopPropagation();
      favs.has(p.ko) ? favs.delete(p.ko) : favs.add(p.ko); saveFavs();
      const st = e.currentTarget; st.classList.toggle('on', favs.has(p.ko)); st.setAttribute('aria-pressed', favs.has(p.ko));
      st.classList.remove('pop'); void st.offsetWidth; if (favs.has(p.ko)) st.classList.add('pop');
      if (cat === 'fav' && !$('#q').value) renderList();
    };
  });
}
function renderList() {
  const q = $('#q').value.trim();
  let items, title;
  if (q) {
    items = ALL.filter((p) => [p.ko, p.ne, p.pr, p.en].some((t) => t && t.toLowerCase().includes(q.toLowerCase())));
    title = `"${q}" 검색 결과 ${items.length}개`;
  } else if (cat === 'fav') {
    items = ALL.filter((p) => favs.has(p.ko)); title = '즐겨찾기';
  } else {
    const c = CATEGORIES.find((x) => x.id === cat); items = c.items.map((it) => ({ ...it, cat: c.id })); title = c.title;
    if (c.id === 'immigration') title = '심사관 질문과 대답';
  }
  const c = !q && CATEGORIES.find((x) => x.id === cat);
  $('#list').innerHTML = (c && c.id === 'immigration' ? `<button class="btn wide cardbtn" id="opencard">🛂 입국심사 정보 카드 (심사관에게 보여 주기)</button>` : '') +
    (c && c.note ? `<div class="catnote">${esc(c.note)}</div>` : '') +
    `<div class="lhead"><h2>${esc(title)}</h2><span>${q ? '' : items.filter((x) => !x.q && !x.sep).length + '개 · '}누르면 크게 보여요</span></div>` +
    (items.length ? items.map(phraseHTML).join('') :
      `<div class="empty">${cat === 'fav' && !q ? '★를 눌러 자주 쓸 문장을 모아 두세요' : '찾는 문장이 없어요. 번역 탭에서 직접 번역해 보세요.'}</div>`);
  bindPhrases($('#list'), items);
  $('#opencard')?.addEventListener('click', openCard);
}
$('#q').addEventListener('input', renderList);
document.querySelectorAll('#quick button').forEach((b) => b.onclick = () => { $('#q').value = b.textContent; renderList(); });
renderCats(); renderList();

/* ---------- 대답 카드 ---------- */
$('#answers').innerHTML = ANSWERS.map((a, i) =>
  `<div class="answer" data-i="${i}"><div class="ne">${esc(a.ne)}</div><div class="ko">${esc(a.ko)}</div></div>`).join('');
$('#answers').querySelectorAll('.answer').forEach((el) => el.onclick = () => show(ANSWERS[+el.dataset.i]));

/* ---------- 환율 ---------- */
let fx = JSON.parse(localStorage.getItem('fx') || 'null') || FX;
if (fx.date < FX.date) fx = FX;
let fxDir = 'npr'; // 입력하는 돈: npr(루피) | krw(원)
const won = (n) => Math.round(n).toLocaleString('ko-KR') + '원';
const rs = (n) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString('en-IN') + ' 루피';
const usd = (n) => '$' + (Math.round(n * 100) / 100).toLocaleString('en-US');
function renderFx() {
  $('#fxdate').textContent = `${fx.date} 기준 · 1루피 = ${fx.krwPerNpr.toFixed(2)}원 · 1달러 = ${Math.round(fx.krwPerUsd).toLocaleString()}원 = ${fx.nprPerUsd.toFixed(1)}루피`;
  $('#fxunit').textContent = fxDir === 'npr' ? '루피 (रु)' : '원';
  $('#fxswap').textContent = fxDir === 'npr' ? '⇄ 원으로 입력하기' : '⇄ 루피로 입력하기';
  const v = Number($('#fxin').value.replace(/[^\d.]/g, '')) || 0;
  if (!v) { $('#fxout').innerHTML = '<span class="small">금액을 넣으면 바로 계산합니다</span>'; }
  else if (fxDir === 'npr') $('#fxout').innerHTML = `<b>${won(v * fx.krwPerNpr)}</b><span class="small">${usd(v * fx.usdPerNpr)}</span>`;
  else $('#fxout').innerHTML = `<b>${rs(v / fx.krwPerNpr)}</b><span class="small">${usd(v / fx.krwPerUsd)}</span>`;
  $('#fxtable').innerHTML = [100, 500, 1000, 2000, 5000, 10000].map((n) => `<div><b>${n.toLocaleString('en-IN')}루피</b>${won(n * fx.krwPerNpr)}</div>`).join('');
}
$('#fxin').addEventListener('input', (e) => { const v = e.target.value.replace(/[^\d]/g, ''); e.target.value = v ? Number(v).toLocaleString('en-US') : ''; renderFx(); });
$('#fxswap').onclick = () => { fxDir = fxDir === 'npr' ? 'krw' : 'npr'; $('#fxin').value = ''; renderFx(); };
$('#fxnew').onclick = async () => {
  if (!navigator.onLine) { onlineOnly('지금은 저장된 환율로 계산합니다.'); return; }
  const urls = ['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/npr.json',
    'https://latest.currency-api.pages.dev/v1/currencies/npr.json'];
  for (const u of urls) {
    try {
      const j = await (await fetch(u)).json();
      if (!j.npr?.krw || !j.npr?.usd) continue;
      fx = { date: j.date, krwPerNpr: j.npr.krw, usdPerNpr: j.npr.usd, krwPerUsd: j.npr.krw / j.npr.usd, nprPerUsd: 1 / j.npr.usd };
      localStorage.setItem('fx', JSON.stringify(fx)); renderFx(); toast(`${fx.date} 환율로 바꿨어요`); return;
    } catch {}
  }
  toast('환율을 받아 오지 못했어요. 저장된 환율을 그대로 씁니다.');
};
renderFx();

/* ---------- 입국심사 정보 카드 ---------- */
const cardVals = JSON.parse(localStorage.getItem('tripcard') || '{}');
const cardVal = (f) => (cardVals[f.k] ?? f.v);
function renderCard(edit) {
  $('#c-body').innerHTML = TRIP_CARD.map((f) => edit
    ? `<label class="cf"><span>${esc(f.label)} · ${esc(f.ko)}</span><textarea data-k="${f.k}" rows="2" placeholder="${esc(f.ph || '')}">${esc(cardVal(f))}</textarea>${f.note ? `<em>${esc(f.note)}</em>` : ''}</label>`
    : (cardVal(f) ? `<div class="cr"><span>${esc(f.label)}</span><b>${esc(cardVal(f))}</b></div>` : '')).join('');
  $('#c-edit').textContent = edit ? '저장' : '✎ 고치기';
  $('#c-edit').onclick = () => {
    if (edit) { document.querySelectorAll('#c-body textarea').forEach((t) => { cardVals[t.dataset.k] = t.value.trim(); }); localStorage.setItem('tripcard', JSON.stringify(cardVals)); toast('이 휴대폰에 저장했어요'); }
    renderCard(!edit);
  };
  const empty = TRIP_CARD.filter((f) => !cardVal(f)).map((f) => f.ko);
  $('#c-warn').textContent = !edit && empty.length ? `아직 비어 있는 칸: ${empty.join(', ')} → ✎ 고치기에서 채워 주세요` : '';
}
function openCard() {
  renderCard(false); $('#card').classList.add('on');
  cur.show = true; history.pushState({ ...cur }, '');
}
$('#c-close').onclick = () => history.back();

/* ---------- 숫자 ---------- */
const DEV = '०१२३४५६७८९';
const toDev = (s) => s.replace(/\d/g, (d) => DEV[d]);
$('#numgrid').innerHTML = NUMBERS.map(([d, a, w, p]) => `<div><b>${d}</b>${a} · ${w}<br><span class="small">${p}</span></div>`).join('');
$('#num').addEventListener('input', (e) => {
  const v = e.target.value.replace(/[^\d]/g, '');
  e.target.value = v ? Number(v).toLocaleString('en-US') : '';
  $('#dev').textContent = v ? toDev(Number(v).toLocaleString('en-IN')) : '—';
  $('#numko').textContent = v ? `${Number(v).toLocaleString('ko-KR')} 루피 = रु ${toDev(Number(v).toLocaleString('en-IN'))}` : '네팔 숫자로 바꿔 보여 줍니다';
});

/* ---------- 번역(혼합형) ---------- */
const DIRS = [
  { id: 'ko-ne', label: '한국어 → 네팔어', src: 'kor_Hang', tgt: 'npi_Deva', from: 'ko', to: 'ne', ph: '번역할 한국어 문장' },
  { id: 'ne-ko', label: '네팔어 → 한국어', src: 'npi_Deva', tgt: 'kor_Hang', from: 'ne', to: 'ko', ph: 'नेपाली वाक्य लेख्नुहोस्' },
  { id: 'en-ko', label: '영어 → 한국어', src: 'eng_Latn', tgt: 'kor_Hang', from: 'en', to: 'ko', ph: 'Type in English' },
  { id: 'ko-en', label: '한국어 → 영어', src: 'kor_Hang', tgt: 'eng_Latn', from: 'ko', to: 'en', ph: '영어로 바꿀 한국어 문장' },
];
let dir = DIRS[0];
function renderDirs() {
  $('#dirs').innerHTML = DIRS.map((d) => `<button data-d="${d.id}" class="${d === dir ? 'on' : ''}">${d.label}</button>`).join('');
  $('#dirs').querySelectorAll('button').forEach((b) => b.onclick = () => {
    dir = DIRS.find((d) => d.id === b.dataset.d); $('#src').placeholder = dir.ph; renderDirs(); findMatches(); $('#mtout').innerHTML = '';
  });
}
renderDirs(); $('#src').placeholder = dir.ph;

// 문자 2-gram 유사도(다이스 계수)
const norm = (s) => s.replace(/[\s?!.,।~()\u200c\u200d]/g, "").toLowerCase();
function grams(s) { const g = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); g.set(k, (g.get(k) || 0) + 1); } return g; }
function dice(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return 0; if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const ga = grams(a), gb = grams(b); let inter = 0;
  ga.forEach((n, k) => { inter += Math.min(n, gb.get(k) || 0); });
  return (2 * inter) / (a.length - 1 + b.length - 1);
}
const POOL = [...ALL, ...ANSWERS].filter((p) => p.ne);
let exact = null;
function findMatches() {
  const text = $('#src').value.trim(); exact = null;
  if (!text || (dir.from !== 'ko' && dir.from !== 'ne') || (dir.to !== 'ko' && dir.to !== 'ne')) { $('#matches').innerHTML = ''; return; }
  const scored = POOL.map((p) => ({ p, s: dice(text, p[dir.from]) })).filter((x) => x.s >= 0.35).sort((a, b) => b.s - a.s).slice(0, 3);
  if (scored[0] && scored[0].s >= 0.9) exact = scored[0].p;
  $('#matches').innerHTML = scored.length ? `<h2>회화집에 있는 비슷한 문장 (검증된 문장)</h2>` +
    scored.map(({ p }) => `<div class="phrase" data-ko="${esc(p.ko)}"><div class="t"><div class="ko">${esc(p.ko)}</div><div class="ne" lang="ne">${esc(p.ne)}</div><div class="pr">${esc(p.pr)}</div></div></div>`).join('') : '';
  $('#matches').querySelectorAll('.phrase').forEach((el) => { const p = POOL.find((x) => x.ko === el.dataset.ko); el.onclick = () => show(p); });
}
$('#src').addEventListener('input', () => { findMatches(); $('#mtout').innerHTML = ''; });
$('#clear').onclick = () => { $('#src').value = ''; findMatches(); $('#mtout').innerHTML = ''; };

// 모델 작업자
// 모델 내려받기와 메모리에 올리기를 나눈다. 내려받기는 파일을 조금씩 저장소에 바로 써서 메모리를 거의 쓰지 않는다.
let worker = null, mready = false, mcached = false, whCached = false, neCached = false, asrCached = false, mbusy = false, reqId = 0;
const pending = new Map();

// 지난번에 모델을 메모리에 올리다가 앱이 꺼졌는지 확인
let crashed = localStorage.getItem('mtCrashed') === '1';
// 앱이 갑자기 꺼졌을 때 어느 단계였는지 기록(다음 실행 때 진단에 보여 줌)
const STAGE_NAME = { 'mt-load': '오프라인 번역 모델을 메모리에 올리는 중', 'mt-run': '오프라인 번역 중', online: '온라인 번역 중',
  'listen-web': '휴대폰 음성 인식 중', 'listen-rec': '녹음 중', whisper: '오프라인 음성 인식 중', ocr: '사진 글자 읽는 중' };
const prevStage = localStorage.getItem('stage');
const lastCrash = prevStage && prevStage !== 'idle' ? (STAGE_NAME[prevStage] || prevStage) : '';
if (lastCrash) localStorage.setItem('lastCrash', lastCrash + ' (다시 연 시각 ' + new Date().toLocaleString('ko-KR') + ')');
function setStage(st) { localStorage.setItem('stage', st); }
setStage('idle');
if (localStorage.getItem('mtLoading')) { localStorage.removeItem('mtLoading'); localStorage.setItem('mtCrashed', '1'); crashed = true; }

function failAll(map, msg) { for (const p of map.values()) p.rej(new Error(msg)); map.clear(); }
function getWorker() {
  if (worker) return worker;
  const w = worker = new Worker('engine-worker.js', { type: 'module' });
  w.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'ready') { mready = true; localStorage.removeItem('mtLoading'); localStorage.removeItem('mtCrashed'); crashed = false; }
    else if (m.type === 'result') { pending.get(m.id)?.res(m.text); pending.delete(m.id); }
    else if (m.type === 'error') { localStorage.removeItem('mtLoading'); pending.get(m.id)?.rej(new Error(m.message)); pending.delete(m.id); }
  };
  // 작업자 자체가 멈춘 경우: 기다리던 번역을 모두 실패로 끝내고(화면이 '번역 중…'에 멈추지 않게) 다음에 새로 만든다
  w.onerror = (e) => { e.preventDefault?.(); localStorage.removeItem('mtLoading'); if (worker === w) dropEngine(); failAll(pending, '오프라인 엔진 오류: ' + (e.message || '메모리 부족일 수 있어요')); };
  return worker;
}
function setModelUI(err) {
  // 번역 모델과 음성 인식 모델을 하나로 묶어 보여 준다. 둘 다 저장되면 상자를 숨긴다.
  const st = $('#mstate'), d = $('#mdesc'), b = $('#mdl'), pg = $('#mprog'), all = mcached && asrCached;
  pg.hidden = !mbusy; $('#model').classList.toggle('need', !all);
  $('#model').hidden = all && !err && !mbusy; $('#offok').hidden = !all || !!err || mbusy;
  if (err) { st.textContent = '오프라인 모델: 문제 발생'; d.textContent = err; b.hidden = false; b.disabled = false; b.textContent = '다시 시도 (받은 파일은 건너뜀)'; return; }
  if (mbusy || all) { b.hidden = true; return; }
  const part = mcached || whCached || neCached;
  st.textContent = part ? '오프라인 모델: 일부만 저장됨' : '오프라인 모델: 아직 없음';
  d.textContent = part ? `번역 ${mcached ? '✓' : '✗'} · 한국어 듣기 ${whCached ? '✓' : '✗'} · 네팔어 듣기 ${neCached ? '✓' : '✗'} — 남은 것만 이어서 받습니다. 휴대폰 메모리에 맞게 새로 만든 가벼운 모델이라, 전에 받으셨어도 와이파이에서 한 번 더 받아야 합니다.`
    : localStorage.getItem('offlineSaved') ? '전에 받아 둔 모델이 휴대폰 저장 공간 정리로 지워진 것 같아요. 와이파이에서 한 번 더 받아 주세요.'
    : '출발 전 와이파이에서 한 번만 내려받으면 비행기 모드나 산속에서도 번역과 음성 대화가 됩니다. 회화집·대답 카드·숫자는 모델 없이도 됩니다.';
  b.hidden = false; b.disabled = false; b.textContent = `${part ? '남은 모델' : '오프라인 모델'} 내려받기 (약 ${needMB()}MB, 와이파이 권장)`;
}
const needMB = () => (mcached ? 0 : MT_MB) + (whCached ? 0 : WH_MB) + (neCached ? 0 : NE_MB);
async function hasFiles(base, list) {
  try { const c = await caches.open(STORE); for (const f of list) if (!(await c.match(base + f))) return false; return true; } catch { return false; }
}
async function checkModel() {
  [mcached, whCached, neCached] = await Promise.all([hasFiles(MT_BASE, MT_FILES), hasFiles(WH_BASE, WH_FILES), hasFiles(NE_BASE, NE_FILES)]);
  asrCached = whCached && neCached;
  if (mcached && asrCached) { localStorage.setItem('offlineSaved', '1'); navigator.storage?.persist?.().catch(() => {}); } // 지워지지 않게 보관 요청
  setModelUI(); renderDiag();
}
// 예전 판의 큰 번역 모델(약 900MB)은 더 쓰지 않으므로 지워 저장 공간을 돌려준다
async function dropOldModel() {
  try { const c = await caches.open(STORE); for (const k of await c.keys()) if (k.url.startsWith(OLD_PREFIX)) await c.delete(k); } catch {}
}
// 모델 파일을 조금씩 받아 저장소에 바로 쓴다(메모리를 거의 안 씀). 이미 받은 파일은 건너뜀
async function streamToCache(base, list, report) {
  const cache = await caches.open(STORE);
  for (const f of list) {
    const url = base + f;
    if (await cache.match(url)) continue;
    for (let tries = 1; ; tries++) {
      let got = 0, len = 0;
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${f} (HTTP ${res.status})`);
        if (!res.headers.get('content-encoding')) len = +res.headers.get('content-length') || 0;
        const counted = res.body.pipeThrough(new TransformStream({ transform(chunk, ctl) { got += chunk.byteLength; report(chunk.byteLength); ctl.enqueue(chunk); } }));
        const h = { 'content-type': res.headers.get('content-type') || 'application/octet-stream' };
        if (len) h['content-length'] = String(len);
        await cache.put(url, new Response(counted, { headers: h }));
        if (len && got !== len) throw new Error(`${f} 받다가 끊김`);
        break;
      } catch (e) {
        await cache.delete(url); report(-got);
        if (tries >= 3 || !navigator.onLine) throw e; // 잠깐 끊긴 것은 두 번까지 저절로 다시 받는다
        await new Promise((r) => setTimeout(r, 1500 * tries));
      }
    }
  }
}
async function downloadModel() {
  await dropOldModel();
  const total = needMB() * 1e6; let got = 0, last = 0;
  const report = (n) => {
    got += n; const now = Date.now(); if (now - last < 300) return; last = now;
    $('#mstate').textContent = `내려받는 중 ${(got / 1e6).toFixed(0)} / ${(total / 1e6).toFixed(0)} MB`; $('#mprog').value = Math.min(100, 100 * got / total);
  };
  for (const [base, list] of [[MT_BASE, MT_FILES], [NE_BASE, NE_FILES], [WH_BASE, WH_FILES]]) await streamToCache(base, list, report);
  await checkModel();
  if (!mcached || !asrCached) throw new Error('일부 파일이 저장되지 않았어요');
}
$('#mdl').onclick = async () => {
  if (!navigator.onLine) { onlineOnly('와이파이가 되는 곳에서 내려받아 주세요.'); return; }
  if (navigator.storage?.estimate) {
    try {
      const { quota, usage } = await navigator.storage.estimate();
      if (quota && quota - usage < needMB() * 1.15e6) { setModelUI(`휴대폰 저장 공간이 부족해요(남은 공간 약 ${((quota - usage) / 1e9).toFixed(1)}GB, 필요 약 ${needMB()}MB). 사진·앱을 정리한 뒤 다시 시도하세요.`); return; }
    } catch {}
  }
  if (navigator.storage?.persist) { try { await navigator.storage.persist(); } catch {} }
  mbusy = true; $('#mdl').disabled = true; $('#mprog').hidden = false; $('#mprog').value = 0;
  $('#mstate').textContent = '오프라인 모델: 내려받기 시작…'; $('#mdesc').textContent = '화면을 켜 둔 채 기다려 주세요. 중간에 끊겨도 다시 누르면 이어서 받습니다.';
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch {} // 받는 동안 화면이 꺼지지 않게
  try { await downloadModel(); mbusy = false; localStorage.setItem('offlineSaved', '1'); setModelUI(); renderDiag(); toast('저장 완료! 이제 비행기 모드에서도 번역·음성 대화가 됩니다.'); }
  catch (e) { mbusy = false; await checkModel(); setModelUI((navigator.onLine ? '내려받기가 끊겼어요: ' : '인터넷이 끊겼어요: ') + e.message + ' — 다시 누르면 받은 파일 다음부터 이어서 받습니다.'); }
  finally { lock?.release?.().catch(() => {}); }
};
// 휴대폰 안의 번역 모델(오프라인)
// 엔진을 내린다. 브라우저가 메모리를 돌려받는 데 2~3초가 걸리므로, 바로 다시 띄울 때는 기다린다
function dropEngine() { if (worker) { worker.terminate(); worker = null; mready = false; } }
async function twice(job) { // 실패하면 엔진을 새로 띄워 한 번 더
  try { return await job(); }
  catch { dropEngine(); await new Promise((r) => setTimeout(r, 3000)); return job(); }
}
const localTranslate = (text, src, tgt) => twice(() => askWorker(text, src, tgt));
function askWorker(text, src, tgt) {
  const id = ++reqId;
  if (!mready) localStorage.setItem('mtLoading', String(Date.now())); // 메모리에 올리다 꺼지면 다음 실행 때 알 수 있게
  setStage(mready ? 'mt-run' : 'mt-load');
  return new Promise((res, rej) => { pending.set(id, { res, rej }); getWorker().postMessage({ type: 'translate', id, text, src, tgt }); })
    .finally(() => setStage('idle'));
}
// 인터넷이 되면 온라인 번역(빠르고 메모리를 안 씀). 안 되면 휴대폰 안의 모델
const GCODE = { kor_Hang: 'ko', npi_Deva: 'ne', eng_Latn: 'en' };
let lastVia = '';
async function onlineTranslate(text, src, tgt) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 7000);
  try {
    const u = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${GCODE[src]}&tl=${GCODE[tgt]}&dt=t&q=${encodeURIComponent(text)}`;
    const j = await (await fetch(u, { signal: ctl.signal })).json();
    const out = (j[0] || []).map((x) => x[0]).join('').trim();
    if (!out) throw new Error('empty');
    return out;
  } finally { clearTimeout(t); }
}
async function translate(text, src = dir.src, tgt = dir.tgt) {
  if (navigator.onLine) {
    setStage('online');
    try { const r = await onlineTranslate(text, src, tgt); lastVia = 'online'; setStage('idle'); return r; } catch { setStage('idle'); }
  }
  if (!mready && !mcached) throw new Error(navigator.onLine ? '온라인 번역이 안 돼요. 오프라인 번역 모델을 받아 두면 인터넷 없이도 됩니다.' : '인터넷이 없어요. 오프라인 번역 모델을 먼저 받아 두어야 합니다.');
  lastVia = 'offline';
  return localTranslate(text, src, tgt);
}
const viaLabel = () => (lastVia === 'online' ? '온라인 번역 · 틀릴 수 있음' : '오프라인 기계 번역 · 틀릴 수 있음');
$('#go').onclick = async () => {
  const text = $('#src').value.trim(); if (!text) return;
  const out = $('#mtout');
  if (exact) {
    out.innerHTML = `<div class="result"><span class="label ok">회화집 문장 ✓</span><div class="out">${esc(exact[dir.to])}</div>
      ${dir.to === 'ne' ? `<div class="note">${esc(exact.pr)}</div>` : ''}<div class="row"><button class="btn wide" id="bigx">크게 보여주기</button></div></div>`;
    $('#bigx').onclick = () => show(exact); return;
  }
  if (!navigator.onLine && !mcached && !mready) { onlineOnly('오프라인 모델을 받아 두면 인터넷 없이도 번역됩니다.'); out.innerHTML = `<div class="result"><div class="note">회화집에 같은 문장이 없어요. 인터넷이 없을 때 자유 번역을 하려면 아래에서 오프라인 번역 모델을 먼저 받아 두세요.</div></div>`; return; }
  out.innerHTML = `<div class="result"><span class="label mt">번역 중…</span><div class="note">${navigator.onLine || mready ? '잠시만 기다려 주세요' : '모델을 메모리에 올리는 중이라 처음 한 번은 오래 걸립니다'}</div></div>`;
  $('#go').disabled = true;
  try {
    const r = await translate(text);
    const p = { ne: r, ko: text, pr: '' };
    out.innerHTML = `<div class="result"><span class="label mt">${viaLabel()}</span><div class="out">${esc(r)}</div>
      <div class="row">${dir.to === 'ne' ? '<button class="btn wide" id="bigx">크게 보여주기</button>' : ''}</div></div>`;
    if (dir.to === 'ne') $('#bigx').onclick = () => show(p);
  } catch (e) {
    out.innerHTML = `<div class="result"><div class="note">번역하지 못했어요: ${esc(e.message)}</div></div>`;
  } finally { $('#go').disabled = false; }
};

/* ---------- 번역 탭 안의 모드: 글자 / 대화 / 사진 ---------- */
document.querySelectorAll('#modes button').forEach((b) => b.onclick = () => go({ mode: b.dataset.m }));
const LANG = {
  ko: { nllb: 'kor_Hang', whisper: 'korean', web: 'ko-KR', name: '한국어' },
  ne: { nllb: 'npi_Deva', whisper: 'nepali', web: 'ne-NP', name: 'नेपाली' },
  en: { nllb: 'eng_Latn', whisper: 'english', web: 'en-US', name: 'English' },
};
function mtAvailable() {
  if (navigator.onLine || mready || mcached) return true;
  onlineOnly('오프라인 모델을 받아 두면 인터넷 없이도 됩니다.'); return false;
}

/* ---------- 음성 대화 ---------- */
// 인터넷이 되면 휴대폰의 음성 인식(구글 등)을 쓰고, 안 되면 휴대폰 안의 Whisper 모델을 쓴다.
// 음성 인식 모델은 알아들은 뒤 바로 메모리에서 내린다.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let other = 'ne', recording = null;

document.querySelectorAll('#talklang button').forEach((b) => b.onclick = () => {
  other = b.dataset.l;
  document.querySelectorAll('#talklang button').forEach((x) => x.classList.toggle('on', x === b));
  $('#themlabel').textContent = other === 'ne' ? '현지인 · नेपाली' : '상대 · English';
});
async function checkAsr() { return checkModel(); }
function renderDiag() {
  const d = $('#diag'); if (!d) return;
  const mem = navigator.deviceMemory;
  const lines = [
    `휴대폰 메모리: ${mem ? '약 ' + mem + 'GB' : '알 수 없음'}`,
    `오프라인 모델: ${mcached && asrCached ? '저장됨 ✓ (비행기 모드에서도 사용)' : '아직 없음'}`,
    `휴대폰 음성 인식: ${SR ? '있음 (인터넷 필요할 수 있음)' : '없음 → 오프라인 음성 인식 모델 사용'}`,
    `인터넷: ${navigator.onLine ? '연결됨 → 온라인 번역 사용' : '없음 → 오프라인 모델 사용'}`,
  ];
  const lc = localStorage.getItem('lastCrash');
  if (lc) lines.push(`⚠ 마지막으로 앱이 꺼진 단계: ${lc}`);
  d.innerHTML = lines.map((l) => `<div>${esc(l)}</div>`).join('');
}
// 비행기 모드로 떠나기 전에, 이 휴대폰에서 정말 되는지 저장된 모델만으로 시험해 본다
$('#offtest').onclick = async () => {
  const b = $('#offtest'), o = $('#offres'); b.disabled = true; o.hidden = false; o.textContent = '시험하는 중… (10초~1분)';
  const t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(0);
  try {
    const ne = await localTranslate('물 좀 주세요', 'kor_Hang', 'npi_Deva'), t1 = sec();
    await whisper(new Float32Array(16000), 'ne'); await whisper(new Float32Array(16000), 'ko');
    o.textContent = `✓ 번역 성공: 물 좀 주세요 → ${ne} (${t1}초)\n✓ 네팔어·한국어 듣기 준비 확인 (전체 ${sec()}초)`;
  } catch (e) { o.textContent = '✗ 실패: ' + e.message + '\n이 문구를 캡처해서 알려 주세요.'; }
  finally { b.disabled = false; }
};
function setAsrUI() { setModelUI(); renderDiag(); }

/* 음성 입력 화면 */
let recTimer = null, recStart = 0, meter = null;
function recShow(who, lang) {
  const R = $('#rec'); R.className = 'on listen ' + (who === 'me' ? '' : 'them');
  $('#r-who').textContent = who === 'me' ? '나 · 한국어' : (lang === 'ne' ? '현지인 · नेपाली' : '상대 · English');
  $('#r-state').textContent = who === 'me' ? '듣는 중… 말씀하세요' : (lang === 'ne' ? 'बोल्नुहोस् · 말씀하세요' : 'Please speak · 말씀하세요');
  $('#r-hint').textContent = '말을 마치면 아래 버튼을 누르세요';
  $('#r-stop').textContent = '다 말했어요'; $('#r-stop').hidden = false;
  $('#r-stop').onclick = () => recording && recording.stop();
  recStart = Date.now(); clearInterval(recTimer);
  recTimer = setInterval(() => { const t = Math.floor((Date.now() - recStart) / 1000); $('#r-time').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }, 250);
  $('#r-level').style.transform = '';
}
function recWork(text) {
  clearInterval(recTimer); stopMeter();
  $('#rec').className = 'on work ' + ($('#rec').classList.contains('them') ? 'them' : '');
  $('#r-state').textContent = text; $('#r-time').textContent = ''; $('#r-hint').textContent = '잠시만 기다려 주세요';
  $('#r-stop').textContent = '취소'; $('#r-stop').onclick = () => { cancelTalk = true; recHide(); };
}
function recHide() { clearInterval(recTimer); stopMeter(); $('#rec').className = ''; }
function startMeter(stream) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize); $('#rec').classList.remove('listen');
    const tick = () => {
      an.getByteTimeDomainData(buf); let sum = 0; for (const v of buf) sum += (v - 128) ** 2;
      const lvl = Math.min(1, Math.sqrt(sum / buf.length) / 40);
      $('#r-level').style.transform = `scale(${0.55 + lvl * 0.45})`;
      $('#rec').classList.toggle('speech', lvl > 0.15);
      meter.raf = requestAnimationFrame(tick);
    };
    meter = { ctx, raf: 0 }; tick();
  } catch {}
}
function stopMeter() { if (meter) { cancelAnimationFrame(meter.raf); meter.ctx.close(); meter = null; } }

// 휴대폰 음성 인식(인터넷 필요할 수 있음): 말이 끝나면 저절로 멈춤
function webRecognize(lang) {
  return new Promise((res, rej) => {
    const r = new SR(); r.lang = LANG[lang].web; r.interimResults = true; r.maxAlternatives = 1;
    let done = false, finalText = '', lastText = '';
    r.onspeechstart = () => { $('#rec').classList.add('speech'); $('#r-hint').textContent = '목소리가 들려요 🎵'; };
    r.onspeechend = () => $('#rec').classList.remove('speech');
    r.onresult = (e) => {
      let t = ''; for (const x of e.results) t += x[0].transcript;
      $('#r-hint').textContent = '“' + t + '”'; lastText = t;
      if (e.results[e.results.length - 1].isFinal) finalText = t;
    };
    r.onerror = (e) => { done = true; rej(new Error(e.error)); };
    r.onend = () => { if (done) return; done = true; (finalText || lastText) ? res(finalText || lastText) : rej(new Error('no-speech')); };
    setStage('listen-web'); r.start(); recording = { stop: () => r.stop() };
  }).finally(() => setStage('idle'));
}
// 녹음한 뒤 Whisper로 인식(오프라인)
async function recordAudio() {
  setStage('listen-rec');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  startMeter(stream);
  const rec = new MediaRecorder(stream); const chunks = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  const stopped = new Promise((r) => { rec.onstop = r; });
  rec.start(); recording = { stop: () => rec.state !== 'inactive' && rec.stop() };
  const auto = setTimeout(() => recording && recording.stop(), 30000); // 최대 30초
  await stopped; clearTimeout(auto); stream.getTracks().forEach((t) => t.stop()); stopMeter();
  const buf = await new Blob(chunks).arrayBuffer();
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
  const audio = await ctx.decodeAudioData(buf); ctx.close();
  return audio.getChannelData(0);
}
// 휴대폰 안에서 음성 알아듣기
const whisper = (audio, lang) => twice(() => askAsr(audio.slice(), lang));
function askAsr(audio, lang) {
  const id = ++reqId;
  setStage('whisper');
  return new Promise((res, rej) => { pending.set(id, { res, rej }); getWorker().postMessage({ type: 'asr', id, audio, lang: LANG[lang].whisper, tight: crashed || (navigator.deviceMemory || 4) < 8 }, [audio.buffer]); })
    .finally(() => setStage('idle'));
}
async function listen(lang) {
  if (SR && navigator.onLine) {
    try { return await webRecognize(lang); } catch (e) {
      if (e.message === 'no-speech' || e.message === 'aborted') throw new Error('말소리를 듣지 못했어요. 다시 해 보세요.');
      if (e.message === 'not-allowed') { const er = new Error(); er.name = 'NotAllowedError'; throw er; }
      if (!asrCached) throw new Error(e.message === 'language-not-supported' ? '이 휴대폰의 음성 인식이 이 언어를 지원하지 않아요. 아래에서 오프라인 음성 인식 모델을 받아 주세요.' : '음성 인식 실패(' + e.message + ')');
      toast('오프라인 음성 인식으로 바꿉니다. 다시 말해 주세요.');
    }
  }
  if (!asrCached) { onlineOnly('오프라인 모델을 받아 두면 인터넷 없이도 음성 대화가 됩니다.'); throw new Error('지금은 인터넷이 없어요. 아래에서 오프라인 모델을 먼저 받아 두세요.'); }
  const audio = await recordAudio();
  if (cancelTalk) throw new Error('취소했어요.');
  recWork('알아듣는 중…');
  return whisper(audio, lang);
}
function addBubble(who, orig, tr, trLang) {
  const el = document.createElement('div');
  el.className = 'bubble ' + who;
  el.innerHTML = `<div class="orig">${who === 'me' ? '나' : '상대'}: ${esc(orig)}</div><div class="tr">${esc(tr)}</div>
    <div class="acts"><button class="sp">🔊 다시 듣기</button>${trLang !== 'ko' ? '<button class="bg">크게 보여주기</button>' : ''}</div>`;
  el.querySelector('.sp').onclick = () => say(tr, trLang);
  el.querySelector('.bg')?.addEventListener('click', () => show({ ne: tr, ko: orig, pr: '', lang: trLang }));
  $('#log').prepend(el);
}
let cancelTalk = false;
async function talk(who) {
  if (recording) { recording.stop(); return; }
  const from = who === 'me' ? 'ko' : other, to = who === 'me' ? other : 'ko';
  if (!mtAvailable()) return;
  window.speechSynthesis?.cancel();
  cancelTalk = false;
  recShow(who, from);
  try {
    const heard = (await listen(from)).trim();
    recording = null;
    if (cancelTalk) return;
    if (!heard) throw new Error('말소리를 듣지 못했어요. 다시 해 보세요.');
    recWork(navigator.onLine || mready ? '번역하는 중…' : '번역 모델을 올리는 중… (처음엔 30초~1분)');
    $('#r-hint').textContent = '“' + heard + '”';
    const out = await translate(heard, LANG[from].nllb, LANG[to].nllb);
    if (cancelTalk) return;
    recHide();
    addBubble(who, heard, out, to);
    if ($('#autospeak').checked) say(out, to, true);
    $('#talkstate').textContent = '버튼을 누르고 말한 뒤, 「다 말했어요」를 누르면 번역합니다.';
  } catch (e) {
    recHide();
    $('#talkstate').textContent = e.name === 'NotAllowedError' ? '마이크 사용을 허용해 주세요(브라우저 설정 → 사이트 설정 → 마이크).' : e.message;
  } finally { recording = null; }
}
$('#mic-me').onclick = () => talk('me');
$('#mic-them').onclick = () => talk('them');

/* ---------- 사진 번역(오프라인 글자 인식) ---------- */
let ocrWorker = null;
async function getOcr() {
  if (ocrWorker) return ocrWorker;
  const mod = await import('./lib/ocr/tesseract.esm.min.js');
  const createWorker = mod.createWorker || mod.default.createWorker;
  const base = new URL('./lib/ocr/', location.href).href;
  ocrWorker = await createWorker('nep+eng', 1, {
    workerPath: base + 'worker.min.js', corePath: base, langPath: base + 'lang', gzip: true,
    workerBlobURL: false, cacheMethod: 'none',
    logger: (m) => { if (m.status === 'recognizing text') { $('#ocrprog').hidden = false; $('#ocrprog').value = m.progress * 100; } },
  });
  return ocrWorker;
}
function prepImage(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1800 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.filter = 'grayscale(1) contrast(1.4)'; g.drawImage(img, 0, 0, c.width, c.height);
      res(c);
    };
    img.onerror = () => rej(new Error('사진을 열 수 없어요'));
    img.src = URL.createObjectURL(file);
  });
}
const isDeva = (t) => /[\u0900-\u097F]/.test(t);
async function onPhoto(file) {
  if (!file) return;
  $('#photo').src = URL.createObjectURL(file); $('#photo').hidden = false;
  $('#ocrout').innerHTML = ''; $('#ocrstate').textContent = '글자를 찾는 중… (10~30초)'; $('#ocrprog').value = 0;
  try {
    const canvas = await prepImage(file);
    const w = await getOcr();
    setStage('ocr'); const { data } = await w.recognize(canvas); setStage('idle');
    $('#ocrprog').hidden = true;
    const lines = data.text.split('\n').map((l) => l.trim()).filter((l) => l.replace(/[^\p{L}]/gu, '').length >= 2);
    if (!lines.length) { $('#ocrstate').textContent = '글자를 찾지 못했어요. 글자가 크고 반듯하게 나오도록 가까이에서 다시 찍어 보세요.'; return; }
    $('#ocrstate').textContent = `글자 ${lines.length}줄을 찾았어요. 틀린 글자는 눌러서 고칠 수 있어요.`;
    $('#ocrout').innerHTML = lines.map((l, i) => `<div class="ocrline"><div class="src" contenteditable="true" data-i="${i}">${esc(l)}</div><div class="tr" id="otr${i}">…</div></div>`).join('') +
      `<div class="row"><button class="btn wide" id="ocrgo">다시 번역</button></div>`;
    $('#ocrgo').onclick = translateOcr;
    translateOcr();
  } catch (e) { $('#ocrprog').hidden = true; $('#ocrstate').textContent = '글자를 읽지 못했어요: ' + e.message; }
}
async function translateOcr() {
  const els = [...document.querySelectorAll('#ocrout .src')];
  if (!navigator.onLine && !mready && !mcached) { onlineOnly('사진 글자 읽기는 되지만, 번역은 오프라인 모델이 있어야 합니다.'); els.forEach((el) => { $('#otr' + el.dataset.i).textContent = '(인터넷이 없을 때 번역하려면 오프라인 번역 모델을 먼저 받아 주세요)'; }); return; }
  for (const el of els) {
    const t = el.textContent.trim(), out = $('#otr' + el.dataset.i);
    const hit = POOL.find((p) => norm(p.ne) === norm(t));
    if (hit) { out.textContent = hit.ko + ' ✓'; continue; }
    out.textContent = '번역 중…';
    try { out.textContent = await translate(t, isDeva(t) ? 'npi_Deva' : 'eng_Latn', 'kor_Hang'); } catch (e) { out.textContent = '(번역 실패)'; }
  }
}
$('#cam').onchange = (e) => onPhoto(e.target.files[0]);
$('#pick').onchange = (e) => onPhoto(e.target.files[0]);

/* ---------- 설치 안내 ---------- */
const ua = navigator.userAgent;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|BAND\//i.test(ua);
let deferredPrompt = null;
function renderInstall() {
  const box = $('#install'); if (!box) return;
  if (standalone) { box.hidden = true; return; }
  let html;
  if (inApp) {
    const url = location.href;
    const ext = /KAKAOTALK/i.test(ua) ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url)
      : (isIOS ? null : 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end');
    html = `<b>지금은 카카오톡 같은 앱 안의 브라우저로 열려 있어요.</b><br>여기서는 설치도, 큰 모델 내려받기도 잘 안 됩니다.
      ${isIOS ? '사파리로' : '크롬으로'} 다시 열어 주세요.
      <div class="row">${ext ? `<a class="btn wide" href="${esc(ext)}">${isIOS ? '사파리로' : '크롬으로'} 열기</a>` : ''}<button class="btn ghost" id="copyurl">주소 복사</button></div>`;
  } else if (deferredPrompt) {
    html = `<b>앱으로 설치하면 인터넷 없이 바로 열 수 있어요.</b><div class="row"><button class="btn wide" id="doinstall">홈 화면에 설치</button></div>`;
  } else if (isIOS) {
    html = `<b>설치 방법 (아이폰)</b><br>① 사파리 아래쪽 <b>공유 버튼(□↑)</b> → ② <b>홈 화면에 추가</b> → ③ 홈 화면의 <b>현풍ABC</b> 아이콘으로 열기<br>
      <span class="small">아이폰은 설치한 앱과 사파리의 저장 공간이 따로라서, 번역 모델은 <b>설치한 앱을 연 뒤</b> 내려받으세요.</span>`;
  } else {
    html = `<b>설치 방법 (안드로이드)</b><br>크롬 오른쪽 위 <b>⋮ 메뉴</b> → <b>홈 화면에 추가</b>(또는 <b>앱 설치</b>) → 홈 화면의 <b>현풍ABC</b> 아이콘으로 열기<br>
      <span class="small">삼성 인터넷: 아래쪽 ≡ 메뉴 → 현재 페이지 추가 → 홈 화면</span>`;
  }
  box.innerHTML = html + `<button class="x" id="hideinst" aria-label="닫기">✕</button>`; box.hidden = false;
  $('#doinstall')?.addEventListener('click', async () => { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; renderInstall(); });
  $('#copyurl')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(location.href); toast('주소를 복사했어요. 크롬/사파리에 붙여 넣으세요.'); } catch { prompt('이 주소를 복사하세요', location.href); } });
  $('#hideinst').onclick = () => { box.hidden = true; };
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; renderInstall(); });
addEventListener('appinstalled', () => { toast('설치되었어요! 홈 화면의 현풍ABC 아이콘으로 여세요.'); $('#install').hidden = true; });
renderInstall();

/* ---------- 화면 이동과 휴대폰 뒤로 가기 ---------- */
// 탭·모드·크게 보여주기를 바꿀 때마다 기록을 남겨, 뒤로 가기를 누르면 앱이 꺼지지 않고 이전 화면으로 돌아간다.
var cur = { tab: 'home', mode: 'text', show: false };
function applyState(st) {
  cur = { tab: st.tab || 'phrases', mode: st.mode || 'text', show: !!st.show };
  $('#home').classList.toggle('on', cur.tab === 'home');
  $('#transit').classList.toggle('on', cur.tab === 'transit');
  $('#ktm').classList.toggle('on', cur.tab === 'ktm');
  document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('on', x.dataset.v === cur.tab));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === 'v-' + cur.tab));
  document.querySelectorAll('#modes button').forEach((x) => x.classList.toggle('on', x.dataset.m === cur.mode));
  ['text', 'talk', 'photo'].forEach((m) => { $('#m-' + m).hidden = m !== cur.mode; });
  if (!cur.show) { $('#show').classList.remove('on'); $('#card').classList.remove('on'); window.speechSynthesis?.cancel(); }
  if (cur.tab === 'translate') { checkModel(); if (cur.mode === 'talk') checkAsr(); }
}
function go(st) {
  const next = { ...cur, ...st, show: false };
  if (next.tab === cur.tab && next.mode === cur.mode && !cur.show) return;
  applyState(next); history.pushState({ ...cur }, '');
  $('main').scrollTop = 0;
}
let lastExitTry = 0;
addEventListener('popstate', (e) => {
  const st = e.state;
  if (st && !st.root) { applyState(st); return; }
  // 첫 화면에서 뒤로 가기: 한 번은 안내, 2.5초 안에 한 번 더 누르면 종료
  if (Date.now() - lastExitTry < 2500) { history.back(); return; }
  lastExitTry = Date.now();
  toast('뒤로 버튼을 한 번 더 누르면 앱이 닫혀요');
  history.pushState({ ...cur, show: false }, ''); applyState({ ...cur, show: false });
});
// 첫 화면(히말라야) 버튼과, 머리글 로고를 누르면 첫 화면으로
$('#h-talk').onclick = () => go({ tab: 'phrases' });
$('#h-transit').onclick = () => go({ tab: 'transit' });
$('#h-ktm').onclick = () => go({ tab: 'ktm' });
['#t-back', '#t-home', '#k-back', '#k-home'].forEach((b) => { $(b).onclick = () => history.back(); }); // 두 화면은 첫 화면에서만 들어오므로 되돌아가면 첫 화면
initTransit({ show, toast }); initKtm({ toast });
document.querySelector('header .brand').onclick = () => go({ tab: 'home' });
window.initHome?.();
dropOldModel(); checkModel(); // 앱을 열 때 오프라인 모델 저장 상태를 바로 확인
history.replaceState({ root: true }, '');
history.pushState({ ...cur }, '');
// 트레킹 안내의 「현풍ABC」 버튼으로 돌아오면 언제나 첫 화면을 보여 준다
addEventListener('pageshow', () => {
  let back = false; try { back = !!sessionStorage.getItem('goHome'); sessionStorage.removeItem('goHome'); } catch {}
  if (back && (cur.tab !== 'home' || cur.show)) { const st = { ...cur, tab: 'home', show: false }; history.replaceState(st, ''); applyState(st); }
});

/* ---------- 오프라인 저장(서비스 워커) ---------- */
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); }); // 새 버전으로 바로 교체
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW 등록 실패', e));
}
