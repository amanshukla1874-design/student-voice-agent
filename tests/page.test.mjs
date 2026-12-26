// Runs the real page in Chrome against a pretend Gemini server, so it needs no API key and no internet.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openChrome, PAGE } from "./browser.mjs";

let chrome;
before(async () => { chrome = await openChrome(); });
after(() => chrome.close());

// Replaces WebSocket in the page. `sent` collects what the page sends, `sockets` holds the connections.
function fakeGemini() {
  window.sent = [];
  window.sockets = [];
  const speech = seconds => {
    const pcm = new Int16Array(24000 * seconds).map((_, i) => Math.sin(i / 12) * 9000);
    let text = "";
    for (const byte of new Uint8Array(pcm.buffer)) text += String.fromCharCode(byte);
    return btoa(text);
  };
  window.say = (text, seconds = 1.5) => ({
    serverContent: {
      modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: speech(seconds) } }] },
      outputTranscription: { text },
    },
  });
  window.WebSocket = class {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      sockets.push(this);
      setTimeout(() => { this.readyState = 1; this.onopen(); }, 20);
    }
    close() { this.readyState = 3; }
    emit(message) { this.onmessage({ data: JSON.stringify(message) }); }
    send(raw) {
      const message = JSON.parse(raw);
      sent.push(message);
      if (message.setup && window.refuse) {
        const reason = window.refuse.shift();
        if (reason) { setTimeout(() => this.onclose({ code: 1011, reason }), 20); return; }
      }
      if (message.setup) setTimeout(() => this.emit({ setupComplete: {} }), 20);
      if (message.realtimeInput?.text) {
        setTimeout(() => {
          this.emit(say("Hey, main aapki AI guide hoon."));
          this.emit({ sessionResumptionUpdate: { resumable: true, newHandle: "handle-1" } });
          this.emit({ serverContent: { turnComplete: true } });
        }, 60);
      }
    }
  };
}

async function openPage(t, { key = "TEST-KEY", refuse, browser = chrome, viewport = { width: 1280, height: 760 } } = {}) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(fakeGemini);
  await page.addInitScript(({ key, refuse }) => {
    if (key) sessionStorage.setItem("key", key);
    window.refuse = refuse;
  }, { key, refuse });
  await page.goto(PAGE, { waitUntil: "domcontentloaded" });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, [], "the page threw an error");
  });
  return page;
}

const startCall = async page => {
  await page.click("#call");
  await page.waitForFunction(() => call?.ready);
};
const caption = (page, text) => page.waitForFunction(text => document.querySelector("#cap").textContent.includes(text), text);

test("the committed page holds no API key", async () => {
  const html = await readFile(new URL(PAGE), "utf8");
  assert.match(html, /const BUILT_IN_KEY = "";/);
  assert.doesNotMatch(html, /AIza[\w-]{20,}|AQ\.[\w-]{20,}/);
});

test("without a key, Settings opens and the call starts after saving", async t => {
  const page = await openPage(t, { key: "" });
  await page.click("#call");
  await page.fill("#key", "TEST-KEY");
  await page.press("#key", "Enter");
  await page.waitForFunction(() => call?.ready);
  assert.match(await page.evaluate(() => sockets[0].url), /key=TEST-KEY$/);
});

for (const [id, name, voice] of [["riya", "Riya", "Leda"], ["arjun", "Arjun", "Charon"], ["meera", "Meera", "Sulafat"]]) {
  test(`${name} starts with the right voice and instructions, and greets the caller`, async t => {
    const page = await openPage(t);
    await page.click(`[data-k=${id}]`);
    await startCall(page);
    await caption(page, "AI guide");
    const { setup } = await page.evaluate(() => sent[0]);
    assert.equal(setup.model, "models/gemini-4-live");
    assert.equal(setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, voice);
    const prompt = setup.systemInstruction.parts[0].text;
    assert.ok(prompt.startsWith(`You are ${name}`));
    assert.match(prompt, /AI Foundations/);
    assert.match(prompt, /LANGUAGE CHECK/);
  });
}

