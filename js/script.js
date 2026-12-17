/* ====== EDIT THESE ====== */
window.SITE = {
  discord: 'https://discord.gg/jgtJetGrrP',   // Discord invite (set to never expire)
  connect: '158.69.190.189',                  // server address, or a cfx.re/join/xxxxxx code
  store: 'https://store.mirage-roleplay.com'
};
/* ======================== */

(() => {
  const S = window.SITE;
  const $ = (q, el = document) => el.querySelector(q);
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // links
  $$('.discord-link').forEach(a => { a.href = S.discord; a.rel = 'noopener'; });
  $$('.store-link').forEach(a => { a.href = S.store; a.rel = 'noopener'; });
  // an IP opens FiveM directly; a cfx.re code goes through the cfx.re join page
  const addr = String(S.connect || '').trim().replace(/^connect\s+/i, '');
  const isCfx = /^(cfx\.re\/join\/)?[a-z0-9]{6}$/i.test(addr) && !/^\d/.test(addr);
  const code = addr.replace(/^cfx\.re\/join\//i, '');
  $$('.connect-link').forEach(a => { a.href = isCfx ? `https://cfx.re/join/${code}` : `fivem://connect/${addr}`; a.rel = 'noopener'; });
  const f8 = $('#f8');
  if (f8) {
    const cmd = `connect ${isCfx ? 'cfx.re/join/' + code : addr}`;
    f8.textContent = cmd;
    const cb = $('#copy');
    cb.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(cmd); cb.textContent = 'Copied'; }
      catch { cb.textContent = 'Select it manually'; }
      setTimeout(() => cb.textContent = 'Copy', 2000);
    });
  }

  // nav: solid on scroll, mobile menu, section highlight
  const nav = $('#nav'), burger = $('#burger');
  const solid = () => nav.classList.toggle('solid', scrollY > 30);
  addEventListener('scroll', solid, { passive: true }); solid();
  burger.addEventListener('click', () => burger.setAttribute('aria-expanded', nav.classList.toggle('open')));
  $$('#links a').forEach(a => a.addEventListener('click', () => { nav.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); }));
  const spy = $$('#links a[href^="#"]').map(a => [a, $(a.getAttribute('href'))]).filter(([, s]) => s);
  if (spy.length) {
    const mark = () => { let cur = null; for (const [a, s] of spy) if (s.getBoundingClientRect().top < innerHeight * 0.45) cur = a; spy.forEach(([a]) => a.classList.toggle('on', a === cur)); };
    addEventListener('scroll', mark, { passive: true }); mark();
  }

  // reveal on scroll
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  window.reveal = root => $$('.rv:not(.in)', root || document).forEach(el => io.observe(el));
  reveal();

  // statement: words light up as you scroll through it
  const st = $('.statement .say');
  if (st) {
    // wrap each word in a span; words inside <mark> get the highlight colour
    const parts = [];
    st.childNodes.forEach(n => {
      const hl = n.nodeName === 'MARK';
      n.textContent.split(/(\s+)/).forEach(t => parts.push(/^\s+$/.test(t) || !t ? t : `<span class="w${hl ? ' hl' : ''}">${esc(t)}</span>`));
    });
    st.innerHTML = parts.join('');
    const words = $$('.w', st);
    const light = () => {
      const r = st.getBoundingClientRect();
      const p = reduce ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35)));
      const n = Math.round(p * words.length);
      words.forEach((w, i) => w.classList.toggle('lit', i < n));
    };
    addEventListener('scroll', light, { passive: true }); light();
  }

  // hero parallax
  const bg = $('.hero .bgimg');
  if (bg && !reduce) addEventListener('scroll', () => { if (scrollY < innerHeight * 1.2) bg.style.transform = `translateY(${scrollY * 0.25}px)`; }, { passive: true });

  // gallery arrows
  const shots = $('#shots');
  if (shots) {
    const step = d => shots.scrollBy({ left: d * shots.firstElementChild.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
    $('#prev').addEventListener('click', () => step(-1));
    $('#next').addEventListener('click', () => step(1));
    shots.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
  }

  // ---------- streams ----------
  const eye = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const fmt = n => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'K' : String(n);
  const thumb = (u, w, h) => String(u || '').replace('{width}', w).replace('{height}', h);

  // the preview image changes every 2 minutes; the ?t= value makes the browser fetch the new one
  const freshThumb = u => {
    const url = thumb(u, 640, 360);
    return url ? `${url}${url.includes('?') ? '&' : '?'}t=${Math.floor(Date.now() / 120000)}` : '';
  };

  // a card is a <button>, so everything inside it is a <span> (buttons may only hold inline content)
  window.streamCard = (s, opts = {}) => {
    const live = !!s.live;
    const img = live ? freshThumb(s.thumb) : (s.offlineImage || '');
    return `<button type="button" class="sc cut${live ? '' : ' offline'}" data-login="${esc(s.login)}" data-live="${live ? 1 : 0}" aria-label="${esc(s.name)}${live ? ', live' : ', offline'}">
      <span class="th">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}
        <span class="badge cut${live ? '' : ' off'}">${live ? 'Live' : 'Offline'}</span>
        ${opts.featured || s.featured ? '<span class="feat cut">Partner</span>' : ''}
        ${live ? `<span class="vw">${eye}${fmt(s.viewers || 0)}</span>` : ''}
      </span>
      <span class="meta">${s.avatar ? `<img class="av" src="${esc(s.avatar)}" alt="" loading="lazy">` : '<span class="av"></span>'}
        <span class="who"><b>${esc(s.name)}</b><span class="ttl">${esc(live ? s.title : 'Not live at the moment')}</span></span></span>
    </button>`;
  };

  // click a card: watch on the page if live, else open their channel
  let modal, openedFrom = null;
  const closePlayer = () => {
    modal.hidden = true;
    $('.frame', modal).innerHTML = ''; // removing the iframe stops the stream
    document.body.classList.remove('modal-open');
    // send focus back to the card that opened the player; if a refresh replaced it, find its replacement
    const card = openedFrom && (openedFrom.isConnected ? openedFrom
      : $(`.sc[data-login="${CSS.escape(openedFrom.dataset.login)}"]`));
    if (card) card.focus();
    openedFrom = null;
  };
  const openPlayer = card => {
    const login = card.dataset.login;
    if (card.dataset.live !== '1') { window.open(`https://www.twitch.tv/${encodeURIComponent(login)}`, '_blank', 'noopener'); return; }
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal'; modal.hidden = true;
      modal.innerHTML = '<div class="box cut" role="dialog" aria-modal="true" aria-label="Stream player"><div class="frame"></div><div class="mbar"><b></b><a class="btn o sm" target="_blank" rel="noopener">Watch on Twitch</a><button type="button" class="btn g sm">Close</button></div></div>';
      document.body.appendChild(modal);
      $('button', modal).addEventListener('click', closePlayer);
      modal.addEventListener('click', e => { if (e.target === modal) closePlayer(); });
      addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closePlayer(); });
      // keep Tab and Shift+Tab inside the player while it is open
      modal.addEventListener('keydown', e => {
        if (e.key !== 'Tab') return;
        const stops = $$('iframe, a[href], button', modal);
        const first = stops[0], last = stops[stops.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });
    }
    openedFrom = card;
    const parent = location.hostname || 'localhost';
    $('.frame', modal).innerHTML = `<iframe src="https://player.twitch.tv/?channel=${encodeURIComponent(login)}&parent=${encodeURIComponent(parent)}&autoplay=true" title="${esc(login)} on Twitch" allowfullscreen allow="autoplay; fullscreen"></iframe>`;
    $('b', modal).textContent = login;
    $('a', modal).href = `https://www.twitch.tv/${encodeURIComponent(login)}`;
    modal.hidden = false;
    document.body.classList.add('modal-open'); // stops the page behind from scrolling
    $('button', modal).focus();
  };
  document.addEventListener('click', e => {
    const c = e.target.closest('.sc[data-login]');
    if (c) openPlayer(c);
  });

  window.getStreams = () => fetch('streams.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject(r.status));

  const lb = $('#livebar'), partners = $('#partners'), liveLinks = $$('.links a.live');
  if (lb || partners || liveLinks.length) {
    getStreams().then(d => {
      // nav: the red dot by "Streamers" only shows while someone is live
      const anyLive = (d.live || []).length > 0 || (d.featured || []).some(s => s.live);
      liveLinks.forEach(a => a.classList.toggle('on-air', anyLive));
      // hero live strip: other players live right now, up to 3 (partners have their own section just below)
      if (lb) {
        const partnerLogins = new Set((d.featured || []).map(s => s.login));
        const top = (d.live || []).filter(s => !partnerLogins.has(s.login)).slice(0, 3);
        if (top.length) { $('.row', lb).innerHTML = top.map(s => streamCard(s)).join(''); lb.hidden = false; }
      }
      // partnered streamers section: live ones first (the API already sorts them), up to 8
      const list = (d.featured || []).slice(0, 8);
      if (partners && list.length) {
        const g = $('#g-partners');
        g.innerHTML = list.map(s => streamCard(s)).join('');
        const on = list.filter(s => s.live).length;
        $('#partners-live').textContent = on ? `${on} streaming now` : '';
        partners.hidden = false;
      }
    }).catch(() => {});
  }
})();