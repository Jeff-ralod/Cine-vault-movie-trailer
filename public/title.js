const API_BASE = window.CV_API_BASE || '/api';
const IMAGE_BASE = 'https://image.tmdb.org/t/p/';
const params = new URLSearchParams(location.search);
const mediaType = params.get('type') === 'tv' ? 'tv' : 'movie';
const titleId = params.get('id');
const root = document.getElementById('title-page');
const trailerBackdrop = document.getElementById('trailer-backdrop');
const trailerFrame = document.getElementById('trailer-frame');
const trailerTitle = document.getElementById('trailer-title');
const trailerDialog = trailerBackdrop.querySelector('.trailer-dialog');
const trailerExpand = document.getElementById('trailer-expand');
const usedEpisodeVideoKeys = new Set();
const episodeVideoCache = new Map();

(async function loadTitleProfileShortcut() {
  const button = document.getElementById('title-profile-button');
  try {
    const session = await getJSON(`${API_BASE}/account/me`);
    if (!session.user) return;
    const data = await getJSON(`${API_BASE}/account/profile`);
    const name = data.profile?.display_name || session.user.email?.split('@')[0] || 'Member';
    const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
    button.href = '/profile.html';
    button.classList.add('has-profile');
    button.setAttribute('aria-label', `Open ${name}'s profile`);
    button.title = 'Open your profile';
    button.innerHTML = `<span class="nav-profile-avatar">${data.profile?.avatar_url ? `<img src="${escapeHtml(data.profile.avatar_url)}" alt="">` : `<span>${escapeHtml(initials)}</span>`}</span>`;
  } catch {}
})();

