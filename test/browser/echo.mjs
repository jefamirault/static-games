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

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.go(t.url());
    t.check(`fits ${w}px`, await t.fitsWidth());
  }
}
