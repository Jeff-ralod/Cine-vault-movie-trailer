import { createHmac } from 'node:crypto';

const api = 'https://api.themoviedb.org/3';
const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

async function requestJson(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || `Request failed (${response.status})`);
  return data;
}

async function getFreshMovies(tmdbKey) {
  const [playing, upcoming] = await Promise.all([
    requestJson(`${api}/movie/now_playing?api_key=${encodeURIComponent(tmdbKey)}&region=KE`),
    requestJson(`${api}/movie/upcoming?api_key=${encodeURIComponent(tmdbKey)}&region=KE`),
  ]);
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const latest = new Date(today); latest.setUTCDate(latest.getUTCDate() - 14);
  const horizon = new Date(today); horizon.setUTCDate(horizon.getUTCDate() + 60);
  const byId = new Map();
  for (const movie of [...(playing.results || []), ...(upcoming.results || [])]) {
    const release = Date.parse(movie.release_date || '');
    if (!movie.id || !movie.title || !release || release < latest.getTime() || release > horizon.getTime()) continue;
    const existing = byId.get(movie.id);
    if (!existing || (movie.popularity || 0) > (existing.popularity || 0)) byId.set(movie.id, movie);
  }
  return [...byId.values()].sort((a, b) => (a.release_date || '').localeCompare(b.release_date || '')).slice(0, 8);
}

async function listSubscribers(url, serviceKey) {
  const recipients = [];
  for (let page = 1; page <= 20 && recipients.length < 1000; page += 1) {
    const data = await requestJson(`${url}/auth/v1/admin/users?page=${page}&per_page=100`, {
      apikey: serviceKey, Authorization: `Bearer ${serviceKey}`,
    });
    const users = data.users || [];
    recipients.push(...users.filter((user) => user.email && user.email_confirmed_at && user.user_metadata?.weekly_movie_digest === true));
    if (users.length < 100) break;
  }
  return recipients.slice(0, 1000);
}

async function sendDigest({ email, id }, movies, env) {
  const site = (env.SITE_URL || env.URL || '').replace(/\/$/, '');
  const token = createHmac('sha256', env.DIGEST_UNSUBSCRIBE_SECRET).update(id).digest('hex');
  const unsubscribe = `${site}/api/account/unsubscribe?id=${encodeURIComponent(id)}&token=${token}`;
  const items = movies.map((movie) => {
    const titleUrl = `${site}/title.html?id=${encodeURIComponent(movie.id)}&type=movie`;
    const posterUrl = movie.poster_path ? `https://image.tmdb.org/t/p/w342${movie.poster_path}` : '';
    return `<li style="margin:0 0 22px"><a href="${titleUrl}" style="color:#f4f4fa;font-size:18px;font-weight:700;text-decoration:none">${esc(movie.title)}</a><div style="color:#b5b5c1;margin:5px 0">Release: ${esc(movie.release_date || 'Date not listed')}</div>${posterUrl ? `<img src="${posterUrl}" alt="${esc(movie.title)} poster" width="120" style="display:block;border-radius:6px;margin:8px 0">` : ''}<p style="color:#c8c8d1;line-height:1.5">${esc(movie.overview || 'Discover this release on CineVault.')}</p></li>`;
  }).join('');
  const html = `<!doctype html><html><body style="margin:0;padding:28px;background:#09090d;color:#eee;font:15px Arial,sans-serif"><main style="max-width:680px;margin:auto"><h1 style="font-size:25px">This week at CineVault</h1><p style="color:#c8c8d1">New and upcoming movies to explore.</p><ul style="list-style:none;padding:0">${items || '<li>No new release dates were added this week. Check CineVault again soon.</li>'}</ul><hr style="border:0;border-top:1px solid #333"><p style="font-size:12px;color:#999">Movie data and images by TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p><p style="font-size:12px"><a href="${unsubscribe}" style="color:#bec6ff">Unsubscribe from weekly movie emails</a></p></main></body></html>`;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.RESEND_FROM_EMAIL, to: [email], subject: 'This week at CineVault: new and upcoming movies', html, headers: { 'List-Unsubscribe': `<${unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}.`);
}

export default async () => {
  const env = process.env;
  const required = ['TMDB_API_KEY', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'DIGEST_UNSUBSCRIBE_SECRET'];
  const missing = required.filter((key) => !env[key]);
  if (missing.length) {
    console.error(`Weekly digest is not configured; missing ${missing.join(', ')}.`);
    return new Response('Digest configuration is incomplete.', { status: 503 });
  }
  try {
    const baseUrl = env.SUPABASE_URL.replace(/\/$/, '');
    const [movies, subscribers] = await Promise.all([
      getFreshMovies(env.TMDB_API_KEY),
      listSubscribers(baseUrl, env.SUPABASE_SERVICE_ROLE_KEY),
    ]);
    let sent = 0;
    for (let i = 0; i < subscribers.length; i += 5) {
      const batch = subscribers.slice(i, i + 5);
      const results = await Promise.allSettled(batch.map((user) => sendDigest({ email: user.email, id: user.id }, movies, env)));
      sent += results.filter((result) => result.status === 'fulfilled').length;
      results.filter((result) => result.status === 'rejected').forEach((result) => console.error('Weekly digest email failed:', result.reason?.message || 'Unknown error'));
    }
    console.log(`Weekly CineVault digest sent to ${sent} opted-in accounts.`);
    return new Response(`Sent ${sent} weekly digests.`, { status: 200 });
  } catch (error) {
    console.error('Weekly CineVault digest failed:', error.message);
    return new Response('Weekly digest failed.', { status: 500 });
  }
};

export const config = { schedule: '0 8 * * 1' };
