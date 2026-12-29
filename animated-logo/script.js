/* AddaLove animated logo: cursor tilt, spring bounces, touch and click effects.
   The idle animation is in style.css. */
(() => {
  'use strict';

  const TILT = 15;           // strongest tilt, in degrees
  const FASTER = 1.9;        // conversation speed while awake
  const TOUCH_TIME = 1900;   // how long a touch keeps the logo awake, in ms
  const LINK_DELAY = 380;    // lets the burst show before a link opens, 0 = at once
  const COLOURS = ['#ff4fb0', '#ff8fd6', '#8f7bff', '#4fa8ff', '#ffb35c'];
  const STAR = 'M50 0C53 34 66 47 100 50 66 53 53 66 50 100 47 66 34 53 0 50 34 47 47 34 50 0Z';

  const random = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  function mount(logo) {
    if (logo.dataset.adlReady) return;
    logo.dataset.adlReady = 'true';
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // still logo, normal link

    const find = (selector) => [...logo.querySelectorAll(selector)];
    const [tilt] = find('[data-tilt]'), [pop] = find('[data-pop]'), [stars] = find('[data-stars]');
    const [link] = find('[data-link]'), [burst] = find('[data-burst]'), [gloss] = find('.adl-gloss');
    const pinkParts = find('[data-hop="pink"]'), blueParts = find('[data-hop="blue"]');

    /* ---- Travelling lights and floating sparkles ---- */
    const cycle = parseFloat(getComputedStyle(logo).getPropertyValue('--adl-cycle')) || 8;
    for (const [side, start] of [['pink', 0], ['blue', cycle / 2]]) {
      for (let i = 0; i < 9; i++) {
        const spark = document.createElement('span');
        const delay = start + i * cycle * 0.026 + 0.15 - cycle;
        const size = i % 3 ? random(1.5, 2.3) : random(2.8, 3.6);
        spark.className = `adl-spark adl-spark--${side}`;
        spark.style.cssText = `--d:${delay.toFixed(2)}s;--s:${size.toFixed(2)};--h:${(-[14, 34, 22, 46, 10, 28, 40, 18, 32][i] + random(-2, 2)).toFixed(1)}`;
        spark.append(document.createElement('i'));
        link.append(spark);
      }
    }
    for (let i = 0; i < 12; i++) {
      const mote = document.createElement('i');
      const time = random(6, 11);
      mote.className = 'adl-mote';
      mote.style.cssText = `--x:${random(2, 96).toFixed(1)};--y:${random(20, 100).toFixed(1)};--s:${random(0.8, 1.7).toFixed(2)};--c:${pick(COLOURS)};--t:${time.toFixed(1)}s;--d:${(-random(0, time)).toFixed(1)}s;--dx:${random(-5, 5).toFixed(1)}`;
      burst.append(mote);
    }

    /* ---- Springs: [stiffness, damping]. They only run while something moves. ---- */
    const spring = (k, c, value = 0) => ({ k, c, value, goal: value, speed: 0 });
    const s = {
      rx: spring(110, 13), ry: spring(110, 13),
      pinkY: spring(210, 11), pinkR: spring(150, 10),
      blueY: spring(210, 11), blueR: spring(150, 10),
      pop: spring(260, 13, 1), stars: spring(150, 11, 1),
    };
    let frame = 0, last = 0, visible = true;

    function run() {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
    function step(now) {
      frame = 0;
      let left = Math.min((now - last) / 1000, 0.05);
      last = now;
      let moving = false;
      while (left > 0) {                      // small fixed steps: same motion on every screen
        const dt = Math.min(left, 1 / 240);
        for (const key in s) {
          const p = s[key];
          p.speed += ((p.goal - p.value) * p.k - p.speed * p.c) * dt;
          p.value += p.speed * dt;
        }
        left -= dt;
      }
      for (const key in s) {
        const p = s[key];
        if (Math.abs(p.speed) > 0.004 || Math.abs(p.goal - p.value) > 0.0008) moving = true;
        else { p.value = p.goal; p.speed = 0; }
      }
      tilt.style.transform = `rotateX(${s.rx.value.toFixed(3)}deg) rotateY(${s.ry.value.toFixed(3)}deg)`;
      pop.style.transform = `scale(${s.pop.value.toFixed(4)})`;
      stars.style.transform = `scale(${s.stars.value.toFixed(4)})`;
      const pink = `translateY(${s.pinkY.value.toFixed(3)}%) rotate(${s.pinkR.value.toFixed(3)}deg)`;
      const blue = `translateY(${s.blueY.value.toFixed(3)}%) rotate(${s.blueR.value.toFixed(3)}deg)`;
      for (const part of pinkParts) part.style.transform = pink;
      for (const part of blueParts) part.style.transform = blue;
      if (moving && visible) frame = requestAnimationFrame(step);
    }

    /* ---- Actions ---- */
    function hop(power = 1, gap = 110) {
      s.pinkY.speed -= 55 * power; s.pinkR.speed += 26 * power;
      setTimeout(() => { s.blueY.speed -= 55 * power; s.blueR.speed -= 26 * power; run(); }, gap);
      run();
    }
    function heartbeat(power = 1) {
      s.pop.speed += 1.5 * power;
      setTimeout(() => { s.pop.speed += 1.1 * power; run(); }, 190);
      s.stars.speed += 2.4 * power;
      run();
    }
    function sparkle(amount, reach) {
      for (let i = 0; i < amount; i++) {
        const star = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        star.setAttribute('viewBox', '0 0 100 100');
        star.innerHTML = `<path d="${STAR}" fill="${pick(COLOURS)}"/><circle cx="50" cy="50" r="13" fill="#fff"/>`;
        const size = random(2.4, 6);
        star.style.cssText = `width:${size}%;left:${50 - size / 2}%;top:${60 - size / 2}%`;
        burst.append(star);
        const angle = (i / amount) * Math.PI * 2 + random(-0.2, 0.2);
        const far = random(0.7, 1) * reach * logo.offsetWidth;
        const x = Math.cos(angle) * far, y = Math.sin(angle) * far, turn = random(-160, 160);
        star.animate([
          { opacity: 0, transform: `translate(${x * 0.45}px, ${y * 0.45}px) scale(.2)` },
          { opacity: 1, transform: `translate(${x * 0.8}px, ${y * 0.8}px) rotate(${turn * 0.6}deg) scale(1)`, offset: 0.35 },
          { opacity: 0, transform: `translate(${x}px, ${y + far * 0.08}px) rotate(${turn}deg) scale(.1)` },
        ], { duration: random(700, 1200), delay: random(0, 90), easing: 'cubic-bezier(.15,.75,.35,1)' }).finished.then(() => star.remove(), () => star.remove());
      }
    }
    function wave() {
      const glow = logo.querySelector('.adl-glow').cloneNode();
      glow.className = 'adl-glow adl-glow--wave';
      logo.querySelector('.adl-glow').before(glow);
      glow.animate([{ opacity: 0.9, transform: 'scale(.92)' }, { opacity: 0, transform: 'scale(1.32)' }], { duration: 850, easing: 'cubic-bezier(.2,.7,.3,1)' }).finished.then(() => glow.remove(), () => glow.remove());
    }

    /* The whole conversation speeds up together, so nothing gets out of step */
    function pace(rate) {
      for (const animation of logo.getAnimations({ subtree: true })) {
        if ((animation.animationName || '').startsWith('adl-say')) animation.updatePlaybackRate(rate);
      }
    }
    let awake = false, sleepTimer = 0;
    function wake() {
      clearTimeout(sleepTimer);
      if (awake) return;
      awake = true;
      logo.classList.add('is-awake');
      pace(FASTER);
    }
    function rest() {
      clearTimeout(sleepTimer);
      awake = false;
      logo.classList.remove('is-awake');
      pace(1);
      s.rx.goal = s.ry.goal = 0;
      run();
    }

    /* ---- Mouse ---- */
    function lean(event, amount) {
      const box = logo.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
      const y = Math.max(0, Math.min(1, (event.clientY - box.top) / box.height));
      s.ry.goal = (x - 0.5) * 2 * TILT * amount;
      s.rx.goal = (0.5 - y) * 2 * TILT * amount;
      gloss.style.setProperty('--gx', (x * 100).toFixed(1));
      gloss.style.setProperty('--gy', (y * 100).toFixed(1));
      run();
    }
    logo.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      wake(); hop(0.8); sparkle(10, 0.52);
    });
    logo.addEventListener('pointermove', (event) => { if (event.pointerType !== 'touch') lean(event, 1); }, { passive: true });
    logo.addEventListener('pointerleave', (event) => { if (event.pointerType !== 'touch') rest(); });

    /* ---- Touch: never blocks scrolling ---- */
    logo.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'touch') return;
      wake(); lean(event, 0.6); hop(0.8); heartbeat(0.7); sparkle(8, 0.48);
      sleepTimer = setTimeout(rest, TOUCH_TIME);
    }, { passive: true });

    /* ---- Keyboard ---- */
    logo.addEventListener('focus', () => { if (logo.matches(':focus-visible')) { wake(); hop(0.8); } });
    logo.addEventListener('blur', rest);

    /* ---- Click: burst, then follow the link ---- */
    logo.addEventListener('click', (event) => {
      hop(1.25, 0); heartbeat(1.3); wave(); sparkle(22, 0.62);
      const target = logo.getAttribute('href') || '';
      if (target.startsWith('#')) { if (target === '#') event.preventDefault(); return; }
      const plain = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
      if (!target || !LINK_DELAY || !plain || event.defaultPrevented || (logo.target && logo.target !== '_self') || logo.hasAttribute('download')) return;
      event.preventDefault();
      setTimeout(() => { location.href = logo.href; }, LINK_DELAY);
    });

    /* ---- Entrance, then rest whenever the logo is off screen ---- */
    let entered = false;
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      logo.classList.toggle('is-asleep', !visible);
      if (!visible) return;
      if (!entered) {
        entered = true;
        logo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' });
        s.pop.value = 0.7;
        s.pinkR.value = -2.4; s.pinkY.value = 5;
        s.blueR.value = 2.4; s.blueY.value = 5;
        s.stars.value = 0;
        setTimeout(() => { heartbeat(0.9); wave(); sparkle(12, 0.5); }, 420);
      }
      run();
    }).observe(logo);
  }

  const mountAll = () => document.querySelectorAll('[data-addalove-logo]').forEach(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAll);
  else mountAll();
  window.AddaLoveLogo = { mount, mountAll }; // for logos added to the page later
})();
