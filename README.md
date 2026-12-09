# Hear

Live captions on [Even Realities G2](https://www.evenrealities.com/) smart glasses, for when you cannot hear what is being said.

The glasses listen to the people around you, [Soniox](https://soniox.com/) transcribes the speech in real time, and the words appear on the display within about a second. Translation is optional.

- **Open and listen.** No meetings, no sessions, no setup beyond an API key.
- **Nothing is recorded or stored.** Audio is streamed to Soniox while captions are on and is not kept anywhere by this app.
- **Any spoken language** is recognised; translate into 60 languages or show the original only.
- **Optional AI answers (experimental).** Add your own Claude or OpenAI API key and a tap on the glasses sends the last stretch of conversation (text only) to the AI; a short answer appears on the glasses. The Photo button has the AI explain a picture.
- **Speakers are marked.** On the glasses each person gets their own number at the start of the line (①, ②, ③ …), in the order they first speak, so you can tell who is talking; the phone marks each change of speaker. The marks come from live speaker detection, so they can be wrong when people talk over each other, and the numbering starts again after a pause long enough to reconnect.
- **The newest words are the brightest.** On the glasses the latest two lines are at full brightness and earlier ones a step dimmer, so your eye lands on what is being said. This can be turned off.
- **You only pay while people talk.** The connection drops after a quiet period and comes back when someone speaks.
- **Hear it as well as read it.** A *Read aloud* control on the phone page: *Original* repeats what was said in a clear synthetic voice in the same language (for hearing aids or earphones; works without translation), *Translation* reads in the target language; speech already in that language is read too unless you turn off "Also show speech already in the target language". Voices come from Soniox and are billed separately, about $0.70 per hour.
- Interface in English, 日本語, 中文 and Nederlands (beta: machine-translated, corrections welcome).

## What you need

- Even Realities G2 glasses and the Even App (2.2.10 or later).
- Your own Soniox API key from [console.soniox.com](https://console.soniox.com/). Real-time recognition costs about $0.12 per hour of listening, translation included, billed to your Soniox account. This project runs no server.

## Using it

Open the plugin and it is already listening. The microphone is on from the start, but Soniox is only connected the moment someone actually speaks, and disconnected again after a quiet stretch; the last three seconds before a voice are sent along, so the first words are not lost. You pay only for the time people are talking.

On the glasses:

| Gesture | Action |
|---|---|
| Long-press | Pause, resume |
| Tap | Ask the AI about the last stretch of conversation (only with a Claude or OpenAI API key set); tap again to close, swipe to page |
| Menu | Clear the screen |
| Double-tap | Exit |

The glasses header shows the glasses battery at its right end (`85%`, `85%+` while charging). At 20% and again at 10% it turns into `! N%` and the phone page says so.

On the phone page, the **AI answers** row has an **Explain a photo** button: it takes or picks a picture (a sign, a menu, a notice, a document, a scene) and sends it to the chosen AI (Claude or OpenAI), which explains it in the target language: what it is, what it says, and what matters for you, translating the text that counts. The explanation opens in its own panel on the phone, where you can keep asking about the picture: type a follow-up, or hold the talk button and speak (recognised by Soniox, filled into the box for you to check and send). Each answer also shows on the glasses like an AI answer and is kept in the phone record. Experimental, like the tap-to-ask feature: the row only appears once an API key for the chosen provider is set.

On the phone (the plugin page inside the Even App) the page is the conversation itself: what is being said right now is the largest text, earlier utterances sit above it, and a one-line status at the top uses the same marks as the glasses (`■` listening, `||` paused, `□` waiting, `!` a problem). The first time, it asks only for the Soniox key. Settings open from the button at the top once captions are paused:

| Setting | What it does |
|---|---|
| Soniox API Key | Stored only on the phone |
| Translate to | Target language, or off |
| Show the original on the glasses too | On: 3 lines original + 6 lines translation. Off: all 9 lines translation |
| Also show speech already in the target language | On (default): shown as usual, and read aloud in Translation mode. Off: left off the glasses and not read aloud, if you understand that language anyway; the phone still keeps it |
| When a sentence is finalised | Accurate (default): waits for a proper pause, so speakers are told apart reliably, sentences stay whole and translations read naturally; nothing is lost on a slow connection, it catches up by skipping silent gaps. Fast: finalises at the first pause (within 1.5 s), so captions, translations and read-aloud come sooner, but long sentences arrive in pieces and translations are rougher; recommended when using read-aloud |
| Pause before finalising (Accurate) | How long a pause Accurate waits for before finalising, 0.5–3 s (default 1.2). Shorter brings captions, translations and read-aloud a little sooner; longer tells speakers apart better |
| Microphone | Glasses, or the phone (for example on a table in a larger room) |
| Languages spoken around you | Hints for recognition, not a restriction |
| Lean harder toward these languages | Try it when one language comes out written as another. Best effort, not a hard limit |
| Names and terms | Comma-separated rare words (people, companies, products). Recognition outputs this exact spelling instead of a homophone |
| Fixed translations | One `source=target` per line. `Tanaka=Tanaka` keeps a name from being paraphrased. Only applies while translating |
| Lite mode | Off (default): captions fill all 9 lines. On: only the chosen number of lines (1–6) at the top of the glasses, leaving the lower view clear; while translating, show either the translation or the original. "Brighter newest two lines" and "Show the original too" have no effect while it is on |
| Brighter newest two lines | On (default): the latest two lines on the glasses are brightest, earlier ones a step dimmer, and text fills from the bottom. Off: everything at full brightness, filling from the top |
| Speed (Read aloud) | How fast the synthetic voice talks, 0.7–1.3 (default 1.3, the fastest) |
| Voice for … | One row per language that can come up (the translation target and the languages around you): which Soniox voice reads it, labelled with region and gender. Languages without a native voice get a general English-accented one |
| Quiet timeout | Minutes of silence before disconnecting from Soniox (default 1); it reconnects on the next voice. 0 keeps the connection open |
| AI answers: Provider | Claude (Anthropic) or OpenAI. Each has its own API key and model list; the model list is fetched with your key, so new models appear by themselves |
| Clear after idle | Seconds without any new caption text before the glasses are cleared (default 15); new text restarts the count; 0 never clears |

## Development

This is an npm workspace. The Even Hub CLI and simulator are installed at the repository root; the app lives in `apps/hear`. Node 20 LTS or 22+ is required.

```bash
npm install

npm run sim -- hear 9898       # dev server + simulator, automation API on port 9898
npm run build -w hear          # type-check and build
npm run release -w hear        # bump the patch version, build, and pack out.ehpk
node scripts/eh.mjs qr hear    # sideload to real glasses over the LAN
```

Useful while developing (dev server only; all of this is stripped from production builds):

| URL parameter | Effect |
|---|---|
| `?demo=1` | Scripted fake captions instead of Soniox, so no key is needed and nothing is billed |
| `?lang=en` / `ja` / `zh` / `nl` | Force the interface language |
| `?tr=1` / `?tr=0` | Translation on or off |
| `?src=1` / `?src=0` | Show or hide the original while translating |
| `?tiers=1` / `?tiers=0` | Brighter newest two lines on or off, to compare the two glasses layouts |
| `?lite=1&rows=2&show=src` | Lite mode with that many lines; `show=src` shows the original instead of the translation |

If captions start to lag, tap the version number at the top right of the phone page: a line of live readings appears (audio from the glasses, Soniox, network, display updates) that shows which stage is falling behind.

Put `VITE_SONIOX_KEY=...` in `apps/hear/.env.local` to avoid typing the key into the simulator. `.env.local` is git-ignored.

`node scripts/shot.mjs 9898 shot.png` captures the glasses display composited on black, which is how it looks through the lenses. Add `--raw` for the transparent original that the Even Hub store requires.

## How it is put together

Paths are relative to `apps/hear`.

| File | Role |
|---|---|
| `src/main.ts` | Wiring: microphone, Soniox session, glasses rendering, input |
| `packages/even-kit/src/soniox.ts` | Real-time WebSocket session, reconnects, catch-up (shared with meeting-notes) |
| `src/captions.ts` | Token stream → two caption streams (original, translation); pure logic |
| `src/layout.ts` | Glasses layout: fixed text containers, line wrapping; no SDK dependency |
| `src/ui.ts` | Phone-side page: status, conversation, settings |
| `ui-test.html`, `src/ui-test.ts` | The phone page in each state without the glasses bridge (dev server only): `/ui-test.html?view=first|live|plain|paused|settings|error|ai&lang=zh` |
| `src/settings.ts`, `packages/even-kit/src/kv.ts` | Settings model and SDK storage with timeouts |
| `src/i18n.ts` | Interface strings in four languages |
| `src/ai.ts` | One question to Claude (Anthropic SDK) or OpenAI (plain fetch, Responses API), streamed back; model lists for both |
| `src/demo-feed.ts` | Fake Soniox responses for `?demo=1` |
| `store/` | Store listing text, privacy terms, screenshots |

Code comments are mostly in Chinese. Some of them refer to notes and sibling projects in the author's private workspace that are not part of this repository.

## Privacy

The app contacts Soniox, and only while captions are on. If you add a Claude or OpenAI API key, a tap on the glasses also sends recent caption text (no audio), and the Photo button a picture, to that provider. See [`store/privacy-terms-en.md`](apps/hear/store/privacy-terms-en.md).

## License

MIT. Not affiliated with Even Realities or Soniox.

If this is useful to you: <https://ko-fi.com/lim0513>
