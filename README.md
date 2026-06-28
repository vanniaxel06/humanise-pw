# humanise-pw

Make Playwright automation move like a real person.

Instead of instant teleporting clicks and robot-straight mouse paths, `humanise-pw` gives your browser automation natural bezier curves, realistic speed profiles, human-paced reading pauses, scroll overshoot, click dwell, and typing delays — all derived from real captured human behaviour, not guesswork.

<!-- TODO: replace with demo GIF -->

## Install

```bash
npm install humanise-pw
# playwright is a peer dependency — install it if you haven't
npm install playwright
```

## Quick start

```js
const { chromium } = require('playwright');
const { humanise } = require('humanise-pw');

const browser = await chromium.launch({ headless: false });
const page = await browser.newPage();
const h = humanise(page);

await h.navigate('https://example.com');
await h.read();                          // pause like a person reading the page
await h.click('a');                      // curved path, natural dwell time
await h.scroll({ direction: 'down', distance: 400 });
await h.type('#search', 'hello world'); // realistic keystroke timing + occasional typo
```

## API

All methods are `async`.

### `humanise(page, options?)`

Wraps a Playwright page. Returns an `h` object with all the methods below.

| Option | Default | Description |
|--------|---------|-------------|
| `profile` | `./profile.json` | Path to a behaviour profile (see [Profiles](#profiles)) |
| `speed` | `1` | Speed multiplier. `0.5` = half speed, `2` = double speed |

---

### `h.navigate(url)`

Navigates to a URL and waits a human-paced page-load pause before continuing.

```js
await h.navigate('https://example.com');
```

---

### `h.click(selector)`

Moves the mouse along a bezier curve to the element, dwells briefly, then clicks.

```js
await h.click('button[type="submit"]');
await h.click('a[href="/about"]');
```

---

### `h.type(selector, text)`

Clicks the field, then types each character with realistic inter-key delays and occasional typo + backspace corrections.

```js
await h.type('#email', 'hello@example.com');
```

---

### `h.scroll(options?)`

Scrolls the page in natural gestures with ease-in/out timing and occasional overshoot.

| Option | Default | Description |
|--------|---------|-------------|
| `direction` | `'down'` | `'up'` or `'down'` |
| `distance` | `300` | Pixels to scroll |

```js
await h.scroll({ direction: 'down', distance: 500 });
```

---

### `h.hover(selector)`

Moves the mouse to an element without clicking.

```js
await h.hover('nav .dropdown');
```

---

### `h.moveTo(x, y)`

Moves the mouse to an absolute coordinate on the page.

```js
await h.moveTo(640, 400);
```

---

### `h.read(ms?)`

Pauses as if reading the current page. Duration is sampled from your real reading-pause distribution. Pass `ms` to override the base duration.

```js
await h.read();        // sampled from your profile (~3–5s)
await h.read(2000);    // base 2s, with natural variation
```

---

## Profiles

A profile is a JSON file of statistical distributions extracted from real human mouse, scroll, click, and keystroke data. The package ships with `profile.json` — captured from a real person across 27,000+ browser events.

### Capture your own

For the most authentic automation, record your own behaviour:

**1. Load the Chrome extension**

The extension lives in the `extension/` folder of this repo.

- Open Chrome → `chrome://extensions`
- Enable **Developer mode**
- Click **Load unpacked** → select the `extension/` folder

**2. Record your movements**

Click **Start Capture** in the extension popup, then browse naturally for 10–15 minutes. Include typing — open Gmail, a search box, a form — anything with real keystrokes.

**3. Export and analyse**

Click **Export** in the popup to download `capture-YYYY-MM-DD.json`, then run:

```bash
node cli/analyse.js capture-2026-06-28.json --output my-profile.json
```

**4. Use your profile**

```js
const h = humanise(page, { profile: './my-profile.json' });
```

---

## Record a demo video

`humanise-pw` can produce MP4 walkthroughs of any site with a visible cursor and optional on-screen captions.

### Write a script

Create a JSON file describing the steps:

```json
{
  "profile": "./profile.json",
  "resolution": [1440, 900],
  "speed": 0.6,
  "output": "./demo.mp4",
  "steps": [
    { "action": "navigate", "url": "https://example.com" },
    { "action": "caption", "text": "Welcome to the demo", "duration_ms": 2500 },
    { "action": "read", "ms": 1500 },
    { "action": "scroll", "direction": "down", "distance": 400 },
    { "action": "click", "selector": "a" },
    { "action": "read" }
  ]
}
```

**Available step actions:** `navigate`, `click`, `scroll`, `type`, `hover`, `read`, `wait`, `caption`

### Run the recorder

```bash
node cli/record.js scripts/my-demo.json
```

Add `--show` to watch it happen in a visible browser window. Output is a high-quality H.264 MP4 with fade-in and fade-out.

> Requires [FFmpeg](https://ffmpeg.org/) to be installed.

---

## How it works

The shipped `profile.json` was generated from 27,767 real browser events captured using the bundled Chrome extension. The analyser extracts statistical distributions for:

| Behaviour | How it's reproduced |
|-----------|-------------------|
| Mouse paths | Cubic bezier curves with curviness sampled from real data (mean 0.57 ± 0.78) |
| Speed | Per-segment delay based on real px/ms speed, with ease-in and ease-out profiles |
| Micro-jitter | ±1.5px random offset near the end of each movement |
| Click dwell | Time between mousedown and mouseup (p50: 232ms) |
| Scroll | Multi-gesture with overshoot at 23% of scrolls |
| Typing | Per-character delay with occasional typo + backspace (sampled per-key) |
| Reading pauses | Sampled from real idle-time distributions (~3.7s mean) |
| Page load waits | Sampled from real page-load pause data (~1.2s mean) |

---

## License

MIT
