import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { ParentRecord, PermissionAction, RecordSource } from '../../types/school';
import { PaginationBar, RecordSourceText, SearchAndFilterBar } from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function ParentsModule({ permissions }: { permissions: PermissionAction[] }) {
  const [parents, setParents] = useState<ParentRecord[]>([]);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | RecordSource>('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ParentRecord | null>(null);
  const [fullName, setFullName] = useState('');
  const [relationship, setRelationship] = useState<ParentRecord['relationship']>('Father');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [occupation, setOccupation] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setError(null);
    try {
      setParents(await apiRequest<ParentRecord[]>('/api/parents'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load parent directory.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parents.filter((p) => {
      if (sourceFilter !== 'all' && p.record_source !== sourceFilter) return false;
      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.linked_students || '').toLowerCase().includes(q)
      );
    });
  }, [parents, search, sourceFilter]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setRelationship('Father');
    setEmail('');
    setPhone('');
    setOccupation('');
    setAddress('');
    setEmergencyContact('');
    setModalOpen(true);
  };

  const openEdit = (p: ParentRecord) => {
    setEditing(p);
    setFullName(p.full_name);
    setRelationship(p.relationship);
    setEmail(p.email);
    setPhone(p.phone);
    setOccupation(p.occupation);
    setAddress(p.address);
    setEmergencyContact(p.emergency_contact);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        full_name: fullName,
        relationship,
        email,
        phone,
        occupation,
        address,
        emergency_contact: emergencyContact,
      };
      if (editing) {
        await apiRequest(`/api/parents/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/parents', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save guardian record.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    setError(null);
    try {
      await apiRequest(`/api/parents/${confirmDeleteId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete guardian record.');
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
            Parent &amp; Guardian Directory
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {parents.length} registered family contacts &amp; emergency guardians
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
            <span>Add Guardian</span>
          </button>
        )}
      </div>

      <SearchAndFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search guardian name, linked student, or phone..."
        recordSourceFilter={sourceFilter}
        onRecordSourceChange={(val) => {
          setSourceFilter(val);
          setPage(1);
        }}
      />

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <th className="py-3 pr-4 font-medium">Guardian Name</th>
              <th className="py-3 px-3 font-medium">Contact Details</th>
              <th className="py-3 px-3 font-medium">Linked Students</th>
              <th className="py-3 px-3 font-medium">Address</th>
              <th className="py-3 px-3 font-medium">Origin</th>
              {(canUpdate || canDelete) && (
                <th className="py-3 pl-3 font-medium text-right">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {paginated.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="py-3 pr-4">
                  <div className="font-medium text-[#0B1F3A] dark:text-white">{p.full_name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {p.relationship} · {p.occupation || 'Parent'}
                  </div>
                </td>
                <td className="py-3 px-3">
                  <div className="font-mono text-xs text-slate-800 dark:text-slate-200">
                    {p.phone}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{p.email}</div>
                </td>
                <td className="py-3 px-3 text-xs text-slate-800 dark:text-slate-200 font-medium">
                  {p.linked_students || '—'}
                </td>
                <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400">{p.address}</td>
                <td className="py-3 px-3">
                  <RecordSourceText source={p.record_source} />
                </td>
                {(canUpdate || canDelete) && (
                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {canUpdate && (
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B1F3A] dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PaginationBar page={page} pageSize={pageSize} totalItems={filtered.length} onPageChange={setPage} />

      <Modal open={modalOpen} title={editing ? 'Update Guardian' : 'Add Parent / Guardian'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Relationship
              </label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value as ParentRecord['relationship'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Father">Father</option>
                <option value="Mother">Mother</option>
                <option value="Guardian">Guardian</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone
              </label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Occupation
              </label>
              <input
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Emergency Phone
              </label>
              <input
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Home Address
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Save Guardian
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Remove Parent / Guardian Record"
        message="Are you sure you want to remove this family guardian record? Linked students will retain their core admission details."
        confirmLabel="Remove Guardian"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
