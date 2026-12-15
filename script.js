/* ============================================================
   A WORTHLESS ENDEAVOR — script.js
   THE SHARED SCRIPT — every page of the site loads this file.
   Each feature wakes only when it finds its own elements on
   the page (see SECTION 8), so the same file serves the
   landing page (field + panels) and every prose page.

   STRUCTURE OF THIS FILE:
     SECTION 0 ... the star sky: harvest a photo, or invent one
     SECTION 1 ... screen measuring / resize
     SECTION 2 ... the randomness engine (stable per-tile seeds)
     SECTION 3 ... color rules + THE BLINK + THE COLOR-SPEED DIAL
     SECTION 4 ... cameras, drag/flick input, THE COUNTERWEIGHT
     SECTION 5 ... UI wiring: Archive, drawer, buttons,
                   THE MOTION DAMPER
     SECTION 6 ... the sound bay (optional NASA ambience)
     SECTION 7 ... THE RENDER LOOP (everything drawn, every frame)
     SECTION 8 ... THE MARKDOWN READER (renders posts/*.md)

   THE SPEED TABLE — the four idle speeds that create depth.
   KEEP THESE RANKS when tuning or the 3-D illusion collapses:
     1. far stars   ~0.9 px/s   (almost static)
     2. mid stars   ~6.3 px/s   (the medium plan)
     3. diamonds    ~6.6 px/s   (between mid and near — critical)
     4. near stars  ~13.3 px/s  (the fast plan)
   All four apply only while the MOTION DAMPER (SECTION 5)
   has travel switched ON.
   ============================================================ */
