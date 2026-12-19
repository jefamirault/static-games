// Click-through for mines/. Run: node dev/browser-test.mjs mines
// window.MinesPage exposes the live game (see the header of mines/mines.js).
const G = 'window.MinesPage.game';
const text = (id) => `document.getElementById('${id}').textContent`;
const cell = (i) => `document.querySelectorAll('.cell')[${i}]`;

export default async function (t) {
  // A real mouse press on cell i (left or right button).
  const mouse = async (i, button = 'left') => {
    const [x, y] = await t.ev(`(() => { const c = ${cell(i)}; c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await t.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1, buttons: button === 'right' ? 2 : 1 });
    }
  };
  // A synthetic touch press held for `ms`.
  const touchHold = (i, ms) => t.ev(`new Promise((done) => {
    const c = ${cell(i)};
    const r = c.getBoundingClientRect();
    const o = { clientX: r.left + 5, clientY: r.top + 5, pointerId: 9, pointerType: 'touch', button: 0, bubbles: true };
    c.dispatchEvent(new PointerEvent('pointerdown', o));
    setTimeout(() => { c.dispatchEvent(new PointerEvent('pointerup', o)); c.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); done(); }, ${ms});
  })`);
  // First safe closed non-mine / mine index.
  const find = (what) => t.ev(`${G}.cells.findIndex((c) => !c.open && !c.flag && ${what === 'mine' ? 'c.mine' : '!c.mine'})`);

  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url('?seed=11'));

  t.check('Beginner: 81 squares, 10 mines left, time 0', await t.ev(`document.querySelectorAll('.cell').length`) === 81 && await t.ev(text('left')) === '10' && await t.ev(text('time')) === '0');

  // Review #1: flag a square, then click it in Reveal mode, before any open:
  // nothing is placed and the clock doesn't start.
  await mouse(40, 'right');
  await mouse(40);
  await t.sleep(1100);
  t.check('clicking a flag before the first open starts nothing', await t.ev(`${G}.started`) === false && await t.ev(text('time')) === '0' && await t.ev(`${G}.opened`) === 0);
  await mouse(40, 'right');

  // First click: safe, opens an area, starts the timer.
  await mouse(40);
  t.check('first click is safe and opens an area', !(await t.ev(`${G}.over`)) && await t.ev(`${G}.opened`) > 1);
  t.check('first click is a zero with no mines around', await t.ev(`${G}.cells[40].count`) === 0);
  await t.sleep(1300);
  t.check('timer runs', Number(await t.ev(text('time'))) >= 1);

  // Right-click flags and unflags, and the counter follows.
  const m = await find('mine');
  await mouse(m, 'right');
  t.check('right-click flags', await t.ev(`${G}.cells[${m}].flag`) && await t.ev(text('left')) === '9' && await t.ev(`${cell(m)}.getAttribute('aria-label')`).then((l) => l.endsWith('flagged')));
  await mouse(m);
  t.check('a click on a flag does nothing', !(await t.ev(`${G}.over`)));
  await mouse(m, 'right');
  t.check('right-click again unflags', !(await t.ev(`${G}.cells[${m}].flag`)) && await t.ev(text('left')) === '10');

  // Flag tool.
  await t.ev(`document.querySelector('[data-flag=true]').click()`);
  await mouse(m);
  t.check('Flag tool: a tap flags', await t.ev(`${G}.cells[${m}].flag`));
  await t.ev(`document.querySelector('[data-flag=false]').click()`);

  // Long press (touch) flags, and its click doesn't also open the square.
  const safe = await find('safe');
  await touchHold(safe, 600);
  t.check('long press flags without opening', await t.ev(`${G}.cells[${safe}].flag && !${G}.cells[${safe}].open`));
  await t.ev(`(() => { const c = ${cell(safe)}; const o = { pointerId: 9, pointerType: 'touch', bubbles: true }; c.dispatchEvent(new PointerEvent('pointerdown', o)); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); c.dispatchEvent(new PointerEvent('pointerup', o)); })()`);
  t.check('a touch contextmenu does not flag a second time', await t.ev(`${G}.cells[${safe}].flag`));
  await touchHold(safe, 80);
  t.check('a short tap is a normal press (opens nothing on a flag)', await t.ev(`${G}.cells[${safe}].flag && !${G}.cells[${safe}].open`));
  await mouse(safe, 'right');

  // Chording: find an open number, flag exactly its mines, press it.
  const chordAt = await t.ev(`(() => {
    const g = ${G};
    const nb = (i) => window.Mines.neighbours(g, i);
    return g.cells.findIndex((c, i) => c.open && c.count > 0 && nb(i).some((n) => !g.cells[n].open && !g.cells[n].mine && !g.cells[n].flag));
  })()`);
  await t.ev(`(() => { const g = ${G}; window.Mines.neighbours(g, ${chordAt}).forEach((n) => { if (g.cells[n].mine && !g.cells[n].flag) window.Mines.toggleFlag(g, n); else if (!g.cells[n].mine && g.cells[n].flag) window.Mines.toggleFlag(g, n); }); })()`);
  const before = await t.ev(`${G}.opened`);
  await mouse(chordAt);
  t.check('clicking a satisfied number opens its neighbours (chord)', await t.ev(`${G}.opened`) > before && !(await t.ev(`${G}.over`)), chordAt);

  // Keyboard: arrows move focus, F flags, Space opens.
  const target = await t.ev(`${G}.cells.findIndex((c, i) => i % 9 > 0 && i < 72 && !c.open && !c.flag && !c.mine)`);
  const tx = target % 9, ty = Math.floor(target / 9);
  await t.ev(`${cell(0)}.focus()`);
  for (let k = 0; k < tx; k++) await t.key('ArrowRight');
  for (let k = 0; k < ty; k++) await t.key('ArrowDown');
  t.check('arrows move the focus', await t.ev(`document.activeElement.dataset.i`) === String(target));
  t.check('roving tabindex follows', await t.ev(`document.querySelectorAll('.cell[tabindex="0"]').length`) === 1 && await t.ev(`document.activeElement.tabIndex`) === 0);
  await t.key('f');
  t.check('F flags the focused square', await t.ev(`${G}.cells[${target}].flag`));
  await t.key('f');
  await t.key(' ');
  t.check('Space opens the focused square', await t.ev(`${G}.cells[${target}].open`));

  // Win by opening every safe square.
  await t.ev(`${G}.cells.forEach((c, i) => { if (!c.mine && !c.open) { if (c.flag) window.Mines.toggleFlag(${G}, i); } })`);
  for (let k = 0; k < 81; k++) {
    const i = await find('safe');
    if (i < 0 || await t.ev(`${G}.over`)) break;
    await t.ev(`${cell(i)}.click()`);
  }
  t.check('opening every safe square wins', await t.ev(`${G}.won`) && (await t.ev(text('status'))).startsWith('Cleared in'));
  t.check('mines left reads 0 after a win', await t.ev(text('left')) === '0');
  const best = await t.ev(text('best'));
  t.check('best time recorded', /^\d+\.\d$/.test(best) && best === await t.ev(text('time')), best);
  const frozen = await t.ev(text('time'));
  await t.sleep(1100);
  t.check('timer stops at the end', await t.ev(text('time')) === frozen);

  // Lose: new game, open safely, then open a mine.
  await t.key('n');
  t.check('N starts a new game', await t.ev(`${G}.started`) === false && await t.ev(text('time')) === '0');
  await t.ev(`${cell(0)}.click()`);
  const mine = await find('mine');
  await t.ev(`${cell(mine)}.click()`);
  t.check('opening a mine loses and shows the mines', await t.ev(`${G}.over && !${G}.won`) && await t.ev(`${cell(mine)}.classList.contains('is-exploded')`) && await t.ev(`document.querySelectorAll('.cell .mine-icon').length`) === 10);
  t.check('loss announced', (await t.ev(text('status'))).includes('mine'));

  // Persistence: level and best time.
  await t.ev(`document.querySelector('[data-level=expert]').click()`);
  t.check('Expert: 30 × 16, 99 mines', await t.ev(`document.querySelectorAll('.cell').length`) === 480 && await t.ev(text('left')) === '99');
  await t.go(t.url('?seed=11'));
  t.check('level persists', await t.ev(`document.querySelector('[data-level=expert]').getAttribute('aria-pressed')`) === 'true');
  t.check('best is per level', await t.ev(text('best')) === '–');
  await t.ev(`document.querySelector('[data-level=beginner]').click()`);
  t.check('best time persists', await t.ev(text('best')) === best);

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    for (const level of ['beginner', 'expert']) {
      await t.go(t.url());
      await t.ev(`document.querySelector('[data-level=${level}]').click()`);
      t.check(`fits ${w}px (${level})`, await t.fitsWidth());
      if (w === 320) t.check(`no page overflow at 320px (${level}): scrollWidth <= 320`, await t.ev('document.documentElement.scrollWidth') <= 320, await t.ev('document.documentElement.scrollWidth'));
    }
    t.check(`expert scrolls inside its panel at ${w}px`, await t.ev(`(() => { const w = document.querySelector('.board-wrap'); return w.scrollWidth > w.clientWidth; })()`));
    await t.ev(`document.querySelector('[data-level=beginner]').click()`);
    t.check(`beginner needs no scrolling at ${w}px`, await t.ev(`(() => { const w = document.querySelector('.board-wrap'); return w.scrollWidth <= w.clientWidth; })()`));
  }
}
