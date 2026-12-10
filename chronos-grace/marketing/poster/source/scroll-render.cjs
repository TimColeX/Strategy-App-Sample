// node scroll-render.cjs <page.html> <out.png> <height> [hide-mid]: renders a poster page; prints the middle screen's box
const { chromium } = require("playwright");
const [src, out, h, hide] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: +h } });
  await p.goto("file://" + require("path").resolve(src)); await p.waitForTimeout(2500);
  if (hide) await p.addStyleTag({ content: ".burst{display:none}" });
  await p.screenshot({ path: out });
  const r = await p.evaluate(() => { const x = document.querySelector(".mid .frame img").getBoundingClientRect(); return { x: Math.round(x.left), y: Math.round(x.top), w: Math.round(x.width), h: Math.round(x.height) }; });
  const all = await p.evaluate(() => [...document.querySelectorAll(".ph,.foot,.intro,.cap")].map((e) => [e.className, Math.round(e.getBoundingClientRect().top), Math.round(e.getBoundingClientRect().bottom)]));
  console.log(JSON.stringify({ screen: r, all }));
  await b.close();
})();
