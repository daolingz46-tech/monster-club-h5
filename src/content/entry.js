const entryKey = 'club-storefront.entry.v1';
let acceptedInPage = '';

export function entrySignature(config) {
  const values = [config.club.name, config.entry.revision];
  if (config.entry.checks?.length) values.push(config.entry.checks.map(({ title, desc }) => [title, desc]));
  return JSON.stringify(values);
}

export function entryAccepted(config) {
  if (!config.entry.enabled) return true;
  const signature = entrySignature(config);
  try {
    return acceptedInPage === signature || sessionStorage.getItem(entryKey) === signature;
  } catch {
    return acceptedInPage === signature;
  }
}

export function acceptEntry(config) {
  acceptedInPage = entrySignature(config);
  try {
    sessionStorage.setItem(entryKey, acceptedInPage);
  } catch {
    // The current page can continue if session storage is disabled.
  }
}
