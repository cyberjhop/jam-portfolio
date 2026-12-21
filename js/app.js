/* App: renders every section from window.SITE (content.js) and starts the timeline and player. */
(function () {
  'use strict';

  var TRACKS = {
    code: { letter: 'C', name: 'Code' },
    design: { letter: 'D', name: 'Design' },
    video: { letter: 'V', name: 'Video' }
  };
  var TRACK_ORDER = ['code', 'design', 'video'];

  /* Small DOM builder. Text is always set with textContent, never parsed as HTML. */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'text') el.textContent = v;
        else if (k === 'class') el.className = v;
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    (kids || []).forEach(function (kid) {
      if (kid) el.append(kid);
    });
    return el;
  }

  function chip(track) {
    return h('span', { class: 'chip', 'data-track': track, 'aria-hidden': 'true', text: TRACKS[track].letter });
  }

  /* Shared helpers for timeline.js and player.js */
  window.Desk = { h: h, chip: chip, TRACKS: TRACKS, TRACK_ORDER: TRACK_ORDER };

  var SITE = window.SITE;
  if (!SITE || !SITE.site || !Array.isArray(SITE.projects)) {
    document.getElementById('main').prepend(
      h('p', { class: 'noscript', text: 'Content could not be loaded. Check that content.js exists and has no syntax errors.' })
    );
    return;
  }
  var site = SITE.site;

  function $(sel) { return document.querySelector(sel); }

  /* Plain text bindings */
  document.querySelectorAll('[data-bind]').forEach(function (el) {
    var v = site[el.getAttribute('data-bind')];
    if (typeof v === 'string') el.textContent = v;
  });

  /* Intro: roles map to tracks in order (Code, Design, Video) */
  var roles = $('[data-render="roles"]');
  (site.roles || []).forEach(function (role, i) {
    var track = TRACK_ORDER[i] || 'code';
    roles.append(h('li', { 'data-track': track }, [chip(track), document.createTextNode(role)]));
  });

  /* About */
  var about = $('[data-render="about"]');
  var portrait = site.portrait || {};
  var skills = SITE.skills || {};
  about.append(
    h('figure', { class: 'about__portrait' }, [
      h('img', { src: portrait.src, alt: portrait.alt || '', width: 640, height: 800, loading: 'lazy', decoding: 'async' })
    ]),
    h('div', { class: 'about__bio' }, (site.bio || []).map(function (p) { return h('p', { text: p }); })),
    h('div', { class: 'about__skills' }, TRACK_ORDER.map(function (track) {
      return h('section', { class: 'skillset', 'data-track': track, 'aria-labelledby': 'skills-' + track }, [
        h('h3', { id: 'skills-' + track, class: 'skillset__title' }, [chip(track), document.createTextNode(TRACKS[track].name)]),
        h('ul', { class: 'skillset__list' }, (skills[track] || []).map(function (s) { return h('li', { text: s }); }))
      ]);
    }))
  );

  /* Contact ("Export") */
  var contact = $('[data-render="contact"]');
  var email = site.email || '';
  var COPY_LABEL = 'Copy email';
  var copyBtn = h('button', { type: 'button', class: 'btn btn--primary', 'data-action': 'copy-email', text: COPY_LABEL });
  var copyStatus = h('span', { class: 'contact__status', role: 'status', 'aria-live': 'polite' });
  var endBtn = h('button', { type: 'button', class: 'btn btn--ghost', 'data-action': 'to-start', text: 'Back to start' });
  var copyTimer = null;

  /* Select the email text so the user can copy it by hand */
  function selectEmail() {
    var link = contact.querySelector('.contact__email a');
    if (!link || !window.getSelection) return;
    var range = document.createRange();
    range.selectNodeContents(link);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function copyFailed() {
    clearTimeout(copyTimer);
    copyBtn.textContent = COPY_LABEL;
    copyStatus.textContent = 'Could not copy. The address is selected: press Ctrl+C (Cmd+C on Mac).';
    selectEmail();
  }

  function copyEmail() {
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      copyFailed();
      return;
    }
    navigator.clipboard.writeText(email).then(function () {
      clearTimeout(copyTimer);
      copyStatus.textContent = 'Copied';
      copyBtn.textContent = 'Copied';
      copyTimer = setTimeout(function () {
        copyBtn.textContent = COPY_LABEL;
        copyStatus.textContent = '';
        copyTimer = null;
      }, 2000);
    }, copyFailed);
  }

  function backToStart() {
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' });
    var title = document.getElementById('intro-title');
    if (title) {
      title.setAttribute('tabindex', '-1');
      title.focus({ preventScroll: true });
    }
  }

  copyBtn.addEventListener('click', copyEmail);
  endBtn.addEventListener('click', backToStart);

  contact.append(
    h('div', { class: 'contact__panel' }, [
      h('div', { class: 'contact__row' }, [
        h('p', { class: 'contact__label', text: 'Destination' }),
        h('p', { class: 'contact__email' }, [h('a', { href: 'mailto:' + email, text: email })]),
        h('div', { class: 'contact__actions' }, [copyBtn, copyStatus])
      ]),
      h('div', { class: 'contact__row' }, [
        h('p', { class: 'contact__label', text: 'Channels' }),
        h('ul', { class: 'contact__links', 'aria-label': 'Social links' }, (SITE.links || []).map(function (l) {
          return h('li', null, [h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, [
            document.createTextNode(l.label),
            h('span', { class: 'visually-hidden', text: ' (opens in a new tab)' })
          ])]);
        }))
      ])
    ]),
    h('div', { class: 'contact__end' }, [
      h('p', { class: 'slate contact__endnote' }, [h('span', { class: 'slate__text', text: 'End of sequence' })]),
      endBtn
    ])
  );

  /* Start the desk */
  if (window.Timeline) window.Timeline.init(SITE);
  if (window.Player) window.Player.init(SITE);
})();
