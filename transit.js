// 환승안내: kathmandu-transit-itinerary.xlsx(일정표·경유 동선·체크리스트)의 내용을 그대로 옮긴 화면.
// 인터넷을 쓰지 않는다. 체크 표시는 이 휴대폰(localStorage)에만 저장한다.
const LEGS = [
  { dir: '가는 편', from: '인천', to: '카트만두', day: '1월 4일 (월)', flights: [
    { no: 'CZ0338', date: '2027-01-04 (월)', dep: ['15:15', '인천 ICN', 'T1'], arr: ['18:05', '광저우 CAN', 'T2'], dur: '3시간 50분', notes: ['수속 마감 13:55 (출발 80분 전)', '늦어도 12:30 공항 도착 권장'] },
    { lay: '1시간 15분', tight: true, tag: '⚠ 짧음', notes: ['같은 T2 환승 · 입국심사 없음', '짐은 카트만두까지 연결'] },
    { no: 'CZ3067', date: '2027-01-04 (월)', dep: ['19:20', '광저우 CAN', 'T2'], arr: ['22:30', '카트만두 KTM', 'T1'], dur: '5시간 25분' } ] },
  { dir: '오는 편', from: '카트만두', to: '인천', day: '1월 15일 (금) ~ 16일 (토)', flights: [
    { no: 'CZ3068', date: '2027-01-15 (금)', dep: ['23:30', '카트만두 KTM', 'T1'], arr: ['05:55', '광저우 CAN', 'T2', '1/16 (토)'], dur: '4시간 10분', notes: ['체크인 때 짐 태그 최종 목적지 ICN 인지 확인'] },
    { lay: '3시간 10분', tag: '여유 있음', notes: ['같은 T2 환승 · 입국심사 없음', '짐은 인천까지 연결'] },
    { no: 'CZ0337', date: '2027-01-16 (토)', dep: ['09:05', '광저우 CAN', 'T2'], arr: ['13:15', '인천 ICN', 'T1'], dur: '3시간 10분' } ] },
];
const COMMON = [
  ['항공사 / 등급', '중국남방항공 (China Southern) · L 일반석 · 전 구간 예약 확정(OK)'],
  ['위탁수하물', '1개 (1PC) — 무게 제한은 체크인 때 한 번 더 확인'],
  ['수하물 연결', '출발지에서 최종 목적지까지 연결되는 것이 원칙. 태그에 가는 편 KTM / 오는 편 ICN 표기 확인'],
  ['탑승권', '출발지 체크인 때 두 구간 탑승권을 모두 받는지 확인'],
  ['중국 비자', '공항 밖으로 나가지 않고 환승 구역에서 연결하므로 입국심사·비자 없이 보안검색만 통과'],
  ['네팔 도착비자', '15일 비자 30달러 (1/4~1/15 일정). 밤 도착이니 30달러 현금 별도 준비 권장'],
];
const SAY = { en: 'I have a connecting flight to Kathmandu at 19:20', ko: '19시 20분에 카트만두로 가는 연결편이 있어요.' };
const SIGN = '<div class="tsign" role="img" aria-label="따라갈 표지판: International Transfer, 중국어로 중전"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>International Transfer<b lang="zh-Hans">中转</b></span></div>';
const ROUTES = [
  { t: '가는 편', day: '1월 4일 (월)', steps: [
    { at: '인천공항 T1', when: '12:30까지 도착', do: '중국남방항공 수속 카운터에서 체크인하고 위탁수하물을 맡긴다.', note: ['<b>수속 마감 13:55.</b>', '탑승권 2장(인천→광저우, 광저우→카트만두) 수령, 짐 태그 최종 목적지 <b>KTM</b> 확인.', 'CAN만 적혀 있으면 직원에게 연결 요청.'] },
    { at: '인천 T1', when: '15:15 출발', do: 'CZ0338 탑승. 기내에서는 여권과 광저우→카트만두 탑승권을 손에 닿는 곳에 둔다.', note: ['보조배터리는 위탁수하물이 아닌 기내 휴대.'] },
    { at: '광저우 T2', when: '18:05 도착', hot: true, do: '비행기에서 내리면 ‘International Transfer / 中转’ 표지판을 따라 이동한다.', extra: SIGN, warn: ['Arrival(도착)·<wbr>Immigration(입국심사)·<wbr>Baggage Claim(짐 찾는 곳)으로 가면 안 됨.', '짐은 찾지 않는다.'] },
    { at: '광저우 환승 구역', when: '', hot: true, do: '여권과 다음 구간 탑승권을 제시하고 환승 보안검색을 통과한다.', note: ['기내 액체는 100ml 이하 용기만 가능. 인천에서 산 음료·큰 화장품은 걸릴 수 있음.', '세관 수하물 검사로 잠시 대기하라는 안내가 있을 수 있으며 정상 절차.'] },
    { at: '광저우 T2 출발층', when: '', hot: true, do: '전광판에서 CZ3067 (19:20 출발) 탑승구를 확인하고 바로 이동한다.', warn: ['경유 1시간 15분으로 짧음. 화장실·면세점은 탑승구 도착 후 해결.'] },
    { at: '광저우 T2', when: '19:20 출발', do: 'CZ3067 탑승 → 카트만두 22:30 도착.', late: true },
    { at: '카트만두 T1', when: '22:30 도착', do: '입국심사 → 수하물 찾기 → 세관 순서로 진행한다.', note: ['도착비자 15일 30달러. 30달러 현금 별도 준비 권장.', '신청서는 출발 전 네팔 이민국 포털에서 미리 작성 가능, 수수료는 공항에서 달러 현금/카드.'] },
  ] },
  { t: '오는 편', day: '1월 15일 (금) ~ 16일 (토)', steps: [
    { at: '카트만두 T1', when: '23:30 출발', do: '체크인 후 CZ3068 탑승. 탑승권 2장(카트만두→광저우, 광저우→인천)을 받는다.', note: ['짐 태그 최종 목적지 <b>ICN</b> 확인.'] },
    { at: '광저우 T2', when: '05:55 도착', hot: true, do: '가는 편과 똑같이 ‘International Transfer / 中转’ 표지판을 따라 환승 보안검색을 통과한다.', extra: SIGN, note: ['입국심사·짐 찾기 없음. 경유 3시간 10분으로 여유 있음.'] },
    { at: '광저우 T2', when: '09:05 출발', do: '전광판에서 CZ0337 탑승구를 확인하고 탑승 → 인천 T1 13:15 도착.', note: ['탑승구 확인 후 화장실·식사 등 해결.'] },
    { at: '인천공항 T1', when: '13:15 도착', do: '입국심사 → 수하물 찾기 → 세관 순서로 마무리한다.' },
  ] },
];
// [저장용 이름, 항목, 내용] — 저장용 이름은 체크 표시가 걸려 있으니 바꾸지 않는다
const CHECKS = [
  ['출발 전', [['passport', '여권', '여권 유효기간과 영문 이름이 항공권과 일치하는지 확인'], ['visa', '네팔 도착비자', '15일 비자 30달러 현금 별도 준비 (신청서 사전 작성 가능)'], ['bag', '수하물', '위탁수하물 1개(1PC) 무게 제한 확인, 보조배터리는 기내 휴대'], ['liquid', '기내 액체', '100ml 이하 용기만 기내 휴대 (광저우 환승 보안검색에서 다시 검사)']]],
  ['인천 T1', [['icn', '공항 도착', '1월 4일 12:30까지 도착 (수속 마감 13:55)'], ['bp', '탑승권 2장', '인천→광저우, 광저우→카트만두 두 장 모두 수령'], ['tag', '짐 태그', '최종 목적지 KTM 표기 확인']]],
  ['광저우 T2', [['sign', '환승 표지판', 'International Transfer / 中转 따라 이동 (입국심사·짐 찾기 X)'], ['gate', '탑승구 확인', '전광판에서 CZ3067 탑승구 확인 후 바로 이동 (경유 1시간 15분)']]],
  ['카트만두', [['entry', '입국 절차', '입국심사(도착비자) → 수하물 찾기 → 세관']]],
  ['카트만두 T1', [['back-ktm', '오는 편 체크인', '1월 15일, 탑승권 2장 수령 · 짐 태그 최종 목적지 ICN 확인']]],
  ['광저우 T2 (오는 편)', [['back-can', '오는 편 환승', 'Transfer 표지판 → 보안검색 → CZ0337 탑승구 (경유 3시간 10분)']]],
];
const KEY = 'transitcheck';
const zh = (s) => s.replace(/中转/g, '<span lang="zh-Hans">中转</span>');
const lis = (a, c) => a?.length ? `<ul class="${c}">${a.map((x) => `<li>${zh(x)}</li>`).join('')}</ul>` : '';

