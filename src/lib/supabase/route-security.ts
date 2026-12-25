function isSameOriginPost(request: Request, expectedContentType: string): boolean {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== expectedContentType) return false;

  const originHeader = request.headers.get('origin');
  const isBrowserSameOrigin = request.headers.get('sec-fetch-site')?.trim().toLowerCase() === 'same-origin';
  if (!originHeader) return isBrowserSameOrigin;
  try {
    const origin = new URL(originHeader).origin;
    const requestUrl = new URL(request.url);
    if (origin === requestUrl.origin) return true;

    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0].trim();
    const host = forwardedHost || request.headers.get('host') || requestUrl.host;
    const forwardedProtocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim().toLowerCase();
    const protocol = forwardedProtocol === 'https' || forwardedProtocol === 'http'
      ? `${forwardedProtocol}:`
      : requestUrl.protocol;
    if (!host || /[\\/\s?#@]/.test(host)) return false;

    const externalUrl = new URL(`${protocol}//${host}`);
    return !externalUrl.username
      && !externalUrl.password
      && externalUrl.pathname === '/'
      && (origin === externalUrl.origin || isBrowserSameOrigin);
  } catch {
    return isBrowserSameOrigin;
  }
}

export function isSameOriginJsonPost(request: Request): boolean {
  return isSameOriginPost(request, 'application/json');
}

export function isSameOriginFormPost(request: Request): boolean {
  return isSameOriginPost(request, 'multipart/form-data');
}
