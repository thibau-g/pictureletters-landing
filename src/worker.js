import {
  buildReferralSetCookie,
  resolveReferral,
  withReferralQuery,
} from '../referral.js';
import { catalogueStatus, loadCatalogue, renderCatalogue } from './catalogue.js';
import { handleContact } from './contact.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/contact') {
      return handleContact(request, env);
    }

    const assetResponse = await env.ASSETS.fetch(request);

    try {
      return await decorateHtml(request, assetResponse);
    } catch {
      return assetResponse;
    }
  },
};

async function decorateHtml(request, assetResponse) {
  const url = new URL(request.url);
  const contentType = assetResponse.headers.get('content-type') || '';
  const isHtml = request.method === 'GET' && contentType.includes('text/html');

  if (!isHtml) {
    return assetResponse;
  }

  const { code, shouldSetCookie } = resolveReferral(
    request.headers.get('Cookie'),
    url.searchParams,
  );
  const showCatalogue = url.pathname === '/products' || url.pathname === '/products.html';

  let response = assetResponse;
  const rewriteHeaders = (shouldSetCookie && code) || showCatalogue;

  if (rewriteHeaders) {
    const headers = new Headers(assetResponse.headers);

    if (shouldSetCookie && code) {
      headers.append(
        'Set-Cookie',
        buildReferralSetCookie(code, {
          hostname: url.hostname,
          secure: url.protocol === 'https:',
        }),
      );
    }

    if (showCatalogue) {
      headers.set('Cache-Control', 'private, no-store');
    }

    response = new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  }

  if (!code && !showCatalogue) {
    return response;
  }

  let catalogueHtml = '';

  if (showCatalogue) {
    try {
      catalogueHtml = renderCatalogue(await loadCatalogue());
    } catch {
      catalogueHtml = catalogueStatus(
        'We could not load the shapes just now. Please try again in a moment.',
      );
    }
  }

  let rewriter = new HTMLRewriter();

  if (showCatalogue) {
    rewriter = rewriter.on('#catalogue', {
      element(element) {
        element.setInnerContent(catalogueHtml, { html: true });
      },
    });
  }

  if (code) {
    rewriter = rewriter.on('a[href]', {
      element(element) {
        const href = element.getAttribute('href');
        const next = withReferralQuery(href, code);

        if (next && next !== href) {
          element.setAttribute('href', next);
        }
      },
    });
  }

  return rewriter.transform(response);
}
