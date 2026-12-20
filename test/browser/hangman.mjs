// Click-through for hangman/. Run: node dev/browser-test.mjs hangman
const ev = (t, id, prop = 'textContent') => t.ev(`document.getElementById('${id}').${prop}`);
const word = (t) => t.ev(`JSON.parse(localStorage.getItem('hangman:game')).word`);
const slots = (t) => t.ev(`[...document.querySelectorAll('.slot')].map((s) => s.textContent || '_').join('')`);

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());

  const w1 = await word(t);
  t.check('a word is in play', /^[a-z]{4,10}$/.test(w1), w1);
  t.check('category hint shown', (await ev(t, 'category')).length > 0);
  t.check('one slot per letter', (await slots(t)) === '_'.repeat(w1.length));

  // Win by keyboard: type each distinct letter.
  const letters = [...new Set(w1)];
  await t.key(letters[0]);
  t.check('a right letter by keyboard shows up', (await slots(t)).includes(letters[0].toUpperCase()));
  await t.key(letters[0]);
  t.check('a repeat is not a mistake', (await ev(t, 'status')).includes('already'));
  for (const l of letters.slice(1)) await t.key(l);
  t.check('word solved: win', (await ev(t, 'status')).includes('You got it'), await ev(t, 'status'));
  t.check('wins and streak count', (await ev(t, 'wins')) === '1' && (await ev(t, 'streak')) === '1');
  t.check('letters locked after the game', await t.ev(`[...document.querySelectorAll('.letter')].every((b) => b.disabled)`));

  // Enter on the focused home link is the link's, not "next word".
  await t.ev(`(() => { const a = document.querySelector('a[data-home]'); a.setAttribute('href', '#home'); a.focus(); })()`);
  await t.key('Enter');
  t.check('Enter on the home link follows it, keeps the word', (await word(t)) === w1 && await t.ev('location.hash') === '#home');
  await t.ev('document.activeElement.blur()');

  // Enter moves on; lose by clicking wrong letters.
  await t.key('Enter');
  const w2 = await word(t);
  t.check('Enter gives a different word', w2 !== w1, `${w1} → ${w2}`);
  const wrong = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !w2.includes(l)).slice(0, 6);
  for (let i = 0; i < 5; i++) await t.click(`.letter[data-letter="${wrong[i]}"]`);
  t.check('five misses: five balloons popped', await t.ev(`document.querySelectorAll('.balloon.is-popped').length`) === 5);
  t.check('the missed letter is marked', await t.ev(`document.querySelector('.letter[data-letter="${wrong[0]}"]').classList.contains('is-miss')`));

  // Reload in the middle: the same game comes back.
  await t.go(t.url());
  t.check('reload resumes the game', (await word(t)) === w2 && await t.ev(`document.querySelectorAll('.balloon.is-popped').length`) === 5);
  await t.click(`.letter[data-letter="${wrong[5]}"]`);
  t.check('sixth miss: lost, word revealed', (await ev(t, 'status')).includes(w2.toUpperCase()) && (await slots(t)) === w2.toUpperCase());
  t.check('loss counted, streak reset', (await ev(t, 'losses')) === '1' && (await ev(t, 'streak')) === '0' && (await ev(t, 'best')) === '1');

  await t.go(t.url());
  t.check('stats persist across reload', (await ev(t, 'wins')) === '1' && (await ev(t, 'losses')) === '1');
  const used = await t.ev(`JSON.parse(localStorage.getItem('hangman:used'))`);
  t.check('used words are remembered', used.includes(w1) && used.includes(w2), used.join(','));

  // Skipping a started word is a loss.
  await t.click('#new-game');
  const w3 = await word(t);
  const miss = 'abcdefghijklmnopqrstuvwxyz'.split('').find((l) => !w3.includes(l));
  await t.key(miss);
  await t.click('#new-game');
  t.check('skipping a started word counts as a loss', (await ev(t, 'losses')) === '2');
  t.check('non-letter keys do nothing', await (async () => { await t.key('5'); return t.ev(`JSON.parse(localStorage.getItem('hangman:game')).guessed.length`); })() === 0);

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
