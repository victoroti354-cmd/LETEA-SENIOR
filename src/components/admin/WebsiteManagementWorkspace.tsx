import Image from 'next/image';
import Link from 'next/link';
import ConfirmActionButton from '@/components/ConfirmActionButton';
import { deleteWebsiteContent, reviewPublicLearningResource, saveWebsiteContent, updateWebsiteSettings } from '@/app/system-admin/website-actions';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { completeAdministratorRoles } from '@/lib/school-domain';
import type { WebsiteSection } from '@/lib/website-content';

const sectionInfo: Record<WebsiteSection, { label: string; path: string; intro: string }> = {
  home: { label: 'Homepage', path: '/', intro: 'Manage welcome messages, hero banners, and featured homepage content.' },
  about: { label: 'About', path: '/about', intro: 'Manage school introduction, history, mission, vision, leadership, and achievements.' },
  academics: { label: 'Academics', path: '/academics', intro: 'Publish verified academic programmes, curriculum information, and achievements.' },
  'student-life': { label: 'Student life', path: '/student-life', intro: 'Manage approved activities, clubs, sports, and student-life stories.' },
  facilities: { label: 'Facilities', path: '/facilities', intro: 'Publish verified information and photographs about school facilities.' },
  admissions: { label: 'Admissions information', path: '/admissions', intro: 'This controls public admissions information only; it does not change student admissions records.' },
  news: { label: 'News', path: '/news', intro: 'Publish website news articles. School notices and calendar events retain their existing workflows.' },
  events: { label: 'Events', path: '/news', intro: 'Manage public event stories and information. The school calendar remains a separate system record.' },
  gallery: { label: 'Gallery', path: '/gallery', intro: 'Publish school-approved photographs, captions, categories, and HTTPS video links.' },
  contact: { label: 'Contact information', path: '/contact', intro: 'Manage supplementary public contact-page content. Official contact fields are in Website Settings.' },
};

const navigationKeys = ['about', 'academics', 'student-life', 'facilities', 'admissions', 'news', 'gallery', 'contact', 'learning-resources'];
const resourceStatuses = ['draft', 'pending_approval', 'approved', 'rejected', 'published', 'unpublished'];

type Props = {
  section: 'overview' | 'settings' | 'media' | 'resources' | WebsiteSection;
  notice?: string;
};

