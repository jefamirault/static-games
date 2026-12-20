// Click-through for code-breaker/. Run: node dev/browser-test.mjs code-breaker
const status = `document.getElementById('status').textContent`;
const rowPegs = (row) => `[...document.querySelectorAll('.guess')[${row}].querySelectorAll('.guess-pegs .peg')].map((p) => p.textContent || '.').join('')`;
const pins = (row) => `(() => { const p = document.querySelectorAll('.guess')[${row}].querySelectorAll('.pin'); return [...p].filter((x) => x.classList.contains('pin--exact')).length + '/' + [...p].filter((x) => x.classList.contains('pin--partial')).length; })()`;
const secret = `[...document.querySelectorAll('#secret .peg')].map((p) => p.textContent).join('')`;

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());

  t.check('starts on 4 pegs, 6 colors, hidden code', await t.ev(secret) === '????' && await t.ev(`document.querySelectorAll('#palette button').length`) === 6);
  t.check('10 rows', await t.ev(`document.querySelectorAll('.guess').length`) === 10);

  // Click to place, click a placed peg to remove it, Delete button.
  for (const c of [1, 2, 3]) await t.click(`#palette button[data-color="${c - 1}"]`);
  t.check('clicks place pegs', await t.ev(rowPegs(0)) === '123.');
  await t.click('.guess.is-current .peg[data-color="1"]');
  t.check('clicking a placed peg removes it', await t.ev(rowPegs(0)) === '13..');
  await t.click('#undo');
  t.check('Delete removes the last peg', await t.ev(rowPegs(0)) === '1...');
  t.check('Check is disabled until the row is full', await t.ev(`document.getElementById('check').disabled`));

  // Keyboard: digits, Backspace, Enter.
  await t.key('Backspace');
  for (const k of ['1', '2', '3', '4']) await t.key(k);
  await t.key('5');
  t.check('a full row takes no more pegs', await t.ev(rowPegs(0)) === '1234');
  await t.key('Enter');
  t.check('Enter checks the guess', await t.ev(`document.querySelectorAll('.guess')[1].classList.contains('is-current')`));
  const [e, p] = (await t.ev(pins(0))).split('/').map(Number);
  t.check('feedback pins match the status', (await t.ev(status)).startsWith(`${e} right place, ${p} wrong place`), await t.ev(status));

  // Lose: nine more guesses of all 6s and 5s, then the code is shown.
  for (let g = 1; g < 10; g++) {
    for (const k of g % 2 ? ['6', '6', '6', '5'] : ['5', '5', '5', '6']) await t.key(k);
    await t.key('Enter');
    if (await t.ev(`document.getElementById('check').disabled && !document.querySelector('.guess.is-current')`)) break;
  }
  const lostOrWon = await t.ev(status);
  t.check('the game ends and shows the code', /^(Out of guesses|Cracked)/.test(lostOrWon) && /^[1-6]{4}$/.test(await t.ev(secret)), lostOrWon);
  t.check('a finished game counts as played', await t.ev(`document.getElementById('stat-played').textContent`) === '1');

  // Win: pin Math.random to 0 so the next secret is known (1111 with
  // repeats, 12345 without on 5 pegs).
  const { result } = await t.send('Page.addScriptToEvaluateOnNewDocument', { source: 'Math.random = () => 0;' });
  await t.go(t.url());
  for (const k of ['2', '2', '1', '1']) await t.key(k);
  await t.key('Enter');
  t.check('2211 against 1111 scores 2 exact, 0 partial', await t.ev(pins(0)) === '2/0');
  for (const k of ['1', '1', '1']) await t.key(k);
  await t.click('#palette button[data-color="0"]');
  await t.key('Enter'); // right after a palette click: checks, doesn't add a peg
  t.check('cracking the code wins', (await t.ev(status)) === 'Cracked in 2 guesses!' && await t.ev(secret) === '1111');
  t.check('record: played, cracked, best', await t.ev(`['stat-played', 'stat-won', 'stat-best'].map((id) => document.getElementById(id).textContent).join('/')`) === '2/1/2');
  await t.key('1');
  t.check('no input after the end', await t.ev(rowPegs(2)) === '.....'.slice(0, 4));

  // Options: 5 pegs / 8 colors without repeats.
  await t.ev(`document.querySelector('[data-variant=big]').click()`);
  await t.ev(`document.querySelector('[data-repeats=false]').click()`);
  t.check('5 pegs, 8 colors', await t.ev(`document.querySelectorAll('#palette button').length`) === 8 && await t.ev(secret) === '?????');
  for (const k of ['8', '7', '6', '5', '4']) await t.key(k);
  await t.key('Enter');
  t.check('87654 against 12345: 0 exact, 2 partial', await t.ev(pins(0)) === '0/2');
  t.check('the key hint follows the colors', await t.ev(`document.querySelector('.keys kbd:nth-of-type(2)').textContent`) === '8');
  await t.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier });

  await t.go(t.url());
  t.check('options and record persist', await t.ev(`document.querySelector('[data-variant=big]').getAttribute('aria-pressed') + document.querySelector('[data-repeats=false]').getAttribute('aria-pressed') + document.getElementById('stat-won').textContent`) === 'truetrue1');

  // Review item 1: Enter checks the guess after a real mouse click on an
  // option pill, and after filling the row from a focused palette button.
  // (The page is on 5 pegs here: the 4-peg pill goes first.)
  for (const pill of ['#variant button[data-variant="classic"]', '#repeats button[data-repeats="true"]']) {
    await t.click(pill);
    for (const k of ['1', '2', '3', '4']) await t.key(k);
    await t.key('Enter');
    t.check(`Enter checks after clicking ${pill}`, await t.ev(`document.querySelectorAll('.guess')[1].classList.contains('is-current')`) && await t.ev(rowPegs(0)) === '1234');
    await t.key('n');
  }
  await t.ev(`document.querySelector('#palette button[data-color="2"]').focus()`);
  for (let k = 0; k < 4; k++) await t.key('Enter');
  t.check('Enter on a focused palette button places pegs', await t.ev(rowPegs(0)) === '3333');
  await t.key('Enter');
  t.check('then Enter checks the guess', await t.ev(`document.querySelectorAll('.guess')[1].classList.contains('is-current')`));
  // This headless Chrome moves focus to <body> when the focused button
  // disables itself, but other browsers keep it on the disabled button. Put
  // activeElement there by hand and send Enter straight to the handler.
  for (const k of ['4', '4', '4', '4']) await t.key(k);
  await t.ev(`(() => {
    const b = document.querySelector('#palette button[data-color="3"]');
    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => b });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    delete document.activeElement;
  })()`);
  t.check('Enter checks the guess with focus left on a disabled palette button', await t.ev(`document.querySelectorAll('.guess')[2].classList.contains('is-current')`) && await t.ev(rowPegs(1)) === '4444');
  // Item 5: only placed pegs show the remove pointer.
  await t.key('1');
  t.check('empty slots in the current row have no pointer', await t.ev(`getComputedStyle(document.querySelector('.guess.is-current .peg:not([data-color])')).cursor`) !== 'pointer' && await t.ev(`getComputedStyle(document.querySelector('.guess.is-current .peg[data-color]')).cursor`) === 'pointer');

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.ev(`localStorage.setItem('code-breaker', JSON.stringify({ variant: 'big', repeats: true, stats: { played: 1234, won: 1000, best: 10 } }))`);
    await t.go(t.url());
    for (let g = 0; g < 10; g++) {
      for (const k of ['8', '8', '8', '8', '7']) await t.key(k);
      await t.key('Enter');
    }
    t.check(`${w}px: game over after 10 guesses`, await t.ev(`!document.querySelector('.guess.is-current') && document.querySelectorAll('.guess .peg[data-color]').length === 50`));
    // Compare with w itself: under mobile emulation Chrome widens
    // innerWidth to fit overflow, so scrollWidth <= innerWidth always holds.
    const sw = await t.ev(`Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)`);
    t.check(`fits ${w}px with 5 pegs, 8 colors, 10 guesses`, await t.fitsWidth() && sw <= w, `scrollWidth ${sw}`);
  }
}
