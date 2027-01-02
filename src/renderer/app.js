'use strict';
const API = window.api, $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;
const PATHS = { room: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.500a4 4 0 0 1 0 7.500M18 15c2.500.700 4 2.700 4 6', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5', lock: 'M6 11h12v10H6zM8.500 11V7.500a3.500 3.500 0 0 1 7 0V11', trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H3.500c0 3 1.500 4.500 4 4.500M17 6h3.500c0 3-1.500 4.500-4 4.500M12 14v4M8 21h8M10 18h4' };
const icon = n => { const d = el('span', { class: 'ico' }); d.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${PATHS[n]}"/></svg>`; return d; };
const IMG = (p, s = 'w342') => (p ? `https://image.tmdb.org/t/p/${s}${p}` : '');
const bgStyle = p => (p ? `background-image:url("${IMG(p, LEVE ? 'w780' : 'w1280')}")` : `background-image:linear-gradient(135deg,hsl(${hash(p) % 360},45%,22%),#0a0a12)`);
const T = (ep, p) => API.tmdb(ep, p);
let toastT; const toast = (t, undo) => { const e = $('#toast'); e.textContent = t; if (undo) e.append(el('button', { onclick: () => { undo(); e.classList.remove('on'); } }, 'Desfazer')); e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), undo ? 7000 : 3200); };
const ask = (msg, yes = 'Sim', no = 'Não') => new Promise(res => { const d = el('div', { class: 'ask' }, el('div', { class: 'askbox' }, el('p', {}, msg), el('div', { class: 'btns' }, el('button', { class: 'btn red', onclick: () => { d.remove(); res(true); } }, yes), el('button', { class: 'btn ghost', onclick: () => { d.remove(); res(false); } }, no)))); document.body.append(d); });

// ---------- estado ----------
let ST, LBW = [], LBL = [], CAT = {}, saveT;
const blank = () => ({ v: 2, resolve: {}, items: {}, seen: {}, list: [], listas: [], progress: {}, covers: {}, tickets: [], trophies: {}, sagas: {}, imdb: {}, custom: [], logos: {}, rt: {}, onboarded: false, stats: { nights: 0, picked: {}, retro: 0 }, opens: [], animeMap: {}, animeLists: {}, eps: {}, tvinfo: {}, credits: {}, people: {} });
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => API.saveState(ST), 500); };
const keyOf = (type, id) => (type === 'tv' ? 't:' : 'm:') + id;
function norm(r, type) {
  type = type || r.media_type || (r.name !== undefined && r.title === undefined ? 'tv' : 'movie');
  const date = r.release_date || r.first_air_date || '';
  return { key: keyOf(type, r.id), type, id: r.id, title: r.title || r.name || '?', year: +date.slice(0, 4) || 0, overview: r.overview || '', poster: r.poster_path || '', backdrop: r.backdrop_path || '', vote: r.vote_average || 0, genres: r.genre_ids || (r.genres || []).map(g => g.id), lang: r.original_language || '' };
}
const slim = it => ({ key: it.key, type: it.type, id: it.id, title: it.title, year: it.year, poster: it.poster, backdrop: it.backdrop, overview: it.overview, genres: it.genres || [], lang: it.lang || '', img: it.img || '', anime: !!it.anime, mal: it.mal || 0, src: it.src || '' });
const isAnime = i => !!(i && (i.anime || (i.genres?.includes(16) && i.lang === 'ja')));
function remember(it) { CAT[it.key] = it; if (ST.items[it.key]) ST.items[it.key] = slim(it); return it; }
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const keep = it => { ST.items[it.key] = slim(it); return it; };
const LEVE = document.documentElement.classList.contains('phone');   // celular: carrega menos coisa
const posterSrc = it => ST.covers[it.key] || it.img || IMG(it.poster, 'w342');
function paint(d, it) {
  const src = posterSrc(it);
  if (src) { d.style.backgroundImage = `url("${src}")`; d.classList.remove('ph'); d.textContent = ''; }
  else { const h = hash(it.title) % 360; d.style.backgroundImage = `linear-gradient(160deg,hsl(${h},55%,30%),hsl(${(h + 50) % 360},60%,10%))`; d.classList.add('ph'); d.textContent = it.title; }
}
const applyCover = key => document.querySelectorAll(`[data-key="${key}"] .poster`).forEach(d => paint(d, CAT[key] || ST.items[key]));
function refreshBadges(key) {
  pintaSelos();
  document.querySelectorAll(`.card[data-key="${key}"]`).forEach(c => {
    const s = ST.seen[key]; c.querySelector('.cbadge').textContent = s ? '✓' : '';
    let st = c.querySelector('.cstars'); if (s?.rating) { if (!st) c.append(st = el('div', { class: 'cstars' })); st.textContent = '★ ' + s.rating; } else st?.remove();
    const sp = CAT[key]?.type === 'tv' ? seriesProg(key) : null; c.querySelector('.cprog')?.remove(); if (sp && sp.seen && !sp.complete) c.append(el('div', { class: 'cprog' }, el('i', { style: `width:${sp.pct * 100}%` })));
  });
}
const fromLib = keys => keys.map(k => ST.items[k]).filter(Boolean);

// ---------- séries de verdade: episódios vistos, progresso e próximo episódio ----------
const epKey = (s, e) => `${s}:${e}`;
const epSeen = (key, s, e) => !!(ST.eps[key] && ST.eps[key][epKey(s, e)]);
const epCount = key => Object.keys(ST.eps[key] || {}).length;
async function tvInfo(it, force) {
  const c = ST.tvinfo[it.key]; if (c && c.v === 2 && !force && Date.now() - c.t < 3 * 86400e3) return c;
  const d = await T(`/tv/${it.id}`); if (d.error) return c || null;
  const last = d.last_episode_to_air;   // só conta episódios já lançados
  const todas = (d.seasons || []).filter(s => s.season_number > 0);
  // animes longos (One Piece) contam os episódios direto: a temporada 20 começa no 878, não no 1
  const atual = todas.find(s => s.season_number === last?.season_number), continua = !!atual && last.episode_number > (atual.episode_count || 0);
  let antes = 0;
  const seasons = todas.map(s => {
    let n = s.episode_count || 0; const ini = continua ? antes + 1 : 1; antes += n;
    if (last) { if (s.season_number > last.season_number) n = 0; else if (s.season_number === last.season_number) n = Math.max(0, Math.min(n, last.episode_number - ini + 1)); }
    return [s.season_number, n, ini];
  }).filter(x => x[1] > 0);
  const info = { v: 2, t: Date.now(), continua, seasons, total: seasons.reduce((a, [, n]) => a + n, 0), status: d.status || '' }; ST.tvinfo[it.key] = info; save(); return info;
}
const epList = seasons => seasons.flatMap(([sn, n, ini = 1]) => Array.from({ length: n }, (_, i) => [sn, ini + i]));
// o Stremio divide esses animes em outras temporadas: acha o mesmo episódio pela data de lançamento
// pergunta a qualidade antes de começar; no próximo episódio vale a mesma escolha
const e4k = l => /2160|\b4k\b|\buhd\b/i.test(l);
const addon4k = (nome, url) => { try { return /4k|uhd|2160/i.test(`${nome} ${new URL(url).hostname}`); } catch { return false; } };
let QUAL = localStorage.getItem('cs:qual') || '4k';
function qualidade(continua) {
  if (continua) return Promise.resolve(QUAL);
  if (document.querySelector('.ask.qual')) return Promise.resolve(null);
  return new Promise(res => {
    const fim = v => { d.remove(); if (v) { QUAL = v; localStorage.setItem('cs:qual', v); } res(v); };
    const op = (v, nome, info) => el('button', { class: 'qop' + (QUAL === v ? ' ultima' : ''), onclick: () => fim(v) }, el('b', {}, nome), el('small', {}, info));
    const d = el('div', { class: 'ask qual' }, el('div', { class: 'askbox' }, el('p', {}, 'Em qual qualidade?'), el('div', { class: 'qops' }, op('4k', '4K', 'Melhor imagem'), op('hd', 'Full HD', 'Abre mais rápido')), el('button', { class: 'btn ghost', onclick: () => fim(null) }, 'Cancelar')));
    document.body.append(d); d.querySelector('.ultima').focus();
  });
}
// guarda a fonte que funcionou em cada série, para o próximo episódio já começar por ela
const resDe = l => (String(l).match(/2160p?|1080p?|720p?|480p?|4k/i) || [''])[0].toLowerCase().replace('p', '');
// a fonte salva foi aceita mesmo sem áudio em português?
const semPtSalvo = key => { try { return !!JSON.parse(localStorage.getItem('cs:fonte:' + key)).semPt; } catch { return false; } };
function lembraFonte(key, q, m) { if (m) localStorage.setItem('cs:fonte:' + key, JSON.stringify({ ...m, q })); }
function lembrada(key, q, m) {   // 2 = mesmo pacote, 1 = mesmo addon e mesmo tipo, 0 = outra
  let f; try { f = JSON.parse(localStorage.getItem('cs:fonte:' + key)); } catch {}
  if (!f || f.q !== q) return 0;   // trocou entre 4K e Full HD: não vale
  if (f.id && m.id === f.id && m.addon === f.addon) return 3;   // o mesmo arquivo
  if ((f.bg && m.bg === f.bg && m.addon === f.addon) || (f.hash && m.hash === f.hash)) return 2;
  return ['addon', 'res', 'dub', 'torrent'].every(k => m[k] === f[k]) ? 1 : 0;
}
async function idEp(it, imdb, s, e) {
  const chave = `cs:idep:${imdb}:${s}:${e}`, salvo = localStorage.getItem(chave);
  if (salvo) return salvo;   // já descobriu antes: não baixa a lista da série de novo
  const id = await buscaIdEp(it, imdb, s, e);
  if (id) localStorage.setItem(chave, id);
  return id || `${imdb}:${s}:${e}`;
}
async function buscaIdEp(it, imdb, s, e) {
  const padrao = `${imdb}:${s}:${e}`;
  await tvInfo(it);
  try {
    const [t, m] = await Promise.all([T(`/tv/${it.id}/season/${s}`), fetch(`https://v3-cinemeta.strem.io/meta/series/${imdb}.json`).then(r => r.json())]);
    const eps = t.episodes || [], dia = eps.find(x => x.episode_number === e)?.air_date;
    if (!dia) return padrao;
    // série comum: o Stremio tem o mesmo número na mesma data, então não muda nada
    const igual = (m.meta?.videos || []).find(v => v.season === s && v.episode === e);
    if (!ST.tvinfo[it.key]?.continua && igual && Math.abs(Date.parse(String(igual.released).slice(0, 10)) - Date.parse(dia)) <= 2 * 864e5) return padrao;
    const vids = (m.meta?.videos || []).filter(v => v.season > 0 && v.released).map(v => ({ v, d: Math.abs(Date.parse(String(v.released).slice(0, 10)) - Date.parse(dia)) })).filter(x => x.d <= 864e5);
    const min = Math.min(...vids.map(x => x.d)), iguais = vids.filter(x => x.d === min).map(x => x.v).sort((a, b) => a.season - b.season || a.episode - b.episode);
    const v = iguais[Math.min(eps.filter(x => x.air_date === dia && x.episode_number < e).length, iguais.length - 1)];
    return v ? `${imdb}:${v.season}:${v.episode}` : padrao;
  } catch { return ''; }
}
function seriesProg(key) { const info = ST.tvinfo[key], seen = epCount(key), total = info?.total || 0; return { seen, total, complete: total > 0 && seen >= total, pct: total ? Math.min(1, seen / total) : 0 }; }
function seasonProg(key, sn) { const n = ST.tvinfo[key]?.seasons.find(x => x[0] === sn)?.[1] || 0; let seen = 0; Object.keys(ST.eps[key] || {}).forEach(k => { if (+k.split(':')[0] === sn) seen++; }); return { seen, n }; }
function nextEp(key) {
  const info = ST.tvinfo[key]; if (!info) return { s: 1, e: 1 };
  const all = epList(info.seasons), seen = ST.eps[key] || {}; let last = -1; all.forEach(([sn, e], i) => { if (seen[epKey(sn, e)]) last = i; });
  for (let i = last + 1; i < all.length; i++) if (!seen[epKey(...all[i])]) return { s: all[i][0], e: all[i][1] };
  for (let i = 0; i < all.length; i++) if (!seen[epKey(...all[i])]) return { s: all[i][0], e: all[i][1] };
  return null;
}
function checkSeriesDone(it) {
  const p = seriesProg(it.key), cur = ST.seen[it.key];
  if (p.complete && !cur) { keep(it); ST.seen[it.key] = { date: localDate(), series: true, at: Date.now() }; toast(`Série completa: ${it.title}!`); }
  else if (!p.complete && cur?.series) delete ST.seen[it.key];
  refreshBadges(it.key);
}
function markEps(it, list, on) {
  keep(it); const m = (ST.eps[it.key] ||= {}), now = Date.now();
  list.forEach(([sn, e]) => { if (on) m[epKey(sn, e)] = now; else delete m[epKey(sn, e)]; });
  if (!Object.keys(m).length) delete ST.eps[it.key];
  checkSeriesDone(it); save(); trophyCheck();
}
async function playNext(it) { await tvInfo(it); const n = nextEp(it.key) || { s: 1, e: 1 }; play(it, n.s, n.e); }
const lastEpTs = k => Math.max(0, ...Object.values(ST.eps[k] || {}));
const contSeries = async () => { await atualizaNovos().catch(() => {}); const l = Object.keys(ST.eps).filter(k => ST.items[k]?.type === 'tv').sort((a, b) => lastEpTs(b) - lastEpTs(a)).map(k => ST.items[k]); await Promise.all(l.map(i => tvInfo(i))); return l.filter(i => !seriesProg(i.key).complete); };
const nextRow = { make: (i, o) => wideCard(i, o), pick: it => playNext(it), label: it => { const n = nextEp(it.key); return n ? `▶ T${n.s}E${n.e}` : ''; } };

// ---------- arrastar fileiras com o botão esquerdo ----------
const DRAG_ROWS = '.scroller, .hsrow, .minirow, .minipos';
let drag = null, glide = 0;
addEventListener('pointerdown', e => {
  cancelAnimationFrame(glide);
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  const box = e.target.closest?.(DRAG_ROWS);
  if (box && box.scrollWidth > box.clientWidth) drag = { box, x: e.clientX, left: box.scrollLeft, moved: false, last: e.clientX, t: e.timeStamp, v: 0 };
}, true);
addEventListener('pointermove', e => {
  if (!drag) return;
  if (!(e.buttons & 1)) return endDrag(e);
  const dx = e.clientX - drag.x;
  if (!drag.moved && Math.abs(dx) < 6) return;   // abaixo disso ainda é um clique
  if (!drag.moved) { drag.moved = true; drag.box.classList.add('dragging'); }
  drag.box.scrollLeft = drag.left - dx;
  drag.v = (e.clientX - drag.last) / Math.max(1, e.timeStamp - drag.t); drag.last = e.clientX; drag.t = e.timeStamp;
});
function endDrag(e) {
  if (!drag) return; const d = drag; drag = null; if (!d.moved) return;
  // o clique que vem logo depois de arrastar não pode abrir o filme
  const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
  addEventListener('click', stop, true); setTimeout(() => removeEventListener('click', stop, true), 0);
  let v = e && e.timeStamp - d.t < 80 ? d.v * 16 : 0;   // continua deslizando um pouco se soltar em movimento
  const step = () => { if (Math.abs(v) < 0.5) return d.box.classList.remove('dragging'); d.box.scrollLeft -= v; v *= 0.92; glide = requestAnimationFrame(step); };
  step();
}
addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
addEventListener('pointerdown', () => { if (drag && !drag.moved) document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); });
addEventListener('dragstart', e => { if (e.target.closest?.(DRAG_ROWS)) e.preventDefault(); });

// ---------- cartões e linhas ----------
const ICONS = {
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>', add: '<path d="M12 5v14M5 12h14"/>',
  inlist: '<path d="M6 4h12v16l-6-4-6 4z" fill="currentColor"/>', seen: '<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
  edit: '<path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/>', remove: '<path d="M6 6l12 12M18 6L6 18"/>' };
