/* ==========================================================================
   PawMotion: the PawMap motion helpers. No dependencies.
   Needs css/pawmap-motion.css. Load it in <head> (no defer) if you want the
   splash screen to appear before anything else paints.

   Quick reference
     PawMotion.splash.show() / .hide()    loading screen (or <html data-pm-splash>)
     PawMotion.pinDrop(markerEl)          drop + squash + dust for a new map pin
     PawMotion.celebrate("Reported!")     sticker slam + confetti
     PawMotion.confetti() / burst(x, y)   doodle particles
     PawMotion.toast("Pin dropped")       bouncy toast
     PawMotion.loading(button, true)      busy button with hopping dots
     PawMotion.shake(el) / bump(el)       error head-shake / "it changed!" pop
     PawMotion.countTo(el, 3)             rolling number + bump
     PawMotion.wipe("map.html")           band-wipe page transition (or a[data-pm-wipe])
     PawMotion.setTheme("night" | "day")  theme swap (or [data-pm-theme-switch])
     PawMotion.trail(true)                paw-print cursor trail easter egg
     PawMotion.split(el)                  letters → spans for wobble / wave
   Automatic: paw stamps on .pm-btn taps, .pm-reveal on scroll.
   Everything respects prefers-reduced-motion.
   ========================================================================== */
