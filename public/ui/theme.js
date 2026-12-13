// The look of the page: fit to the window, and the two themes with their menu at the bottom left. Nothing here
// reads the demo's state.

// Fit the wide layout to the window, as browser zoom would: it is laid out for a window of about 1560 by 990 px,
// and a laptop screen is smaller, so it scales down (to 75% on a 1322 by 746 window). Narrow windows stack the
// phones instead and keep full size. --screen-h is the window height in zoomed pixels, for the phones' height.
const LAYOUT_SIZE = { width: 1720, height: 990 }; // the story, the owner's laptop and the buyer's phone
const WIDE_FROM = 1181; // the width at which the story sits beside the phones (index.html's media query)
const SMALLEST_FIT = 0.65;

// With the story hidden there is no left column: the layout is the big laptop and the phone side by side.
const STORY_HIDDEN_WIDTH = 1680;
const layoutWidth = () => (document.documentElement.dataset.story === 'hidden' ? STORY_HIDDEN_WIDTH : LAYOUT_SIZE.width);

function fitToWindow() {
  const wide = window.innerWidth >= WIDE_FROM;
  const scale = Math.min(window.innerHeight / LAYOUT_SIZE.height, window.innerWidth / layoutWidth(), 1);
  const fit = wide ? Math.max(SMALLEST_FIT, scale) : 1;
  document.documentElement.style.zoom = String(fit);
  document.documentElement.style.setProperty('--screen-h', `${window.innerHeight / fit}px`);
}

export function initLayout() {
  window.addEventListener('resize', fitToWindow);
  fitToWindow();
}


// The owner's ☰ menu at the top left lists the four screens. Picking one, Escape or a click anywhere else closes
// it. The label in the app bar follows the selected screen, which app.js marks with aria-selected on each render.
const $navToggle = document.getElementById('nav-toggle');
const $nav = document.getElementById('owner-nav');
const $navCurrent = document.getElementById('nav-current');

function showNav(open) {
  $nav.hidden = !open;
  $navToggle.setAttribute('aria-expanded', String(open));
}

function showCurrentScreen() {
  const selected = $nav.querySelector('[aria-selected="true"]');
  if (selected) $navCurrent.textContent = selected.textContent;
}

export function initNav() {
  showNav(false);
  showCurrentScreen();
  $navToggle.addEventListener('click', () => showNav($nav.hidden));
  $nav.addEventListener('click', (event) => {
    if (event.target.closest('[data-tab]')) showNav(false);
  });
  new MutationObserver(showCurrentScreen).observe($nav, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
  document.addEventListener('click', (event) => {
    if (!$nav.hidden && !event.target.closest('.nav-dock')) showNav(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || $nav.hidden) return;
    showNav(false);
    $navToggle.focus();
  });
}

// "Hide story" hides the story column (the brand, the headline, the pitch and the steps) to give the laptop and the
// phone more room; the demo controls stay. "Show story" brings it back. The choice is kept when storage allows.
const STORY_KEY = 'kaasupesu-story';
const $storyToggle = document.getElementById('story-toggle');

function applyStory(hidden) {
  if (hidden) document.documentElement.dataset.story = 'hidden';
  else delete document.documentElement.dataset.story;
  $storyToggle.textContent = hidden ? 'Show story' : 'Hide story';
  $storyToggle.setAttribute('aria-pressed', String(hidden));
  try {
    localStorage.setItem(STORY_KEY, hidden ? 'hidden' : 'shown');
  } catch (err) {
    console.warn('Story choice not saved:', err.message);
  }
  fitToWindow();
}

export function initStory() {
  let saved = null;
  try {
    saved = localStorage.getItem(STORY_KEY);
  } catch (err) {
    console.warn('Saved story choice unavailable:', err.message);
  }
  applyStory(saved === 'hidden');
  $storyToggle.addEventListener('click', () => applyStory(document.documentElement.dataset.story !== 'hidden'));
}

// One theme: turmeric, the yellow one, at the owner's request. The ₹500-note theme's styles stay in index.html,
// with no switch to them.
export function initTheme() {
  document.documentElement.dataset.theme = 'turmeric';
}
