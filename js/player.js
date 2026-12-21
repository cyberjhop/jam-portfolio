/*
  Player: the preview monitor and the phone clip cards. One clip at a time, started by a user gesture:
  one reused <video> for videos, a slideshow for stills. Stops on another cue (desktop) or when its card leaves the screen (phone).
*/
(function () {
  'use strict';

  var PLAY_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>';
  var PREV_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5v11L3 8z"/></svg>';
  var NEXT_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 2.5v11L13 8z"/></svg>';
  var SLIDE_MS = 3000;
  var FAILED_TEXT = 'This clip could not be loaded.';
  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');

  var el = {};
  var video = null;
  var shownId = null; // the clip the monitor shows
  var desk = null; // the monitor, as a host: {root, media, status}
  var host = null; // where clips load: the monitor or a phone card
  var cards = null; // phone cards by clip id, built the first time the phone layout shows
  var observer = null; // watches the playing card
  var active = null; // the loaded clip and its slideshow state
  var timer = 0;
  var fullscreen = false; // from entering fullscreen until the page settles
  var width = window.innerWidth;

  function mediaOf(p) { return p.media || {}; }
  function trackOf(p) { return window.Desk.TRACKS[p.track] ? p.track : 'code'; }
  function isPhone() { return window.Timeline.mode() === 'phone'; }
  function inFullscreen() { return fullscreen || (!!video && document.fullscreenElement === video); }

  function posterOf(p) {
    var m = mediaOf(p);
    if (m.type === 'video') return { src: m.poster, alt: '' };
    var first = (m.items || [])[0] || {};
    return { src: first.src, alt: first.alt || '' };
  }

  function playable(p) {
    var m = mediaOf(p);
    if (m.type === 'video') return !!m.src;
    return m.type === 'images' && !!m.items && m.items.length > 0;
  }

  function message(text, path) {
    var h = window.Desk.h;
    return h('p', { class: 'viewer__msg', text: text }, [
      path ? h('span', { class: 'viewer__path', text: path }) : null
    ]);
  }

  function iconButton(attrs, icon) {
    var btn = window.Desk.h('button', attrs);
    btn.innerHTML = icon; // static markup, no content data
    return btn;
  }

  function bigButton(p, at) {
    at.big = iconButton({ type: 'button', class: 'viewer__bigplay', 'data-action': 'toggle', 'aria-label': at.label || 'Play ' + p.title }, PLAY_ICON);
    return at.big;
  }

  function renderPoster(p, at) {
    if (!playable(p)) {
      at.media.replaceChildren(message(FAILED_TEXT));
      return;
    }
    var poster = posterOf(p);
    var node;
    if (poster.src) {
      node = window.Desk.h('img', { class: 'viewer__poster', alt: poster.alt, width: 960, height: 540, loading: 'lazy', decoding: 'async', src: poster.src });
      node.addEventListener('error', function () { node.replaceWith(message('The poster could not be loaded.', poster.src)); });
    } else {
      node = message('No poster for this clip');
    }
    var focused = at.media.contains(document.activeElement);
    at.media.replaceChildren(node, bigButton(p, at));
    if (focused) at.big.focus({ preventScroll: true });
  }

  /* Summary, facts and link, as shown under the monitor's title and in an open card. */
  function details(p) {
    var h = window.Desk.h;
    var rows = [
      ['Role', p.role],
      ['Tools', (p.tools || []).join(', ')],
      ['Year', p.year]
    ].filter(function (r) { return r[1]; });

    return [
      h('p', { class: 'clipinfo__summary', text: p.summary || '' }),
      h('dl', { class: 'clipinfo__meta' }, rows.reduce(function (out, r) {
        out.push(h('dt', { text: r[0] }), h('dd', { text: r[1] }));
        return out;
      }, [])),
      p.link && p.link.url
        ? h('a', { class: 'btn btn--ghost clipinfo__link', href: p.link.url, target: '_blank', rel: 'noopener noreferrer' }, [
            document.createTextNode(p.link.label || 'Open link'),
            h('span', { class: 'visually-hidden', text: ' (opens in a new tab)' })
          ])
        : null
    ].filter(Boolean);
  }

  function renderInfo(p, index, count) {
    var h = window.Desk.h;
    var track = trackOf(p);
    var focused = el.info.contains(document.activeElement);
    el.info.replaceChildren.apply(el.info, [
      h('p', { class: 'clipinfo__label', text: 'Clip info' }),
      h('p', { class: 'clipinfo__track', 'data-track': track }, [
        window.Desk.chip(track),
        h('span', { text: window.Desk.TRACKS[track].name + ' track' })
      ]),
      h('h3', { class: 'clipinfo__title', text: p.title })
    ].concat(details(p)));
    /* The focused link was replaced: focus the new one, or the play button if this clip has none. */
    var link = focused && (el.info.querySelector('a') || el.toggle);
    if (link) link.focus({ preventScroll: true });
    el.count.textContent = pad(index + 1) + ' / ' + pad(count);
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* Reduced-motion stills: the transport button has nothing to do, so it is disabled. */
  function syncToggle() {
    var off = !!el.slide && !el.slide.hidden && reduceMq.matches;
    if (off && document.activeElement === el.toggle) el.slideToggle.nextSibling.focus({ preventScroll: true });
    el.toggle.disabled = off;
  }

  function setStatus(text, playing) {
    syncToggle();
    host.status.textContent = text;
    host.root.classList.toggle('is-playing', !!playing);
    el.toggle.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    var t = el.slideToggle;
    if (!t) return;
    t.setAttribute('aria-label', playing ? 'Pause slideshow' : 'Resume slideshow');
    if (reduceMq.matches && document.activeElement === t) t.nextSibling.focus({ preventScroll: true });
    t.hidden = reduceMq.matches; // stills do not play
  }

  /* Update the info panel and counter. Returns the project if the shown clip changed. */
  function showInfo(id) {
    var p = window.Timeline.project(id);
    if (!p || id === shownId) return null;
    shownId = id;
    renderInfo(p, window.Timeline.indexOf(id), el.total);
    return p;
  }

  function show(id) {
    var p = showInfo(id);
    if (p) renderPoster(p, desk);
  }

  /* ---------- Phone cards ---------- */
  function buildReel() {
    var h = window.Desk.h;
    var TR = window.Desk.TRACKS;
    cards = {};
    var items = el.projects.map(function (p, i) {
      var track = trackOf(p);
      var card = {
        media: h('div', { class: 'viewer__media' }),
        status: h('span'),
        details: h('div', { class: 'card__details' }),
        label: 'Play ' + p.title + ', ' + TR[track].name + ', ' + (i + 1) + ' of ' + el.total
      };
      card.frame = h('div', { class: 'card__frame' }, [card.media]);
      card.body = h('div', { class: 'card__body' }, [
        card.frame,
        h('h3', { class: 'clipinfo__title', text: p.title }),
        h('div', { class: 'card__meta' }, [
          h('p', { class: 'clipinfo__track' }, [window.Desk.chip(track), h('span', { text: TR[track].name })]),
          h('p', { class: 'card__status' }, [h('span', { class: 'lamp', 'aria-hidden': 'true' }), card.status])
        ]),
        card.details
      ]);
      card.root = h('li', { class: mediaOf(p).type === 'images' ? 'card card--stills' : 'card', 'data-clip': p.id, 'data-track': track }, [
        h('span', { class: 'card__lanes', 'aria-hidden': 'true' }, [h('span', { class: 'card__seg' })]),
        card.body
      ]);
      cards[p.id] = card;
      renderPoster(p, card);
      return card.root;
    });
    var letters = window.Desk.TRACK_ORDER.map(function (t) { return h('span', { 'data-track': t, text: TR[t].letter }); });
    el.work.append(h('div', { class: 'reel' }, [
      h('h2', { class: 'slate' }, [h('span', { class: 'slate__text', text: 'Scene 02 / Work' })]),
      h('p', { class: 'reel__letters', 'aria-hidden': 'true' }, letters),
      h('ol', null, items)
    ]));
    window.Timeline.measure();
  }

  function highlight(id) {
    Object.keys(cards || {}).forEach(function (k) { cards[k].root.classList.toggle('is-cued', k === id); });
  }

  /* Runs a layout change and scrolls by however far it moved the node's bottom edge. */
  function keepStill(node, change) {
    var before = node.getBoundingClientRect().bottom;
    change();
    window.scrollBy({ top: node.getBoundingClientRect().bottom - before, behavior: 'instant' });
  }

  function offScreen(card) {
    var r = card.body.getBoundingClientRect();
    return r.bottom <= el.topbar.offsetHeight || r.top >= window.innerHeight - el.nav.offsetHeight;
  }

  /* Stops a card that has left the screen, without moving what is on it. */
  function leave(card) {
    if (card.body.getBoundingClientRect().bottom <= el.topbar.offsetHeight) keepStill(card.body, stop);
    else stop();
  }

  /* Nudges the page so that neither bar covers the player and its controls. */
  function reveal(card, behavior) {
    var r = card.frame.getBoundingClientRect();
    var over = r.top - el.topbar.offsetHeight;
    var low = card.root.querySelector('.slides') || card.frame;
    var under = low.getBoundingClientRect().bottom - (window.innerHeight - el.nav.offsetHeight);
    var by = over < 0 ? over : Math.max(0, Math.min(over, under));
    if (r.height && by) window.scrollBy({ top: by, behavior: behavior || 'auto' });
  }

  function watch(card) {
    observer = new IntersectionObserver(function (entries) {
      /* A jump starts with the card still off screen; fullscreen hides the page behind the video. */
      if (entries[entries.length - 1].isIntersecting || window.Timeline.jumping() || inFullscreen()) return;
      leave(card);
    }, { rootMargin: -el.topbar.offsetHeight + 'px 0px ' + -el.nav.offsetHeight + 'px 0px' });
    observer.observe(card.body);
  }

  /* After a jump to the playing card: stop it if the page did not get there. */
  function settle(id, arrived) {
    if (!isPhone() || !active || active.id !== id) return;
    if (offScreen(host)) leave(host);
    else if (arrived) reveal(host);
  }

  function jumpTo(method, id) {
    window.Timeline[method](id).then(function (arrived) { settle(id, arrived); });
  }

  function onCardClick(id, target) {
    var mine = !!active && active.id === id;
    var button = target.closest('[data-action="toggle"]');
    /* A closed card plays from a tap anywhere on it; an open one only from its buttons, or to retry. */
    if (mine ? !(button || (active.failed && target.closest('.card__frame'))) : !target.closest('.card__body')) return;
    var focused = !!button && button === cards[id].big && document.activeElement === button;
    if (mine) togglePlayback();
    else {
      start(id);
      reveal(cards[id]);
    }
    /* The big button disappears on play: hand keyboard focus to the player. */
    var next = active && active.type === 'images' ? el.slideToggle : video;
    if (next && next.hidden) next = next.nextSibling;
    if (focused && next) next.focus({ preventScroll: true });
  }

  /* ---------- Video ---------- */
  function videoActive() {
    return !!active && active.type === 'video' && !active.failed;
  }

  function playVideo() {
    var clip = active;
    video.play().catch(function (err) {
      /* Load errors arrive as the 'error' event; an abort means we stopped it ourselves. */
      if (clip === active && err.name === 'NotAllowedError') setStatus('Paused');
    });
  }

  function startVideo(p) {
    var m = mediaOf(p);
    if (m.poster) video.poster = m.poster;
    video.src = m.src;
    video.setAttribute('aria-label', p.title);
    /* Chrome blocks text tracks on file: pages and logs an error, so captions need http. */
    if (m.captions && window.location.protocol !== 'file:') {
      video.append(window.Desk.h('track', { kind: 'captions', srclang: 'en', label: 'Captions', src: m.captions, default: true }));
    }
    host.media.replaceChildren(video, bigButton(p, host));
    playVideo();
  }

  function unloadVideo() {
    if (!video.hasAttribute('src')) return;
    video.pause();
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.replaceChildren();
    video.load(); // drops the network connection
  }

  function createVideo() {
    video = window.Desk.h('video', { preload: 'none', playsinline: true, controls: true });
    video.addEventListener('playing', function () {
      if (!videoActive() || video.paused) return;
      host.big.hidden = true;
      setStatus('Playing', true);
    });
    video.addEventListener('pause', function () {
      if (videoActive() && video.paused && !video.ended) setStatus('Paused');
    });
    /* Stalled for data: nothing is moving, so the lamp goes out until 'playing' returns. */
    video.addEventListener('waiting', function () { host.root.classList.remove('is-playing'); });
    video.addEventListener('ended', function () {
      if (!videoActive()) return;
      host.big.hidden = false;
      setStatus('Ended');
    });
    video.addEventListener('error', function () {
      if (!videoActive()) return;
      active.failed = true;
      host.media.replaceChildren(message(FAILED_TEXT, video.getAttribute('src')));
      setStatus('Cued');
    });
  }

  /* ---------- Slideshow ---------- */
  /* Arms the next auto-advance, if the slideshow should be advancing at all. */
  function schedule() {
    window.clearTimeout(timer);
    if (!active || !active.running || active.items.length < 2 || reduceMq.matches) return;
    timer = window.setTimeout(function () { showSlide(active.index + 1); }, SLIDE_MS);
  }

  function showSlide(i) {
    var n = active.items.length;
    active.index = (i + n) % n;
    var item = active.items[active.index];
    el.slideMsg.hidden = true;
    el.slide.hidden = false;
    el.slide.alt = item.alt || '';
    el.slide.setAttribute('src', item.src || '');
    el.slideCount.textContent = (active.index + 1) + ' / ' + n;
    if (reduceMq.matches) setStatus('Stills');
    schedule();
  }

  function setRunning(running) {
    active.running = running;
    var still = reduceMq.matches;
    setStatus(still ? 'Stills' : running ? 'Playing' : 'Paused', running && !still);
    schedule();
  }

  /* A failed image keeps the controls, so the other images stay reachable. */
  function slideFailed() {
    var msg = message(FAILED_TEXT, el.slide.getAttribute('src'));
    el.slideMsg.replaceWith(msg);
    el.slideMsg = msg;
    el.slide.hidden = true;
    active.running = false;
    window.clearTimeout(timer);
    setStatus('Cued');
  }

  function startSlideshow(p) {
    var h = window.Desk.h;
    var img = h('img', { width: 960, height: 540, decoding: 'async' });
    active.items = mediaOf(p).items;
    el.slide = img;
    el.slideMsg = message('');
    el.slideCount = h('span', { class: 'slides__count' });
    img.addEventListener('error', function () { if (img === el.slide) slideFailed(); });

    var prev = iconButton({ type: 'button', class: 'tbtn', 'aria-label': 'Previous image' }, PREV_ICON);
    var next = iconButton({ type: 'button', class: 'tbtn', 'aria-label': 'Next image' }, NEXT_ICON);
    el.slideToggle = iconButton({ type: 'button', class: 'tbtn', 'data-action': 'toggle' }, el.toggle.innerHTML);
    prev.addEventListener('click', function () { showSlide(active.index - 1); });
    next.addEventListener('click', function () { showSlide(active.index + 1); });

    el.slides = h('div', { class: 'slides', role: 'group', 'aria-label': 'Slideshow controls' }, [
      prev, el.slideToggle, next, el.slideCount
    ]);
    host.media.replaceChildren(img, el.slideMsg);
    /* A phone frame is too small to share: the controls go under it. */
    if (host === desk) host.media.append(el.slides);
    else host.frame.after(el.slides);
    showSlide(0);
    setRunning(true);
  }

  /* ---------- Playback control ---------- */
  function stop() {
    if (!active) return;
    var p = window.Timeline.project(active.id);
    active = null;
    window.clearTimeout(timer);
    var held = !!el.slides && el.slides.contains(document.activeElement);
    if (el.slides) el.slides.remove();
    el.slides = el.slide = el.slideToggle = null;
    setStatus('Cued');
    if (observer) observer.disconnect();
    unloadVideo();
    renderPoster(p, host);
    if (held && host.big) host.big.focus({ preventScroll: true });
    if (host !== desk) {
      host.root.classList.remove('is-open');
      host.details.replaceChildren();
    }
  }

  function start(id) {
    var p = window.Timeline.project(id);
    if (!p) return;
    var card = isPhone() ? cards[id] : null;
    /* Closing an open card above this one must not move this one. */
    if (card) keepStill(card.frame, stop);
    else stop();
    host = card || desk;
    if (card) {
      card.root.classList.add('is-open');
      card.details.replaceChildren.apply(card.details, details(p));
      watch(card);
    } else {
      showInfo(id);
    }
    active = { id: id, type: mediaOf(p).type, failed: !playable(p) };
    setStatus('Cued');
    if (active.failed) renderPoster(p, host);
    else if (active.type === 'video') startVideo(p);
    else startSlideshow(p);
  }

  function togglePlayback() {
    if (active.failed) {
      var id = active.id;
      stop();
      start(id); // try again
    } else if (active.type === 'images') {
      var resume = reduceMq.matches || !active.running; // stills: only retries a broken image
      /* Resuming on a broken image tries to load it again. */
      if (resume && el.slide.hidden) showSlide(active.index);
      active.held = !resume; // the user paused
      setRunning(resume);
    } else if (video.paused) {
      playVideo();
    } else {
      video.pause();
    }
  }

  function onToggle() {
    if (active) togglePlayback();
    else if (window.Timeline.cued()) start(window.Timeline.cued());
    else window.Timeline.select(shownId);
  }

  /* ---------- Timeline events ---------- */
  function onCue(d) {
    highlight(d.id);
    /* Scrolling a phone or fullscreen re-layout moves the cue; that is not the user leaving. */
    if (isPhone() || inFullscreen()) return;
    if (active && active.id === d.id) return;
    stop();
    if (d.id) show(d.id);
    setStatus(d.id ? 'Cued' : 'Standby');
  }

  /* The cue re-announced after a jump stops a clip the page did not reach. */
  function onSelect(d) {
    if (active && active.id === d.id) togglePlayback();
    else start(d.id);
  }

  /* Leaving fullscreen: go to the loaded clip once the window settles. */
  function onFullscreenChange() {
    if (document.fullscreenElement) {
      fullscreen = true;
      return;
    }
    window.setTimeout(function () {
      fullscreen = false;
      if (!active) return;
      if ((host === desk) === isPhone()) onMode(); // the layout changed while fullscreen
      else jumpTo('goTo', active.id);
    }, 300);
  }

  /* Crossing the breakpoint, either way, closes whatever was playing. */
  function onMode() {
    if (inFullscreen()) return;
    stop();
    host = desk;
    if (isPhone() && !cards) buildReel();
    onCue({ id: window.Timeline.cued() });
  }

  /* Rotating a phone re-lays out the cards: keep the playing one in view. */
  function onResize() {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    if (active && host !== desk && !inFullscreen()) reveal(host, 'instant');
  }

  function init(SITE) {
    var projects = SITE.projects || [];
    var work = el.work = document.getElementById('work');
    desk = host = {
      root: work.querySelector('.monitor'),
      media: work.querySelector('[data-render="media"]'),
      status: work.querySelector('.monitor__status-text')
    };
    el.topbar = document.querySelector('.topbar');
    el.nav = document.querySelector('.sections-nav');
    el.info = work.querySelector('[data-render="clipinfo"]');
    el.count = work.querySelector('[data-render="count"]');
    el.toggle = work.querySelector('.transport [data-action="toggle"]');
    el.projects = projects.slice(0, 12);
    el.total = el.projects.length;
    createVideo();

    /* Before any clip is cued, the monitor shows the first clip on standby. */
    if (projects[0]) show(projects[0].id);
    onMode();
    window.Timeline.on('cue', onCue);
    window.Timeline.on('select', onSelect);
    window.Timeline.on('mode', onMode);
    window.addEventListener('resize', onResize);
    reduceMq.addEventListener('change', function () {
      if (!el.slide) return;
      if (el.slide.hidden) setStatus('Cued'); // broken image: just refresh the button
      else setRunning(!active.held);
    });
    document.addEventListener('fullscreenchange', onFullscreenChange);

    work.addEventListener('click', function (e) {
      var card = e.target.closest('.card');
      if (card) {
        onCardClick(card.getAttribute('data-clip'), e.target);
        return;
      }
      var btn = e.target.closest('[data-action="toggle"]');
      if (!btn) return;
      /* The big button disappears on play: hand keyboard focus to the transport button. */
      if (btn === desk.big && document.activeElement === btn) el.toggle.focus({ preventScroll: true });
      onToggle();
    });
    work.querySelector('[data-action="prev"]').addEventListener('click', function () { window.Timeline.step(-1); });
    work.querySelector('[data-action="next"]').addEventListener('click', function () { window.Timeline.step(1); });
    document.querySelector('[data-action="reel"]').addEventListener('click', function () {
      if (projects[0]) jumpTo('select', projects[0].id);
    });
  }

  window.Player = { init: init, stop: stop };
})();
