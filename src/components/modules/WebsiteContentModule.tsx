import { FormEvent, useEffect, useState } from 'react';
import { CalendarDays, ExternalLink, ImagePlus, Plus, Save, Trash2 } from 'lucide-react';
import { apiRequest, uploadImageFile } from '../../lib/api';
import {
  PermissionAction,
  SCHOOL_DIVISIONS,
  WebsiteContentRecord,
  WebsiteEventRecord,
  WebsiteGalleryRecord,
} from '../../types/school';
import { StatusText } from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function WebsiteContentModule({
  permissions,
  onPreviewWebsite,
}: {
  permissions: PermissionAction[];
  onPreviewWebsite: () => void;
}) {
  const [tab, setTab] = useState<'sections' | 'events' | 'gallery'>('sections');
  const [sections, setSections] = useState<WebsiteContentRecord[]>([]);
  const [events, setEvents] = useState<WebsiteEventRecord[]>([]);
  const [gallery, setGallery] = useState<WebsiteGalleryRecord[]>([]);

  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('2026-10-15');
  const [eventTime, setEventTime] = useState('10:00 AM');
  const [eventVenue, setEventVenue] = useState('Main Assembly Hall');
  const [eventDivision, setEventDivision] = useState('All School');
  const [eventSummary, setEventSummary] = useState('');

  const [galleryModalOpen, setGalleryModalOpen] = useState(false);
  const [photoTitle, setPhotoTitle] = useState('');
  const [photoCategory, setPhotoCategory] = useState('Campus Facilities');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'event' | 'gallery';
    id: number;
    label: string;
  } | null>(null);

  const canCreate = permissions.includes('create') || permissions.includes('update');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete') || permissions.includes('update');

  const loadData = async () => {
    const [sec, ev, gal] = await Promise.all([
      apiRequest<WebsiteContentRecord[]>('/api/website'),
      apiRequest<WebsiteEventRecord[]>('/api/website/events'),
      apiRequest<WebsiteGalleryRecord[]>('/api/website/gallery'),
    ]);
    setSections(sec);
    setEvents(ev);
    setGallery(gal);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSection = async (e: FormEvent, item: WebsiteContentRecord) => {
    e.preventDefault();
    setSavingId(item.id);
    setSavedId(null);
    try {
      await apiRequest(`/api/website/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          headline: item.headline,
          body_text: item.body_text,
          cta_label: item.cta_label,
          is_published: Boolean(item.is_published),
        }),
      });
      setSavedId(item.id);
      await loadData();
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/website/events', {
      method: 'POST',
      body: JSON.stringify({
        title: eventTitle,
        event_date: eventDate,
        event_time: eventTime,
        venue: eventVenue,
        division_scope: eventDivision,
        summary: eventSummary,
        is_published: 1,
      }),
    });
    setEventTitle('');
    setEventSummary('');
    setEventModalOpen(false);
    await loadData();
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setUploadingPhoto(true);
    try {
      const url = await uploadImageFile(file);
      setPhotoUrl(url);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCreateGallery = async (e: FormEvent) => {
    e.preventDefault();
    if (!photoUrl) {
      setUploadError('Please upload a campus image first.');
      return;
    }
    await apiRequest('/api/website/gallery', {
      method: 'POST',
      body: JSON.stringify({
        title: photoTitle,
        category: photoCategory,
        image_url: photoUrl,
        caption: photoCaption,
        is_published: 1,
      }),
    });
    setPhotoTitle('');
    setPhotoCaption('');
    setPhotoUrl('');
    setGalleryModalOpen(false);
    await loadData();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'event') {
      await apiRequest(`/api/website/events/${deleteTarget.id}`, { method: 'DELETE' });
    } else {
      await apiRequest(`/api/website/gallery/${deleteTarget.id}`, { method: 'DELETE' });
    }
    setDeleteTarget(null);
    await loadData();
  };

  const updateLocal = (id: number, patch: Partial<WebsiteContentRecord>) => {
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
            Website Content Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Changes saved here immediately update the public-facing ROYAL TALENTED INTERNATIONAL SCHOOL portal
          </p>
        </div>
        <button
          type="button"
          onClick={onPreviewWebsite}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[#C59B27] dark:text-[#0B1F3A]" aria-hidden="true" />
          <span>Open Live Public Website</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
          {[
            { id: 'sections' as const, label: `Content Sections (${sections.length})` },
            { id: 'events' as const, label: `School Events (${events.length})` },
            { id: 'gallery' as const, label: `Photo Gallery (${gallery.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3A] dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'events' && canCreate && (
          <button
            type="button"
            onClick={() => setEventModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Public Event</span>
          </button>
        )}
        {tab === 'gallery' && canCreate && (
          <button
            type="button"
            onClick={() => setGalleryModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upload Gallery Photo</span>
          </button>
        )}
      </div>

      {tab === 'sections' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {sections.map((section) => (
            <form
              key={section.id}
              onSubmit={(e) => handleSaveSection(e, section)}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                    {section.section_title}
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Key: {section.section_key} · Updated {section.updated_at}
                  </div>
                </div>
                <StatusText
                  status={section.is_published ? 'Published' : 'Draft'}
                  tone={section.is_published ? 'positive' : 'warning'}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Headline
                </label>
                <input
                  disabled={!canUpdate}
                  value={section.headline}
                  onChange={(e) => updateLocal(section.id, { headline: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Content Body
                </label>
                <textarea
                  disabled={!canUpdate}
                  rows={3}
                  value={section.body_text}
                  onChange={(e) => updateLocal(section.id, { body_text: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Action Button Label
                  </label>
                  <input
                    disabled={!canUpdate}
                    value={section.cta_label}
                    onChange={(e) => updateLocal(section.id, { cta_label: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-5">
                  <input
                    type="checkbox"
                    disabled={!canUpdate}
                    checked={Boolean(section.is_published)}
                    onChange={(e) => updateLocal(section.id, { is_published: e.target.checked ? 1 : 0 })}
                    className="rounded border-slate-300"
                  />
                  <span>Published on Public Site</span>
                </label>
              </div>

              {canUpdate && (
                <div className="pt-2 flex items-center justify-between">
                  <span className="text-xs text-[#15803D] dark:text-emerald-400">
                    {savedId === section.id ? 'Saved and published.' : ''}
                  </span>
                  <button
                    type="submit"
                    disabled={savingId === section.id}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                    <span>{savingId === section.id ? 'Saving...' : 'Save Section'}</span>
                  </button>
                </div>
              )}
            </form>
          ))}
        </div>
      )}

      {tab === 'events' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-mono text-[#8F6D10] dark:text-[#E5C158] mb-2">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                    {ev.event_date} · {ev.event_time}
                  </span>
                  <StatusText status={ev.is_published ? 'Published' : 'Draft'} tone="positive" />
                </div>
                <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                  {ev.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">{ev.summary}</p>
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {ev.venue} · {ev.division_scope}
                </span>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ type: 'event', id: ev.id, label: ev.title })}
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    title="Delete event"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'gallery' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {gallery.map((photo) => (
            <div
              key={photo.id}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800">
                <img
                  src={photo.image_url}
                  alt={photo.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-[#8F6D10] dark:text-[#E5C158]">
                    {photo.category}
                  </div>
                  <div className="text-sm font-display font-semibold text-[#0B1F3A] dark:text-white">
                    {photo.title}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{photo.caption}</p>
                </div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ type: 'gallery', id: photo.id, label: photo.title })}
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                    title="Remove photo"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={eventModalOpen} onClose={() => setEventModalOpen(false)} title="Publish Public Event">
        <form onSubmit={handleCreateEvent} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Event Title
            </label>
            <input
              required
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="e.g. Annual STEM & Cultural Exhibition"
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Event Date
              </label>
              <input
                required
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Time
              </label>
              <input
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Venue
              </label>
              <input
                value={eventVenue}
                onChange={(e) => setEventVenue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Division Scope
              </label>
              <select
                value={eventDivision}
                onChange={(e) => setEventDivision(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="All School">All School</option>
                {SCHOOL_DIVISIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Summary
            </label>
            <textarea
              required
              rows={3}
              value={eventSummary}
              onChange={(e) => setEventSummary(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEventModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Publish Event
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={galleryModalOpen} onClose={() => setGalleryModalOpen(false)} title="Add Photo to Campus Gallery">
        <form onSubmit={handleCreateGallery} className="space-y-4">
          {uploadError && (
            <div className="p-2.5 rounded-lg bg-red-50 text-xs text-red-700">{uploadError}</div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Photo Title
            </label>
            <input
              required
              value={photoTitle}
              onChange={(e) => setPhotoTitle(e.target.value)}
              placeholder="e.g. Senior Secondary Chemistry Laboratory"
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Category
            </label>
            <input
              value={photoCategory}
              onChange={(e) => setPhotoCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Upload Image (JPEG, PNG, or WEBP · max 2MB)
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
              className="block w-full text-xs text-slate-600 dark:text-slate-300"
            />
            {uploadingPhoto && <p className="text-xs text-[#8F6D10] mt-1">Uploading securely...</p>}
            {photoUrl && (
              <img
                src={photoUrl}
                alt="Preview"
                referrerPolicy="no-referrer"
                className="mt-2 h-28 w-44 object-cover rounded-lg border border-slate-200"
              />
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Caption
            </label>
            <input
              value={photoCaption}
              onChange={(e) => setPhotoCaption(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setGalleryModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploadingPhoto}
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Save Photo
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Confirm Removal"
        message={`Remove "${deleteTarget?.label}" from the public school website?`}
        confirmLabel="Remove"
      />
    </div>
  );
}
