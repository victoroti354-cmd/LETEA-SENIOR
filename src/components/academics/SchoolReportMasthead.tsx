import Image from 'next/image';
import { schoolIdentity } from '@/lib/school-config';

export default function SchoolReportMasthead({ title }: { title: string }) {
  return (
    <header className="text-center font-serif text-navy">
      <Image
        src={schoolIdentity.crestPath}
        alt={`${schoolIdentity.name} logo`}
        width={96}
        height={96}
        className="mx-auto h-24 w-24 object-contain"
        loading="eager"
        unoptimized
      />
      <h1 className="mt-2 text-base font-extrabold uppercase">{schoolIdentity.name}</h1>
      <p className="text-sm font-bold uppercase">{schoolIdentity.postalAddress}</p>
      <p className="text-sm font-bold">Tel. No: {schoolIdentity.telephone}</p>
      <p className="text-sm font-bold">E-Mail: {schoolIdentity.email}</p>
      <p className="text-sm font-bold italic">{schoolIdentity.motto}</p>
      <h2 className="mt-3 text-base font-bold uppercase">{title}</h2>
    </header>
  );
}
