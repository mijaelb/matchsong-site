// The home page's own script: the demo (the dancer on the stage, with the sound the phone recorded
// or with the song in its place), the live sound mixed under the song, the app's three steps, and
// the film. The line of sound, the light on the stage and the logo move with what is heard.
import { still } from './sound.js';
import { Echoes } from './echoes.js';
import './page.js';
import './lock.js';

const $ = id => document.getElementById(id);
const demo = $('demo'), video = $('video'), sign = $('sign'), hint = $('hint'), blend = $('blend');
const demoLine = $('demo-line').line, blendLine = $('blend-line').line, echoes = new Echoes(video, $('echoes'));

// The demo's moments, in seconds: beats of the music, most of them where the picture cuts.
const FIRST = 1.72;  // the dancer appears
const TURN = 6.55;   // here the recording becomes the song by itself
const EARLY = 10.78; // and here when the silent dance first begins, from its still picture: a beat after a cut, with the dancer's echoes far apart
const DARK = 21;     // the light is out
const REST = 8.2;    // the still picture: the dancer stretched as far as arms and legs go
const LENGTH = 22;
const SAYS = { recorded: 'What your phone heard', song: 'The original song', both: 'The song with the live sound' };

let hearing = 'recorded';  // 'recorded', 'song', or 'both': the song with the room under it
let turn = EARLY, guided = true;  // until the listener chooses a sound, the demo tells its whole story: the recording, then the song
let audio = null, playing = false, pausedAt = FIRST, waves = null;

/// How loud each sound plays now. The live sound goes from off, over -36 dB, to as loud as it was recorded.
function loudness(sound) {
  if (hearing !== 'both') return sound === hearing ? 1 : 0;
  if (sound === 'song') return 1;
  return +blend.value && 10 ** ((blend.value - 100) * 0.36 / 20);
}

// Moves a video and plays it from there, one after the other: told both in the same breath, Safari's
// picture freezes now and then while its clock runs on.
const nextFrame = () => new Promise(requestAnimationFrame);
async function playFrom(clip, place, wanted = () => true) {
  clip.pause();
  if (Math.abs(clip.currentTime - place) > 0.05) clip.currentTime = place;
  while (clip.seeking) await nextFrame();
  if (wanted()) await clip.play();
}

// The dance runs silently, over and over, until someone listens, and tells its story meanwhile: the
// switch moves to the song by itself. Not for people who asked for less motion, and a browser may
// refuse, such as an iPhone saving power: then the dancer rests, as when the page opens.
if (!still) video.play().catch(() => {});
function rest() {
  video.pause();
  video.currentTime = REST;
}
video.ontimeupdate = () => {
  if (!playing && !video.paused) {
    if (video.currentTime > DARK) fromTheStart();
    else guide(video.currentTime);
  }
  showSign();
};
function fromTheStart() {
  video.currentTime = FIRST;
  begin(TURN);
}
function begin(turnsAt) {
  turn = turnsAt;
  if (guided) hear('recorded');
}
const guide = at => guided && hearing === 'recorded' && at >= turn && hear('song');

// Both sounds play from one clock and only their loudness changes (over 30 ms), so switching never
// loses the place. A sound can start anywhere at once and a video can't: the picture starts first,
// and the sound joins it at the place it has reached by the time the listener hears it (their
// speaker or headphones have a delay). From then on the two clocks keep step by themselves.
const files = {};  // the two sounds, fetched once the page is there, so that a tap is answered at once
const fetched = name => files[name] ??= fetch(`demo/${name}.mp4`).then(answer => answer.arrayBuffer()).catch(problem => { files[name] = null; throw problem; });
addEventListener('load', () => ['recorded', 'song'].forEach(name => fetched(name).catch(() => {})));

let loading = null, failed = false;
function prepare() {  // once, however often a button is pressed meanwhile
  return loading ??= load().catch(problem => { loading = null; failed = true; throw problem; });
}

async function load() {
  // Play like a video, not like a game: on iPhone, game sound is muted by the silent switch
  // (it still plays in headphones, so the demo seemed broken only on the phone's speaker).
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  const context = new (window.AudioContext || window.webkitAudioContext)();
  context.onstatechange = () => { if (playing && context.state !== 'running') pause(); };  // such as for a phone call
  context.resume();  // while the tap still counts as the listener's choice to play
  video.play().catch(() => {});  // and the same for the picture: in Low Power Mode an iPhone lets a video play only from a tap
  const decoded = async name => context.decodeAudioData((await fetched(name)).slice(0));
  const [recorded, song] = await Promise.all([decoded('recorded'), decoded('song')]);
  const gains = { recorded: context.createGain(), song: context.createGain() };
  for (const sound in gains) { gains[sound].connect(context.destination); gains[sound].gain.value = loudness(sound); }
  audio = { context, buffers: { recorded, song }, gains, sources: [], startedAt: 0 };
}

const delay = () => audio.context.outputLatency || audio.context.baseLatency || 0;
const sounding = () => audio?.sources.length > 0;
const now = () => sounding() ? Math.min(LENGTH, audio.context.currentTime - audio.startedAt - delay()) : pausedAt;

function silence() {
  for (const source of audio.sources) source.stop();
  audio.sources = [];
}

