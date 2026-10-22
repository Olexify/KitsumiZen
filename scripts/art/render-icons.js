// Renders icons/icon.svg to the PNG sizes the manifest uses. Needs Playwright + Chromium.
// Usage: node scripts/art/render-icons.js   (set CHROME_PATH to use a specific Chromium)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

(async () => {
  const dir = path.resolve(__dirname, "..", "..", "icons");
  const svg = fs.readFileSync(path.join(dir, "icon.svg")).toString("base64");
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  for (const size of [16, 32, 48, 128]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<body style="margin:0"><img src="data:image/svg+xml;base64,${svg}" style="width:${size}px;height:${size}px;display:block"></body>`);
    await page.screenshot({ path: path.join(dir, `icon${size}.png`), omitBackground: true });
    await page.close();
  }
  await browser.close();
  console.log("rendered icons");
})();
