// The song finding its place, to see and to try: the recording's bars above a line, the song's
// below it. In step, one half mirrors the other. Pull the song aside and let go: it glides back and
// locks, as MatchSong places it in a video. The bars are the demo's own music.
import { still, ink } from './sound.js';

const lanes = document.getElementById('lanes'), reads = document.getElementById('lanes-read');
const canvas = lanes.querySelector('canvas'), pen = canvas.getContext('2d');
const STEP = 8, BAR = 4;  // points from one bar to the next, and a bar's width
const RATE = 20;  // bars a second (waves.json)
const FAR = 1500;  // ms: as far as the song can be pulled
const FIRST = 30;  // the music's bar at the left edge: it begins quietly under the labels, with enough before it to pull the song to the right
const points = ms => ms / 1000 * RATE * STEP;

let song = [], recorded = [];  // how high each bar is, from 0 to 1
let off = still ? 0 : -1240;  // how far the song is from its place, in ms
let held = null;  // where a finger took it
let gliding = 0;

/// The song as a room would give it back: every beat rings on, and nothing is ever quite silent.
function inARoom(levels) {
  let ringing = 0;
  return levels.map((level, i) => {
    ringing = Math.max(level, ringing * 0.72);
    return Math.min(1, 0.1 + 0.86 * ringing * (0.92 + 0.16 * Math.abs(Math.sin(i * 12.9))));
  });
}

function place(ms) {
  off = Math.max(-FAR, Math.min(FAR, ms));
  const away = Math.round(off), words = away ? `${away > 0 ? '+' : '−'}${Math.abs(away)} ms` : 'In sync';
  lanes.toggleAttribute('data-locked', !away);
  if (reads.textContent !== words) reads.textContent = words;
  lanes.setAttribute('aria-valuenow', away);
  lanes.setAttribute('aria-valuetext', away ? `${Math.abs(away)} milliseconds ${away > 0 ? 'late' : 'early'}` : 'In sync');
  draw();
}

/// Back to its place, like a weight on a spring: past it, back, and there.
function letGo() {
  held = null;
  const from = off, started = performance.now();
  if (still) return place(0);
  const glide = time => {
    const seconds = Math.max(0, time - started) / 1000, left = from * Math.exp(-4.6 * seconds) * Math.cos(6.5 * seconds);
    const there = seconds > 1.25;
    place(there ? 0 : left);
    if (!there) gliding = requestAnimationFrame(glide);
  };
  gliding = requestAnimationFrame(glide);
}

function draw() {
  const { clientWidth: wide, clientHeight: high } = canvas, middle = high / 2, tall = middle - 14, aside = points(off);
  const style = getComputedStyle(canvas), tones = ink(pen, style, wide), spare = points(FAR) / STEP;
  pen.clearRect(0, 0, wide, high);
  for (let bar = -spare; bar * STEP < wide + points(FAR); bar++) {
    const x = bar * STEP + BAR, moment = FIRST + bar;
    pen.globalAlpha = 1;
    pen.fillStyle = style.color;
    rounded(x, middle - 5, -(recorded[moment] || 0) * tall);
    pen.globalAlpha = 1 - 0.5 * Math.min(1, Math.abs(off) / 400);  // the song lights up as it finds its place
    pen.fillStyle = tones;
    rounded(x + aside, middle + 5, (song[moment] || 0) * tall);
  }
}

function rounded(x, y, tall) {
  pen.beginPath();
  pen.roundRect(x, y, BAR, Math.sign(tall) * Math.max(BAR, Math.abs(tall)), BAR / 2);
  pen.fill();
}

function fit() {
  const sharp = Math.min(2, devicePixelRatio || 1);
  canvas.width = canvas.clientWidth * sharp;
  canvas.height = canvas.clientHeight * sharp;
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  draw();
}

lanes.onpointerdown = event => {
  cancelAnimationFrame(gliding);
  held = { x: event.clientX, off };
  lanes.setPointerCapture(event.pointerId);
};
lanes.onpointermove = event => held && place(held.off + (event.clientX - held.x) / points(1));
lanes.onpointerup = lanes.onpointercancel = () => held && letGo();
lanes.onkeydown = event => {
  const step = { ArrowLeft: -100, ArrowRight: 100 }[event.key];
  if (!step) return;
  event.preventDefault();
  cancelAnimationFrame(gliding);
  place(off + step);
};
lanes.onkeyup = lanes.onblur = () => off && letGo();

fetch('demo/waves.json').then(answer => answer.json()).then(levels => {
  const loudest = Math.max(...levels.song);
  song = levels.song.map(level => Math.sqrt(level / loudest));
  recorded = inARoom(song);
  place(off);
});
new ResizeObserver(fit).observe(canvas);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
if (!still) {  // it finds its place by itself when it first comes into view
  const first = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    first.disconnect();
    setTimeout(() => held || letGo(), 700);
  }, { threshold: 0.6 });
  first.observe(lanes);
}
