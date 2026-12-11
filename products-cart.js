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
  const boot = () => {
  const cards = new Map();

  catalogue.querySelectorAll('.shape-card[data-slug]').forEach((card) => {
    const slug = card.getAttribute('data-slug');
    const price = Number(card.getAttribute('data-price'));

    if (!slug) {
      return;
    }

    const outline = card.querySelector('.shape-card__outline');

    cards.set(slug, {
      card,
      name: card.querySelector('.shape-card__name')?.textContent || slug,
      image: outline?.currentSrc || outline?.getAttribute('src') || '',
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

  const dialog = document.querySelector('#shape-dialog');
  const dialogImages = document.querySelector('#shape-dialog-images');
  const dialogName = document.querySelector('#shape-dialog-name');
  const dialogPrice = document.querySelector('#shape-dialog-price');
  const dialogText = document.querySelector('#shape-dialog-text');
  const dialogAdd = document.querySelector('#shape-dialog-add');
  const dialogQty = document.querySelector('#shape-dialog-qty');
  const dialogCount = document.querySelector('#shape-dialog-count');
  const dialogRemove = document.querySelector('#shape-dialog-remove');
  const dialogAnother = document.querySelector('#shape-dialog-another');
  const dialogClose = document.querySelector('#shape-dialog-close');

  catalogue.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-open]');

    if (!opener || !catalogue.contains(opener)) {
      return;
    }

    const card = opener.closest('.shape-card');

    if (card) {
      openDialog(card);
    }
  });

  dialogClose?.addEventListener('click', () => {
    dialog?.close();
  });

  dialog?.addEventListener('click', (event) => {
    if (event.target !== dialog) {
      return;
    }

    const box = dialog.getBoundingClientRect();
    const inside = event.clientX >= box.left
      && event.clientX <= box.right
      && event.clientY >= box.top
      && event.clientY <= box.bottom;

    if (!inside) {
      dialog.close();
    }
  });

  dialog?.addEventListener('close', () => {
    dialogImages?.replaceChildren();

    if (dialogName) {
      dialogName.textContent = '';
    }

    if (dialogPrice) {
      dialogPrice.textContent = '';
      dialogPrice.hidden = true;
    }

    if (dialogText) {
      dialogText.textContent = '';
      dialogText.hidden = true;
    }

    delete dialog.dataset.slug;
  });

  dialogAdd?.addEventListener('click', () => {
    changeDialogCount(1);
  });

  dialogAnother?.addEventListener('click', () => {
    changeDialogCount(1);
  });

  dialogRemove?.addEventListener('click', () => {
    changeDialogCount(-1);
  });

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
    syncDialog();
  }

  function openDialog(card) {
    if (!dialog || !dialogImages || !dialogName) {
      return;
    }

    const slug = card.getAttribute('data-slug') || '';
    const name = card.querySelector('.shape-card__name')?.textContent?.trim() || slug;
    const price = card.querySelector('.shape-card__price')?.textContent?.trim() || '';
    const text = card.querySelector('.shape-card__text')?.textContent?.trim() || '';
    const photo = card.querySelector('.shape-card__photo');
    const outline = card.querySelector('.shape-card__outline');
    const captions = Boolean(photo && outline);

    dialogName.textContent = name;

    if (dialogPrice) {
      dialogPrice.textContent = price;
      dialogPrice.hidden = !price;
    }

    if (dialogText) {
      dialogText.textContent = text;
      dialogText.hidden = !text;
    }

    dialogImages.replaceChildren();

    if (photo) {
      appendDialogFigure(photo, captions ? 'In situ' : '');
    }

    if (outline) {
      appendDialogFigure(outline, captions ? name : '');
    }

    if (dialogAdd) {
      dialogAdd.hidden = !slug || !cards.has(slug);
    }

    dialog.dataset.slug = slug;

    if (!dialog.open) {
      dialog.showModal();
    }

    syncDialog();
  }

  function appendDialogFigure(source, caption) {
    const figure = document.createElement('figure');
    figure.className = 'shape-dialog__figure';

    const img = document.createElement('img');
    img.src = source.currentSrc || source.getAttribute('src') || '';
    img.alt = source.getAttribute('alt') || '';
    img.decoding = 'async';

    const width = source.getAttribute('width');
    const height = source.getAttribute('height');

    if (width) {
      img.setAttribute('width', width);
    }

    if (height) {
      img.setAttribute('height', height);
    }

    figure.append(img);

    if (caption) {
      const cap = document.createElement('figcaption');
      cap.className = 'shape-dialog__caption';
      cap.textContent = caption;
      cap.setAttribute('aria-hidden', 'true');
      figure.append(cap);
    }

    dialogImages.append(figure);
  }

  function changeDialogCount(delta) {
    const slug = dialog?.dataset.slug;

    if (!slug || !cards.has(slug)) {
      return;
    }

    if (delta > 0) {
      if (cart.length >= MAX_SHAPES) {
        return;
      }

      cart.push(slug);
    } else {
      const index = cart.lastIndexOf(slug);

      if (index === -1) {
        return;
      }

      cart.splice(index, 1);
    }

    saveCart(cart);
    render();
  }

  function syncDialog() {
    if (!dialog?.open || !dialogAdd) {
      return;
    }

    const slug = dialog.dataset.slug || '';
    const count = cart.filter((item) => item === slug).length;
    const full = cart.length >= MAX_SHAPES;
    const name = dialogName?.textContent?.trim() || slug;

    if (dialogCount) {
      dialogCount.textContent = String(count);
    }

    dialogAdd.hidden = count > 0;
    dialogAdd.disabled = full;
    dialogAdd.textContent = 'Add to cart';

    if (dialogQty) {
      dialogQty.hidden = count === 0;
    }

    if (dialogRemove) {
      dialogRemove.setAttribute('aria-label', `Remove one ${name}`);
    }

    if (dialogAnother) {
      dialogAnother.disabled = full;
      dialogAnother.setAttribute('aria-label', `Add another ${name}`);
    }
  }
  };

  if (catalogue.querySelector('.shape-card')) {
    boot();
  } else {
    document.addEventListener('pl-catalogue-ready', boot, { once: true });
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
