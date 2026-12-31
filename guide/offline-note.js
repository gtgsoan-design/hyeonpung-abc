/* 트레킹 안내: 인터넷이 없을 때, 온라인에서만 되는 기능을 열거나 누르면 바로 알려 준다 */
(function () {
  const NOTE = {
    map: '📵 일반 지도·위성 지도는 온라인에서만 가능합니다.\n지금은 앱에 내장된 지형 지도로 보여 드려요.',
    weather: '📵 실시간 날씨는 온라인에서만 가능합니다.\n마지막으로 받아 둔 날씨가 있으면 그것을 보여 드려요.',
  };
  let box, h;
  function showNote(msg) {
    if (!box) {
      box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 86px);transform:translateX(-50%);z-index:99999;max-width:88vw;' +
        'background:#C96B50;color:#fff;font:700 15px/1.45 -apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;padding:13px 18px;border-radius:16px;' +
        'box-shadow:0 10px 28px rgba(0,0,0,.35);white-space:pre-line;text-align:center;word-break:keep-all;width:max-content;min-width:min(320px,88vw);transition:opacity .25s;opacity:0;pointer-events:none';
      document.body.appendChild(box);
    }
    box.textContent = msg; box.style.opacity = '1';
    clearTimeout(h); h = setTimeout(() => { box.style.opacity = '0'; }, 4200);
  }
  const route = () => (location.hash.replace(/^#\/?/, '').split(/[-/?]/)[0] || 'home');
  function check() { if (!navigator.onLine && NOTE[route()]) showNote(NOTE[route()]); }
  addEventListener('hashchange', check);
  addEventListener('load', () => setTimeout(check, 600));
  addEventListener('offline', () => { if (NOTE[route()]) check(); });
  document.addEventListener('click', (e) => {
    if (navigator.onLine) return;
    const b = e.target.closest('button, a'); if (!b) return;
    const t = (b.textContent || '').trim();
    if (/^(일반 지도|위성)/.test(t)) showNote('📵 이 기능은 온라인에서만 가능합니다.\n지금은 내장 지형 지도를 써 주세요.');
  }, true);
})();
