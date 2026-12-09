const { chromium } = require("playwright");
const [src, out, h] = process.argv.slice(2);
const CSS = `
body[data-on] .step{opacity:.32;transition:none}
body[data-on] .step.lit{opacity:1;border-color:rgba(245,176,65,.75);background:rgba(245,176,65,.10);box-shadow:0 0 0 1px rgba(245,176,65,.35),0 0 36px rgba(245,176,65,.28)}
body[data-on="all"] .qr{box-shadow:0 0 80px rgba(245,176,65,.55)}`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: +h } });
  await p.goto("file://" + src); await p.addStyleTag({ content: CSS }); await p.waitForTimeout(3000);
  for (const st of ["0", "1", "2", "3", "4", "all"]) {
    await p.evaluate((st) => {
      document.body.dataset.on = st;
      document.querySelectorAll(".lane").forEach((l) => l.querySelectorAll(".step").forEach((s, i) => s.classList.toggle("lit", st === "all" || String(i + 1) === st)));
    }, st);
    await p.screenshot({ path: `${out}-${st}.png` });
  }
  await b.close();
})();
