const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobileLayoutQuery = window.matchMedia('(max-width: 900px)');

let stableViewportHeight = window.innerHeight;
let lastLayoutWidth = window.innerWidth;
let scrollTicking = false;

let marqueeLayoutTimer;
const marqueeAnimators = new Map();
const MARQUEE_DESKTOP_DURATIONS = [144000, 168000, 136000, 180000];
const MARQUEE_MOBILE_DURATIONS = [68000, 78000, 62000, 83000];
let marqueeScrollPauseTimer;

function refreshStableViewport() {
  stableViewportHeight = window.innerHeight;
  document.documentElement.style.setProperty('--vh', `${stableViewportHeight * 0.01}px`);

  const compactHeight = Math.min(stableViewportHeight * 0.25, 192);

  if (!mobileLayoutQuery.matches && document.querySelector('.hero:not(.hero--compact)')) {
    const rowHeight = stableViewportHeight * 0.25;
    document.documentElement.style.setProperty('--hero-height', `${stableViewportHeight}px`);
    document.documentElement.style.setProperty('--hero-row-height', `${rowHeight}px`);
  } else {
    document.documentElement.style.removeProperty('--hero-height');
    document.documentElement.style.removeProperty('--hero-row-height');
  }

  if (document.querySelector('.hero--compact')) {
    document.documentElement.style.setProperty('--hero-compact-height', `${compactHeight}px`);
  } else {
    document.documentElement.style.removeProperty('--hero-compact-height');
  }
}

function stopMarqueeAnimator(track) {
  const animator = marqueeAnimators.get(track);
  if (!animator) {
    return;
  }

  cancelAnimationFrame(animator.rafId);
  marqueeAnimators.delete(track);
}

function stopAllMarqueeAnimators() {
  marqueeAnimators.forEach((_, track) => stopMarqueeAnimator(track));
}

function getMarqueeDuration(track) {
  const row = track.closest('.marquee-row');
  const durations = mobileLayoutQuery.matches ? MARQUEE_MOBILE_DURATIONS : MARQUEE_DESKTOP_DURATIONS;

  if (!row?.parentElement) {
    return durations[0];
  }

  const index = [...row.parentElement.children].indexOf(row);
  return durations[index] ?? durations[0];
}

function getMarqueeDirection(track) {
  return track.closest('.marquee-row')?.classList.contains('marquee-row--ltr') ? 'ltr' : 'rtl';
}

function startJsMarquee(track, setWidth) {
  stopMarqueeAnimator(track);

  if (prefersReducedMotion || setWidth <= 0) {
    track.classList.remove('marquee-track--js');
    track.style.animation = '';
    track.style.transform = '';
    return;
  }

  const direction = getMarqueeDirection(track);
  const durationMs = getMarqueeDuration(track);
  const startTime = performance.now();
  let pausedAt = 0;
  let accumulatedPause = 0;
  let paused = false;

  track.classList.add('marquee-track--js');
  track.style.animation = 'none';

  function isPaused() {
    return paused || track.dataset.marqueePaused === 'true';
  }

  function tick(now) {
    const state = marqueeAnimators.get(track);
    if (!state) {
      return;
    }

    if (isPaused()) {
      if (!pausedAt) {
        pausedAt = now;
      }
    } else if (pausedAt) {
      accumulatedPause += now - pausedAt;
      pausedAt = 0;
    }

    const elapsed = Math.max(0, now - startTime - accumulatedPause);
    const progress = (elapsed % durationMs) / durationMs;
    const offset = direction === 'rtl'
      ? -progress * setWidth
      : -setWidth + progress * setWidth;

    track.style.transform = `translate3d(${offset}px, 0, 0)`;
    state.rafId = requestAnimationFrame(tick);
  }

  marqueeAnimators.set(track, {
    rafId: requestAnimationFrame(tick),
    setPaused(nextPaused) {
      const now = performance.now();

      if (nextPaused && !paused) {
        pausedAt = now;
      } else if (!nextPaused && pausedAt) {
        accumulatedPause += now - pausedAt;
        pausedAt = 0;
      }

      paused = nextPaused;
    },
  });
}

