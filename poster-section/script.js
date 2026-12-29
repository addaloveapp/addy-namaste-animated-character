/* AddaLove section: entrance triggers, pointer depth and touch hearts.
   All looping animation lives in style.css. */
(() => {
  'use strict';

  const DUST = { phone: 12, desktop: 24 };  // number of floating particles
  const DEPTH = { x: 14, y: 9 };            // how far layers follow the pointer, in px
  const COLOURS = ['#ff7bea', '#a98bff', '#6fb6ff', '#ffd66b'];

  const random = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const clamp = (value) => Math.max(-1, Math.min(1, value));

  function start(section) {
    if (section.dataset.alStarted) return;
    section.dataset.alStarted = 'true';

    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm || !('IntersectionObserver' in window)) return; // the finished poster is simply shown

    /* ---- Entrance: each part animates once, when it scrolls into view ---- */
    section.classList.add('al--ready');
    const entrance = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        entrance.unobserve(entry.target);
      }
    }, { threshold: 0.12 });
    section.querySelectorAll('[data-reveal]').forEach((part) => entrance.observe(part));

    /* ---- Loops only run while the section is on screen ---- */
    let live = false;
    new IntersectionObserver(([entry]) => {
      live = entry.isIntersecting;
      section.classList.toggle('is-live', live);
      if (live) move();
    }).observe(section);

    /* ---- Floating particles ---- */
    const dust = section.querySelector('[data-dust]');
    const amount = section.clientWidth < 700 ? DUST.phone : DUST.desktop;
    for (let i = 0; i < amount; i++) {
      const dot = document.createElement('i');
      dot.className = 'al-dust';
      const time = random(11, 20);
      dot.style.cssText = `--x:${random(2, 98)}%;--y:${random(20, 98)}%;--size:${random(1.5, 3.5)}px;--c:${pick(COLOURS)};--t:${time}s;--d:${-random(0, time)}s;--dx:${random(-40, 40)}px`;
      dust.append(dot);
    }

    /* ---- Depth: layers drift with the mouse or finger ---- */
    const layers = [...section.querySelectorAll('[data-depth]')].map((node) => ({ node, depth: Number(node.dataset.depth) }));
    const light = section.querySelector('[data-cursor]');
    const goal = { x: 0, y: 0, lx: 0, ly: 0 };
    const now = { x: 0, y: 0, lx: 0, ly: 0 };
    let frame = 0;
    let last = 0;

    function move() {
      if (!frame && live) { last = performance.now(); frame = requestAnimationFrame(draw); }
    }
    function draw(time) {
      frame = 0;
      const ease = 1 - Math.exp(-Math.min(time - last, 50) / 130); // same speed on 60 and 120 Hz
      last = time;
      let rest = true;
      for (const key in goal) {
        now[key] += (goal[key] - now[key]) * ease;
        if (Math.abs(goal[key] - now[key]) > (key.length > 1 ? 0.5 : 0.002)) rest = false;
      }
      for (const { node, depth } of layers) {
        node.style.transform = `translate3d(${(now.x * depth * DEPTH.x).toFixed(2)}px, ${(now.y * Math.abs(depth) * DEPTH.y).toFixed(2)}px, 0)`;
      }
      light.style.transform = `translate3d(${now.lx.toFixed(1)}px, ${now.ly.toFixed(1)}px, 0)`;
      if (!rest && live) frame = requestAnimationFrame(draw); // stops by itself when settled
    }
    function follow(event) {
      const box = section.getBoundingClientRect();
      goal.x = clamp(((event.clientX - box.left) / box.width) * 2 - 1);
      goal.y = clamp((event.clientY / innerHeight) * 2 - 1);
      goal.lx = event.clientX - box.left;
      goal.ly = event.clientY - box.top;
      section.classList.add('is-pointing');
      move();
    }
    function release() {
      goal.x = goal.y = 0;
      section.classList.remove('is-pointing');
      move();
    }

    /* ---- A tap releases a few small hearts ---- */
    function hearts(event) {
      const box = section.getBoundingClientRect();
      for (let i = 0; i < 5; i++) {
        const heart = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        heart.setAttribute('viewBox', '0 0 100 100');
        heart.setAttribute('class', 'al-tap');
        heart.setAttribute('aria-hidden', 'true');
        heart.innerHTML = '<use href="#al-heart"/>';
        heart.style.cssText = `--x:${event.clientX - box.left}px;--y:${event.clientY - box.top}px;--size:${random(12, 22)}px;--c:${pick(COLOURS)};--dx:${random(-60, 60)}px;--dy:${random(-110, -45)}px;--r:${random(-40, 40)}deg`;
        heart.addEventListener('animationend', () => heart.remove());
        section.append(heart);
      }
    }

    const passive = { passive: true };
    section.addEventListener('pointermove', follow, passive);
    section.addEventListener('pointerdown', follow, passive);
    section.addEventListener('click', hearts, passive); // not fired by scrolling
    section.addEventListener('pointerleave', release, passive);
    section.addEventListener('pointercancel', release, passive);
  }

  const startAll = () => document.querySelectorAll('[data-addalove]').forEach(start);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startAll);
  else startAll();
  window.AddaLovePoster = { start: startAll }; // call again if a framework adds the section later
})();
