# Signal

Signal is a Chrome extension for **X** and **Instagram** that shows **what stood out in a post, and why**, so you can look more closely and decide for yourself. It never says a post is true, false, fake, real or AI-generated. It gives cues to look at, with where each one comes from.

It was built for a UC Berkeley MDes thesis on non-binary deception cues.

## What it does

- **The logo.** As you scroll, posts where something stood out get a small dotted-square logo in their header. Its dots fill once, corner to corner. On other posts the logo stays faint.
- **The sentence.** Click the logo and it opens into one plain sentence about what stood out ("No report of the dam failing, and it pushes you to repost fast.").
- **The five questions.** Below the sentence are the five questions, each with its own motion:
  - **Claim:** is it backed up?
  - **Media:** is it what it seems?
  - **Tone:** is it pushing you?
  - **Account:** who's behind it?
  - **Spread:** how is it moving?
- **Cue cards.** Open a question to see its cues. Each card says how strong the cue is, where it comes from (the sources Claude found, the model, or the account's data), and, when you click it, which words in the post it's about. Those words are highlighted in the post itself. A cue built from other posts shows those posts, so you can check the claim yourself.
- **Spread and the Atlas.** Spread shows posts like this one that got a [Community Note](https://communitynotes.x.com), and the wider narrative they belong to. **View Atlas** opens a map of all of them, with this post placed among them.
- **The pause.** Before you repost or share a post with cues you haven't opened, Signal asks you to look first. You decide. Signal never blocks.
- **Listening (optional).** Signal can listen for talk about a post with cues you saw earlier. When the talk turns to one, a quiet banner suggests taking another look. It's off until you turn it on, and nothing said is saved.

## Where the cues come from

| | What | When |
|---|---|---|
| **Signal's image model** (trained for this project) | Whether a picture *resembles* images that Community Notes described as AI-made. Shown as faint or medium, never strong: it is a resemblance, not a detector. | Every post with a picture, on your computer |
| **Nearest noted posts** (CLIP + MiniLM) | Whether the post says or shows what posts that got a Community Note said or showed, with those posts and their notes | Every post, on your computer |
| **Posts you've seen** | The same picture from other accounts; several accounts saying the same thing | Every post, on your computer |
| **Account data** | How old the account was when it posted (X only, from what the page already loaded) | Every post |
| **Claude, with web search** | Claim, media, tone and account cues, with sources, and the one-line sentence | Only when you ask, or for every post with a cue if you choose. Needs your Anthropic API key |

## Install

You need [Node.js](https://nodejs.org) 18 or newer and Chrome.

```
git clone https://github.com/<you>/signal.git
cd signal
npm install          # the local models' runtime (@huggingface/transformers)
npm run models       # downloads the two base models, about 110 MB (or let npm start fetch them)
npm start            # starts Signal's helper on http://localhost:5190; keep it running
```

Then in Chrome:
1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.
4. Pin Signal from the puzzle-piece menu.
5. Open x.com or instagram.com and scroll.

**Claude checks (optional).** Copy `.env.example` to `.env` and put your key in it (`ANTHROPIC_API_KEY=sk-ant-...`), then restart `npm start`. Don't paste the key anywhere else. Each check costs about $0.05 to $0.15. You choose when checks run in the extension's popup: **When I ask** (the default) or **Every post with a cue**. Each post is checked once; the result is kept in `helper/data/live/`.

**Menu bar and listening on a Mac (optional).** Run this once, then restart `npm start`:

```
python3 -m pip install --user "pyobjc-core<12" "pyobjc-framework-Cocoa<12" rumps
```

Signal then sits in the menu bar. It stays still until talk turns to a post you saw, and a small banner appears in the corner of the screen when one comes up. To turn listening on, open the popup and choose **Listening**. On Windows and Linux, a system notification is shown instead of the banner.

## How it's built

```
extension/        the Chrome extension (Manifest V3)
  adapters/       everything that depends on X's or Instagram's page structure (x.js, instagram.js)
  page/           reads the data X's own page already loaded, such as account join dates (makes no requests)
  ui/             the v20 interface: the logo, the pod, the cue cards (detail.js, dots.js, v20.css)
  listen.html     listening, in a tab you can close any time
helper/           runs on your computer; the extension only talks to it
  server.mjs      http://localhost:5190, answers only Signal (a request header no web page can send)
  lib/live.mjs    the cues for one post: image model, nearest noted posts, posts you've seen, Claude
  lib/claude.mjs  the Claude check (the prompt is in this file)
  lib/hear.mjs    listening: matches what was said against posts with cues you saw, in memory
  menubar.py      the macOS menu bar icon and banner
  atlas/          the Atlas page
  data/           the 845 posts that got Community Notes that Signal compares against, their positions on the Atlas, thumbnails
models/           signal-ai-resemblance.json, Signal's trained image model (see models/README.md)
training/         how that model was trained and evaluated, with its features and labels (see training/README.md)
tests/            an end-to-end test in Chromium on X- and Instagram-shaped pages with fictional posts
```

If X or Instagram change their pages and the logo stops appearing, the fix belongs in `extension/adapters/`.

## Privacy

See [PRIVACY.md](PRIVACY.md). In short: everything runs on your computer except Claude checks (when you ask for them) and Chrome's own speech-to-text (only while listening is on). Signal keeps no log of your browsing.

## Limits

- The image model is a resemblance to 845 noted images. It was evaluated by nested cross-validation grouped by account (AUC 0.80 ± 0.04), and it is wrong often enough that Signal never shows it as strong. See `models/README.md`.
- A post with no cues can still be misleading, and a post with cues can be accurate.
- X and Instagram change their pages often, and the adapters may need updating.

## License

Code: MIT (see `LICENSE`). Geist fonts: SIL Open Font License. Base models, the library of noted posts and other third-party material are listed in [THIRD_PARTY.md](THIRD_PARTY.md).