function cardBtn(kind, title, fn) {
  const k = kind.split(' ')[0], b = el('button', { class: kind, title, 'aria-label': title, onclick: e => { e.stopPropagation(); fn(); } });
  b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>` + (k === 'play' ? '<span>Assistir</span>' : '');
  return b;
}
function card(it, o = {}) {
  remember(it);
  const s = ST.seen[it.key], pr = ST.progress[it.key], sp = it.type === 'tv' ? seriesProg(it.key) : null, ratio = sp && sp.seen && !sp.complete ? sp.pct : pr && pr.d && pr.t / pr.d > 0.02 && pr.t / pr.d < 0.93 ? pr.t / pr.d : 0;
  const p = el('div', { class: 'poster' }); paint(p, it);
  const c = el('div', { class: 'card', 'data-key': it.key, onclick: () => (o.pick ? o.pick(it, c) : openDetails(it)) }, p, el('div', { class: 'cbadge' }, s ? '✓' : ''),
    s?.rating ? el('div', { class: 'cstars' }, '★ ' + s.rating) : it.mal ? el('div', { class: 'cstars cmal' }, (it.src === 'anilist' ? 'AL ' : 'MAL ') + it.mal.toFixed(1)) : null,
    ratio ? el('div', { class: 'cprog' }, el('i', { style: `width:${ratio * 100}%` })) : null,
    LEVE ? null : el('div', { class: 'cover' }, el('b', {}, it.title), el('div', { class: 'btns' },
      cardBtn('play', 'Assistir', () => (it.type === 'tv' || it.type === 'anime' ? openDetails(it) : play(it))),
      el('div', { class: 'tools' },
        cardBtn(ST.list.includes(it.key) ? 'inlist' : 'add', 'Minha lista', () => toggleList(it)),
        cardBtn('seen' + (ST.seen[it.key] ? ' on' : ''), 'Marcar como visto', () => toggleSeen(it)),
        cardBtn('edit', 'Editar capa', () => openDetails(it, 'cover')),
        o.onRemove ? cardBtn('remove', o.removeTitle || 'Remover', () => o.onRemove(it)) : null))));
  if (o.label) { const lb = o.label(it); if (lb) c.append(el('div', { class: 'cnext' }, lb)); }
  selo(c, it.key);
  return c;
}
// arte horizontal: de preferência um backdrop que já venha com o nome do título
async function wideArt(it) {
  ST.wide ||= {};
  if (it.key in ST.wide) return ST.wide[it.key];
  const r = await T(`/${it.type}/${it.id}/images`, { include_image_language: 'pt,en,null' }); if (r.error) return '';
  const best = (r.backdrops || []).filter(b => b.iso_639_1 === 'pt' || b.iso_639_1 === 'en').sort((a, b) => LOGO_RANK(a) - LOGO_RANK(b) || b.vote_average - a.vote_average)[0];
  ST.wide[it.key] = best ? best.file_path : ''; save(); return ST.wide[it.key];
}
function wideCard(it, o = {}) {
  remember(it);
  const pr = ST.progress[it.key], sp = it.type === 'tv' ? seriesProg(it.key) : null;
  const ratio = pr && pr.d && pr.t / pr.d > 0.02 && pr.t / pr.d < 0.93 ? pr.t / pr.d : sp && sp.seen && !sp.complete ? sp.pct : 0;
  const name = el('span', { class: 'wname' }, it.title), pic = el('div', { class: 'wpic', style: bgStyle(it.backdrop || it.poster) }, name);
  const setBg = path => (pic.style.backgroundImage = `url("${IMG(path, 'w780')}")`);
  if (it.type !== 'anime') wideArt(it).then(async path => {
    if (path) { setBg(path); name.remove(); return; }
    const logo = await logoFor(it); if (logo) name.replaceChildren(el('img', { src: logo, alt: it.title }));
  }).catch(() => {});
  pic.append(el('button', { class: 'wplay', title: 'Assistir', onclick: e => { e.stopPropagation(); it.type === 'tv' ? playNext(it) : it.type === 'anime' ? openDetails(it) : play(it); } }, '▶'));
  if (o.onRemove) pic.append(el('button', { class: 'wx', title: o.removeTitle || 'Remover', onclick: e => { e.stopPropagation(); o.onRemove(it); } }, '✕'));
  if (ratio) pic.append(el('div', { class: 'wprog' }, el('i', { style: `width:${ratio * 100}%` })));
  let sub = it.year || '';
  if (it.type === 'tv') { const n = o.label ? nextEp(it.key) : pr?.s ? pr : nextEp(it.key); if (n) sub = `T${n.s} E${n.e}`; }
  const w = el('div', { class: 'wcard', 'data-key': it.key, onclick: () => (o.pick ? o.pick(it) : openDetails(it)) }, pic, el('b', {}, it.title), el('small', {}, sub));
  selo(w, it.key);
  return w;
}

function top10Row() {
  const sec = row('Top 10 filmes da semana', async () => (await list('/trending/movie/week', {}, 'movie')).slice(0, 10));
  sec.classList.add('top10'); return sec;
}
function row(title, loader, o = {}) {
  const sc = el('div', { class: 'scroller' });
  const sec = el('section', { class: 'row fade' }, el('h2', {}, title), el('div', { class: 'rowwrap' },
    el('button', { class: 'arrow l', onclick: () => sc.scrollBy({ left: -sc.clientWidth * 0.85 }) }, '‹'), sc,
    el('button', { class: 'arrow r', onclick: () => sc.scrollBy({ left: sc.clientWidth * 0.85 }) }, '›')));
  const run = () => {
    sc.innerHTML = ''; if (o.showError) sc.append(el('div', { class: 'empty', style: 'margin:10px 4vw;font-size:14px' }, 'Carregando…'));
    Promise.resolve().then(loader).then(items => { sc.innerHTML = ''; if (LEVE && !o.showError) items = items?.slice(0, 15); if (!items?.length) return o.showError ? sc.append(el('div', { class: 'empty', style: 'margin:10px 4vw;font-size:14px' }, 'Nada encontrado nesta lista.')) : sec.remove(); items.forEach(i => sc.append((o.make || card)(i, o))); })
      .catch(e => { if (!o.showError) return sec.remove(); sc.innerHTML = ''; sc.append(el('div', { class: 'empty', style: 'margin:10px 4vw;font-size:14px' }, 'Não consegui carregar agora: ' + (e.message || e) + '  ', el('button', { onclick: run }, 'Tentar de novo'))); });
  };
  // no celular a fileira só busca e desenha quando chega perto da tela
  if (!LEVE) run();
  else setTimeout(() => {
    const raiz = sec.closest('#main'); if (!raiz) return run();
    const io = new IntersectionObserver(v => { if (v.some(x => x.isIntersecting)) { io.disconnect(); run(); } }, { root: raiz, rootMargin: '300px 0px' });
    io.observe(sec);
  });
  return sec;
}
// recomendações: produções indianas e turcas só aparecem para quem já assiste (2 títulos ou mais)
const regiao = l => (/^(hi|ta|te|ml|kn|bn|mr|pa|gu)$/.test(l) ? 'in' : l === 'tr' ? 'tr' : '');
function doMeuGosto(itens) {
  const n = {};
  new Set([...Object.keys(ST.seen), ...ST.list, ...Object.keys(ST.progress)]).forEach(k => { const g = regiao(ST.items[k]?.lang); if (g) n[g] = (n[g] || 0) + 1; });
  return itens.filter(x => { const g = regiao(x.original_language || x.lang); return !g || n[g] >= 2; });
}
const ehRecomendacao = (ep, p) => /^\/(trending|discover)\/|\/(recommendations|similar)$/.test(ep) && !(p?.with_original_language || p?.with_cast || p?.with_crew || p?.with_people);
const list = async (ep, p, type) => { const r = await T(ep, p); if (r.error) throw new Error(r.error); return (ehRecomendacao(ep, p) ? doMeuGosto(r.results || []) : r.results || []).filter(x => x.media_type !== 'person' && (x.poster_path || window.__mock)).map(x => norm(x, type || x.media_type)); };
function stars(value, onChange, cls = '') {
  const fill = el('div', { class: 'fill' }, '★★★★★'), box = el('div', { class: 'stars ' + cls }, '★★★★★', fill);
  const set = v => { fill.style.width = (v / 5 * 100) + '%'; };
  const val = e => { const r = box.getBoundingClientRect(); return Math.max(0.5, Math.ceil(((e.clientX - r.left) / r.width) * 10) / 2); };
  box.addEventListener('mousemove', e => set(val(e))); box.addEventListener('mouseleave', () => set(box._v || 0));
  box.addEventListener('click', e => { box._v = val(e); set(box._v); onChange(box._v); });
  box._v = value || 0; set(box._v); return box;
}

// ---------- ações ----------
function toggleList(it) {
  keep(it); const i = ST.list.indexOf(it.key);
  if (i >= 0) { ST.list.splice(i, 1); toast('Removido da Minha lista'); } else { ST.list.unshift(it.key); toast('Adicionado à Minha lista'); }
  save(); trophyCheck(); if (PAGE === 'list') go('list');
}
function toggleSeen(it) {
  keep(it);
  if (ST.seen[it.key]) removeSeen(it); else { const pr = ST.progress[it.key]; delete ST.progress[it.key]; ST.seen[it.key] = { date: localDate(), manual: true, at: Date.now() }; toast('Marcado como visto ✓', () => { delete ST.seen[it.key]; if (pr) ST.progress[it.key] = pr; save(); refreshBadges(it.key); }); save(); refreshBadges(it.key); trophyCheck(); ensureRating(it, true); }
}
function removeSeen(it, quiet) {
  const prev = ST.seen[it.key], tix = ST.tickets.filter(t => t.key === it.key); if (!prev) return;
  delete ST.seen[it.key]; ST.tickets = ST.tickets.filter(t => t.key !== it.key); save(); refreshBadges(it.key);
  if (PAGE === 'diary') document.querySelectorAll(`.card[data-key="${it.key}"]`).forEach(c => c.remove());
  if (!quiet) toast('Removido dos assistidos', () => { ST.seen[it.key] = prev; ST.tickets.push(...tix); save(); refreshBadges(it.key); if (PAGE === 'diary') pageDiary(); });
}
// uma fileira só: o que está pela metade + o próximo episódio das séries
const chaveTirado = k => `cs:tirado:${PROFILE.id}:${k}`;
const quando = k => Math.max(ST.progress[k]?.at || 0, ST.items[k]?.type === 'tv' || ST.items[k]?.type === 'anime' ? lastEpTs(k) || 0 : 0);
async function juntaCont(cont, series) {
  const vistos = new Set();
  return [...await cont(), ...await series()].filter(i => !vistos.has(i.key) && vistos.add(i.key) && quando(i.key) >= Number(localStorage.getItem(chaveTirado(i.key)) || 0)).sort((a, b) => quando(b.key) - quando(a.key));
}
function tirarDaFileira(it) {
  localStorage.setItem(chaveTirado(it.key), Date.now() + 1);
  const prev = ST.progress[it.key]; delete ST.progress[it.key]; save();
  const volta = () => { if (['home', 'tv', 'movie', 'anime'].includes(PAGE)) go(PAGE); };
  toast('Removido de "Continuar assistindo"', () => { localStorage.removeItem(chaveTirado(it.key)); if (prev) ST.progress[it.key] = prev; save(); volta(); });
  volta();
}
const juntoRow = { make: (i, o) => { const p = ST.progress[i.key]; return p?.d && p.t / p.d > 0.02 && p.t / p.d < 0.93 || i.type === 'movie' ? wideCard(i, o) : wideCard(i, { ...o, ...nextRow }); }, onRemove: tirarDaFileira, removeTitle: 'Remover de Continuar assistindo' };
// ---------- episódio novo: selo na capa das séries e animes que a pessoa está assistindo ----------
const novoInfo = {}, fichasNovas = {};
const temNovo = k => !!novoInfo[k] && !epSeen(k, novoInfo[k].s, novoInfo[k].e);
function selo(card, key) {
  const alvo = card.classList.contains('wcard') ? card.querySelector('.wpic') : card, atual = alvo.querySelector('.cnovo');
  if (!temNovo(key)) return atual?.remove();
  if (!atual) alvo.append(el('div', { class: 'cnovo', title: `Episódio novo: T${novoInfo[key].s} E${novoInfo[key].e}` }, 'NOVO'));
}
const pintaSelos = () => document.querySelectorAll('.card[data-key], .wcard[data-key]').forEach(c => selo(c, c.dataset.key));
async function atualizaNovos() {
  const chaves = [...new Set([...Object.keys(ST.eps), ...Object.keys(ST.progress)])].filter(k => ST.items[k]?.type === 'tv');
  await Promise.all(chaves.map(async k => {
    let f = fichasNovas[k];
    if (!f || Date.now() - f.t > 3600e3) f = fichasNovas[k] = { t: Date.now(), d: T(`/tv/${ST.items[k].id}`).catch(() => null) };
    const u = (await f.d)?.last_episode_to_air; if (!u?.air_date) return;
    const dias = (Date.now() - new Date(u.air_date + 'T00:00:00')) / 864e5;
    if (dias < 0 || dias > 21 || epSeen(k, u.season_number, u.episode_number)) return void delete novoInfo[k];
    novoInfo[k] = { s: u.season_number, e: u.episode_number };
    // a série já em dia volta para "Continuar assistindo" quando sai episódio
    if (!epList(ST.tvinfo[k]?.seasons || []).some(([s, e]) => s === u.season_number && e === u.episode_number)) { await tvInfo(ST.items[k], true); checkSeriesDone(ST.items[k]); }
  }));
  pintaSelos();
}
function removeProgress(it) {
  const prev = ST.progress[it.key]; delete ST.progress[it.key]; save(); document.querySelectorAll(`.card[data-key="${it.key}"] .cprog`).forEach(c => c.remove());
  toast('Removido de "Continuar assistindo"', () => { ST.progress[it.key] = prev; save(); if (['home', 'tv', 'movie'].includes(PAGE)) go(PAGE); }); if (['home', 'tv', 'movie'].includes(PAGE)) go(PAGE);
}
function setCover(it, url) {
  keep(it); if (url) ST.covers[it.key] = url; else delete ST.covers[it.key];
  CAT[it.key] = it; applyCover(it.key); save(); toast(url ? 'Capa atualizada ' : 'Capa original restaurada'); trophyCheck();
}

// ---------- logos de título (como na Netflix) ----------
const LOGO_RANK = l => (l.iso_639_1 === 'pt' ? 0 : l.iso_639_1 === 'en' ? 1 : l.iso_639_1 ? 3 : 2);
async function logoFor(it) {
  if (it.type === 'anime') return '';
  if (it.key in ST.logos) return ST.logos[it.key] ? IMG(ST.logos[it.key], 'w500') : '';
  const r = await T(`/${it.type}/${it.id}/images`, { include_image_language: 'pt,en,null' }); if (r.error) return '';
  const best = (r.logos || []).filter(l => l.file_path.endsWith('.png')).sort((a, b) => LOGO_RANK(a) - LOGO_RANK(b) || b.vote_average - a.vote_average)[0];
  ST.logos[it.key] = best ? best.file_path : ''; save(); return best ? IMG(best.file_path, 'w500') : '';
}
function applyLogo(h, url, title) {
  const img = new Image(); img.alt = title; img.className = 'titlelogo';
  img.onload = () => {
    h.textContent = ''; h.append(img); h.classList.add('haslogo');
    const probe = new Image(); probe.crossOrigin = 'anonymous';   // só mede se o logo é escuro (some no fundo preto)
    probe.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(probe, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data; let sum = 0, w = 0; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; sum += a * (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; w += a; } if (w > 2 && sum / w < 0.3) img.style.filter = 'invert(1) drop-shadow(0 4px 18px #000a)'; } catch {} };
    probe.src = url;
  };
  img.src = url;
}
function titleEl(it, tag = 'h1') { const h = el(tag, {}, it.title); logoFor(it).then(u => u && applyLogo(h, u, it.title)).catch(() => {}); return h; }

// ---------- perfil (Assistidos, Retrospectiva, Troféus) ----------
function profileBar(active) {
  const ts = buildTrophies(), pts = ts.filter(t => t.got).reduce((a, t) => a + TIER[t.tier].pts, 0), lvl = 1 + Math.floor(pts / 300);
  return el('div', { class: 'pbar2' }, el('div', { class: 'pinfo' }, avatarEl(PROFILE, 'sm'), el('div', {}, el('b', {}, PROFILE.name), el('small', {}, `${Object.keys(ST.seen).length} no histórico · nível ${lvl}`))),
    el('div', { class: 'ptabs' }, ...[['diary', 'Assistidos'], ['retro', 'Retrospectiva'], ['trophies', 'Troféus']].map(([k, n]) => el('button', { class: active === k ? 'on' : '', onclick: () => go(k) }, n))),
    el('button', { onclick: () => setTV(!TV) }, TV ? 'Sair do Modo TV' : 'Modo TV'), el('button', { class: 'pgear', title: 'Configurações', onclick: () => settingsModal() }, icon('gear')));
}

// ---------- páginas ----------
let PAGE = 'home', QUERY = '';
const main = $('#main');
// ---------- Em breve: o que ainda vai estrear e onde ----------
let soonSel = 'movie';
const soonCache = {};
const maisDias = n => localDate(new Date(Date.now() + n * 864e5));
const ehAnime = r => r.original_language === 'ja' && (r.genre_ids || r.genres?.map(g => g.id) || []).includes(16);
const STREAMING = /netflix|prime video|amazon|disney|hbo|\bmax\b|apple|paramount|globoplay|hulu|peacock|crunchyroll/i;
const assinatura = d => (d['watch/providers']?.results?.BR?.flatrate || []).slice(0, 2).map(p => p.provider_name).join(', ');
async function acha(tipo, params, paginas = 1) {
  const l = [];
  for (let page = 1; page <= paginas; page++) { const r = await T(`/discover/${tipo}`, { ...params, sort_by: 'popularity.desc', page }); if (r.error) throw new Error(r.error); l.push(...(r.results || [])); }
  return l;
}
async function fichas(tipo, ids) {
  const out = [], l = [...new Set(ids)];
  for (let i = 0; i < l.length; i += 6) out.push(...await Promise.all(l.slice(i, i + 6).map(id => T(`/${tipo}/${id}`, { append_to_response: tipo === 'movie' ? 'release_dates,watch/providers' : 'watch/providers' }).catch(() => null))));
  return out.filter(d => d && !d.error && d.poster_path);
}
function estreiaFilme(d, anime) {
  const hoje = localDate(), datas = pais => (d.release_dates?.results?.find(x => x.iso_3166_1 === pais)?.release_dates || []).filter(x => [2, 3, 4].includes(x.type)).map(x => ({ ...x, dia: x.release_date.slice(0, 10) })).sort((a, b) => a.dia.localeCompare(b.dia));
  let l = datas('BR'), pais = '';
  if (!l.length && anime) { l = datas('JP'); pais = ' no Japão'; }
  if (!l.length || l[0].dia < hoje) return null;   // já saiu (relançamento não conta)
  const x = l[0], onde = x.type === 4 ? `Streaming/digital: ${assinatura(d) || x.note || 'plataforma a confirmar'}` : 'Nos cinemas';
  return { it: norm(d, 'movie'), dia: x.dia, onde: onde + pais };
}
function estreiaSerie(d, anime) {
  const hoje = localDate(), t = (d.seasons || []).filter(s => s.season_number > 0 && s.air_date >= hoje).sort((a, b) => a.air_date.localeCompare(b.air_date))[0];
  const dia = t?.air_date || (d.first_air_date >= hoje ? d.first_air_date : ''); if (!dia) return null;
  const rede = (d.networks || []).slice(0, 2).map(n => n.name).join(', '), sub = assinatura(d);
  const onde = sub ? `Streaming: ${sub}` : !rede ? 'Onde: a confirmar' : STREAMING.test(rede) ? `Streaming: ${rede}` : anime ? `TV no Japão: ${rede}` : `TV: ${rede}`;
  return { it: norm(d, 'tv'), dia, onde, tag: t?.season_number > 1 ? `Temporada ${t.season_number}` : 'Estreia' };
}
async function emBreve(kind) {
  const c = soonCache[kind]; if (c && Date.now() - c.t < 6 * 3600e3) return c.l;
  const hoje = localDate(), anime = kind === 'anime', ja = anime ? { with_genres: 16, with_original_language: 'ja' } : {};
  let l = [];
  if (kind !== 'tv') {
    const base = anime ? { ...ja, 'primary_release_date.gte': hoje, 'primary_release_date.lte': maisDias(270) } : { region: 'BR', 'release_date.gte': hoje, 'release_date.lte': maisDias(180), with_release_type: '2|3|4' };
    const achados = (await acha('movie', base, anime ? 1 : 2)).filter(r => anime || !ehAnime(r));
    l.push(...(await fichas('movie', achados.map(r => r.id))).map(d => estreiaFilme(d, anime)));
  }
  if (kind !== 'movie') {
    const extra = anime ? ja : { without_genres: '10763,10764,10767' };
    const novas = await acha('tv', { ...extra, 'first_air_date.gte': hoje, 'first_air_date.lte': maisDias(180) }, 2);
    const voltando = await acha('tv', { ...extra, 'air_date.gte': hoje, 'air_date.lte': maisDias(90), 'first_air_date.lte': hoje }, 3);
    // séries da pessoa: nova temporada aparece mesmo que não seja das mais populares
    const minhas = [...new Set([...ST.list, ...Object.keys(ST.eps)])].map(k => ST.items[k]).filter(i => i?.type === 'tv').map(i => i.id);
    const ids = [...novas, ...voltando].filter(r => anime || !ehAnime(r)).map(r => r.id);
    l.push(...(await fichas('tv', [...minhas, ...ids])).filter(d => ehAnime(d) === anime).map(d => estreiaSerie(d, anime)));
  }
  l = l.filter(Boolean).sort((a, b) => a.dia.localeCompare(b.dia));
  soonCache[kind] = { t: Date.now(), l }; return l;
}
function pageSoon() {
  const kind = soonSel, corpo = el('div', {}, el('div', { class: 'empty' }, 'Carregando estreias…'));
  const chips = el('div', { class: 'soonbar' }, ...[['movie', 'Filmes'], ['tv', 'Séries'], ['anime', 'Animes']].map(([id, nome]) => el('button', { class: id === kind ? 'on' : '', onclick: () => { soonSel = id; go('soon'); } }, nome)));
  main.append(el('div', { class: 'page soon' }, el('h1', {}, 'Em breve'), chips, corpo));
  emBreve(kind).then(l => {
    if (!corpo.isConnected) return;
    corpo.innerHTML = ''; if (!l.length) return corpo.append(el('div', { class: 'empty' }, 'Nenhuma estreia anunciada por enquanto.'));
    let mes = '', grade;
    l.forEach(x => {
      const data = new Date(x.dia + 'T12:00:00'), m = data.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      if (m !== mes) { mes = m; grade = el('div', { class: 'soongrid' }); corpo.append(el('h2', {}, m[0].toUpperCase() + m.slice(1)), grade); }
      remember(x.it);
      const p = el('div', { class: 'poster' }); paint(p, x.it);
      grade.append(el('button', { class: 'soonitem', onclick: () => openDetails(x.it) }, p,
        el('span', { class: 'soondata' }, data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + (x.tag ? ` · ${x.tag}` : '')),
        el('b', {}, x.it.title), el('small', {}, x.onde)));
    });
  }).catch(() => { if (corpo.isConnected) corpo.replaceChildren(el('div', { class: 'empty' }, 'Não consegui carregar as estreias. Abra a aba de novo para tentar.')); });
}

function go(page, q) {
  PAGE = page; QUERY = q || ''; main.scrollTop = 0; document.getElementById('selbar')?.remove();
  const tabKey = page === 'night' ? 'list' : page;
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.page === tabKey)); $('#gear').classList.toggle('on', ['diary', 'retro', 'trophies'].includes(page));
  main.innerHTML = '';
  atualizaNovos().catch(() => {});
  ({ live: pageAoVivo, soon: pageSoon, anime: pageAnime, night: pageNight, retro: pageRetro, trophies: pageTrophies, home: () => pageHome('all'), tv: () => pageHome('tv'), movie: () => pageHome('movie'), list: pageList, diary: pageDiary, search: pageSearch, ai: pageAI }[page])();
}
async function loadHero(kind, host) {
  const ep = kind === 'tv' ? '/trending/tv/day' : kind === 'movie' ? '/trending/movie/day' : '/trending/all/day';
  let items = []; try { items = await list(ep); } catch { return host.remove(); }
  const pool = items.filter(i => i.backdrop); const pickFrom = pool.length ? pool : items; if (!pickFrom.length) return host.remove();
  const it = remember(pickFrom[Math.floor(Math.random() * Math.min(6, pickFrom.length))]);
  host.append(el('div', { class: 'bg', style: bgStyle(it.backdrop) }), el('div', { class: 'info' },
    titleEl(it),
    el('div', { class: 'meta' }, el('span', { class: 'nota' }, '★ ' + it.vote.toFixed(1)), it.year ? el('span', {}, it.year) : null, el('span', { class: 'tag' }, it.type === 'tv' ? 'SÉRIE' : 'FILME')),
    el('p', {}, it.overview),
    el('div', { class: 'acts' }, el('button', { class: 'btn white', onclick: () => (it.type === 'tv' ? openDetails(it) : play(it)) }, '▶  Assistir'), el('button', { class: 'btn ghost', onclick: () => openDetails(it) }, 'ⓘ  Mais informações'))));
}
const MG = [['Ação', 28], ['Comédia', 35], ['Terror', 27], ['Ficção científica', 878], ['Drama', 18], ['Animação', 16], ['Suspense', 53], ['Romance', 10749], ['Documentário', 99]];
const TG = [['Drama', 18], ['Comédia', 35], ['Crime', 80], ['Animação', 16], ['Ficção e fantasia', 10765], ['Documentário', 99]];
const genreRows = (arr, type) => arr.map(([n, id]) => row(n, () => list(`/discover/${type}`, { with_genres: id, sort_by: 'popularity.desc', 'vote_count.gte': 300 }, type)));
// ---------- filtro por categoria em Filmes e Séries ----------
const CATS = {
  get movie() { return GEN; },   // GEN é declarado mais abaixo no arquivo
  tv: [['Ação e aventura', 10759], ['Animação', 16], ['Comédia', 35], ['Crime', 80], ['Documentário', 99], ['Drama', 18], ['Família', 10751], ['Infantil', 10762], ['Mistério', 9648], ['Ficção e fantasia', 10765], ['Guerra e política', 10768], ['Faroeste', 37], ['Reality', 10764]],
  anime: [['Ação', 'genre:Action'], ['Aventura', 'genre:Adventure'], ['Comédia', 'genre:Comedy'], ['Drama', 'genre:Drama'], ['Romance', 'genre:Romance'], ['Fantasia', 'genre:Fantasy'], ['Isekai', 'tag:Isekai'], ['Shounen', 'tag:Shounen'], ['Seinen', 'tag:Seinen'], ['Terror', 'genre:Horror'], ['Suspense', 'genre:Thriller'], ['Mistério', 'genre:Mystery'], ['Psicológico', 'genre:Psychological'], ['Ficção científica', 'genre:Sci-Fi'], ['Mecha', 'genre:Mecha'], ['Esportes', 'genre:Sports'], ['Sobrenatural', 'genre:Supernatural'], ['Cotidiano', 'genre:Slice of Life']],
};
const catSel = { movie: 0, tv: 0, anime: 0 };
function barraCats(kind) {
  const chip = (nome, id) => el('button', { class: catSel[kind] === id ? 'on' : '', onclick: () => { catSel[kind] = id; go(kind); } }, nome);
  const atual = CATS[kind].find(c => c[1] === catSel[kind])?.[0];
  const bar = el('div', { class: 'catbar' },
    el('button', { class: 'catbtn' + (atual ? ' on' : ''), onclick: () => bar.classList.toggle('open') }, `☰  Filtrar${atual ? ': ' + atual : ''}  ▾`),
    el('div', { class: 'catlist' }, chip('Tudo', 0), ...CATS[kind].map(([n, id]) => chip(n, id))));
  return bar;
}
function paginaCategoria(kind) {
  const [nome, id] = CATS[kind].find(c => c[1] === catSel[kind]);
  const g = el('div', { class: 'grid' }), vistos = new Set();
  let pagina = 1;
  const mais = el('button', { class: 'btn ghost', style: 'display:block;margin:24px auto', onclick: () => carrega() }, 'Carregar mais');
  const busca = async () => {
    if (kind !== 'anime') return list(`/discover/${kind}`, { with_genres: id, sort_by: 'popularity.desc', 'vote_count.gte': 100, page: pagina }, kind);
    const r = await API.animeList(`cat:${id}:${pagina}`); if (r.error) throw new Error(r.error);
    return mapAll(r.data.map(x => ({ ...x, src: r.source })));
  };
  const carrega = async () => {
    mais.disabled = true; mais.textContent = 'Carregando…';
    const items = await busca().catch(() => []);
    items.filter(i => !vistos.has(i.key) && vistos.add(i.key)).forEach(i => g.append(card(i, {})));
    pagina++; mais.disabled = false; mais.textContent = items.length ? 'Carregar mais' : 'Tentar de novo';
  };
  main.append(el('div', { class: 'page fade' }, barraCats(kind), el('h1', {}, `${{ tv: 'Séries', movie: 'Filmes', anime: 'Animes' }[kind]} · ${nome}`), g, mais));
  carrega();
}
function pageHome(kind) {
  if (kind !== 'all' && catSel[kind]) return paginaCategoria(kind);
  const hero = el('div', { class: 'hero' }), rows = el('div', { class: 'rows' });
  main.append(hero, rows); loadHero(kind, hero);
  if (kind !== 'all') main.append(barraCats(kind));
  if (kind === 'all') main.append(el('button', { class: 'aibar', onclick: () => $('#sbtn').click() }, el('span', {}, '✦  Digite um nome ou descreva o que quer assistir'), el('b', {}, 'Buscar')));
  queueMicrotask(() => { if (kind !== 'tv') { drawHomeSagas(); loadSagas(); } });
  const sagas = kind === 'tv' ? null : el('section', { class: 'row', id: 'homesagas' });
  const cont = () => fromLib(Object.entries(ST.progress).filter(([, p]) => p.d && p.t / p.d > 0.02 && p.t / p.d < 0.93).sort((a, b) => b[1].at - a[1].at).map(([k]) => k)).filter(i => kind === 'all' || i.type === kind);
  if (kind === 'all') rows.append(row('Continuar assistindo', () => juntaCont(cont, contSeries), juntoRow), top10Row(), row('Minha lista', () => fromLib(ST.list).slice(0, 60)), sagas);
  const last = Object.entries(ST.seen).filter(([k]) => ST.items[k]?.type === 'movie').sort((a, b) => (b[1].date || '').localeCompare(a[1].date || ''))[0];
  if (kind === 'all') {
    rows.append(row('Em alta esta semana', () => list('/trending/all/week')), ...calendario(), eraRow(), ...temas(3));
    if (last) rows.append(row('Porque você assistiu ' + ST.items[last[0]].title, () => list(`/movie/${ST.items[last[0]].id}/recommendations`, {}, 'movie')));
    rows.append(row('Filmes populares', () => list('/movie/popular', {}, 'movie')), row('Séries populares', () => list('/tv/popular', {}, 'tv')), row('Mais bem avaliados', () => list('/movie/top_rated', {}, 'movie')));
    rows.append(row('Assistidos recentemente', () => fromLib(Object.entries(ST.seen).filter(([k]) => ST.items[k]).sort((a, b) => (b[1].date || '').localeCompare(a[1].date || '')).slice(0, 40).map(([k]) => k))));
  } else if (kind === 'movie') {
    rows.append(row('Continuar assistindo', cont, { make: wideCard, onRemove: removeProgress, removeTitle: 'Remover de Continuar assistindo' }), sagas, row('Populares agora', () => list('/movie/popular', {}, 'movie')), eraRow(), ...temas(3), row('Em cartaz', () => list('/movie/now_playing', {}, 'movie')), row('Mais bem avaliados', () => list('/movie/top_rated', {}, 'movie')), ...genreRows(MG, 'movie'));
  } else {
    rows.append(row('Continuar assistindo', () => juntaCont(cont, contSeries), juntoRow), row('Séries populares', () => list('/tv/popular', {}, 'tv')), row('No ar', () => list('/tv/on_the_air', {}, 'tv')), row('Mais bem avaliadas', () => list('/tv/top_rated', {}, 'tv')), ...genreRows(TG, 'tv'));
  }
}
// ---------- vitrine: de volta para os anos 90 e 2000 ----------
function eraRow() {
  const page = 1 + Math.floor(Math.random() * 3);
  const sec = row('De volta para os anos 90 e 2000', () => list('/discover/movie', { 'primary_release_date.gte': '1990-01-01', 'primary_release_date.lte': '2009-12-31', sort_by: 'popularity.desc', 'vote_count.gte': 1500, page }, 'movie'));
  sec.classList.add('era');
  const h = sec.querySelector('h2'); h.setAttribute('aria-label', 'De volta para os anos 90 e 2000');
  h.innerHTML = '<span class="eralogo">DE VOLT<svg viewBox="0 0 34 24" aria-hidden="true"><path d="M17 1 1 12l16 11zM33 1 17 12l16 11z" fill="currentColor"/></svg> PARA</span><span class="erasub">os anos 90 e 2000</span>';
  return sec;
}

// ---------- listas temáticas (mesmo estilo de logo dos anos 90 e 2000) ----------
// [1ª parte, símbolo, 2ª parte, frase, degradê, cor do símbolo, filtro do TMDB]
const TEMAS = [
  ['PRESOS', 'M5 1h24v3l-9 8 9 8v3H5v-3l9-8-9-8z', 'NO TEMPO', 'viagens, loops e paradoxos', '#7dd3fc,#818cf8,#c084fc', '#818cf8', { with_keywords: 4379 }],
  ['O GRANDE', 'M8 2h18l7 8-16 13L1 10z', 'GOLPE', 'um plano perfeito. quase.', '#fde68a,#facc15,#34d399', '#facc15', { with_keywords: 10051 }],
  ['ACONTECEU', 'M17 1l5 7 8 1-5 6 1 8-9-3-9 3 1-8-5-6 8-1z', 'DE VERDADE', 'histórias reais que parecem mentira', '#fef3c7,#fbbf24,#f97316', '#fbbf24', { with_keywords: 9672 }],
  ['DEPOIS', 'M17 0a12 12 0 1 1-.1 0zM17 3v9l-8 5 2 3 6-4 6 4 2-3-8-5z', 'DO FIM', 'sobreviver é só o começo', '#fdba74,#f97316,#ef4444', '#f97316', { with_keywords: 4458 }],
  ['CORRA', 'M17 1c7 0 12 4 12 10 0 3-2 5-4 6v6H9v-6c-2-1-4-3-4-6C5 5 10 1 17 1zM12 9a3 3 0 1 0 .1 0zm10 0a3 3 0 1 0 .1 0z', 'ELES VÊM AÍ', 'zumbis para todos os gostos', '#bef264,#4ade80,#22d3ee', '#84cc16', { with_keywords: 12377 }],
  ['ACERTO', 'M32 1 12 17l-3-3-3 3 2 2-6 4 2 1 5-2 3-3 3 1 2-3-2-2z', 'DE CONTAS', 'a vingança vem a cavalo', '#fecaca,#f87171,#fb923c', '#f87171', { with_keywords: 9748 }],
  ['PÉ NA', 'M11 2h12l10 21H1zM16 4v5h2V4zm0 8v5h2v-5zm0 8v3h2v-3z', 'ESTRADA', 'viagens que mudam tudo', '#93c5fd,#fcd34d,#fb923c', '#fcd34d', { with_keywords: 7312 }],
  ['SINAL', 'M17 1c6 0 8 5 8 11l4 6H5l4-6C9 6 11 1 17 1zm-4 19h8c-1 4-7 4-8 0z', 'DO RECREIO', 'dramas e confusões de colégio', '#f9a8d4,#f472b6,#a78bfa', '#f472b6', { with_keywords: 6270 }],
  ['SUSPENSE', 'M1 12Q17-6 33 12 17 30 1 12zm16-6a6 6 0 1 0 .1 0z', 'COREANO', 'reviravoltas sem piedade', '#f9a8d4,#f43f5e,#a78bfa', '#f43f5e', { with_original_language: 'ko', with_genres: 53 }],
  ['TARDES', 'M31 2C13 1 3 8 5 19l-3 4h4l2-3c13 3 22-4 23-18zM10 17c4-6 9-9 15-11-5 4-9 7-12 12z', 'NO GHIBLI', 'para assistir de coração leve', '#86efac,#5eead4,#7dd3fc', '#5eead4', { with_companies: 10342 }],
  ['JOIAS', 'M9 2h16l8 7-16 14L1 9z', 'ESCONDIDAS', 'muito bons e pouco comentados', '#a5f3fc,#c4b5fd,#f0abfc', '#c4b5fd', { 'vote_average.gte': 7.4, 'vote_count.gte': 300, 'vote_count.lte': 1500 }],
  ['SÓ OS', 'M20 0 6 14h9l-2 10 15-15h-9z', 'CURTINHOS', 'menos de 1h35, sem enrolação', '#99f6e4,#2dd4bf,#fde047', '#fde047', { 'with_runtime.lte': 95, 'with_runtime.gte': 70, 'vote_count.gte': 1000 }],
  ['ANTES', 'M17 0a12 12 0 1 1-.1 0zM17 3a3 3 0 1 0 .1 0zm0 12a3 3 0 1 0 .1 0zM11 9a3 3 0 1 0 .1 0zm12 0a3 3 0 1 0 .1 0z', 'DA COR', 'clássicos até 1965', '#f5f5f4,#a8a29e,#e7e5e4', '#d6d3d1', { 'primary_release_date.lte': '1965-12-31', 'vote_count.gte': 800, sort_by: 'vote_average.desc' }],
  ['FEITO', 'M17 1 33 12 17 23 1 12zm0 6a5 5 0 1 0 .1 0z', 'NO BRASIL', 'o melhor do nosso cinema', '#4ade80,#facc15,#60a5fa', '#facc15', { with_original_language: 'pt', with_origin_country: 'BR', 'vote_count.gte': 100 }],
];
const embaralha = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
// ---------- calendário temático: a lista muda sozinha conforme a data do aparelho ----------
// o código da palavra-chave é perguntado ao TMDB na hora, pelo nome em inglês
async function porPalavra(nomes) {
  const ids = [];
  for (const n of nomes) {
    const r = await T('/search/keyword', { query: n });
    const k = (r.results || []).find(x => x.name.toLowerCase() === n);
    if (k) ids.push(k.id);
  }
  return ids.length ? { with_keywords: ids.join('|') } : null;
}
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((8 * b + 13) / 25) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return new Date(ano, Math.floor(n / 31) - 1, (n % 31) + 1);
}
const CORACAO = 'M17 23 3 11C-1 7 2 1 8 1c4 0 7 2 9 5 2-3 5-5 9-5 6 0 9 6 5 10z', ESTRELA = 'M17 1l5 7 8 1-5 6 1 8-9-3-9 3 1-8-5-6 8-1z';
function datasDe(hoje) {
  const ano = hoje.getFullYear(), mes = hoje.getMonth() + 1, dia = hoje.getDate(), md = mes * 100 + dia;
  const faltam = d => Math.round((d - new Date(ano, mes - 1, dia)) / 864e5);   // dias até a data
  const domingo2 = m => new Date(ano, m - 1, 8 + (7 - new Date(ano, m - 1, 1).getDay()) % 7);   // 2º domingo do mês
  const semana = d => faltam(d) >= 0 && faltam(d) <= 7, p = faltam(pascoa(ano));
  if (dia === 13 && hoje.getDay() === 5) return ['SEXTA', ESTRELA, 'TREZE', 'não olhe para trás', '#fecaca,#ef4444,#7f1d1d', '#ef4444', ['slasher']];
  if (md >= 1226 || md <= 106) return ['FELIZ', ESTRELA, 'ANO NOVO', 'viradas, recomeços e festas', '#fef3c7,#fbbf24,#c084fc', '#fbbf24', ['new year\'s eve', 'new year']];
  if (p >= 47 && p <= 52) return ['É', ESTRELA, 'CARNAVAL', 'música do começo ao fim', '#f472b6,#facc15,#22d3ee', '#facc15', { with_genres: 10402 }];
  if (p >= 0 && p <= 7) return ['FELIZ', ESTRELA, 'PÁSCOA', 'para ver com a família', '#fde68a,#f9a8d4,#a7f3d0', '#f9a8d4', ['easter']];
  if (semana(domingo2(5))) return ['COISA', CORACAO, 'DE MÃE', 'para ver com ela', '#fbcfe8,#f472b6,#c084fc', '#f472b6', ['mother daughter relationship', 'mother son relationship']];
  if (md >= 605 && md <= 612) return ['DIA DOS', CORACAO, 'NAMORADOS', 'para ver a dois', '#fecdd3,#fb7185,#f43f5e', '#fb7185', { with_genres: 10749 }];
  if (semana(domingo2(8))) return ['COISA', ESTRELA, 'DE PAI', 'para ver com ele', '#bfdbfe,#60a5fa,#34d399', '#60a5fa', ['father son relationship', 'father daughter relationship']];
  if (md >= 1005 && md <= 1012) return ['DIA DAS', ESTRELA, 'CRIANÇAS', 'animações para todas as idades', '#fde047,#fb923c,#38bdf8', '#fde047', { with_genres: '16,10751' }];
  if (md >= 1018 && md <= 1031) return ['NOITE DE', ESTRELA, 'HALLOWEEN', 'apague as luzes', '#fdba74,#f97316,#a855f7', '#f97316', ['halloween']];
  if (mes === 12) return ['ENFIM', ESTRELA, 'NATAL', 'clima de fim de ano', '#fecaca,#f87171,#4ade80', '#4ade80', ['christmas']];
  return null;   // sem data especial: a lista não aparece
}
function calendario() {
  const d = datasDe(new Date()); if (!d) return [];
  const alvo = d[6];
  return [temaRow(d, async () => {
    const filtro = Array.isArray(alvo) ? await porPalavra(alvo) : alvo;
    return filtro ? embaralha(await list('/discover/movie', { sort_by: 'popularity.desc', 'vote_count.gte': 100, ...filtro }, 'movie')) : [];
  })];
}
function temaRow([a, desenho, b, frase, grad, cor], carrega) {
    const nome = `${a} ${b}`;
    const sec = row(nome, carrega);
    sec.classList.add('era');
    const h = sec.querySelector('h2'), pinta = `style="background-image:linear-gradient(90deg,${grad})"`;
    h.setAttribute('aria-label', nome);
    h.innerHTML = `<span class="temalogo"><span class="eralogo" ${pinta}>${a}</span><svg viewBox="0 0 34 24" aria-hidden="true" style="color:${cor}"><path d="${desenho}" fill="currentColor" fill-rule="evenodd"/></svg><span class="eralogo" ${pinta}>${b}</span></span><span class="erasub">${frase}</span>`;
    return sec;
}
function temas() {
  return embaralha(TEMAS).map(t => temaRow(t, async () => embaralha(await list('/discover/movie', { sort_by: 'popularity.desc', ...t[6] }, 'movie'))));
}

// ---------- sagas na home ----------
const sagaPk = p => p.key || 'm:' + p.id;
const mySagas = () => Object.entries(ST.sagas).filter(([k, sg]) => !k.startsWith('__') && sg.parts?.length >= 2).map(([k, sg]) => {
  const seen = sg.parts.filter(p => ST.seen[sagaPk(p)]).length, i = sg.parts.findIndex(p => !ST.seen[sagaPk(p)]);
  return { k, sg, seen, total: sg.parts.length, i, next: sg.parts[i] };
});
function sagaHomeTile(x) {
  const film = x.next || x.sg.parts[0];
  return el('button', { class: 'hsaga' + (x.next ? '' : ' done'), onclick: () => openSaga(x.k) },
    el('span', { class: 'hsposter', style: film.poster ? `background-image:url(${IMG(film.poster, 'w342')})` : '' }),
    el('span', { class: 'hsinfo' }, el('b', {}, x.sg.name.replace(/\s*:\s*$/, '')),
      el('span', { class: 'hsnext' }, x.next ? `${x.seen ? 'Próximo' : 'Comece por'}: ${film.title}${film.year ? ` (${film.year})` : ''}` : 'Saga completa!'),
      el('span', { class: 'hssteps' }, x.sg.parts.map(p => el('i', { class: ST.seen[sagaPk(p)] ? 'on' : p === x.next ? 'now' : '' }))),
      el('small', {}, x.next ? `Filme ${x.i + 1} de ${x.total} · ${x.total - x.seen === 1 ? 'falta 1 para o troféu' : `faltam ${x.total - x.seen} para o troféu`}` : `${x.total} de ${x.total} assistidos`)));
}
function drawHomeSagas() {
  const box = document.getElementById('homesagas'); if (!box) return;
  const all = mySagas();
  const going = all.filter(x => x.seen && x.next).sort((a, b) => (a.total - a.seen) - (b.total - b.seen));
  const done = all.filter(x => !x.next);
  const show = going.length || done.length ? [...going, ...done] : all.slice(0, 10);
  box.innerHTML = ''; if (!show.length) return;
  box.append(el('div', { class: 'hshead' }, el('h2', {}, going.length ? 'Continue suas sagas' : done.length ? 'Suas sagas completas' : 'Sagas para começar'),
    el('button', { onclick: () => { go('trophies'); main.innerHTML = ''; pageTrophies('saga'); } }, 'Ver todas as sagas')),
    el('div', { class: 'hsrow' }, show.map(sagaHomeTile)));
}

function gridPage(title, sub, items, extra, co) {
  const pg = el('div', { class: 'page fade' }, el('h1', {}, title), el('div', { class: 'sub' }, sub), extra || null);
  if (!items.length) pg.append(el('div', { class: 'empty' }, 'Nada por aqui ainda.')); else { const g = el('div', { class: 'grid' }); items.forEach(i => g.append(card(i, co || {}))); pg.append(g); }
  main.append(pg); return pg;
}
// ---------- listas próprias ----------
let LISTA = null;
function novaLista(pronto) {
  const inp = el('input', { placeholder: 'Nova lista (ex.: Ver com namorado)', maxlength: '40', style: 'padding:6px 12px;border-radius:20px;min-width:240px', onkeydown: e => { e.stopPropagation(); if (e.key === 'Enter') criar(); } });
  const criar = () => {
    const nome = inp.value.trim(); if (!nome) return inp.focus();
    let l = ST.listas.find(x => x.nome.toLowerCase() === nome.toLowerCase());
    if (!l) { l = { id: Date.now().toString(36), nome, keys: [] }; ST.listas.push(l); save(); }
    inp.value = ''; pronto(l);
  };
  return el('span', { style: 'display:inline-flex;gap:6px' }, inp, el('button', { onclick: criar }, 'Criar'));
}
function seletorListas(it) {
  const box = el('div', { class: 'chips' });
  const muda = () => { save(); draw(); if (PAGE === 'list') go('list'); };
  const draw = () => {
    box.innerHTML = '';
    ST.listas.forEach(l => { const on = l.keys.includes(it.key); box.append(el('button', { class: on ? 'on' : '', onclick: () => { keep(it); l.keys = on ? l.keys.filter(k => k !== it.key) : [it.key, ...l.keys]; muda(); } }, (on ? '✓ ' : '＋ ') + l.nome)); });
    box.append(novaLista(l => { keep(it); if (!l.keys.includes(it.key)) l.keys.unshift(it.key); muda(); }));
  };
  draw(); return box;
}
function pageList() {
  const l = ST.listas.find(x => x.id === LISTA), abre = id => { LISTA = id; go('list'); };
  const abas = el('div', { class: 'chips', style: 'padding:0 4vw' },
    el('button', { class: l ? '' : 'on', onclick: () => abre(null) }, `Minha lista (${ST.list.length})`),
    ...ST.listas.map(x => el('button', { class: x === l ? 'on' : '', onclick: () => abre(x.id) }, `${x.nome} (${x.keys.length})`)),
    novaLista(n => abre(n.id)));
  if (!l) return gridPage('Minha lista', `${ST.list.length} títulos para ver depois`, fromLib(ST.list), el('div', {}, abas, el('div', { class: 'tabsub' }, el('button', { class: 'btn red', onclick: () => go('night') }, 'Noite de Cinema — sortear um filme'))), { onRemove: it => { toggleList(it); }, removeTitle: 'Tirar da lista' });
  const nome = el('input', { value: l.nome, maxlength: '40', style: 'padding:8px 12px;border-radius:8px', onkeydown: e => { e.stopPropagation(); if (e.key === 'Enter') renomeia(); } });
  const renomeia = () => { const n = nome.value.trim(); if (n) { l.nome = n; save(); go('list'); } };
  let certeza = false;
  const apagar = el('button', { class: 'btn ghost', onclick: () => { if (!certeza) { certeza = true; apagar.textContent = 'Toque de novo para excluir'; return; } ST.listas = ST.listas.filter(x => x !== l); save(); abre(null); } }, 'Excluir lista');
  return gridPage(l.nome, l.keys.length ? `${l.keys.length} títulos` : 'Abra um filme ou série e toque em “＋ Outras listas”', fromLib(l.keys),
    el('div', {}, abas, el('div', { class: 'tabsub' }, nome, el('button', { class: 'btn ghost', onclick: renomeia }, 'Renomear'), apagar)),
    { onRemove: it => { l.keys = l.keys.filter(k => k !== it.key); save(); go('list'); }, removeTitle: 'Tirar desta lista' });
}
// ---------- busca única: nome mostra o título e parecidos; pedido descrito vai para a IA ----------
const limpa = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function ehNome(q, x) {
  const a = limpa(q), palavras = a.split(' ').length;
  const pedido = /^(filmes?|series?|animes?|algo|quero|queria|me |um |uma |sugest|recomend|parecid|tipo )/.test(a) || palavras > 6;
  return [x.title, x.name, x.original_title, x.original_name].map(limpa).some(t => t && (t === a || (!pedido && a.length > 2 && (' ' + t).includes(' ' + a))));
}
let esperaIA;
async function pedirIA(q) {
  clearTimeout(esperaIA); AI.q = q;
  if (AI.busy) { AI.outra = true; return go('ai'); }
  AI.found = []; AI.msg = ''; go('ai');
  if (await API.aiHasKey()) aiAsk();
}
// atores e diretores: aceita só o sobrenome e nomes com erro de digitação
function distancia(a, b) {   // letras trocadas de lugar contam como um erro só
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const votos = p => (p.known_for || []).reduce((s, k) => s + (k.vote_count || 0), 0);
function filtraPessoas(q, lista, comErro) {
  const a = limpa(q), ps = a.split(' ');
  const bate = (w, n) => n.startsWith(w) || (comErro && w.length > 4 && distancia(w, n) <= (w.length > 7 ? 2 : 1));
  const vistos = new Set();
  const l = lista.filter(p => !vistos.has(p.id) && vistos.add(p.id) && p.profile_path && (p.known_for_department === 'Acting' || p.known_for_department === 'Directing')
    && ps.every(w => limpa(p.name).split(' ').some(n => bate(w, n))));
  l.sort((x, y) => (limpa(y.name) === a) - (limpa(x.name) === a) || votos(y) - votos(x));
  const topo = Math.max(0, ...l.map(votos));
  return l.filter(p => limpa(p.name) === a || votos(p) >= topo * 0.05).slice(0, 6);   // tira os desconhecidos de mesmo sobrenome
}
async function achaPessoas(q, temTitulo) {
  const a = limpa(q), ps = a.split(' ');
  if (a.length < 3 || ps.length > 4) return [];
  const busca = async (t, page = 1) => (await T('/search/person', { query: t, page }).catch(() => ({}))).results || [];
  const direto = filtraPessoas(q, await busca(q), false);
  if (direto.length || temTitulo) return direto;
  // nada com o texto exato: procura por partes do nome e compara as parecidas
  const partes = [...new Set(ps.filter(w => w.length > 2).flatMap(w => [w, w.slice(0, 5), w.slice(0, 4)]))];
  const achados = await Promise.all(partes.flatMap(t => [busca(t, 1), busca(t, 2)]));
  return filtraPessoas(q, achados.flat(), true);
}
function fileiraPessoas(lista) {
  const cargo = p => p.known_for_department === 'Directing' ? (p.gender === 1 ? 'Diretora' : 'Diretor') : (p.gender === 1 ? 'Atriz' : 'Ator');
  return el('div', { class: 'pessoas' }, lista.map(p => el('button', { class: 'pessoa', title: 'Ver os filmes de ' + p.name, onclick: () => openPerson(p.id, p.name, null, p.known_for_department === 'Directing' ? 'dir' : 'act') },
    el('img', { src: IMG(p.profile_path, 'w185'), alt: '' }), el('b', {}, p.name), el('small', {}, cargo(p)))));
}
function pageSearch() {
  clearTimeout(esperaIA);
  const q = QUERY, pg = gridPage('Resultados para "' + q + '"', 'Filmes, séries, animes e pessoas', []); pg.querySelector('.empty')?.remove();
  const atual = () => pg.isConnected && PAGE === 'search' && QUERY === q;
  const botaoIA = () => el('div', { style: 'text-align:center;padding:24px' }, el('button', { class: 'btn ghost', onclick: () => pedirIA(q) }, '✦  Pedir à IA com esse texto'));
  T('/search/multi', { query: q }).then(async r => {
    if (!atual()) return;
    if (r.error) return pg.append(el('div', { class: 'empty' }, 'Não consegui buscar agora (' + r.error + ').'), botaoIA());
    const achados = (r.results || []).filter(x => x.media_type !== 'person'), nomes = achados.filter(x => ehNome(q, x));
    const temTitulo = nomes.some(x => [x.title, x.name, x.original_title, x.original_name].some(t => limpa(t) === limpa(q)));
    const pessoas = await achaPessoas(q, temTitulo);
    if (!atual()) return;
    if (pessoas.length) pg.append(fileiraPessoas(pessoas));
    if (!nomes.length && pessoas.length) return pg.append(botaoIA());
    if (!nomes.length) {   // não é nome de título (ou está escrito errado): a IA resolve
      pg.append(el('div', { class: 'empty' }, 'Procurando com a IA…'), botaoIA());
      esperaIA = setTimeout(() => atual() && pedirIA(q), 1800);   // espera a pessoa terminar de digitar
      return;
    }
    const exato = x => [x.title, x.name, x.original_title, x.original_name].some(t => limpa(t) === limpa(q));
    nomes.sort((a, b) => exato(b) - exato(a) || (b.popularity || 0) - (a.popularity || 0));
    const grade = itens => { const g = el('div', { class: 'grid' }); itens.forEach(i => g.append(card(i))); return g; };
    pg.append(grade(nomes.map(x => norm(x, x.media_type))));
    if (pessoas.length && !temTitulo) return pg.append(botaoIA());
    const base = nomes[0], rec = await T(`/${base.media_type}/${base.id}/recommendations`).catch(() => ({}));
    if (!atual()) return;
    const ja = new Set(nomes.map(x => x.id));
    const parecidos = doMeuGosto(rec.results || []).filter(x => !ja.has(x.id) && (x.poster_path || window.__mock)).map(x => norm(x, x.media_type || base.media_type));
    if (parecidos.length) pg.append(el('h1', {}, 'Parecidos com ' + (base.title || base.name)), grade(parecidos));
    pg.append(botaoIA());
  });
}
// ---------- aba IA ----------
const AI = { q: '', found: [], busy: false, msg: '', onlyNew: false };   // fica na memória ao trocar de aba
const AI_IDEAS = ['Ficção científica com futuro distópico', 'Suspense com final que vira tudo de cabeça para baixo', 'Algo leve para ver a dois', 'Filmes que parecem um sonho', 'Um anime de fantasia com um mundo bem construído'];
async function aiFind(r) {
  const tipo = r.tipo === 'tv' ? 'tv' : 'movie', japones = x => x.original_language === 'ja' && (x.genre_ids || []).includes(16);
  const busca = async (t, ano) => (await T(`/search/${t}`, { query: r.titulo_original, [t === 'tv' ? 'first_air_date_year' : 'year']: ano || '' })).results || [];
  const escolhe = l => (r.anime ? l.find(japones) : l[0]);   // anime: não pegar o live-action de mesmo nome
  let t = tipo, x = escolhe(await busca(t, r.ano)) || escolhe(await busca(t));
  if (!x && r.anime) { t = tipo === 'tv' ? 'movie' : 'tv'; x = escolhe(await busca(t)); }
  return x ? { it: norm(x, t), why: r.motivo || '' } : null;
}
async function aiAsk(more) {
  if (AI.busy || !AI.q.trim()) return;
  AI.busy = true; AI.msg = ''; if (!more) AI.found = [];
  if (PAGE === 'ai') go('ai');
  try {
    const r = await API.aiRecommend({ query: AI.q, avoid: AI.found.map(f => f.it.title) });
    if (r.error) AI.msg = r.error === 'badkey' ? 'O Google recusou a chave. Clique em "Trocar chave" e cole de novo.' : r.error === 'limit' ? 'O limite gratuito foi atingido. Espere um pouco e tente de novo.' : 'A IA não respondeu agora (' + r.error + ').';
    else {
      const have = new Set(AI.found.map(f => f.it.key));
      (await Promise.all(r.items.slice(0, 10).map(aiFind))).forEach(f => { if (f && !have.has(f.it.key)) { have.add(f.it.key); AI.found.push(f); } });
      if (!AI.found.length) AI.msg = 'Não encontrei nada no catálogo. Tente descrever de outro jeito.';
    }
  } catch (e) { AI.msg = 'Algo deu errado (' + e.message + ').'; }
  AI.busy = false; if (PAGE === 'ai') go('ai');
  if (AI.outra) { AI.outra = false; aiAsk(); }   // chegou outro pedido enquanto a IA respondia
}
function aiKeyForm(pg) {
  const inp = el('input', { type: 'password', placeholder: 'cole aqui a chave do Gemini' });
  const ok = async () => { if (inp.value.trim() && await API.aiSetKey(inp.value)) { AI.msg = ''; go('ai'); } };
  inp.onkeydown = e => { if (e.key === 'Enter') ok(); };
  pg.append(el('div', { class: 'aibox' }, el('p', {}, 'Para usar a IA, crie uma chave gratuita em aistudio.google.com/apikey (basta uma conta Google) e cole abaixo. Ela fica salva só neste computador.'),
    el('div', { class: 'airow' }, inp, el('button', { class: 'btn red', onclick: ok }, 'Salvar chave'))));
}
async function pageAI() {
  const pg = el('div', { class: 'page fade' }, el('h1', {}, 'O que você quer assistir?'), el('div', { class: 'sub' }, 'Descreva o tema, o clima ou algo parecido com o que você gostou.'));
  main.append(pg);
  if (!(await API.aiHasKey())) return pg.isConnected && aiKeyForm(pg);
  if (!pg.isConnected) return;
  const inp = el('input', { placeholder: 'ex.: filme de ficção com futuro distópico', maxlength: '500', value: AI.q });
  inp.oninput = () => { AI.q = inp.value; };
  inp.onkeydown = e => { if (e.key === 'Enter' && AI.q.trim()) { QUERY = AI.q.trim(); go('search', QUERY); } };
  const only = el('input', { type: 'checkbox' }); only.checked = AI.onlyNew; only.onchange = () => { AI.onlyNew = only.checked; go('ai'); };
  pg.append(el('div', { class: 'aibox' }, el('div', { class: 'airow' }, inp, el('button', { class: 'btn red', onclick: () => { if (AI.q.trim()) go('search', AI.q.trim()); } }, 'Buscar')),
    el('div', { class: 'aiopts' }, el('label', {}, only, ' Só o que ainda não vi'), el('button', { onclick: async () => { await API.aiSetKey(''); go('ai'); } }, 'Trocar chave'))));
  if (!AI.found.length && !AI.busy) pg.append(el('div', { class: 'tabsub aiideas' }, AI_IDEAS.map(t => el('button', { onclick: () => { AI.q = t; aiAsk(); } }, t))));
  const list = AI.found.filter(f => !AI.onlyNew || !ST.seen[f.it.key]);
  if (list.length) pg.append(el('div', { class: 'grid' }, list.map(f => el('div', { class: 'aiitem' }, card(f.it), el('b', {}, f.it.title + (f.it.year ? ` (${f.it.year})` : '')), el('small', {}, f.why)))));
  else if (AI.found.length) pg.append(el('div', { class: 'empty' }, 'Você já viu todos estes. Peça mais sugestões.'));
  if (AI.busy) pg.append(el('div', { class: 'empty' }, 'Procurando títulos para você…'));
  if (AI.msg) pg.append(el('div', { class: 'empty' }, AI.msg));
  if (AI.found.length && !AI.busy) pg.append(el('div', { style: 'text-align:center;padding:30px' }, el('button', { class: 'btn ghost', onclick: () => aiAsk(true) }, 'Mais 10 sugestões')));
}

function pageDiary(tab = 'films') {
  main.innerHTML = ''; document.getElementById('selbar')?.remove();
  const seenTotal = LBW.length + Object.values(ST.seen).filter(x => !x.lb).length, hrs = Math.round(Object.values(ST.seen).reduce((a, s) => a + (s.runtime || 0), 0) / 60);
  const tabs = el('div', { class: 'tabsub' }, ...[['films', 'Filmes'], ['tickets', 'Ingressos']].map(([k, n]) => el('button', { class: tab === k ? 'on' : '', onclick: () => pageDiary(k) }, n)));
  const pg = el('div', { class: 'page fade' }, profileBar('diary'), el('h1', {}, 'Assistidos'), el('div', { class: 'sub' }, `${seenTotal} filmes no seu diário${hrs ? ` · ${hrs} h registradas aqui no app` : ''} · passe o mouse e clique em ✎ para editar a capa`), tabs);
  main.append(pg);
  if (tab === 'tickets') {
    if (!ST.tickets.length) return pg.append(el('div', { class: 'empty' }, 'Seus ingressos aparecem aqui depois que você terminar um filme.'));
    const g = el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(500px,1fr));gap:34px 20px;padding:10px 4vw' });
    ST.tickets.slice().reverse().forEach(t => g.append(el('div', {}, ticketEl(t), el('div', { style: 'margin-top:10px' }, el('button', { onclick: () => saveTicketPng(t) }, 'Salvar imagem')))));
    return pg.append(g);
  }
  const entries = Object.entries(ST.seen).filter(([k]) => ST.items[k]).sort((a, b) => (b[1].date || '').localeCompare(a[1].date || ''));
  if (!entries.length) return pg.append(el('div', { class: 'empty' }, ST.resolve && Object.keys(ST.resolve).length ? 'Nada ainda.' : 'Importando sua biblioteca do Letterboxd...'));
  let selecting = false; const sel = new Set(); let bar = null;
  const selBtn = el('button', { onclick: () => { selecting = !selecting; sel.clear(); document.querySelectorAll('.card.sel').forEach(c => c.classList.remove('sel')); selBtn.textContent = selecting ? '✕ Cancelar seleção' : 'Selecionar vários'; selBtn.classList.toggle('on', selecting); upd(); } }, 'Selecionar vários');
  tabs.append(selBtn);
  function upd() { bar?.remove(); bar = null; if (!selecting) return; bar = el('div', { id: 'selbar' }, el('b', {}, `${sel.size} selecionados`), el('button', { class: 'btn red', onclick: () => { if (!sel.size) return; const snap = [...sel].map(k => [k, ST.seen[k], ST.tickets.filter(t => t.key === k)]); sel.forEach(k => removeSeen(ST.items[k], true)); toast(`${snap.length} filmes removidos dos assistidos`, () => { snap.forEach(([k, v, t]) => { ST.seen[k] = v; ST.tickets.push(...t); }); save(); pageDiary(); }); sel.clear(); selecting = false; selBtn.textContent = 'Selecionar vários'; selBtn.classList.remove('on'); upd(); } }, 'Remover dos assistidos'), el('button', { onclick: () => selBtn.click() }, 'Cancelar')); document.body.append(bar); }
  const co = { onRemove: it => removeSeen(it), removeTitle: 'Remover dos assistidos', pick: (it, c) => { if (!selecting) return openDetails(it); sel.has(it.key) ? sel.delete(it.key) : sel.add(it.key); c.classList.toggle('sel', sel.has(it.key)); upd(); } };
  const g = el('div', { class: 'grid' }); pg.append(g);
  let shown = 0; const more = el('div', { style: 'text-align:center;padding:30px' }, el('button', { class: 'btn ghost', onclick: () => draw() }, 'Mostrar mais'));
  pg.append(more);
  function draw() { entries.slice(shown, shown + 120).forEach(([k]) => g.append(card(ST.items[k], co))); shown += 120; if (shown >= entries.length) more.remove(); }
  draw();
}

// ---------- detalhes ----------
let MODAL_KEY = null;
function closeModal() { $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; MODAL_KEY = null; }
async function openDetails(it, mode) {
  if (it.type === 'anime' && mode !== 'cover') return animeFallback(it);
  remember(it); MODAL_KEY = it.key; const m = $('#modal'); m.classList.remove('hidden'); m.innerHTML = '';
  m.onclick = e => { if (e.target === m) closeModal(); };
  const box = el('div', { class: 'mbox' }); m.append(box); m.scrollTop = 0;
  if (mode === 'cover') return coverEditor(it, box);
  const act = el('div', { class: 'macts' });
  const head = el('div', { class: 'mhead', style: bgStyle(it.backdrop || it.poster) }, el('button', { class: 'mclose', onclick: closeModal }, '✕'), el('div', {}, titleEl(it), act));
  const body = el('div', { class: 'mbody' }), extra = el('div', {});
  box.append(head, body, extra);
  const pr = ST.progress[it.key];
  const playBtn = el('button', { class: 'btn white', onclick: async () => { closeModal(); if (it.type === 'tv') await playNext(it); else play(it); } }, it.type === 'tv' ? '▶  Assistir' : pr && pr.d && pr.t / pr.d > 0.02 && pr.t / pr.d < 0.93 ? '▶  Continuar' : '▶  Assistir');
  const listBtn = el('button', { class: 'btn ghost' + (ST.list.includes(it.key) ? ' on' : ''), onclick: () => { toggleList(it); listBtn.classList.toggle('on', ST.list.includes(it.key)); listBtn.textContent = ST.list.includes(it.key) ? '✓ Na minha lista' : '＋ Minha lista'; } }, ST.list.includes(it.key) ? '✓ Na minha lista' : '＋ Minha lista');
  const seenBtn = el('button', { class: 'btn ghost' + (ST.seen[it.key] ? ' on' : ''), onclick: () => { toggleSeen(it); seenBtn.classList.toggle('on', !!ST.seen[it.key]); seenBtn.textContent = ST.seen[it.key] ? '✓ Já vi' : 'Marcar como visto'; } }, ST.seen[it.key] ? '✓ Já vi' : 'Marcar como visto');
  const maisBtn = el('button', { class: 'btn ghost', onclick: () => { const x = act.nextElementSibling; if (x?.classList.contains('chips')) x.remove(); else act.after(seletorListas(it)); } }, '＋ Outras listas');
  act.append(...[playBtn, listBtn, maisBtn, seenBtn, el('button', { class: 'btn ghost', onclick: () => openDetails(it, 'cover') }, '✎ Editar capa'), pr ? el('button', { class: 'btn ghost', onclick: () => { closeModal(); removeProgress(it); } }, '✕ Tirar de Continuar assistindo') : null].filter(Boolean));
  const d = await T(`/${it.type}/${it.id}`, { append_to_response: 'credits,external_ids,recommendations' });
  if (MODAL_KEY !== it.key) return;
  if (d.error) return body.append(el('p', {}, 'Não consegui carregar os detalhes (' + d.error + ').'));
  const full = { ...norm(d, it.type), runtime: d.runtime || (d.episode_run_time || [])[0] || 0 }; remember({ ...it, ...full, poster: full.poster || it.poster, backdrop: full.backdrop || it.backdrop });
  const mine = ST.seen[it.key];
  body.append(el('div', {}, el('div', { class: 'meta' }, el('span', { class: 'nota' }, '★ ' + (d.vote_average || 0).toFixed(1)), it.mal ? el('span', { style: 'color:#8fb4ff;font-weight:700' }, (it.src === 'anilist' ? 'AL ' : 'MAL ') + it.mal.toFixed(1)) : null, el('span', { class: 'imdbtag', style: 'color:#f5c518;font-weight:700' }, ST.imdb[it.key] != null ? 'IMDb ' + ST.imdb[it.key].toFixed(1) : ''), full.year ? el('span', {}, full.year) : null, full.runtime ? el('span', {}, full.runtime + ' min') : null, el('span', { class: 'tag' }, it.type === 'tv' ? 'SÉRIE' : 'FILME')),
    el('p', {}, d.overview || 'Sem sinopse disponível.'),
    el('div', { style: 'margin-top:14px' }, el('div', { style: 'color:var(--mut);font-size:13px;margin-bottom:4px' }, 'Sua nota'), stars(mine?.rating || 0, v => { keep(it); ST.seen[it.key] = { ...(ST.seen[it.key] || { date: new Date().toISOString().slice(0, 10) }), rating: v }; if (it.type === 'movie') delete ST.progress[it.key]; save(); refreshBadges(it.key); seenBtn.classList.add('on'); seenBtn.textContent = '✓ Já vi'; trophyCheck(); }, 'small'))),
    el('div', { class: 'mside' }, peopleLine(it.type === 'tv' ? 'Criação: ' : 'Direção: ', it.type === 'tv' ? d.created_by || [] : (d.credits?.crew || []).filter(c => c.job === 'Director'), it, 'dir'), peopleLine('Elenco: ', (d.credits?.cast || []).slice(0, 10), it, 'act'), el('div', {}, el('b', {}, 'Gêneros: '), (d.genres || []).map(g => g.name).join(', '))));
  if (it.type === 'movie') mySagas().filter(x => x.sg.parts.some(p => sagaPk(p) === it.key)).slice(0, 1).forEach(x => {
    const n = x.sg.parts.findIndex(p => sagaPk(p) === it.key) + 1;
    body.firstChild.insertBefore(el('button', { class: 'sgtag', onclick: () => openSaga(x.k) }, `Filme ${n} de ${x.total} da saga ${x.sg.name} · ver a ordem`), body.firstChild.querySelector('p'));
  });
  const sm = body.querySelector('.stars'); sm.style.fontSize = '28px';
  if (ST.imdb[it.key] == null) ensureRating(it, false).then(v => { const t = body.querySelector('.imdbtag'); if (t && v != null) t.textContent = 'IMDb ' + v.toFixed(1); });
  if (it.type === 'tv') {
    const sect = el('div', { class: 'sect' }, el('h3', {}, 'Episódios')); extra.append(sect);
    const progBox = el('div', {}), sel = el('select', { class: 'sel' }), eps = el('div', { class: 'eps' }), tools = el('div', { class: 'crow', style: 'margin:0 0 12px;flex-wrap:wrap' });
    sect.append(progBox, tools, sel, eps);
    tvInfo(it).then(info => {
      if (MODAL_KEY !== it.key) return;
      if (!info) return eps.append(el('div', { class: 'empty', style: 'margin:0' }, 'Não consegui carregar os episódios.'));
      const renderProg = () => { const p = seriesProg(it.key); progBox.innerHTML = ''; progBox.append(el('div', { style: 'margin-bottom:10px' }, el('b', {}, p.complete ? 'Série completa!' : `${p.seen}/${p.total} episódios assistidos`), el('div', { class: 'lbar', style: 'margin-top:6px' }, el('i', { style: `width:${p.pct * 100}%` })))); };
      const fillSel = () => { const cur = sel.value; sel.innerHTML = ''; info.seasons.forEach(([sn, n]) => { const sp = seasonProg(it.key, sn); sel.append(el('option', { value: sn }, `Temporada ${sn} · ${sp.seen}/${n}${sp.seen >= n ? ' ✓' : ''}`)); }); if (cur) sel.value = cur; };
      const load = async () => {
        eps.innerHTML = ''; const sn = +sel.value, [, count = 0, ini = 1] = info.seasons.find(x => x[0] === sn) || [], r = await T(`/tv/${it.id}/season/${sn}`);
        (r.episodes || []).forEach(e => {
          const aired = e.episode_number < ini + count, seen = epSeen(it.key, sn, e.episode_number);
          const chk = el('button', { class: 'epchk' + (seen ? ' on' : ''), title: 'Marcar como visto', onclick: ev => { ev.stopPropagation(); markEps(it, [[sn, e.episode_number]], !epSeen(it.key, sn, e.episode_number)); refreshAll(); } }, '✓');
          eps.append(el('div', { class: 'ep' + (seen ? ' seen' : '') + (aired ? '' : ' unaired'), onclick: () => { if (!aired) return toast('Esse episódio ainda não foi lançado'); closeModal(); play(it, sn, e.episode_number); } }, el('div', { class: 'n' }, e.episode_number), el('div', { class: 'still', style: e.still_path ? `background-image:url(${IMG(e.still_path, 'w300')})` : '' }), el('div', { class: 'd' }, el('b', {}, e.name), el('small', {}, e.overview || ''), el('small', {}, aired ? (e.runtime ? e.runtime + ' min' : '') : 'Em breve')), aired ? chk : null));
        });
      };
      const label = () => { const n = nextEp(it.key); playBtn.textContent = ST.eps[it.key] && n ? `▶  Continuar T${n.s}E${n.e}` : '▶  Assistir'; seenBtn.classList.toggle('on', !!ST.seen[it.key]); seenBtn.textContent = ST.seen[it.key] ? '✓ Já vi' : 'Marcar como visto'; };
      const refreshAll = () => { renderProg(); fillSel(); load(); label(); };
      tools.append(el('button', { onclick: () => { const sn = +sel.value, t = info.seasons.filter(x => x[0] === sn); markEps(it, epList(t), seasonProg(it.key, sn).seen < (t[0]?.[1] || 0)); refreshAll(); } }, '✓ Marcar/desmarcar temporada'),
        el('button', { onclick: () => { markEps(it, epList(info.seasons), !seriesProg(it.key).complete); refreshAll(); } }, 'Marcar/desmarcar série inteira'));
      fillSel(); const start = nextEp(it.key); sel.value = ST.eps[it.key] && start ? start.s : (info.seasons[0]?.[0] ?? 1); sel.onchange = load; renderProg(); label(); load();
    });
  }
  const recs = doMeuGosto(d.recommendations?.results || []).filter(x => x.poster_path || window.__mock).slice(0, 12).map(x => norm(x, it.type));
  if (recs.length) { const mr = el('div', { class: 'minirow' }); recs.forEach(r => { const c = card(r); c.onclick = () => openDetails(r); mr.append(c); }); extra.append(el('div', { class: 'sect' }, el('h3', {}, 'Títulos semelhantes'), mr)); }
}

// ---------- atores e diretores ----------
function peopleLine(label, people, from, role) {
  if (!people.length) return null;
  return el('div', {}, el('b', {}, label), people.flatMap((p, i) => [i ? ', ' : null, el('button', { class: 'plink', title: 'Ver outras obras de ' + p.name, onclick: () => openPerson(p.id, p.name, from, role) }, p.name)]));
}
const NOT_WORK = [10763, 10764, 10767];   // jornal, reality e talk show
function works(list) {
  const map = new Map();
  list.filter(x => (x.media_type === 'movie' || x.media_type === 'tv') && (x.poster_path || window.__mock) && !(x.genre_ids || []).some(g => NOT_WORK.includes(g)))
    .forEach(x => { const it = norm(x, x.media_type), old = map.get(it.key); map.set(it.key, { it, pop: Math.max(old?.pop || 0, x.vote_count || 0), date: x.release_date || x.first_air_date || '' }); });
  return [...map.values()];
}
// from = título de onde o usuário veio (para o botão Voltar)
async function openPerson(id, name, from, role) {
  const token = 'p:' + id; MODAL_KEY = token;
  const m = $('#modal'); m.classList.remove('hidden'); m.innerHTML = ''; m.onclick = e => { if (e.target === m) closeModal(); };
  const body = el('div', { class: 'cedit' }, el('h2', {}, name), el('div', { class: 'empty', style: 'margin:14px 0' }, 'Carregando obras…'));
  m.append(el('div', { class: 'mbox' }, el('button', { class: 'mclose', onclick: closeModal }, '✕'), body)); m.scrollTop = 0;
  const back = from ? el('button', { class: 'pback', onclick: () => openDetails(from) }, '← Voltar para ' + from.title) : null;
  if (back) body.prepend(back);
  const d = await T(`/person/${id}`, { append_to_response: 'combined_credits' });
  if (MODAL_KEY !== token) return;
  if (d.error) return body.querySelector('.empty').replaceChildren('Não consegui carregar as obras (' + d.error + '). ', el('button', { onclick: () => openPerson(id, name, from, role) }, 'Tentar de novo'));
  const cc = d.combined_credits || {};
  const sets = {
    act: works((cc.cast || []).filter(x => !/\b(self|himself|herself)\b|ele mesmo|ela mesma/i.test(x.character || ''))),
    dir: works((cc.crew || []).filter(x => x.job === 'Director' || x.job === 'Series Director' || x.job === 'Creator'))
  };
  let tab = sets[role]?.length ? role : sets.act.length ? 'act' : 'dir', order = 'pop';
  const tabs = el('div', { class: 'crow persontabs' }), g = el('div', { class: 'grid', style: 'padding:0' });
  const draw = () => {
    tabs.innerHTML = ''; g.innerHTML = '';
    [['act', 'Atuação'], ['dir', 'Direção']].forEach(([k, n]) => { if (sets[k].length) tabs.append(el('button', { class: tab === k ? 'on' : '', onclick: () => { tab = k; draw(); } }, `${n} (${sets[k].length})`)); });
    const sel = el('select', { class: 'sel', onchange: () => { order = sel.value; draw(); } }, el('option', { value: 'pop' }, 'Mais conhecidos'), el('option', { value: 'new' }, 'Mais recentes'));
    sel.value = order; tabs.append(sel);
    sets[tab].slice().sort((a, b) => (order === 'pop' ? b.pop - a.pop : b.date.localeCompare(a.date))).forEach(w => g.append(card(w.it)));
  };
  const bio = d.biography ? el('p', { class: 'pbio', title: 'Clique para ler tudo', onclick: () => bio.classList.toggle('full') }, d.biography) : null;
  body.innerHTML = '';
  body.append(...[back, el('div', { class: 'phead' }, d.profile_path ? el('img', { src: IMG(d.profile_path, 'w185'), alt: '' }) : null, el('div', {}, el('h2', {}, d.name || name), bio)),
    sets.act.length || sets.dir.length ? el('div', {}, tabs, g) : el('div', { class: 'empty', style: 'margin:14px 0' }, 'Nenhuma obra encontrada.')].filter(Boolean));
  if (sets.act.length || sets.dir.length) draw();
}

// ---------- editor de capa ----------
async function coverEditor(it, box) {
  const grid = el('div', { class: 'cgrid' }, el('div', { class: 'empty', style: 'margin:10px' }, 'Carregando pôsteres...'));
  const url = el('input', { placeholder: 'ou cole o link de uma imagem (https://...)' });
  box.append(el('button', { class: 'mclose', onclick: closeModal }, '✕'), el('div', { class: 'cedit' }, el('h2', {}, 'Editar capa'), el('div', { style: 'color:var(--mut)' }, it.title + (it.year ? ` (${it.year})` : '')),
    el('div', { class: 'crow' }, url, el('button', { class: 'btn red', onclick: () => url.value.trim() && (setCover(it, url.value.trim()), openDetails(it)) }, 'Aplicar')),
    el('div', { class: 'crow' }, el('button', { onclick: async () => { const f = await API.pickCover(); if (f) { setCover(it, f); openDetails(it); } } }, 'Escolher imagem do computador'), el('button', { onclick: () => { setCover(it, null); openDetails(it); } }, '↺ Restaurar original'), el('button', { onclick: () => openDetails(it) }, '← Voltar')),
    el('h3', { style: 'margin:18px 0 10px' }, 'Pôsteres disponíveis no TMDB'), grid));
  const r = it.type === 'anime' ? { posters: [] } : await T(`/${it.type}/${it.id}/images`, { include_image_language: 'pt,en,null' });
  const posters = (r.posters || []).slice(0, 48); grid.innerHTML = '';
  if (!posters.length) return grid.append(el('div', { class: 'empty', style: 'margin:10px;grid-column:1/-1' }, r.error ? 'Sem conexão com o TMDB.' : 'Nenhum pôster alternativo. Use um link ou uma imagem do computador.'));
  posters.forEach(p => grid.append(el('div', { class: 'opt', style: `background-image:url(${IMG(p.file_path, 'w342')})`, onclick: () => { setCover(it, IMG(p.file_path, 'w500')); openDetails(it); } })));
}

// ---------- player (Stremio) ----------
let PLAYER = null, NO_STREMIO = false;
let wv = null;
const mkWebview = src => { $('#wv')?.remove(); const w = document.createElement('webview'); w.id = 'wv'; w.setAttribute('partition', PROFILE?.legacy ? 'persist:stremio' : 'persist:stremio-' + (PROFILE?.id || 'x')); w.setAttribute('allowpopups', ''); $('#player').append(w); w.src = src; return w; };
async function listaEps(it, s) {
  await tvInfo(it);
  const all = epList(ST.tvinfo[it.key]?.seasons || []);
  const r = await T(`/tv/${it.id}/season/${s}`).catch(() => ({})), nome = {};
  (r.episodes || []).forEach(x => { nome[x.episode_number] = x.name; });
  return { all, labels: all.map(([sn, n]) => `T${sn} E${n}` + (sn === s && nome[n] ? ` · ${nome[n].slice(0, 28)}` : '')) };
}
async function logoUrl(it) {
  if (it.src || !it.id) return '';
  const d = await T(`/${it.type === 'tv' ? 'tv' : 'movie'}/${it.id}/images?include_image_language=pt,en,null`).catch(() => null);
  const l = d?.logos || [], x = l.find(a => a.iso_639_1 === 'pt') || l.find(a => a.iso_639_1 === 'en') || l[0];
  return x ? `https://image.tmdb.org/t/p/w500${x.file_path.replace(/\.svg$/, '.png')}` : '';
}
async function play(it, s = 1, e = 1) {
  if (ROOM && !ROOM.applying) return roomPlay(it, s, e);   // dentro de uma sala, escolher um título abre para todos
  const q = await qualidade(!$('#player').classList.contains('hidden') || !!ROOM);
  if (!q) return;
  toast('Abrindo…');
  const r = await API.stream({ type: it.type, tmdbId: it.id });
  const web = r.imdb ? (it.type === 'tv' ? `https://web.stremio.com/#/detail/series/${r.imdb}/${await idEp(it, r.imdb, s, e)}` : `https://web.stremio.com/#/detail/movie/${r.imdb}/${r.imdb}`) : `https://web.stremio.com/#/search?search=${encodeURIComponent(it.title)}`;
  if (!r.imdb) toast('Não achei o código IMDb — abri a busca do Stremio.');
  openPlayer(it, web, s, e, false);
}
const playSearch = it => openPlayer(it, `https://web.stremio.com/#/search?search=${encodeURIComponent(it.title)}`, 1, 1, true);
// cobre a tela do Stremio enquanto o app procura a fonte; aparece só se precisar da pessoa
const revela = () => $('#cover')?.remove();
function cobre(it, s, e) {
  revela();
  const img = it.backdrop || it.poster || '', url = img.startsWith('/') ? `https://image.tmdb.org/t/p/w1280${img}` : img;
  const P = PLAYER, box = el('div', { id: 'cover', style: url ? `background-image:linear-gradient(#08070dcc,#08070df2),url("${url}")` : '' },
    el('div', { class: 'spin' }), el('h2', {}, it.title + (it.type === 'tv' ? ` · T${s} E${e}` : '')), el('p', {}, 'Preparando para assistir…'),
    el('div', { class: 'btns' }, el('button', { class: 'btn ghost', onclick: () => leavePlayer(false) }, '← Voltar'),
      el('button', { class: 'btn ghost', onclick: revela }, 'Escolher manualmente')));
  $('#player').append(box);
  const t0 = Date.now(), t = setInterval(() => {
    if (!box.isConnected) return clearInterval(t);
    if (PLAYER !== P || P.mpvFail || !$('#perr').classList.contains('hidden') || (!P.mpv && Date.now() - t0 > 90000)) box.remove();
  }, 500);
}
let openSeq = 0;
async function openPlayer(it, web, s, e, noTrack) {
  const vez = ++openSeq;
  if (PLAYER) clearInterval(PLAYER.timer); $('#pnext').classList.add('hidden'); if (it.type === 'tv') tvInfo(it);
  API.mpvClose?.(); await API.playerClear?.(); if (vez !== openSeq) return; if (PLAYER) clearInterval(PLAYER.timer); keep(it); PLAYER = { item: it, s, e, prog: null, noTrack, appUrl: web.replace('https://web.stremio.com/#', 'stremio://') };
  let srv = (await API.stremioStatus()).server;
  if (!srv && !NO_STREMIO) { toast('Iniciando o servidor do Stremio…'); const rs = await API.stremioStart(); srv = rs.ok; if (!rs.ok) NO_STREMIO = true; }
  if (vez !== openSeq) return;
  $('#psrv').textContent = srv ? '● Servidor local ativo' : '○ Sem servidor local'; PLAYER.srvUp = !!srv; $('#perr').classList.add('hidden');
  wv = mkWebview(web);
  $('#ptitle').textContent = it.title + (it.type === 'tv' ? ` · T${s}E${e}` : ''); $('#player').classList.remove('hidden');
  $('#papp').onclick = () => API.openApp(web.replace('https://web.stremio.com/#', 'stremio://'));
  $('#pbar').classList.add('show'); setTimeout(() => $('#pbar').classList.remove('show'), 4500);
  PLAYER.timer = setInterval(poll, 2500);
  if (API.sources && !noTrack && /\/detail\/(movie|series)\/[^/]+\/tt[\d:]+$/.test(web)) cobre(it, s, e); else revela();
  autoSources(PLAYER, web);
}
const fonteErrada = (label, title, year) => {
  const anos = String(label).replace(new RegExp(String(title).split(' | ').filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ ._]')).join('|') || '$^', 'gi'), ' ').match(/\b(19|20)\d\d\b/g);
  if (year && anos && !anos.some(a => Math.abs(a - year) <= 1)) return true;
  const extra = /\b(trailer|featurette|behind.the.scenes|making.of|extras?|bastidores|interview|sample)\b/i;
  return extra.test(label) && !extra.test(title);
};
// ano e duração oficiais (TMDB) para recusar arquivo que não é o filme
async function fichaDoFilme(it, s, e) {
  if (it.type === 'tv' && !it.src) {   // recusa vídeo curto demais (aviso de "indisponível", amostra): contava como episódio visto
    const t = await T(`/tv/${it.id}/season/${s}`).catch(() => null);
    return { min: Math.floor(((t?.episodes || []).find(x => x.episode_number === e)?.runtime || 0) * 60 * 0.6) };
  }
  if (it.type !== 'movie' || it.src) return {};
  const d = await API.tmdb(`/movie/${it.id}`, {}).catch(() => null);
  const seg = (d?.runtime || 0) * 60;
  return { year: Number(String(d?.release_date || '').slice(0, 4)) || 0, titles: [d?.title, d?.original_title], min: Math.floor(seg * 0.9), max: seg ? Math.ceil(seg * 1.1) + 60 : 0 };
}
async function autoSources(P, web) {
  if (P.noTrack || !API.sources) return;
  const hit = web.match(/\/detail\/(movie|series)\/[^/]+\/(tt[\d:]+)$/); if (!hit) return;
  P.auto = true;
  try {
    const chave = 'cs:addons:' + (PROFILE?.id || 'x');
    const ler = async () => {   // lê a lista de addons da conta aberta no Stremio
      let l = [];
      for (let i = 0; i < 40 && PLAYER === P && !l.length; i++) {
        await new Promise(r => setTimeout(r, 250));
        try { l = await wv.executeJavaScript("(()=>{try{const p=JSON.parse(localStorage.getItem('profile'));return p&&p.auth?p.addons.map(a=>[a.transportUrl,a.manifest&&a.manifest.name||'']):[]}catch(e){return[]}})()").catch(() => []); } catch {}   // a tela pode ainda não estar pronta
      }
      if (l.length) localStorage.setItem(chave, JSON.stringify(l));
      return l;
    };
    let lista = JSON.parse(localStorage.getItem(chave) || '[]');
    if (lista.length) ler(); else lista = await ler();   // com a lista guardada não espera a tela do Stremio
    if (PLAYER !== P) return;
    const sem4k = QUAL === 'hd' ? lista.filter(([u, n]) => !addon4k(n, u)) : lista;
    const addons = (sem4k.length ? sem4k : lista).map(x => x[0]);
    if (!addons.length) return revela(), toast('Entre na sua conta do Stremio aqui dentro e abra o título de novo.');
    P.subs = [addons, hit[1], hit[2]];
    toast('Procurando fontes…');
    const querDub = localStorage.getItem('cs:audio') !== 'orig', pede = tudo => API.sources(addons, hit[1], hit[2], localStorage.getItem('cs:bestAddon') || '', QUAL, querDub, tudo);
    P.list = await pede(false);
    P.ficha = await fichaDoFilme(P.item, P.s, P.e);
    P.list = P.list.filter(x => !fonteErrada(x.label, (P.ficha.titles || [P.item.title]).join(' | '), P.ficha.year) );
    if (localStorage.getItem('cs:audio') !== 'orig') P.list.sort((x, y) => (y.dub || 0) - (x.dub || 0));   // dubladas primeiro
    const ruim = localStorage.getItem('cs:badAddon'), peso = x => (x.dub || 0) * 2 - (x.addon === ruim ? 1 : 0);
    if (ruim) P.list.sort((x, y) => peso(y) - peso(x));   // addon que travou vai para o fim do seu grupo
    if (QUAL === 'hd') { const hd = P.list.filter(x => !e4k(x.label)); if (hd.length) P.list = hd; }
    else P.list.sort((x, y) => e4k(y.label) - e4k(x.label));   // escolheu 4K: vem antes até das dubladas em Full HD
    // link direto primeiro; torrent é reserva (só passa na frente se for o único dublado)
    const querDubOrdem = localStorage.getItem('cs:audio') !== 'orig', grupo = x => (querDubOrdem && x.dub === 2 ? 0 : 2) + (x.torrent ? 1 : 0);
    const nivel = x => (/2160|\b4k\b|\buhd\b|1080/i.test(x.label) ? 0 : /720|480|360/.test(x.label) ? 2 : 1);   // 1080p ou mais vem sempre antes
    const marca = x => ({ addon: x.addon, res: resDe(x.label), dub: x.dubL ?? (x.dub || 0), semPt: x.dubL != null, torrent: !!x.torrent, bg: x.bg || '', hash: x.hash || '', id: String(x.label).replace(/👤\s*\d+/g, '').trim() });
    const vez = x => lembrada(P.item.key, QUAL, marca(x));
    const filme = x => (P.item.type === 'movie' ? vez(x) : 0);   // filme: a fonte que já funcionou vem primeiro de tudo
    P.marca = marca;
    P.list.sort((x, y) => filme(y) - filme(x) || nivel(x) - nivel(y) || vez(y) - vez(x) || grupo(x) - grupo(y));
    P.all = [...P.list];
    const tarde = pede(true).then(todas => {   // completa o menu com os addons que demoraram
      if (PLAYER !== P) return;
      const ja = new Set(P.all.map(x => x.url));
      const novas = todas.filter(x => !ja.has(x.url) && !fonteErrada(x.label, (P.ficha.titles || [P.item.title]).join(' | '), P.ficha.year) && (QUAL !== 'hd' || !e4k(x.label)));
      if (!novas.length) return;
      P.all.push(...novas); P.list.push(...novas);
      const dubOk = x => localStorage.getItem('cs:audio') !== 'orig' && x.dub === 2;
      P.list.sort((x, y) => filme(y) - filme(x) || nivel(x) - nivel(y) || vez(y) - vez(x) || ((dubOk(x) ? 0 : 2) + (x.torrent ? 1 : 0)) - ((dubOk(y) ? 0 : 2) + (y.torrent ? 1 : 0)) || (QUAL === '4k' ? e4k(y.label) - e4k(x.label) : 0)); if (P.mpv) menus(P);
    }).catch(() => {});
    // a fonte lembrada pode vir de um addon lento: nesse caso, espera a lista completa
    if (localStorage.getItem('cs:fonte:' + P.item.key) && !P.list.some(x => vez(x) >= (P.item.type === 'movie' ? 2 : 1))) await tarde;
    if (PLAYER !== P) return;
    await nextSource(P);
  } finally { P.auto = false; }
}
async function nextSource(P, at) {
  P.auto = true;
  const pr = ST.progress[P.item.key];
  const same = pr && pr.d && pr.t > 15 && pr.t / pr.d < 0.95 && (P.item.type !== 'tv' || (pr.s === P.s && pr.e === P.e));
  const start = at || (same ? pr.t : 0);
  const querDub = localStorage.getItem('cs:audio') !== 'orig';
  let semDub = null, recusas = 0;
  while (PLAYER === P && (P.list?.length || semDub)) {
    // depois de 3 fontes sem português de verdade, toca a primeira delas
    const desiste = semDub && (recusas >= 3 || !P.list.some(x => x.dub));
    const src = desiste ? semDub : P.list.shift(); P.cur = src;
    if (desiste) { semDub = null; toast('Não achei fonte com áudio em português.'); }
    toast(`Testando fonte (${P.list.length} na reserva)…`);
    const r = await API.mpvOpen(src.url, start, { auto: true, torrent: src.torrent, headers: src.headers, min: P.ficha?.min, max: P.ficha?.max, title: mpvTitle(P), pt: !desiste && querDub && src.dub > 0 && !(P.marca && lembrada(P.item.key, QUAL, P.marca(src)) >= (semPtSalvo(P.item.key) ? 1 : P.item.type === 'movie' ? 2 : 9)) });
    if (PLAYER !== P) return PLAYER ? null : API.mpvClose();
    if (r.why === 'semdub') { semDub ||= src; recusas++; src.dubL = src.dub; src.dub = 0; continue; }
    if (r.ok) { addSubs(P); P.mpv = true; P.auto = false; localStorage.setItem('cs:bestAddon', src.addon); lembraFonte(P.item.key, QUAL, P.marca?.(src)); return; }
    if (r.why === 'cancel' || r.why === 'install') break;
  }
  P.auto = false; P.mpv = false;
  if (PLAYER === P) revela(), toast('Nenhuma fonte abriu sozinha. Escolha uma na lista.');
}
const mpvTitle = P => P.item.title + (P.item.type === 'tv' ? ` · T${P.s}E${P.e}` : '');
const srcName = s => {
  const res = /2160|4k/i.test(s.label) ? '4K' : (s.label.match(/(1080|720|480)p?/) || [])[1];
  const size = (s.label.match(/\d+([.,]\d+)?\s?[GM]B/i) || [])[0];
  return [s.dub === 2 ? 'Dublado' : s.dub === 1 ? 'Talvez dublado' : '', res ? (res === '4K' ? res : res + 'p') : 'Outra', size, s.addon.split('.')[0]].filter(Boolean).join(' · ');
};
// desenha o logo em BGRA para o player nativo
async function logoBitmap(it) {
  const url = await logoUrl(it); if (!url) return null;
  return new Promise(res => {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.onerror = () => res(null);
    img.onload = () => {
      const k = Math.min(320 / img.width, 90 / img.height), c = document.createElement('canvas');
      const w = c.width = Math.round(img.width * k), h = c.height = Math.round(img.height * k), g = c.getContext('2d');
      g.drawImage(img, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h).data; let bin = '';
      for (let i = 0; i < px.length; i += 4) { const al = px[i + 3] / 255; bin += String.fromCharCode(px[i + 2] * al, px[i + 1] * al, px[i] * al, px[i + 3]); }
      res({ w, h, data: btoa(bin) });
    };
    img.src = url;
  });
}
async function menus(P) {
  if (P.logo === undefined) P.logo = await logoBitmap(P.item).catch(() => null);
  if (P.item.type === 'tv') P.eps = await listaEps(P.item, P.s);
  if (PLAYER !== P) return;
  API.mpvList?.({ logo: P.logo, src: (P.all || []).map(srcName), eps: P.eps?.labels || [], ep: P.eps ? P.eps.all.findIndex(([s, e]) => s === P.s && e === P.e) : -1 }, (P.all || []).indexOf(P.cur) + 1);
}
const addSubs = P => {
  if (P.subs) API.mpvSubs?.(...P.subs);
  menus(P);
};
// troca de qualidade pelo menu do player, mantendo o ponto do filme
API.onMpvPick?.(async i => {
  if (i >= 1000) {   // escolha de episódio
    const P = PLAYER, ep = P?.eps?.all[i - 1000]; if (!ep) return;
    const st = await API.mpvState(), pr = st?.d ? st : P.prog;
    if (pr?.d && pr.t / pr.d > 0.85) markEps(P.item, [[P.s, P.e]], true);
    return play(P.item, ep[0], ep[1]);
  }
  const P = PLAYER, src = P?.all?.[i]; if (!src || P.auto || src === P.cur) return;
  P.auto = true;
  localStorage.setItem('cs:audio', src.dub ? 'dub' : 'orig');   // lembra a escolha para os próximos
  const at = (await API.mpvState())?.t || P.prog?.t || 0, old = P.cur;
  toast('Trocando a qualidade…');
  const go1 = s => API.mpvOpen(s.url, at, { auto: true, torrent: s.torrent, headers: s.headers, min: P.ficha?.min, max: P.ficha?.max, title: mpvTitle(P) });
  let r = await go1(src), used = src;
  if (PLAYER === P && !r.ok && old) { toast('Essa fonte não abriu. Voltando pra anterior…'); r = await go1(old); used = old; }
  if (PLAYER !== P) return API.mpvClose();
  P.mpv = r.ok; P.auto = false;
  if (r.ok) {
    P.cur = used; addSubs(P);
    if (used === src) lembraFonte(P.item.key, QUAL, P.marca?.(src));
    if (used === src) { P.manual = true; localStorage.setItem('cs:bestAddon', src.addon); if (localStorage.getItem('cs:badAddon') === src.addon) localStorage.removeItem('cs:badAddon'); }   // a escolha manual vale para os próximos
  }
});
async function startMpv() {
  const P = PLAYER; if (!P || P.mpv || P.mpvBusy || P.mpvFail || P.auto || IP || !API.mpvOpen) return;
  P.mpvBusy = true;
  try {
    const m = await API.playerMedia?.(); if (!m || PLAYER !== P) return;
    const pr = ST.progress[P.item.key];
    const same = pr && pr.d && pr.t > 15 && pr.t / pr.d < 0.95 && (P.item.type !== 'tv' || (pr.s === P.s && pr.e === P.e));
    toast('Abrindo o player… na primeira vez ele baixa o mpv (uns 28 MB).');
    wv?.executeJavaScript("document.querySelectorAll('video').forEach(v=>{v.pause();v.muted=true})").catch(() => {});
    const r = await API.mpvOpen(m.url, same ? pr.t : 0, { title: mpvTitle(P) });
    if (r?.ok) menus(P);
    if (PLAYER !== P) return API.mpvClose();
    if (r.ok) { addSubs(P); P.mpv = true; $('#perr').classList.add('hidden'); }
    else { P.mpvFail = true; console.error('player: mpv falhou (' + r.why + ') ' + (r.detail || '')); autoInternal(); }
  } finally { P.mpvBusy = false; }
}
API.onMpvClosed?.(() => { if (PLAYER?.mpv) leavePlayer(); });
// travou 5 vezes (cada uma ~2,5 s) em 90 s, sem estar pausado: a fonte não dá conta
function travando(P, r) {
  if (!P.mpv || P.manual || !P.cur || !P.list?.length) return false;
  const antes = P.ult; P.ult = { t: r.t, src: P.cur };
  if (!antes || antes.src !== P.cur || r.p || r.e || r.t < 5 || Math.abs(r.t - antes.t) >= 1) return false;
  P.paradas = [...(P.paradas || []).filter(x => Date.now() - x < 90000), Date.now()];
  if (P.paradas.length < 5) return false;
  P.paradas = []; return true;
}
// duração esperada (ficha do TMDB); sem ela, um piso que nenhum aviso de erro alcança
const duracaoMinima = (it, ficha) => ficha?.min || (it.type === 'movie' ? 1200 : 180);
// conta os segundos tocados em sequência (pausa não zera; salto ou troca de fonte zera)
function pulouProFim(P, r) {
  const a = P.seq, d = a && a.src === P.cur ? r.t - a.t : null;
  P.seq = { t: r.t, src: P.cur, s: d === null ? 0 : a.s + (d > 0 && d <= 8 ? d : 0) };
  return (r.e || r.t / r.d >= 0.9) && P.seq.s < Math.min(60, r.d * 0.3);
}
async function poll() {
  if (!PLAYER || !wv) return;
  try {
    await startMpv(); if (!PLAYER || PLAYER.mpvBusy || PLAYER.auto) return;
    if (!PLAYER.mpv && !PLAYER.internal && !PLAYER.warned && await wv.executeJavaScript("(()=>{const v=document.querySelector('video');return !!(document.body&&document.body.innerText.includes('Video is not supported'))||!!(v&&v.error&&v.error.code===4)})()")) { PLAYER.warned = true; console.error('player: video nao suportado (' + ($('#psrv').textContent || '?') + ')'); autoInternal(); }
    const r = PLAYER.mpv ? await API.mpvState() : PLAYER.internal ? ipState() : await wv.executeJavaScript("(()=>{const v=document.querySelector('video');return v&&isFinite(v.duration)&&v.duration>0?{t:v.currentTime,d:v.duration,e:v.ended}:null})()");
    if (!r || PLAYER.noTrack) return;
    if (PLAYER.mpv && r.e && r.t / r.d < 0.9 && PLAYER.list?.length) { toast('A fonte caiu. Trocando…'); return nextSource(PLAYER, r.t); } if (travando(PLAYER, r)) {
      const P = PLAYER; localStorage.setItem('cs:badAddon', P.cur.addon); localStorage.removeItem('cs:bestAddon');
      P.list = [...P.list.filter(x => x.addon !== P.cur.addon), ...P.list.filter(x => x.addon === P.cur.addon)];
      toast('Essa fonte está travando. Trocando…'); return nextSource(P, r.t);
    }
    // vídeo curto demais não é o filme (aviso de "fonte não encontrada" etc.): não salva nem marca como visto
    if (r.d < duracaoMinima(PLAYER.item, PLAYER.ficha)) {
      if (!r.e) return;
      if (PLAYER.mpv && PLAYER.list?.length) { toast('Essa fonte não é o filme. Trocando…'); return nextSource(PLAYER, PLAYER.prog?.t || 0); }
      if (!PLAYER.semFonte) { PLAYER.semFonte = true; toast('Não achei uma fonte válida. Nada foi marcado como assistido.'); }
      return;
    }
    // só vale como "cheguei ao fim" se o vídeo vinha tocando: fonte quebrada pula direto para o final
    if (pulouProFim(PLAYER, r)) {
      if (!r.e) return;
      if (PLAYER.mpv && PLAYER.list?.length) { toast('A fonte falhou. Trocando…'); return nextSource(PLAYER, PLAYER.prog?.t || 0); }
      if (!PLAYER.semFonte) { PLAYER.semFonte = true; toast('A fonte falhou. Nada foi marcado como assistido.'); }
      return;
    }
    PLAYER.prog = r; const it = PLAYER.item, ratio = r.t / r.d;
    ST.progress[it.key] = { t: r.t, d: r.d, at: Date.now(), s: PLAYER.s, e: PLAYER.e }; save();
    if (it.type === 'tv' && ratio >= 0.9 && !PLAYER.epMarked) { PLAYER.epMarked = true; markEps(it, [[PLAYER.s, PLAYER.e]], true); }
    if ((r.e || ratio > 0.985) && !PLAYER.ended) { PLAYER.ended = true; if (it.type === 'movie') { toast('Fim do filme!'); setTimeout(() => leavePlayer(true), 2500); } else if (it.type === 'tv') { delete ST.progress[it.key]; save(); API.mpvClose?.(); showNextPrompt(); } }
  } catch {}
}
// grava no log.txt o que o player do app consegue decodificar e como está o servidor (sem guardar links)
async function reportUnsupported() {
  try {
    const page = await wv.executeJavaScript(`(()=>{const T={h264:'video/mp4; codecs="avc1.640028"',hevc:'video/mp4; codecs="hvc1.1.6.L120.B0"',hevc10:'video/mp4; codecs="hvc1.2.4.L150.B0"',vp9:'video/webm; codecs="vp9"',av1:'video/mp4; codecs="av01.0.05M.08"',aac:'audio/mp4; codecs="mp4a.40.2"',ac3:'audio/mp4; codecs="ac-3"',eac3:'audio/mp4; codecs="ec-3"',opus:'audio/webm; codecs="opus"'};const v=document.createElement('video'),s={};for(const k in T){s[k]=(window.MediaSource&&MediaSource.isTypeSupported(T[k])?'S':'n')+'/'+(v.canPlayType(T[k])||'n')}const e=document.querySelector('video');return JSON.stringify({sup:s,err:e&&e.error?{c:e.error.code,m:String(e.error.message||'').slice(0,100)}:null,rota:location.hash.split('/')[1]||''})})()`);
    const dg = JSON.stringify({ app: (await API.updaterStatus?.().catch(() => ({})))?.version, servidor: $('#psrv').textContent, conversao: { why: PLAYER?.why, detalhe: PLAYER?.whyDetail, teste: PLAYER?.convDiag }, page: JSON.parse(page), ...(await API.playerDiag()) }); if (PLAYER) PLAYER.diagText = dg; console.error('player: diag ' + dg);
  } catch {}
}
async function copyDiag() {
  const t = PLAYER?.diagText || 'sem dados de diagnóstico ainda (clique em ↻ Recarregar e tente a fonte de novo)';
  try { await navigator.clipboard.writeText(t); toast('Diagnóstico copiado. Cole aqui na conversa.'); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); try { document.execCommand('copy'); toast('Diagnóstico copiado. Cole aqui na conversa.'); } catch { toast('Não consegui copiar.'); } a.remove(); }
}
// ---------- player interno: o app converte o que o Chromium não toca (áudio Dolby/DTS, HEVC…) e toca aqui ----------
let IP = null;
const fmtT = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const ipAbs = () => (IP ? Math.min(IP.duration > 0 ? IP.duration : Infinity, IP.offset + ($('#ivid').currentTime || 0)) : 0);
const ipState = () => (IP && IP.duration > 0 ? { t: Math.min(ipAbs(), IP.duration), d: IP.duration, e: IP.ended } : null);
const ipCaps = () => { if (localStorage.getItem('cs:noHevcCopy') === '1') return { hevc: false, hevc10: false }; const v = document.createElement('video'), ok = t => !!v.canPlayType(t); return { hevc: ok('video/mp4; codecs="hvc1.1.6.L120.B0"'), hevc10: ok('video/mp4; codecs="hvc1.2.4.L150.B0"') }; };
const IP_WHY = { noffmpeg: 'Não achei o ffmpeg (ele vem com o Stremio). Clique em "Instalar o FFmpeg".', probe: 'Não consegui ler esse vídeo. O link pode ter expirado: escolha a fonte de novo.', novideo: 'Esse arquivo não tem imagem.', noencoder: 'O ffmpeg encontrado não sabe converter para H.264. Instale o FFmpeg completo.', url: 'Endereço de vídeo inválido.', nomedia: 'Ainda não capturei o endereço do vídeo. Clique na fonte de novo.' };
function ipMode() {
  if (!IP) return ''; const m = IP.info.mode, a = IP.info.audio[IP.a], ac = a && /^(aac|mp3)$/i.test(a.codec);
  return (IP.info.via === 'relay' ? 'Via rede do app · ' : '') + (m.video === 'copy' ? 'Vídeo direto' : 'Vídeo convertido' + (m.encoder ? (m.encoder === 'libx264' ? ' (CPU)' : ' (placa de vídeo)') : '') + (IP.info.video.hdr ? ' · HDR→SDR' : '')) + ' · ' + (!a ? 'Sem áudio' : ac ? 'Áudio direto' : 'Áudio convertido');
}
function ipUi() { if (!IP) return; const v = $('#ivid'); $('#iplay').textContent = v.paused ? '▶' : '❚❚'; $('#imode').textContent = ipMode(); $('#idur').textContent = fmtT(IP.duration); }
function ipTick() {
  if (!IP) return; const v = $('#ivid'), t = ipAbs(); $('#icur').textContent = fmtT(t);
  if (!IP.drag && IP.duration > 0) $('#iseek').value = Math.round(t / IP.duration * 1000);
}
function ipWake() { const e = $('#ip'); e.classList.remove('idle'); clearTimeout(IP?.idleT); if (IP) IP.idleT = setTimeout(() => { if (IP && !$('#ivid').paused && $('#imenu').classList.contains('hidden')) e.classList.add('idle'); }, 3000); }
function ipLoad(sk, playNow = true) {
  const v = $('#ivid'); IP.offset = sk.start; IP.ended = false; IP.n++; $('#ibuf').classList.remove('hidden');
  v.src = `${IP.base}?ss=${sk.ss}&a=${IP.a}&n=${IP.n}`; if (playNow) v.play().catch(() => {}); ipUi();
}
async function ipSeekTo(t) {
  if (!IP || !(IP.duration > 0)) return; const v = $('#ivid'); t = Math.max(0, Math.min(t, IP.duration - 1));
  for (let i = 0; i < v.buffered.length; i++) { const a = IP.offset + v.buffered.start(i), b = IP.offset + v.buffered.end(i); if (t >= a + 0.3 && t <= b - 1) { v.currentTime = t - IP.offset; return ipTick(); } }   // já está carregado: pula direto
  const wasPaused = v.paused, id = IP.id; $('#ibuf').classList.remove('hidden'); const sk = await API.mediaSeek(IP.id, t);
  if (IP && IP.id === id) ipLoad(sk, !wasPaused);
}
async function ipSetAudio(ord) { if (!IP) return; IP.a = ord; const v = $('#ivid'), wasPaused = v.paused, sk = await API.mediaSeek(IP.id, ipAbs()); if (IP) ipLoad(sk, !wasPaused); $('#imenu').classList.add('hidden'); }
function ipBuildMenu() {
  const m = $('#imenu'); m.innerHTML = ''; IP.info.audio.forEach(a => m.append(el('button', { class: a.ord === IP.a ? 'on' : '', onclick: () => ipSetAudio(a.ord) }, `${(a.lang || '?').toUpperCase()} · ${a.title || a.codec.toUpperCase()}${a.ch ? ' · ' + (a.ch > 2 ? a.ch - 1 + '.1' : a.ch + '.0') : ''}`)));
}
const ipFs = () => { if (document.fullscreenElement) document.exitFullscreen(); else $('#player').requestFullscreen?.().catch(() => {}); };
async function startInternal(auto) {
  const P = PLAYER; if (!P || IP || P.ipBusy || !API.mediaOpen) return false; P.ipBusy = true;
  try {
    let m = await API.playerMedia?.();
    if (!m && wv) { try { const u = await wv.executeJavaScript("(()=>{const v=document.querySelector('video');const s=v&&(v.currentSrc||v.src);return /^https?:/.test(s||'')?s:''})()"); if (u) m = { url: u }; } catch {} }   // <video src> direto
    if (!m) { P.why = 'nomedia'; if (!auto) toast('Ainda não capturei o endereço do vídeo. Clique na fonte de novo e tente em seguida.'); return false; }
    toast('Convertendo para tocar aqui…');
    const r = await API.mediaOpen(m.url, ipCaps());
    if (PLAYER !== P) { if (r.ok) API.mediaClose(r.id); return false; }
    if (!r.ok) {
      P.why = r.why; P.whyDetail = r.detail || ''; P.whyHint = r.hint || ''; toast((r.hint === 'network' ? 'Seu PC não consegue abrir o servidor desse vídeo.' : (IP_WHY[r.why] || 'Não consegui converter esse vídeo.')) + (r.detail ? ' Motivo: ' + r.detail + '.' : ''));
      console.error('player: conversao falhou (' + r.why + ') ' + (r.detail || ''));
      if (r.why === 'probe' && API.mediaDiagnose) { try { P.convDiag = await API.mediaDiagnose(m.url); } catch {} }   // o que o servidor do vídeo responde, por que o ffprobe falhou
      return false;
    }
    const pr = ST.progress[P.item.key]; let start = 0;
    if (pr && pr.d && pr.t > 15 && pr.t / pr.d < 0.95 && (P.item.type !== 'tv' || (pr.s === P.s && pr.e === P.e))) start = Math.max(0, Math.min(pr.t, r.duration - 5));
    IP = { id: r.id, base: r.base, duration: r.duration, offset: 0, a: r.defAudio, info: r, ended: false, n: 0, drag: false, url: m.url };
    const sk = start > 0 && r.duration > 0 ? await API.mediaSeek(r.id, start) : { start: 0, ss: 0 };
    P.internal = true; $('#perr').classList.add('hidden'); if (wv) wv.style.visibility = 'hidden';
    $('#ip').classList.remove('hidden'); $('#iaud').classList.toggle('hidden', r.audio.length < 2); $('#imenu').classList.add('hidden');
    $('#ivid').volume = Math.max(0, Math.min(1, parseFloat(localStorage.getItem('cs:vol') ?? '1'))); $('#ivol').value = $('#ivid').volume * 100;
    ipLoad(sk, true); ipWake(); console.error('player: tocando no player interno (' + ipMode() + ')');
    return true;
  } finally { P.ipBusy = false; }
}
function closeInternal() {
  if (!IP) return; const v = $('#ivid'), id = IP.id; clearTimeout(IP.idleT); IP = null;
  try { v.pause(); v.removeAttribute('src'); v.load(); } catch {} API.mediaClose?.(id);
  $('#ip').classList.add('hidden'); $('#ip').classList.remove('idle'); $('#imenu').classList.add('hidden'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (PLAYER) PLAYER.internal = false; if (wv) wv.style.visibility = '';
}
async function autoInternal() {
  if (localStorage.getItem('cs:autoInternal') !== '0' && await startInternal(true)) return;
  await reportUnsupported(); unsupportedBanner();
  if (PLAYER?.why === 'noffmpeg') $('#pff')?.classList.remove('hidden');
}
async function installFfmpeg() {
  const r = await API.installFfmpeg?.();
  if (r?.ok) toast('Instalando o FFmpeg numa janela do Windows. Quando terminar, clique em "Tocar aqui (converter)".');
  else { toast('Não consegui iniciar a instalação automática. Abri a página do FFmpeg.'); API.openApp('https://www.gyan.dev/ffmpeg/builds/'); }
}
// controles do player interno
$('#iplay').onclick = () => { const v = $('#ivid'); v.paused ? v.play() : v.pause(); };
$('#iback').onclick = () => ipSeekTo(ipAbs() - 10); $('#ifwd').onclick = () => ipSeekTo(ipAbs() + 10); $('#ifs').onclick = ipFs;
$('#ivid').onclick = () => { const v = $('#ivid'); v.paused ? v.play() : v.pause(); }; $('#ivid').ondblclick = ipFs;
$('#ivol').oninput = e => { const v = $('#ivid'); v.volume = e.target.value / 100; v.muted = false; localStorage.setItem('cs:vol', String(v.volume)); };
$('#iseek').oninput = e => { if (!IP) return; IP.drag = true; $('#icur').textContent = fmtT(e.target.value / 1000 * IP.duration); };
$('#iseek').onchange = e => { if (!IP) return; IP.drag = false; ipSeekTo(e.target.value / 1000 * IP.duration); };
$('#iaud').onclick = () => { const m = $('#imenu'); if (m.classList.contains('hidden')) { ipBuildMenu(); m.classList.remove('hidden'); } else m.classList.add('hidden'); };
$('#ip').onmousemove = ipWake;
{
  const v = $('#ivid');
  v.addEventListener('play', ipUi); v.addEventListener('pause', () => { ipUi(); ipWake(); }); v.addEventListener('timeupdate', ipTick);
  v.addEventListener('waiting', () => $('#ibuf').classList.remove('hidden')); v.addEventListener('stalled', () => $('#ibuf').classList.remove('hidden'));
  for (const ev of ['playing', 'canplay']) v.addEventListener(ev, () => $('#ibuf').classList.add('hidden'));
  v.addEventListener('ended', () => { if (IP) { IP.ended = true; ipTick(); } });
  v.addEventListener('error', async () => {   // o Chromium não conseguiu tocar nem convertido
    if (!IP) return; const hevcCopy = IP.info.video.codec === 'hevc' && IP.info.mode.video === 'copy';
    if (hevcCopy) {   // a placa/driver anunciou HEVC mas não decodificou: lembra e refaz convertendo
      localStorage.setItem('cs:noHevcCopy', '1'); const t = ipAbs(), url = IP.url, P = PLAYER; closeInternal(); if (P) { P.ipBusy = false; P.resume = t; }
      toast('Esse PC não decodifica HEVC direto. Convertendo…'); if (await startInternal(true) && IP && t > 15) { const sk = await API.mediaSeek(IP.id, t); if (IP) ipLoad(sk, true); } return;
    }
    console.error('player: o player interno falhou (' + ($('#ivid').error?.code ?? '?') + ')'); closeInternal(); toast('Não consegui tocar esse vídeo nem convertendo.'); unsupportedBanner();
  });
}
addEventListener('keydown', e => {   // atalhos do player interno (antes do Modo TV, por isso fica aqui)
  if (!IP || e.target?.matches?.('input[type=text],textarea')) return; const v = $('#ivid'), k = e.key, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (k === ' ' || k === 'k' || k === 'MediaPlayPause') { stop(); v.paused ? v.play() : v.pause(); }
  else if (k === 'ArrowLeft') { stop(); ipSeekTo(ipAbs() - (e.shiftKey ? 60 : 10)); } else if (k === 'ArrowRight') { stop(); ipSeekTo(ipAbs() + (e.shiftKey ? 60 : 10)); }
  else if (k === 'ArrowUp' || k === 'ArrowDown') { stop(); v.volume = Math.max(0, Math.min(1, v.volume + (k === 'ArrowUp' ? 0.05 : -0.05))); $('#ivol').value = v.volume * 100; localStorage.setItem('cs:vol', String(v.volume)); }
  else if (k === 'm') { stop(); v.muted = !v.muted; } else if (k === 'f' || k === 'F') { stop(); ipFs(); }
  ipWake();
}, true);
function unsupportedBanner(reason) {
  const b = $('#perr'); b.classList.remove('hidden'); b.innerHTML = '';
  const reset = () => { $('#perr').classList.add('hidden'); if (PLAYER) { PLAYER.warned = false; PLAYER.srvErrors = 0; } };
  const restart = async () => { toast('Iniciando o servidor…'); const r = await API.stremioStart(); toast(r.ok ? 'Servidor ativo. Recarregando…' : r.how === 'notfound' ? 'Stremio não encontrado neste PC. Instale o Stremio.' : 'Não consegui iniciar o servidor.'); if (r.ok) { $('#psrv').textContent = '● Servidor local ativo'; if (PLAYER) PLAYER.srvUp = true; reset(); wv?.reload(); } };
  const other = () => { closeInternal(); reset(); try { if (wv?.canGoBack()) wv.goBack(); else wv?.reload(); } catch {} };   // volta para a lista de fontes do Stremio
  b.append(el('p', {}, el('b', {}, reason === 'server' ? 'O servidor do Stremio não está respondendo.' : 'Esse vídeo não tocou dentro do app.'), el('br'),
    reason === 'server' ? 'Sem ele, torrents e a conversão de áudio/vídeo não funcionam. Reinicie o servidor ou use o app do Stremio.' : (PLAYER?.why ? 'O servidor do Stremio não conseguiu preparar esse vídeo e a conversão do app também não deu. Veja o motivo abaixo, tente outra fonte ou use o app do Stremio, que tem player próprio.' : 'Fontes 4K, HDR e com áudio Dolby/DTS costumam ser as que falham: o player do app não decodifica esses formatos. Toque no VLC (botão vermelho), tente uma fonte 1080p comum ou use o app do Stremio, que tem player próprio.')),
    PLAYER?.why ? el('p', { id: 'pwhy', style: 'color:#ffb4c0;margin:4px 0 10px;font-size:13px' }, 'Conversão do app: ' + (PLAYER.whyHint === 'network' ? 'não consegui abrir o servidor do vídeo.' : (IP_WHY[PLAYER.why] || 'falhou.')) + (PLAYER.whyDetail ? ' Motivo: ' + PLAYER.whyDetail + '.' : ''), PLAYER.whyHint === 'network' ? el('span', { id: 'pnet' }, el('br'), 'Isso costuma ser bloqueio de rede: provedor, DNS, firewall ou antivírus. Tente trocar o DNS do Windows para 1.1.1.1 ou 8.8.8.8, ligar uma VPN, liberar o CinemaStation/ffmpeg no antivírus ou escolher outra fonte.') : '') : '',
    el('div', { class: 'btns' }, API.mediaOpen ? el('button', { class: 'btn red', id: 'pin', onclick: () => startInternal(false).then(async ok => { if (ok) $('#perr').classList.add('hidden'); else { await reportUnsupported(); unsupportedBanner(); } }) }, '▶ Tocar aqui (converter)') : '', el('button', { class: 'btn ghost hidden', id: 'pff', onclick: installFfmpeg }, 'Instalar o FFmpeg (grátis, 1 clique)'), el('button', { class: 'btn ghost hidden', id: 'pext', onclick: playOutside }, '▶ Tocar no player do PC (VLC/mpv/MPC)'), el('button', { class: 'btn ghost hidden', id: 'pvlc', onclick: installVlc }, 'Instalar o VLC (grátis, 1 clique)'),
      el('button', { class: 'btn ghost', onclick: () => PLAYER?.appUrl && API.openApp(PLAYER.appUrl) }, 'Abrir no app do Stremio'),
      el('button', { class: 'btn ghost', onclick: other }, '↩ Escolher outra fonte'), el('button', { class: 'btn ghost', onclick: restart }, '⟳ Reiniciar servidor'), el('button', { class: 'btn ghost', onclick: copyDiag }, 'Copiar diagnóstico'), el('button', { onclick: () => $('#perr').classList.add('hidden') }, 'Fechar')));
  API.playerMedia?.().then(m => { if (m) $('#pext')?.classList.remove('hidden'); });   // só aparece se o app capturou o endereço do vídeo
  API.hasPlayer?.().then(h => { if (h === false) $('#pvlc')?.classList.remove('hidden'); });   // sem VLC/mpv/MPC instalados: oferece instalar
}
async function playOutside() {
  const m = await API.playerMedia?.(); if (!m) return toast('Ainda não capturei o endereço do vídeo. Clique na fonte de novo e tente em seguida.');
  const r = await API.playExternal(m.url);
  if (r.ok) { toast('Abrindo no ' + r.name + '…'); $('#perr').classList.add('hidden'); }
  else { $('#pvlc')?.classList.remove('hidden'); toast('Você não tem VLC, mpv nem MPC neste PC. Clique em "Instalar o VLC" (grátis).'); }
}
async function installVlc() {
  const r = await API.installVlc?.();
  if (r?.ok) toast('Instalando o VLC numa janela do Windows. Quando terminar, clique em "Tocar no player do PC" de novo.');
  else { toast('Não consegui iniciar a instalação automática. Abri a página do VLC.'); API.openApp('https://www.videolan.org/vlc/'); }
}
// avisos que vêm do processo principal (links abertos por fora, servidor caiu, conversão falhou)
async function playerEvent(ev) {
  if (!PLAYER || !ev) return;
  if (ev.type === 'external') { toast(`Abri ${ev.host || 'um link'} fora do app. Quando confirmar lá, clique em ↻ Recarregar.`); const r = $('#prel'); r.classList.add('hot'); setTimeout(() => r.classList.remove('hot'), 20000); return; }
  if (ev.type === 'server-down') {
    if (NO_STREMIO || !PLAYER.srvUp || PLAYER.srvTried) return; PLAYER.srvTried = true;   // só quando o servidor estava ativo e caiu no meio
    toast('O servidor do Stremio parou. Reiniciando…'); const r = await API.stremioStart();
    if (r.ok) { $('#psrv').textContent = '● Servidor local ativo'; $('#perr').classList.add('hidden'); PLAYER.warned = false; wv?.reload(); } else if (!PLAYER.warned) { PLAYER.warned = true; unsupportedBanner('server'); }
    return;
  }
  if (ev.type === 'transcode-error') { PLAYER.srvErrors = (PLAYER.srvErrors || 0) + 1; if (PLAYER.srvErrors >= 2 && !PLAYER.warned) { PLAYER.warned = true; autoInternal(); } }
}
async function leavePlayer(finished) {
  if (!PLAYER) return; openSeq++; closeInternal(); API.mpvClose?.(); API.playerClear?.(); if (ROOM) roomPlayerClosed(); const P = PLAYER; PLAYER = null; revela(); clearInterval(P.timer); wv?.remove(); wv = null; $('#perr').classList.add('hidden'); $('#player').classList.add('hidden');
  $('#pnext').classList.add('hidden');
  if (P.noTrack) return;
  if (P.item.type === 'tv') { if (['home', 'tv', 'anime'].includes(PAGE)) go(PAGE); return; }
  const ratio = P.prog ? P.prog.t / P.prog.d : 0;
  if (finished === undefined) finished = ratio >= 0.9;
  if (finished) { delete ST.progress[P.item.key]; save(); endScreen(P.item, P.s, P.e, P.prog); } else if (PAGE === 'home') go('home');
}
async function showNextPrompt() {
  revela();
  const P = PLAYER; if (!P) return; const it = P.item; await tvInfo(it); const n = nextEp(it.key), box = $('#pnext'); box.classList.remove('hidden'); box.innerHTML = '';
  if (!n) return box.append(el('p', {}, el('b', {}, 'Série completa!'), el('br'), `Você assistiu todos os episódios de ${it.title}.`), el('div', { class: 'btns' }, el('button', { class: 'btn red', onclick: () => { box.classList.add('hidden'); leavePlayer(false); } }, 'Sair do player')));
  let name = ''; try { const r = await T(`/tv/${it.id}/season/${n.s}`); name = (r.episodes || []).find(x => x.episode_number === n.e)?.name || ''; } catch {}
  let left = 12; const cd = el('span', {}, left), go2 = () => { clearInterval(tm); box.classList.add('hidden'); play(it, n.s, n.e); };
  const tm = setInterval(() => { if (PLAYER !== P) return clearInterval(tm); if (--left <= 0) go2(); else cd.textContent = left; }, 1000);
  box.append(el('p', {}, el('b', {}, `✓ T${P.s}E${P.e} concluído`), el('br'), `Próximo: T${n.s}E${n.e}${name ? ' — ' + name : ''}`), el('div', { class: 'btns' }, el('button', { class: 'btn red', onclick: go2 }, '▶ Próximo agora (', cd, 's)'), el('button', { class: 'btn ghost', onclick: () => { clearInterval(tm); box.classList.add('hidden'); leavePlayer(false); } }, 'Sair do player'), el('button', { onclick: () => { clearInterval(tm); box.classList.add('hidden'); } }, 'Ficar aqui')));
}
$('#pback').onclick = () => leavePlayer();
$('#pdone').onclick = () => { if (PLAYER && PLAYER.item.type === 'tv' && !PLAYER.noTrack) { markEps(PLAYER.item, [[PLAYER.s, PLAYER.e]], true); PLAYER.epMarked = PLAYER.ended = true; delete ST.progress[PLAYER.item.key]; save(); showNextPrompt(); } else leavePlayer(true); };

// ---------- sala de cinema (assistir junto com amigos) ----------
// Não transmite vídeo: cada um toca no próprio Stremio e o app sincroniza play/pause/pular via servidor de salas.
let ROOM = null, HUDSIG = '';
const roomMe = () => { const k = 'roomId:' + (PROFILE?.id || 'x'); let v = localStorage.getItem(k); if (!v) { v = 'u' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem(k, v); } return v; };
const roomCanControl = () => !!ROOM && (ROOM.control === 'all' || ROOM.host === ROOM.you);
const roomSend = o => { try { if (ROOM?.ws?.readyState === 1) ROOM.ws.send(JSON.stringify(o)); } catch {} };
const roomName = id => ROOM?.members.find(m => m.id === id)?.name || 'Alguém';
const ROOM_ERR = { noroom: 'Não achei essa sala. Confira o código.', full: 'A sala está cheia.', timeout: 'O servidor demorou demais para responder. Tente de novo.', conexao: 'Não consegui conectar ao servidor da sala.', id: 'Erro de identificação.' };

// roda dentro do Stremio: liga os "ouvidos" no <video> e devolve estado + eventos do usuário (play/pause/pular)
const ROOM_JS = `(()=>{const v=document.querySelector('video');if(!v)return null;const c=window.__cs||(window.__cs={q:[],ign:0,hv:null});
if(c.hv!==v){c.hv=v;const p=a=>{if(Date.now()<c.ign)return;c.q.push({a:a,t:v.currentTime});};v.addEventListener('play',()=>p('play'));v.addEventListener('pause',()=>p('pause'));v.addEventListener('seeked',()=>p('seek'));}
return {t:v.currentTime,d:v.duration,p:v.paused,q:c.q.splice(0)};})()`;
const roomExec = (act, time) => { if (!wv || (!PLAYER?.mpv && API.mpvOpen && !PLAYER?.mpvFail)) return Promise.resolve(); const t = time != null && Number.isFinite(+time) ? +time : null;
  if (PLAYER?.mpv) {   // comandos vindos da sala não podem voltar como se fossem meus
    if (ROOM) ROOM.evq = Date.now() + 1200;
    const far = t != null && Math.abs((ROOM?.last?.t ?? -9) - t) > 0.4;
    return Promise.resolve(API.mpvCtl(act, far ? t : null));
  }
  try { return wv.executeJavaScript(`(()=>{const v=document.querySelector('video');if(!v)return 0;const c=window.__cs||(window.__cs={q:[],ign:0,hv:null});c.ign=Date.now()+1500;${t != null ? `if(Math.abs(v.currentTime-${t})>0.4)v.currentTime=${t};` : ''}${act === 'play' ? 'v.play().catch(()=>{});' : act === 'pause' ? 'v.pause();' : ''}return 1;})()`).catch(() => {}); } catch { return Promise.resolve(); } };

function roomInfo(R, r) {
  R.code = r.code; R.host = r.host; R.control = r.control; R.members = r.members; R.item = r.item; R.s = r.s; R.e = r.e; R.status = r.status;
}
function roomSocket(R, url, create) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url); R.ws = ws; let done = false, to = 0;
    const fail = why => { if (done) return; done = true; clearTimeout(to); try { ws.close(); } catch {} reject(new Error(why)); };
    to = setTimeout(() => fail('timeout'), 70000);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', id: R.you, name: PROFILE?.name || 'Convidado', create: !!create, room: R.code }));
    ws.onerror = () => fail('conexao'); ws.onclose = () => fail('conexao');
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'error') return fail(m.reason);
      if (m.t === 'welcome' && !done) { done = true; clearTimeout(to); ROOM = R; roomInfo(R, m.room); R.online = true; R.retry = 0; ws.onmessage = e2 => roomMsg(R, e2); ws.onclose = () => roomClosed(R); ws.onerror = () => {}; resolve(); }
    };
  });
}
async function roomJoin(create, code) {
  if (ROOM) return 'ja';
  const url = await API.roomUrl(); if (!url) return 'nourl';
  toast(create ? 'Criando a sala…' : 'Entrando na sala…');
  const slow = setTimeout(() => toast('Acordando o servidor… na primeira vez pode levar até 1 minuto.'), 5000);
  const R = { ws: null, you: roomMe(), code: (code || '').toUpperCase(), host: null, control: 'all', members: [], item: null, s: 1, e: 1, status: 'waiting', quiet: 0, posAt: 0, online: false, wantOpen: true, retry: 0, applying: false, busy: false, last: null };
  try { await roomSocket(R, url, create); } catch (e) { return e.message || 'conexao'; } finally { clearTimeout(slow); }
  if (!R.timer) R.timer = setInterval(roomTick, 350);
  roomUI();
  if (R.item && !create) roomApplyLoad(R.item, R.s, R.e, null, true);   // quem entra com filme rolando abre o mesmo filme
  return 'ok';
}
function roomClosed(R) {
  if (ROOM !== R || !R.wantOpen) return;
  if (R.online) toast('A conexão com a sala caiu. Tentando voltar…');
  R.online = false; roomUI();
  const wait = Math.min(15000, 1500 * (R.retry + 1));
  clearTimeout(R.rt);
  R.rt = setTimeout(async () => {
    if (ROOM !== R) return; R.retry++;
    try { const url = await API.roomUrl(); if (!url) throw new Error('conexao'); await roomSocket(R, url, false); toast('Reconectado à sala '); if (PLAYER?.rd?.ready) roomSend({ t: 'ready' }); roomUI(); }
    catch (e) { if (ROOM !== R) return; if (e.message === 'noroom' || e.message === 'full' || R.retry > 12) { toast('Não consegui voltar para a sala. Você saiu dela.'); return roomLeave(true); } roomClosed(R); }
  }, wait);
}
function roomLeave(silent) {
  const R = ROOM; if (!R) return; R.wantOpen = false; clearTimeout(R.rt); clearInterval(R.cd); clearInterval(R.timer);
  try { R.ws.send(JSON.stringify({ t: 'leave' })); } catch {} try { R.ws.close(); } catch {}
  ROOM = null; HUDSIG = ''; roomUI(); if (!silent) toast('Você saiu da sala.');
}
function roomMsg(R, ev) {
  if (ROOM !== R) return; let m; try { m = JSON.parse(ev.data); } catch { return; }
  switch (m.t) {
    case 'members': {
      const before = new Map(R.members.map(x => [x.id, x])), ids = new Set(m.members.map(x => x.id));
      m.members.forEach(x => { if (!before.has(x.id) && x.id !== R.you) toast(`${x.name} entrou na sala`); });
      before.forEach((x, id) => { if (!ids.has(id) && id !== R.you) toast(`${x.name} saiu da sala`); });
      if (m.host !== R.host && m.host === R.you && R.host) toast('Você agora é o anfitrião da sala');
      R.host = m.host; R.control = m.control; R.members = m.members; roomUI(); break;
    }
    case 'load': R.members = m.members || R.members; roomApplyLoad(m.item, m.s, m.e, m.by); break;
    case 'ctl': roomOnCtl(m); break;
    case 'tick': R.status = m.status; R.tk = { time: m.time, at: Date.now() }; roomOnTick(m); break;
    case 'chat': roomChatAdd(m); break;
    case 'react': roomFly(m); break;
  }
}
async function roomApplyLoad(item, s, e, by, keep) {
  const R = ROOM; if (!R || !item) return;
  if (!keep) R.tk = null; R.item = item; R.s = s; R.e = e; R.last = null; R.quiet = Date.now() + 2500; if (!keep) R.status = 'waiting';
  if (by && by !== R.you) toast(`${roomName(by)} escolheu: ${item.title}${item.type === 'tv' ? ` · T${s}E${e}` : ''}`);
  const en = $('#end'); if (en && !en.classList.contains('hidden')) { en.classList.add('hidden'); en.innerHTML = ''; }
  closeModal(); HUDSIG = '';
  if (PLAYER && PLAYER.item.key === item.key && PLAYER.s === s && PLAYER.e === e) return roomUI();
  R.applying = true; try { await play(item, s, e); } finally { R.applying = false; }
  roomUI();
}
function roomPlay(it, s, e) {   // chamado pelo play() quando se está em uma sala
  if (!roomCanControl()) return toast('Nesta sala só o anfitrião escolhe o título.');
  if (!ROOM.online) return toast('Sem conexão com a sala agora. Aguarde reconectar.');
  const chave = `${it.key}:${s}:${e}`; if (ROOM.sent === chave && Date.now() - ROOM.sentAt < 6000) return;
  ROOM.sent = chave; ROOM.sentAt = Date.now();
  toast('Abrindo para a sala…'); roomSend({ t: 'load', item: slim(it), s, e });
}
function roomCount(sec, done) {
  const R = ROOM, c = $('#rcount'); if (!R) return; clearInterval(R.cd); let n = Math.max(1, Math.round(sec));
  c.classList.remove('hidden'); c.textContent = n; roomOsd(`Começando em ${n}`, 1100);
  R.cd = setInterval(() => { n--; if (n <= 0) { clearInterval(R.cd); c.textContent = 'Já!'; setTimeout(() => c.classList.add('hidden'), 800); done(); roomOsd('Já!', 800); } else { c.textContent = n; roomOsd(`Começando em ${n}`, 1100); } }, 1000);
}
function roomOnCtl(m) {
  const R = ROOM; if (!R) return; R.quiet = Date.now() + 3000; R.evq = Date.now() + 500;
  if (m.act === 'play') R.status = 'playing'; else if (m.act === 'pause') R.status = 'paused';
  if (m.by && m.by !== R.you && m.in === 0) roomNote(`${roomName(m.by)}: ${m.act === 'play' ? '▶ deu play' : m.act === 'pause' ? 'pausou' : 'pulou para ' + Math.floor(m.time / 60) + ':' + String(Math.floor(m.time % 60)).padStart(2, '0')}`);
  if (!PLAYER || !wv) return;
  const u = R.last; if (!(m.in > 0) && m.act !== 'play' && u?.d > 0 && u.t / u.d >= 0.93 && m.time / u.d >= 0.85) return;   // nos créditos, não me puxam
  if (m.in > 0) { roomExec('pause', m.time); roomCount(m.in / 1000, () => { R.status = 'playing'; R.quiet = Date.now() + 800; R.evq = Date.now() + 300; roomExec('play', null); }); HUDSIG = ''; roomHud(); }
  else roomExec(m.act === 'seek' ? 'seek' : m.act, m.time);
}
function roomOnTick(m) {   // correção de atraso: o anfitrião é a referência
  const R = ROOM; if (!R || !PLAYER || !wv || R.host === R.you || Date.now() < R.quiet) return;
  const r = R.last; if (!r || !(r.d > 0) || R.status === 'waiting' || !PLAYER.rd?.ready) return;
  if (r.t / r.d >= 0.93 && m.time / r.d >= 0.85) return;
  if (Math.abs(r.t - m.time) > 2.5) roomExec(m.status === 'playing' ? 'play' : 'pause', m.time);
  else if (m.status === 'playing' && r.p) roomExec('play', null);
  else if (m.status === 'paused' && !r.p) roomExec('pause', null);
}
const roomOsd = (texto, ms) => { if (PLAYER?.mpv) API.mpvCtl('msg', texto, ms); };
async function lerVideo(P) {
  if (P.auto || P.mpvBusy) return null;   // ainda procurando a fonte
  if (!P.mpv) return API.mpvOpen && !P.mpvFail ? null : wv.executeJavaScript(ROOM_JS);
  const st = await API.mpvState(); if (!st) return null;
  const antes = P.mp, q = [];
  P.mp = { p: st.p, seeks: st.seeks };
  if (antes) {
    if (antes.seeks !== st.seeks) q.push({ a: 'seek', t: st.t });
    if (antes.p !== st.p) q.push({ a: st.p ? 'pause' : 'play', t: st.t });
  }
  return { t: st.t, d: st.d, p: st.p, e: st.e, q };
}
async function roomTick() {
  const R = ROOM, P = PLAYER; if (!R || !P || !wv || R.busy) return; R.busy = true;
  try {
    const r = await lerVideo(P); if (ROOM !== R || PLAYER !== P || !r) return;
    R.last = r; const d = (P.rd ||= { ready: false });
    if (!d.ready) {   // o vídeo acabou de abrir: pausa e avisa a sala que está pronto
      if (r.d > 0 && isFinite(r.d)) { d.ready = true; R.quiet = R.evq = Date.now() + 1600; if (R.status === 'playing' && R.tk) await roomExec('play', R.tk.time + (Date.now() - R.tk.at) / 1000);
        else await roomExec('pause', null);
        roomSend({ t: 'ready' }); HUDSIG = ''; roomHud(); }
      return;
    }
    if (r.e || (r.d > 0 && r.d - r.t < 3)) { roomHud(); return; }   // meu filme acabou: a pausa do final não vai para a sala
    for (const ev of r.q) {
      if (Date.now() < (R.evq || 0)) continue;
      if (R.status === 'waiting') {   // apertar play antes de começar = pedir para começar
        if (ev.a === 'play') { await roomExec('pause', null); if (roomCanControl()) { roomSend({ t: 'start', time: r.t }); R.quiet = Date.now() + 1500; } else toast('Aguarde: o anfitrião começa a sessão.'); }
        continue;
      }
      if (!roomCanControl()) { if (Date.now() - (R.warnAt || 0) > 6000) { R.warnAt = Date.now(); toast('Nesta sala só o anfitrião controla o vídeo.'); } continue; }
      roomSend({ t: 'ctl', act: ev.a, time: ev.t }); if (ev.a === 'play') R.status = 'playing'; else if (ev.a === 'pause') R.status = 'paused'; R.quiet = Date.now() + 3000;
    }
    if (R.host === R.you && R.status !== 'waiting' && r.d > 0 && Date.now() - R.posAt > 2500 && Date.now() >= R.quiet + 1000) { R.posAt = Date.now(); roomSend({ t: 'pos', time: r.t, playing: !r.p }); }
    roomHud();
  } catch {} finally { R.busy = false; }
}
function roomPlayerClosed() {
  const R = ROOM; if (!R) return; roomSend({ t: 'ready', on: false }); clearInterval(R.cd); HUDSIG = '';
  for (const s of ['#rcount', '#rhud', '#rbtn', '#rpanel']) $(s)?.classList.add('hidden');
}

