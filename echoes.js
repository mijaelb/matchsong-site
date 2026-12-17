// The dancer's echoes, so that the demo's difference can be seen without its sound: while the
// phone's recording is heard, the dancer's last poses stay behind for a moment and fade, as a
// room's echoes do behind the music. When the song takes over, only the dancer is left (style.css
// fades them out). Not for people who asked their device for less motion, nor in the few browsers
// that can't say when a video has a new picture.
import { still } from './sound.js';

const EVERY = 4;    // a pose is kept at every fourth picture of the dance (it has 24 a second), not at each: reading a video's picture is what costs a browser time
const KEPT = 6;     // so many poses are seen at once
const LEFT = 0.64;  // how much of its light each has left when the next one is kept

const pen = canvas => canvas.getContext('2d', { alpha: false });

export class Echoes {
  constructor(video, canvas) {
    const { width, height } = canvas;
    this.video = video;
    this.pen = pen(canvas);
    this.poses = Array.from({ length: KEPT }, () => pen(Object.assign(document.createElement('canvas'), { width, height })));
    this.heard = false;  // whether the room is heard (home.js says it)
    this.count = 0;      // the dance's pictures since then
    if (!still && video.requestVideoFrameCallback) this.follow();
  }

  follow() {
    this.video.requestVideoFrameCallback(() => {
      if (!this.heard) this.count = 0;
      else if (this.pen.canvas.getBoundingClientRect().bottom > 0) this.draw();  // not while it is scrolled away
      this.follow();
    });
  }

  /// Draws the poses, the oldest first: a veil over each dims it and those behind it.
  draw() {
    const { pen, poses, video } = this, { width, height } = pen.canvas;
    const newest = Math.floor(this.count / EVERY), since = this.count % EVERY;
    if (since === 0) poses[newest % KEPT].drawImage(video, 0, 0, width, height);
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, width, height);
    for (let age = Math.min(newest, KEPT - 1); age >= 0; age--) {
      pen.globalCompositeOperation = 'lighten';  // where two lie on each other, the brighter is seen
      pen.drawImage(poses[(newest - age) % KEPT].canvas, 0, 0);
      pen.globalCompositeOperation = 'source-over';
      pen.fillStyle = `rgba(0, 0, 0, ${1 - LEFT ** (age ? 1 : since / EVERY)})`;
      pen.fillRect(0, 0, width, height);
    }
    this.count++;
  }
}
