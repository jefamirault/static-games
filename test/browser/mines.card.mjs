// Card screenshot: Intermediate mid-game, an opened area with flags on the
// mines around its edge, and a best time.
export default async function (t) {
  await t.ev(`localStorage.setItem('mines:best', JSON.stringify({ intermediate: 58400 }))`);
  await t.ev(`localStorage.setItem('mines:level', '"intermediate"')`);
  await t.go(t.url('?seed=21'));
  await t.ev(`document.querySelectorAll('.cell')[7 * 16 + 6].click()`);
  await t.ev(`(() => {
    const M = window.Mines, g = window.MinesPage.game;
    // Flag the mines that touch the open area, and open a few safe squares beside it.
    const edge = new Set();
    g.cells.forEach((c, i) => { if (c.open && c.count) M.neighbours(g, i).forEach((n) => { if (!g.cells[n].open) edge.add(n); }); });
    let opened = 0;
    [...edge].forEach((n) => {
      if (g.cells[n].mine) M.toggleFlag(g, n);
      else if (opened++ < 6) document.querySelectorAll('.cell')[n].click();
    });
    document.querySelectorAll('.cell')[0].click(); // let the page redraw (a no-op if it's closed far away)
  })()`);
  await t.sleep(3200);
}