// ----- interface da sala dentro do player -----
function roomPanel() {
  const p = $('#rpanel'); if (p.dataset.built) return p; p.dataset.built = '1';
  const inp = el('input', { placeholder: 'Escreva para a sala…', maxlength: '300', onkeydown: e => { e.stopPropagation(); if (e.key === 'Enter' && inp.value.trim()) { roomSend({ t: 'chat', text: inp.value.trim() }); inp.value = ''; } } });
  p.append(el('div', { class: 'rhead' }, el('b', { id: 'rtitle' }), el('span', { class: 'sp' }), el('button', { onclick: () => p.classList.add('hidden') }, '✕')), el('div', { class: 'rmem', id: 'rmem' }), el('div', { class: 'rlog', id: 'rlog' }),
    el('div', { class: 'remo' }, ...['🍿', '😂', '😱', '😭', '👏', '❤️'].map(x => el('button', { onclick: () => roomSend({ t: 'react', emoji: x }) }, x))), inp);
  return p;
}
function roomNote(t) { roomOsd(t, 3500); const f = $('#rfloat'); if (!f) return; const d = el('div', { class: 'rbub sys' }, t); f.append(d); setTimeout(() => d.remove(), 3500); }
function roomChatAdd(m) {
  roomPanel(); const log = $('#rlog'), me = m.from === ROOM.you; if (!me) roomOsd(`${m.name}: ${m.text}`, 6000);
  log.append(el('div', { class: 'rline' + (me ? ' me' : '') }, el('b', {}, m.name + ': '), m.text)); while (log.children.length > 80) log.firstChild.remove(); log.scrollTop = log.scrollHeight;
  if (!me && PLAYER && $('#rpanel').classList.contains('hidden')) { const d = el('div', { class: 'rbub' }, el('b', {}, m.name + ': '), m.text); $('#rfloat').append(d); setTimeout(() => d.remove(), 7000); }
}
function roomFly(m) { const d = el('div', { class: 'rfly', style: `left:${8 + Math.random() * 78}%` }, m.emoji, el('small', {}, m.name)); $('#rfloat').append(d); setTimeout(() => d.remove(), 3300); }
function roomHud() {
  const h = $('#rhud'), rb = $('#rbtn'), on = !!(ROOM && PLAYER); rb.classList.toggle('hidden', !on);
  if (!on || ROOM.status !== 'waiting') { if (HUDSIG) { HUDSIG = ''; h.classList.add('hidden'); } return; }
  const live = ROOM.members.filter(m => !m.off), ready = live.filter(m => m.ready), waiting = live.filter(m => !m.ready).map(m => m.name), mine = !!PLAYER.rd?.ready, ctl = roomCanControl();
  const sig = [mine, ready.length, live.length, waiting.join(','), ctl, !!PLAYER.mpv].join('|'); if (sig === HUDSIG) return; HUDSIG = sig;
  roomOsd(`Sala ${ROOM.code} · ${ready.length}/${live.length} prontos${waiting.length ? ' · esperando ' + waiting.join(', ') : ''}\n${ctl ? 'Aperte play para começar para todos' : 'O anfitrião começa a sessão'}`, 600000);
  h.innerHTML = ''; h.classList.remove('hidden');
  h.append(el('b', {}, mine ? 'Seu vídeo está pronto' : 'Escolha uma fonte no Stremio e dê play'), el('small', {}, `${ready.length}/${live.length} prontos${waiting.length ? ' · esperando ' + waiting.join(', ') : ''}`),
    ctl ? el('button', { class: 'btn red', onclick: () => roomSend({ t: 'start', time: ROOM.last && isFinite(ROOM.last.t) ? ROOM.last.t : 0 }) }, '▶ Começar para todos') : el('small', {}, 'O anfitrião começa a sessão.'));
}
function roomUI() {
  const b = $('#roombtn'); if (b) { b.replaceChildren(icon('room'), ROOM ? ' ' + ROOM.code : ''); b.classList.toggle('on', !!ROOM); b.style.width = ROOM ? 'auto' : ''; b.style.padding = ROOM ? '0 12px' : ''; b.style.fontSize = ROOM ? '15px' : ''; }
  if (!ROOM) { for (const s of ['#rpanel', '#rhud', '#rcount', '#rbtn']) $(s)?.classList.add('hidden'); return; }
  roomPanel(); $('#rtitle').textContent = `Sala ${ROOM.code}${ROOM.online ? '' : ' · reconectando…'}`;
  const mem = $('#rmem'); mem.innerHTML = ''; ROOM.members.forEach(m => mem.append(el('span', { class: 'rchip' + (m.off ? ' off' : '') }, (m.host ? '' : '') + m.name + (ROOM.status === 'waiting' && ROOM.item && m.ready ? ' ✓' : ''))));
  if (document.querySelector('#modal .roomm')) roomModal(); roomHud();
}

