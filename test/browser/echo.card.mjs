// Card screenshot: mid-game, with one pad lit during playback.
export default async function (t) {
  await t.ev(`localStorage.setItem('echo:best', JSON.stringify({ normal: 14, strict: 9 }))`);
  await t.ev(`localStorage.setItem('echo:settings', JSON.stringify({ strict: false, sound: false }))`);
  await t.go(t.url());
  await t.ev(`(() => {
    document.getElementById('score').textContent = '7';
    document.getElementById('round').textContent = '8';
    document.getElementById('start').textContent = 'Restart';
    document.getElementById('status').textContent = 'Watch…';
    document.querySelector('.pad--1').classList.add('is-lit');
  })()`);
  // The screenshot tool waits 700 ms; keep the pad lit through it.
  await t.ev(`setInterval(() => document.querySelector('.pad--1').classList.add('is-lit'), 50)`);
}
