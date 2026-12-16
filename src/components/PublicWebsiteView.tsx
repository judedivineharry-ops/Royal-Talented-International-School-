import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Globe,
  Mail,
  MapPin,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  INSTITUTION_NAME,
  SCHOOL_DIVISIONS,
  SchoolDivision,
  WebsiteEventRecord,
  WebsiteGalleryRecord,
} from '../types/school';

const CAMPUS_HERO = '/src/assets/images/school_campus_hero_1797412024983.jpg';
const CREST_IMG = '/src/assets/images/school_crest_emblem_1797412025520.jpg';

interface PublicWebsiteData {
  settings: {
    school_name: string;
    motto: string;
    address: string;
    email: string;
    phone: string;
    current_session: string;
    current_term: string;
    logo_url?: string;
    banner_url?: string;
  };
  sections: Array<{
    id: number;
    section_key: string;
    section_title: string;
    headline: string;
    body_text: string;
    cta_label: string;
  }>;
  publicNotices: Array<{
    id: number;
    title: string;
    message: string;
    audience: string;
    priority: string;
    published_at: string;
  }>;
  events?: WebsiteEventRecord[];
  gallery?: WebsiteGalleryRecord[];
  divisionStats: Array<{
    division: SchoolDivision;
    classesCount: number;
    subjectsCount: number;
  }>;
}