function syncMarqueeAnimation(track, setWidth) {
  track.style.setProperty('--marquee-shift', `-${setWidth}px`);

  if (mobileLayoutQuery.matches) {
    startJsMarquee(track, setWidth);
    return;
  }

  stopMarqueeAnimator(track);
  track.classList.remove('marquee-track--js');
  track.style.animation = '';
  track.style.transform = '';
}

function measureMarqueeRowHeight(hero, isCompact) {
  if (isCompact) {
    return parseFloat(getComputedStyle(hero).height) || 0;
  }

  if (mobileLayoutQuery.matches) {
    return stableViewportHeight * 0.25;
  }

  const rowHeight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hero-row-height'));
  return rowHeight || stableViewportHeight * 0.25;
}

function layoutMarqueeTrack(track) {
  const sets = [...track.querySelectorAll('.marquee-set')];
  if (sets.length < 2) {
    return;
  }

  const hero = track.closest('.hero');
  const isCompact = hero?.classList.contains('hero--compact');
  const rowHeight = measureMarqueeRowHeight(hero, isCompact);
  const letterHeight = Math.max(48, Math.round(rowHeight * 0.92));

  sets.forEach((set) => {
    set.style.flex = '0 0 auto';
    set.style.width = 'auto';
    set.style.minWidth = '0';

    set.querySelectorAll('.marquee-letter').forEach((img) => {
      if (mobileLayoutQuery.matches) {
        img.style.removeProperty('height');
        img.style.removeProperty('max-height');
      } else {
        img.style.height = `${letterHeight}px`;
        img.style.maxHeight = `${letterHeight}px`;
      }

      img.style.width = 'auto';
    });
  });

  track.style.width = 'auto';
  track.style.minWidth = '0';
  void sets[0].offsetWidth;

  const setWidth = Math.ceil(sets[0].getBoundingClientRect().width);
  if (setWidth <= 0) {
    return;
  }

  sets.forEach((set) => {
    set.style.flex = `0 0 ${setWidth}px`;
    set.style.width = `${setWidth}px`;
    set.style.minWidth = `${setWidth}px`;
  });

  track.style.width = `${setWidth * sets.length}px`;
  track.style.minWidth = `${setWidth * sets.length}px`;
  syncMarqueeAnimation(track, setWidth);
}

function layoutHeroMarquees() {
  document.querySelectorAll('.marquee-track').forEach(layoutMarqueeTrack);
}

function scheduleHeroMarqueeLayout() {
  clearTimeout(marqueeLayoutTimer);
  marqueeLayoutTimer = window.setTimeout(layoutHeroMarquees, 50);
}

function setMarqueesPaused(paused) {
  document.querySelectorAll('.marquee-track--js').forEach((track) => {
    if (paused) {
      track.dataset.marqueePaused = 'true';
    } else {
      delete track.dataset.marqueePaused;
    }

    const animator = marqueeAnimators.get(track);
    animator?.setPaused(paused);
  });
}

function initHeroMarquees() {
  if (!document.querySelector('.hero')) {
    return;
  }

  refreshStableViewport();
  scheduleHeroMarqueeLayout();

  document.querySelectorAll('.marquee-row').forEach((row) => {
    row.querySelectorAll('.marquee-letter').forEach((img) => {
      if (img.complete) {
        return;
      }

      img.addEventListener('load', scheduleHeroMarqueeLayout, { once: true });
      img.addEventListener('error', scheduleHeroMarqueeLayout, { once: true });
    });
  });

  window.addEventListener('scroll', () => {
    if (!mobileLayoutQuery.matches) {
      return;
    }

    setMarqueesPaused(true);
    clearTimeout(marqueeScrollPauseTimer);
    marqueeScrollPauseTimer = window.setTimeout(() => setMarqueesPaused(false), 120);
  }, { passive: true });

  window.addEventListener('pageshow', scheduleHeroMarqueeLayout);
  window.setTimeout(scheduleHeroMarqueeLayout, 100);
  window.setTimeout(scheduleHeroMarqueeLayout, 400);
  window.setTimeout(scheduleHeroMarqueeLayout, 1200);
}

