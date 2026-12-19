// Card screenshot: a game in progress on Hard with a running score.
export default async function (t) {
  await t.ev(`localStorage.setItem('four-in-a-row', JSON.stringify({ mode: 'computer', level: 'hard', score: { X: 3, O: 6, draw: 1 } }))`);
  await t.go(t.url());
  for (const c of [3, 2, 3, 4, 2]) {
    const open = await t.ev(`document.querySelectorAll('.col')[${c}].getAttribute('aria-disabled') !== 'true'`);
    await t.ev(`document.querySelectorAll('.col')[${open ? c : 1}].click()`);
    await t.sleep(1000);
  }
}