let newest = 0;  // the newest start or stop: a start that came before it goes no further
async function play(from) {
  const start = ++newest, wanted = () => start === newest;
  silence();
  playing = true;
  pausedAt = from;
  turn = TURN;
  show();
  let refused = false;  // by the browser: then the dancer stands still while the sound plays
  playFrom(video, from, wanted).catch(() => { refused = true; });
  while (wanted() && !refused && video.currentTime < from + 0.06) await nextFrame();
  if (!wanted()) return;
  const { context, buffers, gains } = audio, soon = context.currentTime + 0.05;
  const place = video.currentTime + 0.05 + delay();
  audio.sources = Object.keys(buffers).map(sound => {
    const source = context.createBufferSource();
    source.buffer = buffers[sound];
    source.connect(gains[sound]);
    source.start(soon, place);
    return source;
  });
  audio.startedAt = soon - place;
  follow(wanted);
}

/// While it plays: the story goes on, and the page moves with what is heard.
function follow(wanted) {
  if (!wanted()) return;
  const at = now();
  if (at > LENGTH - 0.02) {
    stop(FIRST);
    if (still || video.paused) rest();
    else fromTheStart();
    return show();
  }
  const moving = !video.paused && video.readyState > 2;
  if (moving && Math.abs(video.currentTime - at) > 0.08) return play(at);  // the picture was held up: both go on from here
  guide(at);
  show();
  requestAnimationFrame(() => follow(wanted));
}

function stop(at) {
  newest++;
  silence();
  playing = false;
  pausedAt = at;
}

function pause() {
  stop(now());
  video.pause();
  show();
}

async function resume() {
  const ready = prepare();
  show();
  try { await ready; } catch {
    if (still) rest();
    return show();
  }
  if (audio.context.state !== 'running') await audio.context.resume();
  if (!playing && !film.open) play(pausedAt);
}

/// The listener chooses a sound; it starts playing if nothing was.
function choose(what) {
  guided = false;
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
  if (sounding() || !playing) say(hint, playing ? SAYS[hearing] : loading && !audio ? 'Loading…' : failed && !audio ? 'The sound didn’t load. Tap to try again.' : 'Hear the difference');
  showSign();
  if (!still) for (const lit of document.querySelectorAll('.light, .topbar .brand svg')) lit.style.setProperty('--loud', loud.toFixed(3));
  const moving = { speed: playing ? 150 : 26, loudness: playing ? 0.45 + 0.7 * loud : 1 };
  demoLine.glide({ ...moving, echoes: song ? -1 : playing ? 1 : 0 });
  blendLine.glide({ ...moving, room: blend.value / 100 });
  echoes.heard = !song;
}

/// What the stage's corner says: the phone's camera counting, or the song in its place.
function showSign() {
  const seconds = Math.max(0, Math.floor(video.currentTime - FIRST));
  say(sign, hearing === 'recorded' ? `REC 00:${String(seconds).padStart(2, '0')}` : 'In sync');
}
const say = (place, words) => { if (place.textContent !== words) place.textContent = words; };

$('play').onclick = document.querySelector('.stage').onclick = () => {  // the dancer plays and pauses too, as a tap on the video does in the app
  if (playing) return pause();
  if (pausedAt === FIRST) begin(Infinity);  // the whole story, wherever the silent dance is in it: its turn waits for the sound
  resume();
};
$('pick-recorded').onclick = () => choose('recorded');
$('pick-song').onclick = () => choose('song');
$('switch').addEventListener('focusin', () => { guided = false; });  // whoever reaches it with the keyboard decides from there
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

// The line through the steps goes as far as the app's video is (each step says from which second);
// a tap on a step plays it.
const steps = [...$('steps').children], stepsLine = $('steps-line').line, appVideo = document.querySelector('.device video');
const from = i => i < steps.length ? +steps[i].dataset.from : appVideo.duration;
function showStep() {
  const at = appVideo.currentTime, now = steps.findLastIndex((step, i) => at >= from(i));
  steps.forEach((step, i) => step.toggleAttribute('data-reached', i <= now));
  stepsLine.reach(now + (at - from(now)) / (from(now + 1) - from(now)));
  if (!appVideo.paused) requestAnimationFrame(showStep);
}
appVideo.addEventListener('play', showStep);
steps.forEach((step, i) => step.querySelector('button').onclick = () => playFrom(appVideo, from(i)).catch(() => {}));

// The film, with its sound, in front of the page; the demo stops meanwhile. A tap on it pauses it
// and plays it on, as in the app; after its end, from the start.
const film = $('film'), filmVideo = film.querySelector('video'), filmPlay = film.querySelector('button');
const playFilm = () => (filmVideo.ended ? playFrom(filmVideo, 0) : filmVideo.play()).catch(() => {});
$('watch').onclick = () => { if (playing) pause(); film.showModal(); playFilm(); };
filmPlay.onclick = () => filmVideo.paused ? playFilm() : filmVideo.pause();
filmVideo.onplay = filmVideo.onwaiting = filmVideo.onplaying = filmVideo.onpause = event => {
  filmPlay.ariaPressed = !filmVideo.paused;
  film.toggleAttribute('data-loading', event.type === 'waiting');
};
film.onclose = () => filmVideo.pause();
film.onclick = event => { if (event.target === film) film.close(); };  // a tap beside it