refreshStableViewport();

window.addEventListener('orientationchange', () => {
  window.setTimeout(() => {
    stopAllMarqueeAnimators();
    refreshStableViewport();
    scheduleHeroMarqueeLayout();
  }, 150);
});

mobileLayoutQuery.addEventListener('change', () => {
  stopAllMarqueeAnimators();
  refreshStableViewport();
  scheduleHeroMarqueeLayout();
});

function buildRevealChars(textEl) {
  if (!textEl) return [];

  const raw = textEl.textContent.trim();
  textEl.textContent = '';

  // Screen-reader name: animated chars below are aria-hidden
  const srOnly = document.createElement('span');
  srOnly.className = 'visually-hidden';
  srOnly.textContent = raw;
  textEl.appendChild(srOnly);

  const chars = [];

  for (const char of raw) {
    const span = document.createElement('span');
    span.className = 'reveal-char';
    span.textContent = char;
    span.setAttribute('aria-hidden', 'true');
    textEl.appendChild(span);
    chars.push(span);
  }

  return chars;
}

function updateReveal(chars, textEl, sectionEl) {
  if (!textEl || !sectionEl || chars.length === 0) return 0;

  if (prefersReducedMotion) {
    chars.forEach((char) => char.classList.add('is-read'));
    return 1;
  }

  const sectionRect = sectionEl.getBoundingClientRect();
  const textRect = textEl.getBoundingClientRect();
  const viewportHeight = stableViewportHeight;

  let progress;

  if (textRect.top >= viewportHeight) {
    progress = 0;
  } else if (sectionRect.top <= 0) {
    progress = 1;
  } else {
    const endTextTop = Math.max(0, (viewportHeight - textRect.height) / 2);
    const range = viewportHeight - endTextTop;
    progress = range > 0 ? (viewportHeight - textRect.top) / range : 1;
    progress = Math.min(1, Math.max(0, progress));
  }

  const readCount = Math.floor(progress * chars.length);

  chars.forEach((char, index) => {
    char.classList.toggle('is-read', index < readCount);
  });

  return progress;
}

const statementSection = document.getElementById('statement');
const statementText = document.getElementById('statement-text');
const statementChars = buildRevealChars(statementText);

const tilesZone = document.getElementById('occasions');
const tilesPin = document.querySelector('.tiles-pin');
const tilesInner = document.querySelector('.tiles-inner');
const tilesIntro = document.getElementById('tiles-intro');
const tilesIntroChars = buildRevealChars(tilesIntro);
const tiles = [...document.querySelectorAll('.tile')];
const featuresSection = document.getElementById('features');

const desktopTilesQuery = window.matchMedia('(min-width: 901px)');

const lerp = (from, to, t) => from + (to - from) * t;

let tilesMetrics = null;

function measureTilesMetrics() {
  if (!tilesZone || !tilesPin || !tilesInner || !featuresSection) return;

  const viewportHeight = window.innerHeight;
  const sectionPad = parseFloat(getComputedStyle(featuresSection).paddingTop);

  tilesInner.style.gap = 'var(--tiles-gap-collapsed)';
  const collapsedInnerHeight = tilesInner.offsetHeight;
  const collapsedHeight = collapsedInnerHeight + sectionPad * 2;
  const collapsedGapPx = parseFloat(getComputedStyle(tilesInner).rowGap);

  tilesInner.style.gap = 'var(--tiles-gap-expanded)';
  const expandedInnerHeight = tilesInner.offsetHeight;
  const expandedPad = Math.max(0, (viewportHeight - expandedInnerHeight) / 2);
  const expandedGapPx = parseFloat(getComputedStyle(tilesInner).rowGap);
  const runway = Math.max(0, viewportHeight - collapsedHeight);

  tilesMetrics = {
    expandedHeight: viewportHeight,
    collapsedHeight,
    expandedPad,
    collapsedPad: sectionPad,
    expandedGapPx,
    collapsedGapPx,
    runway,
  };

  tilesInner.style.removeProperty('gap');
  tilesZone.style.height = `${viewportHeight + runway}px`;
}