function escapeHtml(value = '') {
  const node = document.createElement('span'); node.textContent = value;
  return node.innerHTML.replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
function imageUrl(path, size = 'w500') {
  if (!path) return '';
  return path.startsWith('http') ? path : `${IMAGE_BASE}${size}${path}`;
}
async function getJSON(path) {
  const response = await fetch(path, { cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function findVideo(videos = [], excludedKeys = new Set()) {
  const eligible = videos.filter((item) => ['YouTube', 'Vimeo'].includes(item.site) && !excludedKeys.has(item.key));
  return eligible.find((item) => item.type === 'Trailer') || eligible.find((item) => item.type === 'Teaser' || item.type === 'Preview') || eligible[0];
}
function showTrailer(title, video, searchQuery = title, sourceLabel = 'trailer', missingMessage = 'No trailer is listed for this title yet.') {
  trailerTitle.textContent = sourceLabel === 'trailer' ? `${title} trailer` : `${title} · ${sourceLabel}`;
  trailerFrame.replaceChildren();
  if (video?.key && /^[\w-]{6,}$/.test(video.key)) {
    const frame = document.createElement('iframe');
    frame.src = video.site === 'Vimeo'
      ? `https://player.vimeo.com/video/${encodeURIComponent(video.key)}?autoplay=1`
      : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.key)}?autoplay=1&rel=0&playsinline=1`;
    frame.title = trailerTitle.textContent; frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    trailerFrame.append(frame);
  } else {
    const message = document.createElement('p'); message.textContent = missingMessage;
    const link = document.createElement('a'); link.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${searchQuery} trailer preview`)}`;
    link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = searchQuery.includes('episode') ? 'Search YouTube for this episode ↗' : 'Search YouTube for the trailer ↗';
    trailerFrame.append(message, link);
  }
  trailerBackdrop.hidden = false;
}
function setTrailerExpanded(expanded) {
  trailerBackdrop.classList.toggle('trailer-expanded', expanded);
  trailerDialog.classList.toggle('trailer-expanded', expanded);
  trailerExpand.setAttribute('aria-expanded', String(expanded));
  trailerExpand.setAttribute('aria-label', expanded ? 'Fit trailer to the page' : 'Expand trailer to full screen');
  trailerExpand.title = expanded ? 'Fit trailer to the page' : 'Expand trailer';
  trailerExpand.textContent = expanded ? '⛶ Fit' : '⛶ Expand';
}
trailerExpand.addEventListener('click', () => setTrailerExpanded(!trailerDialog.classList.contains('trailer-expanded')));
function closeTrailer() { setTrailerExpanded(false); trailerBackdrop.hidden = true; trailerFrame.replaceChildren(); }
document.getElementById('trailer-close').addEventListener('click', closeTrailer);
trailerBackdrop.addEventListener('click', (event) => { if (event.target === trailerBackdrop) closeTrailer(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeTrailer(); });

const streamBackdrop = document.getElementById('stream-backdrop');
const streamFrame = document.getElementById('stream-frame');
const streamTitle = document.getElementById('stream-title');
const streamDialog = streamBackdrop.querySelector('.stream-dialog');
const streamExpand = document.getElementById('stream-expand');
function playStream() {
  if (!titleId) return;
  streamTitle.textContent = `${root.dataset.title} · ${mediaType === 'tv' ? 'Episode' : 'Full movie'}`;
  streamFrame.replaceChildren();
  const player = document.createElement('iframe');
  player.src = mediaType === 'tv'
    ? `https://vidsrc.to/embed/tv/${encodeURIComponent(titleId)}/1/1`
    : `https://vidsrc.to/embed/movie/${encodeURIComponent(titleId)}`;
  player.title = streamTitle.textContent;
  player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  player.allowFullscreen = true;
  player.referrerPolicy = 'strict-origin-when-cross-origin';
  streamFrame.append(player);
  streamBackdrop.hidden = false;
}
function setStreamExpanded(expanded) {
  streamDialog.classList.toggle('trailer-expanded', expanded);
  streamExpand.setAttribute('aria-expanded', String(expanded));
  streamExpand.setAttribute('aria-label', expanded ? 'Fit player to the page' : 'Expand player to full screen');
  streamExpand.textContent = expanded ? '⛶ Fit' : '⛶ Expand';
}
function closeStream() { setStreamExpanded(false); streamBackdrop.hidden = true; streamFrame.replaceChildren(); }
streamExpand.addEventListener('click', () => setStreamExpanded(!streamDialog.classList.contains('trailer-expanded')));
document.getElementById('stream-close').addEventListener('click', closeStream);
streamBackdrop.addEventListener('click', (event) => { if (event.target === streamBackdrop) closeStream(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !streamBackdrop.hidden) closeStream(); });
function renderCast(cast = []) {
  const section = document.createElement('section'); section.className = 'title-section';
  const heading = document.createElement('div'); heading.className = 'title-section-heading';
  heading.innerHTML = '<p class="section-label">ON SCREEN</p><h2>Cast &amp; characters</h2>';
  section.append(heading);
  if (!cast.length) { const empty = document.createElement('p'); empty.className = 'results-state'; empty.textContent = 'Cast details are not available for this title.'; section.append(empty); return section; }
  const grid = document.createElement('div'); grid.className = 'cast-grid';
  for (const person of cast.slice(0, 24)) {
    const card = document.createElement('article'); card.className = 'cast-card';
    const photo = imageUrl(person.profile_path, 'w185');
    if (photo) { const img = document.createElement('img'); img.src = photo; img.alt = ''; img.loading = 'lazy'; card.append(img); }
    else { const placeholder = document.createElement('div'); placeholder.className = 'cast-placeholder'; placeholder.textContent = (person.name || '?').slice(0, 1); card.append(placeholder); }
    const name = document.createElement('h3'); name.textContent = person.name || 'Unknown performer';
    const role = document.createElement('p'); role.textContent = person.character ? `as ${person.character}` : 'Cast';
    card.append(name, role); grid.append(card);
  }
  section.append(grid); return section;
}

function renderEpisodeList(episodes = [], id, seasonNumber, seriesTrailer) {
  const list = document.createElement('div'); list.className = 'title-episode-list';
  if (!episodes.length) { const empty = document.createElement('p'); empty.className = 'results-state'; empty.textContent = 'No episodes are listed for this season.'; list.append(empty); return list; }
  for (const episode of episodes) {
    const card = document.createElement('article'); card.className = 'title-episode-card';
    const still = imageUrl(episode.still_path, 'w500');
    if (still) { const img = document.createElement('img'); img.src = still; img.alt = ''; img.loading = 'lazy'; card.append(img); }
    const body = document.createElement('div'); body.className = 'title-episode-body';
    const title = document.createElement('h3'); title.textContent = `${episode.episode_number}. ${episode.name || 'Episode'}`;
    const summary = document.createElement('p'); summary.textContent = episode.overview || 'Episode synopsis is not available.';
    const trailer = document.createElement('button'); trailer.type = 'button'; trailer.className = 'primary-button episode-trailer-button'; trailer.textContent = 'Play episode trailer';
    trailer.addEventListener('click', async () => {
      trailer.disabled = true; trailer.textContent = 'Finding trailer…';
      const episodeTitle = `${episode.name || `Episode ${episode.episode_number}`} · ${root.dataset.title}`;
      const query = `${root.dataset.title} season ${seasonNumber} episode ${episode.episode_number} ${episode.name || ''}`.trim();
      const episodeKey = `${id}:${seasonNumber}:${episode.episode_number}`;
      const savedVideo = episodeVideoCache.get(episodeKey);
      if (savedVideo) {
        showTrailer(episodeTitle, savedVideo.video, query, savedVideo.sourceLabel);
        trailer.disabled = false; trailer.textContent = 'Play episode trailer';
        return;
      }
      const excludedKeys = new Set(usedEpisodeVideoKeys);
      if (seriesTrailer?.key) excludedKeys.add(seriesTrailer.key);
      let video = null;
      let sourceLabel = 'Episode trailer';
      let youtubeSearchConfigured = true;
      try {
        const data = await getJSON(`${API_BASE}/tv/${id}/season/${seasonNumber}/episode/${episode.episode_number}/videos`);
        video = findVideo(data.results || [], excludedKeys);
      } catch (error) { console.info('TMDB episode video lookup is unavailable:', error.message); }
      if (!video) {
        try {
          const params = new URLSearchParams({ q: `${query} trailer preview` });
          if (excludedKeys.size) params.set('exclude', [...excludedKeys].join(','));
          const matches = await getJSON(`${API_BASE}/youtube/episode-trailer?${params}`);
          video = findVideo(matches.results || [], excludedKeys);
          if (video) sourceLabel = 'YouTube episode video';
        } catch (searchError) {
          youtubeSearchConfigured = !searchError.message.includes('not configured');
          console.info('Automatic YouTube episode search is unavailable:', searchError.message);
        }
      }
      if (video) {
        usedEpisodeVideoKeys.add(video.key);
        episodeVideoCache.set(episodeKey, { video, sourceLabel });
        showTrailer(episodeTitle, video, query, sourceLabel);
      } else {
        const message = youtubeSearchConfigured
          ? 'CineVault could not match a separate video to this episode. Search YouTube for this episode.'
          : 'Automatic episode-video search is not configured yet. Search YouTube for this episode.';
        showTrailer(episodeTitle, null, query, 'Episode-specific video unavailable', message);
      }
      trailer.disabled = false; trailer.textContent = 'Play episode trailer';
    });
    body.append(title, summary, trailer); card.append(body); list.append(card);
  }
  return list;
}

async function renderEpisodes(show) {
  const section = document.createElement('section'); section.className = 'title-section';
  const heading = document.createElement('div'); heading.className = 'title-section-heading';
  heading.innerHTML = '<p class="section-label">EPISODE GUIDE</p><h2>Episodes &amp; trailers</h2>';
  const controls = document.createElement('div'); controls.className = 'season-controls';
  const select = document.createElement('select'); select.className = 'season-select'; select.setAttribute('aria-label', 'Choose a season');
  const seasons = (show.seasons || []).filter((season) => Number(season.season_number) > 0);
  for (const season of seasons) {
    const option = document.createElement('option'); option.value = season.season_number; option.textContent = season.name || `Season ${season.season_number}`; select.append(option);
  }
  const list = document.createElement('div'); list.className = 'title-episode-list';
  if (!seasons.length) { list.textContent = 'No season information is available for this series.'; }
  else {
    select.value = String(Math.max(...seasons.map((season) => Number(season.season_number))));
    const loadSeason = async () => {
      const seasonNumber = Number(select.value); list.replaceChildren(Object.assign(document.createElement('p'), { className: 'results-state', textContent: 'Loading episodes…' }));
      try { const season = await getJSON(`${API_BASE}/tv/${show.id}/season/${seasonNumber}`); const rendered = renderEpisodeList(season.episodes || [], show.id, seasonNumber, findVideo(show.videos?.results || [])); list.replaceChildren(...rendered.childNodes); }
      catch { list.replaceChildren(Object.assign(document.createElement('p'), { className: 'results-state', textContent: 'Episodes could not load. Please try again.' })); }
    };
    select.addEventListener('change', loadSeason);
    controls.append(select);
    heading.append(controls);
    section.append(heading, list);
    await loadSeason();
    return section;
  }
  section.append(heading, list); return section;
}

function renderAvailability(providers = {}, name = '') {
  const section = document.createElement('section'); section.className = 'title-section availability-section';
  const h = document.createElement('h2'); h.textContent = 'Where to watch in Kenya'; section.append(h);
  const region = providers.KE;
  const services = [...new Map(['flatrate', 'free', 'ads', 'rent', 'buy'].flatMap((type) => region?.[type] || []).map((item) => [item.provider_id, item])).values()];
  const info = document.createElement('p'); info.textContent = services.length ? services.map((item) => item.provider_name).join(' · ') : 'Availability has not been listed for this title yet.'; section.append(info);
  const link = document.createElement('a'); link.className = 'secondary-button'; link.href = `https://www.justwatch.com/ke/search?q=${encodeURIComponent(name)}`; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Check streaming options ↗'; section.append(link);
  return section;
}

function renderTitle(data) {
  const name = data.title || data.name || 'Untitled'; root.dataset.title = name;
  document.title = `${name} | CineVault`;
  document.getElementById('title-back-link').href = mediaType === 'tv' ? '/index.html#series' : '/index.html#popular';
  const backdrop = imageUrl(data.backdrop_path, 'w1280');
  const banner = document.createElement('section'); banner.className = 'title-banner';
  if (backdrop) banner.style.setProperty('--title-backdrop', `url("${backdrop}")`);
  const posterWrap = document.createElement('div'); posterWrap.className = 'title-poster-wrap';
  const poster = imageUrl(data.poster_path, 'w500');
  if (poster) { const img = document.createElement('img'); img.src = poster; img.alt = `${name} poster`; img.fetchPriority = 'high'; posterWrap.append(img); }
  const copy = document.createElement('div'); copy.className = 'title-banner-copy';
  const tag = document.createElement('p'); tag.className = 'section-label'; tag.textContent = mediaType === 'tv' ? 'SERIES' : 'MOVIE';
  const h = document.createElement('h1'); h.textContent = name;
  const meta = document.createElement('p'); meta.className = 'title-meta';
  const year = (data.release_date || data.first_air_date || '').slice(0, 4);
  const extra = mediaType === 'tv' ? `${data.number_of_seasons || 0} seasons` : (data.runtime ? `${data.runtime} min` : '');
  meta.textContent = [year, extra, data.vote_average ? `★ ${Number(data.vote_average).toFixed(1)}` : ''].filter(Boolean).join(' · ');
  const overview = document.createElement('p'); overview.className = 'title-overview'; overview.textContent = data.overview || 'Synopsis is not available yet.';
  const actions = document.createElement('div'); actions.className = 'title-actions';
  const trailerButton = document.createElement('button'); trailerButton.type = 'button'; trailerButton.className = 'primary-button'; trailerButton.textContent = mediaType === 'tv' ? 'Play series trailer' : 'Play movie trailer';
  trailerButton.addEventListener('click', () => showTrailer(name, findVideo(data.videos?.results || [])));
  const playButton = document.createElement('button'); playButton.type = 'button'; playButton.className = 'primary-button'; playButton.textContent = mediaType === 'tv' ? 'Play episode' : 'Play movie';
  playButton.addEventListener('click', playStream);
  actions.append(playButton, trailerButton);
  copy.append(tag, h, meta, overview, actions); banner.append(posterWrap, copy);
  root.replaceChildren(banner, renderCast(data.credits?.cast || []));
  if (mediaType === 'tv') renderEpisodes(data).then((section) => root.append(section));
  else root.append(renderAvailability(data.watch_providers || {}, name));
}

async function init() {
  if (!/^\d+$/.test(titleId || '')) { root.innerHTML = '<p class="results-state">A valid title ID is required.</p>'; return; }
  try { renderTitle(await getJSON(`${API_BASE}/${mediaType === 'tv' ? 'tv' : 'movie'}/${titleId}`)); }
  catch (error) { root.innerHTML = `<p class="results-state">${escapeHtml(error.message || 'Title details could not load.')}</p>`; }
}
init();
