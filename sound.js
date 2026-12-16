// The line of sound that runs through the site, as in the App Store pictures: a room's echoes,
// thin copies of one wave that are each a little early or late, fall into step and become one
// clean wave, the song. Every <canvas class="line"> says in data-line what its line does:
//   becomes-one  echoes at the left, one wave at the right
//   through      echoes go into the control in the middle, one wave comes out
//   mixes        one wave goes in, and comes out with as much of the room around it as the slider says
//   steps        one wave that rests on the steps; its colour goes as far as the app's video is
//   ends         the wave comes to rest in a tick
// A line draws itself once, when it first comes into view, and then moves only while it is on the
// screen. home.js moves the lines with the demo's sound. For people who asked their device for less
// motion a line stands still, and only its size follows a sound they chose to play.

export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// All in the store pictures' own units; a canvas is HIGH of them high, whatever its size.
const HIGH = 344, THICK = 30, THREAD = 10, SWING = 118, PERIOD = 560;
const JOIN = 950;  // the echoes become one wave over this distance
/// How far the echoes are out of step along the line, from 0 (on the wave) to 1. Between these places they are beside a control.
const APART = {
  'becomes-one': x => 1 - gently(x, 0, JOIN),
  through: (x, across) => 1 - gently(x, across * 0.33, across * 0.6),
  mixes: (x, across, room) => room * gently(x, across * 0.4, across * 0.72),
};
const FRONT = 420;  // a line that draws itself has a soft beginning this long
const ECHOES = [[-215, 0.62], [-140, 1.2], [-70, 0.84], [72, 1.22], [145, 0.7], [220, 1.06]];  // how late each is, and its size

/// From 0 to 1 between two places, without a corner at either.
export function gently(x, begins, ends) {
  const way = Math.min(1, Math.max(0, (x - begins) / (ends - begins)));
  return way ** 3 * (way * (6 * way - 15) + 10);
}

/// The tones (--tones in style.css, written as for a CSS gradient) as ink for a pen, across this width.
export function ink(pen, style, width) {
  const colours = pen.createLinearGradient(0, 0, width, 0), tones = style.getPropertyValue('--tones').split(',');
  tones.forEach((tone, i) => {
    const [colour, place] = tone.trim().split(' ');
    colours.addColorStop(place ? parseFloat(place) / 100 : i / (tones.length - 1), colour);
  });
  return colours;
}