function getTilesCompressProgress() {
  if (!tilesZone || !tilesMetrics || !desktopTilesQuery.matches) return 0;

  const rect = tilesZone.getBoundingClientRect();
  const { runway } = tilesMetrics;

  if (runway <= 0 || rect.top > 0) return 0;

  return Math.min(1, Math.max(0, -rect.top / runway));
}

function updateTilesCompress() {
  if (!tilesPin || !tilesInner) return;

  if (tilesZone) tilesZone.style.height = '';
  tilesPin.style.height = '';
  tilesPin.style.paddingTop = '';
  tilesPin.style.paddingBottom = '';
  tilesInner.style.removeProperty('gap');
}

function updateTilesEntrance(introProgress) {
  if (tiles.length === 0 || !tilesZone) return;

  if (!desktopTilesQuery.matches || prefersReducedMotion) {
    tiles.forEach((tile) => tile.classList.add('is-visible'));
    return;
  }

  if (introProgress < 1) {
    tiles.forEach((tile) => tile.classList.remove('is-visible'));
    return;
  }

  // Intro is complete — reveal tiles immediately. (Previously required extra
  // scroll past sectionTop===0, which left a long empty "Designed for..." state.)
  tiles.forEach((tile) => tile.classList.add('is-visible'));
}

function runScrollUpdates() {
  updateReveal(statementChars, statementText, statementSection);
  const tilesIntroProgress = updateReveal(tilesIntroChars, tilesIntro, tilesZone);
  updateTilesEntrance(tilesIntroProgress);
  updateTilesCompress();
}

function onScroll() {
  if (scrollTicking) {
    return;
  }

  scrollTicking = true;
  requestAnimationFrame(() => {
    scrollTicking = false;
    runScrollUpdates();
  });
}

function onResize() {
  const width = window.innerWidth;

  if (width !== lastLayoutWidth) {
    lastLayoutWidth = width;
    refreshStableViewport();
    scheduleHeroMarqueeLayout();
    measureTilesMetrics();
    remeasureFloatingCta();
  }

  runScrollUpdates();
}

function remeasureFloatingCta() {
  if (!ctaFloatWrap) {
    return;
  }

  measureCtaMetrics();

  if (ctaFloatWrap.classList.contains('is-floating')) {
    pinFloatingPosition(true);
  }

  updateCtaFloat();
}

if (tilesZone && tilesPin && tilesInner) {
  measureTilesMetrics();
  window.addEventListener('resize', onResize);
}

window.addEventListener('scroll', onScroll, { passive: true });
runScrollUpdates();

/* Header menu */
const menuChip = document.getElementById('menu-chip');
const menuBtn = document.querySelector('.menu-btn');
const siteNav = document.getElementById('site-nav');

let menuAnimating = false;

function isShapeExpanded() {
  return menuChip?.classList.contains('is-shape-expanded') ?? false;
}

function updateMenuA11y(expanded) {
  if (!menuBtn) return;
  menuBtn.setAttribute('aria-expanded', String(expanded));
  menuBtn.setAttribute('aria-label', expanded ? 'Close menu' : 'Open menu');
}

function waitForTransition(element, propertyName, callback) {
  if (prefersReducedMotion) {
    callback();
    return;
  }

  let done = false;

  const finish = () => {
    if (done) return;
    done = true;
    element.removeEventListener('transitionend', onEnd);
    clearTimeout(fallback);
    callback();
  };

  const onEnd = (event) => {
    if (event.target !== element || event.propertyName !== propertyName) return;
    finish();
  };

  const fallback = window.setTimeout(finish, 900);

  element.addEventListener('transitionend', onEnd);
}