// ----- janela da sala (criar / entrar / gerenciar) -----
async function roomModal() {
  const m = $('#modal'); m.classList.remove('hidden'); m.innerHTML = ''; m.onclick = e => { if (e.target === m) closeModal(); };
  const note = t => el('div', { style: 'color:var(--mut);font-size:13px;line-height:1.5;margin:6px 0' }, t), box = el('div', { class: 'cedit roomm' });
  m.append(el('div', { class: 'mbox' }, el('button', { class: 'mclose', onclick: closeModal }, '✕'), box));
  if (!ROOM) {
    const url = await API.roomUrl(), codeIn = el('input', { placeholder: 'Código da sala (ex.: K7QF)', maxlength: '6', style: 'text-transform:uppercase;flex:1', onkeydown: e => { e.stopPropagation(); if (e.key === 'Enter') enter(false); } });
    const enter = async create => { if (!create && !codeIn.value.trim()) return toast('Digite o código da sala.'); const r = await roomJoin(create, codeIn.value.trim()); if (r === 'ok') { toast(create ? 'Sala criada! Passe o código para os amigos.' : 'Você entrou na sala!'); roomModal(); } else if (r === 'nourl') roomModal(); else if (r !== 'ja') toast(ROOM_ERR[r] || 'Não consegui entrar na sala.'); };
    box.append(el('h2', {}, 'Sala de cinema'), note('Assistam juntos: cada um toca o filme no próprio PC (com o Stremio funcionando) e o CinemaStation deixa todo mundo sincronizado: play, pause e pular.'));
    if (!url) {
      const u = el('input', { placeholder: 'wss://seu-servidor.onrender.com', style: 'flex:1' });
      box.append(note('Falta o endereço do servidor de salas. Cole aqui (você só faz isso uma vez; seus amigos recebem sozinhos pela atualização).'), el('div', { class: 'crow' }, u, el('button', { class: 'btn red', onclick: async () => { const v = u.value.trim(); if (!/^wss?:\/\//.test(v)) return toast('O endereço precisa começar com wss://'); await API.roomSetUrl(v); toast('Endereço salvo'); roomModal(); } }, 'Salvar')));
      return;
    }
    box.append(el('div', { class: 'crow' }, el('button', { class: 'btn red', onclick: () => enter(true) }, '＋ Criar sala')), el('div', { class: 'crow' }, codeIn, el('button', { onclick: () => enter(false) }, 'Entrar')), note('Na primeira vez do dia o servidor pode levar até 1 minuto para acordar.'));
    return;
  }
  const R = ROOM, host = R.host === R.you;
  box.append(el('h2', {}, `Sala ${R.code}`), note(R.online ? 'Passe esse código para os amigos: botão da sala, no topo → Entrar.' : 'Reconectando ao servidor…'),
    el('div', { class: 'crow' }, el('button', { class: 'btn white', onclick: () => { try { navigator.clipboard.writeText(R.code).then(() => toast('Código copiado'), () => toast('Código: ' + R.code)); } catch { toast('Código: ' + R.code); } } }, 'Copiar código')),
    el('div', { class: 'rmem big' }, ...R.members.map(x => el('span', { class: 'rchip' + (x.off ? ' off' : '') }, (x.host ? '' : '') + x.name + (x.id === R.you ? ' (você)' : '') + (x.off ? ' · off' : '')))));
  if (R.item) box.append(note(`Na sala agora: ${R.item.title}${R.item.type === 'tv' ? ` · T${R.s}E${R.e}` : ''}`), el('div', { class: 'crow' }, el('button', { class: 'btn red', onclick: () => roomApplyLoad(R.item, R.s, R.e, null, true) }, '▶ Abrir na minha tela')));
  box.append(note(roomCanControl() ? 'Para escolher o que assistir: abra um filme ou série e clique em Assistir. Abre para todo mundo da sala.' : 'O anfitrião escolhe o que assistir; o filme abre sozinho aqui.'));
  const row = el('div', { class: 'crow', style: 'flex-wrap:wrap' });
  if (host) row.append(el('button', { onclick: () => { roomSend({ t: 'control', mode: R.control === 'all' ? 'host' : 'all' }); } }, R.control === 'all' ? 'Controle: todos (tocar para só eu)' : 'Controle: só o anfitrião (tocar para todos)'));
  row.append(el('button', { style: 'color:#ff6b81', onclick: () => { roomLeave(); roomModal(); } }, 'Sair da sala'));
  box.append(row);
}

// ---------- tela de fim ----------
const TAGS = ['Obra-prima', 'Emocionante', 'Divertido', 'Tenso', 'Lento', 'Surpreendente', 'Reassistiria', 'Decepcionou'];
function ticketData(it, s, e, rating) {
  const n = LBW.length + Object.values(ST.seen).filter(x => !x.lb).length + 1, rows = 'ABCDEFGHJKLMN';
  return { key: it.key, title: it.title + (it.type === 'tv' ? ` · T${s}E${e}` : ''), year: it.year, poster: posterSrc(it) || '', date: new Date().toISOString(), seat: `FILEIRA ${rows[Math.floor(Math.random() * rows.length)]} · POLTRONA ${1 + Math.floor(Math.random() * 24)}`, room: 'SALA ' + (1 + Math.floor(Math.random() * 9)), no: n, rating: rating || 0 };
}
function ticketEl(t) {
  const d = new Date(t.date), fmt = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return el('div', { class: 'ticket' }, el('div', { class: 'tp', style: t.poster ? `background-image:url("${t.poster}")` : `background-image:linear-gradient(160deg,hsl(${hash(t.title) % 360},50%,30%),#111)` }),
    el('div', { class: 'tb' }, el('small', {}, 'CINEMASTATION · INGRESSO'), el('div', { class: 'no' }, 'Nº ' + t.no), el('h3', {}, t.title), el('div', { class: 'tl' }, fmt, el('br'), t.room + ' · ' + t.seat, el('br'), t.rating ? 'NOTA ' + '★'.repeat(Math.floor(t.rating)) + (t.rating % 1 ? '½' : '') : 'ADMITE UMA PESSOA'),));
}
async function saveTicketPng(t) {
  const c = document.createElement('canvas'); c.width = 1000; c.height = 400; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 1000, 400); gr.addColorStop(0, '#f3e3b8'); gr.addColorStop(1, '#e0c27a'); g.fillStyle = gr; g.beginPath(); g.roundRect(0, 0, 1000, 400, 26); g.fill();
  g.fillStyle = '#222'; g.fillRect(0, 0, 270, 400);
  if (t.poster) await new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { const r = Math.max(270 / im.width, 400 / im.height); g.drawImage(im, (270 - im.width * r) / 2, (400 - im.height * r) / 2, im.width * r, im.height * r); res(); }; im.onerror = res; im.src = t.poster; });
  g.setLineDash([10, 8]); g.strokeStyle = '#2a1d0888'; g.lineWidth = 3; g.beginPath(); g.moveTo(270, 20); g.lineTo(270, 380); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#2a1d08'; g.font = 'bold 15px sans-serif'; g.fillText('C I N E M A S T A T I O N  ·  I N G R E S S O', 305, 55);
  g.font = 'bold 44px sans-serif'; let y = 120; const words = t.title.split(' '); let line = ''; for (const w of words) { if (g.measureText(line + ' ' + w).width > 600 && line) { g.fillText(line, 305, y); y += 50; line = w; } else line = (line + ' ' + w).trim(); } g.fillText(line, 305, y);
  const d = new Date(t.date); g.font = '600 22px sans-serif'; g.fillText(d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), 305, 300); g.fillText(t.room + ' · ' + t.seat, 305, 335);
  g.fillStyle = '#a33'; g.font = '900 22px sans-serif'; g.fillText('Nº ' + t.no, 880, 55); if (t.rating) { g.fillStyle = '#7a5a10'; g.font = '28px sans-serif'; g.fillText('★'.repeat(Math.floor(t.rating)) + (t.rating % 1 ? '½' : ''), 305, 372); }
  try { await API.saveTicket(c.toDataURL('image/png'), 'Ingresso - ' + t.title); toast('Ingresso salvo na pasta Imagens/CinemaStation '); } catch { toast('Não consegui salvar o ingresso.'); }
}
async function endScreen(it, s, e, prog) {
  const E = $('#end'); E.classList.remove('hidden'); E.innerHTML = ''; E.scrollTop = 0;
  let rating = 0, review = '', tags = new Set(); const ticket = ticketData(it, s, e, 0);
  const tk = el('div', {}), setTicket = () => { tk.innerHTML = ''; ticket.rating = rating; tk.append(ticketEl(ticket)); }; setTicket();
  const chips = el('div', { class: 'chips' }, ...TAGS.map(t => el('button', { onclick: ev => { tags.has(t) ? tags.delete(t) : tags.add(t); ev.target.classList.toggle('on'); } }, t)));
  const ta = el('textarea', { placeholder: 'Uma frase para lembrar desse filme (opcional)...' });
  const total = LBW.length + Object.values(ST.seen).filter(x => !x.lb).length;
  const recs = el('div', { class: 'minirow' });
  // terminou o filme: já entra nos assistidos e nos ingressos, mesmo sem nota
  const antes = ST.seen[it.key]; keep(it);
  ST.seen[it.key] = { ...antes, date: localDate(), runtime: Math.round((prog?.d || 0) / 60) || CAT[it.key]?.runtime || 0, finishedAt: Date.now(), at: Date.now() };
  delete ST.progress[it.key];
  const salvo = { ...ticket }; ST.tickets.push(salvo); save(); refreshBadges(it.key); trophyCheck();
  const fecha = () => { E.classList.add('hidden'); E.innerHTML = ''; if (PAGE === 'home') go('home'); };
  const done = el('button', { class: 'btn red', onclick: () => {
    review = ta.value.trim(); keep(it); const rt = Math.round((prog?.d || 0) / 60) || CAT[it.key]?.runtime || 0;
    ST.seen[it.key] = { ...ST.seen[it.key], rating: rating || antes?.rating || 0, review: review || antes?.review || '', tags: tags.size ? [...tags] : antes?.tags || [], runtime: rt, ...(it.type === 'tv' ? { ep: `T${s}E${e}` } : {}) };
    salvo.rating = rating; save(); refreshBadges(it.key); E.classList.add('hidden'); E.innerHTML = ''; toast('Salvo no seu diário '); trophyCheck(); ensureRating(it, true); if (PAGE === 'home') go('home');
  } }, 'Concluir e salvar no diário');
  E.append(el('div', { class: 'bd', style: bgStyle(it.backdrop || it.poster) }), el('div', { class: 'grain' }), el('div', { class: 'endc' },
    el('div', { class: 'fim' }, 'FIM'), el('div', { class: 'lead' }, 'Você assistiu ', el('b', {}, it.title)),
    el('div', { class: 'stage' }, tk, el('div', {}, el('div', { style: 'color:var(--mut);margin-bottom:6px' }, 'Qual a sua nota?'), stars(0, v => { rating = v; setTicket(); }), chips, ta,
      el('div', { class: 'stats' }, `Esse é o seu filme nº ${total + 1} no diário. ${CAT[it.key]?.runtime ? '' : ''}`), el('div', { class: 'endacts' }, done, el('button', { class: 'btn ghost', onclick: () => saveTicketPng({ ...ticket, rating }) }, 'Salvar ingresso'), el('button', { class: 'btn ghost', onclick: fecha }, 'Fechar')))),
    el('div', { class: 'nextup' }, el('h3', {}, 'Para a próxima sessão'), recs)));
  const r = await T(`/${it.type}/${it.id}/recommendations`);
  doMeuGosto(r.results || []).filter(x => x.poster_path || window.__mock).slice(0, 8).forEach(x => { const c = card(norm(x, it.type)); c.onclick = () => { E.classList.add('hidden'); E.innerHTML = ''; openDetails(norm(x, it.type)); }; recs.append(c); });
  if (!recs.children.length) recs.parentElement.remove();
}

// ---------- importação do Letterboxd ----------
let importing = false;
async function importLB() {
  if (importing) return; importing = true;
  const jobs = [...LBW.map(r => [r, 'seen']), ...LBL.map(r => [r, 'list'])].filter(([r]) => !((r.name + '|' + r.year) in ST.resolve));
  if (!jobs.length) { importing = false; afterImport(); return; } let done = 0, fail = 0; const pill = $('#pill'); pill.classList.remove('hidden');
  const worker = async () => {
    while (jobs.length && fail < 6) {
      const [r, kind] = jobs.shift(), k = r.name + '|' + r.year;
      try {
        let res = await T('/search/movie', { query: r.name, year: r.year || '' }); if (res.error) throw new Error(res.error);
        let m = (res.results || [])[0]; if (!m && r.year) { const r2 = await T('/search/movie', { query: r.name }); m = (r2.results || [])[0]; }
        if (!m) ST.resolve[k] = null; else {
          const it = norm(m, 'movie'); ST.resolve[k] = it.key; ST.items[it.key] = { ...(ST.items[it.key] || {}), ...slim(it) };
          if (kind === 'seen') { if (!ST.seen[it.key]) ST.seen[it.key] = { date: r.date, lb: true }; } else if (!ST.list.includes(it.key) && !ST.seen[it.key]) ST.list.push(it.key);
        }
      } catch { fail++; jobs.unshift([r, kind]); await new Promise(r => setTimeout(r, 1500)); continue; }
      done++; pill.textContent = `Importando seu Letterboxd… ${done}/${done + jobs.length}`; if (done % 40 === 0) save();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]); save();
  pill.textContent = fail >= 6 ? 'Importação pausada (sem conexão com o TMDB)' : 'Letterboxd importado ✓'; setTimeout(() => pill.classList.add('hidden'), 3500); importing = false;
  afterImport(); if (PAGE === 'diary' || PAGE === 'list' || PAGE === 'home') go(PAGE, QUERY);
}

// ---------- troféus (platinas) ----------
const GEN = [['Ação', 28, ''], ['Aventura', 12, ''], ['Animação', 16, ''], ['Comédia', 35, ''], ['Crime', 80, ''], ['Documentário', 99, ''], ['Drama', 18, ''], ['Fantasia', 14, ''], ['Terror', 27, ''], ['Mistério', 9648, ''], ['Romance', 10749, ''], ['Ficção científica', 878, ''], ['Suspense', 53, ''], ['Guerra', 10752, ''], ['Faroeste', 37, '']];
function trophySvg(tier, ic = '') {
  const g = 'url(#tg-' + (tier === 'platinum' ? 'silver' : tier) + ')', em = false ? `<text x="50" y="${tier === 'platinum' ? 49 : 43}" font-size="${tier === 'platinum' ? 28 : 24}" text-anchor="middle" style="filter:drop-shadow(0 1px 1px #0006)">${ic}</text>` : '';
  if (tier === 'platinum') return `<svg viewBox="0 0 100 100"><path d="M50 84C24 80 12 56 16 18 24 34 32 46 46 62Z" fill="${g}"/><path d="M50 84C76 80 88 56 84 18 76 34 68 46 54 62Z" fill="${g}"/><path d="M44 74H56L59 90H41Z" fill="${g}"/><path d="M26 90H74L69 98H31Z" fill="${g}"/><circle cx="50" cy="40" r="27" fill="url(#tg-blue)" stroke="#d6ecff" stroke-width="2.5"/><ellipse cx="41" cy="27" rx="13" ry="7" fill="#fff" opacity=".35" transform="rotate(-25 41 27)"/>${em}</svg>`;
  return `<svg viewBox="0 0 100 100"><path d="M24 20H9C9 44 20 52 35 54" fill="none" stroke="${g}" stroke-width="7" stroke-linecap="round"/><path d="M76 20H91C91 44 80 52 65 54" fill="none" stroke="${g}" stroke-width="7" stroke-linecap="round"/><path d="M20 12H80C80 46 68 62 50 64 32 62 20 46 20 12Z" fill="${g}"/><path d="M26 16C27 40 34 52 46 58 34 50 28 38 26 16Z" fill="#fff" opacity=".35"/><rect x="43" y="62" width="14" height="16" fill="${g}"/><path d="M28 82H72L67 94H33Z" fill="${g}"/>${em}</svg>`;
}
const iconEl = (tier, ic = '', size) => { const d = el('div', { class: 'ticon', style: size ? `width:${size}px;height:${size}px` : '' }); d.innerHTML = trophySvg(tier, ic); return d; };
const TIER = { bronze: { n: 'Bronze', pts: 15 }, silver: { n: 'Prata', pts: 30 }, gold: { n: 'Ouro', pts: 90 }, platinum: { n: 'Platina', pts: 180 } };
const TNAMES = ['Iniciado', 'Aficionado', 'Mestre', 'Lenda'];
const SAGAS = ['Star Wars Collection', 'Harry Potter Collection', 'The Lord of the Rings Collection', 'The Hobbit Collection', 'Indiana Jones Collection', 'Back to the Future Collection', 'The Matrix Collection', 'The Dark Knight Collection', 'Toy Story Collection', 'Alien Collection', 'Jurassic Park Collection', 'Mad Max Collection', 'John Wick Collection', 'Rocky Collection', 'Mission: Impossible Collection', 'James Bond Collection', 'Pirates of the Caribbean Collection', 'The Godfather Collection', 'Terminator Collection', 'Die Hard Collection', 'X-Men Collection', 'Spider-Man Collection', 'Planet of the Apes Collection', 'Rambo Collection', ..."Avatar;Avengers;Iron Man;Captain America;Thor;Guardians of the Galaxy;Ant-Man;Black Panther;Doctor Strange;Deadpool;Superman;Batman;Wonder Woman;Shazam;Aquaman;Venom;Transformers;Fast and the Furious;The Hunger Games;Twilight;Divergent;The Maze Runner;Fantastic Beasts;The Chronicles of Narnia;Dune;Blade Runner;Predator;RoboCop;Ghostbusters;Men in Black;Bad Boys;Lethal Weapon;Beverly Hills Cop;Rush Hour;Taken;The Equalizer;Kingsman;The Bourne;Ocean's;Sherlock Holmes;Kill Bill;The Expendables;The Mummy;National Treasure;Night at the Museum;Shrek;Kung Fu Panda;Madagascar;How to Train Your Dragon;Despicable Me;Ice Age;Cars;The Incredibles;Frozen;Monsters, Inc.;Finding Nemo;Inside Out;Hotel Transylvania;Cloudy with a Chance of Meatballs;Rio;The Lion King;Sonic the Hedgehog;The Conjuring;Annabelle;Insidious;Saw;Scream;Halloween;Friday the 13th;A Nightmare on Elm Street;Final Destination;Paranormal Activity;The Purge;A Quiet Place;Evil Dead;It;Resident Evil;Underworld;Child's Play;American Pie;The Hangover;Scary Movie;Grown Ups;Legally Blonde;Bridget Jones;Home Alone;Jumanji;Paddington;Karate Kid;Creed;Ip Man;Gremlins;Jaws;Now You See Me;Knives Out;Before Sunrise;Minha Mãe é uma Peça;Tropa de Elite;Se Eu Fosse Você;De Pernas pro Ar;Até que a Sorte nos Separe".split(';')];
const ruleFn = r => (it, k) => {
  const im = ST.imdb[k], my = ST.seen[k]?.rating;
  if (r.imdbLt != null && !(im != null && im < r.imdbLt)) return false;
  if (r.imdbGte != null && !(im != null && im >= r.imdbGte)) return false;
  if (r.genre && !it.genres?.includes(r.genre)) return false;
  if (r.decade && !(it.year >= r.decade && it.year < r.decade + 10)) return false;
  if (r.myGte != null && !(my != null && my >= r.myGte)) return false;
  if (r.myLte != null && !(my != null && my <= r.myLte)) return false;
  return true;
};
function describeRule(r, goal) {
  const gn = r.genre ? GEN.find(g => g[1] === r.genre)?.[0] : '', p = [];
  if (gn) p.push('de ' + gn); if (r.decade) p.push('dos anos ' + r.decade);
  if (r.imdbLt != null) p.push(`com nota IMDb abaixo de ${r.imdbLt}`); if (r.imdbGte != null) p.push(`com nota IMDb ${r.imdbGte} ou mais`);
  if (r.myGte != null) p.push(`que você avaliou com ${r.myGte}★ ou mais`); if (r.myLte != null) p.push(`que você avaliou com ${r.myLte}★ ou menos`);
  return `Assista ${goal} ${goal === 1 ? 'filme' : 'filmes'} ${p.join(' ')}`.trim();
}
const PRESETS = [
  ['Curioso do ruim', 'bronze', 3, { imdbLt: 4 }, '', 'sofredor', 'Sofredor'], ['Calejado', 'silver', 5, { imdbLt: 4 }, '', 'sofredor', 'Sofredor'], ['Resistente', 'gold', 7, { imdbLt: 4 }, '', 'sofredor', 'Sofredor'], ['Sofredor', 'platinum', 10, { imdbLt: 4 }, '', 'sofredor', 'Sofredor'],
  ['Mártir do cinema', 'platinum', 3, { imdbLt: 3 }, '', 'martir', 'Mártir do cinema'],
  ['Sem medo do trash', 'bronze', 5, { imdbLt: 5 }, '', 'trash', 'Rei do trash'], ['Rei do trash', 'silver', 15, { imdbLt: 5 }, '', 'trash', 'Rei do trash'], ['Lenda do trash', 'platinum', 40, { imdbLt: 5 }, '', 'trash', 'Rei do trash'],
  ['Bom gosto', 'bronze', 10, { imdbGte: 8 }, '', 'elite', 'Alta cultura'], ['Paladar refinado', 'silver', 25, { imdbGte: 8 }, '', 'elite', 'Alta cultura'], ['Elitista', 'gold', 50, { imdbGte: 8 }, '', 'elite', 'Alta cultura'], ['Só obra-prima', 'platinum', 100, { imdbGte: 8 }, '', 'elite', 'Alta cultura'],
  ['Advogado do diabo', 'gold', 5, { myGte: 4.5, imdbLt: 6 }, '', 'advogado', 'Advogado do diabo'], ['Defensor do indefensável', 'platinum', 10, { myGte: 4.5, imdbLt: 6 }, '', 'advogado', 'Advogado do diabo'],
  ['Contra a corrente', 'silver', 3, { myLte: 1.5, imdbGte: 7.5 }, '', 'corrente', 'Contra a corrente'],
];
const longestStreak = dates => { let best = 0, cur = 0, prev = null; for (const x of [...new Set(dates)].sort()) { const t = Date.parse(x + 'T00:00:00Z'); cur = prev !== null && t - prev === 86400000 ? cur + 1 : 1; best = Math.max(best, cur); prev = t; } return best; };
function buildTrophies() {
  const T = [], items = Object.keys(ST.seen).map(k => ST.items[k]).filter(Boolean), n = Object.keys(ST.seen).length;
  const add = (id, cat, tier, name, desc, cur, goal, icon, saga, match, grp, gname, gicon, unit) => T.push({ id, cat, tier, name, desc, cur: Math.min(cur, goal), goal, icon, saga, match, got: cur >= goal, grp: grp || id, gname: gname || name, gicon: gicon || icon, unit: unit || '' });
  const ladder = (cat, grp, gname, gicon, unit, cur, tiers, descFn, match) => tiers.forEach(([goal, name, tier]) => add(`${grp}_${goal}`, cat, tier, name, descFn(goal), cur, goal, gicon, null, match, grp, gname, gicon, unit));
  const countBy = f => items.filter(i => f(i, i.key)).length;
  const dates = Object.values(ST.seen).map(x => x.date).filter(Boolean), byDay = {}, byYear = {}; dates.forEach(d => { byDay[d] = (byDay[d] || 0) + 1; byYear[d.slice(0, 4)] = (byYear[d.slice(0, 4)] || 0) + 1; });
  const mv = items.filter(i => i.type === 'movie'), mins = mv.reduce((a, i) => a + (ST.rt[i.key] || ST.seen[i.key]?.runtime || 0), 0), epics = mv.filter(i => (ST.rt[i.key] || 0) >= 180).length;
  // marcos
  ladder('marcos', 'filmes', 'Filmes assistidos', '', 'filmes', n, [[1, 'Primeira sessão', 'bronze'], [10, 'Aquecendo os motores', 'bronze'], [25, 'Pegando o jeito', 'bronze'], [50, 'Cinéfilo', 'silver'], [100, 'Centenário', 'silver'], [200, 'Bicentenário', 'silver'], [300, 'Cinéfilo de carteirinha', 'gold'], [500, 'Meio milhar', 'gold'], [750, 'Setecentos e cinquenta', 'gold'], [1000, 'Mil e uma sessões', 'platinum'], [1500, 'Lenda da tela', 'platinum'], [2000, 'Imortal do cinema', 'platinum']], g => `Assista ${g} ${g === 1 ? 'filme' : 'filmes'}`);
  ladder('marcos', 'horas', 'Horas de cinema', '', 'h', Math.floor(mins / 60), [[50, 'Sessão da tarde', 'bronze'], [100, 'Cem horas de tela', 'bronze'], [250, 'Rato de sala escura', 'silver'], [500, 'Quinhentas horas', 'silver'], [1000, 'Mil horas de tela', 'gold'], [2000, 'Dois mil e contando', 'platinum'], [3000, 'Vida no cinema', 'platinum']], g => `Some ${g} horas assistindo filmes`);
  ladder('marcos', 'epicos', 'Épicos de 3 horas', '', 'filmes', epics, [[3, 'Fôlego de ferro', 'bronze'], [10, 'Épico atrás de épico', 'silver'], [25, 'Mestre das três horas', 'gold'], [50, 'Resistência de cinemateca', 'platinum']], g => `Assista ${g} filmes com 3 horas ou mais`);
  ladder('marcos', 'sequencia', 'Dias seguidos', '', 'dias', longestStreak(dates), [[3, 'Pegando o hábito', 'bronze'], [7, 'Semana de cinema', 'silver'], [14, 'Quinzena cinéfila', 'gold'], [30, 'Um mês sem faltar', 'platinum'], [100, 'Cem dias seguidos', 'platinum']], g => `Assista a pelo menos 1 filme por dia durante ${g} dias seguidos`);
  ladder('marcos', 'ano', 'Ano de ouro', '', 'filmes', Math.max(0, ...Object.values(byYear)), [[50, 'Meio ano de cinema', 'bronze'], [100, 'Cem num ano só', 'silver'], [200, 'Dois por semana', 'gold'], [365, 'Um por dia', 'platinum']], g => `Assista ${g} filmes em um mesmo ano`);
  ladder('marcos', 'dia', 'Maratona no mesmo dia', '', 'filmes', Math.max(0, ...Object.values(byDay)), [[3, 'Sessão tripla', 'bronze'], [5, 'Festival particular', 'silver'], [8, 'Maratona insana', 'platinum']], g => `Assista ${g} filmes no mesmo dia`);
  // gêneros
  GEN.forEach(([gn, gid, ic]) => { const f = ruleFn({ genre: gid }); ladder('gênero', 'g' + gid, gn, ic, 'filmes', countBy(f), [[15, `Iniciado · ${gn}`, 'bronze'], [40, `Aficionado · ${gn}`, 'silver'], [80, `Mestre · ${gn}`, 'gold'], [150, `Lenda · ${gn}`, 'platinum']], g => `Assista ${g} filmes de ${gn}`, f); });
  // décadas
  for (let d = 1930; d <= 2020; d += 10) { const f = ruleFn({ decade: d }), t = d < 1970 ? [5, 15, 30, 60] : [15, 40, 80, 150]; ladder('tempo', 'dec' + d, `Anos ${String(d).slice(2)} (${d}s)`, '', 'filmes', countBy(f), [[t[0], `Viajante · anos ${String(d).slice(2)}`, 'bronze'], [t[1], `Explorador · anos ${String(d).slice(2)}`, 'silver'], [t[2], `Especialista · anos ${String(d).slice(2)}`, 'gold'], [t[3], `Memória viva · anos ${String(d).slice(2)}`, 'platinum']], g => `Assista ${g} filmes dos anos ${d}`, f); }
  const decs = new Set(items.filter(i => i.year >= 1930).map(i => Math.floor(i.year / 10) * 10)); let cov = 0; for (let d = 1930; d <= 2020; d += 10) if (decs.has(d)) cov++;
  add('viajante', 'tempo', 'platinum', 'Viajante do tempo', 'Assista ao menos um filme de cada década, de 1930 a 2020', cov, 10, '', null, null, 'viajante', 'Viajante do tempo', '', 'décadas');
  // nota IMDb
  PRESETS.forEach(([nm, tier, goal, r, ic, grp, gname]) => { const f = ruleFn(r); add('p:' + nm, 'imdb', tier, nm, describeRule(r, goal), countBy(f), goal, ic, null, f, grp, gname, null, 'filmes'); });
  // sagas
  for (const [k, sg] of Object.entries(ST.sagas)) if (sg.parts?.length >= 2) add('saga:' + k, k === '__animetop' ? 'anime' : 'saga', 'platinum', 'Platina · ' + (k === '__animetop' ? 'Top 50 dos animes' : sg.name), `Assista todos os ${sg.parts.length} títulos`, sg.parts.filter(p => ST.seen[p.key || 'm:' + p.id]).length, sg.parts.length, k === '__top' || k === '__animetop' ? '' : '', k);
  // séries de verdade
  const epKeys = Object.keys(ST.eps || {}), epTotal = epKeys.reduce((a, k) => a + epCount(k), 0), doneSeries = epKeys.filter(k => seriesProg(k).complete);
  ladder('serie', 'ep_total', 'Episódios assistidos', '', 'episódios', epTotal, [[10, 'Maratonando', 'bronze'], [50, 'Sessão de série', 'bronze'], [100, 'Viciado em séries', 'silver'], [250, 'Maratonista de TV', 'silver'], [500, 'Veterano das séries', 'gold'], [1000, 'Mil episódios', 'gold'], [2500, 'Lenda da TV', 'platinum'], [5000, 'Imortal da TV', 'platinum']], g => `Marque ${g} episódios como vistos`);
  ladder('serie', 'series_done', 'Séries completas', '', 'séries', doneSeries.length, [[1, 'Primeira série completa', 'bronze'], [3, 'Três séries completas', 'silver'], [5, 'Cinco séries completas', 'silver'], [10, 'Dez séries completas', 'gold'], [25, 'Colecionador de finais', 'gold'], [50, 'Lenda das séries', 'platinum']], g => `Complete ${g} ${g === 1 ? 'série' : 'séries'} (todos os episódios)`);
  epKeys.forEach(k => { const info = ST.tvinfo[k], ti = ST.items[k]; if (info?.total >= 2 && ti) { add('serie:' + k, 'serie', 'platinum', 'Platina · ' + ti.title, `Assista todos os ${info.total} episódios`, epCount(k), info.total, '', null, null, 'serie:' + k, ti.title, '', 'episódios'); T[T.length - 1].skey = k; } });
  // animes
  const animes = items.filter(isAnime), aMovies = animes.filter(i => i.type === 'movie'), aTv = animes.filter(i => i.type !== 'movie');
  ladder('anime', 'anime_total', 'Animes assistidos', '', 'animes', animes.length, [[1, 'Primeiro anime', 'bronze'], [5, 'Otaku iniciante', 'bronze'], [15, 'Otaku de fim de semana', 'bronze'], [30, 'Otaku de carteirinha', 'silver'], [60, 'Veterano de temporadas', 'silver'], [100, 'Mestre otaku', 'gold'], [200, 'Lenda dos animes', 'platinum']], g => `Assista ${g} ${g === 1 ? 'anime' : 'animes'} (séries ou filmes)`, null);
  ladder('anime', 'anime_tv', 'Séries de anime', '', 'séries', aTv.length, [[3, 'Maratonista de temporada', 'bronze'], [10, 'Veterano de séries', 'silver'], [25, 'Sensei das séries', 'gold'], [50, 'Mestre das séries', 'platinum']], g => `Marque ${g} ${g === 1 ? 'série' : 'séries'} de anime como ${g === 1 ? 'vista' : 'vistas'}`);
  ladder('anime', 'anime_movie', 'Filmes de anime', '', 'filmes', aMovies.length, [[1, 'Primeiro filme de anime', 'bronze'], [5, 'Cinema japonês', 'silver'], [15, 'Cinéfilo do anime', 'gold'], [30, 'Lenda do cinema animado', 'platinum']], g => `Assista ${g} ${g === 1 ? 'filme' : 'filmes'} de anime`);
  ladder('anime', 'anime_elite', 'Animes de elite (IMDb 8+)', '', 'animes', animes.filter(i => (ST.imdb[i.key] ?? 0) >= 8).length, [[3, 'Bom gosto otaku', 'bronze'], [8, 'Paladar refinado otaku', 'silver'], [15, 'Elitista dos animes', 'gold'], [30, 'Só obra-prima animada', 'platinum']], g => `Assista ${g} animes com nota IMDb 8 ou mais`);
  ladder('anime', 'anime_season', 'Em dia com o ano', '', 'animes', animes.filter(i => i.year === new Date().getFullYear()).length, [[3, 'Em dia com a temporada', 'bronze'], [8, 'Acompanhando o ano', 'silver'], [15, 'Rei da temporada', 'gold']], g => `Assista ${g} animes lançados neste ano`);
  ladder('anime', 'anime_classic', 'Clássicos (antes de 2000)', '', 'animes', animes.filter(i => i.year && i.year < 2000).length, [[2, 'Raízes do anime', 'bronze'], [5, 'Retrô otaku', 'silver'], [10, 'Arqueólogo dos animes', 'gold'], [20, 'Memória viva do anime', 'platinum']], g => `Assista ${g} animes lançados antes de 2000`);
  // secretos
  const sec = (id, tier, name, desc, hint, cur, goal, icon) => { add(id, 'secreto', tier, name, desc, cur, goal, icon, null, null, id, name, icon, ''); const t = T[T.length - 1]; t.secret = true; t.hint = hint; };
  const seenArr = Object.entries(ST.seen), yearNow = new Date().getFullYear(), st = ST.stats || {};
  const hourOf = x => { const t = x.finishedAt || x.at; return t ? new Date(t).getHours() : -1; };
  const myImdb = k => ST.imdb[k];
  const minsByDay = {}; seenArr.forEach(([k, x]) => { if (x.date && ST.items[k]?.type === 'movie') minsByDay[x.date] = (minsByDay[x.date] || 0) + (ST.rt[k] || x.runtime || 0); });
  const dayHas = (pred) => { const m = {}; seenArr.forEach(([k, x]) => { if (x.date) (m[x.date] ||= []).push(k); }); return Object.values(m).some(ks => pred(ks)); };
  sec('s_coruja', 'bronze', 'Coruja', 'Termine ou marque um filme entre meia-noite e 5h da manhã', 'Algo que só acontece depois da meia-noite…', seenArr.some(([, x]) => { const h = hourOf(x); return h >= 0 && h < 5; }) ? 1 : 0, 1, '');
  sec('s_coracao', 'silver', 'Coração mole', 'Dê 5★ a 10 filmes', 'Generosidade tem limite?', seenArr.filter(([, x]) => x.rating === 5).length, 10, '');
  sec('s_pedra', 'gold', 'Coração de pedra', 'Dê 1★ ou menos a um filme com IMDb 8 ou mais', 'Nem os queridinhos da crítica escapam…', seenArr.filter(([k, x]) => x.rating != null && x.rating <= 1 && (myImdb(k) ?? 0) >= 8).length, 1, '');
  sec('s_cartaz', 'bronze', 'Em cartaz', `Assista 5 filmes lançados em ${yearNow}`, 'Estar em dia com o presente…', items.filter(i => i.year === yearNow).length, 5, '');
  sec('s_arqueologo', 'silver', 'Arqueólogo', 'Assista 3 filmes de antes de 1940', 'Escavando o passado do cinema…', items.filter(i => i.year && i.year < 1940).length, 3, '');
  sec('s_mudo', 'gold', 'Era do cinema mudo', 'Assista a um filme de antes de 1930', 'Sem som, só imagem…', items.filter(i => i.year && i.year < 1930).length, 1, '');
  sec('s_perdido', 'gold', 'Dia perdido', 'Assista 8 horas ou mais de filmes no mesmo dia', 'Um dia inteiro sem ver a luz do sol…', Math.floor(Math.max(0, ...Object.values(minsByDay)) / 60), 8, '');
  sec('s_dupla', 'silver', 'Dupla personalidade', 'No mesmo dia: um filme com IMDb abaixo de 3 e outro com 8,5 ou mais', 'O pior e o melhor, lado a lado…', dayHas(ks => ks.some(k => (myImdb(k) ?? 99) < 3) && ks.some(k => (myImdb(k) ?? 0) >= 8.5)) ? 1 : 0, 1, '');
  sec('s_natal', 'bronze', 'Cinema de Natal', 'Assista a um filme no dia 25 de dezembro', 'Uma data especial do calendário…', seenArr.some(([, x]) => (x.date || '').endsWith('-12-25')) ? 1 : 0, 1, '');
  sec('s_ano', 'bronze', 'Virada de ano', 'Assista a um filme no dia 1º de janeiro', 'Começar o ano com o pé direito…', seenArr.some(([, x]) => (x.date || '').endsWith('-01-01')) ? 1 : 0, 1, '');
  sec('s_sexta', 'silver', 'Sexta-feira 13', 'Assista a um filme de terror numa sexta-feira 13', 'Um dia de azar para uma sessão de arrepios…', seenArr.some(([k, x]) => { const d = x.date && new Date(x.date + 'T12:00:00'); return d && d.getDay() === 5 && d.getDate() === 13 && ST.items[k]?.genres?.includes(27); }) ? 1 : 0, 1, '');
  sec('s_fiel', 'bronze', 'Fiel ao CinemaStation', 'Abra o app 7 dias seguidos', 'A constância é uma virtude…', longestStreak(ST.opens || []), 7, '');
  sec('s_destino', 'bronze', 'Deixe com o destino', 'Use a Noite de Cinema para sortear um filme', 'Às vezes é melhor não escolher…', st.nights || 0, 1, '');
  sec('s_roleta', 'silver', 'Roleta viciada', 'Faça 10 sorteios na Noite de Cinema', 'Só mais uma rodada…', st.nights || 0, 10, '');
  sec('s_cega', 'gold', 'Confiança cega', 'Assista a 5 filmes que a Noite de Cinema sorteou', 'Aceitar o que o destino manda…', Object.keys(st.picked || {}).filter(k => ST.seen[k]).length, 5, '');
  sec('s_nippon', 'silver', 'Viajante do Japão', 'Assista a animes de 4 décadas diferentes', 'Décadas de animação japonesa…', new Set(animes.filter(i => i.year).map(i => Math.floor(i.year / 10))).size, 4, '');
  sec('s_revisor', 'bronze', 'Revisor', 'Abra a sua Retrospectiva', 'Olhar para trás…', st.retro || 0, 1, '');
  // extras
  const rated = Object.values(ST.seen).filter(x => x.rating).length;
  ladder('extras', 'notas', 'Notas dadas', '', 'notas', rated, [[25, 'Crítico de plantão', 'bronze'], [100, 'Voz da crítica', 'silver'], [250, 'Crítico respeitado', 'gold'], [500, 'Mestre da crítica', 'platinum']], g => `Dê nota a ${g} filmes`);
  ladder('extras', 'ingressos', 'Ingressos', '', 'ingressos', ST.tickets.length, [[10, 'Colecionador de ingressos', 'bronze'], [25, 'Álbum de ingressos', 'silver'], [50, 'Museu do cinema', 'gold'], [100, 'Bilheteria completa', 'platinum']], g => `Junte ${g} ingressos (termine filmes pelo app)`);
  ladder('extras', 'capas', 'Capas editadas', '', 'capas', Object.keys(ST.covers).length, [[5, 'Designer de capas', 'bronze'], [15, 'Curador visual', 'silver'], [40, 'Diretor de arte', 'gold']], g => `Edite ${g} capas`);
  ladder('extras', 'lista', 'Minha lista', '', 'títulos', ST.list.length, [[20, 'Planejador de sessões', 'bronze'], [50, 'Lista infinita', 'silver'], [100, 'Acumulador', 'gold']], g => `Tenha ${g} títulos na Minha lista`);
  ladder('extras', 'plat', 'Colecionador de platinas', '', 'platinas', T.filter(t => t.got && t.tier === 'platinum').length, [[1, 'Primeira platina', 'bronze'], [3, 'Três platinas', 'silver'], [6, 'Seis platinas', 'gold'], [10, 'Colecionador de platinas', 'platinum']], g => `Conquiste ${g} troféus de platina`);
  return T;
}
function evalTrophies(silent) {
  const ts = buildTrophies(), fresh = [];
  ts.forEach(t => { if (t.got && !ST.trophies[t.id]) { ST.trophies[t.id] = Date.now(); fresh.push(t); } });
  if (fresh.length) { save(); if (!silent) fresh.sort((a, b) => Object.keys(TIER).indexOf(a.tier) - Object.keys(TIER).indexOf(b.tier)).forEach(trophyPopup); }
  return ts;
}
function trophyCheck() { if (importing) return; if (ST.trophyV !== 6) { evalTrophies(true); ST.trophyV = 6; ST.trophyInit = true; save(); return; } if (!ST.trophyInit) { evalTrophies(true); ST.trophyInit = true; save(); } else evalTrophies(); }
let popQ = Promise.resolve();
function trophySound(tier) {
  try { ac2 ||= new AudioContext(); const notes = { bronze: [660], silver: [660, 880], gold: [523, 659, 784], platinum: [523, 659, 784, 1047, 1319] }[tier]; notes.forEach((f, i) => { const o = ac2.createOscillator(), g = ac2.createGain(), t = ac2.currentTime + i * 0.13; o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(ac2.destination); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); o.start(t); o.stop(t + 1); }); } catch {}
}
let ac2 = null;
function trophyPopup(t) {
  popQ = popQ.then(() => new Promise(res => {
    const e = $('#trophy'); e.className = `trophy got ${t.tier}`; e.innerHTML = '';
    e.append(iconEl(t.tier, t.icon), el('div', {}, el('small', {}, `${t.secret ? 'TROFÉU SECRETO · ' : 'TROFÉU DE '}${TIER[t.tier].n.toUpperCase()} DESBLOQUEADO`), el('b', {}, t.name)));
    trophySound(t.tier); requestAnimationFrame(() => requestAnimationFrame(() => e.classList.add('show')));
    setTimeout(() => { e.classList.remove('show'); setTimeout(res, 700); }, t.tier === 'platinum' ? 5200 : 3600);
  }));
}
function openSaga(k) {
  const sg = ST.sagas[k]; if (!sg) return; const m = $('#modal'); m.classList.remove('hidden'); m.innerHTML = ''; m.onclick = e => { if (e.target === m) closeModal(); };
  const pk = p => p.key || 'm:' + p.id, mk = p => card({ key: pk(p), type: pk(p).startsWith('t:') ? 'tv' : 'movie', id: p.id, title: p.title, year: p.year, poster: p.poster, backdrop: '', overview: '', vote: 0, genres: [], anime: k === '__animetop' });
  const have = sg.parts.filter(p => ST.seen[pk(p)]).length, left = sg.parts.length - have, next = sg.parts.find(p => !ST.seen[pk(p)]);
  const ranking = k.startsWith('__');   // listas de "top" não têm ordem de história
  const g = el('div', { class: 'grid', style: 'padding:0' }, sg.parts.map((p, i) => el('div', { class: 'sgitem' + (ST.seen[pk(p)] ? ' seen' : p === next && !ranking ? ' now' : '') }, mk(p),
    el('b', {}, `${i + 1}. ${p.title}`), el('small', {}, ST.seen[pk(p)] ? '✓ Assistido' : p === next && !ranking ? '▶ Assista este agora' : p.year ? String(p.year) : ''))));
  m.append(el('div', { class: 'mbox' }, el('button', { class: 'mclose', onclick: closeModal }, '✕'), el('div', { class: 'cedit' }, el('h2', {}, `Platina · ${sg.name}`), el('div', { style: 'color:var(--mut);margin-bottom:18px' }, `${have} de ${sg.parts.length} filmes${left ? ` — faltam ${left} para a platina` : ' — PLATINA conquistada! '}${ranking ? '' : ' · em ordem de lançamento'}`), g)));
}
function trophyCard(t) {
  return el('div', { class: `trophy ${t.tier}${t.got ? ' got' : ''}${t.saga || t.match ? ' saga' : ''}`, onclick: () => (t.saga ? openSaga(t.saga) : t.match && openMatch(t)) },
    iconEl(t.tier, t.icon), el('div', { class: 'tinfo' }, el('b', {}, t.name), el('small', {}, t.desc), el('div', { class: 'track' }, el('i', { style: `width:${t.cur / t.goal * 100}%` })), el('small', { style: 'margin:4px 0 0' }, `${t.cur}/${t.goal}${t.unit ? ' ' + t.unit : ''}`)),
    el('div', { class: 'tpts' }, el('b', {}, TIER[t.tier].n.toUpperCase()), TIER[t.tier].pts + ' pts'));
}
function suggestParams(g) {
  if (/^g\d+$/.test(g.id)) return { with_genres: g.id.slice(1), sort_by: 'vote_count.desc', 'vote_count.gte': 800 };
  if (g.id === 'sofredor' || g.id === 'martir') return { 'vote_average.lte': 4.3, 'vote_count.gte': 1500, sort_by: 'vote_count.desc' };
  if (g.id === 'trash') return { 'vote_average.lte': 5, 'vote_count.gte': 1500, sort_by: 'vote_count.desc' };
  if (g.id === 'elite') return { 'vote_average.gte': 8, 'vote_count.gte': 5000, sort_by: 'vote_count.desc' };
  return null;
}
function ladderEl(g) {
  const its = g.items.slice().sort((a, b) => a.goal - b.goal), top = its[its.length - 1], cur = Math.max(...its.map(i => i.cur)), next = its.find(i => !i.got), done = !next;
  const unit = top.unit ? ' ' + top.unit : '';
  return el('div', { class: 'lad' + (done ? ' done' : ''), onclick: () => openLadder(g) },
    el('div', { class: 'lhead' }, el('div', { class: 'licon' }, iconEl((next || top).tier, '', 34)), el('div', {}, el('b', {}, g.name), el('small', {}, done ? 'Coleção completa ' : next.desc))),
    el('div', { class: 'lbar' }, el('i', { style: `width:${done ? 100 : Math.min(100, cur / next.goal * 100)}%` })),
    done ? null : el('div', { class: 'lmiss' }, el('b', {}, `${next.goal - cur === 1 ? 'Falta' : 'Faltam'} ${next.goal - cur}${next.goal - cur === 1 ? unit.replace(/s$/, '').replace('filme', 'filme') : unit}`), ` para ${next.name.replace(/^Platina · /, '')} · ${cur}/${next.goal}`),
    el('div', { class: 'lpips' }, ...its.map(i => el('div', { class: `pip ${i.tier}${i.got ? ' got' : ''}`, title: `${i.name} — ${i.desc}` }, iconEl(i.tier, ''), i.goal))));
}
async function openLadder(g) {
  const its = g.items.slice().sort((a, b) => a.goal - b.goal), top = its[its.length - 1], cur = Math.max(...its.map(i => i.cur));
  const m = $('#modal'); m.classList.remove('hidden'); m.innerHTML = ''; m.onclick = e => { if (e.target === m) closeModal(); };
  const lines = el('div', { style: 'display:flex;flex-direction:column;gap:8px;margin:14px 0 6px' }, ...its.map(i => el('div', { class: `trophy ${i.tier}${i.got ? ' got' : ''}`, style: 'padding:10px 12px' },
    iconEl(i.tier, i.icon, 52), el('div', { class: 'tinfo' }, el('b', {}, i.name), el('small', { style: 'margin-bottom:5px' }, i.desc), el('div', { class: 'track' }, el('i', { style: `width:${Math.min(100, i.cur / i.goal * 100)}%` }))),
    el('div', { class: 'tpts' }, el('b', {}, i.got ? '✓ FEITO' : `${i.goal - i.cur === 1 ? 'FALTA' : 'FALTAM'} ${i.goal - i.cur}${i.unit ? ' ' + i.unit : ''}`), TIER[i.tier].n + ' · ' + TIER[i.tier].pts + ' pts'))));
  const mine = el('div', { class: 'grid', style: 'padding:0' }), sug = el('div', { class: 'grid', style: 'padding:0' });
  const have = top.match ? Object.keys(ST.seen).map(k => ST.items[k]).filter(i => i && top.match(i, i.key)).sort((a, b) => (ST.imdb[a.key] ?? 99) - (ST.imdb[b.key] ?? 99)) : [];
  have.slice(0, 24).forEach(i => mine.append(card(i)));
  const sp = suggestParams(g), sugBox = el('div', {});
  m.append(el('div', { class: 'mbox' }, el('button', { class: 'mclose', onclick: closeModal }, '✕'), el('div', { class: 'cedit' }, el('h2', {}, g.name), el('div', { style: 'color:var(--mut)' }, `Você tem ${cur}. Veja abaixo o que falta para cada nível.`), lines,
    have.length ? el('div', {}, el('h3', { style: 'margin:20px 0 10px' }, `Seus filmes que já contam (${have.length})`), mine) : null, sugBox)));
  if (sp) {
    sugBox.append(el('h3', { style: 'margin:22px 0 4px' }, 'Sugestões para avançar'), el('div', { style: 'color:var(--mut);font-size:13px;margin-bottom:10px' }, g.id === 'sofredor' || g.id === 'martir' || g.id === 'trash' ? 'Filmes populares e mal avaliados que você ainda não marcou (ordenados pela nota do TMDB; o IMDb pode variar).' : 'Filmes que você ainda não marcou como vistos.'), sug);
    const r = await T('/discover/movie', sp); let n = 0;
    (r.results || []).filter(x => (x.poster_path || window.__mock) && !ST.seen['m:' + x.id]).slice(0, 12).forEach(x => { sug.append(card(norm(x, 'movie'))); n++; });
    if (!n) sug.append(el('div', { class: 'empty', style: 'margin:0' }, 'Sem sugestões agora.'));
  }
}
function serieTile(t) {
  const it = ST.items[t.skey];
  return el('div', { class: 'stile' + (t.got ? ' plat' : t.cur ? '' : ' dim'), style: it ? `background-image:url("${posterSrc(it)}")` : '', onclick: () => it && openDetails(it) }, t.got ? el('div', { class: 'pbadge' }, icon('trophy')) : null,
    el('div', { class: 'sinfo' }, el('b', {}, it?.title || '?'), el('div', { class: 'lbar' }, el('i', { style: `width:${t.cur / t.goal * 100}%` })), el('div', { style: 'margin-top:4px;color:#ccc' }, `${t.cur}/${t.goal} episódios`)));
}
function sagaTile(t) {
  const sg = ST.sagas[t.saga], full = t.got, poster = sg.parts.find(p => p.poster)?.poster;
  return el('div', { class: 'stile' + (full ? ' plat' : t.cur ? '' : ' dim'), style: poster ? `background-image:url("${IMG(poster, 'w342')}")` : '', onclick: () => openSaga(t.saga) }, full ? el('div', { class: 'pbadge' }, icon('trophy')) : null,
    el('div', { class: 'sinfo' }, el('b', {}, sg.name), el('div', { class: 'lbar' }, el('i', { style: `width:${t.cur / t.goal * 100}%` })), el('div', { style: 'margin-top:4px;color:#ccc' }, `${t.cur}/${t.goal} filmes`)));
}
function pageTrophies(tab = 'all') {
  main.innerHTML = ''; const ts = evalTrophies(true), got = ts.filter(t => t.got);
  const pts = got.reduce((a, t) => a + TIER[t.tier].pts, 0), lvl = 1 + Math.floor(pts / 300), cnt = tr => got.filter(t => t.tier === tr).length;
  const tabs = [['all', 'Destaques'], ['marcos', 'Marcos'], ['gênero', 'Gêneros'], ['tempo', 'Décadas'], ['saga', 'Sagas'], ['serie', 'Séries'], ['anime', 'Animes'], ['imdb', 'Nota IMDb'], ['extras', 'Extras'], ['secreto', 'Secretos']];
  const sect = (title, child) => el('div', { class: 'sect2' }, el('h2', {}, title), child);
  const groupsOf = cat => { const m = new Map(); ts.filter(t => t.cat === cat).forEach(t => { if (!m.has(t.grp)) m.set(t.grp, { id: t.grp, name: t.gname, icon: t.gicon, items: [] }); m.get(t.grp).items.push(t); }); return [...m.values()]; };
  const body = el('div', {});
  if (tab === 'all') {
    const next = ts.filter(t => !t.got && t.cur > 0 && !t.secret).sort((a, b) => (a.goal - a.cur) / a.goal - (b.goal - b.cur) / b.goal).slice(0, 6), plats = got.filter(t => t.tier === 'platinum'), last = got.slice().sort((a, b) => ST.trophies[b.id] - ST.trophies[a.id]).slice(0, 6);
    const cards = (arr, empty) => (arr.length ? el('div', { class: 'tgrid' }, ...arr.map(trophyCard)) : el('div', { class: 'empty', style: 'margin:0 4vw 10px' }, empty));
    body.append(sect('Quase lá', cards(next, 'Assista e marque filmes para ver seu progresso aqui.')), sect(`Platinas conquistadas (${plats.length})`, cards(plats.slice(0, 12), 'Nenhuma platina ainda. Sagas e gêneros são ótimos começos!')), sect('Últimas conquistas', cards(last, 'Nada por aqui ainda.')));
  } else if (tab === 'secreto') {
    const sc = ts.filter(t => t.secret), n = sc.filter(t => t.got).length;
    body.append(el('div', { class: 'sub', style: 'margin:0 4vw 14px' }, `${n} de ${sc.length} descobertos. Eles só se revelam quando conquistados; as dicas são vagas de propósito.`), el('div', { class: 'tgrid' }, ...sc.sort((a, b) => (b.got ? 1 : 0) - (a.got ? 1 : 0)).map(t => t.got ? trophyCard(t) : el('div', { class: `trophy secret ${t.tier}` }, iconEl(t.tier, '?'), el('div', { class: 'tinfo' }, el('b', {}, 'TROFÉU SECRETO'), el('small', {}, t.hint)), el('div', { class: 'tpts' }, el('b', {}, TIER[t.tier].n.toUpperCase()), TIER[t.tier].pts + ' pts')))));
  } else if (tab === 'serie') {
    const lad = ts.filter(t => t.cat === 'serie' && !t.skey), m = new Map(); lad.forEach(t => { if (!m.has(t.grp)) m.set(t.grp, { id: t.grp, name: t.gname, icon: t.gicon, items: [] }); m.get(t.grp).items.push(t); });
    const tiles = ts.filter(t => t.skey).sort((a, b) => (b.got ? 1 : 0) - (a.got ? 1 : 0) || b.cur / b.goal - a.cur / a.goal);
    body.append(el('div', { class: 'lgrid' }, ...[...m.values()].map(ladderEl)), ...(tiles.length ? [sect('Platina por série completa', el('div', { class: 'stiles' }, ...tiles.map(serieTile)))] : [el('div', { class: 'empty' }, 'Marque episódios como vistos (ou assista pelo app) para começar uma platina por série.')]));
  } else if (tab === 'anime') {
    const lad = ts.filter(t => t.cat === 'anime' && !t.saga), m = new Map(); lad.forEach(t => { if (!m.has(t.grp)) m.set(t.grp, { id: t.grp, name: t.gname, icon: t.gicon, items: [] }); m.get(t.grp).items.push(t); });
    const tiles = ts.filter(t => t.cat === 'anime' && t.saga);
    body.append(el('div', { class: 'lgrid' }, ...[...m.values()].map(ladderEl)), ...(tiles.length ? [sect('Platina dos animes mais bem avaliados', el('div', { class: 'stiles' }, ...tiles.map(sagaTile)))] : []));
  } else if (tab === 'saga') {
    const sg = ts.filter(t => t.cat === 'saga').sort((a, b) => (a.goal - a.cur) - (b.goal - b.cur) || String(ST.sagas[a.saga].name).localeCompare(ST.sagas[b.saga].name));
    const box = el('div', {});
    const draw = q => {
      box.innerHTML = '';
      const f = sg.filter(t => ST.sagas[t.saga].name.toLowerCase().includes(q.toLowerCase()));
      for (const [title, list] of [['Falta só 1', f.filter(t => !t.got && t.cur > 0 && t.goal - t.cur === 1)], ['Continuando', f.filter(t => !t.got && t.cur > 0 && t.goal - t.cur > 1)], ['Completas', f.filter(t => t.got)], ['Explorar', f.filter(t => !t.got && !t.cur)]])
        if (list.length) box.append(sect(`${title} (${list.length})`, el('div', { class: 'stiles' }, ...list.map(sagaTile))));
    };
    const search = el('input', { type: 'search', placeholder: 'Buscar saga…', style: 'margin:0 4vw 16px;padding:10px 14px;width:320px;border-radius:10px' });
    search.oninput = () => draw(search.value); draw('');
    body.append(search, box);
    if (!sg.length) body.append(el('div', { class: 'empty' }, 'As sagas aparecem aqui quando o app terminar de carregar (precisa de internet).'));
  } else {
    const gs = groupsOf(tab); if (!['marcos', 'extras'].includes(tab)) gs.sort((a, b) => Math.max(...b.items.map(i => i.cur / i.goal)) - Math.max(...a.items.map(i => i.cur / i.goal)));
    { const rn = ratingNote(); if (tab === 'imdb' && rn) body.append(rn); }
    body.append(el('div', { class: 'lgrid' }, ...gs.map(ladderEl)));
  }
  main.append(el('div', { class: 'page fade' }, profileBar('trophies'), el('h1', {}, 'Troféus'), el('div', { class: 'sub' }, `${got.length} de ${ts.length} conquistados`),
    el('div', { class: 'tlevel' }, el('div', { class: 'lv' }, el('small', {}, 'NÍVEL'), lvl), el('div', { class: 'bar' }, el('div', {}, `${pts} pontos`), el('div', { class: 'track' }, el('i', { style: `width:${(pts % 300) / 3}%` })), el('small', { style: 'color:var(--mut)' }, `${300 - (pts % 300)} pontos para o nível ${lvl + 1}`)),
      el('div', { class: 'tcounts' }, ...['platinum', 'gold', 'silver', 'bronze'].map(tr => el('span', {}, el('div', { class: `trophy ${tr} got`, style: 'padding:0;background:none;border:0' }, iconEl(tr, '', 34)), cnt(tr))))),
    el('div', { class: 'tabsub' }, ...tabs.map(([k, n]) => el('button', { class: tab === k ? 'on' : '', onclick: () => pageTrophies(k) }, n))), body));
}
let sagaBusy = false;
async function loadSagas() {
  if (sagaBusy) return; sagaBusy = true; let changed = false;
  Object.values(ST.sagas).forEach(sg => { const n = sg.name.replace(/\s*[:\-–]\s*$/, ''); if (n !== sg.name) { sg.name = n; changed = true; } }); const today = new Date().toISOString().slice(0, 10);
  try {
    for (const q of SAGAS) {
      if (ST.sagas[q]) continue; const r = await T('/search/collection', { query: q }); if (r.error) break;
      const c = (r.results || [])[0]; if (!c || Object.values(ST.sagas).some(x => x.cid === c.id)) { ST.sagas[q] = { name: q, parts: [] }; continue; }
      const d = await T(`/collection/${c.id}`); if (d.error) break;
      ST.sagas[q] = { cid: c.id, name: (d.name || c.name).replace(/\s*-\s*Coleção|\s*Collection|\s*Coleção/i, '').trim(), parts: (d.parts || []).filter(p => p.release_date && p.release_date <= today).sort((a, b) => a.release_date.localeCompare(b.release_date)).map(p => ({ id: p.id, title: p.title, year: +p.release_date.slice(0, 4), poster: p.poster_path || '' })) }; changed = true;
    }
    // saga de qualquer filme visto ou da lista entra sozinha
    ST.sagaOf ||= {};
    const mine = [...new Set([...Object.keys(ST.seen), ...(ST.list || []).map(x => x?.key || x)])].filter(k => String(k).startsWith('m:') && ST.sagaOf[k] === undefined).slice(0, 150);
    for (const k of mine) {
      const mv = await T('/movie/' + String(k).slice(2)); if (mv.error) continue;
      const c = mv.belongs_to_collection; ST.sagaOf[k] = c?.id || 0; changed = true;
      const name = c?.name?.replace(/\s*-\s*Coleção|\s*Collection|\s*Coleção|:\s*A Coleção/i, '').trim();
      if (!c || Object.values(ST.sagas).some(x => x.cid === c.id || x.name === name)) continue;
      const d = await T(`/collection/${c.id}`); if (d.error) continue;
      ST.sagas['c' + c.id] = { cid: c.id, name, parts: (d.parts || []).filter(p => p.release_date && p.release_date <= today).sort((a, b) => a.release_date.localeCompare(b.release_date)).map(p => ({ id: p.id, title: p.title, year: +p.release_date.slice(0, 4), poster: p.poster_path || '' })) };
    }
    if (!ST.sagas.__top) { const parts = []; for (let pg = 1; pg <= 3; pg++) { const r = await T('/movie/top_rated', { page: pg }); if (r.error) break; parts.push(...(r.results || []).map(p => ({ id: p.id, title: p.title, year: +(p.release_date || '0').slice(0, 4), poster: p.poster_path || '' }))); } if (parts.length >= 40) { ST.sagas.__top = { name: 'Top 60 mais bem avaliados', parts: parts.slice(0, 60) }; changed = true; } }
  } catch {}
  sagaBusy = false; if (changed) { save(); evalTrophies(true); drawHomeSagas(); }
}

const ratingNote = () => { const total = Object.keys(ST.seen).filter(k => ST.items[k]).length, have = Object.keys(ST.seen).filter(k => k in ST.imdb).length; return have < total ? el('div', { class: 'sub', style: 'margin-top:-8px' }, `Notas e durações carregadas: ${have}/${total} — os troféus de nota IMDb e de horas vão subindo conforme o app busca os dados.`) : null; };
function openMatch(t) {
  const m = $('#modal'); m.classList.remove('hidden'); m.innerHTML = ''; m.onclick = e => { if (e.target === m) closeModal(); };
  const items = Object.keys(ST.seen).map(k => ST.items[k]).filter(i => i && t.match(i, i.key)).sort((a, b) => (ST.imdb[a.key] ?? 99) - (ST.imdb[b.key] ?? 99));
  const g = el('div', { class: 'grid', style: 'padding:0' }); items.slice(0, 150).forEach(i => g.append(card(i)));
  m.append(el('div', { class: 'mbox' }, el('button', { class: 'mclose', onclick: closeModal }, '✕'), el('div', { class: 'cedit' }, el('h2', {}, t.name), el('div', { style: 'color:var(--mut);margin-bottom:16px' }, `${t.desc} — ${items.length}/${t.goal}${items.length >= t.goal ? ' ✓ conquistado' : ''}`), items.length ? g : el('div', { class: 'empty', style: 'margin:10px 0' }, 'Nenhum filme seu se encaixa ainda.'))));
}
// ---- notas do IMDb (via Cinemeta, o catálogo do Stremio) ----
async function ensureRating(it, notify) {
  if (!it || it.type === 'anime') return undefined; if (it.key in ST.imdb && it.key in ST.rt) return ST.imdb[it.key];
  const r = await API.rating({ type: it.type, tmdbId: it.id }); if (r.error) return undefined;
  ST.imdb[it.key] = r.rating; ST.rt[it.key] = r.runtime ?? null; save(); if (notify) trophyCheck(); return r.rating;
}
let ratingBusy = false;
async function loadRatings() {
  if (ratingBusy) return; ratingBusy = true;
  const keys = Object.keys(ST.seen).filter(k => ST.items[k] && ST.items[k].type !== 'anime' && (!(k in ST.imdb) || !(k in ST.rt))), total = keys.length; if (!total) { ratingBusy = false; return; }
  const pill = $('#pill'); let done = 0, fails = 0; pill.classList.remove('hidden');
  const worker = async () => { while (keys.length && fails < 10) { const k = keys.shift(); try { const r = await API.rating({ type: ST.items[k].type, tmdbId: ST.items[k].id }); if (r.error) { fails++; keys.push(k); await new Promise(res => setTimeout(res, 1500)); continue; } ST.imdb[k] = r.rating; ST.rt[k] = r.runtime ?? null; } catch { fails++; } done++; pill.textContent = `Buscando notas do IMDb… ${done}/${total}`; if (done % 60 === 0) save(); } };
  await Promise.all([worker(), worker(), worker()]); save(); evalTrophies(true);
  pill.textContent = fails >= 10 ? 'Notas do IMDb pausadas (sem conexão)' : 'Notas do IMDb carregadas ✓'; setTimeout(() => pill.classList.add('hidden'), 3500); ratingBusy = false;
  if (PAGE === 'trophies') pageTrophies();
}
let creditsBusy = false;
async function loadCredits() {
  if (creditsBusy) return; creditsBusy = true;
  const keys = Object.keys(ST.seen).filter(k => ST.items[k] && ST.items[k].type !== 'anime' && !(k in ST.credits)), total = keys.length; if (!total) { creditsBusy = false; return; }
  const pill = $('#pill'); let done = 0, fails = 0; pill.classList.remove('hidden');
  const worker = async () => { while (keys.length && fails < 10) { const k = keys.shift(), it = ST.items[k]; try { const r = await API.credits({ type: it.type, tmdbId: it.id }); if (r.error) { fails++; keys.push(k); await new Promise(res => setTimeout(res, 1500)); continue; } ST.credits[k] = { d: r.d.map(x => x.id), a: r.a.map(x => x.id) }; [...r.d, ...r.a].forEach(x => { if (!ST.people[x.id]) ST.people[x.id] = { n: x.name, p: x.p }; }); } catch { fails++; } done++; pill.textContent = `Carregando elenco e direção… ${done}/${total}`; if (done % 60 === 0) save(); } };
  await Promise.all([worker(), worker(), worker()]); save(); pill.textContent = fails >= 10 ? 'Elenco e direção pausados (sem conexão)' : 'Elenco e direção carregados ✓'; setTimeout(() => pill.classList.add('hidden'), 3000); creditsBusy = false;
  if (PAGE === 'retro') pageRetro(RETRO_YR);
}
let animeTopBusy = false;
async function loadAnimeTop() {
  if (ST.sagas.__animetop || animeTopBusy) return; animeTopBusy = true;
  try {
    const r = await API.animeList('topAll'); if (r.error) throw new Error(r.error); const list = r.data.slice(0, 50).map(x => ({ ...x, src: r.source }));
    const seen = new Set(), parts = (await mapAll(list)).filter(i => i.type !== 'anime' && !seen.has(i.key) && seen.add(i.key)).map(i => ({ key: i.key, id: i.id, title: i.title, year: i.year, poster: i.poster }));
    if (parts.length >= 20) { ST.sagas.__animetop = { name: 'Top 50 dos animes', parts }; save(); evalTrophies(true); }
  } catch {}
  animeTopBusy = false;
}
function afterImport() { trophyCheck(); loadSagas(); loadAnimeTop(); loadRatings().then(() => loadCredits()); }

// ---------- animes (MyAnimeList via Jikan) ----------
const J = async (ep, p) => { const r = await API.jikan(ep, p); if (r.error) throw new Error(r.error); return r.data || []; };
const uniqMal = a => { const s = new Set(); return a.filter(x => !s.has(x.mal_id) && s.add(x.mal_id)); };
const SEASON_NAMES = ['Inverno', 'Primavera', 'Verão', 'Outono'];
const seasonInfo = () => { const d = new Date(), q = Math.floor(d.getMonth() / 3); return { name: SEASON_NAMES[q], year: d.getFullYear(), start: `${d.getFullYear()}-${String(q * 3 + 1).padStart(2, '0')}-01` }; };
const malImg = a => a.images?.jpg?.large_image_url || a.images?.jpg?.image_url || '';
const malPseudo = a => ({ key: 'a:' + a.mal_id, type: 'anime', id: a.mal_id, title: a.title_english || a.title, year: +(a.aired?.from || '').slice(0, 4) || a.year || 0, overview: a.synopsis || '', poster: '', backdrop: '', vote: a.score || 0, genres: [16], lang: 'ja', img: malImg(a), anime: true, mal: a.score || 0, eps: a.episodes || 0, src: a.src || '' });
async function malItem(a) {
  const id = a.mal_id; let m = ST.animeMap[id];
  if (m === undefined) {   // acha o mesmo título no TMDB (para detalhes, episódios e reprodução)
    const type = a.type === 'Movie' ? 'movie' : 'tv', ok = r => window.__mock || r.original_language === 'ja' || (r.genre_ids || []).includes(16); m = 0;
    for (const q of [a.title_english, a.title].filter((v, i, ar) => v && ar.indexOf(v) === i)) {
      const r = await T(`/search/${type}`, { query: q }); if (r.error) return malPseudo(a);
      const f = (r.results || []).find(ok); if (f) { const n = norm(f, type); m = { type, id: n.id, title: n.title, year: n.year, poster: n.poster, backdrop: n.backdrop, overview: n.overview, genres: n.genres, lang: n.lang }; break; }
    }
    ST.animeMap[id] = m;
  }
  return m ? { key: keyOf(m.type, m.id), type: m.type, id: m.id, title: m.title, year: m.year || +(a.aired?.from || '').slice(0, 4) || 0, overview: m.overview || a.synopsis || '', poster: m.poster, backdrop: m.backdrop, vote: a.score || 0, genres: m.genres, lang: m.lang, img: malImg(a), anime: true, mal: a.score || 0, src: a.src || '' } : malPseudo(a);
}
async function mapAll(list) { const out = []; for (let i = 0; i < list.length; i += 5) out.push(...await Promise.all(list.slice(i, i + 5).map(malItem))); save(); return out; }
function buildHero(it, host) {
  host.append(el('div', { class: 'bg', style: bgStyle(it.backdrop) }), el('div', { class: 'info' }, titleEl(it),
    el('div', { class: 'meta' }, it.mal ? el('span', { class: 'nota', style: 'color:#8fb4ff' }, (it.src === 'anilist' ? 'AL ' : 'MAL ') + it.mal.toFixed(1)) : null, it.year ? el('span', {}, it.year) : null, el('span', { class: 'tag' }, 'ANIME')),
    el('p', {}, it.overview), el('div', { class: 'acts' }, el('button', { class: 'btn white', onclick: () => (it.type === 'movie' ? play(it) : openDetails(it)) }, '▶  Assistir'), el('button', { class: 'btn ghost', onclick: () => openDetails(it) }, 'ⓘ  Mais informações'))));
}
let alWarned = false;
function pageAnime() {
  if (catSel.anime) return paginaCategoria('anime');
  const hero = el('div', { class: 'hero' }), rows = el('div', { class: 'rows' }); main.append(hero, rows, barraCats('anime'));
  const S = seasonInfo(), yr = new Date().getFullYear(), dd = items => { const s = new Set(); return items.filter(i => !s.has(i.key) && s.add(i.key)); }; ST.animeLists ||= {};
  const feed = kind => async () => {
    const c = ST.animeLists[kind]; if (c && Date.now() - c.t < 6 * 3600e3) return c.items;
    try {
      const r = await API.animeList(kind); if (r.error) throw new Error(r.error);
      const items = dd(await mapAll(r.data.map(x => ({ ...x, src: r.source })))); ST.animeLists[kind] = { t: Date.now(), items }; save(); return items;
    } catch (e) { if (c) return c.items; throw e; }
  };
  let heroDone = false;
  const withHero = kind => async () => { const items = await feed(kind)(); const h = items.find(i => i.backdrop) || items[0]; if (h && !heroDone) { heroDone = true; buildHero(h, hero); } return items; };
  const E = { showError: true };
  rows.append(
    row('Continuar assistindo', () => juntaCont(() => fromLib(Object.entries(ST.progress).filter(([, p]) => p.d && p.t / p.d > 0.02 && p.t / p.d < 0.93).sort((a, b) => b[1].at - a[1].at).map(([k]) => k)).filter(isAnime), async () => (await contSeries()).filter(isAnime)), juntoRow),
    row(`Novos animes da temporada · ${S.name} ${S.year}`, withHero('newSeason'), E), row('Em exibição (recorrentes)', feed('ongoing'), E), row(`Melhores de ${yr}`, feed('bestYear'), E),
    row('Mais bem avaliados da história', feed('topAll'), E), row('Top em exibição agora', feed('topAiring'), E), row('Filmes de anime mais bem avaliados', feed('topMovies'), E),
    row('Minha lista de animes', () => fromLib(ST.list).filter(isAnime)));
  setTimeout(() => { if (!heroDone) hero.remove(); }, 25000);
}
function animeFallback(it) {
  remember(it); MODAL_KEY = it.key; const m = $('#modal'); m.classList.remove('hidden'); m.innerHTML = ''; m.onclick = e => { if (e.target === m) closeModal(); };
  const big = el('div', { class: 'big' }); paint(big, it);
  m.append(el('div', { class: 'mbox' }, el('button', { class: 'mclose', onclick: closeModal }, '✕'), el('div', { class: 'cedit' }, el('div', { class: 'nresult', style: 'margin:0;padding:0;background:none;border:0' }, big, el('div', { class: 'ninfo' }, el('h1', {}, it.title),
    el('div', { class: 'meta' }, it.mal ? el('span', { style: 'color:#8fb4ff;font-weight:700' }, (it.src === 'anilist' ? 'AL ' : 'MAL ') + it.mal.toFixed(1)) : null, it.year ? el('span', {}, it.year) : null, it.eps ? el('span', {}, it.eps + ' episódios') : null, el('span', { class: 'tag' }, 'ANIME')),
    el('p', {}, it.overview || 'Sem sinopse.'), el('div', { class: 'acts' }, el('button', { class: 'btn white', onclick: () => { closeModal(); playSearch(it); } }, '▶  Procurar no Stremio'), el('button', { class: 'btn ghost', onclick: () => toggleList(it) }, '＋ Minha lista'), el('button', { class: 'btn ghost', onclick: e => { const a = e.currentTarget.parentElement, x = a.nextElementSibling; if (x?.classList.contains('chips')) x.remove(); else a.after(seletorListas(it)); } }, '＋ Outras listas'), el('button', { class: 'btn ghost', onclick: () => toggleSeen(it) }, '✓ Marcar como visto')))))));
}

// ---------- retrospectiva ----------
const GNAME = { ...Object.fromEntries(GEN.map(g => [g[1], g[0]])), 10751: 'Família', 10402: 'Música', 10770: 'Cinema TV' };
const bars = (rows, fmt = v => v) => { const max = Math.max(1, ...rows.map(r => r[1])); return el('div', { class: 'bars' }, ...rows.map(([l, v]) => el('div', { class: 'brow' }, el('span', {}, l), el('div', { class: 'bt' }, el('i', { style: `width:${v / max * 100}%` })), el('span', { class: 'bv' }, fmt(v))))); };
const cols = rows => { const max = Math.max(1, ...rows.map(r => r[1])); return el('div', { class: 'cols' }, ...rows.map(([l, v]) => el('div', { class: 'col' }, el('div', { class: 'cv' }, v || ''), el('div', { class: 'cb', style: `height:${v / max * 100}%` }), el('span', {}, l)))); };
function retroStats(yr) {
  const all = Object.entries(ST.seen).map(([k, v]) => ({ k, v, it: ST.items[k] })).filter(x => x.it), sel = yr === 'all' ? all : all.filter(x => (x.v.date || '').startsWith(yr));
  const rt = x => ST.rt[x.k] || x.v.runtime || 0, mins = sel.filter(x => x.it.type === 'movie').reduce((a, x) => a + rt(x), 0);
  const rated = sel.filter(x => x.v.rating), imdbs = sel.filter(x => ST.imdb[x.k] != null), both = rated.filter(x => ST.imdb[x.k] != null);
  const avg = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0), g = {}, dec = {}, byDay = {};
  sel.forEach(x => { (x.it.genres || []).forEach(id => (g[id] = (g[id] || 0) + 1)); if (x.it.year) { const d = Math.floor(x.it.year / 10) * 10; dec[d] = (dec[d] || 0) + 1; } if (x.v.date) byDay[x.v.date] = (byDay[x.v.date] || 0) + 1; });
  const genres = Object.entries(g).map(([id, n]) => [GNAME[id] || '?', n]).sort((a, b) => b[1] - a[1]), decades = Object.entries(dec).sort((a, b) => a[0] - b[0]).map(([d, n]) => [`Anos ${String(d).slice(2)}`, n]);
  const years = sel.map(x => x.it.year).filter(Boolean).sort((a, b) => a - b), med = years[Math.floor(years.length / 2)] || 2000;
  const adj = med < 1980 ? 'Cinéfilo clássico' : med < 2000 ? 'Cinéfilo nostálgico' : med < 2015 ? 'Cinéfilo moderno' : 'Cinéfilo de lançamentos';
  const diff = avg(both.map(x => x.v.rating * 2 - ST.imdb[x.k]));
  const dirC = {}, actC = {}; let credN = 0; sel.forEach(x => { const c = ST.credits[x.k]; if (!c) return; credN++; c.d.forEach(id => (dirC[id] = (dirC[id] || 0) + 1)); c.a.forEach(id => (actC[id] = (actC[id] || 0) + 1)); });
  const topP = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, c]) => ({ ...(ST.people[id] || {}), id, c }));
  const maxR = rated.length ? Math.max(...rated.map(x => x.v.rating)) : 0, minR = rated.length ? Math.min(...rated.map(x => x.v.rating)) : 0, byDate = (a, b) => (b.v.date || '').localeCompare(a.v.date || '');
  const dayTop = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0], longest = sel.filter(x => rt(x)).sort((a, b) => rt(b) - rt(a))[0], shortest = sel.filter(x => rt(x) >= 40).sort((a, b) => rt(a) - rt(b))[0];
  return { dirs: topP(dirC), acts: topP(actC), credN, maxR, minR, hi: rated.filter(x => x.v.rating === maxR).sort(byDate), lo: rated.filter(x => x.v.rating === minR).sort(byDate), sel, n: sel.length, hours: Math.round(mins / 60), avgMine: avg(rated.map(x => x.v.rating)), avgImdb: avg(imdbs.map(x => ST.imdb[x.k])), diff, haveBoth: both.length, genres, decades, persona: `${adj}${genres[0] ? ' · fã de ' + genres[0][0] : ''}`,
    streak: longestStreak(sel.map(x => x.v.date).filter(Boolean)), dayTop, longest, shortest, rt,
    best: rated.slice().sort((a, b) => b.v.rating - a.v.rating || (ST.imdb[b.k] || 0) - (ST.imdb[a.k] || 0)).slice(0, 6), worst: imdbs.slice().sort((a, b) => ST.imdb[a.k] - ST.imdb[b.k]).slice(0, 6),
    hist: [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map(r => [String(r).replace('.', ','), rated.filter(x => x.v.rating === r).length]) };
}
let RETRO_YR = 'all';
function pageRetro(yr = 'all') {
  RETRO_YR = yr; main.innerHTML = ''; ST.stats.retro = (ST.stats.retro || 0) + 1; save(); trophyCheck();
  const R = retroStats(yr), allDates = Object.values(ST.seen).map(x => (x.date || '').slice(0, 4)).filter(Boolean), years = [...new Set(allDates)].sort().reverse();
  const stat = (v, l) => el('div', { class: 'rstat' }, el('b', {}, v), el('span', {}, l)), personRow = p => el('div', { class: 'prow', style: p.id ? 'cursor:pointer' : '', onclick: () => p.id && openPerson(+p.id, p.n || '?') }, el('div', { class: 'pphoto', style: p.p ? `background-image:url(${IMG(p.p, 'w185')})` : '' }, p.p ? '' : (p.n || '?')[0]), el('b', {}, p.n || '?'), el('span', {}, `${p.c} ${p.c === 1 ? 'vez' : 'vezes'}`));
  const timeChart = yr === 'all' ? cols(years.slice().reverse().map(y => [y.slice(2), R.sel.filter(x => (x.v.date || '').startsWith(y)).length])) : cols(['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'].map((l, i) => [l, R.sel.filter(x => +(x.v.date || '').slice(5, 7) === i + 1).length]));
  const posters = arr => el('div', { class: 'minipos' }, ...arr.map(x => card(x.it)));
  const title = x => x ? `${x.it.title} (${R.rt(x)} min)` : '—';
  main.append(el('div', { class: 'page fade' }, profileBar('retro'), el('h1', {}, 'Retrospectiva'), el('div', { class: 'sub' }, yr === 'all' ? 'Toda a sua história no cinema' : `Seu ${yr} em filmes`),
    el('div', { class: 'tabsub' }, el('button', { class: yr === 'all' ? 'on' : '', onclick: () => pageRetro('all') }, 'Todos os anos'), ...years.map(y => el('button', { class: yr === y ? 'on' : '', onclick: () => pageRetro(y) }, y)), el('button', { class: 'btn red', style: 'padding:6px 16px', onclick: () => saveRetroCard(R, yr) }, 'Gerar cartão para compartilhar')),
    R.n ? null : el('div', { class: 'empty' }, 'Nada registrado neste período ainda. Marque filmes como vistos para ver suas estatísticas!'),
    R.n ? el('div', {}, el('div', { class: 'rpers' }, el('div', {}, el('b', {}, R.persona), el('span', {}, R.haveBoth ? (Math.abs(R.diff) < 0.5 ? 'Suas notas andam junto com as do IMDb.' : R.diff > 0 ? `Você é mais generoso que o IMDb (+${R.diff.toFixed(1)} em média).` : `Você é mais exigente que o IMDb (${R.diff.toFixed(1)} em média).`) : 'Dê notas aos filmes para ver como você se compara ao IMDb.'))),
      el('div', { class: 'rgrid' }, stat(R.n, 'filmes e séries'), stat(R.hours ? R.hours + ' h' : '—', 'de cinema (durações carregadas)'), stat(R.avgMine ? R.avgMine.toFixed(1) + ' ★' : '—', 'sua nota média'), stat(R.avgImdb ? R.avgImdb.toFixed(1) : '—', 'IMDb médio do que você viu'), stat(R.streak + (R.streak === 1 ? ' dia' : ' dias'), 'maior sequência'), stat(R.dayTop ? R.dayTop[1] : '—', R.dayTop ? `filmes em ${R.dayTop[0].split('-').reverse().join('/')}` : 'dia mais intenso')),
      el('div', { class: 'rgrid', style: 'margin-top:14px' }, ...(R.dirs[0] ? [el('div', { class: 'rstat' }, el('b', { style: 'font-size:21px' }, R.dirs[0].n || '?'), el('span', {}, `diretor(a) mais visto(a) · ${R.dirs[0].c} ${R.dirs[0].c === 1 ? 'filme' : 'filmes'}`))] : []), ...(R.acts[0] ? [el('div', { class: 'rstat' }, el('b', { style: 'font-size:21px' }, R.acts[0].n || '?'), el('span', {}, `ator/atriz mais visto(a) · ${R.acts[0].c} ${R.acts[0].c === 1 ? 'título' : 'títulos'}`))] : [])),
      el('div', { class: 'rpanels', style: 'margin-top:14px' },
        el('div', { class: 'rpanel' }, el('h3', {}, 'Diretores mais vistos'), R.dirs.length ? el('div', { class: 'plist' }, ...R.dirs.map(personRow)) : el('div', { style: 'color:var(--mut)' }, 'Carregando direção e elenco…')),
        el('div', { class: 'rpanel' }, el('h3', {}, 'Atores e atrizes mais vistos'), R.acts.length ? el('div', { class: 'plist' }, ...R.acts.map(personRow)) : el('div', { style: 'color:var(--mut)' }, 'Carregando direção e elenco…')),
        R.hi.length ? el('div', { class: 'rpanel' }, el('h3', {}, `Maior nota que você deu: ★ ${R.maxR}`), posters(R.hi.slice(0, 3)), R.hi.length > 3 ? el('small', { style: 'color:var(--mut)' }, `+${R.hi.length - 3} com a mesma nota`) : null) : null,
        R.lo.length && R.minR !== R.maxR ? el('div', { class: 'rpanel' }, el('h3', {}, `Menor nota que você deu: ★ ${R.minR}`), posters(R.lo.slice(0, 3)), R.lo.length > 3 ? el('small', { style: 'color:var(--mut)' }, `+${R.lo.length - 3} com a mesma nota`) : null) : null),
      el('div', { class: 'rpanels', style: 'margin-top:14px' }, el('div', { class: 'rpanel' }, el('h3', {}, yr === 'all' ? 'Filmes por ano' : 'Filmes por mês'), timeChart), el('div', { class: 'rpanel' }, el('h3', {}, 'Gêneros favoritos'), bars(R.genres.slice(0, 7))),
        el('div', { class: 'rpanel' }, el('h3', {}, 'Décadas'), bars(R.decades)), el('div', { class: 'rpanel' }, el('h3', {}, 'Suas notas'), cols(R.hist)),
        el('div', { class: 'rpanel' }, el('h3', {}, 'Curiosidades'), el('div', { style: 'line-height:2;color:#dcdce6' }, `Mais longo: ${title(R.longest)}`, el('br'), `Mais curto: ${title(R.shortest)}`, el('br'), `Maior sequência: ${R.streak} dia(s) seguidos`))),
      R.best.length ? el('div', { class: 'sect2' }, el('h2', {}, 'Seus mais bem avaliados'), el('div', { style: 'padding:0 4vw' }, posters(R.best))) : null,
      R.worst.length ? el('div', { class: 'sect2' }, el('h2', {}, 'Os que mais fizeram você sofrer (pelo IMDb)'), el('div', { style: 'padding:0 4vw' }, posters(R.worst))) : null) : null));
}
async function saveRetroCard(R, yr) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 1080, 1350); bg.addColorStop(0, '#3a0d1e'); bg.addColorStop(.55, '#12101e'); bg.addColorStop(1, '#07070b'); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = '#fff'; g.font = '900 34px sans-serif'; g.fillText('CINEMA', 70, 96); const w = g.measureText('CINEMA').width; const gr = g.createLinearGradient(70, 0, 400, 0); gr.addColorStop(0, '#ff3b5c'); gr.addColorStop(1, '#ffb347'); g.fillStyle = gr; g.fillText('STATION', 70 + w + 8, 96);
  g.fillStyle = '#fff'; g.font = '900 78px sans-serif'; g.fillText(yr === 'all' ? 'Minha história' : `Meu ${yr}`, 70, 220); g.font = '600 34px sans-serif'; g.fillStyle = '#ffd27a'; g.fillText(`${PROFILE?.avatar || ''} ${PROFILE?.name || ''} · ${R.persona}`, 70, 280);
  const big = (v, l, x, y) => { g.fillStyle = '#ffb347'; g.font = '900 110px sans-serif'; g.fillText(String(v), x, y); g.fillStyle = '#d6d6e2'; g.font = '30px sans-serif'; g.fillText(l, x, y + 44); };
  big(R.n, 'filmes e séries', 70, 440); big(R.hours ? R.hours + ' h' : '—', 'de cinema', 560, 440);
  g.fillStyle = '#fff'; g.font = '800 36px sans-serif'; g.fillText('Gêneros favoritos', 70, 600); const mx = Math.max(1, ...R.genres.slice(0, 5).map(x => x[1]));
  R.genres.slice(0, 5).forEach(([n, v], i) => { const y = 650 + i * 62; g.fillStyle = '#e8e8f0'; g.font = '30px sans-serif'; g.fillText(n, 70, y + 30); g.fillStyle = '#ffffff18'; g.fillRect(330, y + 8, 560, 26); const bg2 = g.createLinearGradient(330, 0, 890, 0); bg2.addColorStop(0, '#ff3b5c'); bg2.addColorStop(1, '#ffb347'); g.fillStyle = bg2; g.fillRect(330, y + 8, 560 * v / mx, 26); g.fillStyle = '#ddd'; g.fillText(String(v), 910, y + 30); });
  g.fillStyle = '#fff'; g.font = '800 36px sans-serif'; g.fillText('Meus favoritos', 70, 1010);
  const imgs = R.best.slice(0, 5).map(x => posterSrc(x.it)).filter(Boolean);
  await Promise.all(imgs.map((u, i) => new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { try { g.drawImage(im, 70 + i * 196, 1040, 180, 270); } catch {} res(); }; im.onerror = res; im.src = u; })));
  if (!imgs.length) { g.fillStyle = '#9a9aae'; g.font = '28px sans-serif'; g.fillText('Dê notas aos filmes para ter seus favoritos aqui', 70, 1100); }
  try { await API.saveTicket(c.toDataURL('image/png'), `Retrospectiva ${yr === 'all' ? 'geral' : yr}`); toast('Cartão salvo na pasta Imagens/CinemaStation '); } catch { toast('Não consegui salvar o cartão.'); }
}

