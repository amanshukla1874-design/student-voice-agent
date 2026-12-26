import { chromium } from "playwright-core";

export const PAGE = new URL("../index.html", import.meta.url).href;

// Uses the Google Chrome already on this computer. Set CHROME_PATH if it is installed somewhere unusual.
export function openChrome({ allowMic = true, ...options } = {}) {
  const chrome = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" };
  const args = ["--use-fake-device-for-media-stream"];
  if (allowMic) args.push("--use-fake-ui-for-media-stream");
  return chromium.launch({ ...chrome, args, ...options });
}
