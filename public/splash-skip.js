// Splash plays only on the first open of a browsing session (new tab / app launch).
// Refreshes and in-session navigations skip it entirely for a fast reopen.
// Kept as an external file because the site CSP (script-src 'self') blocks inline scripts.
try {
  if (sessionStorage.getItem('rg-splash-seen') === '1') {
    document.documentElement.classList.add('rg-skip-splash');
  } else {
    sessionStorage.setItem('rg-splash-seen', '1');
  }
} catch {
  // Storage may be unavailable in private browsing; show the splash normally.
}
