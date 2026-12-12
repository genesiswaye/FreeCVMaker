/**
 * Landing page behaviour: sections fade in as they scroll into view, and
 * in-page links (e.g. "See what you get") scroll inside the landing page
 * instead of changing the URL hash, which the app uses for routing.
 */
export function initLanding(root) {
  const items = [...root.querySelectorAll('.landing-reveal')];
  // Stagger items that sit side by side in a grid.
  root.querySelectorAll('.landing-features, .landing-steps').forEach((grid) => {
    [...grid.children].forEach((el, i) => el.style.setProperty('--delay', `${(i % 3) * 110}ms`));
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { root, threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
    items.forEach((el) => observer.observe(el));
  } else {
    items.forEach((el) => el.classList.add('is-visible'));
  }

  root.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#landing-"]');
    if (!link) return;
    event.preventDefault();
    root.querySelector(link.getAttribute('href'))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
