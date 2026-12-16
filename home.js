// The home page's own script: the demo (the dancer on the stage, with the sound the phone recorded
// or with the song in its place), the live sound mixed under the song, the app's three steps, and
// the film. The line of sound, the light on the stage and the logo move with what is heard.
import { still } from './sound.js';
import './page.js';
import './lock.js';

const $ = id => document.getElementById(id);
const demo = $('demo'), video = $('video'), heard = $('heard'), sign = $('sign'), blend = $('blend');
const demoLine = $('demo-line').line, blendLine = $('blend-line').line;

// The demo's moments, in seconds. Both are beats of the music where the picture cuts.
const FIRST = 1.71;  // the dancer appears
const TURN = 6.55;   // here the recording becomes the song by itself
const DARK = 21;     // the light is out
const LENGTH = 22;
const SAYS = { recorded: 'What your phone heard', song: 'The original song', both: 'The song with the live sound' };

let hearing = 'recorded';  // 'recorded', 'song', or 'both': the song with the room under it
let guided = true;  // until the listener chooses a sound, one tap on Play tells the whole story: the recording, then the song
let audio = null, playing = false, pausedAt = FIRST, waves = null;

/// How loud each sound plays now. The live sound goes from off, over -36 dB, to as loud as it was recorded.
function loudness(sound) {
  if (hearing !== 'both') return sound === hearing ? 1 : 0;
  if (sound === 'song') return 1;
  return +blend.value && 10 ** ((blend.value - 100) * 0.36 / 20);
}

// The dance runs silently, over and over, until someone listens (not for people who asked for less
// motion, and a browser may refuse, such as an iPhone saving power: then its picture waits for the
// first tap).
const dance = () => !still && !playing && video.play().catch(() => {});
video.ontimeupdate = () => {
  if (!playing && video.currentTime > DARK) video.currentTime = FIRST;
  showSign();
};
dance();

// Both sounds play from one clock and only their loudness changes (over 30 ms), so switching
// never loses the place. The picture follows what the listener hears: the sound's clock minus
// the delay of their speaker or headphones.
const files = {};  // the two sounds, fetched once the page is there, so that a tap is answered at once
const fetched = name => files[name] ??= fetch(`demo/${name}.mp4`).then(answer => answer.arrayBuffer()).catch(problem => { files[name] = null; throw problem; });
addEventListener('load', () => ['recorded', 'song'].forEach(name => fetched(name).catch(() => {})));

let loading = null;
function prepare() {  // once, however often a button is pressed meanwhile
  return loading ??= load().catch(problem => { loading = null; throw problem; });
}

async function load() {
  // Play like a video, not like a game: on iPhone, game sound is muted by the silent switch
  // (it still plays in headphones, so the demo seemed broken only on the phone's speaker).
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  const context = new (window.AudioContext || window.webkitAudioContext)();
  context.resume();  // while the tap still counts as the listener's choice to play
  video.play().catch(() => {});  // and the same for the picture: in Low Power Mode an iPhone lets a video play only from a tap
  const decoded = async name => context.decodeAudioData((await fetched(name)).slice(0));
  const [recorded, song] = await Promise.all([decoded('recorded'), decoded('song')]);
  const gains = { recorded: context.createGain(), song: context.createGain() };
  for (const sound in gains) { gains[sound].connect(context.destination); gains[sound].gain.value = loudness(sound); }
  audio = { context, buffers: { recorded, song }, gains, sources: [], startedAt: 0 };
}

const delay = () => audio.context.outputLatency || audio.context.baseLatency || 0;
const now = () => playing ? Math.min(LENGTH, Math.max(0, audio.context.currentTime - audio.startedAt - delay())) : pausedAt;

function silence() {
  for (const source of audio.sources) source.stop();
  audio.sources = [];
}

function play(from) {
  const { context, buffers, gains } = audio, starts = context.currentTime + 0.05;
  silence();
  audio.sources = Object.keys(buffers).map(sound => {
    const source = context.createBufferSource();
    source.buffer = buffers[sound];
    source.connect(gains[sound]);
    source.start(starts, from);
    return source;
  });
  audio.startedAt = starts - from;
  playing = true;
  video.pause();
  video.currentTime = from;  // the picture starts when the sound is heard, not before
  setTimeout(() => { if (playing) video.play().catch(() => {}); }, (0.05 + delay()) * 1000);
  show();
  requestAnimationFrame(frame);
}

function pause(at = now()) {
  pausedAt = at;
  playing = false;
  silence();
  video.pause();
  show();
}

async function resume() {
  if (!audio) heard.textContent = 'Loading the sound…';
  try { await prepare(); } catch {
    if (still) video.pause();
    heard.textContent = 'The sound didn’t load. Tap to try again.';
    return;
  }
  if (audio.context.state === 'suspended') await audio.context.resume();
  if (!playing) play(pausedAt);
}

/// The listener chooses a sound; it starts playing if nothing was.
function choose(what) {
  if (playing || what !== hearing) guided = false;
  hear(what);
  if (!playing) resume();
}