export function initTransit({ show, toast }) {
  const $ = (s) => document.querySelector(s);
  const PLANE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21 15.5v-2l-7.5-4.7V4.2a1.5 1.5 0 0 0-3 0v4.6L3 13.5v2l7.5-2.3v4.9l-2 1.5V21l3.5-1 3.5 1v-1.4l-2-1.5v-4.9Z"/></svg>';
  const pt = (p, c) => `<div class="tpt ${c}"><b>${p[0]}</b><span>${p[1]}</span><em>${p[2]}${p[3] ? ` · ${p[3]}` : ''}</em></div>`;
  $('#t-plan').innerHTML = `<div class="tkey"><b>핵심</b><p>가는 편 광저우 경유 <strong>1시간 15분</strong>으로 짧으니, 내리자마자 아래 순서가 먼저입니다.</p>
      <ol><li><span>‘International Transfer / <span lang="zh-Hans">中转</span>’ 표지판</span></li><li>보안검색</li><li>탑승구 확인</li></ol></div>
    <p class="tcap">중국남방항공 · 모든 시간은 각 공항 현지시간 · 광저우에서는 입국심사·짐 찾기 없이 환승 구역으로 이동</p>` +
    LEGS.map((l) => `<article class="tleg"><h3><span>${l.dir}</span>${l.from} → ${l.to}<small>${l.day}</small></h3>` + l.flights.map((f) => f.lay
      ? `<div class="tlay ${f.tight ? 'tight' : ''}"><div><span>광저우 경유시간</span><b>${f.lay}</b><em>${f.tag}</em></div>${lis(f.notes, 'tn')}</div>`
      : `<div class="tfl"><div class="tno"><b>${f.no}</b><span>${f.date}</span></div><div class="trow">${pt(f.dep, '')}<div class="tmid">${PLANE}<small>${f.dur}</small></div>${pt(f.arr, 'r')}</div>${lis(f.notes, 'tn')}</div>`).join('') + '</article>').join('') +
    `<h3 class="th">예약 공통 사항</h3><dl class="tdl">${COMMON.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

  $('#t-route').innerHTML = `<div class="tseg" role="group" aria-label="방향">${ROUTES.map((r, i) => `<button type="button" data-r="${i}"><b>${r.t}</b><small>${r.day}</small></button>`).join('')}</div>
    <p class="tno-go"><b>광저우 T2 도착·출발 모두 같은 터미널</b>Arrival / Immigration / Baggage Claim 쪽으로 가지 마세요</p>` +
    ROUTES.map((r, i) => `<ol class="tsteps" data-r="${i}">${r.steps.map((s, n) => `<li class="${s.hot ? 'hot' : ''}"><i>${n + 1}</i><div><h4>${s.at}${s.when ? `<span>${s.when}</span>` : ''}</h4><p>${zh(s.do)}</p>${s.extra || ''}${lis(s.warn, 'tw')}${lis(s.note, 'tn')}${s.late
      ? `<div class="tlate"><b>첫 비행기가 늦어지면</b><p>승무원에게 이렇게 알리고, 내린 뒤 <strong>환승 카운터로 바로 이동</strong>. 같은 예약 연결편이라 항공사에서 다음 편으로 바꿔주는 절차를 밟음.</p><q lang="en">${SAY.en}</q><button type="button" class="btn" id="t-say">크게 보여주기</button></div>` : ''}</div></li>`).join('')}</ol>`).join('');
  const pick = (i) => $('#t-route').querySelectorAll('[data-r]').forEach((x) => { const on = +x.dataset.r === i; if (x.tagName === 'BUTTON') { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); } else x.hidden = !on; });
  $('#t-route').querySelectorAll('button[data-r]').forEach((b) => b.onclick = () => pick(+b.dataset.r));
  pick(Date.now() >= Date.parse('2027-01-06T00:00:00+05:45') ? 1 : 0); // 네팔에 도착한 뒤에는 오는 편을 먼저 보여 준다
  $('#t-say').onclick = () => show(SAY);

  let done = {}; try { done = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const all = CHECKS.flatMap(([, a]) => a.map((x) => x[0]));
  $('#t-check').innerHTML = `<div class="tprog"><div><b id="t-cnt"></b><button type="button" id="t-reset">모두 지우기</button></div><span><i id="t-bar"></i></span></div>` +
    CHECKS.map(([g, a]) => `<h3 class="th">${g}</h3><div class="tchk">${a.map(([k, t, d]) => `<label><input type="checkbox" data-k="${k}"><span><b>${t}</b><small>${zh(d)}</small></span></label>`).join('')}</div>`).join('');
  const boxes = [...$('#t-check').querySelectorAll('input')];
  const paint = () => { const n = all.filter((k) => done[k]).length; boxes.forEach((b) => { b.checked = !!done[b.dataset.k]; }); $('#t-cnt').textContent = `${all.length}개 중 ${n}개 완료`; $('#t-bar').style.width = n / all.length * 100 + '%'; $('#t-reset').hidden = !n; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch { toast('체크 표시를 저장하지 못했어요'); } paint(); };
  boxes.forEach((b) => b.onchange = () => { done[b.dataset.k] = b.checked; save(); });
  $('#t-reset').onclick = () => { if (confirm('체크 표시를 모두 지울까요?')) { done = {}; save(); } };
  paint();

  const tabs = [...document.querySelectorAll('#t-tabs button')];
  tabs.forEach((b) => b.onclick = () => { tabs.forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); $('#' + x.dataset.t).hidden = !on; }); $('#transit .tbody').scrollTop = 0; });
}