// ---------- noite de cinema ----------
let SKIP = new Set(), NIGHT = { genre: 0, maxMin: 0 }, nightBusy = false;
async function nightPool(f) {
  const unseen = fromLib(ST.list).filter(i => !ST.seen[i.key] && !SKIP.has(i.key));
  if (unseen.length) { let pool = unseen; if (f.genre) pool = pool.filter(i => i.genres?.includes(f.genre)); return { pool, src: 'list', total: unseen.length }; }
  let pool = [], err = false;
  for (let i = 0; i < 4 && pool.length < 6; i++) {   // tenta outras páginas se tudo já foi visto
    const r = await T('/discover/movie', { 'vote_average.gte': 8, 'vote_count.gte': 1500, sort_by: 'vote_count.desc', page: 1 + Math.floor(Math.random() * 8), with_genres: f.genre || '' });
    if (r.error) { err = true; break; }
    (r.results || []).filter(x => (x.poster_path || window.__mock) && !ST.seen['m:' + x.id] && !SKIP.has('m:' + x.id) && !pool.some(p => p.id === x.id)).forEach(x => pool.push(norm(x, 'movie')));
  }
  return { pool, src: 'fallback', total: 0, err };
}
async function nightPick(f) {
  const { pool, src, total, err } = await nightPool(f); if (!pool.length) return { empty: true, src, total, err };
  const shuffled = pool.slice().sort(() => Math.random() - 0.5);
  for (const it of shuffled.slice(0, 8)) {
    await ensureRating(it, false);
    if (f.maxMin && (ST.rt[it.key] || 0) > f.maxMin) continue;
    if (src === 'fallback' && ST.imdb[it.key] != null && ST.imdb[it.key] < 8) continue;
    return { it, src, total, pool: shuffled };
  }
  return { empty: true, src, total, why: 'filtros' };
}
function pageNight() {
  const pg = el('div', { class: 'page fade night' }), view = el('div', { class: 'nview' }), track = el('div', { class: 'ntrack' }), out = el('div', {});
  view.append(track); const chip = (label, key, val) => el('button', { class: NIGHT[key] === val ? 'on' : '', onclick: () => { NIGHT[key] = val; pageNight(); } }, label);
  const btn = el('button', { class: 'nbtn', onclick: () => roll() }, 'SORTEAR');
  const total = fromLib(ST.list).filter(i => !ST.seen[i.key]).length;
  pg.append(el('div', { class: 'tabsub' }, el('button', { onclick: () => go('list') }, '← Voltar para Minha lista')), el('h1', {}, 'Noite de Cinema'), el('div', { class: 'sub' }, total ? `O destino escolhe um filme da sua watchlist (${total} esperando)` : 'Sua watchlist está vazia: o destino escolhe um filme com nota acima de 8 que você ainda não viu'),
    el('div', { class: 'nfilters' }, el('span', {}, 'Tempo:'), chip('Qualquer', 'maxMin', 0), chip('Até 100 min', 'maxMin', 100), chip('Até 130 min', 'maxMin', 130), el('span', { style: 'margin-left:14px' }, 'Gênero:'), chip('Qualquer', 'genre', 0), ...[[35, 'Comédia'], [28, 'Ação'], [18, 'Drama'], [27, 'Terror'], [878, 'Ficção'], [53, 'Suspense'], [16, 'Animação']].map(([id, n]) => chip(n, 'genre', id))), view, btn, out);
  main.innerHTML = ''; main.append(pg);
  async function roll() {
    if (nightBusy) return; nightBusy = true; btn.disabled = true; out.innerHTML = ''; btn.textContent = 'Sorteando…';
    const r = await nightPick(NIGHT);
    if (r.empty) { nightBusy = false; btn.disabled = false; btn.textContent = 'SORTEAR'; return out.append(el('div', { class: 'empty' }, r.why ? 'Nenhum filme encontrado com esses filtros. Tente outro tempo ou gênero.' : r.src === 'list' ? 'Nada na sua lista combina com esse gênero.' : r.err ? 'Não consegui buscar sugestões agora (sem conexão com o TMDB?).' : 'Você já viu todas as sugestões desse filtro! Tente outro gênero.')); }
    const pool = r.pool, WIN = 30, strip = Array.from({ length: 36 }, (_, i) => (i === WIN ? r.it : pool[Math.floor(Math.random() * pool.length)]));
    track.style.transition = 'none'; track.style.transform = 'translateX(0)'; track.innerHTML = ''; strip.forEach(i => { const c = el('div', { class: 'ncard' }); const tmp = el('div'); paint(tmp, i); c.style.backgroundImage = tmp.style.backgroundImage; if (tmp.classList.contains('ph')) { c.classList.add('ph'); c.textContent = i.title; } track.append(c); });
    void track.offsetWidth; const target = WIN * 160 - (view.clientWidth / 2 - 75); track.style.transition = 'transform 4.6s cubic-bezier(.12,.75,.12,1)'; track.style.transform = `translateX(${-target}px)`;
    ST.stats.nights = (ST.stats.nights || 0) + 1; ST.stats.picked[r.it.key] = Date.now(); keep(r.it); save();
    setTimeout(() => { reveal(r); nightBusy = false; btn.disabled = false; btn.textContent = 'SORTEAR DE NOVO'; trophyCheck(); }, 4900);
  }
  async function reveal(r) {
    const it = r.it, d = await T(`/movie/${it.id}`), imdb = ST.imdb[it.key], rt = ST.rt[it.key] || d.runtime;
    const big = el('div', { class: 'big' }); paint(big, it); big.style.backgroundImage = big.style.backgroundImage || '';
    out.innerHTML = ''; out.append(el('div', { class: 'nresult' }, big, el('div', { class: 'ninfo' }, el('span', { class: 'src' }, r.src === 'list' ? 'Da sua watchlist' : 'Sugestão com nota acima de 8 (você ainda não viu)'), titleEl(it),
      el('div', { class: 'meta', style: 'margin-top:8px' }, it.year ? el('span', {}, it.year) : null, imdb != null ? el('span', { style: 'color:#f5c518;font-weight:700' }, 'IMDb ' + imdb.toFixed(1)) : el('span', { class: 'nota' }, '★ ' + (d.vote_average || it.vote || 0).toFixed(1)), rt ? el('span', {}, rt + ' min') : null, ...(d.genres || []).slice(0, 3).map(g => el('span', { class: 'tag' }, g.name))),
      el('p', {}, d.overview || it.overview || 'Sem sinopse.'),
      el('div', { class: 'acts' }, el('button', { class: 'btn white', onclick: () => play(it) }, '▶  Assistir agora'), el('button', { class: 'btn ghost', onclick: () => openDetails(it) }, 'ⓘ Detalhes'), el('button', { class: 'btn ghost', onclick: () => { SKIP.add(it.key); roll(); } }, '↻ Não quero esse'), el('button', { class: 'btn ghost', onclick: () => { if (!ST.seen[it.key]) toggleSeen(it); SKIP.add(it.key); roll(); } }, '✓ Já vi, sortear outro')))));
  }
}

