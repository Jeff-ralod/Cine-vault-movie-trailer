const API_BASE = window.CV_API_BASE || '/api';
const IMG_BASE = 'https://image.tmdb.org/t/p/w500';
const BACKDROP_BASE = 'https://image.tmdb.org/t/p/original';
const GENRE_ICONS = { Action: '⚔', Adventure: '🗺', Animation: '🎨', Comedy: '😂', Crime: '🕵', Documentary: '🎥', Drama: '🎭', Family: '👨‍👩‍👧', Fantasy: '🐉', History: '📜', Horror: '👻', Music: '🎵', Mystery: '🔍', Romance: '❤️', 'Science Fiction': '🚀', Thriller: '🔪', War: '⚔️', Western: '🤠' };
const safeGet = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const safeSet = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
let watchlist = (() => { try { return JSON.parse(safeGet('cinevault-watchlist') || '[]'); } catch { return []; } })();
let heroMovies = [];
let heroIndex = 0;
let currentMovie = null;
let carouselTimer;
let heroRefreshTimer;

async function getJSON(path, options = {}) {
  const response = await fetch(path, options);
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try { message = (await response.json()).error || message; } catch {}
    throw new Error(message);
  }
  return response.json();
}
function escapeHtml(value = '') { const el = document.createElement('span'); el.textContent = value; return el.innerHTML.replaceAll('"', '&quot;').replaceAll("'", '&#39;'); }
function posterURL(path) { return path?.startsWith('http') ? path : path ? IMG_BASE + path : ''; }
function licensedServiceURL(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    const allowed = ['paramountplus.com', 'netflix.com', 'disneyplus.com', 'primevideo.com', 'amazon.com', 'tv.apple.com', 'hulu.com', 'max.com', 'peacocktv.com', 'tubitv.com', 'pluto.tv', 'youtube.com'];
    return url.protocol === 'https:' && allowed.some((domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`)) ? url.href : '';
  } catch { return ''; }
}

function setupBrandGreetings() {
  const popAnchors = [...document.querySelectorAll('.logo-pop-anchor')];
  const closeGreeting = (anchor, returnFocus = false) => {
    clearTimeout(anchor.greetingTimer);
    anchor.classList.remove('greeting-open');
    anchor.querySelector('.brand-popover').hidden = true;
    anchor.querySelector('.logo-pop-trigger').setAttribute('aria-expanded', 'false');
    if (returnFocus) anchor.querySelector('.logo-pop-trigger').focus();
  };

  for (const anchor of popAnchors) {
    const trigger = anchor.querySelector('.logo-pop-trigger');
    const popover = anchor.querySelector('.brand-popover');
    trigger.addEventListener('click', () => {
      for (const other of popAnchors) if (other !== anchor) closeGreeting(other);
      clearTimeout(anchor.greetingTimer);
      const shouldOpen = popover.hidden;
      anchor.classList.toggle('greeting-open', shouldOpen);
      popover.hidden = !shouldOpen;
      trigger.setAttribute('aria-expanded', String(shouldOpen));
      if (shouldOpen) anchor.greetingTimer = setTimeout(() => closeGreeting(anchor), 3600);
    });
    anchor.querySelector('.brand-pop-close').addEventListener('click', () => closeGreeting(anchor, true));
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const openAnchor = popAnchors.find((anchor) => !anchor.querySelector('.brand-popover').hidden);
      if (openAnchor) closeGreeting(openAnchor, true);
    }
  });
  document.addEventListener('pointerdown', (event) => {
    for (const anchor of popAnchors) {
      if (!anchor.contains(event.target) && !anchor.querySelector('.brand-popover').hidden) closeGreeting(anchor);
    }
  });
}
setupBrandGreetings();

function createMovieCard(movie) {
  const isSeries = movie.media_type === 'tv' || Boolean(movie.first_air_date);
  const title = movie.title || movie.name || 'Untitled';
  const card = document.createElement('article');
  card.className = 'movie-card';
  card.dataset.id = movie.id;
  card.dataset.mediaType = isSeries ? 'tv' : 'movie';
  const saved = watchlist.some((item) => item.id === movie.id && (item.media_type || 'movie') === (isSeries ? 'tv' : 'movie'));
  const poster = posterURL(movie.poster_path);
  const year = (movie.release_date || movie.first_air_date || '').slice(0, 4) || '—';
  const posterFallback = `<div class="poster-placeholder" style="--poster-hue:${(Number(movie.id) * 137.508) % 360}deg">${escapeHtml(title)}</div>`;
  card.innerHTML = `<div class="movie-poster">${poster ? `<img src="${escapeHtml(poster)}" alt="${escapeHtml(title)} poster" loading="lazy">` : posterFallback}<button class="card-save${saved ? ' saved' : ''}" type="button" aria-label="${saved ? 'Remove from' : 'Add to'} watchlist" title="${saved ? 'Remove from' : 'Add to'} watchlist">${saved ? '♥' : '♡'}</button><div class="play-overlay">▶</div></div><div class="movie-info"><h3>${escapeHtml(title)}</h3><div class="movie-meta"><span>${isSeries ? 'SERIES · ' : ''}${year}</span></div><div class="movie-rating">★ ${Number(movie.vote_average) ? Number(movie.vote_average).toFixed(1) : '—'}</div></div>`;
  const posterImage = card.querySelector('.movie-poster img');
  if (posterImage) posterImage.addEventListener('error', () => { const fallback = document.createElement('div'); fallback.className = 'poster-placeholder'; fallback.style.setProperty('--poster-hue', `${(Number(movie.id) * 137.508) % 360}deg`); fallback.textContent = title; posterImage.replaceWith(fallback); }, { once: true });
  card.querySelector('.movie-poster').addEventListener('click', (event) => {
    if (event.target.closest('.card-save')) return;
    if (movie.source_url) { window.open(movie.source_url, '_blank', 'noopener,noreferrer'); return; }
    openTitle(movie.id, isSeries);
  });
  card.querySelector('.card-save').addEventListener('click', (event) => { event.stopPropagation(); toggleWatchlist({ ...movie, title, media_type: isSeries ? 'tv' : 'movie' }); });
  return card;
}
function renderGrid(id, movies) {
  const grid = document.getElementById(id);
  if (!grid) return;
  if (!movies.length) {
    const state = document.createElement('p'); state.className = 'results-state';
    state.textContent = 'Live movies are unavailable. Configure TMDB_API_KEY and restart CineVault to load the current catalog.';
    grid.replaceChildren(state); return;
  }
  grid.replaceChildren(...movies.map(createMovieCard));
}
function setMessage(id, message) { const element = document.getElementById(id); if (element) element.textContent = message; }

async function loadMovies(route, gridId) {
  try {
    const data = await getJSON(`${API_BASE}/${route}`);
    const movies = data.results || [];
    renderGrid(gridId, route === 'popular' ? movies.slice(0, 12) : movies);
    return movies;
  } catch (error) {
    console.error(error);
    setMessage('hero-description', 'Movie listings could not load. Check your connection, then refresh.');
    return [];
  }
}
async function loadHeroMovies() {
  try {
    const data = await getJSON(`${API_BASE}/hero`, { cache: 'no-store' });
    return data.results || [];
  } catch (error) {
    console.error('Featured movie feed could not load:', error);
    return [];
  }
}
async function loadSeries() {
  try { const data = await getJSON(`${API_BASE}/tv/trending`); renderGrid('series-grid', data.results || []); }
  catch (error) { console.error(error); document.getElementById('series-grid').innerHTML = '<p class="results-state">Series could not load. Please try again.</p>'; }
}

const COLLECTIONS = [
  ['adult-animation', 'Adult Animation'],
  ['epic-fantasy', 'Epic Fantasy'],
  ['teen-romance', 'Teen Romance'],
  ['superhero-series', 'Superhero Series'],
  ['bet-plus', 'BET+'],
  ['nollywood', 'Nollywood Movies'],
  ['kdrama', 'K-Drama Movies'],
  ['action-thrillers', 'Action & Thrillers'],
  ['gangster', 'Gangster'],
  ['teen-fantasy', 'Teen Fantasy'],
  ['coming-soon', 'Coming Soon'],
  ['anime-dubbed', 'Anime (English Dubbed)'],
  ['horror', 'Horror'],
  ['c-drama', 'C-Drama'],
  ['black-shows', 'Must-Watch Black Shows'],
];

function createCollectionShelves() {
  const root = document.getElementById('collection-shelves');
  root.replaceChildren(...COLLECTIONS.map(([slug, title]) => {
    const section = document.createElement('section');
    section.className = 'movie-section collection-section';
    section.dataset.collection = slug;
    const note = slug === 'anime-dubbed' ? 'Dub availability varies by title.' : '';
    section.innerHTML = `<div class="section-heading"><div><p class="section-label">CURATED FOR YOU</p><h2>${escapeHtml(title)}</h2></div><span class="section-hint">${note}</span></div><div class="carousel"><button class="carousel-button previous" type="button" aria-label="Scroll ${escapeHtml(title)} left"><i class="fa-solid fa-chevron-left"></i></button><div class="movie-window collection-window"><div class="movie-grid collection-grid"></div></div><button class="carousel-button next" type="button" aria-label="Scroll ${escapeHtml(title)} right"><i class="fa-solid fa-chevron-right"></i></button></div>`;
    const window = section.querySelector('.collection-window');
    section.querySelector('.previous').addEventListener('click', () => window.scrollBy({ left: -window.clientWidth * .8, behavior: 'smooth' }));
    section.querySelector('.next').addEventListener('click', () => window.scrollBy({ left: window.clientWidth * .8, behavior: 'smooth' }));
    return section;
  }));
  const shelves = [...root.querySelectorAll('[data-collection]')];
  const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (entry.isIntersecting) { observer.unobserve(entry.target); loadCollection(entry.target); }
  }), { rootMargin: '700px 0px' });
  shelves.forEach((section) => observer.observe(section));
}

async function loadCollection(section) {
  const grid = section.querySelector('.collection-grid');
  grid.innerHTML = '<p class="results-state">Loading titles…</p>';
  try {
    const data = await getJSON(`${API_BASE}/collections/${section.dataset.collection}`);
    renderInto(grid, data.results || []);
    if (!data.results?.length) grid.innerHTML = `<p class="results-state">${escapeHtml(data.message || 'No titles found for this shelf yet.')}</p>`;
    if (data.source === 'setup') section.querySelector('.section-hint').textContent = 'Live catalog needed';
  } catch { grid.innerHTML = '<p class="results-state">This shelf could not load. Try again later.</p>'; }
}

function renderInto(grid, items, append = false) {
  const seen = new Set(append ? [...grid.querySelectorAll('.movie-card')].map((card) => `${card.dataset.mediaType}:${card.dataset.id}`) : []);
  const cards = items.filter((item) => {
    const isSeries = item.media_type === 'tv' || Boolean(item.first_air_date);
    const key = `${isSeries ? 'tv' : 'movie'}:${item.id}`;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).map(createMovieCard);
  if (append) grid.append(...cards); else grid.replaceChildren(...cards);
}

let trendingPage = 0;
let trendingPages = Infinity;
let trendingLoading = false;
let trendingObserver;
async function loadMoreTrending() {
  if (trendingLoading || trendingPage >= trendingPages) return;
  trendingLoading = true;
  const status = document.getElementById('trending-feed-status');
  status.textContent = trendingPage ? 'Loading more trending titles…' : 'Loading trending movies and series…';
  try {
    const data = await getJSON(`${API_BASE}/trending/all?page=${trendingPage + 1}`);
    trendingPage = data.page || trendingPage + 1;
    trendingPages = data.total_pages || trendingPage;
    const alreadyOnPage = new Set([...document.querySelectorAll('#series-grid .movie-card, #trending-grid .movie-card, #popular-grid .movie-card, #most-trending-grid .movie-card')].map((card) => `${card.dataset.mediaType}:${card.dataset.id}`));
    const fresh = (data.results || []).filter((item) => {
      const isSeries = item.media_type === 'tv' || Boolean(item.first_air_date);
      const key = `${isSeries ? 'tv' : 'movie'}:${item.id}`;
      if (alreadyOnPage.has(key)) return false;
      alreadyOnPage.add(key); return true;
    });
    renderInto(document.getElementById('most-trending-grid'), fresh, true);
    if (data.source === 'curated') {
      trendingPages = trendingPage;
      status.textContent = 'These are fresh TV picks, separate from the rows above. Add a TMDB API key for the live trending mix of movies and series.';
    } else if (trendingPage >= trendingPages) status.textContent = 'You’re all caught up. Check back for more trending titles.';
    else status.textContent = '';
  } catch { trendingPages = trendingPage; status.textContent = 'Trending titles could not load. Refresh the page to try again.'; }
  finally { trendingLoading = false; }
}
async function refreshTrendingFeed() {
  if (!trendingPage || trendingLoading) return;
  const pagesToReload = trendingPage;
  trendingPage = 0; trendingPages = Infinity;
  document.getElementById('most-trending-grid').replaceChildren();
  for (let page = 0; page < pagesToReload; page += 1) await loadMoreTrending();
}

function startTrendingFeed() {
  const sentinel = document.getElementById('trending-sentinel');
  trendingObserver = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) loadMoreTrending();
  }, { rootMargin: '500px 0px' });
  trendingObserver.observe(sentinel);
}
function showHeroMovie(index) {
  if (!heroMovies.length) return;
  heroIndex = (index + heroMovies.length) % heroMovies.length;
  const movie = heroMovies[heroIndex];
  document.getElementById('hero-title').textContent = movie.title;
  document.getElementById('hero-description').textContent = movie.overview || 'Discover a new story worth watching.';
  const hero = document.getElementById('hero');
  if (movie.backdrop_path) hero.style.backgroundImage = `linear-gradient(to right, rgba(0,0,0,.88) 0%, rgba(0,0,0,.58) 42%, rgba(0,0,0,.18) 76%, rgba(0,0,0,.48) 100%), linear-gradient(to top, var(--background) 0%, transparent 50%), radial-gradient(ellipse at 72% 28%, rgba(110,45,120,.62), transparent 38%), radial-gradient(ellipse at 90% 75%, rgba(174,36,57,.45), transparent 42%), url("${BACKDROP_BASE + movie.backdrop_path}")`;
  document.querySelectorAll('#hero-indicators .indicator').forEach((dot, i) => dot.classList.toggle('active', i === heroIndex));
  document.getElementById('hero-play-button').onclick = () => openTitle(movie.id, false);
  document.getElementById('hero-info-button').onclick = () => openTitle(movie.id, false);
}
function buildHero(movies, selectedMovieId = null) {
  heroMovies = movies.slice(0, 6);
  const heroReady = heroMovies.length > 0;
  document.getElementById('hero-play-button').disabled = !heroReady;
  document.getElementById('hero-info-button').disabled = !heroReady;
  if (!heroReady) {
    document.getElementById('hero-title').textContent = 'Live movie feed unavailable';
    document.getElementById('hero-description').textContent = 'CineVault is running, but it needs a live catalog connection to show current movies. Configure TMDB_API_KEY and restart the server.';
  }
  heroIndex = Math.max(0, heroMovies.findIndex((movie) => movie.id === selectedMovieId));
  const wrap = document.getElementById('hero-indicators');
  wrap.replaceChildren(...heroMovies.map((_, i) => {
    const button = document.createElement('button'); button.className = `indicator${i === 0 ? ' active' : ''}`; button.setAttribute('aria-label', `Show movie ${i + 1}`); button.addEventListener('click', () => showHeroMovie(i)); return button;
  }));
  showHeroMovie(heroIndex);
  clearInterval(carouselTimer);
  carouselTimer = setInterval(() => showHeroMovie(heroIndex + 1), 6500);
}
function startHeroRefresh() {
  clearInterval(heroRefreshTimer);
  let refreshing = false;
  const refresh = async () => {
    if (refreshing || document.visibilityState === 'hidden') return;
    refreshing = true;
    const selectedMovieId = heroMovies[heroIndex]?.id;
    try {
      const [latest] = await Promise.all([
        loadHeroMovies(),
        loadMovies('trending', 'trending-grid'),
        loadMovies('popular', 'popular-grid'),
        loadSeries(),
        refreshTrendingFeed(),
      ]);
      if (latest.length) {
        const previousIds = heroMovies.map((movie) => movie.id).join(',');
        if (latest.slice(0, 6).map((movie) => movie.id).join(',') !== previousIds) buildHero(latest, selectedMovieId);
      }
      document.querySelectorAll('#collection-shelves [data-collection]').forEach(loadCollection);
    } finally { refreshing = false; }
  };
  heroRefreshTimer = setInterval(refresh, 15 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  window.addEventListener('online', refresh);
}

async function loadGenres() {
  try {
    const data = await getJSON(`${API_BASE}/genres`);
    const grid = document.getElementById('genre-grid');
    grid.replaceChildren(...(data.genres || []).map((genre) => {
      const button = document.createElement('button'); button.className = 'genre-card'; button.type = 'button';
      button.innerHTML = `<span class="genre-icon">${GENRE_ICONS[genre.name] || '🎬'}</span><span>${escapeHtml(genre.name)}</span>`;
      button.addEventListener('click', () => showResults(`genre/${genre.id}`, genre.name)); return button;
    }));
  } catch (error) { console.error(error); }
}
async function showResults(route, heading) {
  const section = document.getElementById('genre-results');
  document.getElementById('genre-results-title').textContent = heading;
  section.hidden = false;
  const grid = document.getElementById('genre-results-grid');
  grid.innerHTML = '<p class="results-state">Finding titles…</p>';
  try { const data = await getJSON(`${API_BASE}/${route}`); renderGrid('genre-results-grid', data.results || []); if (!data.results?.length) grid.innerHTML = '<p class="results-state">No matches found. Try another search.</p>'; }
  catch (error) { grid.innerHTML = `<p class="results-state">${escapeHtml(error.message || 'Titles could not load. Please try again.')}</p>`; }
  section.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const searchInput = document.getElementById('search-input');
const searchType = document.getElementById('search-type');
searchType.addEventListener('change', () => { searchInput.placeholder = searchType.value === 'tv' ? 'Search TV series…' : 'Search movies…'; });
document.getElementById('search-button').addEventListener('click', () => {
  if (!searchInput.classList.contains('open')) { searchInput.classList.add('open'); searchInput.focus(); return; }
  runSearch();
});
searchInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') runSearch(); });
async function runSearch() {
  const query = searchInput.value.trim(); if (!query) { searchInput.focus(); return; }
  const isSeries = searchType.value === 'tv';
  await showResults(`${isSeries ? 'tv/search' : 'search'}?q=${encodeURIComponent(query)}`, `${isSeries ? 'Series' : 'Movies'} matching “${query}”`);
}

const accountBackdrop = document.getElementById('account-backdrop');
const accountForm = document.getElementById('account-form');
const accountStatus = document.getElementById('account-status');
const accountSignedIn = document.getElementById('account-signed-in');
let accountMode = 'login';
let signedInUser = null;
let pendingSignupEmail = '';
let feedbackTimer;
function renderAccountShortcut(user, profile = {}) {
  const button = document.getElementById('account-open-button');
  if (!button) return;
  if (!user) {
    button.classList.remove('has-profile');
    button.innerHTML = '<i class="fa-regular fa-user" aria-hidden="true"></i><span>Account</span>';
    button.setAttribute('aria-label', 'Open your account or sign in');
    button.title = 'Open your account or sign in';
    return;
  }
  const displayName = profile.display_name || user.email?.split('@')[0] || 'Member';
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const avatar = profile.avatar_url ? `<img src="${escapeHtml(profile.avatar_url)}" alt="">` : `<span>${escapeHtml(initials)}</span>`;
  button.classList.add('has-profile');
  button.innerHTML = `<span class="nav-profile-avatar">${avatar}</span>`;
  button.setAttribute('aria-label', `Open ${displayName}'s profile`);
  button.title = 'Open your profile';
}
function showSiteFeedback(message, isError = false) {
  const notice = document.getElementById('site-feedback');
  if (!notice) return;
  clearTimeout(feedbackTimer);
  notice.textContent = message;
  notice.classList.toggle('error', isError);
  notice.hidden = false;
  feedbackTimer = setTimeout(() => { notice.hidden = true; }, 3600);
}
function accountMessage(message, isError = false) {
  accountStatus.textContent = message;
  accountStatus.classList.toggle('error', isError);
}
function setAccountMode(mode) {
  accountMode = mode;
  const signup = mode === 'signup';
  document.getElementById('account-dialog-title').textContent = signup ? 'Create a CineVault account' : 'Sign in to CineVault';
  document.getElementById('account-submit').textContent = signup ? 'Create account' : 'Sign in';
  document.getElementById('account-password').autocomplete = signup ? 'new-password' : 'current-password';
  document.getElementById('signup-digest-field').hidden = !signup;
  document.getElementById('signup-email-note').hidden = !signup;
  document.getElementById('account-resend-confirmation').hidden = !pendingSignupEmail;
  document.getElementById('account-mode-toggle').textContent = signup ? 'Already have an account? Sign in' : 'New here? Create an account';
}
async function accountRequest(route, options = {}) {
  const response = await fetch(`${API_BASE}/account/${route}`, { cache: 'no-store', ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Account request failed. Please try again.');
  return data;
}
function showAccountView(user) {
  signedInUser = user;
  accountForm.hidden = Boolean(user);
  document.getElementById('account-mode-toggle').hidden = Boolean(user);
  accountSignedIn.hidden = !user;
  renderAccountShortcut(user);
  if (user) {
    document.getElementById('account-welcome').textContent = `Signed in as ${user.email}`;
    document.getElementById('account-digest').checked = Boolean(user.weekly_movie_digest);
    const isAdmin = user.role === 'admin';
    document.getElementById('account-role-badge').hidden = !isAdmin;
    document.getElementById('account-admin-panel').hidden = !isAdmin;
    if (isAdmin) document.getElementById('account-admin-stats').textContent = '';
    accountMessage('Manage the weekly email digest or sign out.');
    loadSignedInProfile(user);
  }
}
async function openAccount() {
  if (signedInUser) { window.location.href = '/profile.html'; return; }
  setAccountMode('login');
  accountBackdrop.hidden = false;
  try { const data = await accountRequest('me'); showAccountView(data.user); }
  catch (error) { showAccountView(null); accountMessage(error.message, true); }
}
document.getElementById('account-open-button').addEventListener('click', openAccount);
document.getElementById('account-view-profile').addEventListener('click', () => { window.location.href = '/profile.html'; });
document.getElementById('account-close').addEventListener('click', () => { accountBackdrop.hidden = true; });
accountBackdrop.addEventListener('click', (event) => { if (event.target === accountBackdrop) accountBackdrop.hidden = true; });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') accountBackdrop.hidden = true; });
document.getElementById('account-mode-toggle').addEventListener('click', () => { setAccountMode(accountMode === 'login' ? 'signup' : 'login'); accountMessage('Accounts are optional. The weekly email digest is opt-in.'); });
accountForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.getElementById('account-submit'); button.disabled = true;
  const submittingSignup = accountMode === 'signup';
  const submittedEmail = document.getElementById('account-email').value.trim().toLowerCase();
  accountMessage(submittingSignup ? 'Creating your account…' : 'Signing in…');
  try {
    const data = await accountRequest(accountMode, { method: 'POST', body: JSON.stringify({ email: submittedEmail, password: document.getElementById('account-password').value, weekly_movie_digest: document.getElementById('signup-digest').checked }) });
    if (data.authenticated && data.user) showAccountView(data.user);
    accountMessage(data.message || 'Done.');
    if (submittingSignup && !data.authenticated) {
      pendingSignupEmail = submittedEmail;
      document.getElementById('account-password').value = '';
      document.getElementById('account-resend-confirmation').hidden = false;
    } else if (data.authenticated) {
      pendingSignupEmail = '';
      document.getElementById('account-resend-confirmation').hidden = true;
    }
  } catch (error) {
    accountMessage(error.message, true);
    if (!submittingSignup && error.message.toLowerCase().includes('not been verified')) {
      pendingSignupEmail = submittedEmail;
      document.getElementById('account-resend-confirmation').hidden = false;
    }
  }
  finally { button.disabled = false; }
});
document.getElementById('account-resend-confirmation').addEventListener('click', async () => {
  const button = document.getElementById('account-resend-confirmation');
  const email = (document.getElementById('account-email').value || pendingSignupEmail).trim().toLowerCase();
  button.disabled = true;
  accountMessage('Requesting a new confirmation email…');
  try {
    const data = await accountRequest('resend-confirmation', { method: 'POST', body: JSON.stringify({ email }) });
    accountMessage(data.message || 'Confirmation resend requested.');
  } catch (error) { accountMessage(error.message, true); }
  finally { button.disabled = false; }
});
document.getElementById('account-save-preferences').addEventListener('click', async () => {
  try {
    const data = await accountRequest('preferences', { method: 'POST', body: JSON.stringify({ weekly_movie_digest: document.getElementById('account-digest').checked }) });
    showAccountView(data.user); accountMessage(data.message || 'Email preferences saved.');
  } catch (error) { accountMessage(error.message, true); }
});
document.getElementById('account-load-admin').addEventListener('click', async () => {
  const button = document.getElementById('account-load-admin'); button.disabled = true;
  const stats = document.getElementById('account-admin-stats'); stats.textContent = 'Loading account totals…';
  try {
    const data = await accountRequest('admin-overview');
    stats.textContent = `${data.accounts} confirmed or pending accounts · ${data.digestOptIns} confirmed weekly digest subscribers`;
  } catch (error) { stats.textContent = error.message; }
  finally { button.disabled = false; }
});
document.getElementById('account-signout').addEventListener('click', async () => {
  try { await accountRequest('logout', { method: 'POST' }); watchlist = []; safeSet('cinevault-watchlist', '[]'); updateSavedCardButtons(); showAccountView(null); setAccountMode('login'); accountMessage('You are signed out.'); }
  catch (error) { accountMessage(error.message, true); }
});
const accountHash = new URLSearchParams(location.hash.replace(/^#/, ''));
if (accountHash.has('access_token') && accountHash.has('refresh_token')) {
  (async () => {
    try {
      const data = await accountRequest('session', { method: 'POST', body: JSON.stringify({ access_token: accountHash.get('access_token'), refresh_token: accountHash.get('refresh_token'), expires_in: accountHash.get('expires_in') }) });
      history.replaceState(null, '', `${location.pathname}${location.search}`);
      accountBackdrop.hidden = false; showAccountView(data.user); accountMessage('Your email is confirmed and you are signed in.');
    } catch (error) { history.replaceState(null, '', `${location.pathname}${location.search}`); accountBackdrop.hidden = false; accountMessage(error.message, true); }
  })();
} else {
  const confirmationParams = new URLSearchParams(`${location.search.replace(/^\?/, '')}&${location.hash.replace(/^#/, '')}`);
  const confirmationError = confirmationParams.get('error_description') || confirmationParams.get('error');
  if (confirmationError) {
    accountBackdrop.hidden = false;
    accountMessage('That verification link could not be used. Request a new verification email and open the latest link.', true);
    history.replaceState(null, '', `${location.pathname}`);
  } else if (new URLSearchParams(location.search).has('account-confirmed')) {
    // Compatibility with old confirmation emails: never claim success based
    // only on the redirect URL. Supabase must return a valid session above.
    accountBackdrop.hidden = false;
    accountMessage('Please sign in to continue. If verification is still needed, request a new email.');
    history.replaceState(null, '', `${location.pathname}`);
  } else if (new URLSearchParams(location.search).has('profile-signin')) {
    accountBackdrop.hidden = false;
    accountMessage('Sign in or create an account to open your profile.');
    history.replaceState(null, '', `${location.pathname}`);
  }
}

async function loadSignedInProfile(user) {
  try {
    // Bring forward titles saved in this browser before member profiles were added.
    if (watchlist.length) await accountRequest('favorites', { method: 'POST', body: JSON.stringify({ items: watchlist }) });
    const data = await accountRequest('profile');
    if (!signedInUser || signedInUser.id !== user.id) return;
    watchlist = Array.isArray(data.favorites) ? data.favorites : [];
    safeSet('cinevault-watchlist', JSON.stringify(watchlist));
    renderAccountShortcut(user, data.profile || {});
    updateSavedCardButtons();
  } catch (error) { console.warn('Could not load CineVault member profile:', error.message); }
}
async function restoreSignedInProfile() {
  try {
    const data = await accountRequest('me');
    if (!data.user) return;
    signedInUser = data.user;
    renderAccountShortcut(signedInUser);
    await loadSignedInProfile(signedInUser);
  } catch {}
}
restoreSignedInProfile();

const backdrop = document.getElementById('modal-backdrop');
const modalVideo = document.getElementById('modal-video');
const trailerModal = backdrop.querySelector('.modal');
const modalWatchlistButton = document.getElementById('modal-watchlist-button');
const modalPlayButton = document.getElementById('modal-play-button');
const modalTrailerButton = document.getElementById('modal-trailer-button');
// Trailer fallbacks for CineVault's built-in catalog. These are official trailer
// uploads embedded with YouTube's player; they play in the detail modal.
const curatedTrailerIds = {
  'dune: part two': 'Way9Dexny3w',
  oppenheimer: 'bK6ldnjE3Y0',
  'inside out 2': 'WDeBHmU3Ets',
  'deadpool & wolverine': '6eK4WuY8Wvc',
  'spider-man: across the spider-verse': 'cqGjhVJWtEg',
  anora: 'p1HxTmV5i7c',
  barbie: 'pBk4NYhWNMM',
  dune: 'n9xhJrPXop4',
  'avengers: endgame': 'TcMBFSGVi1c',
  'the adam project': 'IE8HIsIrq4o',
  'the super mario bros. movie': 'KydqdKKyGEk',
  'the wild robot': 'njPNg0A9VpY',
  'the hobbit: an unexpected journey': '9PSXjr1gbjc',
  'the hobbit: the battle of the five armies': 'iVAgTiBrrDA',
  'harry potter and the sorcerer’s stone': 'VyHV0BRtdxo',
  'harry potter and the sorcerer\'s stone': 'VyHV0BRtdxo',
  'special ops: lioness': 'Y11p6YzdKHw',
  reacher: 'PCbp1FfipPg',
  'rick and morty': 'ySYnTO7leqI',
  futurama: 'Jb2LBG5qa88',
  'solar opposites': '39tinqfGV_I',
  'american dad!': 'apr31MFjg08',
  'the boondocks': 'r6GRGEw7P9I',
  'the simpsons': 'gDM-50fOSsA',
  'family guy': 'drWuVyvrOLU',
  'clone high': 'QxWB3C34Ixk',
  'south park': 'unS1El9GWmw',
  archer: 'WIfnM9ntFc8',
  'big mouth': '0VyRmndForI',
};
function findCuratedTrailer(title) {
  const normalized = (title || '').toLocaleLowerCase().replace(/[’]/g, "'").trim();
  const key = Object.keys(curatedTrailerIds).find((name) => name.replace(/[’]/g, "'") === normalized);
  return key ? { site: 'YouTube', key: curatedTrailerIds[key], type: 'Trailer' } : null;
}
function showTrailer(title, videos = []) {
  const trailer = videos.find((video) => video.type === 'Trailer' && ['YouTube', 'Vimeo'].includes(video.site))
    || videos.find((video) => ['YouTube', 'Vimeo'].includes(video.site))
    || findCuratedTrailer(title);
  const validKey = /^[\w-]{6,}$/.test(trailer?.key || '');
  if (!trailer || !validKey) {
    const fallback = document.createElement('div'); fallback.className = 'no-trailer';
    const message = document.createElement('span'); message.textContent = 'No official trailer is attached to this title yet.';
    const lookup = document.createElement('a'); lookup.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} official trailer`)}`; lookup.target = '_blank'; lookup.rel = 'noopener noreferrer'; lookup.textContent = 'Search YouTube for the trailer ↗';
    fallback.append(message, lookup); modalVideo.replaceChildren(fallback);
    return;
  }
  const url = trailer.site === 'Vimeo'
    ? `https://player.vimeo.com/video/${encodeURIComponent(trailer.key)}?autoplay=1`
    : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.key)}?autoplay=1&rel=0&playsinline=1`;
  const player = document.createElement('iframe');
  player.src = url;
  player.title = `${title} trailer`;
  player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  player.allowFullscreen = true;
  player.referrerPolicy = 'strict-origin-when-cross-origin';
  player.loading = 'eager';
  const expandButton = document.createElement('button');
  expandButton.className = 'video-expand-button';
  expandButton.type = 'button';
  expandButton.textContent = '⛶ Expand';
  expandButton.setAttribute('aria-label', 'Expand trailer to full screen');
  expandButton.setAttribute('aria-expanded', 'false');
  expandButton.title = 'Expand trailer';
  modalVideo.replaceChildren(player, expandButton);
}
function setModalTrailerExpanded(expanded) {
  backdrop.classList.toggle('trailer-expanded', expanded);
  trailerModal.classList.toggle('trailer-expanded', expanded);
  const button = modalVideo.querySelector('.video-expand-button');
  if (button) {
    button.setAttribute('aria-expanded', String(expanded));
    button.setAttribute('aria-label', expanded ? 'Fit trailer to the details dialog' : 'Expand trailer to full screen');
    button.title = expanded ? 'Fit trailer to the details dialog' : 'Expand trailer';
    button.textContent = expanded ? '⛶ Fit' : '⛶ Expand';
  }
}
modalVideo.addEventListener('click', (event) => {
  if (event.target.closest('.video-expand-button')) setModalTrailerExpanded(!trailerModal.classList.contains('trailer-expanded'));
});
function showWatchAvailability(watchProviders = {}, title = '') {
  const panel = document.getElementById('watch-availability');
  const list = document.getElementById('provider-list');
  const streamingLink = document.getElementById('streaming-link');
  const region = watchProviders?.KE;
  const providerTypes = ['flatrate', 'free', 'ads', 'rent', 'buy'];
  const providers = [...new Map(providerTypes.flatMap((type) => region?.[type] || []).map((provider) => [provider.provider_id, provider])).values()];
  list.replaceChildren();
  panel.hidden = !region;
  if (region && providers.length) {
    for (const provider of providers) {
      const chip = document.createElement('span');
      chip.className = 'provider-chip';
      chip.textContent = provider.provider_name;
      list.append(chip);
    }
  } else if (region) {
    const empty = document.createElement('span');
    empty.className = 'provider-empty';
    empty.textContent = 'No Kenya provider listings are available for this title yet.';
    list.append(empty);
  }
  let providerUrl = '';
  try {
    const candidate = new URL(region?.link || '');
    if (candidate.protocol === 'https:' && (candidate.hostname === 'themoviedb.org' || candidate.hostname.endsWith('.themoviedb.org'))) providerUrl = candidate.href;
  } catch {}
  streamingLink.href = providerUrl || `https://www.justwatch.com/ke/search?q=${encodeURIComponent(title)}`;
  streamingLink.textContent = providerUrl ? 'Browse Kenya availability ↗' : 'Search Kenya streaming options ↗';
}
async function openMovie(id) {
  const movie = await getJSON(`${API_BASE}/movie/${id}`);
  currentMovie = movie;
  modalPlayButton.innerHTML = '<i class="fa-solid fa-play"></i> Play Movie';
  document.getElementById('episode-guide').hidden = true;
  document.getElementById('official-stream-link').hidden = true;
  document.getElementById('modal-overview').textContent = movie.overview || 'No description available.';
  showWatchAvailability(movie.watch_providers, movie.title);
  const genres = (movie.genres || []).map((genre) => genre.name).join(', ');
  const metadata = [(movie.release_date || '').slice(0, 4), movie.runtime ? `${movie.runtime} min` : '', genres].filter(Boolean);
  document.getElementById('modal-meta').textContent = metadata.join(' • ');
  const videos = movie.videos?.results || [];
  showTrailer(movie.title, videos);
  updateWatchlistButton();
  backdrop.hidden = false;
}
async function openTitle(id, isSeries) {
  const type = isSeries ? 'tv' : 'movie';
  window.location.href = `title.html?id=${encodeURIComponent(id)}&type=${type}`;
}
async function openSeries(id) {
  const show = await getJSON(`${API_BASE}/tv/${id}`);
  currentMovie = { ...show, title: show.name || show.title, media_type: 'tv' };
  const seasons = (show.seasons || []).filter((season) => Number(season.season_number) > 0);
  modalPlayButton.innerHTML = '<i class="fa-solid fa-play"></i> Play Episode';
  document.getElementById('modal-overview').textContent = show.overview || 'Series details are not available.';
  document.getElementById('modal-meta').textContent = [(show.first_air_date || '').slice(0, 4), show.number_of_seasons ? `${show.number_of_seasons} seasons` : '', (show.genres || []).map((genre) => genre.name).join(', ')].filter(Boolean).join(' • ');
  showWatchAvailability(show.watch_providers, currentMovie.title);
  const officialLink = document.getElementById('official-stream-link');
  const officialUrl = licensedServiceURL(show.official_url || show.homepage);
  officialLink.hidden = !officialUrl;
  if (officialUrl) { officialLink.href = officialUrl; officialLink.textContent = `Open ${show.provider_name || 'official service'} ↗`; }
  document.getElementById('episode-guide').hidden = false;
  const seasonSelect = document.getElementById('season-select');
  seasonSelect.replaceChildren(...seasons.map((season) => { const option = document.createElement('option'); option.value = season.season_number; option.textContent = season.name || `Season ${season.season_number}`; return option; }));
  if (seasons.length) seasonSelect.value = String(Math.max(...seasons.map((season) => Number(season.season_number))));
  seasonSelect.onchange = () => showSeason(id, Number(seasonSelect.value));
  const videos = show.videos?.results || [];
  showTrailer(currentMovie.title, videos);
  updateWatchlistButton();
  backdrop.hidden = false;
  if (seasons.length) await showSeason(id, Number(seasonSelect.value));
  else document.getElementById('episode-list').innerHTML = '<p class="results-state">No season guide is available for this series.</p>';
}
async function showSeason(id, seasonNumber) {
  const list = document.getElementById('episode-list');
  list.innerHTML = '<p class="results-state">Loading episodes…</p>';
  try {
    const season = await getJSON(`${API_BASE}/tv/${id}/season/${seasonNumber}`);
    const episodes = season.episodes || [];
    list.replaceChildren(...episodes.map((episode) => {
      const item = document.createElement('article'); item.className = 'episode-item';
      const still = episode.still_path ? `<img src="${escapeHtml(posterURL(episode.still_path))}" alt="" loading="lazy">` : '';
      const heading = document.createElement('h5'); heading.textContent = `${episode.episode_number}. ${episode.name || 'Episode'}`;
      const description = document.createElement('p'); description.textContent = episode.overview || 'Find licensed viewing options for this episode.';
      const watchLink = document.createElement('a'); watchLink.className = 'episode-watch-link'; watchLink.href = `https://www.justwatch.com/ke/search?q=${encodeURIComponent(`${currentMovie.title} season ${seasonNumber} episode ${episode.episode_number}`)}`; watchLink.target = '_blank'; watchLink.rel = 'noopener noreferrer'; watchLink.textContent = 'Watch options in Kenya ↗';
      item.innerHTML = still; item.append(heading, description, watchLink); return item;
    }));
    if (!episodes.length) list.innerHTML = '<p class="results-state">Episode listings are available when live series data is enabled.</p>';
  } catch { list.innerHTML = '<p class="results-state">Episode guide could not load. Try again.</p>'; }
}
function playFullMovie() {
  if (!currentMovie) return;
  const id = currentMovie.id;
  const isSeries = currentMovie.media_type === 'tv' || !!currentMovie.first_air_date || !!currentMovie.number_of_seasons;
  const seasonSelect = document.getElementById('season-select');
  const season = seasonSelect && seasonSelect.value ? seasonSelect.value : '1';
  const url = isSeries
    ? `https://vidsrc.to/embed/tv/${encodeURIComponent(id)}/${encodeURIComponent(season)}/1`
    : `https://vidsrc.to/embed/movie/${encodeURIComponent(id)}`;
  const player = document.createElement('iframe');
  player.src = url;
  player.title = `${currentMovie.title || currentMovie.name} full movie`;
  player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  player.allowFullscreen = true;
  player.referrerPolicy = 'strict-origin-when-cross-origin';
  player.loading = 'eager';
  const expandButton = document.createElement('button');
  expandButton.className = 'video-expand-button';
  expandButton.type = 'button';
  expandButton.textContent = '⛶ Expand';
  expandButton.setAttribute('aria-label', 'Expand player to full screen');
  expandButton.setAttribute('aria-expanded', 'false');
  modalVideo.replaceChildren(player, expandButton);
}
function replayTrailer() {
  if (!currentMovie) return;
  const videos = currentMovie.videos?.results || [];
  showTrailer(currentMovie.title || currentMovie.name, videos);
}
modalPlayButton.addEventListener('click', playFullMovie);
modalTrailerButton.addEventListener('click', replayTrailer);
function closeModal() { setModalTrailerExpanded(false); backdrop.hidden = true; modalVideo.replaceChildren(); currentMovie = null; }
document.getElementById('modal-close').addEventListener('click', closeModal);
backdrop.addEventListener('click', (event) => { if (event.target === backdrop) closeModal(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !backdrop.hidden) closeModal(); });
function updateWatchlistButton() {
  if (!currentMovie) return;
  const saved = watchlist.some((movie) => movie.id === currentMovie.id && (movie.media_type || 'movie') === (currentMovie.media_type || 'movie'));
  modalWatchlistButton.innerHTML = `<i class="fa-${saved ? 'solid' : 'regular'} fa-bookmark"></i> ${saved ? 'Saved to Watchlist' : 'Add to Watchlist'}`;
}
function toggleWatchlist(movie) {
  const type = movie.media_type || (movie.first_air_date ? 'tv' : 'movie');
  const normalized = { ...movie, media_type: type };
  const saved = watchlist.some((item) => item.id === movie.id && (item.media_type || 'movie') === type);
  watchlist = saved ? watchlist.filter((item) => !(item.id === movie.id && (item.media_type || 'movie') === type)) : [...watchlist, normalized];
  safeSet('cinevault-watchlist', JSON.stringify(watchlist));
  renderWatchlist(); updateWatchlistButton();
  updateSavedCardButtons();
  if (signedInUser) {
    accountRequest('favorite', { method: saved ? 'DELETE' : 'POST', body: JSON.stringify({ item: normalized }) })
      .catch((error) => {
        watchlist = saved ? [...watchlist, normalized] : watchlist.filter((item) => !(item.id === movie.id && (item.media_type || 'movie') === type));
        safeSet('cinevault-watchlist', JSON.stringify(watchlist));
        renderWatchlist(); updateWatchlistButton(); updateSavedCardButtons(); showSiteFeedback(error.message, true);
      });
  }
}
modalWatchlistButton.addEventListener('click', () => { if (currentMovie) toggleWatchlist(currentMovie); });
function updateSavedCardButtons() {
  document.querySelectorAll('.movie-card').forEach((card) => {
    const button = card.querySelector('.card-save');
    if (!button) return;
    const saved = watchlist.some((item) => Number(item.id) === Number(card.dataset.id) && (item.media_type || 'movie') === card.dataset.mediaType);
    button.classList.toggle('saved', saved);
    button.textContent = saved ? '♥' : '♡';
    button.setAttribute('aria-label', `${saved ? 'Remove from' : 'Add to'} watchlist`);
    button.title = `${saved ? 'Remove from' : 'Add to'} watchlist`;
  });
}
function renderWatchlist() {
  const grid = document.getElementById('watchlist-grid');
  const empty = document.getElementById('watchlist-empty');
  if (!grid || !empty) return;
  grid.hidden = watchlist.length === 0; empty.hidden = watchlist.length > 0;
  renderGrid('watchlist-grid', watchlist);
}
document.querySelectorAll('[data-scroll]').forEach((button) => button.addEventListener('click', () => {
  const row = document.getElementById(button.dataset.scroll); if (row) row.scrollBy({ left: row.clientWidth * .8 * (button.classList.contains('previous') ? -1 : 1), behavior: 'smooth' });
}));
document.getElementById('hero-prev').addEventListener('click', () => showHeroMovie(heroIndex - 1));
document.getElementById('hero-next').addEventListener('click', () => showHeroMovie(heroIndex + 1));

(async function init() {
  const [trending, , , , heroMoviesLive] = await Promise.all([loadMovies('trending', 'trending-grid'), loadMovies('popular', 'popular-grid'), loadSeries(), loadGenres(), loadHeroMovies()]);
  renderWatchlist(); buildHero(heroMoviesLive.length ? heroMoviesLive : trending);
  createCollectionShelves(); startTrendingFeed();
  try { const health = await getJSON(`${API_BASE}/health`); if (!health.liveCatalog) { document.getElementById('hero-title').textContent = 'Connect live movie data'; document.getElementById('hero-description').textContent = 'Add a TMDB_API_KEY to .env and restart CineVault to load current movies, search the full catalog, and fetch official trailers. Old movie picks have been removed.'; const banner = document.createElement('p'); banner.className = 'catalog-note'; banner.textContent = 'Live movie data is not configured. Add TMDB_API_KEY to .env and restart CineVault to load new releases and search any movie.'; document.querySelector('.movie-section').prepend(banner); } else startHeroRefresh(); }
  catch {}
})();
