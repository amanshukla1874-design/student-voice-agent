# Student voice agent

A voice agent that talks with students in Hinglish, Hindi and English. It explains AI, helps them choose a course and answers general questions. It runs in the browser on Google's Gemini Live API, which listens and speaks directly, so replies start in about a second.

This is a working demo, not the finished product. It has three versions to choose from:

| Version | Style | Voice |
| --- | --- | --- |
| Riya | Friend | Leda |
| Arjun | Calm mentor | Charon |
| Meera | Career guide | Sulafat |

You can hear each one in [samples](samples) without setting anything up.

![The three versions, from top to bottom: Riya, Arjun and Meera](docs/versions.png)

## Run it

You need Google Chrome, [Node.js](https://nodejs.org) 20 or newer, and a free key from [Google AI Studio](https://aistudio.google.com/apikey).

```sh
npm install
npm start
```

Open http://localhost:8000 in Chrome, press **Baat shuru karein**, paste your key, press **Save karein** and allow the mic.

Opening `index.html` straight from disk also works in Chrome. Chrome is the only browser this has been tested in.

## Keep the key out of Git

The page keeps the key only in the open browser tab. If you want your own copy with the key already in it, save it under a name that contains `private`, such as `live-private.html`, and set `BUILT_IN_KEY` there. Git ignores those files. `npm test` fails if `index.html` ever contains a key.

## What to change

Everything is in `index.html`. The content is at the top of the script:

| Name | What it holds |
| --- | --- |
| `DEFAULT_BRAND` | The brand name the agent says. "Learmio" is a placeholder until the name is decided. |
| `COURSES` | Eight sample courses. Replace them with the real ones. |
| `KNOWLEDGE` | What the agent knows about AI today, learning paths, the next five years and the business. |
| `VERSIONS` | The name, voice and personality of each version. |
| `systemPrompt` | How it talks: short replies, in the caller's language, with no made-up fees or job promises. |
| `DRAW` | The animation of each version. |

## How a call works

1. The page turns mic audio into 16 kHz PCM and streams it to Gemini over a WebSocket.
2. Gemini notices when the student stops speaking (a 450 ms pause) and streams back 24 kHz audio with captions.
3. If the student speaks over the agent, its audio stops at once.
4. When the agent recommends a course, it calls the `show_course` tool, which opens the course card while it keeps talking. If it only names a course aloud, the page opens the card anyway.
5. If Google closes the connection, the call resumes where it was. If `gemini-4-live` runs out of free limit, the call moves to `gemini-live-1`.
6. If the mic is refused, the page says why, and typed questions still get spoken answers.

## Test it

```sh
npm test                                    # pretend Gemini server, no key needed
GEMINI_API_KEY=your-key npm run live-check  # real answers and reply times, uses your free limit
```

Both use the Chrome on your computer. If it is not in the usual place, set `CHROME_PATH`.

On 25 December 2026, 18 recorded questions got a reply 0.8 to 1.25 seconds after the question ended, about 1 second on average. The questions were in a computer-made voice and sent from a cloud machine, so real students should still judge how natural it sounds.

## Before real students use it

1. **Hide the key.** The demo connects from the browser with the key itself. For launch, add a small backend that creates [short-lived tokens](https://ai.google.dev/gemini-api/docs/ephemeral-tokens) and let the page connect with those. Google has a [working example](https://github.com/google-gemini/gemini-live-api-examples/tree/main/gemini-live-ephemeral-tokens-websocket).
2. **Check the students' ages.** The [Gemini API terms](https://ai.google.dev/gemini-api/terms) do not allow apps that are aimed at, or likely to be used by, people under 18. If any students are younger, this needs a different provider.
3. **Move to the paid tier.** On the free tier, Google may use conversations to improve its products, and people may review them.
4. **Replace the sample content.** The courses and agency services were written for the demo. The agent does not know real fees, dates or placement, and says so when asked.
5. **Check the website's security policy.** The site must allow connections to `generativelanguage.googleapis.com`. If the agent sits in an iframe, give it `allow="microphone"`.

## Known issues

- It has no live information, so it cannot give today's news, weather or scores.
- Settings can load 234 more Indian voices. Two of the three tried so far put stray tags in the transcript, so the standard voices are the default.

## Still to decide

- Which version and voice to keep.
- The brand name (Learmio or Thinkmio), logo and colours.
- The real course list.
- What the website and app are built with, so the agent can be added to them.

The same three characters also exist as ElevenLabs agents in the owner's account, tagged `voice-agent-demo`. They were tested with text only. Ask the owner for access.
