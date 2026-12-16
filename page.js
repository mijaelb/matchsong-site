// What every page does besides its words: its line of sound runs (sound.js), its edges take the
// colour of the paper there (the top bar, and what an iPhone shows behind Safari's address bar),
// blocks further down rise into view as the page reaches them, and the app's video plays, silently,
// while it is in view (people who asked their device for less motion see its first picture, and
// blocks only fade in).
import { still } from './sound.js';

const bar = document.querySelector('.topbar');
const papers = [...document.querySelectorAll('main > [data-paper], body > footer')];
const paperAt = height => papers.filter(paper => paper.getBoundingClientRect().top <= height).pop() || papers[0];
function takeColours() {
  bar.dataset.paper = paperAt(bar.offsetHeight / 2).dataset.paper;
  document.documentElement.style.background = getComputedStyle(paperAt(innerHeight + 50)).getPropertyValue('--bottom');  // the address bar lies below innerHeight
}
takeColours();
addEventListener('scroll', takeColours, { passive: true });

// Only what is out of view at the start waits to rise: nothing on the first screen blinks, and
// without this script everything is simply there. What a jump down the page passes is there too.
const arrivals = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    delete target.dataset.waiting;
    arrivals.unobserve(target);
  }
}, { rootMargin: '99999px 0px -8% 0px' });
for (const block of document.querySelectorAll('main > section > :not(.line, ol, ul), main > section li, .card')) {
  if (block.getBoundingClientRect().top < innerHeight) continue;
  block.dataset.waiting = '';
  arrivals.observe(block);
}

const appVideo = document.querySelector('.device video');
if (appVideo && !still) {
  new IntersectionObserver(([entry]) => entry.isIntersecting ? appVideo.play().catch(() => {}) : appVideo.pause()).observe(appVideo);
}
