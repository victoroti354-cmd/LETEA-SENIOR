import { readFile } from 'node:fs/promises';
import { ImageResponse } from 'next/og';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

export default async function Icon() {
  const file = await readFile(new URL('../../public/letea-school-crest.webp', import.meta.url));
  const src = `data:image/webp;base64,${file.toString('base64')}`;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#ffffff',
        backgroundImage: `url(${src})`,
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        backgroundSize: '64px 64px',
      }}
    />,
    size,
  );
}
