const CATALOGUE_URL = 'https://app.pictureletters.com/api/catalogue';
const TAGS_URL = 'https://app.pictureletters.com/letters/select';

export async function loadCatalogue() {
  // Signed photo URLs expire. Fetch them for this response only.
  const [response, tagsBySlug] = await Promise.all([
    fetch(CATALOGUE_URL, {
      headers: { Accept: 'application/json' },
      cf: { cacheTtl: 0 },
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
  const storeImage = normalizeStoreImage(shape.storeImage, name);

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
    storeImage,
    sortOrder: Number.isFinite(Number(shape.sortOrder)) ? Number(shape.sortOrder) : 0,
  };
}

function normalizeStoreImage(store, name) {
  if (!store || typeof store !== 'object') {
    return null;
  }

  const url = safeImageUrl(store.url);

  if (!url) {
    return null;
  }

  return {
    url,
    width: positiveInt(store.width),
    height: positiveInt(store.height),
    alt: cleanText(store.alt, 160) || `${name} in situ`,
  };
}

function compareShapes(a, b) {
  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }

  return a.name.localeCompare(b.name, 'en');
}

function renderCard(shape) {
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

  const photoClass = shape.storeImage ? ' shape-card--photo' : '';

  return `<article class="shape-card${photoClass}"${slugAttr}${priceAttr}${tagsAttr}>
      <div class="shape-card__media">${renderMedia(shape)}</div>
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

function renderMedia(shape) {
  const photo = shape.storeImage
    ? `<img class="shape-card__photo" src="${escapeHtml(shape.storeImage.url)}" alt="${escapeHtml(shape.storeImage.alt)}"${sizeAttrs(shape.storeImage.width, shape.storeImage.height)} loading="lazy" decoding="async" />`
    : '';
  const outline = shape.imageUrl
    ? `<img class="shape-card__outline" src="${escapeHtml(shape.imageUrl)}" alt="${escapeHtml(shape.alt)}"${sizeAttrs(shape.width, shape.height)} loading="lazy" decoding="async"${photo ? ' aria-hidden="true"' : ''} />`
    : '';

  if (!photo && !outline) {
    return '';
  }

  return `<button type="button" class="shape-card__open" data-open aria-haspopup="dialog" aria-label="View ${escapeHtml(shape.name)}"${aspectStyle(shape.storeImage)}>${photo}${outline}</button>`;
}

function aspectStyle(storeImage) {
  if (!storeImage) {
    return '';
  }

  if (storeImage.width && storeImage.height) {
    return ` style="aspect-ratio: ${storeImage.width} / ${storeImage.height}"`;
  }

  return ' style="aspect-ratio: 4 / 3"';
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
  if (typeof value === 'string') {
    const path = value.trim();

    if (/^\/assets\/[A-Za-z0-9._/-]+$/.test(path) && !path.includes('..')) {
      return path;
    }
  }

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

function sizeAttrs(width, height) {
  const attrs = [];

  if (width) {
    attrs.push(` width="${width}"`);
  }

  if (height) {
    attrs.push(` height="${height}"`);
  }

  return attrs.join('');
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