class Line {
  constructor(canvas) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d');
    this.does = canvas.dataset.line;
    this.apartAt = APART[this.does];  // none: a line without echoes
    this.period = PERIOD;
    this.reached = Infinity;  // steps: how far its colour goes
    this.time = this.moved = 0;
    this.drawn = still ? 1 : 0;  // how much of the line is there
    // What the line shows, and what it is gliding to (glide). The first line begins all out of step:
    this.goal = { echoes: 0, room: 0.6, loudness: 1, speed: 26 };
    this.now = { ...this.goal, echoes: ['becomes-one', 'through'].includes(this.does) && !still ? 1 : 0 };
    canvas.line = this;
    this.fit();
    new ResizeObserver(() => this.fit()).observe(canvas);
  }

  /// echoes: 1 all of it out of step, -1 all of it one wave, 0 as data-line says. room: how far the
  /// echoes swell around a wave they stay with. loudness: the waves' size. speed: units a second.
  glide(goal) {
    Object.assign(this.goal, goal);
    wake();
  }

  /// steps: its colour goes this many steps far.
  reach(steps) {
    this.reached = steps;
    if (onScreen.has(this) && still) this.draw();
  }

  /// Whether it has nothing left to do, for a line that stands still.
  get settled() {
    return still && Object.keys(this.goal).every(what => Math.abs(this.goal[what] - this.now[what]) < 0.002);
  }

  fit() {
    const sharp = Math.min(2, devicePixelRatio || 1), { clientWidth, clientHeight } = this.canvas;
    this.canvas.width = clientWidth * sharp;
    this.canvas.height = clientHeight * sharp;
    this.unit = clientHeight / HIGH * sharp;
    this.across = clientHeight ? clientWidth / clientHeight * HIGH : 0;  // how many units wide
    const style = getComputedStyle(this.canvas);
    this.ink = ink(this.pen, style, this.across);
    this.margin = -parseFloat(style.marginRight) / clientHeight * HIGH;  // from the words' right edge to the screen's
    if (this.does === 'steps') this.rest(style);
    this.draw();
  }

  move(seconds) {
    const { now, goal } = this, pace = { echoes: 4.5, room: 8, loudness: 14, speed: 4 };
    for (const what in pace) now[what] += (goal[what] - now[what]) * Math.min(1, seconds * pace[what]);
    if (!still) {
      this.drawn = Math.min(1, this.drawn + seconds / 1.9);
      this.time += seconds;
      this.moved += seconds * now.speed;
    }
    this.draw();
  }

  /// The wave's low points come to lie on the steps, where they stand in a row; its colour waits there.
  rest(style) {
    const [first, second] = [...document.getElementById('steps').children].map(step => step.getBoundingClientRect().left * HIGH / this.canvas.clientHeight);
    this.inRow = second > first;
    this.period = this.inRow ? second - first : PERIOD;
    this.first = first + 26 * HIGH / this.canvas.clientHeight;  // the middle of its number, 52 points wide
    if (this.inRow) { this.moved = this.first - 0.75 * this.period; this.goal.speed = this.now.speed = 0; }
    this.pale = style.getPropertyValue('--pale');
  }

  /// How far out of step the echoes are at x: 0 is on the wave.
  apart(x) {
    const { across, now } = this, apart = this.apartAt(x, across, now.room);
    return now.echoes > 0 ? apart + (1 - apart) * now.echoes : apart * (1 + now.echoes);
  }

  height(x) {
    return -SWING * this.now.loudness * Math.sin(2 * Math.PI * (x - this.moved) / this.period);
  }

  draw() {
    const { pen, across } = this;
    pen.setTransform(this.unit, 0, 0, this.unit, 0, this.canvas.height / 2);  // y = 0 is the middle
    pen.clearRect(0, -HIGH / 2, across, HIGH);
    pen.strokeStyle = pen.fillStyle = this.ink;
    if (this.does === 'ends') return this.drawEnd();
    if (this.apartAt) this.drawEchoes();
    if (this.inRow) this.drawSteps();
    else this.drawWave(across + 20, x => this.height(x), this.does === 'becomes-one' || this.does === 'through' ? x => THREAD + (THICK - THREAD) * gently(1 - this.apart(x), 0.5, 1) : () => THICK);
    if (this.drawn < 1) this.hideWhatIsNotDrawnYet();
  }

  /// The whole wave pale, and in colour as far as it is reached.
  drawSteps() {
    const { pen, across } = this, height = x => this.height(x), thick = () => THICK;
    pen.fillStyle = this.pale;
    this.drawWave(across + 20, height, thick);
    pen.fillStyle = this.ink;
    this.drawWave(Math.min(across + 20, this.first + this.reached * this.period), height, thick);
  }

  drawEchoes() {
    const { pen, across } = this;
    pen.globalAlpha = 0.7;
    pen.lineWidth = THREAD;
    pen.lineJoin = 'round';
    pen.beginPath();
    ECHOES.forEach(([late, size], i) => {
      const sway = 24 * Math.sin(this.time * 0.5 + i * 1.9);
      for (let x = -20; x <= across + 20; x += 8) {
        const apart = this.apart(x), y = this.height(x - (late + sway) * apart) * (1 + (size - 1) * apart);
        x === -20 ? pen.moveTo(x, y) : pen.lineTo(x, y);
      }
    });
    pen.stroke();  // all in one, so they don't darken each other where they cross
    pen.globalAlpha = 1;
  }

  /// The wave as a filled shape, since its thickness can change on its way: along one side, back along the other.
  drawWave(end, height, thick) {
    const { pen } = this, one = [], other = [];
    const at = x => {
      const y = height(x), slope = (height(x + 1) - height(x - 1)) / 2, half = thick(x) / 2 / Math.hypot(1, slope);
      one.push([x - slope * half, y + half]);
      other.push([x + slope * half, y - half]);
    };
    for (let x = -20; x < end; x += 6) at(x);
    at(end);
    pen.beginPath();
    for (const [x, y] of [...one, ...other.reverse()]) pen.lineTo(x, y);
    pen.fill();
  }

  hideWhatIsNotDrawnYet() {
    const { pen, across } = this, front = gently(this.drawn, 0, 1) * (across + FRONT);
    const shown = pen.createLinearGradient(front - FRONT, 0, front, 0);
    shown.addColorStop(0, '#000');
    shown.addColorStop(1, 'transparent');
    pen.globalCompositeOperation = 'destination-in';
    pen.fillStyle = shown;
    pen.fillRect(0, -HIGH / 2, across, HIGH);
    pen.globalCompositeOperation = 'source-over';
  }

  /// The wave comes to rest where a ring begins, and a tick appears in it.
  drawEnd() {
    const { pen, drawn } = this, radius = 112, middle = this.across - this.margin - radius - THICK / 2, rest = middle - radius;
    const height = x => -SWING * (1 - Math.exp(-(((rest - x) / 150) ** 2))) * Math.sin(2 * Math.PI * (x - rest) / PERIOD);
    const end = -20 + (rest + 20) * gently(drawn, -0.4, 0.66);
    this.drawWave(end, height, () => THICK);
    pen.beginPath();
    pen.arc(end, height(end), THICK / 2, 0, 2 * Math.PI);  // its round end
    pen.fill();
    pen.lineWidth = THICK;
    pen.lineCap = pen.lineJoin = 'round';
    const round = Math.PI * gently(drawn, 0.64, 0.88), tick = gently(drawn, 0.82, 1);
    if (round > 0) {
      pen.beginPath();
      pen.arc(middle, 0, radius, Math.PI - round, Math.PI + round);
      pen.stroke();
    }
    if (tick > 0) {
      const short = Math.min(1, tick / 0.35), long = Math.max(0, (tick - 0.35) / 0.65);
      pen.beginPath();
      pen.moveTo(middle - 48, 4);
      pen.lineTo(middle - 48 + 36 * short, 4 + 36 * short);
      if (long > 0) pen.lineTo(middle - 12 + 64 * long, 40 - 76 * long);
      pen.stroke();
    }
  }
}

const onScreen = new Set();
let before = 0;  // when the last picture was drawn; 0: the lines rest
function wake() {
  if (before || !onScreen.size) return;
  before = performance.now();
  requestAnimationFrame(frame);
}
function frame(time) {
  const seconds = Math.min(0.05, Math.max(0, (time - before) / 1000));
  before = time;
  for (const line of onScreen) line.move(seconds);
  if ([...onScreen].every(line => line.settled)) before = 0;
  else requestAnimationFrame(frame);
}

const lines = [...document.querySelectorAll('canvas.line')].map(canvas => new Line(canvas));
const watch = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) isIntersecting ? onScreen.add(target.line) : onScreen.delete(target.line);
  wake();
});
lines.forEach(line => watch.observe(line.canvas));
