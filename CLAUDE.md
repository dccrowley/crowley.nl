# crowley.nl

Personal static site — plain HTML at the root, plus blog/ and offers/.

## /last30days skill (vendored at .claude/skills/last30days)

- Its scripts need Python 3.12+. Cloud containers default `python3` to 3.11, so set
  `LAST30DAYS_PYTHON=python3.12` (the SKILL.md commands honor this variable).
- yt-dlp is not preinstalled in cloud containers; `uv tool install yt-dlp` works.
- API keys come from process env vars (e.g. `XAI_API_KEY`, `XQUIK_API_KEY`) or
  `~/.config/last30days/.env`. Never commit keys; `.claude/last30days.env` is gitignored.
- The cloud environment's current network policy blocks reddit.com, x.com, youtube.com,
  and hn.algolia.com, so direct source scraping only works after that policy is widened.
  Run `LAST30DAYS_PYTHON=python3.12 python3.12 .claude/skills/last30days/scripts/last30days.py doctor`
  to see live source status.
