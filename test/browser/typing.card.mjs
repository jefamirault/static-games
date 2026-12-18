// Card screenshot: a 60-second round part-way through, with one mistake
// and a few past results.
export default async function (t) {
  const now = Date.now();
  const past = [[71, 97, '60'], [68, 95, '30'], [74, 98, 'passage'], [65, 94, '60'], [70, 96, '15']]
    .map(([net, accuracy, mode], i) => ({ net, gross: net + 3, accuracy, mode, at: new Date(now - i * 3600e3).toISOString() }));
  await t.ev(`localStorage.setItem('typing:history', ${JSON.stringify(JSON.stringify(past))})`);
  await t.ev(`localStorage.setItem('typing:best', '74')`);
  await t.ev(`localStorage.setItem('typing:mode', '"60"')`);
  await t.go(t.url());
  const p = await t.ev(`document.getElementById('text').textContent`);
  await t.click('#box');
  await t.send('Input.insertText', { text: p.slice(0, 60) });
  await t.send('Input.insertText', { text: p[60] === 'x' ? 'q' : 'x' });
  await t.sleep(1500);
  await t.send('Input.insertText', { text: p.slice(61, 112) });
  await t.sleep(16000); // a believable ~70 WPM by the time of the screenshot
}
