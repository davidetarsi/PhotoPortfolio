const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function isRegisteredWorkerOrigin(requestUrl, registeredOrigin) {
  try {
    const request = new URL(requestUrl);
    const registered = new URL(registeredOrigin);
    if (request.username || request.password || registered.username || registered.password) return false;
    if (request.origin === registered.origin) return true;
    return request.protocol === registered.protocol
      && request.port !== ''
      && request.port === registered.port
      && LOOPBACK_HOSTS.has(request.hostname)
      && LOOPBACK_HOSTS.has(registered.hostname);
  } catch {
    return false;
  }
}

export function resolveRegisteredWorkerUrl(requestUrl, registeredOrigin) {
  try {
    const request = new URL(requestUrl);
    const registered = new URL(registeredOrigin);
    if (isRegisteredWorkerOrigin(request.href, registered.origin)) return request.href;
    const cspUpgrade = request.protocol === 'https:'
      && registered.protocol === 'http:'
      && request.port !== ''
      && request.port === registered.port
      && LOOPBACK_HOSTS.has(request.hostname)
      && LOOPBACK_HOSTS.has(registered.hostname)
      && !request.username && !request.password;
    if (!cspUpgrade) return null;
    return new URL(`${request.pathname}${request.search}${request.hash}`, registered.origin).href;
  } catch {
    return null;
  }
}
