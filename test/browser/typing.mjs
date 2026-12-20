// Click-through for typing/. Run: node dev/browser-test.mjs typing
const text = (t, id) => t.ev(`document.getElementById('${id}').textContent`);
const target = (t) => t.ev(`document.getElementById('text').textContent`);
const typeText = (t, s) => t.send('Input.insertText', { text: s });

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());

  t.check('30s is the default', await t.ev(`document.querySelector('[data-mode="30"]').getAttribute('aria-pressed')`) === 'true' && (await text(t, 'time')) === '0:30');
  t.check('timed text is long enough', (await target(t)).length >= 600);

  await t.click('[data-mode="passage"]');
  const p = await target(t);
  t.check('passage mode shows one passage', p.length > 100 && p.length < 400, p.length);
  t.check('one span per character', await t.ev(`document.getElementById('text').children.length`) === p.length);

  // Typing with focus elsewhere goes to the box; the clock starts on it.
  await t.ev(`document.activeElement.blur()`);
  await t.key(p[0], { shift: p[0] !== p[0].toLowerCase() });
  t.check('first key lands in the box', await t.ev(`document.activeElement.id`) === 'input' && await t.ev(`document.getElementById('input').value`) === p[0]);
  t.check('passage clock still 0:00 right after the first key', (await text(t, 'time')) === '0:00', await text(t, 'time'));
  const wrongChar = p[1] === 'x' ? 'q' : 'x';
  await t.key(wrongChar);
  t.check('a wrong character is marked', await t.ev(`document.getElementById('text').children[1].classList.contains('is-bad')`));
  await t.key('Backspace');
  t.check('Backspace fixes it', await t.ev(`!document.getElementById('text').children[1].classList.contains('is-bad') && document.getElementById('input').value.length === 1`));
  await t.ev(`void 0`);
  // Arrow keys can't move the caret back into the text.
  await t.key('ArrowLeft');
  await t.key(p[1]);
  t.check('the caret stays at the end', await t.ev(`document.getElementById('input').value`) === p.slice(0, 2));

  await t.sleep(1200);
  await typeText(t, p.slice(2, 40));
  const live = Number(await text(t, 'wpm'));
  t.check('live WPM updates', live > 0, live);
  t.check('accuracy shows the corrected mistake', (await text(t, 'accuracy')) !== '100%', await text(t, 'accuracy'));
  await typeText(t, p.slice(40));
  const status = await text(t, 'status');
  t.check('finishing the passage ends the round', status.includes('WPM') && status.includes('A new best'), status);
  t.check('result in the history', await t.ev(`document.querySelectorAll('#history li:not(.empty)').length`) === 1);
  t.check('best WPM shown', /^\d+$/.test(await text(t, 'best')));
  await typeText(t, 'more');
  t.check('no typing after the end', await t.ev(`document.getElementById('input').value`) === p);

  await t.go(t.url());
  t.check('mode, history and best persist', await t.ev(`document.querySelector('[data-mode="passage"]').getAttribute('aria-pressed')`) === 'true' &&
    await t.ev(`document.querySelectorAll('#history li:not(.empty)').length`) === 1 && /^\d+$/.test(await text(t, 'best')));

  // A timed round ends on time.
  await t.click('[data-mode="15"]');
  const q = await target(t);
  await t.click('#box');
  await typeText(t, q.slice(0, 20));
  await t.key('Escape');
  t.check('Esc starts over', await t.ev(`document.getElementById('input').value`) === '' && (await text(t, 'time')) === '0:15');
  const r = await target(t);
  await typeText(t, r.slice(0, 30));
  await t.sleep(15400);
  t.check('15s round ends by itself', (await text(t, 'status')).includes('WPM') && (await text(t, 'time')) === '0:00');
  t.check('two results now', await t.ev(`document.querySelectorAll('#history li').length`) === 2);

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.go(t.url());
    t.check(`fits ${w}px`, await t.fitsWidth());
    // fitsWidth() compares with innerWidth, which mobile emulation can widen
    // to fit overflowing content: check the real width too.
    if (w === 320) {
      const sw = await t.ev('document.documentElement.scrollWidth');
      t.check('no horizontal overflow at 320px', sw <= 320, sw);
    }
  }
}
