import { initAtlas } from './atlas.js';

const $ = id => document.getElementById(id);
const movie = $('movie');
const media = new URL('.', movie.src);
const en = new URLSearchParams(location.search).get('lang') === 'en';
const tr = (sr, english) => en ? english : sr;
const pad = (n, length = 2) => String(n).padStart(length, '0');
const time = (seconds, digits = 0) => {
  const scale = 10 ** digits, n = Math.round(seconds * scale);
  const fraction = digits ? tr(',', '.') + pad(n % scale, digits) : '';
  return pad(Math.floor(n / (60 * scale))) + ':' + pad(Math.floor(n / scale) % 60) + fraction;
};
const load = async path => {
  const response = await fetch('data/' + path);
  if (!response.ok) throw Error(path);
  return path.endsWith('.csv') ? response.text() : response.json();
};

if (en) {
  document.documentElement.lang = 'en';
  document.title = 'Barič · 103 seconds between two flashes – Filip Biljić';
  for (const el of document.querySelectorAll('[data-en]')) el.textContent = el.dataset.en;
  for (const el of document.querySelectorAll('[data-en-label]')) el.setAttribute('aria-label', el.dataset.enLabel);
  const lang = $('language');
  lang.textContent = 'SR';
  lang.lang = lang.hreflang = 'sr-Latn';
  lang.setAttribute('aria-label', 'SR · Srpski');
}
const [film, continuous, cameras] = await Promise.all(['film.json', 'continuous.json', 'cameras.json'].map(load));
const editions = { film, continuous };
const FPS = 30;
const cuts = document.querySelectorAll('[data-cut]');
const reader = $('reader'), ruler = $('ruler'), screen = $('screen');
const sourceKeys = {
  truck_s: ['cab', 'Kamion', 'Truck'], yard_s: ['yard', 'Dvorište', 'Yard'],
  belgrade1_s: ['bg1', 'Beograd 1', 'Belgrade 1'], belgrade2_s: ['bg2', 'Beograd 2', 'Belgrade 2'],
  lazarevac_s: ['pit', 'Kopovi', 'Mine'], drone_s: [null, 'Dron', 'Drone'],
  ub1_s: ['ub1', 'Ub 1'], ub2_s: ['ub2', 'Ub 2'], truck_still_s: ['cab', 'Kamion · slika', 'Truck still'],
  atlas_plehan_s: ['ple', 'Plehan'], atlas_vlasenica_s: ['vla', 'Vlasenica'], atlas_bijeljina_s: ['bij', 'Bijeljina'],
};
let preferredSubtitles = en ? 'en' : null;
let cut = 'film', meta = film, current = 0, pending = null, active = -1, stamps = '';
const last = () => (cut === 'film' ? 10020 : 6060) - 1;
const clamp = f => Math.min(last(), Math.max(0, f));
const visible = () => screen.classList.contains('watching');
const frameHash = () => (cut === 'film' ? '#kadar-' : '#tok-') + current;
const chapterTitle = item => en ? item[3] : item[1];
const chapterText = item => en ? item[4] : item[2];

