import { FormEvent, useEffect, useState } from 'react';
import { Megaphone, Send, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  AnnouncementRecord,
  DirectMessageRecord,
  PermissionAction,
} from '../../types/school';
import { RecordSourceText, StatusText } from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function AnnouncementsModule({ permissions }: { permissions: PermissionAction[] }) {
  const [tab, setTab] = useState<'announcements' | 'messages'>('announcements');
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [messages, setMessages] = useState<DirectMessageRecord[]>([]);

  const [noticeModal, setNoticeModal] = useState(false);
  const [msgModal, setMsgModal] = useState(false);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<AnnouncementRecord['audience']>('All School');
  const [priority, setPriority] = useState<AnnouncementRecord['priority']>('Standard');
  const [isPublic, setIsPublic] = useState(true);

  const [recipientGroup, setRecipientGroup] = useState('All Teaching Staff');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canCreate = permissions.includes('create');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setError(null);
    try {
      const [ann, msg] = await Promise.all([
        apiRequest<AnnouncementRecord[]>('/api/announcements'),
        apiRequest<DirectMessageRecord[]>('/api/messages'),
      ]);
      setAnnouncements(ann);
      setMessages(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load announcements and messages.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title,
          message: body,
          audience,
          priority,
          is_public: isPublic,
        }),
      });
      setNoticeModal(false);
      setTitle('');
      setBody('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish announcement.');
    }
  };

  const handleSendMsg = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          recipient_group: recipientGroup,
          subject: msgSubject,
          body: msgBody,
        }),
      });
      setMsgModal(false);
      setMsgSubject('');
      setMsgBody('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    setError(null);
    try {
      await apiRequest(`/api/announcements/${confirmDeleteId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove announcement.');
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
            Announcements &amp; Institutional Messaging
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Publish official notices to parents, students, divisions, or the public portal and dispatch internal messages
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setTab('announcements')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'announcements'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Notices ({announcements.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('messages')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'messages'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Internal Messages ({messages.length})
            </button>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => (tab === 'announcements' ? setNoticeModal(true) : setMsgModal(true))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
            >
              {tab === 'announcements' ? (
                <>
                  <Megaphone className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                  <span>Publish Notice</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                  <span>Compose Message</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {tab === 'announcements' ? (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {announcements.map((a) => (
            <article key={a.id} className="py-4 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <StatusText
                    status={a.priority}
                    tone={a.priority === 'Urgent' ? 'danger' : a.priority === 'Important' ? 'warning' : 'neutral'}
                  />
                  <span aria-hidden="true">·</span>
                  <span>{a.audience}</span>
                  <span aria-hidden="true">·</span>
                  <span>{a.is_public ? 'Public Website & Portal' : 'Internal Only'}</span>
                  <span aria-hidden="true">·</span>
                  <RecordSourceText source={a.record_source} />
                </div>
                <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                  {a.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {a.message}
                </p>
                <div className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                  {a.author_name} ({a.author_role}) · {a.published_at}
                </div>
              </div>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(a.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {messages.map((m) => (
            <article key={m.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  From <strong className="text-[#0B1F3A] dark:text-white">{m.sender_name}</strong> ({m.sender_role}) →{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{m.recipient_group}</strong>
                </span>
                <span className="font-mono">{m.sent_at}</span>
              </div>
              <h3 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">{m.subject}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{m.body}</p>
            </article>
          ))}
        </div>
      )}

      <Modal open={noticeModal} title="Publish School Announcement" onClose={() => setNoticeModal(false)}>
        <form onSubmit={handlePublish} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notice Title
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Audience
              </label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as AnnouncementRecord['audience'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                {[
                  'All School',
                  'Nursery School',
                  'Primary School',
                  'Junior Secondary School',
                  'Senior Secondary School',
                  'Staff Only',
                  'Parents',
                  'Students',
                ].map((aud) => (
                  <option key={aud} value={aud}>
                    {aud}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as AnnouncementRecord['priority'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Standard">Standard</option>
                <option value="Important">Important</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Message
            </label>
            <textarea
              required
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="rounded border-slate-300 accent-[#0B1F3A]"
            />
            <span>Also display on Public School Website</span>
          </label>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNoticeModal(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Publish Notice
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={msgModal} title="Send Internal Message" onClose={() => setMsgModal(false)}>
        <form onSubmit={handleSendMsg} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Recipient Group
            </label>
            <input
              required
              value={recipientGroup}
              onChange={(e) => setRecipientGroup(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Subject
            </label>
            <input
              required
              value={msgSubject}
              onChange={(e) => setMsgSubject(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Message Body
            </label>
            <textarea
              required
              rows={4}
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMsgModal(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Dispatch Message
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete School Announcement"
        message="Are you sure you want to remove this notice from both the internal portal and public website?"
        confirmLabel="Delete Notice"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
