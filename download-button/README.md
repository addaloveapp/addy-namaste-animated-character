# Addy download button

Addy hides behind the Download button and pops out on hover, touch or keyboard focus.
Plain HTML, CSS and JavaScript. No libraries. Everything, artwork included, is in `index.html`.

## Add it to your website

Open `index.html` and copy three marked parts:

1. **CSS**: from "2. ADDY DOWNLOAD BUTTON" to "end of the part to copy", into your stylesheet.
2. **HTML**: the `<div class="addy-dl" data-addy-download>` block, where the button should be.
3. **JavaScript**: the script marked "THE SCRIPT", once, before `</body>`.

Then set your own file or store link in `href`. Keep `download` for a file, remove it for a normal link.

Leave out the parts marked "preview only".

## Settings

| What | Where |
|---|---|
| Button size | `--addy-width: 460px` on `.addy-dl` |
| Room above the button | `padding-top: 41%` on `.addy-dl`. A parent with `overflow: hidden` must include it |
| Rest between animations | `COOLDOWN` at the top of the script |
| Speech bubble text | `Hi!` in the script |
| Bounciness | `CHANNELS` in the script: stiffness, damping |

```js
const addy = document.querySelector('[data-addy-download]').addyDownload;
addy.play('hello');   // 'peek' 'hello' 'slap' 'surprise' 'hide', or empty for random
addy.hide();
```

If your framework adds the button later, call `AddyDownload.mountAll()` afterwards.

## The separate layers

`layers/` holds the transparent images cut from the combined picture. `tools/cut-button.py`
made them: it separates each part, wipes the fingers off the button, and rebuilds what the
picture did not show (chin, lower sleeve, face behind the eyes). The body, eyes and mouth are SVG.
You only need the tool if the artwork changes.