// ---------- Modo TV: navegação por setas / controle / gamepad ----------
let TV = false, tvIdleT = 0;
const TV_SEL = 'button:not([disabled]), a[data-page], input, select, textarea, .card, .pcard, .ep, .item, .stile, .lad, .opt, .ncard, .trophy.saga, .wcard';
const tvVisible = e => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden'; };
function tvRoot() { for (const q of ['.ask', '#modal', '#end', '#player', '#onboard', '#profiles', '#setup']) { const e = document.querySelector(q); if (e && !e.classList.contains('hidden')) return e; } return document.body; }
const tvCands = () => [...tvRoot().querySelectorAll(TV_SEL)].filter(e => !e.closest('.cover') && !e.closest('.hidden') && tvVisible(e));
function tvFocus(e) { e.setAttribute('tabindex', '-1'); e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); }
function tvMove(dir) {
  const cands = tvCands(); if (!cands.length) return; let cur = document.activeElement; if (!cands.includes(cur)) cur = null;
  if (!cur) return tvFocus(cands.find(e => e.matches('.hero .btn, .nbtn, .cta')) || cands.find(e => e.matches('.card, .pcard')) || cands[0]);
  const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bs = 1e12;
  for (const e of cands) {
    if (e === cur) continue; const q = e.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
    if (!(dir === 'right' ? dx > 4 : dir === 'left' ? dx < -4 : dir === 'down' ? dy > 4 : dy < -4)) continue;
    const horiz = dir === 'left' || dir === 'right', sc = (horiz ? Math.abs(dx) : Math.abs(dy)) + (horiz ? Math.abs(dy) : Math.abs(dx)) * 2.2; if (sc < bs) { bs = sc; best = e; }
  }
  if (best) tvFocus(best);
}
function tvBack() {
  const ask = document.querySelector('.ask'); if (ask) { ask.querySelector('.btn.ghost')?.click(); return; }
  if (!$('#modal').classList.contains('hidden')) return closeModal();
  if (!$('#end').classList.contains('hidden')) return $('#end').querySelector('.btn.ghost:last-child')?.click();
  if (!$('#player').classList.contains('hidden')) return leavePlayer();
  if (['#onboard', '#profiles', '#setup'].some(q => !$(q).classList.contains('hidden'))) return;
  if (PAGE === 'night') return go('list'); if (PAGE !== 'home') go('home');
}
function setTV(on, quiet) {
  TV = !!on; localStorage.setItem('tv', TV ? '1' : '0'); document.documentElement.classList.toggle('tv', TV); API.setFullscreen(TV);
  if (TV) { requestAnimationFrame(gpLoop); setTimeout(() => tvMove('down'), 400); if (!quiet) toast('Modo TV ligado — setas/controle navegam, Enter confirma, Esc volta, F10 desliga'); } else if (!quiet) toast('Modo TV desligado');
}
const gpSt = {};
function gpAct(k) {
  if (['up', 'down', 'left', 'right'].includes(k)) return tvMove(k);
  if (k === 'ok') { const a = document.activeElement; if (a && a !== document.body) a.click(); } else if (k === 'back') tvBack(); else if (k === 'search') $('#sbtn').click();
  else if (k === 'prev' || k === 'next') { const o = ['home', 'tv', 'movie', 'anime', 'list', 'ai'], i = o.indexOf(PAGE === 'night' ? 'list' : PAGE); if (ST) go(o[(Math.max(0, i) + (k === 'next' ? 1 : o.length - 1)) % o.length]); }
}
function gpLoop() {
  if (!TV) return; requestAnimationFrame(gpLoop); const now = performance.now();
  for (const g of (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(Boolean)) {
    const b = i => !!g.buttons[i]?.pressed, ax = g.axes || [], act = { up: b(12) || ax[1] < -0.6, down: b(13) || ax[1] > 0.6, left: b(14) || ax[0] < -0.6, right: b(15) || ax[0] > 0.6, ok: b(0), back: b(1), search: b(3), prev: b(4), next: b(5) };
    for (const [k, on] of Object.entries(act)) { const st = gpSt[k] ||= { on: false, t: 0, rep: false }, dir = ['up', 'down', 'left', 'right'].includes(k);
      if (on && !st.on) { st.t = now; st.rep = false; gpAct(k); } else if (on && dir && now - st.t > (st.rep ? 110 : 360)) { st.t = now; st.rep = true; gpAct(k); } st.on = on; }
  }
}
addEventListener('keydown', e => {
  if (e.key === 'F10') { e.preventDefault(); return setTV(!TV); }
  if (!TV) return; const a = document.activeElement, typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'), dirs = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  if (dirs[e.key] && !(typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) { e.preventDefault(); e.stopImmediatePropagation(); tvMove(dirs[e.key]); }
  else if (e.key === 'Enter' && !typing && a && a !== document.body) { e.preventDefault(); a.click(); }
  else if (e.key === 'Escape' || e.key === 'BrowserBack' || (e.key === 'Backspace' && !typing)) { e.preventDefault(); e.stopImmediatePropagation(); tvBack(); }
}, true);
addEventListener('mousemove', () => { document.documentElement.classList.remove('idle'); clearTimeout(tvIdleT); if (TV) tvIdleT = setTimeout(() => document.documentElement.classList.add('idle'), 3000); });

// ---------- perfis (contas locais) ----------
let PROFILE = null;
const EMOJIS = ['🎬', '🍿', '🦊', '🐼', '🦁', '🐙', '🦄', '🐸', '👾', '🤖', '👻', '🎭', '🚀', '🧙', '🦖', '🌟'];
const fotoDe = id => localStorage.getItem('cs:foto:' + id);
function pintaGear() {
  const g = $('#gear'), f = fotoDe(PROFILE.id);
  g.textContent = f ? '' : PROFILE.avatar; g.style.background = f ? `url(${f}) center/cover` : '';
}
function escolherFoto() {
  const i = el('input', { type: 'file', accept: 'image/*' });
  i.onchange = () => {
    const img = new Image(), url = URL.createObjectURL(i.files[0]);
    img.onload = () => {
      const c = document.createElement('canvas'), m = Math.min(img.width, img.height); c.width = c.height = 256;
      c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 256, 256);
      localStorage.setItem('cs:foto:' + PROFILE.id, c.toDataURL('image/jpeg', 0.85)); URL.revokeObjectURL(url); pintaGear(); settingsModal(); toast('Foto atualizada');
    };
    img.onerror = () => toast('Não consegui abrir essa imagem'); img.src = url;
  };
  i.click();
}
async function proximoIcone() {
  PROFILE = await API.updateProfile({ avatar: EMOJIS[(EMOJIS.indexOf(PROFILE.avatar) + 1) % EMOJIS.length] });
  localStorage.removeItem('cs:foto:' + PROFILE.id); pintaGear(); settingsModal();
}
const avatarEl = (p, extra = '') => el('div', { class: 'avatar ' + extra, style: `background:linear-gradient(135deg,hsl(${hash(p.name + p.id) % 360},60%,38%),hsl(${(hash(p.name + p.id) + 50) % 360},65%,22%))` + (fotoDe(p.id) ? `;background:url(${fotoDe(p.id)}) center/cover` : '') }, fotoDe(p.id) ? null : p.avatar, p.hasPin ? el('span', { class: 'lock' }, icon('lock')) : null);
const promptText = (msg, password) => new Promise(res => { const i = el('input', { type: password ? 'password' : 'text', maxlength: password ? 6 : 24, style: 'width:100%;margin-bottom:16px;text-align:center', placeholder: password ? 'PIN' : '' }); const d = el('div', { class: 'ask', style: 'z-index:120' }, el('div', { class: 'askbox' }, el('p', {}, msg), i, el('div', { class: 'btns' }, el('button', { class: 'btn red', onclick: () => { d.remove(); res(i.value); } }, 'OK'), el('button', { class: 'btn ghost', onclick: () => { d.remove(); res(null); } }, 'Cancelar')))); i.addEventListener('keydown', e => e.key === 'Enter' && (d.remove(), res(i.value))); document.body.append(d); i.focus(); });
async function showProfiles() {
  const P = $('#profiles'); P.classList.remove('hidden'); P.innerHTML = ''; const r = await API.profiles();
  if (!r.profiles.length) return profileForm('first');
  const grid = el('div', { class: 'pgrid' }, ...r.profiles.map(p => el('div', { class: 'pcard', onclick: () => pickProfile(p) }, avatarEl(p), el('span', {}, p.name))), el('div', { class: 'pcard', onclick: () => profileForm('new') }, el('div', { class: 'avatar plus' }, '＋'), el('span', {}, 'Novo perfil')));
  P.append(el('div', { class: 'pwrap' }, el('h1', {}, 'Quem está assistindo?'), el('div', { class: 'lead2' }, 'Cada perfil tem os próprios filmes vistos, notas, troféus e conta do Stremio.'), grid,
    el('button', { class: 'btn ghost', onclick: async () => { const x = await API.importProfile(); if (x?.error) toast(x.error); else if (x) { toast('Perfil importado'); showProfiles(); } } }, 'Importar perfil de um arquivo')));
}
async function pickProfile(p) {
  let pin = ''; if (p.hasPin) { pin = await promptText(`PIN de ${p.name}`, true); if (pin === null) return; }
  const r = await API.selectProfile({ id: p.id, pin }); if (!r.ok) return toast(r.error); enterProfile(r.profile);
}
function profileForm(mode) {
  const P = $('#profiles'); P.classList.remove('hidden'); P.innerHTML = '';
  let avatar = EMOJIS[Math.floor(Math.random() * EMOJIS.length)]; const name = el('input', { placeholder: 'Seu nome', maxlength: 24 }), pin = el('input', { type: 'password', placeholder: 'opcional — 4 dígitos', maxlength: 6, inputmode: 'numeric' });
  const emo = el('div', { class: 'emojis' }, ...EMOJIS.map(e => el('button', { class: e === avatar ? 'on' : '', onclick: ev => { avatar = e; emo.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === ev.currentTarget)); } }, e)));
  const go2 = async () => { if (!name.value.trim()) return toast('Digite um nome'); if (pin.value && !/^\d{4,6}$/.test(pin.value)) return toast('O PIN deve ter de 4 a 6 números'); const p = await API.createProfile({ name: name.value, avatar, pin: pin.value }); const r = await API.selectProfile({ id: p.id, pin: pin.value }); if (r.ok) enterProfile(r.profile); };
  name.addEventListener('keydown', e => e.key === 'Enter' && go2());
  P.append(el('div', { class: 'pwrap' }, el('h1', {}, mode === 'first' ? 'Bem-vindo ao CinemaStation' : 'Novo perfil'), el('div', { class: 'lead2' }, mode === 'first' ? 'Crie seu perfil para guardar seus filmes vistos, notas e troféus. Não precisa de Letterboxd.' : 'Cada pessoa tem seus próprios dados.'),
    el('div', { class: 'pform' }, el('label', {}, 'Nome'), name, el('label', {}, 'Avatar'), emo, el('label', {}, 'PIN (para ninguém mexer no seu perfil)'), pin,
      el('div', { style: 'display:flex;gap:10px;margin-top:22px' }, el('button', { class: 'btn red', onclick: go2 }, 'Criar perfil'), mode === 'new' ? el('button', { class: 'btn ghost', onclick: showProfiles }, 'Voltar') : null))));
  name.focus();
}
async function enterProfile(p) {
  PROFILE = p; $('#profiles').classList.add('hidden'); main.innerHTML = '';
  const boot = await API.boot();
  ST = { ...blank(), ...(boot.state || {}) }; for (const k of Object.keys(blank())) if (ST[k] === undefined) ST[k] = blank()[k];
  if (!ST.fixCont) { Object.keys(ST.seen).forEach(k => { if (ST.items[k]?.type === 'movie') delete ST.progress[k]; }); ST.fixCont = true; save(); }   // limpa o que já estava preso
  LBW = boot.watched; LBL = boot.watchlist; CAT = {}; pintaGear();
  if (!boot.hasKey) { $('#setup').classList.remove('hidden'); $('#keygo').onclick = async () => { const ok = await API.setKey($('#keyin').value); if (ok) { $('#setup').classList.add('hidden'); start(); } else toast('Chave inválida'); }; } else start();
}

