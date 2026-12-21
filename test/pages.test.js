// Mount every page in a tiny fake DOM and click through the main actions, so a
// broken page fails CI and not only the browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom, byText, change } from './helpers/fakedom.js';

const document = installDom();
const main = document.getElementById('main');

async function mount(load) {
  const mod = await load();
  main.replaceChildren();
  const cleanup = mod.mount(main);
  assert.equal(typeof cleanup, 'function', 'mount returns a cleanup function');
  return cleanup;
}
const click = (tag, text) => {
  const [el] = byText(main, tag, text);
  assert.ok(el, `no ${tag} with "${text}"`);
  el.click();
};

test('division designer mounts, shows stats and loads old designs', async () => {
  const cleanup = await mount(() => import('../public/js/pages/division.js'));
  assert.match(main.textContent, /Division stats/i);
  assert.match(main.textContent, /Soft attack/);
  click('button', '14/4 Assault');
  assert.match(main.textContent, /14\/4 Assault/);
  const { normalize } = await import('../public/js/pages/division.js');
  const old = normalize({ name: 'Old', year: 1939, support: ['ENG', null, null, null, null], grid: [['INF', 'INF'], ['ART']] });
  assert.equal(old.support[0], 'engineer');
  assert.equal(old.grid[0][0], 'infantry');
  cleanup();
});

test('tank, plane and ship designers mount and auto-fill', async () => {
  const { page } = await import('../public/js/pages/equipment.js');
  for (const kind of ['tank', 'plane', 'ship']) {
    const cleanup = await mount(async () => page(kind));
    assert.match(main.textContent, new RegExp(`${kind} stats`, 'i'));
    click('button', 'Auto-fill');
    assert.ok(main.querySelectorAll('.mod-btn').length > 0, `${kind} has module slots`);
    cleanup();
  }
});

test('doctrines page switches grand doctrine', async () => {
  const cleanup = await mount(() => import('../public/js/pages/doctrines.js'));
  const choice = main.querySelectorAll('.doc-choice')[1];
  assert.ok(choice);
  choice.click();
  assert.equal(main.querySelectorAll('.doc-choice')[1].getAttribute('aria-pressed'), 'true');
  cleanup();
});

test('land battle: generals, experience and a fight', async () => {
  const cleanup = await mount(() => import('../public/js/pages/battle.js'));
  assert.match(main.textContent, /Awaiting orders/i);
  const add = main.querySelectorAll('select').find((s) => (s.getAttribute('aria-label') ?? '').startsWith('Add a trait to the attacker'));
  change(add, 'panzer_leader');
  assert.match(main.textContent, /Panzer Leader/);
  const exp = main.querySelector('#defender-exp');
  change(exp, 'elite');
  click('button', 'Fight battle');
  assert.ok(main.querySelector('.odds'), 'odds panel');
  const log = main.querySelectorAll('.log li').map((li) => li.textContent);
  assert.ok(log.some((l) => /1 trait/.test(l)));
  assert.ok(log.some((l) => /elite troops/.test(l)));
  assert.ok(log.some((l) => /Result/.test(l)));
  cleanup();
});

test('air and naval battles fight and report', async () => {
  const { page } = await import('../public/js/pages/airnaval.js');
  for (const mode of ['air', 'naval']) {
    const cleanup = await mount(async () => page(mode));
    assert.ok(main.querySelector('.battle-tabs'));
    click('button', mode === 'air' ? 'Add a wing' : 'Add ships');
    click('button', 'Fight battle');
    assert.ok(main.querySelector('.odds'), `${mode} odds`);
    assert.ok(main.querySelectorAll('.log li').length >= 2, `${mode} log`);
    assert.match(main.querySelector('.report-head').textContent, /(win|Contested|Indecisive)/);
    cleanup();
  }
});
