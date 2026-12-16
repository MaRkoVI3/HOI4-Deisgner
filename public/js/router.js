// History-API router. Pages are modules exporting mount(root) -> cleanup().

const routes = {
  '/': { load: () => import('./pages/division.js'), title: 'General Staff — HOI4 Division Designer' },
  '/tanks': { load: () => import('./pages/equipment.js').then((m) => m.page('tank')), title: 'Tank Designer — General Staff HOI4' },
  '/planes': { load: () => import('./pages/equipment.js').then((m) => m.page('plane')), title: 'Plane Designer — General Staff HOI4' },
  '/ships': { load: () => import('./pages/equipment.js').then((m) => m.page('ship')), title: 'Ship Designer — General Staff HOI4' },
  '/doctrines': { load: () => import('./pages/doctrines.js'), title: 'Doctrines — General Staff HOI4' },
  '/battle': { load: () => import('./pages/battle.js'), title: 'Land Battle Simulator — General Staff HOI4' },
  '/auth': { load: () => import('./pages/auth.js'), title: 'Sign in — General Staff' },
};

let cleanup = null;
let token = 0;

export async function render() {
  const my = ++token;
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const route = routes[path] ?? routes['/'];
  if (!routes[path]) history.replaceState(null, '', '/');
  const page = await route.load();
  if (my !== token) return;
  cleanup?.();
  const main = document.getElementById('main');
  main.replaceChildren();
  document.title = route.title;
  for (const a of document.querySelectorAll('.nav a')) {
    a.classList.toggle('active', a.getAttribute('href') === path);
    if (a.getAttribute('href') === path) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  cleanup = page.mount(main) ?? null;
  window.scrollTo(0, 0);
}

export function navigate(path) {
  if (path === location.pathname + location.search) return;
  history.pushState(null, '', path);
  render();
}

export function startRouter() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-link]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(a.getAttribute('href'));
  });
  window.addEventListener('popstate', render);
  render();
}
