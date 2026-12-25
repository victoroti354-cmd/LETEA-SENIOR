import type { Metadata } from 'next';
import { Mail, MapPin, Phone } from 'lucide-react';
import PageShell from '@/components/PageShell';
import { ContactEnquiryForm } from '@/components/EnquiryForms';
import { schoolIdentity } from '@/lib/school-config';
import { getPublicWebsiteSettings } from '@/lib/website-content';
import WebsiteContentFeed from '@/components/WebsiteContentFeed';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 300;

export const metadata: Metadata = publicMetadata({
  title: 'Contact LETEA SENIOR SCHOOL',
  description: 'Contact LETEA SENIOR SCHOOL in Kakuma or submit a secure enquiry.',
  path: '/contact',
});

export default async function Contact() {
  const settings = await getPublicWebsiteSettings();
  const schoolName = settings?.school_name || schoolIdentity.name;
  const telephone = settings?.telephone || schoolIdentity.telephone;
  const email = settings?.email || schoolIdentity.email;
  const postalAddress = settings?.postal_address || schoolIdentity.postalAddress;
  const contactDetails = [
    { label: 'Telephone', value: telephone, href: `tel:${telephone}`, icon: Phone },
    ...(settings?.alternate_telephone ? [{ label: 'Alternative telephone', value: settings.alternate_telephone, href: `tel:${settings.alternate_telephone}`, icon: Phone }] : []),
    { label: 'Email', value: email, href: `mailto:${email}`, icon: Mail },
    ...(settings?.alternate_email ? [{ label: 'Alternative email', value: settings.alternate_email, href: `mailto:${settings.alternate_email}`, icon: Mail }] : []),
    { label: 'Postal address', value: postalAddress, href: null, icon: MapPin },
    ...(settings?.physical_address ? [{ label: 'Physical address', value: settings.physical_address, href: null, icon: MapPin }] : []),
  ];
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Get in touch</p>
          <h1 className="display-heading mt-4 max-w-3xl text-4xl font-extrabold md:text-6xl">We’d be glad to hear from you.</h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-200">For admissions and general enquiries, contact the school using the details below.</p>
        </div>
      </section>
      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-20 lg:grid-cols-[.7fr_1.3fr] md:py-24">
        <div>
          <p className="eyebrow text-amber-800">School contacts</p>
          <h2 className="mt-4 text-2xl font-extrabold text-navy">{schoolName}</h2>
          <p className="mt-3 text-sm font-semibold text-amber-800">{schoolIdentity.motto}</p>
          <div className="mt-7 space-y-4">
            {contactDetails.map(({ label, value, href, icon: Icon }) => <div key={label} className="flex items-start gap-3 rounded-xl border border-slate-200 p-4"><Icon size={18} className="mt-0.5 text-amber-800" /><div><p className="text-sm font-bold text-navy">{label}</p>{href ? <a href={href} className="mt-1 inline-block text-sm text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-navy">{value}</a> : <p className="mt-1 text-sm text-slate-600">{value}</p>}</div></div>)}
          </div>
          <div className="mt-6 grid min-h-40 place-items-center rounded-2xl border border-dashed border-slate-300 bg-mist p-6 text-center">
            <div><MapPin size={22} className="mx-auto text-slate-400" /><p className="mt-3 text-sm font-bold text-slate-700">Location &amp; office hours</p><p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">{settings?.physical_address || postalAddress}</p>{settings?.office_hours && <p className="mt-2 text-xs text-slate-500">{settings.office_hours}</p>}{settings?.map_url && <a href={settings.map_url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs font-bold text-navy underline">Open map location</a>}</div>
          </div>
          <div className="mt-5 rounded-xl bg-navy p-5 text-white"><h3 className="text-sm font-bold">Planning a visit?</h3><p className="mt-2 text-xs leading-5 text-slate-200">Call or email the school to arrange your visit and confirm office hours and visitor arrangements.</p></div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft md:p-8">
          <p className="eyebrow text-amber-800">Send an enquiry</p>
          <h2 className="mt-3 text-2xl font-extrabold text-navy">How can we help?</h2>
          <p className="mb-6 mt-2 text-sm leading-6 text-slate-600">Choose a topic and leave an accurate message for authorised school staff review.</p>
          <ContactEnquiryForm />
        </div>
      </section>
      <WebsiteContentFeed section="contact" />
    </PageShell>
  );
}
