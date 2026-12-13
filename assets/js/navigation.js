/* Keep the header's actual DOM in place, avoiding document/snapshot repaints.
   Browsers without the Navigation API keep ordinary server-rendered links. */
(() => {
  if (!window.navigation) return;

  async function navigate(event) {
    const url = new URL(event.destination.url);
    if (!event.canIntercept || event.hashChange || event.downloadRequest !== null ||
        event.formData || event.navigationType === 'reload' ||
        url.origin !== location.origin ||
        !(/\/$|\.html$/.test(url.pathname))) return;

    event.intercept({
      async handler() {
        try {
          const response = await fetch(url, { signal: event.signal });
          if (!response.ok || response.redirected ||
              !response.headers.get('content-type')?.includes('text/html')) {
            throw new Error('Use a full navigation for this response.');
          }
          const next = new DOMParser().parseFromString(await response.text(), 'text/html');
          const content = next.getElementById('site-content');
          const current = document.getElementById('site-content');
          // Pages with their own scripts need a full document load to run them.
          if (!content || !current || !next.querySelector('.site-header') ||
              content.querySelector('script')) {
            throw new Error('This page requires a full document load.');
          }
          if (event.signal.aborted) return;

          document.title = next.title;
          for (const selector of ['link[rel="canonical"]', 'meta[name="description"]']) {
            const incoming = next.querySelector(selector);
            const existing = document.head.querySelector(selector);
            if (incoming && existing) existing.replaceWith(incoming);
          }
          current.replaceWith(content);
          document.dispatchEvent(new Event('site:navigated'));
          if (window._gaq) window._gaq.push(['_trackPageview', url.pathname + url.search]);
        } catch (error) {
          if (event.signal.aborted) return;
          // The URL is already committed by intercept(). Reload it normally,
          // without intercepting again or creating another history entry.
          navigation.removeEventListener('navigate', navigate);
          location.replace(url.href);
        }
      }
    });
  }

  navigation.addEventListener('navigate', navigate);
})();
