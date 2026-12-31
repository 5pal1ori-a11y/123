/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require("playwright");
const [out, count, list] = [process.argv[2], Number(process.argv[3]), JSON.parse(process.argv[4])];
(async () => {
  const b = await chromium.launch({ args: ["--no-proxy-server", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  await Promise.all(list.map(async (name) => {
    const p = await b.newPage({ viewport: { width: 1000, height: 400 } });
    p.on("pageerror", (e) => console.log(name, "pageerror", e.message));
    await p.goto("http://127.0.0.1:8765/scripts/promo/index.html");
    await p.evaluate(() => window.__ready);
    if (name === "rank-bg") {
      await p.evaluate(() => { window.setup("invite", true); document.querySelector(".glass").innerHTML = ""; });
      await p.screenshot({ path: `${out}/${name}.png` });
      return;
    }
    await p.evaluate((n) => window.setup(n), name);
    for (let i = 0; i < count; i++) {
      await p.evaluate((t) => window.frame(t), i / count);
      await p.screenshot({ path: `${out}/${name}-${String(i).padStart(3, "0")}.png` });
    }
  }));
  await b.close();
})();
