// CineVault runs on Node alone; a TMDB key enables live catalog data.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const crypto = require('node:crypto');

try { fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach((line) => { const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i); if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, ''); }); } catch {}

const PORT = Number(process.env.PORT || 3000);
const KEY = process.env.TMDB_API_KEY;
const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY || '';
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');
const ROOT = path.join(__dirname, 'public');
const TVMAZE_BASE = 'https://api.tvmaze.com';
const HERO_CACHE_MS = 15 * 60 * 1000;
let heroCache = { expires: 0, results: null };
const youtubeEpisodeCache = new Map();
const comingSoonFrom = new Date().toISOString().slice(0, 10);
const comingSoonUntilDate = new Date();
comingSoonUntilDate.setMonth(comingSoonUntilDate.getMonth() + 12);
const comingSoonUntil = comingSoonUntilDate.toISOString().slice(0, 10);
const image = (file) => `/images/${file}`;
const movies = [
  { id: 693134, title: 'Dune: Part Two', release_date: '2024-02-27', vote_average: 8.2, poster_path: '/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg', backdrop_path: '/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg', genre_ids: [878, 12], overview: 'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.' },
  { id: 872585, title: 'Oppenheimer', release_date: '2023-07-19', vote_average: 8.1, poster_path: '/ptpr0kGAckfQkJeJIt8st5dglvd.jpg', backdrop_path: '/fm6KqXpk3M2HVveHwCrBSSBaO0V.jpg', genre_ids: [18, 36], overview: 'The story of J. Robert Oppenheimer and his role in the development of the atomic bomb.' },
  { id: 1022789, title: 'Inside Out 2', release_date: '2024-06-11', vote_average: 7.6, poster_path: '/vpnVM9B6NMmQpWeZvzLvDESb2QY.jpg', backdrop_path: '/stKGOm8UyhuLPR9sZLjs5AkmncA.jpg', genre_ids: [16, 10751], overview: 'A new set of emotions arrives as Riley enters her teenage years.' },
  { id: 533535, title: 'Deadpool & Wolverine', release_date: '2024-07-24', vote_average: 7.6, poster_path: '/8cdWjvZQUExUUTzyp4t6EDMubfO.jpg', backdrop_path: '/yDHYTfA3R0jFYba16jBB1ef8oIt.jpg', genre_ids: [28, 35], overview: 'Deadpool changes the history of the MCU with help from Wolverine.' },
  { id: 569094, title: 'Spider-Man: Across the Spider-Verse', release_date: '2023-05-31', vote_average: 8.4, poster_path: '/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg', backdrop_path: '/4HodYYKEIsGOdinkGi2Ucz6X9i0.jpg', genre_ids: [16, 28], overview: 'Miles Morales travels across the multiverse and meets a team of Spider-People.' },
  { id: 1064213, title: 'Anora', release_date: '2024-10-14', vote_average: 7.1, poster_path: '/7MrgIUeq0DD2iF7GR6wqJfYZNeC.jpg', backdrop_path: '/oHPoF0Gzu8xwK4CtdXDaWdCuZxZ.jpg', genre_ids: [18, 35], overview: 'A young Brooklyn dancer gets a chance at a fairy tale when she marries the son of a Russian oligarch.' },
  { id: 346698, title: 'Barbie', release_date: '2023-07-19', vote_average: 7.0, poster_path: '/iuFNMS8U5cb6xfzi51Dbkovj7vM.jpg', backdrop_path: '/nHf61UzkfFno5X1ofIhugCPus2R.jpg', genre_ids: [35, 12], overview: 'Barbie and Ken leave their perfect world and discover the joys and challenges of the real world.' },
  { id: 438631, title: 'Dune', release_date: '2021-09-15', vote_average: 7.8, poster_path: '/d5NXSklXo0qyIYkgV94XAgMIckC.jpg', backdrop_path: '/jYEW5xZkZk2WTrdbMGAPFuBvBne.jpg', genre_ids: [878, 12], overview: 'A gifted young man travels to the most dangerous planet in the universe to secure his family’s future.' },
  { id: 299534, title: 'Avengers: Endgame', release_date: '2019-04-24', vote_average: 8.3, poster_path: '/or06FN3Dka5tukK1e9sl16pB3iy.jpg', backdrop_path: '/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg', genre_ids: [28, 12], overview: 'The Avengers assemble once more to reverse the damage caused by Thanos.' },
  { id: 1064028, title: 'The Wild Robot', release_date: '2024-09-12', vote_average: 8.3, poster_path: '/wTnV3PCVW5O92JMrFvvrRcV39RU.jpg', backdrop_path: '/2w4xG178RpB4MDAIfTkqAuSJzec.jpg', genre_ids: [16, 10751, 878], overview: 'A shipwrecked robot learns to survive on a remote island and forms an unexpected bond with its animal inhabitants.' },
  { id: 615656, title: 'The Adam Project', release_date: '2022-03-11', vote_average: 7.0, poster_path: '/wFjboE0aFZNbVOF05fzrka9Fqyx.jpg', backdrop_path: '/ewUqXnwiRLhgmGhuksOdLgh49Ch.jpg', genre_ids: [12, 878], overview: 'A time-travelling pilot teams up with his younger self and his late father to come to terms with the past.' },
  { id: 502356, title: 'The Super Mario Bros. Movie', release_date: '2023-04-05', vote_average: 7.6, poster_path: '/qNBAXBIQlnOThrVvA6mA2B5ggV6.jpg', backdrop_path: '/2klQ1z1fcHGgQPevbEQDK1n8p2b.jpg', genre_ids: [16, 10751], overview: 'Mario and Luigi are transported to a magical new world and set out on an adventure.' },
];
const genres = [{ id: 28, name: 'Action' }, { id: 12, name: 'Adventure' }, { id: 16, name: 'Animation' }, { id: 35, name: 'Comedy' }, { id: 80, name: 'Crime' }, { id: 99, name: 'Documentary' }, { id: 18, name: 'Drama' }, { id: 10751, name: 'Family' }, { id: 14, name: 'Fantasy' }, { id: 36, name: 'History' }, { id: 27, name: 'Horror' }, { id: 9648, name: 'Mystery' }, { id: 10749, name: 'Romance' }, { id: 878, name: 'Science Fiction' }, { id: 53, name: 'Thriller' }];
const tvCollectionSearches = {
  'adult-animation': ['Rick and Morty', 'BoJack Horseman', 'Family Guy'],
  'teen-romance': ['Heartstopper', 'Never Have I Ever', 'XO, Kitty'],
  'superhero-series': ['The Boys', 'Invincible', 'The Flash'],
  'bet-plus': ['Sistas', 'The Oval', "Tyler Perry's Ruthless"],
  'teen-fantasy': ['Wednesday', 'The Vampire Diaries', 'Shadow and Bone'],
  'anime-dubbed': ['Demon Slayer: Kimetsu no Yaiba', 'My Hero Academia', 'One Piece'],
  'c-drama': ['The Untamed', 'Hidden Love', 'Love Between Fairy and Devil'],
  'black-shows': ['The Chi', 'Snowfall', 'Atlanta', 'Bel-Air'],
  'most-trending': ['The White Lotus', 'Shogun', 'The Pitt', 'Wednesday', 'Squid Game', 'The Bear', 'The Studio', 'Slow Horses', 'Yellowstone', 'Bridgerton', 'Andor', 'Paradise'],
};
// Offline shelf picks keep every category useful before a TMDB key is configured.
// These are discovery cards; their detail view links to licensed viewing options.
const shelfTitles = {
  'adult-animation': ['South Park', 'The Simpsons', 'Futurama', 'Archer', 'American Dad!', 'The Boondocks', 'Daria', 'Solar Opposites', 'Big Mouth', 'Clone High'],
  'epic-fantasy': ['The Lord of the Rings: The Fellowship of the Ring', 'The Lord of the Rings: The Two Towers', 'The Lord of the Rings: The Return of the King', 'The Hobbit: An Unexpected Journey', 'The Hobbit: The Desolation of Smaug', 'The Hobbit: The Battle of the Five Armies', 'Harry Potter and the Sorcerer’s Stone', 'Harry Potter and the Goblet of Fire', 'The Chronicles of Narnia: The Lion, the Witch and the Wardrobe', 'Stardust'],
  'teen-romance': ['10 Things I Hate About You', 'A Walk to Remember', 'The Fault in Our Stars', 'To All the Boys I’ve Loved Before', 'The Kissing Booth', 'Five Feet Apart', 'Love, Simon', 'The Last Song', 'Everything, Everything', 'The Perfect Date'],
  'superhero-series': ['Smallville', 'Arrow', 'The Flash', 'Supergirl', 'Daredevil', 'Jessica Jones', 'Agents of S.H.I.E.L.D.', 'Gotham', 'Legends of Tomorrow', 'Luke Cage'],
  'bet-plus': ['The Family Business', 'Sistas', 'The Oval', 'Ruthless', 'All the Queen’s Men', 'Tyler Perry’s House of Payne', 'The Haves and the Have Nots', 'For Better or Worse', 'The Paynes', 'Zatima'],
  nollywood: ['The Wedding Party', 'The Wedding Party 2', 'Lionheart', 'The Figurine', 'October 1', 'The CEO', 'King of Boys', 'The Milkmaid', 'A Sunday Affair', 'Merry Men'],
  kdrama: ['Train to Busan', 'Parasite', 'The Handmaiden', 'Along with the Gods: The Two Worlds', 'Extreme Job', 'The Wailing', 'Oldboy', 'Decision to Leave', 'The Witch: Part 1. The Subversion', 'Midnight Runners'],
  'action-thrillers': ['Mad Max: Fury Road', 'The Dark Knight', 'The Bourne Identity', 'The Raid', 'Die Hard', 'Heat', 'John Wick', 'Mission: Impossible – Fallout', 'Sicario', 'Edge of Tomorrow'],
  gangster: ['The Godfather', 'The Godfather Part II', 'Goodfellas', 'Scarface', 'Casino', 'The Departed', 'Once Upon a Time in America', 'Donnie Brasco', 'City of God', 'A Bronx Tale'],
  'teen-fantasy': ['Harry Potter and the Prisoner of Azkaban', 'The Hunger Games', 'The Maze Runner', 'Twilight', 'Beautiful Creatures', 'Percy Jackson & the Olympians: The Lightning Thief', 'The Golden Compass', 'The Mortal Instruments: City of Bones', 'Miss Peregrine’s Home for Peculiar Children', 'The Craft'],
  'coming-soon': ['The Princess Bride', 'The NeverEnding Story', 'The Dark Crystal', 'Labyrinth', 'Willow', 'Legend', 'The Secret of NIMH', 'The Black Cauldron', 'The Pagemaster', 'The Adventures of Baron Munchausen'],
  'anime-dubbed': ['Spirited Away', 'My Neighbor Totoro', 'Princess Mononoke', 'Howl’s Moving Castle', 'Akira', 'Your Name', 'Ghost in the Shell', 'Kiki’s Delivery Service', 'Nausicaä of the Valley of the Wind', 'Weathering with You'],
  horror: ['The Shining', 'Get Out', 'The Exorcist', 'A Nightmare on Elm Street', 'The Thing', 'Hereditary', 'Halloween', 'The Texas Chain Saw Massacre', 'Scream', 'The Conjuring'],
  'c-drama': ['The Wandering Earth', 'Crouching Tiger, Hidden Dragon', 'Hero', 'House of Flying Daggers', 'Shadow', 'The Grandmaster', 'Red Cliff', 'Farewell My Concubine', 'The Great Wall', 'The Banquet'],
  'black-shows': ['The Wire', 'Insecure', 'Atlanta', 'Snowfall', 'The Fresh Prince of Bel-Air', 'Living Single', 'The Boondocks', 'Queen Sugar', 'Empire', 'Black-ish'],
};
const shelfGenre = { 'adult-animation': 16, 'epic-fantasy': 14, 'teen-romance': 10749, 'superhero-series': 28, 'bet-plus': 18, nollywood: 18, kdrama: 18, 'action-thrillers': 28, gangster: 80, 'teen-fantasy': 14, 'coming-soon': 14, 'anime-dubbed': 16, horror: 27, 'c-drama': 18, 'black-shows': 18 };
const tvShelfSlugs = new Set(['adult-animation', 'superhero-series', 'bet-plus', 'c-drama', 'black-shows']);
const shelfFallbacks = Object.fromEntries(Object.entries(shelfTitles).map(([slug, titles]) => [slug, titles.map((title, index) => ({ id: 9000000 + Object.keys(shelfTitles).indexOf(slug) * 20 + index, title, media_type: tvShelfSlugs.has(slug) ? 'tv' : 'movie', release_date: '', first_air_date: '', vote_average: 0, poster_path: null, backdrop_path: null, genre_ids: [shelfGenre[slug]], overview: `${title} is a curated pick for CineVault’s ${slug.replaceAll('-', ' ')} shelf. Select “Find where to watch” to see licensed viewing options.` }))]));
for (const item of Object.values(shelfFallbacks).flat()) movies.push(item);
const wikiCache = new Map();
async function enrichShelfItem(item) {
  if (!wikiCache.has(item.title)) {
    const request = fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(item.title.replaceAll(' ', '_'))}`, { headers: { 'User-Agent': 'CineVault/1.0 (movie discovery site)' }, signal: AbortSignal.timeout(5000) })
      .then(async (response) => { if (!response.ok) throw new Error(`Wikipedia returned ${response.status}`); return response.json(); })
      .then(async (page) => {
        if (page.thumbnail?.source && page.extract) return { poster_path: page.thumbnail.source, overview: page.extract };
        const searchUrl = new URL('https://en.wikipedia.org/w/api.php');
        searchUrl.search = new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: `${item.title} film`, gsrlimit: '1', prop: 'pageimages|extracts', piprop: 'thumbnail', pithumbsize: '500', exintro: '1', explaintext: '1', format: 'json' });
        const searchResponse = await fetch(searchUrl, { headers: { 'User-Agent': 'CineVault/1.0 (movie discovery site)' }, signal: AbortSignal.timeout(5000) });
        if (!searchResponse.ok) throw new Error('Wikipedia search unavailable');
        const search = await searchResponse.json();
        const result = Object.values(search.query?.pages || {})[0];
        return { poster_path: page.thumbnail?.source || result?.thumbnail?.source || null, overview: page.extract || result?.extract || item.overview };
      })
      .catch(() => ({ poster_path: null, overview: item.overview }));
    wikiCache.set(item.title, request);
  }
  return { ...item, ...await wikiCache.get(item.title) };
}
let tvmazeQueue = Promise.resolve();
function queuedTVmaze(endpoint) {
  const request = tvmazeQueue.then(() => new Promise((resolve) => setTimeout(resolve, 550))).then(() => tvmaze(endpoint));
  tvmazeQueue = request.then(() => undefined, () => undefined);
  return request;
}
const tvCollectionCache = new Map();
async function tvmazeCollection(slug) {
  if (tvCollectionCache.has(slug)) return tvCollectionCache.get(slug);
  const queries = tvCollectionSearches[slug];
  if (!queries) return [];
  const matches = await Promise.allSettled(queries.map((query) => queuedTVmaze(`/search/shows?q=${encodeURIComponent(query)}`)));
  const result = [];
  for (const match of matches) {
    if (match.status !== 'fulfilled' || !match.value.length) continue;
    const show = match.value[0].show;
    if (result.some((entry) => entry.id === show.id)) continue;
    result.push({ ...normalizeTVmaze(show), media_type: 'tv' });
  }
  tvCollectionCache.set(slug, result);
  return result;
}
const collectionEndpoints = {
  'adult-animation': '/discover/tv?with_genres=16&sort_by=popularity.desc',
  'epic-fantasy': '/discover/movie?with_genres=12|14&sort_by=popularity.desc',
  'teen-romance': '/discover/movie?with_genres=10749&sort_by=popularity.desc',
  'superhero-series': '/discover/tv?with_genres=10759,10765&sort_by=popularity.desc',
  'bet-plus': '/discover/tv?with_networks=24&sort_by=popularity.desc',
  nollywood: '/discover/movie?with_origin_country=NG&sort_by=popularity.desc',
  kdrama: '/discover/movie?with_original_language=ko&sort_by=popularity.desc',
  'action-thrillers': '/discover/movie?with_genres=28|53&sort_by=popularity.desc',
  gangster: '/discover/movie?with_genres=80&sort_by=popularity.desc',
  'teen-fantasy': '/discover/movie?with_genres=14&sort_by=popularity.desc',
  'coming-soon': `/discover/movie?sort_by=primary_release_date.asc&primary_release_date.gte=${comingSoonFrom}&primary_release_date.lte=${comingSoonUntil}`,
  'anime-dubbed': '/discover/movie?with_genres=16&with_original_language=ja&sort_by=popularity.desc',
  horror: '/discover/movie?with_genres=27&sort_by=popularity.desc',
  'c-drama': '/discover/tv?with_original_language=zh&sort_by=popularity.desc',
  'black-shows': '/discover/tv?with_genres=18,80,10759&sort_by=popularity.desc',
};
const shows = [
  { id: 114779, tvmaze_id: 50415, name: 'Special Ops: Lioness', title: 'Special Ops: Lioness', original_name: 'Lioness', first_air_date: '2023-07-23', vote_average: 8.1, poster_path: null, backdrop_path: null, genre_ids: [18, 10759], overview: 'A CIA operative joins the Lioness program, working undercover alongside Joe to help bring down a terrorist network.', official_url: 'https://www.paramountplus.com/shows/lioness/', provider_name: 'Paramount+' },
  { id: 94997, name: 'House of the Dragon', title: 'House of the Dragon', first_air_date: '2022-08-21', vote_average: 8.4, poster_path: '/7QMsOTMUswlwxJP0rTTZfmz2tX2.jpg', backdrop_path: null, genre_ids: [18, 10765], overview: 'The story of House Targaryen, set nearly 200 years before the events of Game of Thrones.' },
  { id: 100088, name: 'The Last of Us', title: 'The Last of Us', first_air_date: '2023-01-15', vote_average: 8.6, poster_path: '/uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg', backdrop_path: null, genre_ids: [18, 10765], overview: 'A hardened survivor escorts a teenager across a dangerous, changed America.' },
  { id: 108978, name: 'Reacher', title: 'Reacher', first_air_date: '2022-02-03', vote_average: 8.1, poster_path: '/jFuH0md41x5mB4qj5344mSmtHrO.jpg', backdrop_path: null, genre_ids: [10759, 80], overview: 'A former military investigator gets drawn into dangerous mysteries across America.' },
  { id: 95396, name: 'Severance', title: 'Severance', first_air_date: '2022-02-18', vote_average: 8.4, poster_path: '/lFf6LLrQjYldcZItzOkGmMMigP7.jpg', backdrop_path: null, genre_ids: [18, 9648, 10765], overview: 'Employees undergo a procedure that separates their work memories from their personal lives.' },
  { id: 93740, name: 'Silo', title: 'Silo', first_air_date: '2023-05-04', vote_average: 8.2, poster_path: '/zBx1X06G1OlndbXTCZI13FECNz2.jpg', backdrop_path: null, genre_ids: [18, 10765], overview: 'In a ruined and toxic future, thousands live in a silo deep underground.' },
];
const lionessSeasons = {
  1: ['Sacrificial Soldiers', 'The Beating', 'Bruise Like a Fist', 'The Choice of Failure', 'Truth Is the Shrewdest Lie', 'The Lie Is the Truth', 'Wish the Fight Away', 'Gone Is the Illusion of Order'],
  2: ['Beware the Old Soldier', 'I Love My Country', 'Along Came a Spider', 'Five Hundred Children', 'Shatter the Moon', '2381', 'The Devil Has Aces', 'The Compass Points Home'],
  3: ['The Spider and the Fly', 'No Sorrow Like the Survivor', 'The Bear Is Infected', 'Murder Hornets', 'The Idiot Army', 'Sugar Land', 'Kiss the Girls', 'The Unravelling'],
};

function send(res, status, data, type = 'application/json; charset=utf-8', headers = {}) { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers }); res.end(type.startsWith('application/json') ? JSON.stringify(data) : data); }
async function readJsonBody(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 1_500_000) throw Object.assign(new Error('Request is too large.'), { status: 413 }); }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}
function requestCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((item) => item.trim().split(/=(.*)/s).slice(0, 2)).filter(([name, value]) => name && value).map(([name, value]) => [name, decodeURIComponent(value)]));
}
function cookieHeaders(req, session, clear = false) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || req.socket?.encrypted;
  const attrs = `Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
  if (clear) return { 'Set-Cookie': [`cinevault_access=; ${attrs}; Max-Age=0`, `cinevault_refresh=; ${attrs}; Max-Age=0`] };
  const accessMaxAge = Math.max(300, Number(session.expires_in) || 3600);
  return { 'Set-Cookie': [`cinevault_access=${encodeURIComponent(session.access_token)}; ${attrs}; Max-Age=${accessMaxAge}`, `cinevault_refresh=${encodeURIComponent(session.refresh_token)}; ${attrs}; Max-Age=2592000`] };
}
function accountRequestOrigin(req) {
  const forwardedProtocol = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const protocol = forwardedProtocol === 'https' || req.socket?.encrypted ? 'https' : 'http';
  try { return new URL(`${protocol}://${req.headers.host}`).origin; }
  catch { return SITE_URL || `http://localhost:${PORT}`; }
}
async function supabaseRequest(endpoint, { method = 'GET', body, token, admin = false, headers: extraHeaders = {} } = {}) {
  const apiKey = admin ? SUPABASE_SERVICE_ROLE_KEY : SUPABASE_ANON_KEY;
  const headers = { apikey: apiKey, 'Content-Type': 'application/json', ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (admin && !SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_secret_')) headers.Authorization = `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`;
  const response = await fetch(`${SUPABASE_URL}${endpoint}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(12000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.msg || data.message || data.error_description || data.error || `Authentication service returned ${response.status}.`), { status: response.status, code: data.code || data.error_code });
  return data;
}
function accountSetupMissing() { return !SUPABASE_URL || !SUPABASE_ANON_KEY; }
function publicAccount(user) {
  return { id: user.id, email: user.email, weekly_movie_digest: Boolean(user.user_metadata?.weekly_movie_digest), role: ADMIN_EMAIL && user.email_confirmed_at && user.email?.toLowerCase() === ADMIN_EMAIL ? 'admin' : 'member' };
}
function favoriteRow(userId, item) {
  const id = Number(item?.id ?? item?.tmdb_id);
  const mediaType = String(item?.media_type || 'movie');
  const title = String(item?.title || item?.name || '').trim().slice(0, 200);
  const poster = String(item?.poster_path || '').trim().slice(0, 500);
  const posterPath = poster.startsWith('/') || /^https:\/\//i.test(poster) ? poster : '';
  const date = String(item?.release_date || item?.first_air_date || '').slice(0, 20);
  const rating = Number(item?.vote_average);
  if (!Number.isSafeInteger(id) || id < 1 || !['movie', 'tv'].includes(mediaType) || !title) return null;
  return { user_id: userId, tmdb_id: id, media_type: mediaType, title, poster_path: posterPath, vote_average: Number.isFinite(rating) ? rating : null, release_date: date };
}
function favoriteMovie(row) {
  const item = { id: Number(row.tmdb_id), media_type: row.media_type, title: row.title, poster_path: row.poster_path || '', vote_average: Number(row.vote_average) || 0, added_at: row.added_at };
  if (row.media_type === 'tv') item.first_air_date = row.release_date || '';
  else item.release_date = row.release_date || '';
  return item;
}
async function upsertMemberProfile(userId, updates, token) {
  const rows = await supabaseRequest(`/rest/v1/member_profiles?user_id=eq.${encodeURIComponent(userId)}&select=display_name,avatar_url`, { token });
  const existing = rows[0] || { display_name: '', avatar_url: '' };
  const result = await supabaseRequest('/rest/v1/member_profiles?on_conflict=user_id', {
    method: 'POST', token,
    body: { user_id: userId, ...existing, ...updates },
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' }
  });
  return result[0] || { ...existing, ...updates };
}
async function currentAccount(req, res) {
  const cookies = requestCookies(req);
  if (!cookies.cinevault_access || accountSetupMissing()) return null;
  res.__accountAccessToken = cookies.cinevault_access;
  try { return await supabaseRequest('/auth/v1/user', { token: cookies.cinevault_access }); }
  catch (error) {
    if (error.status !== 401 || !cookies.cinevault_refresh) return null;
    try {
      const session = await supabaseRequest('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: cookies.cinevault_refresh } });
      res.__authCookieHeaders = cookieHeaders(req, session);
      res.__accountAccessToken = session.access_token;
      return session.user;
    } catch { res.__authCookieHeaders = cookieHeaders(req, null, true); return null; }
  }
}
async function handleAccountRoute(req, res, url) {
  const route = url.pathname.slice('/api/account/'.length);
  const method = req.method || 'GET';
  if (route === 'unsubscribe' && ['GET', 'POST'].includes(method)) {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !process.env.DIGEST_UNSUBSCRIBE_SECRET) return send(res, 503, 'Unsubscribe is temporarily unavailable.', 'text/plain; charset=utf-8');
    const id = url.searchParams.get('id') || '';
    const token = url.searchParams.get('token') || '';
    const expected = crypto.createHmac('sha256', process.env.DIGEST_UNSUBSCRIBE_SECRET).update(id).digest('hex');
    const valid = /^[-\w]{10,80}$/.test(id) && /^[a-f0-9]{64}$/.test(token) && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
    if (!valid) return send(res, 400, 'This unsubscribe link is invalid or expired.', 'text/plain; charset=utf-8');
    try {
      const record = await supabaseRequest(`/auth/v1/admin/users/${encodeURIComponent(id)}`, { admin: true });
      const user = record.user || record;
      await supabaseRequest(`/auth/v1/admin/users/${encodeURIComponent(id)}`, { method: 'PUT', admin: true, body: { user_metadata: { ...(user.user_metadata || {}), weekly_movie_digest: false } } });
      if (method === 'POST') return send(res, 200, 'Unsubscribed.', 'text/plain; charset=utf-8');
      return send(res, 200, '<!doctype html><html lang="en"><meta charset="utf-8"><title>Email updates stopped</title><body style="font:16px system-ui;background:#09090d;color:#eee;max-width:640px;margin:15vh auto;padding:24px"><h1>You are unsubscribed</h1><p>CineVault weekly movie emails will no longer be sent to this address.</p><a style="color:#aeb9ff" href="/">Return to CineVault</a></body></html>', 'text/html; charset=utf-8');
    } catch (error) { console.warn('CineVault unsubscribe update failed:', error.message); return send(res, 500, 'We could not update your email preference. Please try again.', 'text/plain; charset=utf-8'); }
  }
  if (accountSetupMissing()) return send(res, 503, { error: 'Sign-in is temporarily unavailable. Please try again later.' });
  const origin = req.headers.origin;
  if (origin && ['signup', 'login', 'logout', 'preferences', 'session', 'resend-confirmation', 'profile', 'favorites', 'favorite', 'avatar'].includes(route)) {
    try {
      const allowedOrigins = new Set([accountRequestOrigin(req)]);
      if (SITE_URL) allowedOrigins.add(new URL(SITE_URL).origin);
      if (!allowedOrigins.has(new URL(origin).origin)) return send(res, 403, { error: 'This request did not come from CineVault.' });
    }
    catch { return send(res, 403, { error: 'This request did not come from CineVault.' }); }
  }
  try {
    if (route === 'admin-overview' && method === 'GET') {
      if (!SUPABASE_SERVICE_ROLE_KEY) return send(res, 503, { error: 'Admin reporting is not configured on this server.' });
      const user = await currentAccount(req, res);
      if (!user || publicAccount(user).role !== 'admin') return send(res, 403, { error: 'Owner access is required.' }, 'application/json; charset=utf-8', res.__authCookieHeaders || {});
      let accounts = 0; let digestOptIns = 0;
      for (let page = 1; page <= 20; page += 1) {
        const data = await supabaseRequest(`/auth/v1/admin/users?page=${page}&per_page=100`, { admin: true });
        const users = data.users || [];
        accounts += users.length;
        digestOptIns += users.filter((entry) => entry.email_confirmed_at && entry.user_metadata?.weekly_movie_digest === true).length;
        if (users.length < 100) break;
      }
      return send(res, 200, { accounts, digestOptIns }, 'application/json; charset=utf-8', res.__authCookieHeaders || {});
    }
    if (route === 'signup' && method === 'POST') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'Enter a valid email address.' });
      if (password.length < 8 || password.length > 128) return send(res, 400, { error: 'Use a password between 8 and 128 characters.' });
      // Do not include a success flag here: Supabase also redirects here when
      // a confirmation token is invalid, expired, or already consumed.
      const redirect = encodeURIComponent(`${accountRequestOrigin(req)}/index.html`);
      const result = await supabaseRequest(`/auth/v1/signup?redirect_to=${redirect}`, { method: 'POST', body: { email, password, data: { weekly_movie_digest: body.weekly_movie_digest === true } } });
      const headers = result.access_token && result.refresh_token ? cookieHeaders(req, result) : {};
      const user = result.user ? publicAccount(result.user) : null;
      return send(res, 200, { ok: true, authenticated: Boolean(result.access_token), user: result.access_token ? user : null, message: result.access_token ? 'Your CineVault account is ready.' : 'Your account request was received. Check your inbox and Spam/Junk for a verification email. If it does not arrive, you can request another.' }, 'application/json; charset=utf-8', headers);
    }
    if (route === 'resend-confirmation' && method === 'POST') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'Enter the email address you used to create the account.' });
      await supabaseRequest('/auth/v1/resend', { method: 'POST', body: { type: 'signup', email } });
      return send(res, 200, { ok: true, message: 'If a verification email can be sent, it should arrive shortly. Check your inbox and Spam/Junk.' });
    }
    if (route === 'login' && method === 'POST') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const session = await supabaseRequest('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
      return send(res, 200, { ok: true, authenticated: true, user: publicAccount(session.user), message: 'You are signed in to CineVault.' }, 'application/json; charset=utf-8', cookieHeaders(req, session));
    }
    if (route === 'session' && method === 'POST') {
      const body = await readJsonBody(req);
      if (typeof body.access_token !== 'string' || typeof body.refresh_token !== 'string') return send(res, 400, { error: 'The confirmation session is incomplete.' });
      const user = await supabaseRequest('/auth/v1/user', { token: body.access_token });
      const session = { access_token: body.access_token, refresh_token: body.refresh_token, expires_in: Number(body.expires_in) || 3600 };
      return send(res, 200, { user: publicAccount(user) }, 'application/json; charset=utf-8', cookieHeaders(req, session));
    }
    if (route === 'me' && method === 'GET') {
      const user = await currentAccount(req, res);
      const headers = res.__authCookieHeaders || {};
      return send(res, 200, { user: user ? publicAccount(user) : null }, 'application/json; charset=utf-8', headers);
    }
    if (['profile', 'favorites', 'favorite', 'avatar'].includes(route)) {
      const user = await currentAccount(req, res);
      const token = res.__accountAccessToken;
      const headers = res.__authCookieHeaders || {};
      if (!user || !token) return send(res, 401, { error: 'Sign in to open your profile.' }, 'application/json; charset=utf-8', headers);
      if (route === 'profile' && method === 'GET') {
        const [profiles, favorites] = await Promise.all([
          supabaseRequest(`/rest/v1/member_profiles?user_id=eq.${encodeURIComponent(user.id)}&select=display_name,avatar_url`, { token }),
          supabaseRequest(`/rest/v1/profile_favorites?user_id=eq.${encodeURIComponent(user.id)}&select=tmdb_id,media_type,title,poster_path,vote_average,release_date,added_at&order=added_at.desc`, { token })
        ]);
        return send(res, 200, { user: publicAccount(user), profile: profiles[0] || { display_name: '', avatar_url: '' }, favorites: favorites.map(favoriteMovie) }, 'application/json; charset=utf-8', headers);
      }
      if (route === 'profile' && method === 'PUT') {
        const body = await readJsonBody(req);
        const displayName = String(body.display_name || '').trim().slice(0, 50);
        const profile = await upsertMemberProfile(user.id, { display_name: displayName }, token);
        return send(res, 200, { profile }, 'application/json; charset=utf-8', headers);
      }
      if (route === 'favorites' && method === 'POST') {
        const body = await readJsonBody(req);
        const items = Array.isArray(body.items) ? body.items.slice(0, 200) : [];
        const rows = items.map((item) => favoriteRow(user.id, item)).filter(Boolean);
        if (rows.length) await supabaseRequest('/rest/v1/profile_favorites?on_conflict=user_id,tmdb_id,media_type', { method: 'POST', token, body: rows, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        return send(res, 200, { saved: rows.length }, 'application/json; charset=utf-8', headers);
      }
      if (route === 'avatar' && method === 'GET') {
        const format = String(url.searchParams.get('format') || 'jpg');
        const imageTypes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
        if (!imageTypes[format]) return send(res, 400, { error: 'That profile photo format is not supported.' }, 'application/json; charset=utf-8', headers);
        const imageResponse = await fetch(`${SUPABASE_URL}/storage/v1/object/cinevault-avatars/${user.id}/avatar.${format}`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(12000) });
        if (!imageResponse.ok) return send(res, imageResponse.status === 404 ? 404 : 502, { error: 'Your profile photo could not be loaded.' }, 'application/json; charset=utf-8', headers);
        res.writeHead(200, { 'Content-Type': imageTypes[format], 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', ...headers });
        return res.end(Buffer.from(await imageResponse.arrayBuffer()));
      }
      if (route === 'favorite' && ['POST', 'DELETE'].includes(method)) {
        const body = await readJsonBody(req);
        const row = favoriteRow(user.id, body.item || body);
        if (!row) return send(res, 400, { error: 'Choose a valid movie or series to save.' }, 'application/json; charset=utf-8', headers);
        const filter = `user_id=eq.${encodeURIComponent(user.id)}&tmdb_id=eq.${row.tmdb_id}&media_type=eq.${encodeURIComponent(row.media_type)}`;
        if (method === 'DELETE') await supabaseRequest(`/rest/v1/profile_favorites?${filter}`, { method: 'DELETE', token });
        else await supabaseRequest('/rest/v1/profile_favorites?on_conflict=user_id,tmdb_id,media_type', { method: 'POST', token, body: row, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        return send(res, 200, { ok: true }, 'application/json; charset=utf-8', headers);
      }
      if (route === 'avatar' && method === 'POST') {
        const body = await readJsonBody(req);
        const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(body.image_data || ''));
        if (!match) return send(res, 400, { error: 'Choose a JPG, PNG, or WebP profile photo.' }, 'application/json; charset=utf-8', headers);
        const contentType = match[1];
        const image = Buffer.from(match[2], 'base64');
        const validImage = contentType === 'image/jpeg' ? image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff
          : contentType === 'image/png' ? image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            : image.subarray(0, 4).toString() === 'RIFF' && image.subarray(8, 12).toString() === 'WEBP';
        if (!image.length || image.length > 1_000_000 || !validImage) return send(res, 400, { error: 'Use a valid image smaller than 1 MB.' }, 'application/json; charset=utf-8', headers);
        const extension = contentType === 'image/jpeg' ? 'jpg' : contentType === 'image/png' ? 'png' : 'webp';
        const path = `${user.id}/avatar.${extension}`;
        const upload = await fetch(`${SUPABASE_URL}/storage/v1/object/cinevault-avatars/${path}`, { method: 'PUT', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': contentType, 'x-upsert': 'true' }, body: image, signal: AbortSignal.timeout(20000) });
        if (!upload.ok) throw Object.assign(new Error('Your photo could not be saved. Please try again.'), { status: 502 });
        const avatarUrl = `/api/account/avatar?format=${extension}&v=${Date.now()}`;
        const profile = await upsertMemberProfile(user.id, { avatar_url: avatarUrl }, token);
        return send(res, 200, { profile }, 'application/json; charset=utf-8', headers);
      }
      return send(res, 405, { error: 'That profile action is not available.' }, 'application/json; charset=utf-8', headers);
    }
    if (route === 'preferences' && method === 'POST') {
      const user = await currentAccount(req, res);
      if (!user) return send(res, 401, { error: 'Sign in to update your email preferences.' }, 'application/json; charset=utf-8', res.__authCookieHeaders || {});
      const body = await readJsonBody(req);
      const updated = await supabaseRequest('/auth/v1/user', { method: 'PUT', token: res.__accountAccessToken, body: { data: { ...(user.user_metadata || {}), weekly_movie_digest: body.weekly_movie_digest === true } } });
      return send(res, 200, { user: publicAccount(updated), message: 'Email preferences saved.' }, 'application/json; charset=utf-8', res.__authCookieHeaders || {});
    }
    if (route === 'logout' && method === 'POST') {
      const accessToken = requestCookies(req).cinevault_access;
      if (accessToken) await supabaseRequest('/auth/v1/logout', { method: 'POST', token: accessToken }).catch(() => {});
      return send(res, 200, { ok: true }, 'application/json; charset=utf-8', cookieHeaders(req, null, true));
    }
    return send(res, 404, { error: 'Account route not found.' });
  } catch (error) {
    const status = [400, 401, 403, 422, 429].includes(error.status) ? error.status : 502;
    const message = error.code === 'email_address_not_authorized'
      ? 'We could not send a verification email to that address. Please contact CineVault support.'
      : error.code === 'over_email_send_rate_limit'
        ? 'CineVault cannot send more verification emails right now. This affects sign-ups across the site. Please try again later.'
        : error.code === 'unexpected_failure'
          ? 'CineVault could not send the verification email because its email service rejected the sign-in. The site owner needs to correct the SMTP username or app password.'
        : error.code === 'email_not_confirmed'
          ? 'This email has not been verified yet. Open the latest verification email or request a new one.'
        : error.message || 'Account request failed. Please try again.';
    return send(res, status, { error: message });
  }
}
async function tmdb(endpoint) {
  const url = new URL(`https://api.themoviedb.org/3${endpoint}`);
  url.searchParams.set('api_key', KEY);
  const response = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`TMDB returned ${response.status}`);
  return response.json();
}
async function tmdbTitleDetails(title, mediaType = 'movie') {
  if (!KEY || !title) return null;
  const kinds = mediaType === 'tv' ? ['tv'] : mediaType === 'movie' ? ['movie'] : ['movie', 'tv'];
  for (const kind of kinds) {
    try {
      const search = await tmdb(`/search/${kind}?query=${encodeURIComponent(title)}`);
      const match = (search.results || []).find((item) => (item.title || item.name || '').toLowerCase() === title.toLowerCase()) || search.results?.[0];
      if (match) return await tmdb(`/${kind}/${match.id}?append_to_response=videos&include_video_language=en-US,null`);
    } catch (err) { console.warn(`TMDB ${kind} trailer lookup failed for ${title}:`, err.message); }
  }
  return null;
}
async function youtubeEpisodeVideos(query) {
  const cacheKey = query.toLocaleLowerCase().trim();
  const cached = youtubeEpisodeCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.results;
  const params = new URLSearchParams({
    key: YOUTUBE_API_KEY,
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    safeSearch: 'strict',
    relevanceLanguage: 'en',
    regionCode: 'KE',
    maxResults: '12',
    q: query,
  });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`, { signal: AbortSignal.timeout(9000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `YouTube search returned ${response.status}`);
  const results = (data.items || []).flatMap((item) => {
    const videoId = item.id?.videoId;
    if (!videoId) return [];
    const name = item.snippet?.title || 'YouTube episode video';
    const type = /trailer/i.test(name) ? 'Trailer' : /teaser/i.test(name) ? 'Teaser' : /preview/i.test(name) ? 'Preview' : 'Clip';
    return [{ site: 'YouTube', key: videoId, name, type, official: false }];
  });
  if (youtubeEpisodeCache.size > 500) youtubeEpisodeCache.delete(youtubeEpisodeCache.keys().next().value);
  youtubeEpisodeCache.set(cacheKey, { results, expires: Date.now() + 6 * 60 * 60 * 1000 });
  return results;
}
async function tvmaze(endpoint) {
  const response = await fetch(`${TVMAZE_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`, { headers: { 'User-Agent': 'CineVault/1.0 (series discovery)' }, signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error(`TVmaze returned ${response.status}`);
  return response.json();
}
function cleanSummary(summary = '') { return summary.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim(); }
function normalizeTVmaze(show) {
  const seasons = show._embedded?.seasons || [];
  return { id: show.id, name: show.name, title: show.name, media_type: 'tv', first_air_date: show.premiered || '', vote_average: show.rating?.average || 0, poster_path: show.image?.medium || show.image?.original || null, backdrop_path: null, genre_ids: [], genres: (show.genres || []).map((name) => ({ id: name, name })), overview: cleanSummary(show.summary || ''), number_of_seasons: seasons.length, seasons: seasons.map((season) => ({ id: season.id, name: season.name || `Season ${season.number}`, season_number: season.number, episode_count: season.episodeOrder || 0 })), videos: { results: [] }, watch_providers: {}, official_url: show.officialSite || null, provider_name: show.webChannel?.name || show.network?.name || null, external_url: show.url };
}
const fallback = (results) => ({ page: 1, results, total_pages: 1, total_results: results.length, source: 'curated' });
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      let results;
      if (url.pathname.startsWith('/api/account/')) return await handleAccountRoute(req, res, url);
      if (url.pathname === '/api/health') return send(res, 200, { ok: true, liveCatalog: Boolean(KEY), message: KEY ? 'Live movie data enabled.' : 'Live movie data is not configured. Add TMDB_API_KEY to .env.' });
      if (url.pathname === '/api/hero') {
        if (KEY) {
          if (!heroCache.results || heroCache.expires <= Date.now()) {
            try {
              const [playing, upcoming, trending] = await Promise.all([
                tmdb('/movie/now_playing?page=1'),
                tmdb('/movie/upcoming?page=1'),
                tmdb('/trending/movie/week?page=1')
              ]);
              const now = Date.now();
              const earliest = now - 120 * 24 * 60 * 60 * 1000;
              const latest = now + 365 * 24 * 60 * 60 * 1000;
              const unique = new Map();
              for (const [priority, feed] of [[0, playing], [1, trending], [2, upcoming]]) {
                for (const item of feed.results || []) {
                  const release = Date.parse(item.release_date || '');
                  if (!item.id || !item.poster_path || !item.backdrop_path || !release || release < earliest || release > latest) continue;
                  const previous = unique.get(item.id);
                  if (!previous || priority < previous.priority) unique.set(item.id, { ...item, priority });
                }
              }
              const results = [...unique.values()]
                .sort((a, b) => a.priority - b.priority || (b.popularity || 0) - (a.popularity || 0))
                .slice(0, 12)
                .map(({ priority, ...item }) => item);
              if (results.length) heroCache = { results, expires: now + HERO_CACHE_MS };
            } catch (err) { console.warn('TMDB current movie feed unavailable:', err.message); }
          }
          if (heroCache.results) return send(res, 200, { page: 1, results: heroCache.results, total_pages: 1, source: 'live' });
        }
        return send(res, 200, { ...fallback([]), source: 'setup', message: 'Add TMDB_API_KEY to enable the automatically refreshed current movie hero.' });
      }
      if (url.pathname === '/api/trending/all') {
        const page = Math.max(1, Math.min(500, Number(url.searchParams.get('page')) || 1));
        if (KEY) try { return send(res, 200, await tmdb(`/trending/all/week?page=${page}`)); } catch (err) { console.warn('TMDB trending feed unavailable:', err.message); }
        const trendingShows = await tvmazeCollection('most-trending').catch((err) => { console.warn('TVmaze trending fallback unavailable:', err.message); return []; });
        const items = trendingShows.length ? trendingShows : shows.map((item) => ({ ...item, media_type: 'tv' }));
        const start = (page - 1) * 20;
        return send(res, 200, { page, results: items.slice(start, start + 20), total_pages: Math.max(1, Math.ceil(items.length / 20)), total_results: items.length, source: 'curated' });
      }
      const collectionRoute = url.pathname.match(/^\/api\/collections\/([a-z-]+)$/);
      if (collectionRoute) {
        const endpoint = collectionEndpoints[collectionRoute[1]];
        if (!endpoint) return send(res, 404, { error: 'Collection not found.' });
        const page = Math.max(1, Math.min(500, Number(url.searchParams.get('page')) || 1));
        if (KEY) try { return send(res, 200, await tmdb(`${endpoint}&page=${page}`)); } catch (err) { console.warn(`TMDB collection ${collectionRoute[1]} unavailable:`, err.message); }
        if (!tvShelfSlugs.has(collectionRoute[1])) return send(res, 200, { ...fallback([]), source: 'setup', message: 'Add TMDB_API_KEY to load current movie picks.' });
        const local = shelfFallbacks[collectionRoute[1]] || [];
        const enriched = await Promise.all(local.slice(0, 10).map(enrichShelfItem));
        for (const item of enriched) { const stored = movies.find((movie) => movie.id === item.id); if (stored) Object.assign(stored, item); }
        return send(res, 200, { page: 1, results: enriched, total_pages: 1, total_results: local.length, source: 'curated', message: KEY ? 'Live catalog unavailable; showing curated picks.' : 'Curated picks are shown. Add a TMDB_API_KEY for live catalog results.' });
      }
      if (url.pathname === '/api/tv/trending') {
        if (KEY) try { return send(res, 200, await tmdb('/trending/tv/week')); } catch (err) { console.warn('TMDB unavailable; using built-in series:', err.message); }
        return send(res, 200, fallback(shows));
      }
      if (url.pathname === '/api/tv/search') {
        const query = (url.searchParams.get('q') || '').trim();
        if (KEY) try { return send(res, 200, await tmdb(`/search/tv?query=${encodeURIComponent(query)}`)); } catch (err) { console.warn(err.message); }
        if (query) try {
          const results = (await tvmaze(`/search/shows?q=${encodeURIComponent(query)}`)).map((result) => ({ ...normalizeTVmaze(result.show), search_score: result.score || 0 }));
          const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 2);
          const titleMatches = results.filter((show) => terms.some((term) => show.name.toLowerCase().includes(term)));
          return send(res, 200, fallback(titleMatches.length ? titleMatches : results.slice(0, 5)));
        } catch (err) { console.warn('TVmaze unavailable; searching built-in series:', err.message); }
        const q = query.toLowerCase();
        return send(res, 200, fallback(shows.filter((show) => `${show.name} ${show.original_name || ''}`.toLowerCase().includes(q))));
      }
      const seasonRoute = url.pathname.match(/^\/api\/tv\/(\d+)\/season\/(\d+)$/);
      if (seasonRoute) {
        const [, id, season] = seasonRoute;
        if (KEY) try { return send(res, 200, await tmdb(`/tv/${id}/season/${season}`)); } catch (err) { console.warn(err.message); }
        try {
          const episodes = await tvmaze(`/shows/${id}/episodes?specials=0`);
          const selected = episodes.filter((episode) => Number(episode.season) === Number(season));
          if (selected.length) return send(res, 200, { season_number: Number(season), episodes: selected.map((episode) => ({ episode_number: episode.number, name: episode.name, overview: cleanSummary(episode.summary || ''), still_path: episode.image?.medium || episode.image?.original || null })) });
        } catch (err) { console.warn('TVmaze episode guide unavailable; using built-in guide:', err.message); }
        if ([114779, 50415].includes(Number(id)) && lionessSeasons[Number(season)]) return send(res, 200, { id: Number(season), season_number: Number(season), name: `Season ${season}`, episodes: lionessSeasons[Number(season)].map((name, i) => ({ episode_number: i + 1, name, overview: '', still_path: null })) });
        return send(res, 200, { season_number: Number(season), episodes: [] });
      }
      if (url.pathname === '/api/youtube/episode-trailer') {
        if (!YOUTUBE_API_KEY) return send(res, 503, { error: 'Automatic YouTube episode search is not configured yet.' });
        const query = (url.searchParams.get('q') || '').trim().slice(0, 200);
        if (!query) return send(res, 400, { error: 'An episode search query is required.' });
        const excluded = new Set((url.searchParams.get('exclude') || '').split(',').filter(Boolean).slice(0, 20));
        try {
          const results = await youtubeEpisodeVideos(query);
          return send(res, 200, { results: results.filter((video) => !excluded.has(video.key)), source: 'youtube-search' });
        } catch (err) {
          console.warn('YouTube episode trailer search failed:', err.message);
          return send(res, 502, { error: 'YouTube could not find an episode video right now.' });
        }
      }
      const episodeVideosRoute = url.pathname.match(/^\/api\/tv\/(\d+)\/season\/(\d+)\/episode\/(\d+)\/videos$/);
      if (episodeVideosRoute) {
        const [, id, season, episode] = episodeVideosRoute;
        if (KEY) try { return send(res, 200, await tmdb(`/tv/${id}/season/${season}/episode/${episode}/videos?include_video_language=en-US,null`)); }
        catch (err) { console.warn('TMDB episode trailer lookup failed:', err.message); }
        return send(res, 200, { id: Number(episode), results: [], source: 'unavailable' });
      }
      const showDetail = url.pathname.match(/^\/api\/tv\/(\d+)$/);
      if (showDetail) {
        const id = Number(showDetail[1]);
        if (KEY) try {
          const details = await tmdb(`/tv/${id}?append_to_response=videos,credits&include_video_language=en-US,null`);
          details.credits = details.credits || await tmdb(`/tv/${id}/credits`).catch((err) => { console.warn('TMDB TV cast lookup unavailable:', err.message); return { cast: [] }; });
          const providers = await tmdb(`/tv/${id}/watch/providers`).catch((err) => { console.warn('TMDB TV watch providers unavailable:', err.message); return null; });
          details.watch_providers = providers?.results || {};
          return send(res, 200, details);
        } catch (err) {
          console.warn(err.message);
          const knownShow = shows.find((item) => item.id === id || item.tvmaze_id === id);
          const recovered = await tmdbTitleDetails(knownShow?.name, 'tv');
          if (recovered) return send(res, 200, recovered);
        }
        const curatedShow = movies.find((item) => item.id === id && item.media_type === 'tv');
        if (KEY && curatedShow) {
          const recovered = await tmdbTitleDetails(curatedShow.title, 'tv');
          if (recovered) return send(res, 200, recovered);
        }
        try {
          const tvmazeShow = await tvmaze(`/shows/${id}?embed=seasons`);
          if (KEY) {
            const recovered = await tmdbTitleDetails(tvmazeShow.name, 'tv');
            if (recovered) return send(res, 200, recovered);
          }
          return send(res, 200, normalizeTVmaze(tvmazeShow));
        } catch (err) { console.warn('TVmaze series details unavailable; using built-in guide:', err.message); }
        const show = shows.find((item) => item.id === id || item.tvmaze_id === id);
        const curated = movies.find((item) => item.id === id && item.media_type === 'tv');
        if (curated) return send(res, 200, { ...curated, name: curated.title, number_of_seasons: 0, seasons: [], genres: [], videos: { results: [] }, watch_providers: {} });
        if (!show) return send(res, 404, { error: 'Series not found in the built-in catalog.' });
        const seasons = id === 114779 ? Object.keys(lionessSeasons).map((number) => ({ id: Number(number), name: `Season ${number}`, season_number: Number(number), episode_count: 8 })) : [{ id: 1, name: 'Season 1', season_number: 1, episode_count: 8 }];
        return send(res, 200, { ...show, number_of_seasons: seasons.length, genres: show.genre_ids.map((id) => ({ id, name: ({ 18: 'Drama', 10759: 'Action & Adventure', 10765: 'Sci-Fi & Fantasy', 80: 'Crime', 9648: 'Mystery' })[id] || 'Drama' })), seasons, videos: { results: [] }, watch_providers: {} });
      }
      if (url.pathname === '/api/trending' || url.pathname === '/api/popular') {
        if (KEY) try { return send(res, 200, await tmdb(url.pathname === '/api/trending' ? '/trending/movie/week' : '/movie/popular')); } catch (err) { console.warn('TMDB unavailable; using built-in catalog:', err.message); }
        return send(res, 200, { ...fallback([]), source: 'setup', message: 'Add TMDB_API_KEY to load current movies.' });
      }
      if (url.pathname === '/api/genres') return send(res, 200, { genres });
      const genre = url.pathname.match(/^\/api\/genre\/(\d+)$/);
      if (genre) {
        if (KEY) try { return send(res, 200, await tmdb(`/discover/movie?with_genres=${genre[1]}`)); } catch (err) { console.warn(err.message); }
        return send(res, 200, { ...fallback([]), source: 'setup', message: 'Add TMDB_API_KEY to load current genre results.' });
      }
      if (url.pathname === '/api/search') {
        const query = (url.searchParams.get('q') || '').trim();
        if (!KEY) return send(res, 503, { error: 'Movie search needs TMDB_API_KEY. Add it to .env, then restart CineVault.' });
        try { return send(res, 200, await tmdb(`/search/movie?query=${encodeURIComponent(query)}&include_adult=false`)); }
        catch (err) { console.warn('TMDB movie search failed:', err.message); return send(res, 502, { error: 'Movie search is temporarily unavailable. Please try again.' }); }
      }
      const detail = url.pathname.match(/^\/api\/movie\/(\d+)$/);
      if (detail) {
        if (KEY) try {
          const movie = await tmdb(`/movie/${detail[1]}?append_to_response=videos&include_video_language=en-US,null`);
          movie.credits = await tmdb(`/movie/${detail[1]}/credits`).catch((err) => { console.warn('TMDB movie cast lookup unavailable:', err.message); return { cast: [] }; });
          const providers = await tmdb(`/movie/${detail[1]}/watch/providers`).catch((err) => { console.warn('TMDB movie watch providers unavailable:', err.message); return null; });
          movie.watch_providers = providers?.results || {};
          return send(res, 200, movie);
        } catch (err) { console.warn(err.message); }
        const movie = movies.find((m) => m.id === Number(detail[1]));
        if (KEY && movie) {
          const recovered = await tmdbTitleDetails(movie.title, 'movie');
          if (recovered) return send(res, 200, recovered);
        }
        return movie ? send(res, 200, { ...movie, runtime: null, genres: movie.genre_ids.map((id) => genres.find((g) => g.id === id)).filter(Boolean), videos: { results: [] } }) : send(res, 404, { error: 'Movie not found in the built-in catalog.' });
      }
      return send(res, 404, { error: 'API route not found.' });
    }
    const pathname = decodeURIComponent(url.pathname);
    const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filename = path.resolve(ROOT, requested);
    if (!filename.startsWith(`${ROOT}${path.sep}`)) return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
    fs.readFile(filename, (error, content) => error ? send(res, 404, 'Not found', 'text/plain; charset=utf-8') : send(res, 200, content, mime[path.extname(filename)] || 'application/octet-stream'));
  } catch (err) {
    console.error(err);
    send(res, 500, { error: 'The server could not complete that request.' });
  }
});

if (require.main === module) {
  let activePort = PORT;
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE' && activePort < 65535) {
      activePort += 1;
      console.warn(`Port ${activePort - 1} is already in use; trying port ${activePort}...`);
      server.listen(activePort);
      return;
    }
    console.error('CineVault could not start:', error.message);
    process.exitCode = 1;
  });
  server.on('listening', () => {
    const address = server.address();
    activePort = typeof address === 'object' && address ? address.port : activePort;
    console.log(`CineVault is ready at http://localhost:${activePort}${KEY ? '' : ' (live movie catalog not configured)'}`);
  });
  server.listen(activePort);
} else {
  module.exports = server;
}