// ---------- primeiros filmes (para quem não tem Letterboxd) ----------
function onboarding() {
  return new Promise(async res => {
    const O = $('#onboard'); O.classList.remove('hidden'); O.innerHTML = ''; const sel = new Map();
    const count = el('b', {}, '0 selecionados'), grid = el('div', { class: 'grid obgrid' }), finish = () => { sel.forEach(it => { keep(it); ST.seen[it.key] = { date: '', manual: true }; }); ST.onboarded = true; save(); O.classList.add('hidden'); O.innerHTML = ''; res(); };
    const bar = el('div', { class: 'obbar' }, count, el('button', { class: 'btn red', onclick: finish }, 'Continuar'), el('button', { class: 'btn ghost', onclick: async () => { const r = await API.importCsv(); if (r) { const b = await API.boot(); LBW = b.watched; LBL = b.watchlist; toast(`Letterboxd importado: ${r.watched} filmes`); finish(); } } }, 'Tenho Letterboxd (importar CSV)'));
    O.append(el('div', { class: 'pwrap', style: 'max-width:1100px' }, el('h1', {}, `Olá, ${PROFILE.name}! Quais destes você já viu?`), el('div', { class: 'lead2' }, 'Toque nos filmes que já assistiu. Isso começa seu histórico e seus troféus. Você pode marcar mais depois, a qualquer hora.'), grid), bar);
    const seen = new Set(), items = [];
    for (const [ep, pages] of [['/movie/popular', 6], ['/movie/top_rated', 3]]) for (let pg = 1; pg <= pages && items.length < 140; pg++) { const r = await T(ep, { page: pg }); if (r.error) break; (r.results || []).forEach(x => { if ((x.poster_path || window.__mock) && !seen.has(x.id)) { seen.add(x.id); items.push(norm(x, 'movie')); } }); }
    if (!items.length) grid.append(el('div', { class: 'empty' }, 'Não consegui carregar a lista agora. Toque em Continuar e marque os filmes depois.'));
    items.slice(0, 140).forEach(it => { const p = el('div', { class: 'poster' }); paint(p, it); const c = el('div', { class: 'card', onclick: () => { sel.has(it.key) ? sel.delete(it.key) : sel.set(it.key, it); c.classList.toggle('sel', sel.has(it.key)); count.textContent = `${sel.size} selecionados`; } }, p, el('div', { class: 'obt' }, it.title)); grid.append(c); });
  });
}

