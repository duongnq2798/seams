# Seams demo video: sources

How the demo video was made. The script and the shot list are in [`../video-script.md`](../video-script.md).

## Pieces

| File | What it does |
|---|---|
| `playwright/svlib.mjs` | Connects Playwright to a signed-in Chrome over the DevTools Protocol, draws a Windows pointer that follows the real mouse events, and records the page with the DevTools screencast. |
| `playwright/s03.mjs` to `s07.mjs` | One take per live scene. `s05.mjs dry` stops at Send and presses Cancel; `s05.mjs take` sends the ask, to the test bot only. |
| `tts.py` | Narration per scene with ElevenLabs, with character timestamps. Reads the key from `ELEVENLABS_API_KEY`. |
| `prep.py` | Cuts each take into a scene clip: crop (following the page when it scrolls), speed-ups, length matched to the narration. |
| `review.py` | Contact sheets of a render, one frame every few seconds, for the frame-by-frame review. |
| `gen-data.py` | Scene lengths, sped-up spans and captions into `remotion/src/data.json`. |
| `remotion/` | The edit (Remotion 4.0.544): cards, live clips, LIVE IN JIRA label, sped-up labels, captions, music. |

## Rebuild

1. Write the Jira site's host name (no `https://`) into `site.txt` here. It is git-ignored.
2. Start Chrome with `--remote-debugging-port=9333` and a separate profile, sign in to the site, load the demo from the Seams admin page.
3. `npm install playwright` in `playwright/`, then `node playwright/s04.mjs` (and the other scenes). Takes land in `takes/`.
4. `python tts.py`, then `python prep.py`, then copy `vo/` and `narration.json` into `remotion/public/` with a `music.mp3`, then `python gen-data.py`.
5. In `remotion/`: `npm install`, `npx remotion render SeamsDemo out/seams-live-demo.mp4`.
