/* 트레킹 안내 어디에서든 한 번에 현풍ABC 첫 화면으로 돌아가는 버튼 */
(function () {
  const home = new URL('../', location.href);
  const a = document.createElement('a');
  a.href = home.href; a.id = 'to-app'; a.setAttribute('aria-label', '현풍ABC 첫 화면으로 돌아가기');
  a.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg><span>현풍ABC</span>';
  const css = document.createElement('style');
  css.textContent = '#to-app{position:fixed;z-index:1200;top:calc(env(safe-area-inset-top) + 10px);right:68px;display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 15px;border-radius:999px;' +
    'background:#F2B93B;color:#102438;font:800 15px/1 "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.3)}#to-app:active{transform:scale(.96)}' +
    '@media(min-width:1024px){#to-app{top:auto;right:auto;left:20px;bottom:20px}}@media print{#to-app{display:none}}';
  document.head.appendChild(css); document.body.appendChild(a);
  a.addEventListener('click', (e) => {
    e.preventDefault();
    try { sessionStorage.setItem('goHome', '1'); } catch {}
    // 앱에서 들어온 기록이 있으면 그 자리로 되돌아가, 뒤로 가기 순서가 꼬이지 않게 한다
    const nav = window.navigation, list = nav?.entries?.() || [];
    const isApp = (u) => { const x = new URL(u); return x.origin === home.origin && (x.pathname === home.pathname || x.pathname === home.pathname + 'index.html'); };
    const hit = list.filter((n) => n.index < nav.currentEntry.index && isApp(n.url)).pop();
    if (hit) nav.traverseTo(hit.key).committed.catch(() => location.replace(home.href)); else location.replace(home.href);
  });
})();
