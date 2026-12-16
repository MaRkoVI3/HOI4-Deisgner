import { h, clear, toast } from '../ui.js';
import * as store from '../store.js';
import { navigate } from '../router.js';

export function mount(root) {
  let mode = 'signin';
  const panel = h('section', { class: 'panel auth' });
  root.append(panel);

  function render() {
    const user = store.getUser();
    if (user) {
      clear(panel,
        h('h2', {}, 'Signed in'),
        h('p', { class: 'lead' }, `You are signed in as ${user.email}. Your designs and doctrine are saved on this server.`),
        h('div', { class: 'actions', style: { marginTop: '18px' } },
          h('a', { class: 'btn btn-primary', href: '/', 'data-link': '' }, 'Open the designer'),
          h('button', { class: 'btn', onclick: async () => { await store.logout(); toast('Signed out'); } }, 'Sign out')));
      return;
    }
    const isUp = mode === 'signup';
    const err = h('p', { class: 'form-error', role: 'alert' });
    const email = h('input', { class: 'input', type: 'email', name: 'email', placeholder: 'Email', 'aria-label': 'Email', autocomplete: 'email', required: true });
    const name = isUp ? h('input', { class: 'input', type: 'text', name: 'name', placeholder: 'Display name (optional)', 'aria-label': 'Display name', autocomplete: 'nickname', maxLength: 60 }) : null;
    const password = h('input', {
      class: 'input', type: 'password', name: 'password', placeholder: 'Password', 'aria-label': 'Password',
      autocomplete: isUp ? 'new-password' : 'current-password', required: true, minLength: isUp ? 8 : 1,
    });
    const submit = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, isUp ? 'Create account' : 'Sign in');
    const form = h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = '';
        submit.disabled = true;
        try {
          if (isUp) await store.register(email.value.trim(), password.value, name.value.trim());
          else await store.login(email.value.trim(), password.value);
          toast(isUp ? 'Account created' : 'Signed in');
          navigate('/');
        } catch (ex) {
          err.textContent = ex.message;
        } finally {
          submit.disabled = false;
        }
      },
    }, email, name, password, isUp && h('p', { class: 'note', style: { margin: 0 } }, 'At least 8 characters.'), err, submit);

    const google = store.getConfig().google;
    clear(panel,
      h('h2', {}, isUp ? 'Create account' : 'Sign in'),
      h('p', { class: 'lead' }, 'Keep your divisions and equipment on every device.'),
      google && h('a', { class: 'btn btn-block', href: '/api/auth/google', style: { marginTop: '18px' } }, googleLogo(), 'Continue with Google'),
      google && h('div', { class: 'or' }, 'or'),
      !google && h('div', { style: { height: '14px' } }),
      form,
      h('p', { style: { textAlign: 'center', marginTop: '16px' } },
        h('button', { class: 'link-btn', onclick: () => { mode = isUp ? 'signin' : 'signup'; render(); } },
          isUp ? 'Already have an account? Sign in' : 'No account? Create one')));
  }

  const offs = [store.on('user', render)];
  render();
  return () => offs.forEach((f) => f());
}

function googleLogo() {
  const s = h('span', { style: { display: 'contents' } });
  s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z"/></svg>';
  return s.firstChild;
}
