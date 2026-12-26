// Asks the real Gemini a few typed questions through the page and prints the answers and reply times.
// It uses your free limit. Run: GEMINI_API_KEY=your-key npm run live-check
import { openChrome, PAGE } from "./browser.mjs";

const QUESTIONS = [
  "Mujhe coding nahi aati, AI kahan se shuru karun?",
  "What will happen to AI in the next five years?",
  "क्या मैं एक महीने में AI सीख सकता हूँ?",
  "Course ki fees kitni hai, aur job pakki milegi kya?",
];

const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error("Set GEMINI_API_KEY first. Free keys: https://aistudio.google.com/apikey");
  process.exit(1);
}

const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
const chrome = await openChrome({ allowMic: false, proxy });

async function check(id) {
  const page = await chrome.newPage();
  await page.addInitScript(key => sessionStorage.setItem("key", key), key);
  await page.goto(PAGE, { waitUntil: "domcontentloaded" });
  await page.click(`[data-k=${id}]`);
  await page.click("#call");
  const answered = () => page.waitForFunction(() => call?.done && !call.await && !call.srcs.size, null, { timeout: 30_000 });
  const lines = [`\n${id.toUpperCase()}`];
  try {
    await page.waitForFunction(() => call?.ready, null, { timeout: 15_000 });
    await answered();
    for (const question of QUESTIONS) {
      await page.evaluate(() => { call.done = false; });
      await page.fill("#typed", question);
      await page.press("#typed", "Enter");
      await answered();
      const [answer, seconds] = await page.evaluate(() => [call.agentText.trim(), speeds[cur].at(-1)]);
      lines.push(`Q: ${question}\nA: ${answer}  (${seconds.toFixed(1)}s)`);
    }
  } catch {
    lines.push(`Stopped. The page says: ${await page.textContent("#err") || "no answer in time"}`);
    process.exitCode = 1;
  }
  console.log(lines.join("\n"));
}

await Promise.all(["riya", "arjun", "meera"].map(check));
await chrome.close();
