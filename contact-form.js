initContactForms();

function initContactForms() {
  document.querySelectorAll('.home-contact-form').forEach((form) => {
    const status = form.querySelector('.home-contact-status');
    const button = form.querySelector('[type="submit"]');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const payload = {
        name: String(data.get('name') || '').trim(),
        email: String(data.get('email') || '').trim(),
        phone: String(data.get('phone') || '').trim(),
        message: String(data.get('message') || '').trim(),
        source: form.dataset.source || '',
      };

      setContactStatus(status, '');
      button.disabled = true;
      const label = button.textContent;
      button.textContent = 'Sending…';

      try {
        const response = await fetch('/api/contact', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          throw new Error('send failed');
        }

        form.reset();
        setContactStatus(status, 'Thanks. We\u2019ve got your message and will reply as soon as we can.');
      } catch {
        setContactStatus(
          status,
          'We couldn\u2019t send that just now. Please email team@pictureletters.com.',
          true,
        );
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  });
}

function setContactStatus(status, message, isError = false) {
  if (!status) {
    return;
  }

  status.hidden = !message;
  status.textContent = message;
  status.classList.toggle('is-error', Boolean(message) && isError);
}
