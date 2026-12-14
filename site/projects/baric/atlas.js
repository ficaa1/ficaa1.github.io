// Coordinates use the same local equidistant grid, in km, as the three rendered maps.
export function initAtlas({ cameras: { cameras, maps }, tr, en, media, time, $ }) {
  const regions = {
    local: tr('Barič i okolina', 'Around Barič'),
    valley: tr('Beograd i Kolubara', 'Belgrade and Kolubara'),
    balkan: tr('Daleki odsjaji', 'Distant glows'),
  };
  if (en) cameras.forEach(c => Object.assign(c, c.en));
  const map = $('map'), orbit = $('orbit'), scene = $('scene'), slider = $('rotation');
  const clip = $('clip'), quad = $('quad'), pick = $('pick'), credit = $('credit');
  const current = () => cameras[index];
  const wrap = (value, limit) => (value % limit + limit) % limit;
  let index = 0, mode = 'map', angle = 8, drag = null;

  function link(label, url, external) {
    const a = document.createElement('a');
    a.textContent = label;
    a.href = url;
    if (external) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent += ' ↗';
    } else a.className = 'to-film';
    credit.append(a);
  }
  function sources() {
    const compare = mode === 'compare', c = current();
    $('camera').textContent = compare ? tr('Isti bljesak iz četiri ugla', 'One flash, four angles') : c.label;
    $('distance').textContent = compare ? tr('Kamion, dvorište i dva pogleda iz Beograda', 'The truck, a yard and two views from Belgrade') : c.kind + ' · ' + c.dist;
    $('description').textContent = compare ? tr(
      'Snimci su poravnati prema kasnijem velikom bljesku. Nulta tačka označava prvi kadar sa naglim osvetljenjem u sva četiri pogleda. Satovi kamera nisu bili sinhronizovani.',
      'The later flash aligns these recordings. Zero marks the first frame with a sudden increase in brightness across all four views. The camera clocks were not synchronized.'
    ) : c.text;
    credit.replaceChildren();
    const used = compare ? ['cab', 'yard', 'bg1', 'bg2'].map(key => cameras.find(cam => cam.key === key)) : [c];
    for (const cam of used) link(cam.source, cam.ref, true);
    const frame = compare ? 9135 : c.frame;
    if (frame !== null) link(tr('Kadar u filmu · ', 'Film frame · ') + time(frame / 30, 1) + ' ↑', '#kadar-' + frame, false);
  }
  function compass(rotation) {
    $('rose').setAttribute('transform', 'rotate(' + rotation + ' 30 30)');
    $('north').setAttribute('transform', 'rotate(' + -rotation + ' 30 6)');
    $('north').textContent = tr('S', 'N');
  }
  function drawMap() {
    const c = current(), [cx, cy, r] = maps[c.world], scale = 480 / r;
    const project = (x, y) => [480 + (x - cx) * scale, 270 - (y - cy) * scale];
    const [fx, fy] = project(0, 0), small = scene.clientWidth < 520;
    const size = small ? 31 : (scene.clientWidth < 700 ? 24 : 20);
    scene.dataset.region = c.world;
    $('zone').textContent = small ? tr('Procena', 'Estimate') : tr('Približni položaji', 'Approximate positions');
    const ice = '#a4e7ef', amber = '#ffc386', white = '#edf4f5';
    const marker = (x, y, color, rad) =>
      `<circle cx="${x}" cy="${y}" r="${rad + 5}" stroke="${color}" stroke-width="2" fill="#08161e"/>
       <circle class="pin" cx="${x}" cy="${y}" r="${rad}" fill="${color}"/>`;
    const line = (x, y, u, v, color = white, dash = '') =>
      `<path d="M${x} ${y}L${u} ${v}" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash}"/>`;
    const circle = (x, y, km) =>
      `<circle cx="${x}" cy="${y}" r="${Math.max(14, km * scale)}" fill="#8addf011" stroke="${ice}" stroke-width="2.2" stroke-dasharray="8 6"/>`;
    const label = (x, y, value, color, right = false, s = size) =>
      `<text x="${x}" y="${y}" text-anchor="${right ? 'end' : 'start'}" style="font:600 ${s}px system-ui;paint-order:stroke;stroke:#0a151d;stroke-width:5px;stroke-linejoin:round" fill="${color}">${value}</text>`;
    let drawing = '';
    if (c.x !== null) {
      const [x, y] = project(c.x, c.y);
      drawing += circle(x, y, c.zone) + line(fx, fy, x, y, ice, '7 5');
      if (c.key === 'cab') {
        const [u, v] = project(-3.59, -1.52);
        drawing += circle(fx, fy, 3.91) + line(fx, fy, u, v, white, '5 7');
        drawing += marker(u, v, white, 5) + label(u + 18, v + 40, tr('Drugi prilaz', 'Other approach'), white, false, size * .9);
      }
      if (c.key === 'east') {
        const [u, v] = project(20.226, 4.214);
        drawing += line(u, v, x, y, white) + marker(u, v, white, 4) + label(u, v + 44, 'Avala', white, true);
      }
    } else if (c.zone) drawing += circle(fx, fy, c.zone);
    const used = new Set([c.point]);
    for (const cam of cameras) {
      if (cam.world !== c.world || !cam.point || used.has(cam.point)) continue;
      used.add(cam.point);
      const [x, y] = project(cam.x, cam.y);
      drawing += `<g role="button" tabindex="0" data-camera="${cam.key}" aria-label="${cam.label}"><title>${cam.label}</title>
        <circle cx="${x}" cy="${y}" r="${small ? 29 : 19}" fill="#b9dbe927"/>${marker(x, y, '#c2d5da', small ? 7 : 5)}</g>`;
    }
    if (c.x !== null) {
      const [x, y] = project(c.x, c.y);
      const names = { kop: tr('Kopovi', 'Mines'), omer: 'Omerbegovača', centar: tr('Beograd', 'Belgrade'), A2: 'A2', most: tr('Most na A2', 'A2 bridge'), plehan: 'Plehan', mei: 'Mei Ta' };
      const title = names[c.point] || c.label.split(' · ')[0];
      const right = x > 610 || c.point === 'mei' || c.point === 'most';
      const dy = ({ mei: 46, most: -28, kop: -38, sre: 45, bijeljina: 52, semb: -24 })[c.point] ?? (y < 82 ? 45 : -23);
      drawing += marker(x, y, ice, 10) + label(x + (right ? -22 : 22), y + dy, title, ice, right);
    }
    drawing += marker(fx, fy, amber, 9) + label(fx + 22, fy + 15, 'Barič', amber);
    const km = { local: 1, valley: 10, balkan: 25 }[c.world], end = 920, start = end - scale * km;
    drawing += line(start, 495, end, 495) + line(start, 485, start, 497) + line(end, 485, end, 497);
    drawing += label(end, 475, km + ' km', white, true, size * .88);
    map.innerHTML = drawing;
    compass(0);
  }
  function point(event) {
    const pin = event.target.closest('[data-camera]');
    if (!pin) return;
    choose(cameras.findIndex(cam => cam.key === pin.dataset.camera));
    if (event.type === 'keydown') pick.focus({ preventScroll: true });
  }
  map.addEventListener('click', point);
  map.addEventListener('keydown', e => {
    if (['Enter', ' '].includes(e.key)) { e.preventDefault(); point(e); }
  });
  new ResizeObserver(() => { if (mode === 'map') drawMap(); }).observe(scene);

  // The rendered orbit has 180 views, one every two degrees. It is only fetched on request.
  function orbitFrame() {
    if (mode !== 'orbit' || !orbit.readyState || orbit.seeking) return;
    const n = Math.round(angle / 2) % 180;
    if (Math.floor(orbit.currentTime * 30 + .00001) !== n) orbit.currentTime = (n + .25) / 30;
  }
  function rotate(deg) {
    angle = wrap(Math.round(deg), 360);
    slider.value = angle;
    slider.style.setProperty('--progress', (angle / 359 * 100) + '%');
    const dir = tr(['sever','severoistok','istok','jugoistok','jug','jugozapad','zapad','severozapad'],
      ['north','northeast','east','southeast','south','southwest','west','northwest'])[Math.round(angle / 45) % 8];
    $('degrees').textContent = String(angle).padStart(3, '0') + '°';
    slider.setAttribute('aria-valuetext', angle + '°, ' + dir);
    $('zone').textContent = tr('3D prikaz', '3D model') + ' · ' + dir;
    compass(180 - angle);
    orbitFrame();
  }
  orbit.onloadedmetadata = orbit.onseeked = orbitFrame;
  $('turn').onclick = () => { rotate(angle + 180); rememberView(); };
  $('reset-view').onclick = () => { rotate(current().angle ?? 8); rememberView(); };
  slider.onchange = rememberView;
  slider.oninput = () => rotate(+slider.value);
  scene.addEventListener('pointerdown', e => {
    if (mode !== 'orbit' || e.button !== 0) return;
    drag = { start: e.clientX, angle, id: e.pointerId };
    scene.setPointerCapture(e.pointerId);
    scene.classList.add('drag');
  });
  scene.addEventListener('pointermove', e => {
    if (drag?.id === e.pointerId) rotate(drag.angle + (drag.start - e.clientX) / scene.clientWidth * 225);
  });
  scene.addEventListener('lostpointercapture', () => {
    if (drag && mode === 'orbit') rememberView();
    drag = null;
    scene.classList.remove('drag');
  });
  function view(next) {
    const c = current(), compare = next === 'compare', rotating = next === 'orbit';
    mode = next;
    $('atlas-error').hidden = true;
    $('explorer').hidden = compare;
    $('comparison').hidden = !compare;
    for (const button of document.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(mode === button.dataset.view));
    if (compare) {
      clip.pause();
      if (!quad.hasAttribute('src')) {
        quad.poster = 'img/compare.webp';
        quad.src = new URL('compare.mp4', media).href;
        quad.preload = 'metadata';
      }
    } else {
      quad.pause();
      scene.classList.toggle('orbit', rotating);
      document.querySelector('.orbit-tools').hidden = document.querySelector('.orbit-tip').hidden = !rotating;
      $('regions').hidden = $('earth').hidden = rotating;
      map.toggleAttribute('hidden', rotating);
      orbit.hidden = !rotating;
      if (rotating) {
        $('reset-view').disabled = c.angle === null;
        if (!orbit.hasAttribute('src')) {
          orbit.poster = 'img/orbit.webp';
          orbit.src = new URL('orbit.mp4', media).href;
          orbit.preload = 'auto';
        }
        rotate(c.angle ?? angle);
      } else {
        for (const b of document.querySelectorAll('[data-world]')) b.setAttribute('aria-pressed', String(c.world === b.dataset.world));
        $('earth').src = 'img/' + c.world + '.webp';
        drawMap();
      }
    }
    sources();
  }
  function rememberView() {
    const hash = mode === 'compare' ? 'cetiri' :
      mode === 'orbit' ? 'krug-' + current().key + '-' + angle : 'snimak-' + current().key;
    history.replaceState(history.state, '', '#' + hash);
  }
  function choose(i, remember = true) {
    index = wrap(i, cameras.length);
    const c = current();
    pick.value = String(index);
    clip.pause();
    clip.hidden = true;
    if (clip.hasAttribute('src')) {
      clip.removeAttribute('src');
      clip.removeAttribute('poster');
      clip.load();
    }
    $('clip-cover').hidden = false;
    const image = new URL('clips/' + c.key + '.webp', media).href;
    $('still').src = image;
    $('still').alt = c.label;
    $('clip-cover').style.setProperty('--thumb', 'url("' + image + '")');
    $('number').textContent = String(index + 1).padStart(2, '0') + ' / ' + cameras.length;
    $('clip-time').textContent = c.dur.toFixed(1).replace('.', tr(',', '.')) + ' s · ' + tr('bez zvuka', 'silent');
    $('clip-play').setAttribute('aria-label', tr('Pusti odlomak', 'Play excerpt') + ' · ' + c.label);
    clip.setAttribute('aria-label', c.label);
    view(mode === 'orbit' && c.angle !== null ? 'orbit' : 'map');
    if (remember) rememberView();
  }
  function startClip() {
    $('atlas-error').hidden = true;
    $('clip-cover').hidden = true;
    clip.poster = $('still').src;
    clip.src = new URL('clips/' + current().key + '.mp4', media).href;
    clip.hidden = false;
    clip.focus({ preventScroll: true });
    clip.play().catch(() => {});
  }
  for (const video of [clip, orbit, quad]) video.onerror = () => {
    if (!video.hasAttribute('src')) return;
    $('atlas-error').hidden = false;
    $('atlas-error').textContent = tr('Snimak nije dostupan. Pokušajte ponovo.', 'Video unavailable. Please try again.');
    if (video === clip) { clip.hidden = true; $('clip-cover').hidden = false; }
  };
  for (const [region, title] of Object.entries(regions)) {
    const group = document.createElement('optgroup');
    group.label = title;
    cameras.forEach((c, i) => {
      if (c.world === region) group.append(new Option(String(i + 1).padStart(2, '0') + ' · ' + c.label, String(i)));
    });
    pick.append(group);
  }
  pick.onchange = () => choose(+pick.value);
  $('next-clip').onclick = () => choose(index + 1);
  $('previous-clip').onclick = () => choose(index - 1);
  $('clip-play').onclick = startClip;
  for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => { view(b.dataset.view); rememberView(); };
  for (const b of document.querySelectorAll('[data-world]')) b.onclick = () => choose(cameras.findIndex(c => c.world === b.dataset.world));

  function offset() {
    const n = Math.max(0, Math.min(402, Math.floor(quad.currentTime * 30 + .00001))) - 120;
    $('offset').textContent = (n < 0 ? '−' : n > 0 ? '+' : '') + (Math.abs(n) / 30).toFixed(2).replace('.', tr(',', '.')) + ' s';
    $('minus').disabled = n === -120;
    $('plus').disabled = n === 282;
  }
  function step(delta) {
    quad.pause();
    if (!quad.readyState) { quad.addEventListener('loadedmetadata', () => step(delta), { once: true }); return; }
    const n = delta ? Math.max(0, Math.min(402, Math.floor(quad.currentTime * 30 + .00001) + delta)) : 120;
    quad.currentTime = (n + .25) / 30;
    offset();
  }
  quad.onseeked = quad.ontimeupdate = offset;
  $('minus').onclick = () => step(-1);
  $('plus').onclick = () => step(1);
  $('sync').onclick = () => step(0);
  $('slow').onclick = () => {
    quad.playbackRate = quad.playbackRate === 1 ? .5 : quad.playbackRate === .5 ? .25 : 1;
    const speed = String(quad.playbackRate).replace('.', tr(',', '.')) + '×';
    $('slow').textContent = speed;
    $('slow').setAttribute('aria-label', speed + ' · ' + tr('Brzina reprodukcije', 'Playback speed'));
  };
  offset();
  choose(0, false);
  return { open(hash) {
    if (hash === 'cetiri') { view('compare'); return true; }
    const match = /^(?:snimak-([a-z0-9]+)|krug-([a-z0-9]+)-(\d{1,3}))$/.exec(hash);
    if (!match) return false;
    const n = cameras.findIndex(c => c.key === (match[1] || match[2]));
    if (n === -1) return false;
    mode = 'map';
    choose(n, false);
    if (match[2]) {
      view('orbit');
      rotate(Number(match[3]));
    }
    return true;
  }};
}
