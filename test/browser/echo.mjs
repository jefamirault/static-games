// Click-through for echo/. Run: node dev/browser-test.mjs echo
// The test learns the sequence the honest way: it watches which pad lights
// up during playback, polling the page until it's the player's turn.
const ARROW = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
const text = (t, id) => t.ev(`document.getElementById('${id}').textContent`);

async function watch(t) {
  await t.sleep(300); // let the flash of the player's last press fade
  const seen = [];
  let lit = -1;
  for (let i = 0; i < 2000; i++) {
    const s = await t.ev(`[document.getElementById('panel').dataset.phase, [...document.querySelectorAll('.pad')].findIndex((p) => p.classList.contains('is-lit'))]`);
    if (s[1] !== lit && s[1] >= 0) seen.push(s[1]);
    lit = s[1];
    if (s[0] === 'input') return seen;
    if (s[0] !== 'show') return seen;
    await t.sleep(15);
  }
  return seen;
}

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());

  t.check('idle at first', await t.ev(`document.getElementById('panel').dataset.phase`) === 'idle');
  await t.click('#start');
  let seq = await watch(t);
  t.check('round 1 shows one pad', seq.length === 1, seq.join(','));
  for (const p of seq) await t.key(String(p + 1));
  t.check('number keys echo it: score 1', (await text(t, 'score')) === '1');

  seq = await watch(t);
  t.check('round 2 shows two pads', seq.length === 2, seq.join(','));
  for (const p of seq) await t.click(`.pad--${p}`);
  t.check('clicks echo it: score 2', (await text(t, 'score')) === '2');

  seq = await watch(t);
  t.check('round 3 shows three pads', seq.length === 3, seq.join(','));
  for (const p of seq) await t.key(ARROW[p]);
  t.check('arrow keys echo it: score 3, best 3', (await text(t, 'score')) === '3' && (await text(t, 'best')) === '3');

  // Normal mode: a mistake replays the same sequence.
  seq = await watch(t);
  await t.key(String(((seq[0] + 1) % 4) + 1));
  t.check('a mistake says try again', (await text(t, 'status')).startsWith('Not quite'));
  const again = await watch(t);
  t.check('the same sequence is replayed', again.join(',') === seq.join(','), `${seq} / ${again}`);
  t.check('score kept after a mistake', (await text(t, 'score')) === '3');

  // Strict applies to the next game; a mistake there ends it.
  await t.click('#strict');
  t.check('strict waits for the next game', (await text(t, 'status')).includes('next game'));
  await t.click('#start');
  seq = await watch(t);
  t.check('restart: back to one step', seq.length === 1);
  await t.click(`.pad--${(seq[0] + 2) % 4}`);
  t.check('strict mistake: game over', (await text(t, 'status')).startsWith('Game over') && await t.ev(`document.getElementById('panel').dataset.phase`) === 'over');
  t.check('strict keeps its own best', (await text(t, 'best-label')) === 'Best (strict)' && (await text(t, 'best')) === '0');
  await t.key('1');
  t.check('pads ignored after game over', (await text(t, 'score')) === '0');

  await t.go(t.url());
  t.check('strict setting persists', await t.ev(`document.getElementById('strict').checked`));
  await t.click('#strict');
  t.check('normal best persists across reload', (await text(t, 'best')) === '3');
  await t.click('#sound');
  await t.go(t.url());
  t.check('sound off persists', !(await t.ev(`document.getElementById('sound').checked`)));
  await t.click('#start');
  seq = await watch(t);
  await t.key(String(seq[0] + 1));
  t.check('plays with sound off', (await text(t, 'score')) === '1');

  // Restart while a pad is lit: nothing stays lit into the new game.
  await t.click('#start');
  for (let i = 0; i < 100 && !(await t.ev(`!!document.querySelector('.pad.is-lit')`)); i++) await t.sleep(10);
  t.check('a pad is lit during playback', await t.ev(`!!document.querySelector('.pad.is-lit')`));
  await t.click('#start');
  t.check('Restart clears the lit pad', await t.ev(`!document.querySelector('.pad.is-lit, .pad.is-wrong')`));

  // A press dragged off the pad (no click) mustn't swallow the next
  // keyboard activation.
  const box = await t.ev(`(() => { const r = document.querySelector('.pad--0').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  await t.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box[0], y: box[1], button: 'left', buttons: 1, clickCount: 1 });
  await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5, button: 'left', buttons: 1 });
  await t.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 5, y: 5, button: 'left', buttons: 0, clickCount: 1 });
  seq = await watch(t);
  // Activate the same pad by keyboard. Right or wrong, the press must
  // count: the turn moves on (to the next round, or a replay).
  await t.ev(`document.querySelector('.pad--0').focus()`);
  await t.key('Enter');
  const after = await t.ev(`document.getElementById('panel').dataset.phase`);
  const said = await text(t, 'status');
  t.check('Enter on a focused pad works after a drag-off', after === 'show' && (seq[0] === 0 ? said.startsWith('Round 1') : said.startsWith('Not quite')), `${seq} / ${after} / ${said}`);

  // Audio the browser refuses: no unhandled rejection, and every gesture
  // tries to resume the suspended context again.
  const { result } = await t.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__resumes = 0;
    window.AudioContext = class {
      constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
      resume() { window.__resumes++; return Promise.reject(new Error('Audio refused')); }
      createOscillator() { return { type: '', frequency: { value: 0 }, connect: (n) => n, start() {}, stop() {} }; }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n) => n }; }
    };` });
  await t.ev(`localStorage.removeItem('echo:settings')`);
  await t.go(t.url());
  await t.click('#start');
  await t.sleep(100);
  const r1 = await t.ev('window.__resumes');
  await t.click('#sound');
  await t.click('#sound');
  await t.sleep(100);
  const r2 = await t.ev('window.__resumes');
  t.check('a suspended AudioContext is resumed on each gesture', r1 === 1 && r2 === 2, `${r1}, ${r2}`);
  t.check('a refused resume() is not an unhandled error', t.errors.length === 0, t.errors.join(' | '));
  await t.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier });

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
