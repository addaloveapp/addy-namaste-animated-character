# AddaLove animated poster section

Plain HTML, CSS and JavaScript. No libraries, no canvas, no build step. Open `index.html` to see it.

```
poster-section/
  index.html      the section
  style.css       layout and all looping animation
  script.js       scroll triggers, pointer depth, touch hearts
  assets/         transparent layers cut from the poster, and the font
  tools/          optional: the Node.js script that cut the layers
```

## Add it to your website

1. Copy `style.css`, `script.js` and the `assets` folder to your site, keeping them side by side.
2. In `<head>`: `<link rel="stylesheet" href="style.css">`
3. Paste everything between the two "ADDALOVE SECTION" comments from `index.html` where you want it.
4. Before `</body>`: `<script src="script.js" defer></script>`

If you move `assets`, update the `assets/...` paths in the HTML and the font path at the top of
`style.css`. Every class starts with `al`, so your other styles are not affected.
If a framework adds the section after page load, call `AddaLovePoster.start()`.

## Layouts

The section reacts to its own width: below 620px phone, 620 to 999px the poster layout, from 1000px desktop.

## Assets

| File | Used for |
|---|---|
| `man.webp`, `woman.webp` | People, background removed, otherwise unchanged |
| `logo.webp` | Logo |
| `emoji-*.webp` | Faces |
| `emoji-happy-eyes.webp`, `tear-*.webp`, `heart-eye-*.webp` | Parts that move on their own |
| `inter.woff2` | Inter font (SIL Open Font License, see `inter-LICENSE.txt`) |

To use sharper artwork, export transparent images with the same proportions and file names.
Bubbles, stars, light trails, badges and hearts are drawn in SVG.

## Common changes

| What | Where |
|---|---|
| Number of particles, pointer depth | `DUST`, `DEPTH` at the top of `script.js` |
| Entrance order | `--d` (delay) on each part in `index.html` |
| Trail speed | `--t` on `.al-flow` and `.al-spark` in `index.html` |
| Trail colours | gradients `al-pink`, `al-cyan`, ... at the top of the section |
