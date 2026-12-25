import Image from 'next/image';
import { schoolIdentity } from '@/lib/school-config';

type SchoolLogoProps = {
  height?: number;
  className?: string;
  src?: string;
  alt?: string;
};

export default function SchoolLogo({ height = 48, className = '', src = schoolIdentity.crestPath, alt = `${schoolIdentity.name} crest` }: SchoolLogoProps) {
  const width = height;
  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      className={`shrink-0 object-contain ${className}`}
      sizes={`${width}px`}
    />
  );
}
