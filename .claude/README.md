# Claude Code plugins for this repo

`settings.json` registers two token-reduction plugins. Both are third-party.

| Plugin | Repo | What it does |
| --- | --- | --- |
| `ponytail` | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | Prompt-level. Pushes Claude towards the shortest solution that works, so it writes less code. No dependencies. |
| `headroom` | [headroomlabs-ai/headroom](https://github.com/headroomlabs-ai/headroom) | Runtime compression of tool output, logs and files before they reach the model. Needs a local CLI (below). |

## Ponytail

Nothing to install. Control it with `/ponytail lite|full|ultra|off`. Default is `full`.

## Headroom

The plugin is only a wrapper. It runs `headroom init hook ensure` on session start
and before every Bash call, so the `headroom` binary must be on your `PATH` or
those hooks fail.

One-time setup on each machine:

```bash
uv tool install --python 3.11 "headroom-ai[code,mcp]"   # or: pip install "headroom-ai[code,mcp]"
headroom init --global claude
```

`headroom init claude` starts a local proxy (default port 8787) and points Claude
Code at it. Check it with `headroom doctor`, see what it saved with
`headroom savings`. To undo, run `headroom unwrap claude` and drop the plugin
from `enabledPlugins`.

Requires Python 3.10 or later.

## Installing the plugins locally

Project settings register the marketplaces, but Claude Code will not pull a
plugin from an external repo until you install it:

```bash
claude plugin install ponytail@ponytail --scope project
claude plugin install headroom@headroom-marketplace --scope project
```

Cloud sessions pick both up from `settings.json` on their own.