// Stop times are frame numbers in the two edits. Each explanation holds the preceding frame.
function convert(frame, from) {
  let converted = frame;
  for (const [at, start, duration] of film.stops) {
    if (from === 'film') {
      if (frame >= start && frame < start + duration) return at - 1;
      if (frame >= start + duration) converted -= duration;
    } else if (frame >= at) converted += duration;
  }
  return converted;
}
function displaySources(n) {
  if (!meta.rows) return;
  const row = meta.rows[n];
  const items = meta.columns.filter(([index]) => row[index]);
  const key = items.map(([i]) => i + '=' + row[i]).join('|') || row[2];
  if (stamps === key) return;
  stamps = key;
  const list = $('stamps');
  list.replaceChildren();
  if (!items.length) {
    const held = film.stops.some(([, start, len]) => cut === 'film' && n >= start && n < start + len);
    list.textContent = held ? tr('Objašnjenje u filmu', 'Explanatory sequence') :
      row[2] === 'after' ? tr('Satelitski snimci', 'Satellite images') :
      row[2] === 'end' ? tr('Odjavna špica', 'Credits') : tr('3D rekonstrukcija', '3D reconstruction');
  }
  for (const [i, [camera, sr, english]] of items) {
    const group = document.createElement('span');
    const label = document.createElement(camera ? 'a' : 'span');
    label.textContent = tr(sr, english || sr);
    if (camera) label.href = '#snimak-' + camera;
    const source = document.createElement('time');
    source.className = 'time';
    source.textContent = time(+row[i], 3);
    group.append(label, source);
    list.append(group);
  }
}
async function loadTable() {
  const edition = meta;
  if (edition.rows) return;
  const filename = cut + '.csv';
  $('stamps').textContent = tr('Učitavanje…', 'Loading…');
  try {
    // The exported CSV has a fixed header and unquoted numeric columns.
    const lines = (await load(filename)).trim().split(/\r?\n/);
    const header = lines.shift().split(',');
    edition.columns = header.map((name, i) => [i, sourceKeys[name]]).filter(([, info]) => info);
    edition.rows = lines.map(line => line.split(','));
    if (meta === edition) displaySources(current);
  } catch {
    if (meta === edition) $('stamps').textContent = tr('Tabela nije dostupna.', 'Frame table unavailable.');
  }
}
function update(frame, force = false) {
  const n = clamp(frame);
  if (current === n && !force) return;
  current = n;
  const i = meta.markers.findLastIndex(([f]) => f <= n);
  if (i !== active) {
    active = i;
    const chapter = meta.markers[i];
    $('moment').textContent = chapterTitle(chapter);
    $('annotation').textContent = chapterText(chapter);
    for (const section of [$('all-markers'), $('strip')]) {
      section.querySelector('[aria-current]')?.removeAttribute('aria-current');
      const marker = [...section.children].findLast(item => Number(item.dataset.frame) <= n);
      if (visible()) marker?.setAttribute('aria-current', 'step');
    }
  }
  if (reader.hidden) return;
  ruler.value = n;
  ruler.style.setProperty('--progress', (100 * n / last()) + '%');
  const at = time(n / FPS, 3);
  ruler.setAttribute('aria-valuetext', at);
  $('clock').textContent = at;
  $('counter').textContent = tr('Kadar ', 'Frame ') + n + ' / ' + last();
  $('frame-link').href = frameHash();
  $('prev').disabled = n === 0;
  $('next').disabled = n === last();
  displaySources(n);
}
function seek(n, play = false) {
  screen.classList.add('watching');
  if (!play) movie.pause();
  pending = clamp(n);
  update(pending, true);
  if (movie.readyState >= 1) movie.currentTime = (pending + .25) / FPS;
  else if (movie.preload === 'none') movie.preload = 'metadata';
  if (play) movie.play().catch(() => { if (movie.error) $('film-error').hidden = false; });
}
movie.addEventListener('loadedmetadata', () => {
  if (pending !== null) movie.currentTime = (pending + .25) / FPS;
  movie.playbackRate = movie.defaultPlaybackRate;
});
// WebKit discovers the embedded Serbian track after parsing the external tracks.
movie.addEventListener('loadeddata', () => {
  if (preferredSubtitles === null) return;
  const wanted = movie.querySelector('track[srclang="' + preferredSubtitles + '"]')?.track;
  for (const track of movie.textTracks) {
    if (track.kind !== 'captions' && track.kind !== 'subtitles') continue;
    track.mode = track === wanted ? 'showing' : 'disabled';
  }
});
movie.addEventListener('seeked', () => {
  if (movie.seeking) return;
  pending = null;
  update(Math.floor(movie.currentTime * FPS + .00001));
});
movie.addEventListener('error', () => { $('film-error').hidden = false; });
movie.addEventListener('ratechange', () => {
  if (!movie.readyState) return;
  if (movie.defaultPlaybackRate !== movie.playbackRate) movie.defaultPlaybackRate = movie.playbackRate;
  if ([...$('speed').options].some(o => +o.value === movie.playbackRate)) $('speed').value = movie.playbackRate;
});
movie.addEventListener('pause', () => {
  if (!movie.seeking && pending === null) update(Math.floor(movie.currentTime * FPS + .00001));
});
if ('requestVideoFrameCallback' in movie) {
  function frame(_, info) {
    if (!movie.paused && !movie.seeking) update(Math.round(info.mediaTime * FPS));
    movie.requestVideoFrameCallback(frame);
  }
  movie.requestVideoFrameCallback(frame);
} else {
  movie.addEventListener('timeupdate', () => { if (!movie.seeking) update(Math.floor(movie.currentTime * FPS)); });
}
function disclose(button, panel, open) {
  button.setAttribute('aria-expanded', String(open));
  panel.hidden = !open;
}
function inspect(open) {
  disclose($('inspect'), reader, open);
  screen.classList.toggle('inspecting', open);
  if (!open) return;
  if (!visible()) seek(0);
  loadTable();
  update(current, true);
}
function watch(frame, play) {
  seek(frame, play);
  if (!play) inspect(true);
  movie.focus({ preventScroll: true });
  screen.scrollIntoView({ block: 'start' });
}
function chapters() {
  $('strip').replaceChildren();
  $('all-markers').replaceChildren();
  const featured = cut === 'film' ? [
    [465, 'fire', 'Požar u fabrici', 'The fire'], [1063, 'wave', 'Put talasa', 'The wave'],
    [2820, 'river', 'Vazduh i Sava', 'Air and water'], [5940, 'glass', 'Lom prozora', 'Breaking glass'],
    [6975, 'seismic', 'Jačina eksplozije', 'Blast scale'], [9015, 'four', 'Četiri ugla', 'Four angles'],
  ] : [
    [465, 'fire', 'Požar u fabrici', 'The fire'], [990, 'road', 'Iz kamiona', 'The truck'],
    [1860, 'orbit', 'Prilaz na A2', 'The A2 approach'], [4145, 'flash', 'Drugi bljesak', 'Later flash'],
    [4695, 'valley', 'Kamera u Ubu', 'The Ub camera'], [5055, 'four', 'Četiri ugla', 'Four angles'],
  ];
  for (const [n, image, sr, english] of featured) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.frame = n;
    b.innerHTML = '<span class="thumb"><img alt="" width="480" height="270"><span class="time"></span></span>';
    b.querySelector('img').src = 'img/' + image + '.webp';
    b.querySelector('.time').textContent = time(Math.floor(n / FPS));
    b.append(tr(sr, english));
    b.onclick = () => watch(n, true);
    $('strip').append(b);
  }
  for (const marker of meta.markers) {
    const n = marker[0], b = document.createElement('button');
    b.type = 'button';
    b.dataset.frame = n;
    const when = document.createElement('time');
    when.className = 'time';
    when.textContent = time(n / FPS, 1);
    b.append(when, chapterTitle(marker));
    b.onclick = () => watch(n, false);
    $('all-markers').append(b);
  }
  ruler.max = last();
  document.querySelectorAll('.trackbar i').forEach(el => el.remove());
  function mark(at, width) {
    const bar = document.createElement('i');
    bar.setAttribute('aria-hidden', 'true');
    bar.style.left = 'calc(7px + (100% - 14px) * ' + at / last() + ')';
    if (width) {
      bar.className = 'pause';
      bar.style.width = 'calc((100% - 14px) * ' + width / last() + ')';
    }
    ruler.parentElement.append(bar);
  }
  meta.flash.forEach(n => mark(n));
  if (cut === 'film') meta.stops.forEach(([, start, len]) => mark(start, len));
  active = -1;
  stamps = '';
}
function switchCut(next, remap = true) {
  if (cut === next) return;
  const n = remap ? convert(current, cut) : 0;
  const playing = !movie.paused;
  if (movie.readyState >= 2) {
    const showing = [...movie.textTracks].find(t => t.mode === 'showing');
    preferredSubtitles = showing?.language || '';
  }
  movie.pause();
  cut = next;
  meta = editions[cut];
  for (const b of cuts) b.setAttribute('aria-pressed', String(b.dataset.cut === cut));
  $('run').textContent = time((last() + 1) / FPS);
  $('film-error').hidden = true;
  movie.preload = 'none';
  movie.src = new URL(cut + '.mp4', media).href;
  $('direct').href = movie.src;
  for (const track of movie.querySelectorAll('track')) track.src = 'subtitles/' + cut + '.' + track.srclang + '.vtt';
  chapters();
  if (!reader.hidden) loadTable();
  if (visible() && remap) seek(n, playing);
  else update(n, true);
}
for (const b of cuts) b.onclick = () => switchCut(b.dataset.cut);
$('show-all').onclick = () => disclose($('show-all'), $('all-markers'), $('all-markers').hidden);
$('watch').onclick = () => watch(0, true);
$('inspect').onclick = () => inspect(reader.hidden);
$('prev').onclick = () => seek(current - 1);
$('next').onclick = () => seek(current + 1);
$('speed').onchange = e => { movie.defaultPlaybackRate = movie.playbackRate = +e.target.value; };
ruler.oninput = () => seek(+ruler.value);
document.addEventListener('keydown', e => {
  if (reader.hidden || e.altKey || e.ctrlKey || e.metaKey || document.fullscreenElement ||
      e.target.closest('input, select, #snimci, #izvori, header, footer') || screen.getBoundingClientRect().bottom < 0) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    seek(current + (e.key === 'ArrowRight' ? 1 : -1));
  } else if (e.code === 'Space' && !e.repeat && !e.target.closest('button,a,video')) {
    e.preventDefault();
    if (movie.paused) movie.play().catch(() => {}); else movie.pause();
  }
});
document.addEventListener('play', e => {
  if (!(e.target instanceof HTMLVideoElement)) return;
  for (const other of document.querySelectorAll('video')) if (other !== e.target) other.pause();
}, true);
document.querySelector('.english').ontoggle = e => { if (!e.target.open) $('english').pause(); };
if (en) {
  const track = movie.querySelector('[srclang="en"]');
  track.default = true;
  track.track.mode = 'showing';
}
chapters();
update(0, true);
const atlas = initAtlas({ cameras, tr, en, media, time, $ });
function route() {
  const hash = location.hash.slice(1);
  const target = /^(kadar|tok)-(\d{1,5})$/.exec(hash);
  if (target && Number(target[2]) < (target[1] === 'tok' ? 6060 : 10020)) {
    switchCut(target[1] === 'tok' ? 'continuous' : 'film', false);
    watch(+target[2], false);
  } else if (atlas.open(hash)) {
    movie.pause();
    $('snimci').scrollIntoView();
  } else if (hash === 'snimci' || hash === 'izvori') {
    movie.pause();
    $(hash).scrollIntoView();
  }
  setLanguageLink();
}
function setLanguageLink() {
  $('language').href = (en ? './' : '?lang=en') + location.hash;
}
$('language').addEventListener('click', () => {
  const section = location.hash;
  if (visible() && (!section || /^#(kadar-|tok-|film$)/.test(section))) {
    $('language').href = (en ? './' : '?lang=en') + frameHash();
  } else setLanguageLink();
});
$('frame-link').title = tr('Veza do ovog kadra', 'Link to this frame');
document.documentElement.classList.add('js');
window.addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (a && a.hash === location.hash && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) route();
});
route();
