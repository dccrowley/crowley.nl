# Strategic Cobalt — Don Crowley design system

Swiss-precise design system to replace the Anthropic-coded cream/orange look.

## Files

| File | What it is | How to use |
|---|---|---|
| `tokens.css` | Single source of truth — colour, type, space, motion | Imported by every other file. Edit this once to change the whole system. |
| `index-hero.html` | Redesigned crowley.nl hero section | Open in browser to preview. Copy markup + tokens into your live site, or use as the new `index.html`. |
| `banner.html` | LinkedIn banner, 1584×396 exact | Open in browser. Use macOS screenshot (`Cmd+Shift+4`, drag the `.banner` element) or the export script below. Upload PNG to LinkedIn. |
| `slide.html` | LinkedIn carousel slide, 1080×1080 | Duplicate file per slide (`slide-01.html`, `slide-02.html`...), edit content inside `.slide`. Screenshot each, assemble PDF, post. |

## The system in 30 seconds

**Colour**
- Background `#FAFAF7` paper white (NOT cream)
- Ink `#0A0A0B` near-black
- Accent `#1F3FFB` cobalt — used ONLY on CTAs, link underlines, and the periods at the end of display triples

**Type**
- Single family: **Geist** (display + body) + **Geist Mono** (labels, captions)
- No serif. No italics-for-emphasis. Both were Anthropic tells.
- Tight tracking on display (`-0.025em`)

**The signature move**
The cobalt period at the end of triples: `Better decisions. Stronger teams. Impact at scale<span class="dot">.</span>` That one cobalt dot is the entire personality of the system. Don't over-use it — one per phrase, max.

## Exporting to PNG

For banner + slides, the cleanest path is Chrome headless:

```bash
# install chrome-headless-shell once
npm install -g puppeteer

# banner (1584×396)
chrome --headless --disable-gpu --hide-scrollbars \
  --window-size=1584,396 \
  --screenshot=banner.png \
  file://$(pwd)/banner.html

# slide (1080×1080)
chrome --headless --disable-gpu --hide-scrollbars \
  --window-size=1080,1080 \
  --screenshot=slide-01.png \
  file://$(pwd)/slide.html
```

Or simpler: open in Chrome, use DevTools → Cmd+Shift+P → "Capture full size screenshot."

## What changed vs. the old system

| | Before (Anthropic-coded) | After (Strategic Cobalt) |
|---|---|---|
| Background | Cream `#FFF8F3` | Paper white `#FAFAF7` |
| Accent | Burnt orange `#CC5500` | Cobalt `#1F3FFB` |
| Display type | Serif italics ("*decisions*") | Geist Medium, period punctuation |
| Body type | IBM Plex Sans + serif pairing | Geist single family |
| Eyebrow | Letterspaced small-caps + bullet | Pill badge with cobalt dot |
| Mono captions | IBM Plex Mono | Geist Mono |
| Punchline | Italicised noun | Cobalt period `.` |

## Next moves (when ready)

1. Replace `index.html` hero with this one
2. Export banner.png → upload to LinkedIn
3. Build out 6–8 carousel slide variants from `slide.html`
4. Audit the rest of crowley.nl pages — work, career, approach — apply tokens
5. Update the anthropic-skills:carousel skill or ship a personal `crowley-carousel-v2` skill so future carousels generate in this system automatically
