// Click-through for life/. Run: node dev/browser-test.mjs life
const num = (t, id) => t.ev(`Number(document.getElementById('${id}').textContent)`);

// Press and drag on the canvas, from cell (x0, y0) to (x1, y1).
async function drag(t, x0, y0, x1, y1) {
  const box = await t.ev(`(() => { const r = document.getElementById('world').getBoundingClientRect(); return [r.left, r.top, r.width / 200, r.height / 120]; })()`);
  const pt = (x, y) => ({ x: box[0] + (x + 0.5) * box[2], y: box[1] + (y + 0.5) * box[3] });
  const a = pt(x0, y0), b = pt(x1, y1);
  await t.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', buttons: 1, clickCount: 1 });
  await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: b.x, y: b.y, button: 'left', buttons: 1 });
  await t.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', buttons: 0, clickCount: 1 });
  await t.sleep(50);
}

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());

  t.check('starts with the glider gun', (await num(t, 'population')) === 36 && (await num(t, 'generation')) === 0);
  const dpr = await t.ev(`document.getElementById('world').width / document.getElementById('world').clientWidth`);
  t.check('canvas backing store matches the pixel ratio', Math.abs(dpr - (await t.ev('devicePixelRatio'))) < 0.02, dpr);

  await t.key('c');
  t.check('C clears', (await num(t, 'population')) === 0);

  // A drag draws a line; with no gaps even though only one move is sent.
  await drag(t, 10, 10, 12, 10);
  t.check('dragging draws a row of three', (await num(t, 'population')) === 3);
  await drag(t, 11, 10, 11, 10);
  t.check('clicking a live cell erases it', (await num(t, 'population')) === 2);
  await drag(t, 11, 10, 11, 10);

  // Blinker: S and → step; it flips and back.
  await t.key('s');
  t.check('S steps one generation', (await num(t, 'generation')) === 1 && (await num(t, 'population')) === 3);
  await t.key('ArrowRight');
  t.check('→ steps too', (await num(t, 'generation')) === 2);

  // Space plays; it runs on its own; Space again pauses.
  await t.ev(`(() => { const s = document.getElementById('speed'); s.value = 60; s.dispatchEvent(new Event('input')); })()`);
  await t.ev(`document.activeElement.blur()`);
  await t.key(' ');
  await t.sleep(600);
  await t.key(' ');
  const gen = await num(t, 'generation');
  t.check('Space plays and pauses', gen > 10, gen);
  await t.sleep(300);
  t.check('paused means paused', (await num(t, 'generation')) === gen);

  // Presets go in the centre; the glider keeps 5 cells as it flies.
  await t.click('[data-pattern="glider"]');
  t.check('preset resets the generation', (await num(t, 'generation')) === 0 && (await num(t, 'population')) === 5);
  for (let i = 0; i < 8; i++) await t.click('#step');
  t.check('Step button: the glider flies on', (await num(t, 'generation')) === 8 && (await num(t, 'population')) === 5);
  await t.click('[data-pattern="pulsar"]');
  t.check('pulsar preset', (await num(t, 'population')) === 48);

  await t.click('#random');
  const pop = await num(t, 'population');
  t.check('random fill', pop > 3000 && pop < 9000, pop);
  await t.click('#play');
  t.check('Play button toggles to Pause', (await t.ev(`document.getElementById('play').textContent`)) === 'Pause');
  await t.click('#play');

  // Settings persist.
  await t.click('#wrap');
  await t.go(t.url());
  t.check('speed and wrap persist', (await t.ev(`document.getElementById('speed').value`)) === '60' && !(await t.ev(`document.getElementById('wrap').checked`)));

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true, scale: 2 });
    await t.go(t.url());
    t.check(`fits ${w}px`, await t.fitsWidth());
    // fitsWidth() compares with innerWidth, which mobile emulation can widen
    // to fit overflowing content: check the real width too.
    if (w === 320) {
      const sw = await t.ev('document.documentElement.scrollWidth');
      t.check('no horizontal overflow at 320px', sw <= 320, sw);
    }
    t.check(`crisp at 2x on ${w}px`, await t.ev(`document.getElementById('world').width`) === Math.round(2 * await t.ev(`document.getElementById('world').clientWidth`)));
  }
}