export default async function WebsiteManagementWorkspace({ section, notice }: Props) {
  const { profile, supabase } = await requireSchoolRole([...completeAdministratorRoles]);
  if (section === 'overview') {
    const [contentResult, resourcesResult] = await Promise.all([
      supabase.from('website_content_entries').select('id,status', { count: 'exact' }).limit(1000),
      supabase.from('public_learning_resources').select('id,status', { count: 'exact' }).limit(1000),
    ]);
    if (contentResult.error) throw new Error(`Could not load website content overview: ${contentResult.error.message}`);
    if (resourcesResult.error) throw new Error(`Could not load public resource overview: ${resourcesResult.error.message}`);
    const contents = contentResult.data ?? [];
    const resources = resourcesResult.data ?? [];
    const links: Array<[string, string, string]> = [
      ['Homepage', '/system-admin/website-home', 'Homepage sections and banners'],
      ['About', '/system-admin/website-about', 'School profile, history, leadership, and mission'],
      ['Academics', '/system-admin/website-academics', 'Verified academic information'],
      ['Student life', '/system-admin/website-student-life', 'Activities, clubs, and student stories'],
      ['Facilities', '/system-admin/website-facilities', 'Facilities descriptions and photos'],
      ['Admissions information', '/system-admin/website-admissions', 'Public admissions instructions only'],
      ['News & events', '/system-admin/website-news', 'News articles and event stories'],
      ['Gallery', '/system-admin/website-gallery', 'Published photos and video links'],
      ['Contact information', '/system-admin/website-contact', 'Additional contact-page content'],
      ['Public learning resources', '/system-admin/website-resources', 'Teacher submissions, review, and publication'],
      ['Media library', '/system-admin/website-media', 'Reusable, school-approved website media'],
      ['Website settings', '/system-admin/website-settings', 'Branding, contacts, social links, and navigation'],
    ];
    return (
      <div className="space-y-6">
        <header><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Public site control</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">Website management</h1><p className="mt-2 text-sm text-slate-600">Manage public website content, settings, media, and public learning-resource approvals from this Super Admin portal.</p></header>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Website entries" value={contents.length} />
          <Stat label="Published entries" value={contents.filter((row) => row.status === 'published').length} />
          <Stat label="Resource submissions" value={resources.length} />
          <Stat label="Awaiting review" value={resources.filter((row) => row.status === 'pending_approval').length} />
        </div>
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {links.map(([label, href, description]) => <Link key={href} href={href} className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-navy hover:shadow-soft"><h2 className="font-bold text-navy">{label}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{description}</p><p className="mt-4 text-xs font-bold text-amber-800">Manage section →</p></Link>)}
        </section>
      </div>
    );
  }

  if (section === 'settings') return <SettingsManager profileId={profile.id} notice={notice} />;
  if (section === 'resources') return <PublicResourcesManager notice={notice} />;
  if (section === 'media') return <MediaLibrary notice={notice} />;
  return <ContentManager section={section} notice={notice} />;
}

async function ContentManager({ section, notice }: { section: WebsiteSection; notice?: string }) {
  const { supabase } = await requireSchoolRole([...completeAdministratorRoles]);
  const [entriesResult, mediaResult] = await Promise.all([
    supabase.from('website_content_entries')
      .select('id,section,content_kind,title,slug,summary,body,category,media_path,media_alt,media_url,scheduled_at,published_at,sort_order,status,created_at')
      .eq('section', section).order('sort_order').order('created_at', { ascending: false }).limit(200),
    supabase.from('website_content_entries').select('media_path,title,section')
      .not('media_path', 'is', null).limit(500),
  ]);
  if (entriesResult.error) throw new Error(`Could not load ${section} content: ${entriesResult.error.message}`);
  if (mediaResult.error) throw new Error(`Could not load the reusable website media list: ${mediaResult.error.message}`);
  const entries = entriesResult.data ?? [];
  const mediaPaths = Array.from(new Set((mediaResult.data ?? []).map((entry) => entry.media_path).filter((value): value is string => !!value)));
  const mediaFiles = await Promise.all(mediaPaths.map(async (path) => {
    const { data, error } = await supabase.storage.from('website-content-media').createSignedUrl(path, 3600);
    if (error) throw new Error(`Could not prepare website media preview: ${error.message}`);
    return { path, url: data.signedUrl };
  }));
  const mediaUrlByPath = new Map(mediaFiles.map((file) => [file.path, file.url]));
  const page = sectionInfo[section];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Website management</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">{page.label}</h1><p className="mt-2 max-w-3xl text-sm text-slate-600">{page.intro}</p></div><Link href={page.path} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-navy">Preview public page ↗</Link></header>
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
      <details open className="rounded-2xl border border-slate-200 bg-white">
        <summary className="cursor-pointer p-5 font-bold text-navy">Create website content</summary>
        <form action={saveWebsiteContent} className="grid gap-4 border-t border-slate-100 p-5 sm:grid-cols-2 xl:grid-cols-3">
          <input type="hidden" name="section" value={section} />
          <ContentFields mediaFiles={mediaFiles} />
          <button className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white sm:col-span-2 xl:col-span-3">Save content</button>
        </form>
      </details>
      <section className="space-y-4">
        {!entries.length ? <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-7 text-center text-sm text-slate-600">No content has been entered for this section yet. Existing public-page content remains unchanged.</p> : entries.map((entry) => (
          <details key={entry.id} className="rounded-2xl border border-slate-200 bg-white">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-5">
              <span><strong className="text-slate-900">{entry.title}</strong><span className="ml-3 text-xs capitalize text-slate-500">{entry.content_kind.replaceAll('_', ' ')} · order {entry.sort_order}</span></span>
              <span className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${entry.status === 'published' ? 'bg-emerald-50 text-emerald-800' : entry.status === 'draft' ? 'bg-amber-50 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>{entry.status}</span>
            </summary>
            <div className="grid gap-4 border-t border-slate-100 p-5 lg:grid-cols-[1fr_auto]">
              <form action={saveWebsiteContent} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <input type="hidden" name="section" value={section} /><input type="hidden" name="id" value={entry.id} />
                <ContentFields entry={entry} mediaFiles={mediaFiles} />
                <button className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white sm:col-span-2 xl:col-span-3">Save changes</button>
              </form>
              <div className="flex items-start">
              <form action={deleteWebsiteContent}><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="section" value={section} /><ConfirmActionButton message="Delete this content entry? Shared media remains in the library." className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">Delete entry</ConfirmActionButton></form>
              </div>
              {entry.media_path && mediaUrlByPath.get(entry.media_path) && <div className="relative aspect-video w-full max-w-sm overflow-hidden rounded-xl bg-slate-100 lg:col-start-2"><Image src={mediaUrlByPath.get(entry.media_path)!} alt={entry.media_alt || entry.title} fill unoptimized className="object-cover" /></div>}
              <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700 lg:col-span-2"><p className="font-bold">Preview</p><p className="mt-1 font-semibold">{entry.title}</p>{entry.summary && <p className="mt-1">{entry.summary}</p>}<p className="mt-2 whitespace-pre-wrap">{entry.body}</p></div>
            </div>
          </details>
        ))}
      </section>
    </div>
  );
}