function waitForShapeExpand(callback) {
  if (prefersReducedMotion) {
    callback();
    return;
  }

  let widthDone = false;
  let heightDone = false;

  const maybeFinish = () => {
    if (widthDone && heightDone) callback();
  };

  waitForTransition(menuChip, 'width', () => {
    widthDone = true;
    maybeFinish();
  });

  waitForTransition(siteNav, 'grid-template-rows', () => {
    heightDone = true;
    maybeFinish();
  });
}

function waitForShapeCollapse(callback) {
  waitForShapeExpand(callback);
}

function openMenu() {
  if (!menuChip || !siteNav || menuAnimating || isShapeExpanded()) return;

  if (prefersReducedMotion) {
    siteNav.hidden = false;
    menuChip.classList.add('is-shape-expanded', 'is-open');
    updateMenuA11y(true);
    return;
  }

  menuAnimating = true;
  siteNav.hidden = false;
  menuChip.classList.add('is-shape-expanded');
  updateMenuA11y(true);

  waitForShapeExpand(() => {
    menuChip.classList.add('is-open');
    waitForTransition(siteNav, 'opacity', () => {
      menuAnimating = false;
    });
  });
}

function closeMenu() {
  if (!menuChip || !siteNav || menuAnimating || !isShapeExpanded()) return;

  if (prefersReducedMotion) {
    menuChip.classList.remove('is-shape-expanded', 'is-open');
    siteNav.hidden = true;
    updateMenuA11y(false);
    return;
  }

  menuAnimating = true;
  menuChip.classList.remove('is-open');
  menuChip.classList.add('is-closing');

  waitForShapeCollapse(() => {
    menuChip.classList.remove('is-shape-expanded', 'is-closing');
    siteNav.hidden = true;
    updateMenuA11y(false);
    menuAnimating = false;
  });
}

if (menuChip && menuBtn && siteNav) {
  menuBtn.addEventListener('click', () => {
    if (isShapeExpanded()) {
      closeMenu();
      return;
    }

    openMenu();
  });

  document.addEventListener('click', (event) => {
    if (!isShapeExpanded()) return;
    if (menuChip.contains(event.target)) return;
    closeMenu();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });
}


/* Floating CTA — viewport anchor when scrolling up, never below original position */
const actionCta = document.getElementById('action-cta');
const ctaFloatWrap = document.getElementById('action-cta-float-wrap');
const ctaButton = document.getElementById('cta-button');
const ctaAnchor = document.getElementById('action-cta-anchor');
const ctaDismiss = document.getElementById('cta-dismiss');
const siteFooter = document.querySelector('.site-footer');

let ctaSeen = false;
let ctaDismissed = false;
let ctaFloatBottom = 0;
let originalButtonDocBottom = 0;
let footerInView = false;

function measureCtaMetrics() {
  if (!ctaFloatWrap || ctaFloatWrap.classList.contains('is-floating')) return;

  const section = ctaFloatWrap.closest('section');
  if (!section) return;

  const sectionRect = section.getBoundingClientRect();
  const wrapRect = ctaFloatWrap.getBoundingClientRect();
  ctaFloatBottom = Math.max(0, sectionRect.bottom - wrapRect.bottom);
  originalButtonDocBottom = wrapRect.bottom + window.scrollY;
  document.documentElement.style.setProperty('--cta-float-bottom', `${ctaFloatBottom}px`);
}

