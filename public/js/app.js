import { h, clear, toast } from './ui.js';
import * as store from './store.js';
import { startRouter, navigate } from './router.js';

function renderAccount() {
  const box = document.getElementById('account');
  const user = store.getUser();
  if (!user) {
    clear(box, h('a', { class: 'btn btn-outline', href: '/auth', 'data-link': '' }, 'Sign in'));
    return;
  }
  clear(box,
    h('span', { class: 'who', title: user.email }, user.name || user.email),
    h('button', {
      class: 'btn btn-outline', onclick: async () => {
        await store.logout();
        toast('Signed out');
        if (location.pathname === '/auth') navigate('/');
      },
    }, 'Sign out'));
}

store.on('user', renderAccount);
store.on('notice', (msg) => toast(msg, { ms: 4000 }));

renderAccount();
store.init().then(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('signin') === 'google') {
    toast(store.getUser() ? 'Signed in with Google' : 'Google sign-in failed', { error: !store.getUser() });
    history.replaceState(null, '', location.pathname);
  } else if (params.get('signin') === 'error') {
    toast(params.get('reason') || 'Sign-in failed', { error: true });
    history.replaceState(null, '', location.pathname);
  }
});
startRouter();
