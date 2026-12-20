// Card screenshot: a random soup some 80 generations in, when it has
// broken up into oscillators, still lifes and the odd glider.
export default async function (t) {
  await t.ev(`localStorage.setItem('life:settings', JSON.stringify({ speed: 60, wrap: true }))`);
  await t.go(t.url());
  await t.click('#random');
  for (let i = 0; i < 80; i++) await t.key('s');
}
