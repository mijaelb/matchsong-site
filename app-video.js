// A help page's video of the app plays, silently, while it is in view (and not at all for
// people who asked their device for less motion: they see its first picture).
const appVideo = document.querySelector('.with-app video');
if (appVideo && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  new IntersectionObserver(([entry]) => entry.isIntersecting ? appVideo.play().catch(() => {}) : appVideo.pause()).observe(appVideo);
}
