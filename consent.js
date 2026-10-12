/**
 * Cookie choice for this marketing site.
 *
 * Google Analytics is not loaded, and no analytics hit is sent, until the
 * visitor accepts. Reject stores that choice and leaves the tag unloaded.
 * The choice cookie itself is strictly necessary so the choice is remembered.
 */
(function () {
  const MEASUREMENT_ID = 'G-NP781W46WQ';
  const CONSENT_COOKIE = 'pl_consent';
  const CONSENT_MAX_AGE = 15552000;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };

  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    wait_for_update: 500,
  });
  window.gtag('set', 'ads_data_redaction', true);

  let analyticsLoaded = false;

  function parentDomain() {
    const host = location.hostname.replace(/\.$/, '').toLowerCase();

    if (host === 'pictureletters.com' || host.endsWith('.pictureletters.com')) {
      return '.pictureletters.com';
    }

    return '';
  }

  function readConsent() {
    const parts = document.cookie.split(';');

    for (const part of parts) {
      const trimmed = part.trim();
      const eq = trimmed.indexOf('=');

      if (eq === -1 || trimmed.slice(0, eq) !== CONSENT_COOKIE) {
        continue;
      }

      const value = decodeURIComponent(trimmed.slice(eq + 1));

      if (value === 'granted' || value === 'denied') {
        return value;
      }
    }

    return '';
  }

  function writeConsent(value) {
    const parts = [
      `${CONSENT_COOKIE}=${encodeURIComponent(value)}`,
      'Path=/',
      `Max-Age=${CONSENT_MAX_AGE}`,
      'SameSite=Lax',
    ];
    const domain = parentDomain();

    if (domain) {
      parts.push(`Domain=${domain}`);
    }

    if (location.protocol === 'https:') {
      parts.push('Secure');
    }

    document.cookie = parts.join('; ');
  }

  function expireCookie(name) {
    const base = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
    document.cookie = base;
    const domain = parentDomain();

    if (domain) {
      document.cookie = `${base}; Domain=${domain}`;
    }
  }

  function clearAnalyticsCookies() {
    const names = new Set(['_ga', '_ga_NP781W46WQ', '_gid', '_gat']);

    document.cookie.split(';').forEach((part) => {
      const name = part.trim().split('=')[0];

      if (name === '_ga' || name.indexOf('_ga_') === 0 || name === '_gid' || name === '_gat') {
        names.add(name);
      }
    });

    names.forEach(expireCookie);
  }

  function loadAnalytics() {
    if (analyticsLoaded) {
      return;
    }

    analyticsLoaded = true;
    window.gtag('consent', 'update', {
      analytics_storage: 'granted',
    });
    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID);

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
    document.head.appendChild(script);
  }

  function hidePreferences() {
    const pref = document.getElementById('cookie-pref');
    const card = document.querySelector('.cookie-banner__card');

    if (pref) {
      pref.hidden = true;
    }

    if (card) {
      card.hidden = false;
    }
  }

  function showPreferences() {
    const pref = document.getElementById('cookie-pref');
    const card = document.querySelector('.cookie-banner__card');

    if (!pref) {
      return;
    }

    if (card) {
      card.hidden = true;
    }

    pref.hidden = false;
    pref.querySelector('[data-consent="denied"]')?.focus();
  }

  function hideBanner() {
    hidePreferences();

    const banner = document.getElementById('cookie-banner');

    if (banner) {
      banner.hidden = true;
    }
  }

  function showBanner(moveFocus) {
    let banner = document.getElementById('cookie-banner');

    if (!banner) {
      banner = buildBanner();
      document.body.appendChild(banner);
    }

    hidePreferences();
    banner.hidden = false;

    if (moveFocus) {
      banner.querySelector('[data-cookie-preferences]')?.focus();
    }
  }

  function applyChoice(value) {
    const previous = readConsent();
    writeConsent(value);

    if (value === 'granted') {
      loadAnalytics();
      hideBanner();
      return;
    }

    clearAnalyticsCookies();
    hideBanner();

    if (previous === 'granted' || analyticsLoaded) {
      location.reload();
    }
  }

  function buildBanner() {
    const banner = document.createElement('div');
    banner.className = 'cookie-banner';
    banner.id = 'cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-modal', 'false');
    banner.setAttribute('aria-labelledby', 'cookie-banner-title');
    banner.setAttribute('aria-describedby', 'cookie-banner-text');
    banner.innerHTML = [
      '<div class="cookie-banner__card">',
      '<p class="cookie-banner__title" id="cookie-banner-title">Cookies</p>',
      '<p class="cookie-banner__text" id="cookie-banner-text">We don&rsquo;t use advertising cookies. <a href="legal.html#legal-cookies">Cookies policy</a></p>',
      '<div class="cookie-banner__actions">',
      '<button type="button" class="cookie-banner__btn cookie-banner__btn--reject" data-cookie-preferences>Set preference</button>',
      '<button type="button" class="cookie-banner__btn cookie-banner__btn--accept" data-consent="granted">Accept</button>',
      '</div>',
      '</div>',
      '<div class="cookie-pref" id="cookie-pref" hidden>',
      '<div class="cookie-pref__backdrop" data-cookie-pref-close></div>',
      '<div class="cookie-pref__dialog" role="dialog" aria-modal="true" aria-labelledby="cookie-pref-title" aria-describedby="cookie-pref-text">',
      '<p class="cookie-banner__title" id="cookie-pref-title">Set preference</p>',
      '<p class="cookie-banner__text" id="cookie-pref-text">Google Analytics stays off until you accept. Accepting sets analytics cookies and sends Google which pages you open, plus browser and approximate location details. Rejecting keeps that off.</p>',
      '<div class="cookie-banner__actions">',
      '<button type="button" class="cookie-banner__btn cookie-banner__btn--reject" data-consent="denied">Reject</button>',
      '<button type="button" class="cookie-banner__btn cookie-banner__btn--accept" data-consent="granted">Accept</button>',
      '</div>',
      '</div>',
      '</div>',
    ].join('');

    banner.addEventListener('click', (event) => {
      if (event.target.closest('[data-cookie-preferences]')) {
        showPreferences();
        return;
      }

      if (event.target.closest('[data-cookie-pref-close]')) {
        hidePreferences();
        banner.querySelector('[data-cookie-preferences]')?.focus();
        return;
      }

      const button = event.target.closest('[data-consent]');

      if (!button || !banner.contains(button)) {
        return;
      }

      applyChoice(button.getAttribute('data-consent'));
    });

    banner.addEventListener('keydown', (event) => {
      const pref = document.getElementById('cookie-pref');
      const prefOpen = pref && !pref.hidden;

      if (event.key === 'Escape') {
        if (prefOpen) {
          event.preventDefault();
          hidePreferences();
          banner.querySelector('[data-cookie-preferences]')?.focus();
          return;
        }

        if (readConsent()) {
          hideBanner();
        }

        return;
      }

      if (!prefOpen || event.key !== 'Tab') {
        return;
      }

      const dialog = pref.querySelector('.cookie-pref__dialog');
      const focusable = [...dialog.querySelectorAll('button, a[href]')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!first || !last) {
        return;
      }

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    return banner;
  }

  function init() {
    document.addEventListener('click', (event) => {
      if (!event.target.closest('[data-cookie-settings]')) {
        return;
      }

      showBanner(true);
    });

    if (!readConsent()) {
      showBanner(false);
    }
  }

  if (readConsent() === 'granted') {
    loadAnalytics();
  } else {
    clearAnalyticsCookies();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