// ---------- configurações ----------
async function settingsModal() {
  const m = $('#modal'); m.classList.remove('hidden'); m.innerHTML = ''; m.onclick = e => { if (e.target === m) closeModal(); };
  const info = await API.configInfo(), st = await API.stremioStatus(), up = await API.updaterStatus(), key = el('input', { placeholder: 'cole aqui a chave do TMDB', style: 'flex:1' });
  const h = t => el('h3', { style: 'margin:24px 0 4px' }, t), note = t => el('div', { style: 'color:var(--mut);font-size:13px;line-height:1.5' }, t);
  const adv = el('div', { class: 'hidden' },
    h('Stremio'), note(`O player roda dentro do app. Para torrents e vídeos que precisam de conversão, o app usa o servidor local do Stremio (inicia sozinho em segundo plano se o Stremio estiver instalado). Servidor agora: ${st.server ? 'ativo' : '— parado'}.`),
    el('div', { class: 'crow' }, el('button', { onclick: async () => { toast('Iniciando…'); const r = await API.stremioStart(); toast(r.ok ? 'Servidor do Stremio ativo ' : r.how === 'notfound' ? 'Stremio não encontrado neste PC.' : 'Não consegui iniciar o servidor.'); } }, 'Iniciar servidor do Stremio'), el('button', { onclick: () => API.openApp('stremio://') }, 'Abrir o app do Stremio')),
    h('Compatibilidade de vídeo'), note('Se muitos vídeos dão "não suportado", ligue esta opção: o app deixa de tentar tocar HEVC (H.265) por conta própria e o servidor do Stremio converte o vídeo. Vale depois de reiniciar o app.'),
    el('div', { class: 'crow' }, el('button', { onclick: async e => { const on = !(await API.configInfo()).noHevc; await API.setNoHevc?.(on); e.target.textContent = 'Conversão de HEVC no servidor: ' + (on ? 'LIGADA' : 'desligada'); toast(on ? 'Ligada. Reinicie o CinemaStation para valer.' : 'Desligada. Reinicie o CinemaStation para valer.'); } }, 'Conversão de HEVC no servidor: ' + (info.noHevc ? 'LIGADA' : 'desligada'))),
    el('div', { class: 'crow' }, el('button', { onclick: e => { const on = localStorage.getItem('cs:autoInternal') === '0'; localStorage.setItem('cs:autoInternal', on ? '1' : '0'); e.target.textContent = 'Converter e tocar dentro do app automaticamente: ' + (on ? 'LIGADO' : 'desligado'); } }, 'Converter e tocar dentro do app automaticamente: ' + (localStorage.getItem('cs:autoInternal') === '0' ? 'desligado' : 'LIGADO'))),
    h('Atualizações'), note(`Versão instalada: ${up.version}. ${up.url ? (up.fromFile ? 'Endereço definido pelo config.json.' : 'Endereço configurado.') : 'Sem endereço configurado.'}`),
    up.fromFile ? null : el('div', { class: 'crow' }, (() => { const u = el('input', { placeholder: 'https://raw.githubusercontent.com/USUARIO/REPO/main', style: 'flex:1' }); u.value = up.url || ''; u.id = 'upurl'; return u; })(), el('button', { onclick: async () => { await API.updaterSetUrl($('#upurl').value); toast('Endereço salvo'); } }, 'Salvar')),
    el('div', { class: 'crow' }, el('button', { onclick: async () => { toast('Verificando…'); const r = await API.updaterCheck(); toast({ nourl: 'Nenhum endereço de atualização configurado.', badurl: 'O endereço precisa começar com https://', uptodate: 'Você já está na versão mais recente ', ready: `Atualização ${r.version} baixada. Reinicie para aplicar.`, needshell: 'Esta atualização exige baixar o programa de novo.', error: 'Não consegui verificar: ' + (r.error || '') }[r.status] || 'Pronto'); } }, 'Verificar atualizações agora')),
    h('Sala de cinema'), note('Endereço do servidor de salas. Normalmente chega sozinho pelas atualizações (arquivo room.json no GitHub).'),
    el('div', { class: 'crow' }, (() => { const u = el('input', { placeholder: 'wss://seu-servidor.onrender.com', style: 'flex:1', id: 'roomurl' }); API.roomUrl().then(v => { u.value = v || ''; }); return u; })(), el('button', { onclick: async () => { await API.roomSetUrl($('#roomurl').value); toast('Endereço salvo'); } }, 'Salvar')),
    h('Chave do TMDB'), info.hasBundledKey ? note('Usando a chave que veio junto com o programa.') : info.hasUserKey ? note('Chave configurada.') : note('Gratuita: themoviedb.org → Configurações → API.'),
    info.hasBundledKey ? null : el('div', { class: 'crow' }, key, el('button', { class: 'btn red', onclick: async () => { if (!key.value.trim()) return; await API.setKey(key.value); toast('Chave salva. Reabra o app para recarregar tudo.'); } }, 'Salvar')),
    info.hasKey && !info.hasBundledKey ? el('div', { class: 'crow' }, el('button', { onclick: async () => { const r = await API.exportConfig(); if (r && !r.error) toast('Salvo! Coloque esse config.json ao lado do CinemaStation.exe dos seus amigos.'); } }, 'Gerar config.json para amigos')) : null,
    h('Perfil'), el('div', { class: 'crow' }, el('button', { style: 'color:#ff6b81', onclick: async () => { if (await ask(`Excluir o perfil "${PROFILE.name}" e todos os dados dele? Isso não pode ser desfeito.`, 'Excluir', 'Cancelar')) { await API.deleteProfile(PROFILE.id); location.reload(); } } }, 'Excluir este perfil')));
  let taps = 0;
  const ver = el('div', { style: 'margin-top:28px;color:var(--mut);font-size:12px;user-select:none', onclick: () => { if (++taps >= 5) { taps = 0; adv.classList.toggle('hidden'); toast(adv.classList.contains('hidden') ? 'Opções avançadas ocultas' : 'Opções avançadas liberadas'); } } }, 'CinemaStation ' + up.version);
  m.append(el('div', { class: 'mbox' }, el('button', { class: 'mclose', onclick: closeModal }, '✕'), el('div', { class: 'cedit' },
    el('div', { style: 'display:flex;gap:16px;align-items:center' }, avatarEl(PROFILE, ''), el('div', {}, el('h2', { style: 'margin:0' }, PROFILE.name), note(`${Object.keys(ST.seen).length} filmes no histórico`))),
    el('div', { class: 'crow', style: 'flex-wrap:wrap' }, el('button', { onclick: () => location.reload() }, 'Trocar de perfil'), el('button', { onclick: async () => { const n = await promptText('Novo nome do perfil'); if (n && n.trim()) { PROFILE = await API.updateProfile({ name: n }); toast('Nome alterado'); settingsModal(); } } }, 'Renomear'),
      el('button', { onclick: async () => { const x = await promptText('Novo PIN (4 a 6 números). Deixe em branco para remover.', true); if (x === null) return; if (x && !/^\d{4,6}$/.test(x)) return toast('PIN inválido'); PROFILE = await API.updateProfile({ pin: x || null }); toast(x ? 'PIN definido' : 'PIN removido'); } }, 'PIN'),
      el('button', { onclick: async () => { const f = await API.exportProfile(); if (f) toast('Perfil salvo em ' + f); } }, 'Exportar perfil'),
      el('button', { onclick: escolherFoto }, 'Escolher foto'), el('button', { onclick: proximoIcone }, 'Trocar ícone')),
    h('Letterboxd (opcional)'), note(`Quem usa Letterboxd pode importar o histórico: Letterboxd → Settings → Import & Export → Export your data. ${LBW.length || LBL.length ? `Importado: ${LBW.length} assistidos, ${LBL.length} na watchlist.` : ''}`),
    el('div', { class: 'crow' }, el('button', { onclick: async () => { const r = await API.importCsv(); if (!r) return; const b = await API.boot(); LBW = b.watched; LBL = b.watchlist; toast(`Importado: ${r.watched} assistidos, ${r.watchlist} na watchlist`); closeModal(); importLB(); } }, 'Importar arquivos CSV…')),
    adv, ver)));
}

// ---------- TV ao vivo (listas M3U públicas) ----------
const GH = 'https://raw.githubusercontent.com/';
// cada item é uma lista; dentro dele, o segundo endereço só é usado se o primeiro falhar
const TVL_PAISES = {
  br: { nome: 'Brasil', grupo: 'Brazil', listas: [['https://iptv-org.github.io/iptv/countries/br.m3u'], [GH + 'iptv-org/iptv/master/streams/br.m3u']] },
  pt: { nome: 'Portugal', grupo: 'Portugal', listas: [['https://iptv-org.github.io/iptv/countries/pt.m3u'], [GH + 'iptv-org/iptv/master/streams/pt.m3u']] },
  us: { nome: 'EUA', grupo: 'USA', listas: [['https://iptv-org.github.io/iptv/countries/us.m3u', GH + 'iptv-org/iptv/master/streams/us.m3u']] },
};
const TVL_EXTRA = GH + 'Free-TV/IPTV/master/playlist.m3u8';
const TVL_CATS = { General: 'Geral', News: 'Notícias', Sports: 'Esportes', Movies: 'Filmes', Series: 'Séries', Kids: 'Infantil', Animation: 'Animação', Music: 'Música', Religious: 'Religiosos', Entertainment: 'Entretenimento', Documentary: 'Documentários', Education: 'Educativos', Culture: 'Cultura', Legislative: 'Legislativos', Business: 'Negócios', Lifestyle: 'Estilo de vida', Comedy: 'Comédia', Shop: 'Compras', Family: 'Família', Classic: 'Clássicos', Weather: 'Tempo', Outdoor: 'Natureza', Travel: 'Viagem', Cooking: 'Culinária', Science: 'Ciência', Auto: 'Carros', Relax: 'Relax' };
const tvlCache = {};
let tvlPais = 'br', tvlCat = 'Todos', tvlBusca = '', tvlSeq = 0;

function tvlLer(txt, soGrupo) {
  const out = []; let c = null;
  for (let l of txt.split('\n')) {
    l = l.trim(); if (!l) continue;
    if (l.startsWith('#EXTINF')) {
      const at = {}; l.replace(/([\w-]+)="([^"]*)"/g, (_, k, v) => { at[k] = v; });
      const virg = l.indexOf(',', l.lastIndexOf('"') + 1), nome = l.slice(virg + 1).trim();
      c = { nome, id: (at['tvg-id'] || '').split('@')[0], logo: at['tvg-logo'] || '', grupo: at['group-title'] || '', headers: {} };
      if (at['http-referrer']) c.headers.Referer = at['http-referrer'];
      if (at['http-user-agent']) c.headers['User-Agent'] = at['http-user-agent'];
    } else if (l.startsWith('#EXTVLCOPT') && c) {
      const m = l.match(/http-(referrer|user-agent)=(.+)/i); if (m) c.headers[m[1].toLowerCase() === 'referrer' ? 'Referer' : 'User-Agent'] = m[2].trim();
    } else if (!l.startsWith('#') && c) {
      // o player não abre páginas do YouTube/Twitch; canais adultos ficam de fora
      if (/^https?:\/\/[^\s<>"'`]+$/i.test(l) && !/youtube\.com|youtu\.be|twitch\.tv|dailymotion\.com/i.test(l) && !/xxx|adult/i.test(c.grupo) && (!soGrupo || c.grupo === soGrupo)) out.push({ ...c, url: l });
      c = null;
    }
  }
  return out;
}
const tvlLimpo = n => n.replace(/\([^)]*\d{3,4}[pi][^)]*\)|\[[^\]]*\]|[Ⓐ-ⓩ]/g, '').trim();
const tvlChave = n => tvlLimpo(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(hd|sd|fhd)\b|[^a-z0-9+]/g, '');
const tvlNota = f => (/geo-?blocked/i.test(f.bruto) ? -20 : 0) + (/not 24\/7/i.test(f.bruto) ? -10 : 0) + (f.res >= 720 ? 3 : f.res ? 1 : 2) + (f.url.startsWith('https') ? 1 : 0);
// junta o mesmo canal vindo de listas diferentes: cada endereço vira uma fonte reserva
function tvlJuntar(itens) {
  const porNome = new Map(), porId = new Map(), canais = [];
  for (const x of itens) {
    const k = tvlChave(x.nome); if (!k) continue;
    let c = (x.id && porId.get(x.id)) || porNome.get(k);
    if (!c) canais.push(c = { key: k, nome: tvlLimpo(x.nome), logo: '', cats: [], fontes: [] });
    porNome.set(k, c); if (x.id) porId.set(x.id, c);
    c.logo ||= x.logo;
    for (const g of x.grupo.split(';')) if (TVL_CATS[g] && !c.cats.includes(TVL_CATS[g])) c.cats.push(TVL_CATS[g]);
    if (!c.fontes.some(f => f.url === x.url)) c.fontes.push({ url: x.url, headers: x.headers, bruto: x.nome, res: +(x.nome.match(/(\d{3,4})[pi]\b/) || [])[1] || 0 });
  }
  for (const c of canais) c.fontes.sort((a, b) => tvlNota(b) - tvlNota(a));
  return canais.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
async function tvlBaixar(enderecos, soGrupo) {
  for (const u of enderecos) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined });
      if (r.ok) { const l = tvlLer(await r.text(), soGrupo); if (l.length) return l; }
    } catch {}
  }
  return [];
}
async function tvlCanais(pais) {
  const hit = tvlCache[pais]; if (hit && Date.now() - hit.t < 30 * 60 * 1000) return hit.l;
  const p = TVL_PAISES[pais];
  const listas = await Promise.all([...p.listas.map(e => tvlBaixar(e)), tvlBaixar([TVL_EXTRA], p.grupo)]);
  const l = tvlJuntar(listas.flat());
  if (!l.length) throw new Error('sem canais');
  tvlCache[pais] = { t: Date.now(), l }; return l;
}
// a fonte que funcionou da última vez vem primeiro
function tvlFontes(c) {
  const boa = localStorage.getItem('cs:tvfonte:' + c.key);
  return [...c.fontes].sort((a, b) => (b.url === boa) - (a.url === boa));
}

function tvlCartao(c, redesenha) {
  ST.tvFav ||= [];
  const fav = ST.tvFav.includes(c.key);
  const logo = el('div', { class: 'tvl-logo' }, el('span', {}, c.nome.slice(0, 2).toUpperCase()));
  if (c.logo) { const i = el('img', { referrerpolicy: 'no-referrer', alt: '' }); i.onload = () => logo.replaceChildren(i); i.src = c.logo; }
  return el('div', { class: 'tvl-card' },
    el('button', { class: 'tvl-abrir', onclick: () => tvlTocar(c) }, logo, el('b', {}, c.nome), el('small', {}, `${c.fontes.length} fonte${c.fontes.length > 1 ? 's' : ''}`)),
    el('button', { class: 'tvl-fav' + (fav ? ' on' : ''), title: 'Favorito', onclick: () => { ST.tvFav = fav ? ST.tvFav.filter(k => k !== c.key) : [...ST.tvFav, c.key]; save(); redesenha(); } }, fav ? '★' : '☆'));
}
function pageAoVivo() {
  const corpo = el('div', {}, el('div', { class: 'empty' }, 'Carregando canais…'));
  const paises = el('div', { class: 'soonbar' }, ...Object.entries(TVL_PAISES).map(([id, p]) => el('button', { class: id === tvlPais ? 'on' : '', onclick: () => { tvlPais = id; tvlCat = 'Todos'; go('live'); } }, p.nome)));
  main.append(el('div', { class: 'page tvl' }, el('h1', {}, 'TV ao vivo'), paises, corpo));
  const pais = tvlPais;
  tvlCanais(pais).then(canais => {
    if (!corpo.isConnected || pais !== tvlPais) return;
    const cats = ['Todos', 'Favoritos', ...new Set(canais.flatMap(c => c.cats))];
    const grade = el('div', { class: 'tvl-grid' }), mais = el('button', { class: 'btn ghost tvl-mais' }, 'Carregar mais');
    let limite = 120;
    const desenha = () => {
      ST.tvFav ||= [];
      const q = tvlChave(tvlBusca);
      const l = canais.filter(c => (tvlCat === 'Todos' || (tvlCat === 'Favoritos' ? ST.tvFav.includes(c.key) : c.cats.includes(tvlCat))) && (!q || c.key.includes(q)));
      grade.replaceChildren(...l.slice(0, limite).map(c => tvlCartao(c, desenha)));
      if (!l.length) grade.append(el('div', { class: 'empty' }, tvlCat === 'Favoritos' ? 'Marque a estrela de um canal para ele aparecer aqui.' : 'Nenhum canal encontrado.'));
      mais.style.display = l.length > limite ? '' : 'none';
    };
    mais.onclick = () => { limite += 120; desenha(); };
    const chips = el('div', { class: 'soonbar tvl-cats' }, ...cats.map(n => el('button', { class: n === tvlCat ? 'on' : '', onclick: e => { tvlCat = n; limite = 120; chips.querySelectorAll('button').forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); desenha(); } }, n)));
    const busca = el('input', { class: 'tvl-busca', placeholder: 'Buscar canal…', value: tvlBusca });
    busca.addEventListener('input', () => { tvlBusca = busca.value; limite = 120; desenha(); });
    corpo.replaceChildren(busca, chips, grade, mais); desenha();
  }).catch(() => { if (corpo.isConnected) corpo.replaceChildren(el('div', { class: 'empty' }, 'Não consegui baixar as listas de canais. Confira a internet e abra a aba de novo.')); });
}

// toca o canal: se a fonte não abrir, cair ou congelar, passa para a próxima
async function tvlTocar(c) {
  const fontes = tvlFontes(c);
  if (window.TV_LIVE) return window.TV_LIVE(c, fontes);
  if (!API.mpvOpen || !API.mpvLive) return toast('A TV ao vivo precisa do player do app (Windows).');
  document.querySelector('.tvl-box')?.remove();
  const eu = ++tvlSeq, msg = el('p', {}, '');
  const parar = () => { tvlSeq++; caixa.remove(); API.mpvClose(); };
  const caixa = el('div', { class: 'ask tvl-box' }, el('div', { class: 'askbox' }, el('h3', {}, c.nome), msg, el('div', { class: 'btns' }, el('button', { class: 'btn ghost', onclick: parar }, 'Fechar'))));
  document.body.append(caixa);
  const vivo = () => eu === tvlSeq && caixa.isConnected;
  let i = 0, falhas = 0, motivo = '';
  while (vivo() && falhas < fontes.length) {
    const n = i % fontes.length, f = fontes[n];
    msg.textContent = `Abrindo fonte ${n + 1} de ${fontes.length}…`;
    const r = await API.mpvOpen(f.url, 0, { live: true, title: c.nome, headers: f.headers });
    if (!vivo()) return;
    if (!r.ok) {
      if (r.why === 'cancel') return parar();
      if (r.why === 'install') { motivo = 'Não consegui instalar o player.'; break; }
      i++; falhas++; continue;
    }
    localStorage.setItem('cs:tvfonte:' + c.key, f.url);
    msg.textContent = `Assistindo pela fonte ${n + 1} de ${fontes.length}. No player, a tecla N troca de fonte e Esc fecha.`;
    API.mpvCtl('msg', `Fonte ${n + 1} de ${fontes.length} · N troca de fonte`, 4000);
    const inicio = Date.now(); let ultimo = -1, andou = Date.now();
    for (;;) {
      await new Promise(ok => setTimeout(ok, 2000));
      const s = await API.mpvLive();
      if (!vivo()) return;
      if (!s.on) {
        if (s.code === 0) return parar();   // a pessoa fechou o player
        if (s.code === 5) falhas = 0; else falhas++;   // 5 = tecla N
        break;
      }
      if (s.p || s.t !== ultimo) { ultimo = s.t; andou = Date.now(); }
      if (Date.now() - inicio > 60000) falhas = 0;
      if (s.e || Date.now() - andou > 16000) { await API.mpvClose(); falhas++; break; }
    }
    i++;
  }
  if (!vivo()) return;
  await API.mpvClose();
  msg.textContent = motivo || 'Nenhuma fonte deste canal está funcionando agora.';
  caixa.querySelector('.btns').prepend(el('button', { class: 'btn red', onclick: () => { caixa.remove(); tvlTocar(c); } }, 'Tentar de novo'));
}

// ---------- início ----------
async function start() {
  if ((ST.v || 1) < 2) { ST.resolve = {}; ST.v = 2; save(); }
  if (ST.langV !== 1) { ST.resolve = {}; ST.langV = 1; save(); }   // reimporta para guardar o idioma original (detectar animes)
  if (!ST.onboarded && !LBW.length && !LBL.length && !Object.keys(ST.seen).length) await onboarding(); else if (!ST.onboarded) { ST.onboarded = true; save(); }
  { const today = localDate(); ST.opens ||= []; if (!ST.opens.includes(today)) { ST.opens.push(today); ST.opens = ST.opens.slice(-120); save(); } }
  go('home'); importLB();
}
(function init() {
  window.__mock = new URLSearchParams(location.search).has('mock');
  document.querySelectorAll('#tabs a').forEach(a => a.onclick = () => ST && go(a.dataset.page));
  document.querySelector('.logo').onclick = () => ST && go('home'); $('#gear').onclick = () => ST && go('diary');
  const sb = $('#searchbox'), sq = $('#sq'); let st;
  $('#sbtn').onclick = () => { sb.classList.toggle('open'); if (sb.classList.contains('open')) { sq.focus(); if (ST && !sq.value.trim()) go('ai'); } };
  sq.onkeydown = e => { if (e.key === 'Enter' && sq.value.trim() && ST) { clearTimeout(st); go('search', sq.value.trim()); } };
  sq.oninput = () => { clearTimeout(st); st = setTimeout(() => sq.value.trim().length > 1 && ST && go('search', sq.value.trim()), 450); };
  sq.onblur = () => { if (!sq.value) sb.classList.remove('open'); };
  main.addEventListener('scroll', () => $('#nav').classList.toggle('solid', main.scrollTop > 30));
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#player').classList.contains('hidden')) leavePlayer(); else if (!$('#modal').classList.contains('hidden')) closeModal(); } });
  API.onUpdateReady(d => { const b = $('#updbar'); b.classList.remove('hidden'); b.innerHTML = ''; b.append(el('div', {}, el('b', {}, `Atualização ${d.version} pronta`), d.notes ? el('small', {}, d.notes) : null), el('button', { class: 'btn red', onclick: () => API.updaterRestart() }, 'Reiniciar agora'), el('button', { onclick: () => b.classList.add('hidden') }, 'Depois')); });
  $('#roombtn').onclick = () => ST && roomModal(); $('#rbtn').onclick = () => { roomPanel(); $('#rpanel').classList.toggle('hidden'); };
  API.onPlayerEvent?.(playerEvent); $('#prel').onclick = () => { if (!PLAYER) return; PLAYER.warned = false; $('#perr').classList.add('hidden'); toast('Recarregando…'); wv?.reload(); };
  API.onPlayerBack(() => { if (!$('#player').classList.contains('hidden')) leavePlayer(); });
  API.appArgs().then(a => { if (a.tv || localStorage.getItem('tv') === '1') setTV(true, true); });
  showProfiles(); API.updaterConfirm();
})();
