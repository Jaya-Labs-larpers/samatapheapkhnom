# Self-hosted fonts

These files are committed and served from this origin. **Nothing is requested from Google at
runtime** — no third-party font request, no privacy question for European institutional donors, and
a simpler CSP (`font-src 'self'`).

Titles, text and the navbar use **Inter**, with **Noto Sans Khmer** for Khmer. The Newsreader and
Noto Serif Khmer files are declared but currently unused.

| File                         | Family           | Covers                          | Size  |
| ---------------------------- | ---------------- | ------------------------------- | ----- |
| `inter-latin.woff2`          | Inter            | Basic Latin, weights 400–700    | 38 KB |
| `inter-latin-ext.woff2`      | Inter            | Latin Extended, weights 400–700 | 60 KB |
| `newsreader-latin.woff2`     | Newsreader       | Basic Latin, weights 400–700    | 57 KB |
| `newsreader-latin-ext.woff2` | Newsreader       | Latin Extended, weights 400–700 | 35 KB |
| `noto-sans-khmer.woff2`      | Noto Sans Khmer  | Khmer block, weights 400–700    | 57 KB |
| `noto-serif-khmer.woff2`     | Noto Serif Khmer | Khmer block, weights 400–700    | 59 KB |

All are SIL Open Font Licence.

## Two things that matter about these files

**They are variable fonts.** One file per subset covers the whole 400–700 range, which is smaller
than three static weights. The `@font-face` rules in `src/styles/theme.css` therefore declare
`font-weight: 400 700`. If someone "simplifies" that to a single weight, the browser stops using the
weight axis and synthesises a faux bold instead — which looks noticeably wrong on Khmer.

**`unicode-range` does the work.** A subset file is only downloaded if the page actually renders a
character in its block. So `inter-latin-ext.woff2` costs nothing until a partner name with an
extended letter appears, and an English page does not pay for the Khmer files beyond the one word in
the language toggle — which loads lazily under `font-display: swap`.

`BaseLayout.astro` preloads the faces each locale sets above the fold: Inter for English; Noto Sans
Khmer and Inter for Khmer.

## Regenerating

The download ran once outside the repo. To refresh: request
`https://fonts.googleapis.com/css2?family=Inter:wght@400..700&family=Newsreader:wght@400..700&family=Noto+Serif+Khmer:wght@400..700&display=swap`
with a modern browser User-Agent (an old one gets you TTF instead of WOFF2), take the `latin`,
`latin-ext` and `khmer` blocks, and keep the min/max weight range per file.