function pinFloatingPosition(useAnchor = false) {
  if (!ctaFloatWrap || !actionCta) return;

  // Prefer the button's laid-out width; ceil avoids subpixel squeeze/wrap when fixed.
  const width = Math.ceil(
    (ctaButton?.getBoundingClientRect().width || ctaFloatWrap.offsetWidth)
  );
  let left;

  if (useAnchor) {
    const ctaRect = actionCta.getBoundingClientRect();
    left = ctaRect.left + (ctaRect.width - width) / 2;
  } else {
    left = ctaFloatWrap.getBoundingClientRect().left;
  }

  document.documentElement.style.setProperty('--cta-float-left', `${left}px`);
  document.documentElement.style.setProperty('--cta-float-width', `${width}px`);
}

function unpinCtaFloat() {
  if (!ctaFloatWrap || !ctaAnchor) {
    return;
  }

  ctaFloatWrap.classList.remove('is-floating');
  ctaAnchor.style.height = '0';
}

function updateCtaFloat() {
  if (!ctaSeen || ctaDismissed || !ctaFloatWrap || !ctaAnchor || !originalButtonDocBottom) return;

  if (footerInView) {
    unpinCtaFloat();
    return;
  }

  const viewportHeight = stableViewportHeight;
  const stickyLine = viewportHeight - ctaFloatBottom;
  const floatDocBottom = window.scrollY + viewportHeight - ctaFloatBottom;
  const canFloat = floatDocBottom <= originalButtonDocBottom + 1;

  const naturalBottom = ctaFloatWrap.classList.contains('is-floating')
    ? ctaAnchor.getBoundingClientRect().bottom
    : ctaFloatWrap.getBoundingClientRect().bottom;

  const shouldFloat = canFloat && (
    naturalBottom >= viewportHeight ||
    naturalBottom > stickyLine
  );

  if (shouldFloat && !ctaFloatWrap.classList.contains('is-floating')) {
    pinFloatingPosition(false);
    ctaAnchor.style.height = `${ctaFloatWrap.offsetHeight}px`;
    ctaFloatWrap.classList.add('is-floating');
  } else if (!shouldFloat && ctaFloatWrap.classList.contains('is-floating')) {
    unpinCtaFloat();
  }
}

function dismissCtaFloat() {
  if (!ctaFloatWrap || !ctaAnchor) return;

  ctaDismissed = true;
  unpinCtaFloat();
}

if (siteFooter) {
  const footerObserver = new IntersectionObserver(
    (entries) => {
      footerInView = entries.some((entry) => entry.isIntersecting);
      updateCtaFloat();
    },
    { threshold: 0 }
  );

  footerObserver.observe(siteFooter);
}

if (ctaButton && actionCta && ctaFloatWrap) {
  const ctaObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        ctaSeen = true;
        measureCtaMetrics();
        updateCtaFloat();
        ctaObserver.disconnect();
      }
    },
    { threshold: 0.35 }
  );

  ctaObserver.observe(ctaButton);

  ctaDismiss?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    dismissCtaFloat();
  });

  window.addEventListener('scroll', updateCtaFloat, { passive: true });
}


function initLegalTiles() {
  const tiles = document.querySelectorAll('.legal-tile');
  if (!tiles.length) {
    return;
  }

  function openFromHash() {
    const id = window.location.hash.slice(1);
    if (!id) {
      return;
    }

    const tile = document.getElementById(id);
    if (tile?.classList.contains('legal-tile')) {
      tile.open = true;
      window.setTimeout(() => {
        tile.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }, 50);
    }
  }

  document.querySelectorAll('a[href^="#legal-"]').forEach((link) => {
    link.addEventListener('click', () => {
      const id = link.getAttribute('href')?.slice(1);
      const tile = id ? document.getElementById(id) : null;
      if (tile) {
        tile.open = true;
      }
    });
  });

  openFromHash();
  window.addEventListener('hashchange', openFromHash);
}

initLegalTiles();
initHeroMarquees();

function initScrollHint() {
  const hint = document.getElementById('scroll-hint');
  const hero = document.querySelector('.hero:not(.hero--compact)');

  if (!hint || !hero) {
    return;
  }

  const update = () => {
    const hidden = window.scrollY > 32;
    hint.classList.toggle('is-hidden', hidden);
    hint.setAttribute('aria-hidden', hidden ? 'true' : 'false');
  };

  window.addEventListener('scroll', update, { passive: true });
  update();
}