(function () {
  "use strict";

  const root = document.documentElement;
  const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => reducedQuery.matches;
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const host = () => document.body || root;
  const SIG = ["var(--pm-sig-1)", "var(--pm-sig-2)", "var(--pm-sig-3)", "var(--pm-sig-4)", "var(--pm-sig-5)"];

  function restart(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth; // reflow so the animation plays again
    el.classList.add(cls);
    el.addEventListener("animationend", () => el.classList.remove(cls), { once: true });
  }

  /* ---- Theme ------------------------------------------------------------ */
  const THEME_KEY = "pm-theme";
  function applyTheme(mode) {
    if (mode === "night") root.dataset.theme = "night";
    else delete root.dataset.theme;
    document.querySelectorAll("[data-pm-theme-switch]").forEach((sw) => {
      sw.setAttribute("aria-checked", String(mode === "night"));
    });
  }
  function setTheme(mode) {
    try { localStorage.setItem(THEME_KEY, mode); } catch (e) { /* private mode */ }
    if (document.startViewTransition && !reduced()) {
      document.startViewTransition(() => applyTheme(mode));
    } else {
      applyTheme(mode);
    }
  }
  function currentTheme() {
    return root.dataset.theme === "night" ? "night" : "day";
  }
  // Apply a saved choice as early as possible to avoid a flash.
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) applyTheme(saved);
  } catch (e) { /* ignore */ }

  /* ---- Letter splitting --------------------------------------------------- */
  function split(el) {
    if (!el || el.dataset.pmSplitDone) return el;
    const text = el.textContent;
    el.setAttribute("aria-label", text.trim());
    el.innerHTML = [...text]
      .map((c, i) => `<span aria-hidden="true" style="--i:${i}">${c === " " ? "&nbsp;" : c}</span>`)
      .join("");
    el.dataset.pmSplitDone = "1";
    return el;
  }

  /* ---- Splash ------------------------------------------------------------- */
  const TIPS = [
    "Sniffing out nearby reports…",
    "Unfolding the map…",
    "Following fresh paw prints…",
    "Counting whiskers…",
    "Waking up the neighbourhood…",
  ];
  const PIN = "M60 144C60 144 10 100 10 58a50 50 0 0 1 100 0c0 42-50 86-50 86z";
  let splashEl = null;
  let splashStart = 0;
  let tipTimer = 0;

  function splashMarkup() {
    const stars = Array.from({ length: 22 }, () => {
      const s = rand(6, 16).toFixed(0);
      return `<i style="left:${rand(2, 98).toFixed(1)}%;top:${rand(2, 96).toFixed(1)}%;--s:${s}px;--d:${rand(1.6, 3.4).toFixed(2)}s;--delay:${rand(0, 2).toFixed(2)}s;--c:${Math.random() > 0.5 ? "var(--pm-pink-300)" : "var(--pm-aqua-300)"}"></i>`;
    }).join("");
    const letters = [..."Pawmap"].map((c, i) => `<span style="--i:${i}">${c}</span>`).join("");
    const trail = Array.from({ length: 7 }, (_, i) => `<span class="pm-shape pm-shape--paw" style="--i:${i}"></span>`).join("");
    return `
      <div class="pm-splash__stars" aria-hidden="true">${stars}</div>
      <div class="pm-splash__stage">
        <div class="pm-splash__pinwrap" aria-hidden="true">
          <svg class="pm-splash__pin" viewBox="0 0 120 150">
            <defs>
              <clipPath id="pm-splash-clip"><path d="${PIN}"/></clipPath>
              <linearGradient id="pm-splash-bands" x1="0" y1="0" x2="0" y2="150" gradientUnits="userSpaceOnUse">
                <stop offset="0" style="stop-color:var(--pm-sig-1)"/><stop offset=".46" style="stop-color:var(--pm-sig-1)"/>
                <stop offset=".46" style="stop-color:var(--pm-sig-2)"/><stop offset=".56" style="stop-color:var(--pm-sig-2)"/>
                <stop offset=".56" style="stop-color:var(--pm-sig-3)"/><stop offset=".66" style="stop-color:var(--pm-sig-3)"/>
                <stop offset=".66" style="stop-color:var(--pm-sig-4)"/><stop offset=".76" style="stop-color:var(--pm-sig-4)"/>
                <stop offset=".76" style="stop-color:var(--pm-sig-5)"/><stop offset="1" style="stop-color:var(--pm-sig-5)"/>
              </linearGradient>
            </defs>
            <g clip-path="url(#pm-splash-clip)">
              <g class="pm-splash__liquid"><g class="pm-splash__wave">
                <path fill="url(#pm-splash-bands)" d="M0 6Q15 0 30 6T60 6T90 6T120 6T150 6T180 6T210 6T240 6V170H0Z"/>
              </g></g>
            </g>
            <path class="pm-splash__outline" pathLength="1" d="${PIN}"/>
            <g class="pm-splash__paw" transform="translate(60 74) scale(3.1) translate(-12 -16)">
              <g><ellipse cx="5.6" cy="10.2" rx="2.3" ry="2.8" transform="rotate(-18 5.6 10.2)"/></g>
              <g><ellipse cx="9.4" cy="5.4" rx="2.3" ry="2.9" transform="rotate(-6 9.4 5.4)"/></g>
              <g><ellipse cx="14.6" cy="5.4" rx="2.3" ry="2.9" transform="rotate(6 14.6 5.4)"/></g>
              <g><ellipse cx="18.4" cy="10.2" rx="2.3" ry="2.8" transform="rotate(18 18.4 10.2)"/></g>
              <path d="M12 11.4c-2.2 0-3.4 2.1-4.8 3.7-1.7 1.9-1.8 4.9 1 5.5 1.6.3 2.6-.9 3.8-.9s2.2 1.2 3.8.9c2.8-.6 2.7-3.6 1-5.5-1.4-1.6-2.6-3.7-4.8-3.7z"/>
              <circle cx="12" cy="23.6" r="1.25"/>
            </g>
          </svg>
        </div>
        <div class="pm-splash__shadow" aria-hidden="true"></div>
        <div class="pm-splash__word" aria-hidden="true">${letters}</div>
        <p class="pm-splash__tip"></p>
      </div>
      <div class="pm-splash__trail" aria-hidden="true">${trail}</div>`;
  }

  const splash = {
    show(opts = {}) {
      if (splashEl && splashEl.isConnected) return splashEl;
      const tips = opts.tips || TIPS;
      splashEl = document.createElement("div");
      splashEl.className = "pm-splash";
      splashEl.setAttribute("role", "status");
      splashEl.setAttribute("aria-label", "Loading PawMap");
      splashEl.innerHTML = splashMarkup();
      host().appendChild(splashEl);
      splashStart = performance.now();
      const tip = splashEl.querySelector(".pm-splash__tip");
      let n = Math.floor(Math.random() * tips.length);
      tip.textContent = tips[n];
      tipTimer = setInterval(() => {
        n = (n + 1) % tips.length;
        tip.classList.remove("is-swapping");
        void tip.offsetWidth;
        tip.classList.add("is-swapping");
        setTimeout(() => { tip.textContent = tips[n]; }, 190);
      }, 2000);
      return splashEl;
    },
    // Waits until the intro has finished (minDuration) so it never cuts off mid-hop.
    hide(opts = {}) {
      if (!splashEl) return Promise.resolve();
      const el = splashEl;
      const min = opts.minDuration ?? (reduced() ? 300 : 2100);
      const wait = Math.max(0, min - (performance.now() - splashStart));
      return new Promise((resolve) => {
        setTimeout(() => {
          clearInterval(tipTimer);
          el.classList.add("is-leaving");
          const done = () => { el.remove(); if (splashEl === el) splashEl = null; resolve(); };
          el.addEventListener("animationend", (e) => { if (e.target === el) done(); });
          setTimeout(done, 1300); // safety net
        }, wait);
      });
    },
  };

  // <html data-pm-splash> shows it straight away and hides it on window load.
  // <html data-pm-splash="manual"> waits for your own PawMotion.splash.hide().
  if (root.hasAttribute("data-pm-splash")) {
    splash.show();
    if (root.getAttribute("data-pm-splash") !== "manual") {
      window.addEventListener("load", () => splash.hide());
    }
  }

  /* ---- Particles ---------------------------------------------------------- */
  function particle(shape, color, size) {
    const p = document.createElement("span");
    p.className = "pm-particle" + (shape === "dot" ? " pm-particle--dot" : "");
    if (shape !== "dot") p.style.setProperty("--_shape", `var(--pm-shape-${shape})`);
    p.style.setProperty("--c", color);
    p.style.setProperty("--s", `${size}px`);
    host().appendChild(p);
    return p;
  }

  function burst(x, y, opts = {}) {
    if (reduced()) return;
    const count = opts.count ?? 12;
    const shapes = opts.shapes || ["paw", "heart", "dot", "star"];
    const colors = opts.colors || SIG.concat("var(--pm-teal-600)");
    const spread = opts.spread ?? 90;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + rand(-0.3, 0.3);
      const dist = rand(spread * 0.5, spread);
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;
      const r = rand(-200, 200);
      const p = particle(pick(shapes), pick(colors), rand(9, 17));
      p.animate(
        [
          { transform: `translate(${x}px, ${y}px) scale(0.3)`, opacity: 1 },
          { transform: `translate(${x + dx}px, ${y + dy}px) scale(1) rotate(${r}deg)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${x + dx * 1.1}px, ${y + dy + 46}px) scale(0.7) rotate(${r * 1.4}deg)`, opacity: 0 },
        ],
        { duration: rand(700, 1000), easing: "cubic-bezier(.15,.8,.3,1)" }
      ).onfinish = () => p.remove();
    }
  }

  function confetti(opts = {}) {
    if (reduced()) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const count = opts.count ?? (w < 600 ? 42 : 80);
    const shapes = opts.shapes || ["paw", "bone", "heart", "star", "dot", "paw"];
    const colors = opts.colors || SIG.concat(
      currentTheme() === "night"
        ? ["var(--pm-aqua-300)", "var(--pm-aqua-400)", "var(--pm-pink-300)"]
        : ["var(--pm-teal-600)", "var(--pm-pink-500)", "var(--pm-sun-400)"]
    );
    for (let i = 0; i < count; i++) {
      const x = rand(0, w);
      const sway = rand(40, 110) * (Math.random() > 0.5 ? 1 : -1);
      const spin = rand(-540, 540);
      const p = particle(pick(shapes), pick(colors), rand(11, 22));
      p.animate(
        [
          { transform: `translate(${x}px, -40px) rotate(0deg)`, opacity: 1 },
          { transform: `translate(${x + sway}px, ${h * 0.35}px) rotate(${spin * 0.4}deg)`, offset: 0.35 },
          { transform: `translate(${x - sway * 0.6}px, ${h * 0.7}px) rotate(${spin * 0.75}deg)`, opacity: 1, offset: 0.7 },
          { transform: `translate(${x + sway * 0.3}px, ${h + 40}px) rotate(${spin}deg)`, opacity: 0.6 },
        ],
        { duration: rand(1900, 3200), delay: rand(0, 450), easing: "cubic-bezier(.25,.4,.5,1)", fill: "backwards" }
      ).onfinish = () => p.remove();
    }
  }

  /* ---- Celebration -------------------------------------------------------- */
  function celebrate(title = "Reported!", sub = "Thanks for looking out ✿") {
    const wrap = document.createElement("div");
    wrap.className = "pm-celebrate";
    wrap.setAttribute("role", "status");
    wrap.innerHTML = `
      <div class="pm-celebrate__badge">
        <span class="pm-shape pm-shape--paw" aria-hidden="true"></span>
        <div class="pm-celebrate__title"></div>
        <div class="pm-celebrate__sub"></div>
      </div>`;
    const t = wrap.querySelector(".pm-celebrate__title");
    t.textContent = title;
    split(t);
    wrap.querySelector(".pm-celebrate__sub").textContent = sub;
    host().appendChild(wrap);
    if (!reduced()) {
      setTimeout(() => {
        const b = wrap.querySelector(".pm-celebrate__badge").getBoundingClientRect();
        burst(b.left + b.width / 2, b.top + b.height / 2, { count: 16, spread: Math.max(b.width, 160) * 0.8 });
        confetti();
      }, 320);
    }
    setTimeout(() => {
      wrap.classList.add("is-leaving");
      setTimeout(() => wrap.remove(), 360);
    }, 2200);
  }

  /* ---- Small effects ------------------------------------------------------ */
  const shake = (el) => restart(el, "pm-shake");
  const bump = (el) => restart(el, "pm-bump");

  function countTo(el, to, duration = 450) {
    const from = parseInt(el.textContent, 10) || 0;
    if (reduced() || from === to) { el.textContent = to; bump(el); return; }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(step);
      else bump(el);
    };
    requestAnimationFrame(step);
  }

  function pinDrop(marker) {
    if (reduced()) return;
    restart(marker, "pm-drop");
    const bits = [
      Object.assign(document.createElement("span"), { className: "pm-drop-ring" }),
      Object.assign(document.createElement("span"), { className: "pm-puff pm-puff--l" }),
      Object.assign(document.createElement("span"), { className: "pm-puff pm-puff--r" }),
    ];
    bits.forEach((b) => marker.appendChild(b));
    setTimeout(() => bits.forEach((b) => b.remove()), 1200);
  }

  let toastEl = null;
  let toastTimer = 0;
  function toast(message, opts = {}) {
    if (toastEl) toastEl.remove();
    clearTimeout(toastTimer);
    const t = document.createElement("div");
    t.className = "pm-toast";
    t.setAttribute("role", "status");
    t.innerHTML = `<span class="pm-shape pm-shape--${opts.shape || "paw"}" aria-hidden="true" style="font-size:1.25rem;color:var(--pm-sun-300)"></span>`;
    t.append(document.createTextNode(message));
    host().appendChild(t);
    toastEl = t;
    toastTimer = setTimeout(() => {
      t.classList.add("is-leaving");
      setTimeout(() => { t.remove(); if (toastEl === t) toastEl = null; }, 330);
    }, opts.duration || 2400);
    return t;
  }

  function loading(btn, on = true) {
    btn.classList.toggle("is-loading", on);
    btn.toggleAttribute("aria-busy", on);
    const existing = btn.querySelector(":scope > .pm-loader-hop");
    if (on && !existing) {
      const dots = document.createElement("span");
      dots.className = "pm-loader-hop";
      dots.setAttribute("aria-hidden", "true");
      dots.innerHTML = "<span></span><span></span><span></span>";
      btn.appendChild(dots);
    } else if (!on && existing) {
      existing.remove();
    }
  }

  /* ---- Page wipe ---------------------------------------------------------- */
  const WIPE_KEY = "pm-wipe";
  function wipeEl(state) {
    const w = document.createElement("div");
    w.className = `pm-wipe ${state}`;
    w.setAttribute("aria-hidden", "true");
    w.innerHTML = [0, 1, 2, 3, 4].map((i) => `<i style="--i:${i}"></i>`).join("");
    host().appendChild(w);
    return w;
  }
  function wipe(target) {
    const go = () => (typeof target === "function" ? target() : (window.location.href = target));
    if (reduced()) return go();
    const w = wipeEl("is-covering");
    setTimeout(() => {
      if (typeof target === "function") {
        go();
        w.className = "pm-wipe is-revealing";
        setTimeout(() => w.remove(), 760);
      } else {
        try { sessionStorage.setItem(WIPE_KEY, "1"); } catch (e) { /* ignore */ }
        go();
      }
    }, 700);
  }
  // Arriving from a wipe: start covered, then reveal.
  try {
    if (sessionStorage.getItem(WIPE_KEY)) {
      sessionStorage.removeItem(WIPE_KEY);
      if (!reduced()) {
        const w = wipeEl("is-revealing");
        setTimeout(() => w.remove(), 900);
      }
    }
  } catch (e) { /* ignore */ }

  /* ---- Cursor paw trail --------------------------------------------------- */
  let trailOn = false;
  let last = null;
  let side = 1;
  function onTrailMove(e) {
    if (e.pointerType !== "mouse") return;
    if (last && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 28) return;
    const angle = last ? Math.atan2(e.clientY - last.y, e.clientX - last.x) : 0;
    last = { x: e.clientX, y: e.clientY };
    side *= -1;
    const ox = Math.cos(angle + Math.PI / 2) * 7 * side;
    const oy = Math.sin(angle + Math.PI / 2) * 7 * side;
    const p = document.createElement("span");
    p.className = "pm-trail-print";
    p.style.left = `${e.clientX + ox}px`;
    p.style.top = `${e.clientY + oy}px`;
    p.style.setProperty("--r", `${(angle * 180) / Math.PI + 90}deg`);
    host().appendChild(p);
    p.addEventListener("animationend", () => p.remove());
  }
  function trail(on = !trailOn) {
    if (reduced() && on) return false;
    trailOn = on;
    last = null;
    window[on ? "addEventListener" : "removeEventListener"]("pointermove", onTrailMove, { passive: true });
    return trailOn;
  }

  /* ---- Reveal on scroll --------------------------------------------------- */
  let revealObserver = null;
  function reveal(scope = document) {
    const els = scope.querySelectorAll(".pm-reveal:not(.is-in), [data-pm-reveal]:not(.is-in)");
    if (reduced() || !("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("pm-reveal", "is-in"));
      return;
    }
    revealObserver ||= new IntersectionObserver(
      (entries) => {
        let i = 0;
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          en.target.style.setProperty("--i", i++);
          en.target.classList.add("is-in");
          revealObserver.unobserve(en.target);
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );
    els.forEach((el) => {
      el.classList.add("pm-reveal");
      revealObserver.observe(el);
    });
  }

  /* ---- Auto wiring -------------------------------------------------------- */
  // Paw stamp where buttons are tapped.
  document.addEventListener("pointerdown", (e) => {
    if (reduced()) return;
    const target = e.target.closest(".pm-btn, [data-pm-stamp]");
    if (!target || target.disabled || target.matches("[data-pm-no-stamp]")) return;
    const s = document.createElement("span");
    s.className = "pm-stamp";
    s.style.left = `${e.clientX}px`;
    s.style.top = `${e.clientY}px`;
    s.style.setProperty("--r", `${rand(-35, 35).toFixed(0)}deg`);
    host().appendChild(s);
    s.addEventListener("animationend", () => s.remove());
  });

  document.addEventListener("click", (e) => {
    // Favourite buttons
    const fav = e.target.closest(".pm-fav");
    if (fav) {
      const on = fav.getAttribute("aria-pressed") !== "true";
      fav.setAttribute("aria-pressed", String(on));
      if (on) {
        const r = fav.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height / 2, { count: 10, spread: 46, shapes: ["heart", "dot", "paw"] });
      }
    }
    // Theme switches
    const sw = e.target.closest("[data-pm-theme-switch]");
    if (sw) setTheme(currentTheme() === "night" ? "day" : "night");
    // Wipe links
    const link = e.target.closest("a[data-pm-wipe]");
    if (link && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
      e.preventDefault();
      wipe(link.href);
    }
  });

  function init() {
    document.querySelectorAll("[data-pm-split], [data-pm-wobble]").forEach(split);
    applyTheme(currentTheme());
    reveal();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.PawMotion = {
    splash, pinDrop, celebrate, confetti, burst, toast, loading, shake, bump, countTo,
    wipe, setTheme, theme: currentTheme, trail, split, reveal,
  };
})();
