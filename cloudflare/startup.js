import { storefrontHtml } from '../server/http.js';

export function entrySnapshot(site, tag) {
  const { club, entry, theme } = site;
  const preview = entry?.enabled ? {
    club: { name: club.name, logo: club.logo },
    theme,
    entry: {
      ...entry,
      checks: entry.checks ?? [],
      agreement: { title: entry.agreement.title },
      privacy: { title: entry.privacy.title },
    },
  } : null;
  return { release: tag.slice(1, -1), preview };
}

function startupMarkup(snapshot) {
  if (!snapshot) return '<link rel="preload" href="/api/site-config" as="fetch" crossorigin />';
  const json = JSON.stringify(snapshot).replaceAll('<', '\\u003c');
  const logo = snapshot.preview?.club.logo;
  const logoHint = logo?.startsWith('/media/') ? `<link rel="preload" href="${encodeURI(logo)}" as="image" />` : '';
  return `<link rel="preload" href="/api/site-config?release=${snapshot.release}" as="fetch" crossorigin />
    ${logoHint}<script type="application/json" id="club-startup">${json}</script>`;
}

// Let the browser request JS and CSS while the store looks up the current release.
export function storefrontStream(index, startup) {
  const html = storefrontHtml(index, 'websocket', false);
  const endHead = html.indexOf('</head>');
  const encoder = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(html.slice(0, endHead)));
      let timer;
      const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(null), 1000); });
      const snapshot = await Promise.race([startup, timeout]);
      clearTimeout(timer);
      controller.enqueue(encoder.encode(startupMarkup(snapshot) + html.slice(endHead)));
      controller.close();
    },
  });
}