initScrollHint();

function initGalleryCaptions() {
  const cards = [...document.querySelectorAll('.gallery-card')];
  if (!cards.length) {
    return;
  }

  const hoverable = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function syncTitleSize(item) {
    const title = item.querySelector('.gallery-title');
    if (!title) {
      return;
    }

    item.style.setProperty('--gallery-title-size', `${title.offsetHeight}px`);
  }

  function renderCard(card) {
    const open = card.classList.contains('is-pinned') || card.classList.contains('is-hover');
    card.classList.toggle('is-open', open);
    card.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function closeCard(card) {
    card.classList.remove('is-pinned', 'is-hover');
    renderCard(card);
  }

  const titleObserver = new ResizeObserver((entries) => {
    entries.forEach((entry) => {
      const item = entry.target.closest('.gallery-item');
      if (item) {
        syncTitleSize(item);
      }
    });
  });

  cards.forEach((card) => {
    const item = card.closest('.gallery-item');
    if (!item) {
      return;
    }

    syncTitleSize(item);
    const title = item.querySelector('.gallery-title');
    if (title) {
      titleObserver.observe(title);
    }

    if (hoverable) {
      card.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'touch') {
          return;
        }

        card.classList.add('is-hover');
        renderCard(card);
      });

      card.addEventListener('pointerleave', () => {
        card.classList.remove('is-hover');
        renderCard(card);
      });
    }

    card.addEventListener('focus', () => {
      if (!card.matches(':focus-visible')) {
        return;
      }

      card.classList.add('is-hover');
      renderCard(card);
    });

    card.addEventListener('blur', () => {
      card.classList.remove('is-hover');
      renderCard(card);
    });

    card.addEventListener('click', () => {
      const pinned = !card.classList.contains('is-pinned');

      if (pinned) {
        cards.forEach((other) => {
          if (other !== card) {
            closeCard(other);
          }
        });
        card.classList.add('is-pinned');
      } else {
        card.classList.remove('is-pinned', 'is-hover');
      }

      renderCard(card);
    });
  });

  document.addEventListener('click', (event) => {
    if (event.target.closest('.gallery-card')) {
      return;
    }

    cards.forEach(closeCard);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') {
      return;
    }

    cards.forEach(closeCard);
  });

  document.fonts?.ready.then(() => {
    cards.forEach((card) => {
      const item = card.closest('.gallery-item');
      if (item) {
        syncTitleSize(item);
      }
    });
  });
}

initGalleryCaptions();

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatShapePrice(price) {
  if (!price || price.currency !== 'GBP' || !Number.isInteger(price.amount)) {
    return '';
  }

  const pounds = price.amount / 100;

  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: Number.isInteger(pounds) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(pounds);
}

function shapeImageUrl(shape) {
  try {
    const parsed = new URL(shape?.image?.url);
    const host = parsed.hostname;

    if (parsed.protocol !== 'https:') {
      return '';
    }

    if (host === 'app.pictureletters.com' || host.endsWith('.r2.cloudflarestorage.com')) {
      return parsed.href;
    }
  } catch {
    return '';
  }

  return '';
}

function shapeTilesHtml(shapes) {
  return shapes.map((shape) => {
    const name = String(shape.name || '').trim();
    const price = formatShapePrice(shape.price);
    const imageUrl = shapeImageUrl(shape);
    const alt = String(shape.image?.alt || name).trim();
    const image = imageUrl
      ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" />`
      : '';

    return `<article class="shape-tile">
      ${image}
      <p class="shape-tile-meta">
        <span class="shape-tile-name">${escapeHtml(name)}</span>
        <span class="shape-tile-price">${escapeHtml(price)}</span>
      </p>
    </article>`;
  }).join('');
}

