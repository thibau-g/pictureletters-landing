const catalogue = document.querySelector('#catalogue');
const localHost = location.hostname === '127.0.0.1' || location.hostname === 'localhost';

if (catalogue && localHost && !catalogue.querySelector('.shape-card')) {
  const { renderCatalogue } = await import('./src/catalogue.js');

  try {
    const response = await fetch('/api/catalogue', {
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`Catalogue responded ${response.status}`);
    }

    const data = await response.json();
    const shape = (Array.isArray(data?.shapes) ? data.shapes : []).find(
      (item) => item?.name === 'A' || item?.slug === 'A',
    );

    if (shape) {
      shape.image = {
        url: '/assets/shapes/a.png',
        width: 842,
        height: 1021,
        alt: 'Letter A',
      };
      shape.storeImage = {
        url: '/assets/shapes/a-setting.jpg',
        width: 1024,
        height: 1024,
        alt: 'Photo collage letter A hanging on a wall',
      };
    }

    catalogue.innerHTML = renderCatalogue(data);
  } catch {
    catalogue.innerHTML = '<p class="catalogue-status">We could not load the shapes just now. Please try again in a moment.</p>';
  } finally {
    document.dispatchEvent(new Event('pl-catalogue-ready'));
  }
}