function ContentFields({
  entry,
  mediaFiles,
}: {
  entry?: {
    content_kind: string;
    title: string;
    slug: string;
    summary: string | null;
    body: string;
    category: string | null;
    media_path: string | null;
    media_alt: string | null;
    media_url: string | null;
    scheduled_at: string | null;
    sort_order: number;
    status: string;
  };
  mediaFiles: Array<{ path: string; url: string }>;
}) {
  return <>
    <label className="grid gap-1 text-xs font-bold text-slate-700">Title<input name="title" defaultValue={entry?.title} required minLength={2} maxLength={180} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700">Content type<select name="content_kind" defaultValue={entry?.content_kind ?? 'page_section'} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">{[['page_section','Page section'],['hero','Hero banner'],['news','News article'],['event','Event information'],['gallery_item','Gallery item'],['document','Document information']].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700">Category<input name="category" defaultValue={entry?.category ?? ''} maxLength={100} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700">URL slug<input name="slug" defaultValue={entry?.slug} maxLength={180} placeholder="Generated from title if blank" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700">Display order<input name="sort_order" type="number" defaultValue={entry?.sort_order ?? 0} min={-100000} max={100000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700">Visibility<select name="status" defaultValue={entry?.status ?? 'draft'} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="draft">Draft (not public)</option><option value="published">Published</option><option value="unpublished">Unpublished</option></select></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700 sm:col-span-2 xl:col-span-3">Short summary<input name="summary" defaultValue={entry?.summary ?? ''} maxLength={1000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700 sm:col-span-2 xl:col-span-3">Description / page content<textarea name="body" defaultValue={entry?.body ?? ''} rows={5} maxLength={12000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700 sm:col-span-2">Upload or replace image<input name="media_file" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700">Reuse website image<select name="existing_media_path" defaultValue={entry?.media_path ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">Keep current / no image</option>{mediaFiles.map((media) => <option key={media.path} value={media.path}>{media.path}</option>)}</select></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700">Image description<input name="media_alt" defaultValue={entry?.media_alt ?? ''} maxLength={300} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700">Schedule publication (optional)<input name="scheduled_at" type="datetime-local" defaultValue={entry?.scheduled_at?.slice(0, 16) ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
    <label className="grid gap-1 text-xs font-bold text-slate-700 sm:col-span-2 xl:col-span-3">HTTPS video link (Gallery only)<input name="media_url" type="url" defaultValue={entry?.media_url ?? ''} maxLength={1000} placeholder="https://…" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
  </>;
}

async function SettingsManager({ profileId, notice }: { profileId: string; notice?: string }) {
  const { supabase } = await requireSchoolRole([...completeAdministratorRoles]);
  const { data: settings, error } = await supabase.from('website_settings').select('*').eq('id', 1).single();
  if (error) throw new Error(`Could not load website settings: ${error.message}`);
  const [logo, favicon] = await Promise.all([
    settings.logo_path ? supabase.storage.from('website-content-media').createSignedUrl(settings.logo_path, 3600) : Promise.resolve({ data: null, error: null }),
    settings.favicon_path ? supabase.storage.from('website-content-media').createSignedUrl(settings.favicon_path, 3600) : Promise.resolve({ data: null, error: null }),
  ]);
  if (logo.error) throw new Error(`Could not load the website logo: ${logo.error.message}`);
  if (favicon.error) throw new Error(`Could not load the favicon: ${favicon.error.message}`);
  const visibility = settings.navigation_visibility ?? {};
  const social = settings.social_links ?? {};
  return (
    <div className="space-y-6">
      <header><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Website management</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">Website settings</h1><p className="mt-2 text-sm text-slate-600">These settings control public branding, contact details, social links, and navigation visibility.</p></header>
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
      <form action={updateWebsiteSettings} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-3">
        <input type="hidden" name="updated_by" value={profileId} />
        <h2 className="font-bold text-slate-900 sm:col-span-2 xl:col-span-3">School identity and public contacts</h2>
        <SettingInput label="Official school name" name="school_name" defaultValue={settings.school_name} required />
        <SettingInput label="Website title" name="website_title" defaultValue={settings.website_title} required />
        <SettingInput label="School telephone" name="telephone" defaultValue={settings.telephone} required />
        <SettingInput label="Alternative telephone" name="alternate_telephone" defaultValue={settings.alternate_telephone ?? ''} />
        <SettingInput label="Official email" name="email" type="email" defaultValue={settings.email} required />
        <SettingInput label="Alternative email" name="alternate_email" type="email" defaultValue={settings.alternate_email ?? ''} />
        <SettingInput label="Postal address" name="postal_address" defaultValue={settings.postal_address} required />
        <SettingInput label="Physical address" name="physical_address" defaultValue={settings.physical_address} />
        <SettingInput label="Office hours" name="office_hours" defaultValue={settings.office_hours} />
        <label className="grid gap-1 text-xs font-bold text-slate-700 sm:col-span-2 xl:col-span-3">Website description<textarea name="website_description" defaultValue={settings.website_description} rows={2} maxLength={1000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        <label className="grid gap-1 text-xs font-bold text-slate-700 sm:col-span-2 xl:col-span-3">Google Maps HTTPS URL<input name="map_url" type="url" defaultValue={settings.map_url ?? ''} maxLength={1000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        <label className="grid gap-1 text-xs font-bold text-slate-700">Facebook HTTPS link<input name="facebook" type="url" defaultValue={social.facebook ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        <label className="grid gap-1 text-xs font-bold text-slate-700">Instagram HTTPS link<input name="instagram" type="url" defaultValue={social.instagram ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        <label className="grid gap-1 text-xs font-bold text-slate-700">YouTube HTTPS link<input name="youtube" type="url" defaultValue={social.youtube ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        <label className="grid gap-1 text-xs font-bold text-slate-700">TikTok HTTPS link<input name="tiktok" type="url" defaultValue={social.tiktok ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        <label className="grid gap-1 text-xs font-bold text-slate-700 sm:col-span-2 xl:col-span-3">Footer text<input name="footer_text" defaultValue={settings.footer_text} maxLength={1000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        <h2 className="font-bold text-slate-900 sm:col-span-2 xl:col-span-3">Brand images</h2>
        <div className="flex items-center gap-4">{logo.data && <Image src={logo.data.signedUrl} alt="Current school logo" width={72} height={72} unoptimized className="h-16 w-16 object-contain" />}<label className="grid flex-1 gap-1 text-xs font-bold text-slate-700">Replace school logo (JPG, PNG, WebP)<input name="logo_file" type="file" accept="image/jpeg,image/png,image/webp" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label></div>
        <div className="flex items-center gap-4">{favicon.data && <Image src={favicon.data.signedUrl} alt="Current favicon" width={48} height={48} unoptimized className="h-12 w-12 object-contain" />}<label className="grid flex-1 gap-1 text-xs font-bold text-slate-700">Replace favicon image<input name="favicon_file" type="file" accept="image/jpeg,image/png,image/webp" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label></div>
        <fieldset className="grid gap-2 sm:col-span-2 xl:col-span-3"><legend className="font-bold text-slate-900">Public navigation visibility</legend><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{navigationKeys.map((key) => <label key={key} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm capitalize"><input type="checkbox" name={`nav_${key}`} defaultChecked={visibility[key] !== false} />{key.replaceAll('-', ' ')}</label>)}</div></fieldset>
        <button className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white sm:col-span-2 xl:col-span-3">Save website settings</button>
      </form>
    </div>
  );
}

function SettingInput({ label, name, defaultValue, type = 'text', required = false }: { label: string; name: string; defaultValue: string; type?: string; required?: boolean }) {
  return <label className="grid gap-1 text-xs font-bold text-slate-700">{label}<input name={name} type={type} required={required} defaultValue={defaultValue} maxLength={500} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>;
}

async function MediaLibrary({ notice }: { notice?: string }) {
  const { supabase } = await requireSchoolRole([...completeAdministratorRoles]);
  const { data, error } = await supabase.from('website_content_entries')
    .select('id,title,section,media_path,media_alt,status,updated_at')
    .not('media_path', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(500);
  if (error) throw new Error(`Could not load the website media library: ${error.message}`);
  const media = await Promise.all((data ?? []).map(async (item) => {
    const { data: signed, error: signedError } = await supabase.storage.from('website-content-media').createSignedUrl(item.media_path!, 3600);
    if (signedError) throw new Error(`Could not prepare a media-library preview: ${signedError.message}`);
    return { ...item, url: signed.signedUrl };
  }));
  return (
    <div className="space-y-6">
      <header><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Website management</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">Media library</h1><p className="mt-2 text-sm text-slate-600">Images are stored in the private website-media bucket. Public pages receive short-lived links only for media used by published content.</p></header>
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
      {!media.length ? <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">No website images have been uploaded. Upload approved media while editing a website section.</p> : <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{media.map((item) => <article key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="relative aspect-video bg-slate-100"><Image src={item.url} alt={item.media_alt || item.title} fill unoptimized className="object-cover" /></div><div className="p-4"><h2 className="font-bold text-navy">{item.title}</h2><p className="mt-1 text-xs capitalize text-slate-500">{item.section.replaceAll('-', ' ')} · {item.status}</p><p className="mt-2 break-all text-[10px] text-slate-400">{item.media_path}</p><Link href={`/system-admin/website-${item.section}`} className="mt-3 inline-block text-xs font-bold text-navy underline">Edit / replace this media</Link></div></article>)}</div>}
    </div>
  );
}

async function PublicResourcesManager({ notice }: { notice?: string }) {
  const { supabase } = await requireSchoolRole([...completeAdministratorRoles]);
  const { data, error } = await supabase.from('public_learning_resources')
    .select('id,title,description,resource_type,grade_level,subject_name,class_id,subject_id,topic,keywords,storage_path,file_name,mime_type,file_size_bytes,status,rejection_reason,submitted_by,submitted_at,reviewed_by,reviewed_at,published_by,published_at,created_at')
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(`Could not load public learning resource submissions: ${error.message}`);
  const resources = data ?? [];
  const submitterIds = Array.from(new Set(resources.map((resource) => resource.submitted_by)));
  const profileResult = submitterIds.length
    ? await supabase.from('profiles').select('id,full_name').in('id', submitterIds)
    : { data: [], error: null };
  if (profileResult.error) throw new Error(`Could not load learning resource submitter names: ${profileResult.error.message}`);
  const names = new Map((profileResult.data ?? []).map((item) => [item.id, item.full_name]));
  const fileUrls = await Promise.all(resources.map(async (resource) => {
    const { data: signed, error: signedError } = await supabase.storage.from('public-learning-resources')
      .createSignedUrl(resource.storage_path, 600, { download: resource.file_name });
    if (signedError) throw new Error(`Could not prepare a submitted resource for review: ${signedError.message}`);
    return [resource.id, signed.signedUrl] as const;
  }));
  const urls = new Map(fileUrls);
  const counts = Object.fromEntries(resourceStatuses.map((status) => [status, resources.filter((resource) => resource.status === status).length]));
  return (
    <div className="space-y-6">
      <header><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Website management</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">Public Learning Resources</h1><p className="mt-2 text-sm text-slate-600">Only approved and explicitly published resources are exposed to anonymous visitors.</p></header>
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{resourceStatuses.map((status) => <Stat key={status} label={status.replaceAll('_', ' ')} value={counts[status]} />)}</div>
      {!resources.length ? <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">No teacher submissions are awaiting review.</p> : <section className="space-y-4">{resources.map((resource) => (
        <article key={resource.id} className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-navy">{resource.title}</h2><p className="mt-1 text-xs text-slate-500">{names.get(resource.submitted_by) ?? 'Teacher'} · {resource.subject_name} · {resource.grade_level}{resource.topic ? ` · ${resource.topic}` : ''}</p><p className="mt-1 text-xs text-slate-500">{resource.file_name} · {Math.ceil(resource.file_size_bytes / 1024)} KB · submitted {resource.submitted_at ? new Date(resource.submitted_at).toLocaleString('en-KE') : new Date(resource.created_at).toLocaleString('en-KE')}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize text-slate-700">{resource.status.replaceAll('_', ' ')}</span></div>
          {resource.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{resource.description}</p>}
          {resource.rejection_reason && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800"><strong>Previous review note:</strong> {resource.rejection_reason}</p>}
          <div className="mt-4 flex flex-wrap gap-2"><a href={urls.get(resource.id)} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy">Preview / download submission</a>{resource.status === 'pending_approval' && <><form action={reviewPublicLearningResource}><input type="hidden" name="resource_id" value={resource.id} /><input type="hidden" name="operation" value="approve" /><button className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Approve</button></form><form action={reviewPublicLearningResource} className="flex gap-2"><input type="hidden" name="resource_id" value={resource.id} /><input type="hidden" name="operation" value="reject" /><input name="rejection_reason" required minLength={3} maxLength={1000} placeholder="Reason / correction request" className="min-w-52 rounded-lg border border-slate-300 px-3 py-2 text-xs" /><button className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white">Reject / request changes</button></form></>}</div>
          {['approved', 'published', 'unpublished'].includes(resource.status) && <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2"><form action={reviewPublicLearningResource} className="grid gap-2"><input type="hidden" name="resource_id" value={resource.id} /><input type="hidden" name="operation" value="edit" /><label className="grid gap-1 text-xs font-bold">Public title<input name="title" defaultValue={resource.title} required maxLength={180} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label><label className="grid gap-1 text-xs font-bold">Public description<textarea name="description" defaultValue={resource.description} rows={2} maxLength={2000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label><label className="grid gap-1 text-xs font-bold">Topic<input name="topic" defaultValue={resource.topic ?? ''} maxLength={150} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label><label className="grid gap-1 text-xs font-bold">Keywords<input name="keywords" defaultValue={resource.keywords.join(', ')} maxLength={500} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label><button className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy">Save public details</button></form><div className="flex flex-col items-start gap-2"><p className="text-xs leading-5 text-slate-600">Submitted by {names.get(resource.submitted_by) ?? 'Teacher'}. Approval and publication are recorded in the resource audit trail.</p>{['approved', 'unpublished'].includes(resource.status) && <form action={reviewPublicLearningResource}><input type="hidden" name="resource_id" value={resource.id} /><input type="hidden" name="operation" value="publish" /><button className="rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white">Publish publicly</button></form>}{resource.status === 'published' && <form action={reviewPublicLearningResource}><input type="hidden" name="resource_id" value={resource.id} /><input type="hidden" name="operation" value="unpublish" /><button className="rounded-lg border border-amber-400 px-3 py-2 text-xs font-bold text-amber-900">Unpublish</button></form>}          <form action={reviewPublicLearningResource}><input type="hidden" name="resource_id" value={resource.id} /><input type="hidden" name="operation" value="delete" /><ConfirmActionButton message="Delete this resource and its uploaded file? This cannot be undone." className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">Delete resource</ConfirmActionButton></form></div></div>}
        </article>
      ))}</section>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 text-2xl font-extrabold text-navy">{value}</p></div>;
}