test("the mic is sent as 16 kHz chunks, and as silence while muted", async t => {
  const page = await openPage(t);
  await startCall(page);
  await page.waitForFunction(() => sent.some(m => m.realtimeInput?.audio));
  const audio = await page.evaluate(() => sent.find(m => m.realtimeInput?.audio).realtimeInput.audio);
  assert.equal(audio.mimeType, "audio/pcm;rate=16000");
  assert.equal(Buffer.from(audio.data, "base64").length, 1024);

  // Chrome's test mic beeps about once a second; in base64, silence is all "A".
  const soundSent = () => page.evaluate(async () => {
    const start = sent.length;
    await new Promise(done => setTimeout(done, 1500));
    return sent.slice(start).some(m => /[^A=]/.test(m.realtimeInput?.audio?.data ?? ""));
  });
  assert.equal(await soundSent(), true);
  await page.click("#mute");
  await page.waitForTimeout(100);
  assert.equal(await soundSent(), false);
});

test("a course the agent recommends opens as a card, and Gemini is told", async t => {
  const page = await openPage(t);
  await startCall(page);
  await page.evaluate(() => sockets[0].emit({ toolCall: { functionCalls: [{ id: "1", name: "show_course", args: { course_id: "agents" } }] } }));
  assert.equal(await page.textContent("#card h2"), "AI Agents Builder");
  const reply = await page.evaluate(() => sent.find(m => m.toolResponse).toolResponse.functionResponses[0]);
  assert.equal(reply.id, "1");
  assert.ok(reply.response.result);
  assert.equal(reply.scheduling, "SILENT", "without this the agent talks twice");
});

test("a course that is only named aloud also opens its card", async t => {
  const page = await openPage(t);
  await startCall(page);
  await page.evaluate(() => sockets[0].emit(say("Aap Voice AI Agents course se shuru kijiye.")));
  assert.equal(await page.textContent("#card h2"), "Voice AI Agents");
});

test("speaking over the agent stops its audio at once", async t => {
  const page = await openPage(t);
  await startCall(page);
  await page.evaluate(() => sockets[0].emit(say("Ek lamba jawab.", 5)));
  assert.ok(await page.evaluate(() => call.srcs.size) > 0);
  await page.evaluate(() => sockets[0].emit({ serverContent: { interrupted: true } }));
  assert.equal(await page.evaluate(() => call.srcs.size), 0);
});

test("stray tags from the model are kept out of the captions", async t => {
  const page = await openPage(t);
  await startCall(page);
  await caption(page, "AI guide");
  await page.evaluate(() => sockets[0].emit(say('Bilkul.<device_action> <function_calls><tool_call>{"course_id":"agents"}</tool_call></function_calls> Shuru karte hain---')));
  await caption(page, "Shuru karte hain");
  assert.equal(await page.textContent("#cap"), "Bilkul. Shuru karte hain");
});

test("when Google closes the connection, the call resumes where it was", async t => {
  const page = await openPage(t);
  await startCall(page);
  await caption(page, "AI guide");
  await page.evaluate(() => sockets[0].emit({ goAway: { timeLeft: "5s" } }));
  await page.waitForFunction(() => sockets.length === 2 && call.ready);
  assert.deepEqual(await page.evaluate(() => sent.filter(m => m.setup)[1].setup.sessionResumption), { handle: "handle-1" });
});

test("a used-up free limit moves the call to the backup model", async t => {
  const page = await openPage(t, { refuse: ["You exceeded your current quota"] });
  await startCall(page);
  assert.deepEqual(await page.evaluate(() => sent.filter(m => m.setup).map(m => m.setup.model)), ["models/gemini-4-live", "models/gemini-live-1"]);
});

test("a wrong key is explained in plain words", async t => {
  const page = await openPage(t, { refuse: ["API key not valid. Please pass a valid API key."] });
  await page.click("#call");
  await page.waitForSelector("#err:not([hidden])");
  assert.match(await page.textContent("#err"), /API key kaam nahi kar rahi/);
});

test("if the mic is refused, typed questions are still answered", async t => {
  const browser = await openChrome({ allowMic: false });
  t.after(() => browser.close());
  const page = await openPage(t, { browser });
  await startCall(page);
  assert.match(await page.textContent("#err"), /Mic ki permission nahi mili/);
  await page.fill("#typed", "AI kya hai?");
  await page.press("#typed", "Enter");
  await page.waitForFunction(() => sent.some(m => m.realtimeInput?.text === "AI kya hai?"));
  await caption(page, "AI guide");
});

test("the page fits a phone screen", async t => {
  const page = await openPage(t, { viewport: { width: 390, height: 780 } });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
});
