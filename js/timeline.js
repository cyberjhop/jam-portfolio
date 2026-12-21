/*
  Timeline: native scroll position is time. Builds the docked timeline, moves the playhead and
  timecode with scroll, and tells the player which clip is cued.
  window.Timeline: init(SITE), on(type, fn), select(id), goTo(id) -> Promise<arrived>, step(delta),
  cued(), project(id), indexOf(id), mode(), jumping(), measure().
  Events: 'cue' {id, index, project} or {id: null}; 'select' (fired inside the user gesture); 'mode' {mode}.
  Keyboard: the clips are one Tab stop (roving tabindex).
*/
(function () {
  'use strict';

  var FPS = 24;
  var DUR = { intro: 6, clip: 6, about: 8, contact: 4 }; // sequence seconds per segment
  var desktopMq = window.matchMedia('(min-width: 900px) and (min-height: 600px)');
  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var TRACK_INDEX = { code: 0, design: 1, video: 2 };

  var bus = new EventTarget();
  var projects = [];
  var segs = [];
  var total = 1;
  var maxScroll = 0;
  var mode = desktopMq.matches ? 'desktop' : 'phone';
  var el = {};
  var clipEls = {};
  var state = { cue: undefined, section: null, frame: -1, x: -1, progress: -1 };
  var jump = null;
  var ticking = false;

  function emit(type, detail) { bus.dispatchEvent(new CustomEvent(type, { detail: detail })); }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function docTop(node) { return node.getBoundingClientRect().top + window.scrollY; }

  function cueDetail(seg) {
    return seg && seg.kind === 'clip' ? { id: seg.id, index: seg.index, project: seg.project } : { id: null };
  }

  /* ---------- Sequence (time layout, independent of window size) ---------- */
  function buildSegments() {
    segs = [{ kind: 'section', id: 'intro', dur: DUR.intro }];
    projects.forEach(function (p, i) {
      segs.push({ kind: 'clip', id: p.id, index: i, project: p, dur: DUR.clip });
    });
    segs.push({ kind: 'section', id: 'about', dur: DUR.about }, { kind: 'section', id: 'contact', dur: DUR.contact });
    var t = 0;
    segs.forEach(function (s) { s.t0 = t; t += s.dur; s.t1 = t; });
    total = t;
  }

  function buildTimeline() {
    var h = window.Desk.h;
    var TR = window.Desk.TRACKS;
    el.ruler.style.setProperty('--secs', total);
    for (var s = 0; s < total; s += total > 60 ? 10 : 5) {
      var tick = h('span', { class: 'tl__tick', text: fmt(s).slice(3, 8) });
      tick.style.left = (s / total * 100) + '%';
      el.ruler.append(tick);
    }

    segs.forEach(function (seg) {
      var node;
      if (seg.kind === 'section') {
        node = h('div', { class: 'tl__card', text: seg.id });
        el.cards.append(node);
      } else {
        var p = seg.project;
        var track = TR[p.track] ? p.track : 'code';
        node = clipEls[p.id] = h('button', {
          type: 'button',
          class: 'clip',
          'data-track': track,
          'data-id': p.id,
          'data-title': p.title,
          'aria-label': p.title + ', ' + TR[track].name + ', ' + (seg.index + 1) + ' of ' + projects.length
        }, [
          h('span', { class: 'clip__letter', 'aria-hidden': 'true', text: TR[track].letter + (seg.index + 1) }),
          h('span', { class: 'clip__title', 'aria-hidden': 'true', text: p.title })
        ]);
        node.style.setProperty('--ti', TRACK_INDEX[track]);
        el.clips.append(h('li', null, [node]));
      }
      node.style.setProperty('--x', seg.t0 / total * 100);
      node.style.setProperty('--w', seg.dur / total * 100);
    });
    el.tip = h('div', { class: 'tl__tip', 'aria-hidden': 'true', hidden: true });
    el.body.append(el.tip);
  }

  /* Full title above a hovered or keyboard-focused clip, or hidden (btn null). */
  function showTip(btn) {
    el.tip.hidden = !btn;
    if (!btn) return;
    var r = btn.getBoundingClientRect();
    var b = el.body.getBoundingClientRect();
    el.tip.textContent = btn.getAttribute('data-title');
    el.tip.style.left = clamp(r.left + r.width / 2 - b.left - el.tip.offsetWidth / 2, 0, b.width - el.tip.offsetWidth) + 'px';
    el.tip.style.top = (r.top - b.top - el.tip.offsetHeight - 4) + 'px';
  }

  /* ---------- Scroll layout (depends on window size) ---------- */
  function measure() {
    var vh = window.innerHeight;
    maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
    var topH = el.topbar.offsetHeight;
    var n = projects.length;
    var starts = [0];

    if (mode === 'desktop') {
      var pin = docTop(el.stage) - topH;
      var slot = n ? (el.stage.offsetHeight - el.monitor.offsetHeight) / n : 0;
      for (var i = 0; i <= n; i++) starts.push(pin + i * slot);
      starts.push(docTop(el.contact) - topH - (vh - topH - el.timeline.offsetHeight) / 2);
    } else {
      /* Vertical cut: a segment starts when its element's top crosses the line 40% down.
         Clip 1 also starts where the #work link lands (above the line on short screens). */
      var line = vh * 0.4;
      projects.forEach(function (p, i) {
        var card = el.work.querySelector('[data-clip="' + p.id + '"]') || el.work;
        starts.push(Math.min(docTop(card) - line, i ? Infinity : docTop(el.work) - topH));
      });
      starts.push(docTop(el.about) - line, docTop(el.contact) - line);
    }

    var prev = 0;
    segs.forEach(function (seg, k) { prev = seg.s0 = k ? clamp(starts[k], prev, maxScroll) : 0; });
    segs.forEach(function (seg, k) { seg.s1 = k < segs.length - 1 ? segs[k + 1].s0 : maxScroll; });

    el.bodyWidth = el.body.clientWidth;
    state.x = state.frame = state.progress = -1;
  }

  /* ---------- Mapping ---------- */
  /* 1px of slack: anchor links land on whole pixels, section tops can be fractional. */
  function segIndexAt(y) {
    for (var k = segs.length - 1; k > 0; k--) {
      if (y + 1 >= segs[k].s0 && (segs[k].s1 > segs[k].s0 || y >= maxScroll)) return k;
    }
    return 0;
  }

  function fraction(seg, y) {
    var len = seg.s1 - seg.s0;
    return len > 0 ? clamp((y - seg.s0) / len, 0, 1) : 1;
  }

  function scrollFor(t) {
    for (var k = 0; k < segs.length; k++) {
      var seg = segs[k];
      if (t < seg.t1) return seg.s0 + (t - seg.t0) / seg.dur * (seg.s1 - seg.s0);
    }
    return maxScroll;
  }

  function fmt(t) {
    var f = Math.round(t * FPS);
    var s = Math.floor(f / FPS);
    function pad(v) { return (v < 10 ? '0' : '') + v; }
    return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60) + ':' + pad(f % FPS);
  }

  /* ---------- Per-frame update ---------- */
  function update() {
    ticking = false;
    var y = clamp(window.scrollY, 0, maxScroll);
    var k = segIndexAt(y);
    var seg = segs[k];
    var f = fraction(seg, y);
    state.pos = { k: k, f: f }; // where we are, in sequence terms (restored after a resize)
    var t = y >= maxScroll ? total : seg.t0 + f * seg.dur;
    var frame = Math.round(t * FPS);
    if (frame !== state.frame) {
      state.frame = frame;
      el.tc.textContent = fmt(t);
    }
    var progress = t / total;
    if (mode === 'desktop') {
      var x = Math.round(progress * el.bodyWidth * 10) / 10;
      if (x !== state.x) el.playhead.style.transform = 'translateX(' + (state.x = x) + 'px)';
    } else if (progress !== state.progress) {
      el.progress.style.transform = 'scaleX(' + (state.progress = progress) + ')';
    }

    var section = seg.kind === 'clip' ? 'work' : seg.id;
    if (section !== state.section) setSection(section);
    if (!jump && (seg.kind === 'clip' ? seg.id : null) !== state.cue) setCue(seg);
  }

  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  }

  function setSection(section) {
    var old = state.section;
    state.section = section;
    el.navLinks.forEach(function (a) {
      if (a.getAttribute('data-section') === section) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
    if (old) document.getElementById(old).classList.remove('is-live');
    document.getElementById(section).classList.add('is-live');
  }

  function setCue(seg) {
    var id = seg && seg.kind === 'clip' ? seg.id : null;
    if (state.cue && clipEls[state.cue]) clipEls[state.cue].classList.remove('is-cued');
    state.cue = id;
    if (id && clipEls[id]) clipEls[id].classList.add('is-cued');
    /* Focus inside the clips follows the cue, so they stay a single Tab stop. */
    var on = el.clips.contains(document.activeElement) ? document.activeElement : null;
    if (on && clipEls[id]) clipEls[id].focus({ preventScroll: true });
    rove(id || (on ? on.getAttribute('data-id') : projects[0] && projects[0].id));
    emit('cue', cueDetail(seg));
  }

  /* ---------- Keyboard ---------- */
  function rove(id) {
    projects.forEach(function (p) { clipEls[p.id].tabIndex = p.id === id ? 0 : -1; });
  }

  function focusClip(id) {
    rove(id);
    clipEls[id].focus({ preventScroll: true });
    goTo(id);
  }

  function rowOf(p) { return TRACK_INDEX[clipEls[p.id].getAttribute('data-track')]; }

  /* The clip one track up or down that is nearest in time (the earlier one on a tie), or -1. */
  function nearest(i, dir) {
    var row = rowOf(projects[i]) + dir;
    return projects.reduce(function (best, p, j) {
      return rowOf(p) === row && (best < 0 || Math.abs(j - i) < Math.abs(best - i)) ? j : best;
    }, -1);
  }

  /* Enter and Space are left to the button: its click selects. */
  function onClipKey(e) {
    var btn = e.target.closest('.clip');
    if (!btn || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var i = indexOf(btn.getAttribute('data-id'));
    var to = -1;
    if (e.key === 'ArrowLeft') to = i - 1;
    else if (e.key === 'ArrowRight') to = i + 1;
    else if (e.key === 'ArrowUp') to = nearest(i, -1);
    else if (e.key === 'ArrowDown') to = nearest(i, 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = projects.length - 1;
    else if (e.key === 'Escape') window.Player.stop();
    else if (!(e.key === 'Enter' && e.repeat)) return;
    e.preventDefault();
    if (projects[to]) focusClip(projects[to].id);
  }

  function skipToWork(e) {
    if (!projects.length) return;
    e.preventDefault();
    if (mode === 'desktop') return focusClip(state.cue || projects[0].id);
    el.work.querySelector('.card [data-action="toggle"]:not([hidden]), .card video').focus({ preventScroll: true });
    el.work.scrollIntoView({ block: 'start' });
  }

  /* ---------- Programmatic moves ---------- */
  function clipSeg(id) {
    for (var k = 0; k < segs.length; k++) if (segs[k].kind === 'clip' && segs[k].id === id) return segs[k];
    return null;
  }

  function targetFor(seg) {
    var len = seg.s1 - seg.s0;
    return Math.round(clamp(seg.s0 + Math.min(len / 2, Math.max(2, len * 0.04)), 0, maxScroll));
  }

  function endJump(ok) {
    if (!jump) return;
    var j = jump;
    jump = null;
    window.cancelAnimationFrame(j.raf);
    update();
    /* Always re-announce the cue after a jump, even if it ended in the slot it started from. */
    if (j.cueAtStart === state.cue) setCue(segs[segIndexAt(clamp(window.scrollY, 0, maxScroll))]);
    j.resolve(ok);
  }

  function goTo(id) {
    var seg = clipSeg(id);
    if (!seg) return Promise.resolve(false);
    if (jump) endJump(false);
    var target = targetFor(seg);
    var from = window.scrollY;
    var dist = target - from;
    return new Promise(function (resolve) {
      var j = jump = { id: id, resolve: resolve, raf: 0, cueAtStart: state.cue };
      if (reduceMq.matches || Math.abs(dist) < 2) {
        window.scrollTo({ top: target, behavior: 'instant' });
        return endJump(true);
      }
      var duration = clamp(280 + Math.abs(dist) * 0.12, 320, 900);
      var start = performance.now();
      (function frame(now) {
        if (jump !== j) return;
        var p = reduceMq.matches ? 1 : clamp((now - start) / duration, 0, 1);
        var e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        window.scrollTo({ top: from + dist * e, behavior: 'instant' });
        if (p < 1) j.raf = window.requestAnimationFrame(frame);
        else endJump(true);
      })(start);
    });
  }

  function select(id) {
    var seg = clipSeg(id);
    if (!seg) return Promise.resolve(false);
    emit('select', cueDetail(seg));
    return goTo(id);
  }

  function step(delta) {
    var n = projects.length;
    var i = state.cue ? indexOf(state.cue) + delta : state.section === 'intro' ? (delta > 0 ? 0 : -1) : (delta < 0 ? n - 1 : n);
    return i < 0 || i >= n ? Promise.resolve(false) : select(projects[i].id);
  }

  function indexOf(id) {
    for (var i = 0; i < projects.length; i++) if (projects[i].id === id) return i;
    return -1;
  }

  /* A user scroll gesture during a jump cancels it. Listeners only observe; nothing is prevented. */
  function onUserInput() { if (jump) endJump(false); }

  /* ---------- Ruler scrubbing ---------- */
  function bindRuler() {
    var dragging = false;
    function scrubTo(e) {
      var r = el.body.getBoundingClientRect();
      window.scrollTo({ top: Math.round(scrollFor(clamp((e.clientX - r.left) / r.width, 0, 1) * total)), behavior: 'instant' });
    }
    el.ruler.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      dragging = true;
      el.ruler.setPointerCapture(e.pointerId);
      scrubTo(e);
    });
    el.ruler.addEventListener('pointermove', function (e) { if (dragging) scrubTo(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
      el.ruler.addEventListener(type, function () { dragging = false; });
    });
  }

  function setMode() {
    var next = desktopMq.matches ? 'desktop' : 'phone';
    if (next === mode) return;
    if (jump) endJump(false);
    var section = state.section;
    var cue = state.cue && clipSeg(state.cue);
    mode = next;
    measure();
    emit('mode', { mode: mode });
    /* Keep the current clip, or else the current section, in view across the breakpoint. */
    if (cue) window.scrollTo({ top: targetFor(cue), behavior: 'instant' });
    else if (section && section !== 'intro') document.getElementById(section).scrollIntoView({ behavior: 'instant', block: 'start' });
    update();
  }

  /* A resize changes slot lengths: finish a running jump on its clip, or (desktop) return to the same
     place in the sequence. */
  function onResize() {
    if (desktopMq.matches !== (mode === 'desktop')) return; // setMode handles the breakpoint
    var pos = state.pos;
    var id = jump && jump.id;
    showTip(null);
    measure();
    if (id) {
      window.scrollTo({ top: targetFor(clipSeg(id)), behavior: 'instant' });
      return endJump(true);
    }
    if (pos && mode === 'desktop') {
      var s = segs[pos.k];
      window.scrollTo({ top: Math.round(s.s0 + pos.f * (s.s1 - s.s0)), behavior: 'instant' });
    }
    update();
  }

  /* ---------- Init ---------- */
  function init(SITE) {
    projects = (SITE.projects || []).slice(0, 12);
    function $(sel, root) { return (root || document).querySelector(sel); }
    el.topbar = $('.topbar');
    el.tc = $('.timecode__value');
    el.progress = $('.topbar__progress span');
    el.navLinks = [].slice.call(document.querySelectorAll('.sections-nav a[data-section]'));
    el.work = $('#work');
    el.about = $('#about');
    el.contact = $('#contact');
    el.stage = $('.stage', el.work);
    el.monitor = $('.monitor', el.work);
    el.timeline = $('.timeline', el.work);
    el.body = $('.tl__body', el.timeline);
    el.ruler = $('.tl__ruler', el.timeline);
    el.cards = $('.tl__cards', el.timeline);
    el.clips = $('.tl__clips', el.timeline);
    el.playhead = $('.tl__playhead', el.timeline);

    el.stage.style.setProperty('--clips', projects.length);
    buildSegments();
    buildTimeline();

    el.clips.addEventListener('click', function (e) {
      var btn = e.target.closest('.clip');
      if (btn) select(btn.getAttribute('data-id'));
    });
    el.clips.addEventListener('keydown', onClipKey);
    /* Tooltip: on hover, and on focus only when the focus ring shows (not after a mouse click). */
    ['pointerover', 'pointerleave', 'focusin', 'focusout'].forEach(function (type, i) {
      el.clips.addEventListener(type, function (e) {
        var btn = !(i % 2) && e.target.closest('.clip');
        showTip(btn && (i < 2 || btn.matches(':focus-visible')) ? btn : null);
      });
    });
    $('.skip').addEventListener('click', skipToWork);
    bindRuler();

    window.addEventListener('scroll', requestUpdate, { passive: true });
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (type) {
      window.addEventListener(type, onUserInput, { passive: true, capture: true });
    });
    window.addEventListener('resize', onResize);
    desktopMq.addEventListener('change', setMode);
    if ('ResizeObserver' in window) {
      new ResizeObserver(function () { measure(); requestUpdate(); }).observe(document.body);
    }

    measure();
    update();
  }

  window.Timeline = {
    init: init,
    on: function (type, fn) { bus.addEventListener(type, function (e) { fn(e.detail); }); },
    select: select,
    goTo: goTo,
    step: step,
    cued: function () { return state.cue || null; },
    project: function (id) { var s = clipSeg(id); return s ? s.project : null; },
    indexOf: indexOf,
    mode: function () { return mode; },
    jumping: function () { return !!jump; },
    measure: measure
  };
})();
