import { isIP } from 'node:net';

type HeaderReader = Pick<Headers, 'get'>;

export function resolveRateLimitAddress(
  headers: HeaderReader,
  vercelDeployment = process.env.VERCEL === '1',
): string {
  if (!vercelDeployment) return 'unknown';

  const forwardedAddress = headers.get('x-vercel-forwarded-for')?.trim();
  if (!forwardedAddress || forwardedAddress.includes(',') || isIP(forwardedAddress) === 0) {
    return 'unknown';
  }

  if (isIP(forwardedAddress) === 4) return forwardedAddress;

  try {
    return new URL(`http://[${forwardedAddress}]/`).hostname.slice(1, -1);
  } catch {
    return 'unknown';
  }
}