const RESEND_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'Picture Letters <team@pictureletters.com>';
const DEFAULT_TO = 'team@pictureletters.com';

export async function handleContact(request, env) {
  if (request.method !== 'POST') {
    return json({ ok: false }, 405);
  }

  let payload;

  try {
    payload = await request.json();
  } catch {
    return json({ ok: false }, 400);
  }

  const name = clean(payload?.name, 120);
  const email = clean(payload?.email, 200);
  const phone = clean(payload?.phone, 40);
  const message = clean(payload?.message, 5000);

  const SOURCES = {
    homepage: 'Homepage',
    contact: 'Contact Us page',
  };
  const source = SOURCES[clean(payload?.source, 40).toLowerCase()] || 'Unknown';

  if (!name || !email || !message || !isEmail(email)) {
    return json({ ok: false }, 400);
  }

  const apiKey = env?.RESEND_API_KEY;
  const from = env?.RESEND_FROM || DEFAULT_FROM;
  const to = env?.RESEND_TO || DEFAULT_TO;

  if (!apiKey) {
    return json({ ok: false }, 503);
  }

  const phoneLine = phone ? `Phone: ${phone}\n` : '';
  const text = `Sent from: ${source}\nName: ${name}\nEmail: ${email}\n${phoneLine}\n${message}`;

  let resendResponse;

  try {
    resendResponse = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: email,
        subject: `Contact Us Query (${source})`,
        text,
      }),
    });
  } catch {
    return json({ ok: false }, 502);
  }

  if (!resendResponse.ok) {
    return json({ ok: false }, 502);
  }

  return json({ ok: true }, 200);
}

function clean(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, max);
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
