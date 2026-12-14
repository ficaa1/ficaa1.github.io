import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../site/projects/baric/', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8').trim();
const data = name => JSON.parse(read('data/' + name + '.json'));
function table(name) {
  const [header, ...lines] = read('data/' + name + '.csv').split(/\r?\n/);
  const keys = header.split(',');
  return lines.map(line => Object.fromEntries(line.split(',').map((value, i) => [keys[i], value])));
}
const film = data('film');
const continuous = data('continuous');
const feature = table('film');
const short = table('continuous');
const ms = time => Math.round(time.split(':').reduce((n, part) => n * 60 + Number(part), 0) * 1000);

test('After each pause, the extended cut resumes on the next frame with its original source times', () => {
  assert.equal(feature.length, 334 * 30);
  assert.equal(short.length, 202 * 30);
  let frame = 0;
  for (const [i, row] of feature.entries()) {
    assert.equal(+row.frame, i);
    const stop = film.stops.find(([, start, duration]) => i >= start && i < start + duration);
    if (stop) {
      assert.equal(frame, stop[0]);
      assert.equal(row.base_frame, '');
      if (row.hold_frame) assert.equal(+row.hold_frame, frame - 1);
    } else {
      assert.equal(row.base_frame, String(frame));
      assert.equal(+short[frame].frame, frame);
      for (const [key, value] of Object.entries(short[frame])) {
        if (key !== 'frame' && key !== 'master_s') assert.equal(row[key], value, key + ' at frame ' + i);
      }
      frame++;
    }
  }
  assert.equal(frame, short.length);
  assert.deepEqual(film.flash.map(i => +feature[i].base_frame), continuous.flash);
});

test('Time links open the exact truck frames, including the later flash in the aligned replay', () => {
  const times = [...read('index.html').matchAll(/href="#kadar-(\d+)" data-en="([\d:.]+)"/g)].map(([, n, label]) => {
    assert.equal(ms(feature[n].truck_s), ms(label));
    return ms(label);
  });
  assert.deepEqual(times, [3100, 106035]);
  assert.equal(times[1] - times[0], 102935);
  // In the main 30 fps sequence the original flash falls between two frames.
  const second = film.flash.at(-1);
  assert.ok(ms(feature[second - 1].truck_s) < times[1] && ms(feature[second].truck_s) >= times[1]);
});

test('Chapters, linked cameras and both languages have usable data', () => {
  for (const [edition, frames] of [[film, feature], [continuous, short]]) {
    let previous = -1;
    assert.equal(edition.markers[0][0], 0);
    for (const [n, ...labels] of edition.markers) {
      assert.ok(n > previous && n < frames.length);
      assert.equal(labels.length, 4);
      assert.ok(labels.every(text => text.trim()));
      previous = n;
    }
  }
  const { cameras, maps } = data('cameras');
  assert.equal(cameras.length, 25);
  assert.equal(new Set(cameras.map(c => c.key)).size, cameras.length);
  for (const c of cameras) {
    assert.match(c.key, /^[a-z0-9]+$/);
    assert.ok(c.dur > 0 && maps[c.world] && existsSync(new URL('img/' + c.world + '.webp', root)));
    assert.equal(new URL(c.ref).protocol, 'https:');
    for (const key of ['label', 'kind', 'dist', 'text']) assert.ok(c[key] && c.en[key]);
    if (c.frame !== null) {
      assert.ok(Object.entries(feature[c.frame]).some(([key, time]) => key !== 'master_s' && key.endsWith('_s') && time));
    }
  }
});

test('Every subtitle track has timed cues within the matching film', () => {
  for (const [name, duration] of [['film', 334], ['continuous', 202], ['english', 249.9]]) {
    for (const lang of ['en', 'sr']) {
      const blocks = read('subtitles/' + name + '.' + lang + '.vtt').split(/\r?\n\r?\n/);
      assert.equal(blocks.shift(), 'WEBVTT');
      assert.ok(blocks.length);
      let prev = 0;
      for (const block of blocks) {
        const [, timing, body] = block.split(/\r?\n/);
        const [start, end] = timing.split(' --> ').map(ms);
        assert.ok(body && start >= prev && end > start && end <= duration * 1000, name + '.' + lang + ' ' + timing);
        prev = end;
      }
    }
  }
});
