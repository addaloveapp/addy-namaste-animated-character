# Addy, the AddaLove mascot (React + SVG + GSAP)

An interactive, state-driven character. No video, GIF, canvas or backend.

```
npm install
npm run dev      # preview at http://localhost:5173
```

## Add it to your site

1. Copy the folder `src/addy` into your project, for example to `src/components/addy`.
2. `npm install gsap`
3. Use it in your "What is AddaLove?" section:

```jsx
import AddyAnimation from './components/addy';

<AddyAnimation />
```

The background is transparent. Addy fills the width of its parent, up to 760px, and keeps
its shape. For another size: `<AddyAnimation style={{ maxWidth: 520 }} />`.

Next.js: works as is (`AddyAnimation.jsx` starts with `'use client'`). If your version only
allows global CSS in the root layout, move the `Addy.css` import there.

## Control it

```jsx
import { useRef } from 'react';
import AddyAnimation, { STATES } from './components/addy';

const addy = useRef(null);

<AddyAnimation ref={addy} onStateChange={(state) => console.log(state)} />
<button onClick={() => addy.current.play(STATES.WELCOME)}>Say hello</button>
```

States: `IDLE` `WELCOME` `BLINK` `WINK` `HAPPY` `SURPRISED` `HEART_GLOW` `PLAYFUL`

| Prop | Default | Meaning |
|---|---|---|
| `state` | | Changing it plays that state |
| `autoWelcome` | `true` | Wave the first time Addy scrolls into view |
| `followPointer` | `true` | Head and eyes follow the mouse |
| `interactive` | `true` | Click Addy to play, click the chest heart to make it glow |
| `showPanel` | `true` | Code panel (also hides the hand holding it) |
| `showEffects` | `true` | Rings, hearts, symbols and particles |
| `onStateChange` | | Called with the new state |
| `label` | | Description for screen readers |

## Files in `src/addy`

| File | Role |
|---|---|
| `AddyAnimation.jsx` | The component and its state controller |
| `AddyCharacter.jsx` | The layered SVG character and code panel |
| `AddyEffects.jsx` | Rings, symbols, hearts, particles |
| `Addy.css` | Glow, particles, layout |
| `addyRig.js` | Turns animation values into a pose, adds hair and tail follow-through |
| `addyTimelines.js` | One reusable GSAP timeline per state. Change timing here |
| `addyArt.js` | The artwork layers (generated) |

`tools/cut-layers.py` made `addyArt.js` from the original picture. You only need it if the artwork changes.

The code panel uses a few letters of JetBrains Mono (SIL Open Font License, see `JetBrainsMono-LICENSE.txt`).

Visitors who turned on "reduce motion" get a calm still Addy whose expressions still change.
