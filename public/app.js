(() => {
  const THEME_KEY = 'cinevault-theme';
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const themePreference = window.matchMedia?.('(prefers-color-scheme: light)');
  const storedTheme = () => {
    try { return localStorage.getItem(THEME_KEY) || 'system'; } catch { return 'system'; }
  };
  const applyTheme = (mode) => {
    const resolved = mode === 'system' ? (themePreference?.matches ? 'light' : 'dark') : mode;
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.themeMode = mode;
    if (themeMeta) themeMeta.content = resolved === 'light' ? '#f5f5f8' : '#09090d';
    document.querySelectorAll('[data-theme-option]').forEach((button) => {
      const selected = button.dataset.themeOption === mode;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('selected', selected);
    });
  };
  let themeMode = ['dark', 'light', 'system'].includes(storedTheme()) ? storedTheme() : 'system';
  applyTheme(themeMode);
  themePreference?.addEventListener?.('change', () => { if (themeMode === 'system') applyTheme(themeMode); });

  const dialog = document.createElement('div');
  dialog.className = 'cv-settings-backdrop';
  dialog.hidden = true;
  dialog.innerHTML = `<section class="cv-settings" role="dialog" aria-modal="true" aria-labelledby="cv-settings-title"><button class="cv-settings-close" type="button" aria-label="Close settings">×</button><p class="cv-settings-kicker">MAKE IT YOURS</p><h2 id="cv-settings-title">Your CineVault</h2><p class="cv-settings-intro">A few little things to make movie night feel like yours.</p><fieldset class="cv-theme-picker"><legend>Appearance</legend><p>Choose a look, or follow your device.</p><div class="cv-theme-options"><button type="button" data-theme-option="dark"><span aria-hidden="true">☾</span> Dark</button><button type="button" data-theme-option="light"><span aria-hidden="true">☼</span> Light</button><button type="button" data-theme-option="system"><span aria-hidden="true">◐</span> Device</button></div></fieldset><div class="cv-settings-row"><div><strong>Tap feedback</strong><span>Gentle vibration on devices that support it.</span></div><button class="cv-toggle" id="cv-haptics-toggle" type="button" role="switch" aria-checked="false">Off</button></div><div class="cv-settings-row"><div><strong>Install CineVault</strong><span>Add CineVault to your home screen for a full-screen app experience.</span></div><button class="cv-install-action" type="button">Install</button></div><div class="cv-settings-row"><div><strong>Your account</strong><span>Sign in to sync your saved titles across devices.</span></div><a href="/profile.html">Open profile</a></div><p class="cv-settings-note">Your appearance choice is saved on this device and works on the site and installed app.</p></section>`;
  document.body.append(dialog);

  const closeSettings = () => { dialog.hidden = true; document.body.classList.remove('cv-dialog-open'); };
  const openSettings = () => { dialog.hidden = false; document.body.classList.add('cv-dialog-open'); dialog.querySelector('.cv-settings-close').focus(); };
  dialog.querySelector('.cv-settings-close').addEventListener('click', closeSettings);
  dialog.addEventListener('click', (event) => { if (event.target === dialog) closeSettings(); });
  dialog.querySelectorAll('[data-theme-option]').forEach((button) => button.addEventListener('click', () => {
    themeMode = button.dataset.themeOption;
    try { localStorage.setItem(THEME_KEY, themeMode); } catch {}
    applyTheme(themeMode);
  }));
  const hapticsSwitch = dialog.querySelector('#cv-haptics-toggle');
  let hapticsEnabled = (() => { try { return localStorage.getItem('cinevault-haptics') === 'true'; } catch { return false; } })();
  const applyHapticsSetting = () => { hapticsSwitch.setAttribute('aria-checked', String(hapticsEnabled)); hapticsSwitch.textContent = hapticsEnabled ? 'On' : 'Off'; hapticsSwitch.classList.toggle('on', hapticsEnabled); };
  applyHapticsSetting();
  hapticsSwitch.addEventListener('click', () => {
    hapticsEnabled = !hapticsEnabled;
    try { localStorage.setItem('cinevault-haptics', String(hapticsEnabled)); } catch {}
    applyHapticsSetting();
    if (hapticsEnabled) navigator.vibrate?.(8);
  });
  document.addEventListener('click', (event) => {
    if (hapticsEnabled && event.target.closest('button:not(#cv-haptics-toggle)')) navigator.vibrate?.(7);
  }, { capture: true });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !dialog.hidden) closeSettings(); });

  let installPrompt;
  const installButton = dialog.querySelector('.cv-install-action');
  const installHint = dialog.querySelector('.cv-settings-intro');
  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone || Boolean(window.Capacitor?.isNativePlatform?.());
  let installLauncher;
  const requestInstall = async () => {
    if (!installPrompt) {
      openSettings();
      installHint.textContent = 'In Chrome, open the ⋮ menu and choose Install app or Add to Home screen. On iPhone, open Share then Add to Home Screen.';
      return;
    }
    const prompt = installPrompt;
    installPrompt = null;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice?.outcome === 'accepted') {
      installButton.textContent = 'Installed';
      installButton.disabled = true;
      installLauncher?.remove();
    }
  };
  if (isStandalone) {
    installButton.textContent = 'Installed';
    installButton.disabled = true;
  } else if (!('serviceWorker' in navigator)) {
    installButton.hidden = true;
  } else {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      installPrompt = event;
      installButton.disabled = false;
      installButton.textContent = 'Install';
    });
    installButton.addEventListener('click', requestInstall);
  }
  window.addEventListener('appinstalled', () => {
    installButton.textContent = 'Installed';
    installButton.disabled = true;
    installLauncher?.remove();
  });

  const page = location.pathname;
  const onHome = page === '/' || page.endsWith('/index.html');
  if (!isStandalone) {
    installLauncher = document.createElement('button');
    installLauncher.type = 'button';
    installLauncher.className = 'cv-install-launcher';
    installLauncher.setAttribute('aria-label', 'Download the CineVault app');
    installLauncher.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 16v4h14v-4"/></svg><span>Download App</span>';
    installLauncher.addEventListener('click', requestInstall);
    document.body.append(installLauncher);
  }

  const nav = document.createElement('nav');
  nav.className = 'cv-app-dock';
  nav.setAttribute('aria-label', 'App navigation');
  const makeButton = (label, icon, action, current = false) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `cv-dock-item${current ? ' current' : ''}`;
    button.setAttribute('aria-label', label);
    if (current) button.setAttribute('aria-current', 'page');
    button.innerHTML = `<span class="cv-dock-icon" aria-hidden="true">${icon}</span><span>${label}</span>`;
    button.addEventListener('click', action);
    nav.append(button);
    return button;
  };
  if (onHome) {
    makeButton('Home', '⌂', () => window.scrollTo({ top: 0, behavior: 'smooth' }), true);
    makeButton('Movies', '◉', () => document.getElementById('trending')?.scrollIntoView({ behavior: 'smooth' }));
    makeButton('Series', '▣', () => document.getElementById('series')?.scrollIntoView({ behavior: 'smooth' }));
    makeButton('My List', '♡', () => document.getElementById('watchlist')?.scrollIntoView({ behavior: 'smooth' }));
  } else {
    makeButton('Home', '⌂', () => { location.href = '/index.html'; });
    if (page.endsWith('/title.html')) {
      makeButton('Share', '↗', async () => {
        const title = document.querySelector('.title-banner-copy h1')?.textContent || document.title;
        try { if (navigator.share) await navigator.share({ title, url: location.href }); else { await navigator.clipboard.writeText(location.href); announce('Link copied to clipboard'); } } catch {}
      });
    } else {
      makeButton('My List', '♡', () => { location.href = '/index.html#watchlist'; });
    }
  }
  makeButton('Settings', '⚙', openSettings);
  document.body.append(nav);

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !window.cvRefreshingForUpdate) {
        window.cvRefreshingForUpdate = true;
        location.reload();
      }
    });
    window.addEventListener('load', () => navigator.serviceWorker.register('/service-worker.js').catch(() => {}));
  }
  const feedback = document.createElement('div');
  feedback.className = 'cv-toast';
  feedback.setAttribute('role', 'status');
  feedback.hidden = true;
  document.body.append(feedback);
  let toastTimer;
  function announce(message) {
    feedback.textContent = message;
    feedback.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { feedback.hidden = true; }, 2500);
  }
  window.addEventListener('offline', () => announce('You are offline. Saved pages may still be available.'));
  window.addEventListener('online', () => announce('You are back online.'));
})();
