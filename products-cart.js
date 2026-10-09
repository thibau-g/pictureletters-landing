import { readCookie, withReferralQuery } from './referral.js';

const SELECT_URL = 'https://app.pictureletters.com/letters/select';
const STORAGE_KEY = 'pl-cart';
const MAX_SHAPES = 40;

const catalogue = document.querySelector('#catalogue');
const bar = document.querySelector('#cart-bar');
const shapesEl = document.querySelector('#cart-shapes');
const totalEl = document.querySelector('#cart-total');
const continueLink = document.querySelector('#cart-continue');

if (catalogue && bar && shapesEl && totalEl && continueLink) {
  const cards = new Map();

  catalogue.querySelectorAll('.shape-card[data-slug]').forEach((card) => {
    const slug = card.getAttribute('data-slug');
    const price = Number(card.getAttribute('data-price'));

    if (!slug) {
      return;
    }

    cards.set(slug, {
      card,
      name: card.querySelector('.shape-card__name')?.textContent || slug,
      image: card.querySelector('.shape-card__media img')?.currentSrc
        || card.querySelector('.shape-card__media img')?.getAttribute('src')
        || '',
      price: Number.isInteger(price) ? price : 0,
    });
  });

  let cart = loadCart().filter((slug) => cards.has(slug));
  const selectedTags = new Set();
  const search = document.querySelector('#shape-search');
  const tagBar = document.querySelector('#catalogue-tags');
  const empty = document.querySelector('#catalogue-empty');

  if (tagBar) {
    const names = new Set();

    cards.forEach(({ card }) => {
      cardTags(card).forEach((tag) => names.add(tag));
    });

    const tags = [...names].sort((a, b) => a.localeCompare(b, 'en'));

    if (tags.length) {
      tagBar.hidden = false;
      tagBar.innerHTML = tags
        .map(
          (tag) =>
            `<button type="button" class="catalogue-tag" data-tag="${escapeAttr(tag)}" aria-pressed="false">${escapeText(tag)}</button>`,
        )
        .join('');

      tagBar.addEventListener('click', (event) => {
        const button = event.target.closest('[data-tag]');

        if (!button) {
          return;
        }

        const tag = button.getAttribute('data-tag');

        if (!tag) {
          return;
        }

        if (selectedTags.has(tag)) {
          selectedTags.delete(tag);
          button.setAttribute('aria-pressed', 'false');
        } else {
          selectedTags.add(tag);
          button.setAttribute('aria-pressed', 'true');
        }

        applyFilters();
      });
    }
  }

  search?.addEventListener('input', applyFilters);

  catalogue.addEventListener('click', (event) => {
    const button = event.target.closest('[data-add], [data-remove]');

    if (!button || button.disabled) {
      return;
    }

    const card = button.closest('.shape-card');
    const slug = card?.getAttribute('data-slug');

    if (!slug || !cards.has(slug)) {
      return;
    }

    if (button.hasAttribute('data-add')) {
      if (cart.length >= MAX_SHAPES) {
        return;
      }

      cart.push(slug);
    } else {
      const index = cart.lastIndexOf(slug);

      if (index !== -1) {
        cart.splice(index, 1);
      }
    }

    saveCart(cart);
    render();
  });

  render();

  function applyFilters() {
    const query = search?.value.trim().toLowerCase() || '';
    let visible = 0;

    cards.forEach(({ card }) => {
      const tags = cardTags(card);
      const name = card.querySelector('.shape-card__name')?.textContent || '';
      const slug = card.getAttribute('data-slug') || '';
      const haystack = [name, slug, ...tags].join(' ').toLowerCase();
      const matchesQuery = query === '' || haystack.includes(query);
      const matchesTags = selectedTags.size === 0 || tags.some((tag) => selectedTags.has(tag));
      const show = matchesQuery && matchesTags;

      card.hidden = !show;

      if (show) {
        visible += 1;
      }
    });

    if (empty) {
      empty.hidden = visible !== 0;
    }
  }

  function render() {
    const counts = new Map();

    for (const slug of cart) {
      counts.set(slug, (counts.get(slug) || 0) + 1);
    }

    const full = cart.length >= MAX_SHAPES;

    cards.forEach(({ card }, slug) => {
      const count = counts.get(slug) || 0;
      const addButton = card.querySelector('.shape-card__add');
      const qty = card.querySelector('[data-qty]');
      const countNode = card.querySelector('[data-count]');
      const another = card.querySelector('.shape-card__qty [data-add]');

      if (countNode) {
        countNode.textContent = String(count);
      }

      if (addButton) {
        addButton.hidden = count > 0;
        addButton.disabled = full;
      }

      if (qty) {
        qty.hidden = count === 0;
      }

      if (another) {
        another.disabled = full;
      }
    });

    const pounds = cart.reduce((sum, slug) => sum + (cards.get(slug)?.price || 0), 0);
    const icons = cart.flatMap((slug) => {
      const item = cards.get(slug);

      if (!item?.image) {
        return [];
      }

      const img = document.createElement('img');
      img.src = item.image;
      img.alt = item.name;
      img.decoding = 'async';

      return [img];
    });

    shapesEl.replaceChildren(...icons);
    totalEl.textContent = formatPounds(pounds);
    bar.hidden = cart.length === 0;
    document.body.classList.toggle('has-cart-bar', cart.length > 0);
    continueLink.href = continueHref(cart);
  }
}

function continueHref(slugs) {
  const url = new URL(SELECT_URL);
  url.searchParams.set('shapes', slugs.join(','));

  const code = readCookie(document.cookie);

  return withReferralQuery(url.href, code || null);
}

function loadCart() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '[]');

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter((slug) => typeof slug === 'string' && slug).slice(0, MAX_SHAPES);
  } catch {
    return [];
  }
}

function saveCart(cart) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
}

function cardTags(card) {
  const raw = card.getAttribute('data-tags');

  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((tag) => typeof tag === 'string') : [];
  } catch {
    return [];
  }
}

function escapeText(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeAttr(value) {
  return escapeText(value).replaceAll('"', '&quot;');
}

function formatPounds(pence) {
  const pounds = pence / 100;

  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: Number.isInteger(pounds) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(pounds);
}
