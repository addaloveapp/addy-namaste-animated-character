# AddaLove animated logo

Plain HTML, CSS and JavaScript. No libraries, no canvas, no build step. Open `index.html` to see it.

```
animated-logo/
  index.html      the logo
  style.css       idle animation, glow, 3D layers
  script.js       tilt, springs, touch and click effects
  assets/         transparent layers + addalove-logo-original.png (your original, for reference)
  tools/          optional: the Node.js script that cut the layers
```

## Add it to your website

1. Copy `style.css`, `script.js` and `assets` to your site, side by side. If you already have files
   with those names, rename these first.
2. In `<head>`: `<link rel="stylesheet" href="style.css">`
3. Paste the part of `index.html` between the two "ADDALOVE LOGO" comments where you want the logo.
4. Before `</body>`: `<script src="script.js" defer></script>`
5. Change `href="#"` to your home page, for example `href="/"`.

`addalove-logo-original.png` is not loaded by the page. Keep it as your master copy.

## Size

```css
.adl { --adl-size: 64px; }   /* menu bar */
```

In a menu bar, leave out the `<div class="adl-scene">` around the link. It is only there to centre a
large logo and give its glow room. Below 110px the smallest sparkles are switched off.

## Settings

| What | Where |
|---|---|
| Length of one conversation | `--adl-cycle` in `style.css` |
| Tilt, hover speed, touch time | `TILT`, `FASTER`, `TOUCH_TIME` in `script.js` |
| Pause before a click opens the link | `LINK_DELAY` in `script.js`, 0 for none |

If a framework adds the logo after page load, call `AddaLoveLogo.mountAll()`.