export function PublicWebsiteView({
  onEnterPortal,
  portalLabel = 'Staff & Admin Portal',
  themeMode = 'light',
  onToggleTheme,
}: {
  onEnterPortal: () => void;
  portalLabel?: string;
  themeMode?: 'light' | 'dark';
  onToggleTheme?: () => void;
}) {
  const [data, setData] = useState<PublicWebsiteData | null>(null);
  const [applicantName, setApplicantName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Female');
  const [dob, setDob] = useState('2017-05-10');
  const [division, setDivision] = useState<SchoolDivision>('Primary School');
  const [guardianName, setGuardianName] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [previousSchool, setPreviousSchool] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedAppNo, setSubmittedAppNo] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<PublicWebsiteData>('/api/public/website')
      .then(setData)
      .catch(() => {});
  }, []);

  const sectionByKey = (key: string) => data?.sections.find((s) => s.section_key === key);
  const hero = sectionByKey('hero');
  const welcome = sectionByKey('principal_welcome');
  const aboutUs = sectionByKey('about_us');
  const history = sectionByKey('school_history');
  const visionMission = sectionByKey('vision_mission');
  const managementTeam = sectionByKey('management_team');
  const programmes = sectionByKey('academic_programmes');
  const admissions = sectionByKey('admissions_banner');
  const campus = sectionByKey('campus_life');
  const contactInfo = sectionByKey('contact_info');

  const logoSrc = data?.settings?.logo_url || CREST_IMG;
  const heroBannerSrc = data?.settings?.banner_url || CAMPUS_HERO;

  const handleInquiry = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ application_no: string }>('/api/public/inquire', {
        method: 'POST',
        body: JSON.stringify({
          applicant_name: applicantName,
          gender,
          date_of_birth: dob,
          applying_division: division,
          guardian_name: guardianName,
          guardian_email: guardianEmail,
          guardian_phone: guardianPhone,
          previous_school: previousSchool,
        }),
      });
      setSubmittedAppNo(res.application_no);
      setApplicantName('');
      setGuardianName('');
      setGuardianEmail('');
      setGuardianPhone('');
      setPreviousSchool('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={logoSrc}
              alt="Royal Talented International School Crest"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <span className="font-display font-bold text-sm sm:text-base tracking-tight text-[#0B1F3A] dark:text-white whitespace-nowrap truncate">
              {INSTITUTION_NAME}
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#about" className="hover:text-[#0B1F3A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              About Us
            </a>
            <a href="#divisions" className="hover:text-[#0B1F3A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Divisions
            </a>
            <a href="#events" className="hover:text-[#0B1F3A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              News &amp; Events
            </a>
            <a href="#gallery" className="hover:text-[#0B1F3A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Gallery
            </a>
            <a href="#apply" className="hover:text-[#0B1F3A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Admissions
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={themeMode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                {themeMode === 'dark' ? (
                  <Sun className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4 text-[#0B1F3A]" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onEnterPortal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold hover:bg-[#132E54] dark:hover:bg-[#d5aa32] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#C59B27] dark:text-[#0B1F3A]" aria-hidden="true" />
              <span>{portalLabel}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative bg-[#0B1F3A] text-white overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-xs font-medium tracking-wide text-[#E5C158] mb-3">
                {data?.settings?.current_session || '2026/2027'} Academic Session ·{' '}
                {data?.settings?.current_term || 'First Term'}
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold leading-tight text-balance">
                {hero?.headline || 'Shaping Scholars of Character, Curiosity, and Global Distinction'}
              </h1>
              <p className="mt-5 text-base text-slate-200 max-w-2xl leading-relaxed">
                {hero?.body_text ||
                  'ROYAL TALENTED INTERNATIONAL SCHOOL delivers a unified international curriculum spanning Nursery, Primary, Junior Secondary, and Senior Secondary education.'}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <a
                  href="#apply"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#C59B27] text-[#0B1F3A] font-semibold text-sm hover:bg-[#d5aa32] transition-colors whitespace-nowrap"
                >
                  <span>{hero?.cta_label || 'Apply for 2026/2027 Admission'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={onEnterPortal}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-white/25 text-white text-sm font-medium hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Access Management System</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="h-full min-h-[260px] rounded-xl overflow-hidden border border-white/15 bg-[#132E54]">
                <img
                  src={heroBannerSrc}
                  alt="Royal Talented International School main campus courtyard"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* About Us, Heritage, Vision & Leadership */}
        <section id="about" className="max-w-7xl mx-auto px-4 sm:px-8 pt-14 pb-6">
          <div className="mb-8 max-w-3xl">
            <h2 className="text-2xl font-display font-bold text-[#0B1F3A] dark:text-white text-balance">
              {aboutUs?.headline || `Welcome to ${INSTITUTION_NAME}`}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {aboutUs?.body_text ||
                welcome?.body_text ||
                'Structured academic progression from Early Years Montessori discovery through Senior Secondary university preparation.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                title: history?.section_title || 'School History',
                headline: history?.headline || 'A Heritage of Academic Distinction',
                body:
                  history?.body_text ||
                  'Founded to bridge international pedagogical standards with local cultural values across every learning stage.',
              },
              {
                title: visionMission?.section_title || 'Vision & Mission',
                headline: visionMission?.headline || 'Character, Excellence & Innovation',
                body:
                  visionMission?.body_text ||
                  'To nurture intellectually curious, ethically grounded young leaders prepared to excel in global universities and civic life.',
              },
              {
                title: managementTeam?.section_title || 'Management Team',
                headline: managementTeam?.headline || 'Seasoned Academic Leadership',
                body:
                  managementTeam?.body_text ||
                  'Guided by a Board of Governors, Principal, Vice Principals, and Specialist Heads of Division.',
              },
              {
                title: programmes?.section_title || 'Academic Programmes',
                headline: programmes?.headline || 'Integrated Curriculum & STEM',
                body:
                  programmes?.body_text ||
                  'Blended British-Nigerian framework featuring Coding, Robotics, Laboratory Sciences, Humanities, and Leadership.',
              },
            ].map((card) => (
              <div
                key={card.title}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6"
              >
                <div className="text-xs font-medium text-[#8F6D10] dark:text-[#E5C158] mb-1.5">
                  {card.title}
                </div>
                <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                  {card.headline}
                </h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Academic Divisions */}
        <section id="divisions" className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
          <div className="mb-8 max-w-2xl">
            <h2 className="text-2xl font-display font-bold text-[#0B1F3A] dark:text-white text-balance">
              Four Integrated Academic Divisions
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {welcome?.body_text ||
                'Coordinated progression from Early Years Montessori discovery through Senior Secondary preparation.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(data?.divisionStats || SCHOOL_DIVISIONS.map((d) => ({ division: d, classesCount: 2, subjectsCount: 4 }))).map(
              (item, idx) => (
                <div
                  key={item.division}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="text-xs font-mono text-[#8F6D10] dark:text-[#E5C158] mb-2">
                      0{idx + 1}.
                    </div>
                    <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                      {item.division}
                    </h3>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.division === 'Nursery School' &&
                        'Playgroup, Nursery 1–2, and Reception focused on phonics, numeracy, and sensory curiosity.'}
                      {item.division === 'Primary School' &&
                        'Primary 1–6 building strong foundations in literacy, mathematics, STEM discovery, and arts.'}
                      {item.division === 'Junior Secondary School' &&
                        'JSS 1–3 bridging foundational mastery with laboratory sciences, ICT, and analytical writing.'}
                      {item.division === 'Senior Secondary School' &&
                        'SSS 1–3 specialized Science, Humanities, and Commercial pathways for university readiness.'}
                    </p>
                  </div>
                  <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.classesCount} Class Arms · {item.subjectsCount} Core Subjects
                  </div>
                </div>
              )
            )}
          </div>
        </section>

        {/* Events & Campus Photo Gallery */}
        <section id="events" className="max-w-7xl mx-auto px-4 sm:px-8 pb-12 space-y-10">
          {data?.events && data.events.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                <div>
                  <h2 className="text-xl font-display font-bold text-[#0B1F3A] dark:text-white">
                    Upcoming School Events
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Key milestones across our academic calendar
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {data.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-xl bg-[#F4F6F9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="flex items-center gap-2 text-xs font-mono text-[#8F6D10] dark:text-[#E5C158] mb-1.5">
                      <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {ev.event_date} · {ev.event_time}
                      </span>
                    </div>
                    <h3 className="text-sm font-display font-semibold text-[#0B1F3A] dark:text-white">
                      {ev.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                      {ev.summary}
                    </p>
                    <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      Venue: {ev.venue} · {ev.division_scope}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data?.gallery && data.gallery.length > 0 && (
            <div id="gallery">
              <div className="mb-5">
                <h2 className="text-2xl font-display font-bold text-[#0B1F3A] dark:text-white">
                  Campus Life &amp; Photo Gallery
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  Highlights from our classrooms, laboratories, arts studios, and sports facilities
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {data.gallery.map((photo) => (
                  <figure
                    key={photo.id}
                    className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                  >
                    <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <img
                        src={photo.image_url}
                        alt={photo.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <figcaption className="p-4">
                      <div className="text-xs font-medium text-[#8F6D10] dark:text-[#E5C158]">
                        {photo.category}
                      </div>
                      <div className="text-sm font-display font-semibold text-[#0B1F3A] dark:text-white mt-0.5">
                        {photo.title}
                      </div>
                      {photo.caption && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          {photo.caption}
                        </p>
                      )}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Notices, Contact & Admissions Form */}
        <section id="notices" className="max-w-7xl mx-auto px-4 sm:px-8 pb-16 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
              <h2 className="text-lg font-display font-semibold text-[#0B1F3A] dark:text-white">
                {campus?.headline || 'Campus News & Official Notices'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Published directly from the {INSTITUTION_NAME} administration desk.
              </p>

              <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.publicNotices || []).map((notice) => (
                  <article key={notice.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                      <span>{notice.audience}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono">{notice.published_at.slice(0, 10)}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                      {notice.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {notice.message}
                    </p>
                  </article>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <h3 className="text-sm font-display font-semibold text-[#0B1F3A] dark:text-white">
                {contactInfo?.headline || 'Campus Contact & Registry'}
              </h3>
              {contactInfo?.body_text && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{contactInfo.body_text}</p>
              )}
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#8F6D10] dark:text-[#E5C158] shrink-0" aria-hidden="true" />
                <span>{data?.settings?.address || '1 Royal Avenue, Victoria Island Education District'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#8F6D10] dark:text-[#E5C158] shrink-0" aria-hidden="true" />
                <span>{data?.settings?.email || 'registry@royaltalented.edu'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#8F6D10] dark:text-[#E5C158] shrink-0" aria-hidden="true" />
                <span className="font-mono">{data?.settings?.phone || '+234 800 769 2500'}</span>
              </div>
            </div>
          </div>

          <div
            id="apply"
            className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8"
          >
            <h2 className="text-xl font-display font-bold text-[#0B1F3A] dark:text-white">
              {admissions?.headline || 'Online Admissions Application'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {admissions?.body_text ||
                'Submit an official admission application for Nursery, Primary, Junior Secondary, or Senior Secondary placement.'}
            </p>

            {submittedAppNo ? (
              <div className="mt-6 p-6 rounded-xl bg-[#F4F6F9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                <CheckCircle2 className="w-8 h-8 text-[#15803D] dark:text-emerald-400 mx-auto mb-3" aria-hidden="true" />
                <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                  Application Received
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Reference Number:{' '}
                  <span className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                    {submittedAppNo}
                  </span>
                  . Your record is now live in the Admissions Office queue.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedAppNo(null)}
                  className="mt-5 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold hover:bg-[#132E54] cursor-pointer"
                >
                  Submit Another Application
                </button>
              </div>
            ) : (
              <form onSubmit={handleInquiry} className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {submitError && (
                  <div className="sm:col-span-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                    {submitError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Student Full Name
                  </label>
                  <input
                    required
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    placeholder="e.g. Chinedu Adeyemi"
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Applying Division
                  </label>
                  <select
                    value={division}
                    onChange={(e) => setDivision(e.target.value as SchoolDivision)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0B1F3A]"
                  >
                    {SCHOOL_DIVISIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'Male' | 'Female')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0B1F3A]"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Parent / Guardian Name
                  </label>
                  <input
                    required
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Full name"
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Guardian Email
                  </label>
                  <input
                    required
                    type="email"
                    value={guardianEmail}
                    onChange={(e) => setGuardianEmail(e.target.value)}
                    placeholder="parent@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Guardian Phone
                  </label>
                  <input
                    required
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    placeholder="+234 ..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Previous School (Optional)
                  </label>
                  <input
                    value={previousSchool}
                    onChange={(e) => setPreviousSchool(e.target.value)}
                    placeholder="School name"
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div className="sm:col-span-2 pt-2 flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-sm font-semibold hover:bg-[#132E54] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {submitting ? 'Submitting...' : 'Submit Admission Application'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </main>

      <footer className="bg-[#0B1F3A] text-slate-300 py-8 border-t border-[#132E54]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#C59B27]" aria-hidden="true" />
            <span className="font-semibold text-white">{INSTITUTION_NAME}</span>
            <span aria-hidden="true">·</span>
            <span>{data?.settings?.motto || 'Excellence, Integrity, and Global Leadership'}</span>
          </div>
          <div>© {new Date().getFullYear()} {INSTITUTION_NAME}</div>
        </div>
      </footer>
    </div>
  );
}
