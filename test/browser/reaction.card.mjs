// Card screenshot: three tries into a round, with a history of earlier
// tries filling the histogram. The tries are real: the script waits for
// green, then presses after a human-like pause.
export default async function (t) {
  await t.ev(`(() => {
    let a = 7;
    const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
    const times = [];
    for (let i = 0; i < 85; i++) {
      const g = (rnd() + rnd() + rnd() + rnd() - 2) * 70; // roughly bell-shaped
      times.push(Math.max(181, Math.round(262 + g + (rnd() < 0.1 ? 120 * rnd() : 0))));
    }
    localStorage.setItem('reaction:history', JSON.stringify({ times, rounds: [281, 266, 259, 271, 248, 263] }));
  })()`);
  await t.go(t.url());
  for (const react of [245, 222, 266]) {
    await t.key(' ');
    for (let i = 0; i < 400 && await t.ev(`document.getElementById('stage').dataset.phase`) !== 'go'; i++) await t.sleep(20);
    await t.sleep(react);
    await t.key(' ');
  }
}
