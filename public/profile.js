const PROFILE_API = `${window.CV_API_BASE || '/api'}/account`;
const PROFILE_IMG_BASE = 'https://image.tmdb.org/t/p/w500';
const profileRoot = document.getElementById('member-profile');
let profileState = { profile: { display_name: '', avatar_url: '' }, favorites: [], user: null };

function profileEscape(value = '') {
  const node = document.createElement('span');
  node.textContent = String(value);
  return node.innerHTML.replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
function profileImage(path) {
  if (!path) return '';
  if (/^https:\/\//i.test(path)) return path;
  return path.startsWith('/') ? PROFILE_IMG_BASE + path : '';
}
async function profileRequest(route, options = {}) {
  const response = await fetch(`${PROFILE_API}/${route}`, { cache: 'no-store', ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'We could not load your profile. Please try again.');
  return data;
}
function renderAvatar() {
  const button = document.getElementById('profile-avatar-picker');
  if (!button) return;
  const name = profileState.profile.display_name || profileState.user?.email?.split('@')[0] || 'Member';
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  button.innerHTML = profileState.profile.avatar_url
    ? `<img src="${profileEscape(profileState.profile.avatar_url)}" alt="${profileEscape(name)} profile photo">`
    : `<span class="profile-initials">${profileEscape(initials)}</span>`;
}
function renderFavorites() {
  const grid = document.getElementById('profile-favorites');
  const empty = document.getElementById('profile-empty');
  const items = profileState.favorites || [];
  grid.replaceChildren();
  grid.hidden = items.length === 0;
  empty.hidden = items.length !== 0;
  for (const item of items) {
    const title = item.title || item.name || 'Untitled';
    const type = item.media_type === 'tv' ? 'tv' : 'movie';
    const year = (item.release_date || item.first_air_date || '').slice(0, 4) || '—';
    const card = document.createElement('article');
    card.className = 'profile-title-card';
    const poster = profileImage(item.poster_path);
    card.innerHTML = `<button class="profile-title-open" type="button" aria-label="Open ${profileEscape(title)} details">${poster ? `<img src="${profileEscape(poster)}" alt="${profileEscape(title)} poster" loading="lazy">` : `<span class="profile-poster-fallback">${profileEscape(title)}</span>`}<span class="profile-title-overlay"><span>▶</span><strong>${profileEscape(title)}</strong></span></button><div class="profile-title-meta"><span>${type === 'tv' ? 'SERIES' : 'MOVIE'} · ${year}</span><button class="profile-remove-title" type="button" aria-label="Remove ${profileEscape(title)} from your saved titles" title="Remove from profile">♥</button></div>`;
    card.querySelector('.profile-title-open').addEventListener('click', () => { window.location.href = `/title.html?id=${encodeURIComponent(item.id)}&type=${type}`; });
    card.querySelector('.profile-remove-title').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await profileRequest('favorite', { method: 'DELETE', body: JSON.stringify({ item }) });
        profileState.favorites = profileState.favorites.filter((saved) => !(Number(saved.id) === Number(item.id) && saved.media_type === type));
        renderFavorites(); renderStats();
      } catch (error) { button.disabled = false; profileMessage(error.message, true); }
    });
    const image = card.querySelector('img');
    if (image) image.addEventListener('error', () => { const fallback = document.createElement('span'); fallback.className = 'profile-poster-fallback'; fallback.textContent = title; image.replaceWith(fallback); }, { once: true });
    grid.append(card);
  }
}
function renderStats() {
  const items = profileState.favorites || [];
  document.getElementById('profile-total').textContent = String(items.length);
  document.getElementById('profile-movie-total').textContent = String(items.filter((item) => item.media_type !== 'tv').length);
  document.getElementById('profile-series-total').textContent = String(items.filter((item) => item.media_type === 'tv').length);
}
function profileMessage(message, error = false) {
  const status = document.getElementById('profile-status');
  status.textContent = message;
  status.classList.toggle('error', error);
}
async function fileAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('This photo could not be read. Please choose another one.'));
    reader.readAsDataURL(blob);
  });
}
async function compressProfilePhoto(file) {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file for your profile photo.');
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose a photo smaller than 12 MB.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.84));
  if (!blob) throw new Error('This photo could not be prepared. Please try another image.');
  if (blob.size > 1_000_000) blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.68));
  if (!blob || blob.size > 1_000_000) throw new Error('Choose a smaller photo.');
  return fileAsDataUrl(blob);
}
async function loadProfile() {
  try {
    const data = await profileRequest('profile');
    profileState = data;
    const displayName = profileState.profile.display_name || data.user.email.split('@')[0];
    document.getElementById('profile-name').textContent = displayName;
    document.getElementById('profile-name-input').value = profileState.profile.display_name || '';
    document.getElementById('profile-email').textContent = data.user.email;
    renderAvatar(); renderFavorites(); renderStats();
    document.getElementById('profile-content').hidden = false;
  } catch (error) {
    if (/sign in/i.test(error.message)) { window.location.replace('/index.html?profile-signin=1'); return; }
    profileRoot.innerHTML = `<p class="results-state">${profileEscape(error.message)}</p><a class="secondary-button" href="/index.html">Return to CineVault</a>`;
  }
}
document.getElementById('profile-avatar-picker').addEventListener('click', () => document.getElementById('profile-photo-input').click());
document.getElementById('profile-photo-input').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const button = document.getElementById('profile-avatar-picker');
  button.disabled = true; profileMessage('Preparing your photo…');
  try {
    const imageData = await compressProfilePhoto(file);
    const data = await profileRequest('avatar', { method: 'POST', body: JSON.stringify({ image_data: imageData }) });
    profileState.profile = data.profile;
    renderAvatar(); profileMessage('Your profile photo is saved.');
  } catch (error) { profileMessage(error.message, true); }
  finally { button.disabled = false; event.target.value = ''; }
});
document.getElementById('profile-name-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.getElementById('profile-name-save');
  button.disabled = true;
  try {
    const data = await profileRequest('profile', { method: 'PUT', body: JSON.stringify({ display_name: document.getElementById('profile-name-input').value.trim() }) });
    profileState.profile = { ...profileState.profile, ...data.profile };
    document.getElementById('profile-name').textContent = data.profile.display_name || profileState.user.email.split('@')[0];
    renderAvatar(); profileMessage('Your profile is updated.');
  } catch (error) { profileMessage(error.message, true); }
  finally { button.disabled = false; }
});
document.getElementById('profile-signout').addEventListener('click', async () => {
  const button = document.getElementById('profile-signout'); button.disabled = true;
  try { await profileRequest('logout', { method: 'POST', body: '{}' }); localStorage.removeItem('cinevault-watchlist'); window.location.replace('/index.html'); }
  catch (error) { profileMessage(error.message, true); button.disabled = false; }
});
loadProfile();
