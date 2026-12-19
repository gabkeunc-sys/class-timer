// 기기에 따라 PC 화면(/)과 모바일 화면(/m/)으로 나눔
// ?pc 또는 ?m 으로 들어오면 그 화면을 기억하고, 이후에는 기억한 화면을 씀
(function () {
  var side = document.currentScript.getAttribute('data-side'); // 'pc' 또는 'm'
  var q = new URLSearchParams(location.search);
  var view = null;
  try {
    if (q.has('pc')) localStorage.setItem('ct_view', 'pc');
    else if (q.has('m')) localStorage.setItem('ct_view', 'm');
    view = localStorage.getItem('ct_view');
  } catch (e) {}
  var mobile = (navigator.userAgentData && navigator.userAgentData.mobile) ||
    /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
  var want = view || (mobile ? 'm' : 'pc');
  if (mobile) document.documentElement.classList.add('is-mobile');
  if (want === side) return;
  var file = location.pathname.split('/').pop();
  if (file === 'index.html') file = '';
  q.delete('pc');
  q.delete('m');
  var qs = q.toString().replace(/=(&|$)/g, '$1');
  var rest = (qs ? '?' + qs : '') + location.hash;
  location.replace((side === 'pc' ? 'm/' : '../') + file + rest);
})();