/// Switches to a sound, without losing the place.
function hear(what) {
  hearing = what;
  show();
  if (!audio) return;
  const t = audio.context.currentTime;
  for (const sound in audio.gains) {
    const gain = audio.gains[sound].gain;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(gain.value, t);
    gain.linearRampToValueAtTime(loudness(sound), t + 0.03);
  }
}

/// How loud the music is at a moment, from 0 to 1 (waves.json: 20 levels a second).
const level = at => Math.sqrt(waves ? waves[hearing === 'recorded' ? 'recorded' : 'song'][Math.floor(at * 20)] || 0 : 0.6);

/// Puts on the page what is heard, and how far it is.
function show() {
  const song = hearing !== 'recorded', at = now(), loud = playing ? level(at) : 0;
  demo.dataset.hearing = song ? 'song' : 'recorded';
  if (playing) demo.dataset.heard = '';
  for (const [button, chosen] of [[$('pick-recorded'), !song], [$('pick-song'), song]]) {
    button.setAttribute('aria-checked', chosen);
    button.tabIndex = chosen ? 0 : -1;  // only the chosen one is a Tab stop, as with any radio buttons
  }
  for (const button of document.querySelectorAll('.play')) {
    const on = playing && (button.id === 'play' || hearing === 'both');
    if (button.ariaPressed === String(on)) continue;
    button.ariaPressed = on;
    button.querySelector('use').setAttribute('href', `icons.svg#${on ? 'pause' : 'play'}`);
  }
  say(heard, at > FIRST ? SAYS[hearing] : '');
  showSign();
  demo.style.setProperty('--done', Math.max(0, at - FIRST) / (LENGTH - FIRST));
  if (!still) for (const lit of document.querySelectorAll('.light, .topbar .brand svg')) lit.style.setProperty('--loud', loud.toFixed(3));
  const moving = { speed: playing ? 150 : 26, loudness: playing ? 0.45 + 0.7 * loud : 1 };
  demoLine.glide({ ...moving, echoes: playing ? (song ? -1 : 1) : 0 });
  blendLine.glide({ ...moving, room: blend.value / 100 });
}

/// What the stage's corner says: the phone's camera counting, or the song in its place.
function showSign() {
  const seconds = Math.max(0, Math.floor(video.currentTime - FIRST));
  say(sign, hearing === 'recorded' ? `REC 00:${String(seconds).padStart(2, '0')}` : 'In sync');
}
const say = (place, words) => { if (place.textContent !== words) place.textContent = words; };

function frame() {
  if (!playing) return;
  const at = now();
  if (at > LENGTH - 0.02) {
    pause(FIRST);
    if (guided) hear('recorded');
    video.currentTime = FIRST;
    return dance();
  }
  if (guided && hearing === 'recorded' && at >= TURN) hear('song');
  if (!video.paused && Math.abs(video.currentTime - at) > 0.035) video.currentTime = at;
  show();
  requestAnimationFrame(frame);
}

$('play').onclick = video.onclick = () => playing ? pause() : resume();
$('pick-recorded').onclick = () => choose('recorded');
$('pick-song').onclick = () => choose('song');
$('switch').onkeydown = event => {  // a pair of radio buttons: the arrow keys move between them
  if (!event.key.startsWith('Arrow')) return;
  event.preventDefault();
  const other = hearing === 'recorded' ? 'song' : 'recorded';
  choose(other);
  $('pick-' + other).focus();
};

$('blend-play').onclick = () => playing && hearing === 'both' ? pause() : choose('both');
function showBlend() { blend.style.setProperty('--filled', blend.value + '%'); }
blend.oninput = () => { showBlend(); choose('both'); };
showBlend();

fetch('demo/waves.json').then(answer => answer.json()).then(levels => { waves = levels; });
show();

// The step the app's video is showing fills up beside it (each step says from which second); a tap
// on a step plays it.
const steps = [...$('steps').children], appVideo = document.querySelector('.device video');
const from = step => +step.dataset.from, until = step => step.nextElementSibling ? from(step.nextElementSibling) : appVideo.duration;
function showStep() {
  const at = appVideo.currentTime, shown = steps.filter(step => at >= from(step)).pop();
  for (const step of steps) {
    step.toggleAttribute('data-now', step === shown);
    step.style.setProperty('--done', step === shown ? (at - from(step)) / (until(step) - from(step)) : 0);
  }
  if (!appVideo.paused) requestAnimationFrame(showStep);
}
appVideo.addEventListener('play', showStep);
for (const step of steps) step.querySelector('button').onclick = () => { appVideo.currentTime = from(step); appVideo.play().catch(() => {}); };

// The 30-second film, with its sound, in front of the page; the demo stops meanwhile.
const film = $('film'), filmVideo = film.querySelector('video');
$('watch').onclick = () => { if (playing) pause(); film.showModal(); filmVideo.play().catch(() => {}); };
film.onclose = () => filmVideo.pause();
film.onclick = event => { if (event.target === film) film.close(); };  // a tap beside it
