const CATALOGUE_URL = 'https://app.pictureletters.com/api/catalogue';
const TAGS_URL = 'https://app.pictureletters.com/letters/select';
const CATALOGUE_CACHE = new Request('https://pictureletters.com/catalogue-cache/v4');

export async function loadCatalogue() {
  const cacheKey = CATALOGUE_CACHE;

  try {
    const hit = await caches.default.match(cacheKey);
    if (hit) {
      const cached = await hit.json();
      if (cached && Array.isArray(cached.shapes)) {
        return cached;
      }
    }
  } catch {
    // The cache is a shortcut. A miss or a bad entry falls through to the app.
  }

  const [response, tagsBySlug] = await Promise.all([
    fetch(CATALOGUE_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    }),
    loadTagsBySlug(),
  ]);

  if (!response.ok) {
    throw new Error(`Catalogue responded ${response.status}`);
  }

  const data = await response.json();

  if (!data || !Array.isArray(data.shapes)) {
    throw new Error('Catalogue payload was not a shape list');
  }

  attachTags(data, tagsBySlug);

  try {
    await caches.default.put(
      cacheKey,
      new Response(JSON.stringify(data), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=300',
        },
      }),
    );
  } catch {
    // Serving the fresh payload still works if the cache cannot store it.
  }

  return data;
}

export function renderCatalogue(data) {
  const cards = (Array.isArray(data?.shapes) ? data.shapes : [])
    .map(normalizeShape)
    .filter(Boolean)
    .sort(compareShapes)
    .map((shape) => renderCard(shape))
    .join('');

  if (!cards) {
    return statusHtml('No shapes are on the website yet.');
  }

  return cards;
}

export function catalogueStatus(message) {
  return statusHtml(message);
}

function normalizeShape(shape) {
  if (!shape || typeof shape !== 'object') {
    return null;
  }

  const name = cleanText(shape.name, 120);
  if (!name) {
    return null;
  }

  const width = positiveInt(shape.image?.width);
  const height = positiveInt(shape.image?.height);
  const imageUrl = safeImageUrl(shape.image?.url);

  const amount = shape.price?.currency === 'GBP' && Number.isInteger(shape.price.amount)
    ? shape.price.amount
    : null;

  return {
    id: cleanText(shape.id, 80) || name,
    slug: shapeSlug(shape),
    tags: cleanTags(shape.tags),
    name,
    description: cleanText(shape.description, 400),
    price: formatPrice(shape.price),
    amount,
    imageUrl,
    width,
    height,
    alt: cleanText(shape.image?.alt, 160) || name,
    sortOrder: Number.isFinite(Number(shape.sortOrder)) ? Number(shape.sortOrder) : 0,
  };
}

function compareShapes(a, b) {
  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }

  return a.name.localeCompare(b.name, 'en');
}

function renderCard(shape) {
  const image = shape.imageUrl
    ? `<img src="${escapeHtml(shape.imageUrl)}" alt="${escapeHtml(shape.alt)}"${sizeAttrs(shape)} loading="lazy" decoding="async" />`
    : '';
  const description = shape.description
    ? `<p class="shape-card__text">${escapeHtml(shape.description)}</p>`
    : '';
  const price = shape.price
    ? `<p class="shape-card__price">${escapeHtml(shape.price)}</p>`
    : '';
  const actions = shape.slug
    ? `<div class="shape-card__actions">
        <button type="button" class="shape-card__add" data-add>Add to cart</button>
        <div class="shape-card__qty" data-qty hidden>
          <button type="button" class="shape-card__qty-btn" data-remove aria-label="Remove one ${escapeHtml(shape.name)}">−</button>
          <span class="shape-card__count" data-count>0</span>
          <button type="button" class="shape-card__qty-btn" data-add aria-label="Add another ${escapeHtml(shape.name)}">+</button>
        </div>
      </div>`
    : '';
  const slugAttr = shape.slug ? ` data-slug="${escapeHtml(shape.slug)}"` : '';
  const priceAttr = shape.amount == null ? '' : ` data-price="${shape.amount}"`;
  const tagsAttr = shape.tags.length
    ? ` data-tags="${escapeHtml(JSON.stringify(shape.tags))}"`
    : '';

  return `<article class="shape-card"${slugAttr}${priceAttr}${tagsAttr}>
      <div class="shape-card__media">${image}</div>
      <div class="shape-card__body">
        <div class="shape-card__title">
          <span class="shape-card__name">${escapeHtml(shape.name)}</span>
          ${price}
        </div>
        ${description}
        ${actions}
      </div>
    </article>`;
}

function statusHtml(message) {
  return `<p class="catalogue-status">${escapeHtml(message)}</p>`;
}

async function loadTagsBySlug() {
  try {
    const response = await fetch(TAGS_URL, {
      headers: { Accept: 'text/html' },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return {};
    }

    const html = await response.text();
    const match = html.match(/data-page="([^"]+)"/);

    if (!match) {
      return {};
    }

    const page = JSON.parse(decodeHtml(match[1]));
    const letters = page?.props?.letters;

    if (!Array.isArray(letters)) {
      return {};
    }

    const tagsBySlug = {};

    for (const letter of letters) {
      if (!letter || typeof letter.id !== 'string' || !Array.isArray(letter.tags)) {
        continue;
      }

      const tags = letter.tags.filter((tag) => typeof tag === 'string' && tag.trim());

      if (tags.length) {
        tagsBySlug[letter.id] = tags;
      }
    }

    return tagsBySlug;
  } catch {
    return {};
  }
}

function attachTags(data, tagsBySlug) {
  for (const shape of data.shapes) {
    const slug = shapeSlug(shape);
    const tags = tagsBySlug[slug];

    if (tags) {
      shape.tags = tags;
    }
  }
}

function decodeHtml(value) {
  return value
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&#039;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

function cleanTags(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((tag) => cleanText(tag, 40)).filter(Boolean);
}

function shapeSlug(shape) {
  return cleanSlug(shape.slug) || slugFromImageUrl(shape.image?.url);
}

function cleanSlug(value) {
  if (typeof value !== 'string') {
    return '';
  }

  const slug = value.trim();
  return /^[A-Za-z0-9]+$/.test(slug) ? slug : '';
}

function slugFromImageUrl(value) {
  try {
    const url = new URL(value);
    const parts = url.pathname.split('/').filter(Boolean);
    const letters = parts.indexOf('letters');

    if (letters !== -1 && parts[letters + 1]) {
      return cleanSlug(parts[letters + 1].replace(/\.svg$/i, ''));
    }

    const stored = parts.indexOf('letter-shapes');

    if (stored !== -1) {
      return cleanSlug(parts[stored + 1]);
    }
  } catch {
    return '';
  }

  return '';
}

function formatPrice(price) {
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

function safeImageUrl(value) {
  return safeHttpsUrl(
    value,
    (hostname) =>
      hostname === 'app.pictureletters.com' ||
      hostname.endsWith('.r2.cloudflarestorage.com'),
  );
}

function safeHttpsUrl(value, allowHost) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !allowHost(url.hostname)) {
      return '';
    }
    return url.href;
  } catch {
    return '';
  }
}

function cleanText(value, max) {
  if (typeof value !== 'string') {
    return '';
  }

  const text = value.replace(/\s+/g, ' ').trim();
  return text.slice(0, max);
}

function positiveInt(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    return null;
  }
  return Math.round(number);
}

function sizeAttrs(shape) {
  if (!shape.width || !shape.height) {
    return '';
  }
  return ` width="${shape.width}" height="${shape.height}"`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
