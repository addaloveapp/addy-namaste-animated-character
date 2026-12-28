import { useRef, useState } from 'react';
import AddyAnimation, { STATES } from './addy/index.js';
import './demo.css';

/* Example section. Your own site only needs <AddyAnimation />. */

const BUTTONS = [
  [STATES.WELCOME, 'Wave hello'],
  [STATES.PLAYFUL, 'Play'],
  [STATES.HEART_GLOW, 'Heart glow'],
  [STATES.HAPPY, 'Happy'],
  [STATES.WINK, 'Wink'],
  [STATES.SURPRISED, 'Surprised'],
  [STATES.BLINK, 'Blink'],
];

export default function WhatIsAddaLove() {
  const addy = useRef(null);
  const [current, setCurrent] = useState(STATES.IDLE);

  return (
    <section className="demo">
      <div className="demo__text">
        <h1>What is AddaLove?</h1>
        <p>A place to connect, share and belong. Meet Addy: move your mouse and Addy looks at you, or tap Addy to play.</p>
        <div className="demo__buttons" role="group" aria-label="Animations">
          {BUTTONS.map(([state, text]) => (
            <button key={state} type="button" className={current === state ? 'is-on' : ''} onClick={() => addy.current?.play(state)}>
              {text}
            </button>
          ))}
        </div>
      </div>
      <AddyAnimation ref={addy} onStateChange={setCurrent} />
    </section>
  );
}