function renderShapeMarquee(shapes) {
  const track = document.getElementById('shapes-track');
  if (!track) {
    return;
  }

  const named = shapes
    .filter((shape) => shape && String(shape.name || '').trim())
    .sort((a, b) => {
      const orderA = Number.isFinite(Number(a.sortOrder)) ? Number(a.sortOrder) : 0;
      const orderB = Number.isFinite(Number(b.sortOrder)) ? Number(b.sortOrder) : 0;
      if (orderA !== orderB) {
        return orderA - orderB;
      }
      return String(a.name).localeCompare(String(b.name), 'en');
    });

  if (!named.length) {
    track.innerHTML = '<p class="shapes-status">Shapes are unavailable right now.</p>';
    return;
  }

  const tiles = shapeTilesHtml(named);
  track.innerHTML = `<div class="shapes-set">${tiles}</div><div class="shapes-set" aria-hidden="true">${tiles}</div>`;
  track.classList.add('is-ready');
}

async function loadCatalogueShapes() {
  const urls = ['/api/catalogue', 'https://app.pictureletters.com/api/catalogue'];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    for (const url of urls) {
      try {
        const response = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!response.ok) {
          continue;
        }

        const data = await response.json();
        const shapes = Array.isArray(data.shapes) ? data.shapes : [];
        if (shapes.some((shape) => shape && String(shape.name || '').trim())) {
          return shapes;
        }
      } catch {
        // Try the next source. The public API blocks localhost, so the draft server proxies it.
      }
    }

    if (attempt === 0) {
      await new Promise((resolve) => {
        window.setTimeout(resolve, 600);
      });
    }
  }

  return [];
}

async function initCatalogue() {
  const countEl = document.getElementById('shape-count');
  const track = document.getElementById('shapes-track');
  const shapes = await loadCatalogueShapes();
  const count = shapes.filter((shape) => shape && String(shape.name || '').trim()).length;

  if (count > 0 && countEl) {
    countEl.textContent = `${count} ${count === 1 ? 'shape' : 'shapes'}`;
  }

  layoutHeroPoints();

  if (count > 0) {
    renderShapeMarquee(shapes);
    return;
  }

  if (track && !track.classList.contains('is-ready')) {
    track.innerHTML = '<p class="shapes-status">Shapes are unavailable right now.</p>';
  }
}

let heroPointsTimer;

function layoutHeroPoints() {
  const bar = document.querySelector('.hero-points');
  const track = bar?.querySelector('.hero-points-track');
  const set = track?.querySelector('.hero-points-set:not([data-clone])');

  if (!bar || !track || !set) {
    return;
  }

  track.classList.remove('is-scrolling');
  bar.classList.remove('is-scrolling');
  track.classList.add('is-spread');
  track.querySelectorAll('[data-clone]').forEach((node) => node.remove());

  const overflows = set.scrollWidth > bar.clientWidth + 1;

  if (!overflows) {
    return;
  }

  track.classList.remove('is-spread');

  if (!prefersReducedMotion) {
    const clone = set.cloneNode(true);
    clone.dataset.clone = 'true';
    clone.setAttribute('aria-hidden', 'true');
    clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    track.appendChild(clone);
  }

  track.classList.add('is-scrolling');
  bar.classList.add('is-scrolling');

  if (!prefersReducedMotion) {
    const distance = set.getBoundingClientRect().width;
    track.style.setProperty('--hero-points-duration', `${Math.max(14, distance / 32).toFixed(1)}s`);
  }
}

function initHeroPoints() {
  if (!document.querySelector('.hero-points')) {
    return;
  }

  layoutHeroPoints();
  window.addEventListener('resize', () => {
    window.clearTimeout(heroPointsTimer);
    heroPointsTimer = window.setTimeout(layoutHeroPoints, 50);
  });

  if (document.fonts?.ready) {
    document.fonts.ready.then(layoutHeroPoints);
  }
}

initHeroPoints();
initCatalogue();