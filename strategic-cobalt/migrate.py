#!/usr/bin/env python3
"""
migrate.py — Apply Strategic Cobalt to all crowley.nl HTML pages.
Backs up originals, then:
  1. Removes IBM Plex Google Fonts links
  2. Adds strategic-cobalt.css link (correct relative path per depth)
  3. Strips :root {} block from inline <style> tags
  4. Replaces hardcoded IBM Plex font-family strings
  5. Replaces hardcoded orange/cream hex values
  6. Updates <meta name="theme-color"> to cobalt
  7. Removes font-style:italic from style blocks (the Anthropic tell)
"""

import re, shutil, sys
from pathlib import Path

SITE_ROOT = Path('/Users/dccnl/Sites/chief-of-staff/apps/crowley.nl')
CSS_FILE  = 'strategic-cobalt.css'
BACKUP    = SITE_ROOT / 'strategic-cobalt' / '_backup_pre_migration'

GEIST_LINKS = """\
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">"""

# ── Colour replacements (hardcoded hex → Strategic Cobalt) ────────────────
COLOUR_SUBS = [
    # Orange → cobalt
    ('#CC5500',                     '#1F3FFB'),
    ('#cc5500',                     '#1F3FFB'),
    ('#E06633',                     '#1F3FFB'),
    ('#e06633',                     '#1F3FFB'),
    ('#b34a00',                     '#142AB0'),   # orange hover
    ('rgba(204, 85, 0, 0.3)',       'rgba(31, 63, 251, 0.15)'),
    ('rgba(204,85,0,0.3)',          'rgba(31,63,251,0.15)'),
    # Cream → paper white
    ('#FFF8F3',                     '#FAFAF7'),
    ('#fff8f3',                     '#FAFAF7'),
    ('rgba(255, 248, 243, 0.95)',   'rgba(250, 250, 247, 0.95)'),
    ('rgba(255,248,243,0.95)',      'rgba(250,250,247,0.95)'),
    # Old border
    ('#f0e6df',                     '#E6E6E0'),
    # Navy → ink
    ('#2C3E50',                     '#0A0A0B'),
    ('#2c3e50',                     '#0A0A0B'),
]

# ── Font family replacements ───────────────────────────────────────────────
FONT_SUBS = [
    ("'IBM Plex Serif', Georgia, serif",
     "'Geist', -apple-system, BlinkMacSystemFont, sans-serif"),
    ("'IBM Plex Serif',Georgia,serif",
     "'Geist',-apple-system,sans-serif"),
    ("'IBM Plex Sans', -apple-system, BlinkMacSystemFont, sans-serif",
     "'Geist', -apple-system, BlinkMacSystemFont, sans-serif"),
    ("'IBM Plex Sans', -apple-system, sans-serif",
     "'Geist', -apple-system, sans-serif"),
    ("'IBM Plex Sans',-apple-system,sans-serif",
     "'Geist',-apple-system,sans-serif"),
    ("'IBM Plex Sans',-apple-system,BlinkMacSystemFont,sans-serif",
     "'Geist',-apple-system,BlinkMacSystemFont,sans-serif"),
    ("IBM Plex Serif",  "Geist"),
    ("IBM Plex Sans",   "Geist"),
    ("IBM Plex Mono",   "Geist Mono"),
]


def get_css_rel_path(html_path: Path) -> str:
    depth = len(html_path.relative_to(SITE_ROOT).parts) - 1
    return '../' * depth + CSS_FILE


def remove_font_links(html: str) -> str:
    """Remove all <link> tags pointing to Google Fonts (incl. preconnects)."""
    html = re.sub(r'[ \t]*<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\n?',
                  '', html)
    return html


def remove_root_block(html: str) -> str:
    """Strip :root { ... } from inline <style> blocks."""
    # Match :root { ... } — no nested braces inside
    return re.sub(r':root\s*\{[^{}]*\}', '', html, flags=re.DOTALL)


def replace_in_style_blocks(html: str, old: str, new: str) -> str:
    """Apply string substitution only inside <style> ... </style> tags."""
    def replacer(m):
        return m.group(0).replace(old, new)
    return re.sub(r'<style[\s\S]*?</style>', replacer, html, flags=re.DOTALL)


def remove_italic_in_styles(html: str) -> str:
    """Remove font-style: italic; from <style> blocks (the Anthropic tell)."""
    def replacer(m):
        # Only replace in CSS property context, not in content
        return re.sub(r'font-style\s*:\s*italic\s*;', 'font-style: normal;',
                      m.group(0))
    return re.sub(r'<style[\s\S]*?</style>', replacer, html, flags=re.DOTALL)


def inject_links(html: str, css_path: str) -> str:
    """Insert Geist font link + strategic-cobalt.css before first <style> tag."""
    css_link = f'    <link rel="stylesheet" href="{css_path}">'
    injection = GEIST_LINKS + '\n' + css_link + '\n'

    # Insert before the first <style> or before </head>
    if '<style' in html:
        return html.replace('<style', injection + '    <style', 1)
    return html.replace('</head>', injection + '\n</head>', 1)


def update_theme_color(html: str) -> str:
    return re.sub(r'(<meta name="theme-color" content=")[^"]*(")',
                  r'\g<1>#1F3FFB\2', html)


def migrate_file(html_path: Path):
    # Backup
    rel     = html_path.relative_to(SITE_ROOT)
    backup  = BACKUP / rel
    backup.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(html_path, backup)

    html = html_path.read_text(encoding='utf-8')

    # 1. Remove old font links
    html = remove_font_links(html)

    # 2. Strip :root block from inline styles
    html = remove_root_block(html)

    # 3. Replace font-family strings in <style> blocks
    for old, new in FONT_SUBS:
        html = replace_in_style_blocks(html, old, new)

    # 4. Replace hardcoded colours globally (only in CSS contexts)
    for old, new in COLOUR_SUBS:
        html = html.replace(old, new)

    # 5. Remove font-style:italic from style blocks
    html = remove_italic_in_styles(html)

    # 6. Update theme-color meta
    html = update_theme_color(html)

    # 7. Inject Geist + CSS links
    css_path = get_css_rel_path(html_path)
    html = inject_links(html, css_path)

    html_path.write_text(html, encoding='utf-8')
    print(f'  ✓  {rel}')


def main():
    targets = list(SITE_ROOT.glob('*.html')) + \
              list(SITE_ROOT.glob('blog/*.html')) + \
              list(SITE_ROOT.glob('offers/*.html'))

    # Exclude the strategic-cobalt examples (they're already correct)
    targets = [p for p in targets if 'strategic-cobalt' not in str(p)]

    print(f'Migrating {len(targets)} files to Strategic Cobalt...')
    print(f'Backups → {BACKUP}\n')

    for p in sorted(targets):
        try:
            migrate_file(p)
        except Exception as e:
            print(f'  ✗  {p.relative_to(SITE_ROOT)}: {e}', file=sys.stderr)

    print(f'\nDone. Open index.html to verify.')


if __name__ == '__main__':
    main()