(() => {
  "use strict";

  /* ==========================================================
     PAGE DETECTION — decide what this page needs.
     The field engine (Sections 0–7) runs only if the canvas
     is present. The markdown reader (Section 8) runs only if
     the #post article is present. A page may use either,
     neither, or both.
     ========================================================== */
  const canvas = document.getElementById('field');
  const RUN_FIELD = !!canvas;
  const RUN_POSTS = !!document.getElementById('post');

  /* Only shared UI wiring touches these; the field-scoped
     elements are grabbed inside the field block below. */
  const menuBtn   = document.getElementById('menuBtn');
  const soundBtn  = document.getElementById('soundBtn');
  const motionBtn = document.getElementById('motionBtn');
  const mark      = document.getElementById('mark');

  /* Shared state used by both the field engine and the damper. */
  let travelOn = true;   // the motion damper's master switch

  /* ==========================================================
     SECTION 5: UI WIRING — Archive, drawer, buttons,
                            *** THE MOTION DAMPER ***

     WHAT IT DOES: body classes drive every panel on the page:
       body.open         → glass pane floods the viewport, then
                           the white Archive blooms onto it
                           (stopping above the wordmark — see the
                           LAYOUT GUARD in style.css).
       body.drawer-open  → the smoked-glass drawer slides up.
     Opening the Archive closes the drawer (one chamber at a
     time). The wordmark is the drawer's only door. Escape
     closes both. CSS owns all animation — this section only
     toggles classes.

     *** THE MOTION DAMPER *** — the diamond button, third in
     the helm. It pauses ONLY the field's autonomous TRAVEL:
       PAUSED by it:  the star tide, the diamond march, and the
                      stellar wind (SECTION 7 consults travelOn).
       UNAFFECTED:    hue-shifting, star twinkle (local motion —
                      color and brightness, not position), drag/
                      flick/arrow movement (user-initiated), and
                      the sound bay.
     DEFAULT: travel ON. Two exceptions start it OFF instead:
       1. The visitor's OS reports prefers-reduced-motion.
       2. The visitor previously chose OFF (remembered in
          localStorage under the key below — only this single
          preference is ever stored; the site tracks nothing
          else).
     ========================================================== */
  const MOTION_PREF_KEY = 'awe-travel-on';

  const isOpen = () => document.body.classList.contains('open');

  function openPanel() {
    document.body.classList.add('open');
    closeDrawer();
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
  }
  function closePanel() {
    document.body.classList.remove('open');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }
  if (menuBtn) {
    menuBtn.addEventListener('click', () =>
      isOpen() ? closePanel() : openPanel());
  }

  function openDrawer() {
    document.body.classList.add('drawer-open');
    if (mark) mark.setAttribute('aria-expanded', 'true');
  }
  function closeDrawer() {
    document.body.classList.remove('drawer-open');
    if (mark) mark.setAttribute('aria-expanded', 'false');
  }
  if (mark) {
    mark.addEventListener('click', () =>
      document.body.classList.contains('drawer-open')
        ? closeDrawer() : openDrawer());
  }

  /* --- The damper itself --- */
  /* Restore a previous choice, or honor the OS reduced-motion
     preference for first visits. Private-browsing failures fall
     back to "on". */
  try {
    const saved = localStorage.getItem(MOTION_PREF_KEY);
    if (saved !== null) {
      travelOn = saved === 'on';
    } else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      travelOn = false;
    }
  } catch (e) { /* storage unavailable — travel stays on */ }

  function paintMotionBtn() {
    if (!motionBtn) return;
    motionBtn.classList.toggle('motion-off', !travelOn);
    motionBtn.setAttribute('aria-pressed', String(!travelOn));
  }
  paintMotionBtn();

  if (motionBtn) {
    motionBtn.addEventListener('click', () => {
      travelOn = !travelOn;
      paintMotionBtn();
      try {
        localStorage.setItem(MOTION_PREF_KEY, travelOn ? 'on' : 'off');
      } catch (e) { /* storage unavailable — choice lasts this visit */ }
    });
  }

  /* ==========================================================
     SECTION 6: THE SOUND BAY — optional NASA ambience
     (runs on any page that has the sound button)

     WHAT IT DOES: a radio for the void. The speaker button
     fades one track in; every so often it crossfades to
     another. Fully opt-in (browsers block autoplay), and
     silent-safe: missing files are skipped without errors —
     the bay adapts to whatever actually sits in the folder.
     The sound bay is not travel; the motion damper leaves it
     alone.

     FILES EXPECTED (in a "sounds" subfolder):
       sounds/space-ambience-1.mp3  … up to -4.mp3
     NASA sounds are public domain; if shipped publicly, credit
     "Sounds courtesy of NASA" somewhere away from commerce
     (NASA requires no-endorsement wording).

     CRITICAL DIALS:
       AMBIENCE_VOLUME (0.55) . overall loudness, 0–1.
       FADE_TIME (3.0) ........ crossfade length, seconds.
       PLAYLIST_KNIT [45,120] . min/max seconds a track dwells
                                before a random crossfade.
       MUTE_FADE (1.2) ........ seconds silence takes when muted.
     ========================================================== */
  const AMBIENCE_VOLUME = 0.55;
  const FADE_TIME       = 3.0;
  const PLAYLIST_KNIT   = [45, 120];
  const MUTE_FADE       = 1.2;

  const bay = {
    tracks: [],       // Audio objects that actually loaded
    current: null,    // the track now sounding
    nextTimer: null,  // the scheduled crossfade
    listening: false  // the one boolean the speaker button toggles
  };

  if (soundBtn) {
    /* Probe each expected file quietly; failures are ignored. */
    for (let i = 1; i <= 6; i++) {
      const a = new Audio(`sounds/space-ambience-${i}.mp3`);
      a.loop = true;
      a.preload = 'none';          // nothing loads until ignition
      a.volume = 0;
      a.addEventListener('canplaythrough', () => bay.tracks.push(a),
                         { once: true });
      a.load();
    }

    /* Ramp one track's volume toward a target over N seconds.
       Each track owns its own timer (_ft) so a crossfade's two
       ramps run simultaneously without cancelling each other. */
    function fadeTo(track, target, seconds, onDone) {
      clearInterval(track._ft);
      const start = track.volume;
      const t0 = performance.now();
      track._ft = setInterval(() => {
        const p = Math.min((performance.now() - t0) / (seconds * 1000), 1);
        track.volume = start + (target - start) * p;
        if (p >= 1) { clearInterval(track._ft); if (onDone) onDone(); }
      }, 50);
    }

    /* Sound one track, crossfading whatever played before it,
       then schedule the next random swap. */
    function soundOne(track) {
      const prev = bay.current;
      if (prev === track) return;
      bay.current = track;
      track.play().catch(() => {});   // autoplay guard: ignore refusals
      fadeTo(track, AMBIENCE_VOLUME, FADE_TIME);
      if (prev && prev !== track)
        fadeTo(prev, 0, FADE_TIME,
               () => { prev.pause(); prev.currentTime = 0; });
      clearTimeout(bay.nextTimer);
      const dwell = PLAYLIST_KNIT[0] +
                    Math.random() * (PLAYLIST_KNIT[1] - PLAYLIST_KNIT[0]);
      bay.nextTimer = setTimeout(() => {
        if (!bay.listening || bay.tracks.length < 2) return;
        const pool = bay.tracks.filter(t => t !== bay.current);
        soundOne(pool[Math.floor(Math.random() * pool.length)]);
      }, dwell * 1000);
    }

    /* Ignition: first tap fades a random track in; second tap
       fades to silence and parks the playlist. Icon state is
       pure CSS, driven by the .listening class. */
    soundBtn.addEventListener('click', () => {
      if (bay.tracks.length === 0) return;   // no cargo: do nothing
      bay.listening = !bay.listening;
      soundBtn.classList.toggle('listening', bay.listening);
      soundBtn.setAttribute('aria-pressed', String(bay.listening));
      if (bay.listening) {
        soundOne(bay.tracks[Math.floor(Math.random() * bay.tracks.length)]);
      } else {
        clearTimeout(bay.nextTimer);
        if (bay.current)
          fadeTo(bay.current, 0, MUTE_FADE,
                 () => { bay.current.pause(); bay.current.currentTime = 0;
                         bay.current = null; });
      }
    });
  }

  /* ==========================================================
     THE FIELD ENGINE (Sections 0–4 and 7)
     Runs only on pages that carry the canvas.
     ========================================================== */
  if (RUN_FIELD) {

    const ctx = canvas.getContext('2d');

    /* ========================================================
       SECTION 0: THE STAR SKY — harvest a photo, or invent one

       WHAT IT DOES: tries to load image/ZER0_Stars.png (the
       astrophotography plate). Every pixel bright enough
       becomes a star, keeping the photo's TRUE color. Stars
       are ranked by brightness into three bands: brightest
       35% → near, next 40% → mid, faintest → far. No photo?
       A stand-in sky of 768 near-white stars is invented so
       the parallax always works.

       CRITICAL DIALS:
         PARALLAX_NEAR/MID/FAR .. how strongly each band follows
                                  your drag (fraction of travel:
                                  0.55/0.30/0.12). These ARE the
                                  depth illusion.
         MIN_BRIGHT (40) ........ harvest threshold, 0–255. Lower
                                  = more harvested stars (and
                                  dimmer ones).
         MAX_PER_LAYER (408) .... star cap per band. Raise for a
                                  denser sky; lower if frame rate
                                  suffers.
         TWINKLE_CHANCE (0.45) .. share of stars that shimmer.
                                  The shimmer is LOCAL motion
                                  (brightness), so it continues
                                  even when the motion damper
                                  pauses travel.
         TWINKLE ranges ......... shimmer depth + tempo, see
                                  twinkleProps().
       ======================================================== */
    const PARALLAX_NEAR = 0.55;
    const PARALLAX_MID  = 0.30;
    const PARALLAX_FAR  = 0.12;
    const MIN_BRIGHT    = 40;
    const MAX_PER_LAYER = 408;
    const TWINKLE_CHANCE = 0.60;

    const layers = { near: [], mid: [], far: [] };

    /* Shimmer properties for one star. About 45% of stars
       shimmer; each shimmering star carries TWO oscillators
       whose speeds are deliberately un-matched, so their
       combined interference never repeats — the twinkle never
       feels mechanical.
         tw  = shimmer depth (how far brightness dips)
         ts/ts2, tp/tp2 = speeds and phases of the two
                          oscillators. */
    function twinkleProps() {
      if (Math.random() > TWINKLE_CHANCE)
        return { tw: 0, ts: 0, tp: 0, ts2: 0, tp2: 0 };
      return {
        tw:  0.35 + Math.random() * 0.4,
        ts:  2.0 + Math.random() * 5.0,
        tp:  Math.random() * Math.PI * 2,
        ts2: 1.3 + Math.random() * 3.5,
        tp2: Math.random() * Math.PI * 2
      };
    }

    /* Rank stars by brightness and deal them into the bands. */
    function assignLayers(stars) {
      stars.sort((a, b) => b.b - a.b);
      const nNear = Math.min(MAX_PER_LAYER, Math.ceil(stars.length * 0.35));
      const nMid  = Math.min(MAX_PER_LAYER, Math.ceil(stars.length * 0.40));
      layers.near = stars.slice(0, nNear);
      layers.mid  = stars.slice(nNear, nNear + nMid);
      layers.far  = stars.slice(nNear + nMid, nNear + nMid + MAX_PER_LAYER);
    }

    /* Stand-in sky when the photo is missing or unreadable. */
    function inventStars() {
      const stars = [];
      for (let n = 0; n < 768; n++) {
        const b = 40 + Math.random() * 215;
        const roll = Math.random();
        const r = roll < 0.8  ? 0.6 + Math.random() * 0.7
                : roll < 0.95 ? 1.4 + Math.random() * 0.9
                :               2.4 + Math.random() * 1.3;
        stars.push({ nx: Math.random(), ny: Math.random(), r, b,
                     cr: 235, cg: 240, cb: 250, ...twinkleProps() });
      }
      assignLayers(stars);
    }

    /* Harvest the real photo: one downscaled scan, keeping each
       star's measured RGB so its own color survives the harvest. */
    function harvestFromImage(img) {
      const sc = document.createElement('canvas');
      const scale = Math.min(1, 1200 / img.width);  // keep the scan quick
      sc.width  = Math.round(img.width  * scale);
      sc.height = Math.round(img.height * scale);
      const s = sc.getContext('2d');
      s.drawImage(img, 0, 0, sc.width, sc.height);
      const px = s.getImageData(0, 0, sc.width, sc.height).data;
      const stars = [];
      for (let y = 0; y < sc.height; y++) {
        for (let x = 0; x < sc.width; x++) {
          const i = (y * sc.width + x) * 4;
          const a = px[i + 3];
          const bright = Math.max(px[i], px[i + 1], px[i + 2]);
          if (a > 25 && bright >= MIN_BRIGHT) {
            stars.push({
              nx: x / sc.width, ny: y / sc.height,
              r: 0.55 + (bright - MIN_BRIGHT) / (255 - MIN_BRIGHT) * 2.1,
              b: bright,
              cr: px[i], cg: px[i + 1], cb: px[i + 2],
              ...twinkleProps()
            });
          }
        }
      }
      stars.length > 0 ? assignLayers(stars) : inventStars();
    }

    /* Launch the harvest. The plate lives in image/. */
    (function loadSky() {
      const img = new Image();
      img.onload  = () => harvestFromImage(img);
      img.onerror = inventStars;
      img.src = 'image/ZER0_Stars.png';
    })();

    /* THE STELLAR WIND — each band's own idle speed, in px/second,
       on top of the shared tide (SECTION 7). These set the SPEED
       TABLE ranks for the star bands. The wind is TRAVEL, so it
       is paused by the motion damper; see windAcc in SECTION 7
       for why the wind is accumulated as distance rather than
       computed from absolute time.
         WIND.far/mid/near — raise to speed a band up, lower to
         slow it. */
    const WIND = { far: 0.4, mid: 5.0, near: 11.0 };
    const WIND_DIR = { x: 1, y: 0 };   // wind blows west to east

    /* ========================================================
       SECTION 1: SCREEN MEASURING

       WHAT IT DOES: measures the window and rebuilds tile sizes
       on resize. "dpr" scales drawing for sharp screens (capped
       at 2 to protect battery).

       CRITICAL DIALS:
         GAP (13) ........ space between neighboring diamonds, in
                           px. The single most visible layout dial.
         0.25 multiplier . tile size relative to the smaller screen
                           side (floor 75px). Smaller = denser field.
         0.5 ratio ....... TILE_H = TILE_W * 0.5 gives the classic
                           2:1 isometric diamond. Change to reshape.
                           NOTE: the motion button's diamond glyph
                           (in index.html) is drawn to this same
                           ratio AND tilt — if you change it here,
                           change it there to match.
       The rotation constants carve the lattice at atan(0.5) so
       the weave grain runs parallel to the diamonds' slanted
       sides — leave ROT alone unless you also change the 0.5
       ratio.
       ======================================================== */
    let vw = 0, vh = 0, dpr = 1;
    let TILE_W = 90, TILE_H = 45;

    const GAP = 13;

    const ROT  = Math.atan(0.5);
    const cosR = Math.cos(ROT), sinR = Math.sin(ROT);

    function resize() {
      vw = window.innerWidth;
      vh = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width  = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      canvas.style.width  = vw + 'px';
      canvas.style.height = vh + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      TILE_W = Math.max(75, Math.min(vw, vh) * 0.25);
      TILE_H = TILE_W * 0.5;
    }
    window.addEventListener('resize', resize);
    resize();

    /* ========================================================
       SECTION 2: THE RANDOMNESS ENGINE

       WHAT IT DOES: turns any two grid coordinates into a
       stable pseudo-random number 0–1. "Stable" is the point:
       tile (7,-4) always receives the same value, so its color
       is anchored to its position in the world — colors survive
       scrolling away and back. No dials here; leave untouched.
       ======================================================== */
    function rand(x, y) {
      let h = (x * 374761393 + y * 668265263) >>> 0;
      h = ((h ^ (h >> 13)) * 1274126177) >>> 0;
      return ((h ^ (h >> 16)) >>> 0) / 4294967295;
    }

    /* ========================================================
       SECTION 3: COLOR RULES — full spectrum, blink, fade

       WHAT IT DOES: assigns each diamond its color, in steps:
         1. BASE: a stable random hue per tile, drifting
            4–34°/sec.
         2. THE BLINK: if a neighbor sits within 45° on the
            color wheel, the tile shoves itself 50–120°
            instantly (up to 4 attempts) so touching tiles
            never merge visually.
         3. SATURATION 33–100%, LIGHTNESS 25–80%.
       Hue-shifting is LOCAL motion (color), so it continues
       even when the motion damper pauses travel.

       CRITICAL DIALS:
         * 30 (below, in baseHue) *** THE COLOR-SPEED DIAL *** —
           the upper bound of hue drift in degrees/second.
           The lower bound is the "4 +" beside it.
         45 (in colorOf) ........ blink sensitivity. Lower =
                                  fussier tiles, blink more often.
         50 + rand()*70 ......... blink jump distance, in degrees.
         33 + rand()*67 ......... saturation range (floor, spread).
         25 + rand()*55 ......... lightness range.
       ======================================================== */
    const FULL_CIRCLE = 360;

    function norm(h) {
      return ((h % FULL_CIRCLE) + FULL_CIRCLE) % FULL_CIRCLE;
    }

    /* Shortest distance between two hues on the wheel, 0–180. */
    function hueGap(a, b) {
      let d = Math.abs(a - b) % FULL_CIRCLE;
      return d > 180 ? FULL_CIRCLE - d : d;
    }

    function baseHue(wc, wr, t) {
      const seedBase = rand(wc, wr);
      /* *** THE COLOR-SPEED DIAL *** — hue drift spans 4–34°/sec. */
      const speed = 4 + rand(wc + 101, wr - 79) * 30;
      return norm(seedBase * FULL_CIRCLE + t * speed);
    }

    function colorOf(wc, wr, t) {
      let hue = baseHue(wc, wr, t);

      const neighbors = [
        baseHue(wc - 1, wr,     t),   // left
        baseHue(wc + 1, wr,     t),   // right
        baseHue(wc,     wr - 1, t),   // above
        baseHue(wc,     wr + 1, t)    // below
      ];

      /* THE BLINK — too close to a neighbor? Jump hard. */
      for (let attempt = 0; attempt < 4; attempt++) {
        if (!neighbors.some(nb => hueGap(hue, nb) < 45)) break;
        hue = norm(hue + 50 + rand(wc + attempt * 13, wr - attempt * 29) * 70);
      }

      const sat = 33 + rand(wc + 211, wr + 137) * 67;   // 33–100%
      const lit = 25 + rand(wc - 57,  wr + 91)  * 55;   // 25–80%
      return `hsl(${hue.toFixed(1)} ${sat.toFixed(0)}% ${lit.toFixed(0)}%)`;
    }

    /* ========================================================
       SECTION 4: THE CAMERAS — input, momentum,
                              THE COUNTERWEIGHT

       WHAT IT DOES: translates your finger into motion. There
       are two cameras that must always move as one (a
       coordinate-space requirement — see toLattice):
         camS — raw screen space  → drives the three star bands
         camL — rotated lattice   → drives the diamond field
       applyMove() is the ONLY way human motion reaches them,
       which is what guarantees the two worlds never drift
       apart. Dragging is USER-initiated motion, so it stays
       live even when the motion damper pauses travel.

       THE COUNTERWEIGHT — every HUMAN-applied motion is taxed:
         DRAG_RESIST (0.62) .... the field concedes 62% of your
                                 drag. Set to 1.0 for exact 1:1
                                 tracking (motor-accessibility
                                 mercy-build). Idle drift and
                                 stellar winds pay NO tax — they
                                 are the field's own will and
                                 stay unimpeded.
         FRICTION (0.93) ....... how fast flick momentum decays
                                 per 60fps-frame. Lower = longer
                                 glides.

       The arrow keys nudge the field (paying the same tax);
       Escape closes the Archive and the drawer.
       ======================================================== */
    const DRAG_RESIST = 0.62;
    const FRICTION    = 0.93;

    const camS = { x: 0, y: 0 };
    const camL = { x: 0, y: 0 };
    const vel  = { x: 0, y: 0 };     // flick momentum, screen space
    let dragging = false, lastPX = 0, lastPY = 0, lastT = 0;

    function toLattice(dx, dy) {
      return [dx * cosR - dy * sinR,
              dx * sinR + dy * cosR];
    }

    /* THE ONE FUNNEL: every human movement passes through here. */
    function applyMove(dx, dy) {
      camS.x += dx; camS.y += dy;
      const [lx, ly] = toLattice(dx, dy);
      camL.x += lx; camL.y += ly;
    }

    /* Pointer events cover mouse and touch in one code path. */
    canvas.addEventListener('pointerdown', e => {
      dragging = true;
      vel.x = vel.y = 0;
      lastPX = e.clientX; lastPY = e.clientY; lastT = performance.now();
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - lastPX, dy = e.clientY - lastPY;
      applyMove(-dx * DRAG_RESIST, -dy * DRAG_RESIST);
      const now = performance.now(), dt = Math.max(now - lastT, 1);
      vel.x = -dx / dt * 16 * DRAG_RESIST;
      vel.y = -dy / dt * 16 * DRAG_RESIST;
      lastPX = e.clientX; lastPY = e.clientY; lastT = now;
    });
    const endDrag = () => { dragging = false; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closePanel(); closeDrawer(); }
      const s = 42 * DRAG_RESIST;
      if (e.key === 'ArrowLeft')  applyMove(-s, 0);
      if (e.key === 'ArrowRight') applyMove( s, 0);
      if (e.key === 'ArrowUp')    applyMove(0, -s);
      if (e.key === 'ArrowDown')  applyMove(0,  s);
    });

    /* ========================================================
       SECTION 7: THE RENDER LOOP — one frame of the cosmos

       WHAT IT DOES: runs as fast as the display allows. Every
       frame:
         1. Glides flick momentum (both cameras, via the funnel).
         2. Applies the PARTED IDLE CHOREOGRAPHY — ONLY while
            the motion damper has travel ON (SECTION 5): stars
            stream horizontally, diamonds march a slight (~14°)
            diagonal.
         3. Paints the void black.
         4. Draws the three star bands: farthest first, each
            shifted by (camera × parallax + its ACCUMULATED wind
            distance), wrapped per star so motion never jolts
            at borders.
         5. Rotates into lattice space and draws the diamonds.

       *** WHY WIND IS ACCUMULATED, NOT COMPUTED ***
       The wind distance cannot be "time × speed" here, because
       pausing travel must FREEZE the sky where it stands. Time
       never stops, so the wind accumulates its own odometer
       (windAcc, below) — one tick per frame while travel is ON.
       Pausing simply halts the odometer: no star ever snaps
       back.

       WHAT SURVIVES THE PAUSE: hue-shifting (SECTION 3), star
       twinkle (the shimmer signal below — local brightness),
       drag/flick/arrows (user-initiated), and the whole UI.

       CRITICAL DIALS:
         DRIFT_STARS (0.070) .... shared tide, px per 60fps-frame.
         DRIFT_DIAMOND (0.110) .. *** THE DIAMOND MARCH DIAL ***.
                                   Its rank (between mid and near
                                   wind) IS the depth illusion —
                                   preserve it.
         DIAGONAL (0.25) ........ steepness of the diamond march
                                  (dy/dx ≈ 0.25 ≈ 14°). Raise for
                                  a steeper march.
       All movement is priced per real millisecond (dtF), so fast
       displays and frame hitches never speed or jolt the sky.
       Nothing here changes when the Archive is open — the glass
       pane alone veils the field; the sky never dims or slows.
       ======================================================== */
    const DRIFT_STARS   = 0.070;
    const DRIFT_DIAMOND = 0.110;
    const DIAGONAL      = 0.25;

    /* The wind odometers — one accumulated distance per band.
       (See the "WHY WIND IS ACCUMULATED" note above.) */
    const windAcc = { far: 0, mid: 0, near: 0 };

    let lastFrame = 0;

    /* One star band, drawn. list = the band's stars;
       factor = its parallax fraction; acc = its accumulated
       wind distance; time = seconds since load (shimmer only). */
    function drawStars(list, factor, acc, time) {
      const ox = camS.x * factor + acc * WIND_DIR.x;
      const oy = camS.y * factor + acc * WIND_DIR.y;

      for (let k = 0; k < list.length; k++) {
        const st = list[k];

        /* THE SHIMMER: two incommensurate oscillators interfere
           into an irregular signal; the ^2.4 sharpening makes
           the star spend most of its time bright, broken by
           brief dips and flares (real scintillation's
           asymmetry). Purely local — it runs whether travel is
           on or paused. */
        const signal =
          Math.sin(time * st.ts  + st.tp ) * 0.62 +
          Math.sin(time * st.ts2 + st.tp2) * 0.38;        // −1 … +1
        const shaped = Math.pow(0.5 + 0.5 * signal, 2.4);
        const pulse  = st.tw * shaped;                     // brightness dip
        const rr     = st.r * (1 + 0.07 * signal);         // size breathes ±7%

        let x = st.nx * vw - ox;
        let y = st.ny * vh - oy;
        x = ((x % vw) + vw) % vw;
        y = ((y % vh) + vh) % vh;
        /* Near an edge? Draw the twin copy that wraps in, so
           stars slide across the border without popping. */
        const xs = [x]; if (x < rr * 3) xs.push(x + vw); if (x > vw - rr * 3) xs.push(x - vw);
        const ys = [y]; if (y < rr * 3) ys.push(y + vh); if (y > vh - rr * 3) ys.push(y - vh);

        const alpha = (st.b / 255) * (1 - pulse) * 0.95;
        ctx.fillStyle =
          `rgba(${st.cr},${st.cg},${st.cb},${alpha.toFixed(2)})`;
        for (const sx of xs) for (const sy of ys) {
          ctx.beginPath();
          ctx.arc(sx, sy, rr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function draw(t) {
      /* dtF = elapsed time measured in "standard 60fps frames"
         (≈1 at 60hz, ≈0.5 at 120hz). Capped at 3 so a tab waking
         from sleep can't teleport the sky. */
      const dtF = Math.min((t - lastFrame) / 16.667, 3) || 1;
      lastFrame = t;
      const dtSec = dtF / 60;             // the same time, in seconds

      /* Momentum glide: friction applied per real millisecond.
         Always live — flicks are the visitor's own motion. */
      if (!dragging) {
        applyMove(vel.x * dtF, vel.y * dtF);
        const fric = Math.pow(FRICTION, dtF);
        vel.x *= fric; vel.y *= fric;
      }

      /* Idle choreography — pays no counterweight tax, and runs
         ONLY while the motion damper has travel ON. */
      if (travelOn) {
        camS.x += DRIFT_STARS * dtF;          // stars: horizontal tide
        windAcc.far  += WIND.far  * dtSec;    // each band's own wind,
        windAcc.mid  += WIND.mid  * dtSec;    // ticked as distance
        windAcc.near += WIND.near * dtSec;
        const mdx = DRIFT_DIAMOND * dtF;      // diamonds: diagonal
        const mdy = mdx * DIAGONAL;
        const [llx, lly] = toLattice(mdx, mdy);
        camL.x += llx; camL.y += lly;
      }

      /* The void. */
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, vw, vh);

      const time = t * 0.001;               // seconds since load

      /* The sky: farthest band first, nearest last. */
      drawStars(layers.far,  PARALLAX_FAR,  windAcc.far,  time);
      drawStars(layers.mid,  PARALLAX_MID,  windAcc.mid,  time);
      drawStars(layers.near, PARALLAX_NEAR, windAcc.near, time);

      /* The diamond field, drawn in rotated lattice space. */
      const hw = TILE_W / 2 - GAP / 2;
      const hh = TILE_H / 2 - GAP / 2;

      ctx.save();
      ctx.translate(vw / 2, vh / 2);
      ctx.rotate(-ROT);

      const wcx = ((camL.x % TILE_W) + TILE_W) % TILE_W;
      const wcy = ((camL.y % TILE_H) + TILE_H) % TILE_H;
      const baseC = Math.floor(camL.x / TILE_W);
      const baseR = Math.floor(camL.y / TILE_H);

      /* How far the rotated lattice must extend to cover the
         screen corners, even when it's tilted. */
      const extX = vw * cosR + vh * sinR;
      const extY = vw * sinR + vh * cosR;
      const halfCols = Math.ceil(extX / (2 * TILE_W)) + 1;
      const halfRows = Math.ceil(extY / (2 * TILE_H)) + 1;

      for (let i = -halfCols; i <= halfCols; i++) {
        for (let j = -halfRows; j <= halfRows; j++) {
          const cx = i * TILE_W - wcx + TILE_W / 2;
          const cy = j * TILE_H - wcy + TILE_H / 2;
          const wc = baseC + i;
          const wr = baseR + j;

          ctx.fillStyle = colorOf(wc, wr, time);

          ctx.beginPath();
          ctx.moveTo(cx,      cy - hh);
          ctx.lineTo(cx + hw, cy);
          ctx.lineTo(cx,      cy + hh);
          ctx.lineTo(cx - hw, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);

  } /* ---- end of the field engine ---- */

  /* ============================================================
     SECTION 8: THE MARKDOWN READER — renders posts/*.md
     (runs on any page that has the #post article)

     WHAT IT DOES: reads ?page=<name> from the URL, fetches
     posts/<name>.md from this same site, converts the markdown
     to HTML, and lays it into the article. If the post is
     missing or unreadable, a plain fallback message appears
     instead of an error page.

     HOW TO ADD WRITING (no code changes ever needed):
       1. Save the piece as posts/<name>.md — plain markdown.
       2. Link to it as: post.html?page=<name>
     Currently wired: privacy → posts/privacy.md,
                      legal   → posts/legal.md

     SECURITY NOTES:
       • Fetches are same-origin only (the reader never loads
         a file from another domain).
       • The page name is scrubbed to letters, numbers, dashes
         and dots so the URL cannot be aimed outside posts/.
       • The markdown is converted to TEXT FIRST and inserted
         as text — nothing in a post file can inject scripts.
     ============================================================ */
  if (RUN_POSTS) {
    const postEl = document.getElementById('post');

    /* Minimal markdown-to-HTML converter. Understands the
       common vocabulary: headings (# to ####), bold, italics,
       inline code, links, bullet lists, blockquotes, and ---
       horizontal rules. Order matters: rules first, then
       lists, then inline styles. */
    function mdToHtml(md) {
      const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
                        .replace(/>/g, '&gt;');
      const inline = s => esc(s)
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g,
                 '<a href="$2">$1</a>');

      const out = [];
      let inList = false;
      for (const rawLine of md.split(/\r?\n/)) {
        const line = rawLine.trimEnd();

        if (/^\s*$/.test(line)) {           // blank line
          if (inList) { out.push('</ul>'); inList = false; }
          continue;
        }
        if (/^#{1,4}\s+/.test(line)) {      // heading
          if (inList) { out.push('</ul>'); inList = false; }
          const level = line.match(/^#+/)[0].length;
          const text = line.replace(/^#+\s+/, '');
          out.push(`<h${level}>${inline(text)}</h${level}>`);
          continue;
        }
        if (/^(-{3,}|\*{3,})$/.test(line)) { // horizontal rule
          if (inList) { out.push('</ul>'); inList = false; }
          out.push('<hr>');
          continue;
        }
        if (/^>\s?/.test(line)) {           // blockquote
          if (inList) { out.push('</ul>'); inList = false; }
          out.push(`<blockquote>${inline(line.replace(/^>\s?/, ''))}</blockquote>`);
          continue;
        }
        const li = line.match(/^\s*[-*+]\s+(.*)$/);
        if (li) {                           // list item
          if (!inList) { out.push('<ul>'); inList = true; }
          out.push(`<li>${inline(li[1])}</li>`);
          continue;
        }
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<p>${inline(line)}</p>`); // paragraph
      }
      if (inList) out.push('</ul>');
      return out.join('\n');
    }

    /* Read the requested post name (?page=privacy → "privacy"). */
    const params  = new URLSearchParams(location.search);
    const wanted  = (params.get('page') || '').trim();
    /* Scrub: only letters, numbers, dashes, underscores and dots
       survive — this keeps the fetch pointed inside posts/. */
    const safe    = wanted.replace(/[^A-Za-z0-9._-]/g, '');

    const setTitle = t => { document.title = t; };

    if (!safe) {
      postEl.classList.remove('loading');
      postEl.classList.add('error');
      postEl.innerHTML =
        '<h1>No page requested</h1>' +
        '<p>Add <code>?page=name</code> to the address, where ' +
        '<code>name</code> is a .md file in the posts/ folder ' +
        '(without the .md).</p>';
      setTitle('A Worthless Endeavor');
    } else {
      fetch(`posts/${safe}.md`, { cache: 'no-cache' })
        .then(r => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.text();
        })
        .then(md => {
          postEl.classList.remove('loading');
          postEl.innerHTML =
            `<div class="post-meta">posts/${safe}.md</div>` +
            mdToHtml(md);
          /* Title: the first markdown heading if there is one,
             otherwise the file's name. */
          const h = md.match(/^#\s+(.+)$/m);
          setTitle(h ? `${h[1].trim()} — A Worthless Endeavor`
                     : `${safe} — A Worthless Endeavor`);
        })
        .catch(() => {
          postEl.classList.remove('loading');
          postEl.classList.add('error');
          postEl.innerHTML =
            '<h1>Post not found</h1>' +
            `<p>The file <code>posts/${safe}.md</code> could not ` +
            'be reached. Check the spelling of the link, or add ' +
            'the file to the posts/ folder.</p>';
          setTitle(`${safe} — A Worthless Endeavor`);
        });
    }
  }

})();
/* ============================================================
   RETURN TO THE ARCHIVE

   WHAT THIS DOES:
   When a visitor returns from a gallery, the address ends in
   either #photographs or #printmaking.

   This code opens the Archive using the existing menu button,
   then scrolls the Archive to the matching section.

   The Archive still starts closed on a normal homepage visit
   without one of these address fragments.

   TO ADD ANOTHER RETURN SECTION:
   Add its HTML id to the list below. The section must also
   exist inside #panel in index.html.
   ============================================================ */

(() => {
  "use strict";

  const returnSections = ["photographs", "printmaking"];
  const sectionId = window.location.hash.slice(1);

  /* Do nothing on ordinary visits or unrecognized fragments. */
  if (!returnSections.includes(sectionId)) {
    return;
  }

  const menuButton = document.getElementById("menuBtn");
  const panel = document.getElementById("panel");
  const section = document.getElementById(sectionId);

  /* Only run on a page containing the expected Archive elements. */
  if (!menuButton || !panel || !section || !panel.contains(section)) {
    return;
  }

  /*
    Use the existing button behavior rather than setting the
    Archive's classes ourselves. This keeps its accessibility
    state and drawer behavior in sync.
  */
  if (!document.body.classList.contains("open")) {
    menuButton.click();
  }

  /*
    Scroll the Archive itself, not the full page. offsetTop is
    measured before the opening animation's visual scaling.
  */
  requestAnimationFrame(() => {
    panel.scrollTop = Math.max(0, section.offsetTop - 24);
  });
})();
/* ============================================================
   ARCHIVE CATEGORY PREVIEWS

   WHAT THIS DOES:
   - Loads artwork entries from artworks.json.
   - Shows a thumbnail on each category card in the Archive.
   - Periodically chooses another thumbnail from that category.
   - Keeps previews still when reduced motion is requested.

   HOW TO ADJUST THE ROTATION SPEED:
   Change PREVIEW_INTERVAL below. The value is in milliseconds:
     5000 = 5 seconds
     8000 = 8 seconds
    10000 = 10 seconds

   HOW TO ADD OR REMOVE PREVIEWS:
   Edit artworks.json. Each work's "category" must match its
   card's data-category in index.html. The preview uses the
   work's "thumbnail" path, or "image" if no thumbnail is set.

   The timer only changes images while the Archive is open and
   the browser tab is visible.
   ============================================================ */

(() => {
  "use strict";

  const CATALOG_PATH = "artworks.json";

  /* Change this number to adjust time between preview changes. */
  const PREVIEW_INTERVAL = 5000;

  const cards = Array.from(
    document.querySelectorAll(".category-card[data-category]")
  );

  /* Other pages do not have category cards. */
  if (!cards.length) {
    return;
  }

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  /*
    Only use ordinary web URLs for images. Relative paths in the
    catalog are resolved relative to the current page.
  */
  function imageUrl(path) {
    if (typeof path !== "string" || !path.trim()) {
      return null;
    }

    try {
      const url = new URL(path.trim(), window.location.href);

      if (url.protocol !== "https:" && url.protocol !== "http:") {
        return null;
      }

      return url.href;
    } catch {
      return null;
    }
  }

  /* Choose a random item from a nonempty array. */
  function randomItem(items) {
    return items[Math.floor(Math.random() * items.length)];
  }

  /*
    For each card, keep a list of distinct image URLs.

    If a category has at least two different images, the next
    choice will differ from the one currently displayed. This
    also makes the two-placeholder test easy to see.
  */
  function prepareCard(card, catalog) {
    const category = card.dataset.category;
    const preview = card.querySelector(".category-card__preview");

    if (!preview) {
      return null;
    }

    const urls = [
      ...new Set(
        catalog
          .filter((work) => work && work.category === category)
          .map((work) => imageUrl(work.thumbnail) || imageUrl(work.image))
          .filter(Boolean)
      )
    ];

    if (!urls.length) {
      return null;
    }

    const image = document.createElement("img");

    /*
      The category name already labels the link. The thumbnail
      is decorative, so it does not need separate alt text.
    */
    image.alt = "";
    image.decoding = "async";

    /* Keep the dark preview background if an image fails. */
    image.addEventListener("error", () => {
      image.style.visibility = "hidden";
    });

    image.addEventListener("load", () => {
      image.style.visibility = "visible";
    });

    preview.replaceChildren(image);

    return {
      image,
      urls,
      currentUrl: null
    };
  }

  function changePreview(state) {
    /*
      Prefer a URL different from the current one. If there is
      only one distinct image, leave that image in place.
    */
    const alternatives = state.urls.filter(
      (url) => url !== state.currentUrl
    );

    if (!alternatives.length) {
      return;
    }

    const nextUrl = randomItem(alternatives);
    state.currentUrl = nextUrl;
    state.image.src = nextUrl;
  }

  async function startPreviews() {
    try {
      const response = await fetch(CATALOG_PATH);

      if (!response.ok) {
        throw new Error(`Catalog request failed: ${response.status}`);
      }

      const catalog = await response.json();

      if (!Array.isArray(catalog)) {
        throw new Error("The artwork catalog must contain an array.");
      }

      const states = cards
        .map((card) => prepareCard(card, catalog))
        .filter(Boolean);

      /* Display an initial image even when motion is reduced. */
      states.forEach(changePreview);

      if (!states.length) {
        return;
      }

      window.setInterval(() => {
        if (
          reducedMotion.matches ||
          document.hidden ||
          !document.body.classList.contains("open")
        ) {
          return;
        }

        states.forEach(changePreview);
      }, PREVIEW_INTERVAL);
    } catch (error) {
      /*
        If the catalog cannot load, the cards remain usable and
        retain their dark placeholder backgrounds.
      */
      console.error("Unable to load category previews:", error);
    }
  }

  startPreviews();
})();
