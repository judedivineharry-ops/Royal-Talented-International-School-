import { FormEvent, useEffect, useState } from 'react';
import { Edit3, Plus, Trash2, Wrench } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api';
import {
  PermissionAction,
  TransportRouteRecord,
  VehicleMaintenanceRecord,
} from '../../types/school';
import { RecordSourceText, StatusText } from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function TransportModule({ permissions }: { permissions: PermissionAction[] }) {
  const [tab, setTab] = useState<'routes' | 'maintenance'>('routes');
  const [routes, setRoutes] = useState<TransportRouteRecord[]>([]);
  const [maintenanceLogs, setMaintenanceLogs] = useState<VehicleMaintenanceRecord[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<TransportRouteRecord | null>(null);
  const [routeCode, setRouteCode] = useState('');
  const [routeName, setRouteName] = useState('');
  const [busNumber, setBusNumber] = useState('RTIS-BUS-05');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [pickup, setPickup] = useState('06:45 AM');
  const [dropoff, setDropoff] = useState('03:30 PM');
  const [capacity, setCapacity] = useState('32');
  const [assigned, setAssigned] = useState('0');
  const [monthlyFee, setMonthlyFee] = useState('185');
  const [routeStatus, setRouteStatus] = useState<'Active' | 'Maintenance'>('Active');

  const [maintModalOpen, setMaintModalOpen] = useState(false);
  const [maintRouteId, setMaintRouteId] = useState('');
  const [maintDate, setMaintDate] = useState(new Date().toISOString().slice(0, 10));
  const [maintType, setMaintType] = useState('Routine Engine & Brake Inspection');
  const [maintCost, setMaintCost] = useState('250');
  const [maintVendor, setMaintVendor] = useState('');
  const [maintNextDue, setMaintNextDue] = useState('');
  const [maintStatus, setMaintStatus] = useState<'Completed' | 'Scheduled'>('Completed');
  const [maintNotes, setMaintNotes] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setError(null);
    try {
      const [rRows, mRows] = await Promise.all([
        apiRequest<TransportRouteRecord[]>('/api/transport'),
        apiRequest<VehicleMaintenanceRecord[]>('/api/transport/maintenance').catch(
          () => [] as VehicleMaintenanceRecord[]
        ),
      ]);
      setRoutes(rRows);
      setMaintenanceLogs(mRows);
      if (rRows.length > 0 && !maintRouteId) setMaintRouteId(String(rRows[0].id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load transport fleet data.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateRoute = () => {
    setEditingRoute(null);
    setRouteCode('');
    setRouteName('');
    setBusNumber('RTIS-BUS-05');
    setDriverName('');
    setDriverPhone('');
    setPickup('06:45 AM');
    setDropoff('03:30 PM');
    setCapacity('32');
    setAssigned('0');
    setMonthlyFee('185');
    setRouteStatus('Active');
    setModalOpen(true);
  };

  const openEditRoute = (r: TransportRouteRecord) => {
    setEditingRoute(r);
    setRouteCode(r.route_code);
    setRouteName(r.route_name);
    setBusNumber(r.bus_number);
    setDriverName(r.driver_name);
    setDriverPhone(r.driver_phone);
    setPickup(r.pickup_schedule);
    setDropoff(r.dropoff_schedule);
    setCapacity(String(r.capacity));
    setAssigned(String(r.assigned_students));
    setMonthlyFee(String(r.monthly_fee));
    setRouteStatus(r.status);
    setModalOpen(true);
  };

  const handleSaveRoute = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        route_code: routeCode,
        route_name: routeName,
        bus_number: busNumber,
        driver_name: driverName,
        driver_phone: driverPhone,
        pickup_schedule: pickup,
        dropoff_schedule: dropoff,
        capacity: Number(capacity) || 30,
        assigned_students: Number(assigned) || 0,
        monthly_fee: Number(monthlyFee) || 150,
        status: routeStatus,
      };
      if (editingRoute) {
        await apiRequest(`/api/transport/${editingRoute.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/transport', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transport route.');
    }
  };

  const handleSaveMaintenance = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/transport/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          route_id: Number(maintRouteId),
          service_date: maintDate,
          maintenance_type: maintType,
          cost: Number(maintCost) || 0,
          service_vendor: maintVendor,
          next_due_date: maintNextDue,
          status: maintStatus,
          notes: maintNotes,
        }),
      });
      setMaintModalOpen(false);
      setMaintVendor('');
      setMaintNotes('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log maintenance record.');
    }
  };

  const handleDeleteRoute = async () => {
    if (!confirmDeleteId) return;
    setError(null);
    try {
      await apiRequest(`/api/transport/${confirmDeleteId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove transport route.');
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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
            School Transport &amp; Fleet Operations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {routes.length} routes · {routes.reduce((s, r) => s + r.assigned_students, 0)} students
            assigned · {maintenanceLogs.length} maintenance logs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setTab('routes')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'routes'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Bus Routes ({routes.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('maintenance')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'maintenance'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Maintenance Logs ({maintenanceLogs.length})</span>
            </button>
          </div>

          {canCreate && tab === 'routes' && (
            <button
              type="button"
              onClick={openCreateRoute}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
              <span>Add Bus Route</span>
            </button>
          )}

          {canCreate && tab === 'maintenance' && (
            <button
              type="button"
              onClick={() => setMaintModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
              <span>Log Vehicle Service</span>
            </button>
          )}
        </div>
      </div>

      {tab === 'routes' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-4 font-medium">Route Code</th>
                <th className="py-3 px-3 font-medium">Route &amp; Bus</th>
                <th className="py-3 px-3 font-medium">Driver &amp; Contact</th>
                <th className="py-3 px-3 font-medium">Schedule</th>
                <th className="py-3 px-3 font-medium text-right">Occupancy</th>
                <th className="py-3 px-3 font-medium text-right">Monthly Fee</th>
                <th className="py-3 px-3 font-medium">Status</th>
                <th className="py-3 px-3 font-medium">Origin</th>
                {(canUpdate || canDelete) && (
                  <th className="py-3 pl-3 font-medium text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {routes.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158] whitespace-nowrap">
                    {r.route_code}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-medium text-slate-900 dark:text-white">{r.route_name}</div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {r.bus_number}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="text-slate-800 dark:text-slate-200">{r.driver_name}</div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {r.driver_phone}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {r.pickup_schedule} / {r.dropoff_schedule}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {r.assigned_students} / {r.capacity}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0B1F3A] dark:text-[#E5C158] font-medium">
                    {formatCurrency(r.monthly_fee)}
                  </td>
                  <td className="py-3 px-3">
                    <StatusText
                      status={r.status}
                      tone={r.status === 'Active' ? 'positive' : 'warning'}
                    />
                  </td>
                  <td className="py-3 px-3">
                    <RecordSourceText source={r.record_source} />
                  </td>
                  {(canUpdate || canDelete) && (
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => openEditRoute(r)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B1F3A] dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(r.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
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
      ) : (
        <div className="overflow-x-auto">
          {maintenanceLogs.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No fleet maintenance service logs recorded yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4 font-medium">Bus &amp; Route</th>
                  <th className="py-3 px-3 font-medium">Service Description</th>
                  <th className="py-3 px-3 font-medium">Vendor</th>
                  <th className="py-3 px-3 font-medium">Service Date</th>
                  <th className="py-3 px-3 font-medium">Next Due</th>
                  <th className="py-3 px-3 font-medium text-right">Cost</th>
                  <th className="py-3 pl-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {maintenanceLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4">
                      <div className="font-mono text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158]">
                        {log.bus_number}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {log.route_name}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {log.maintenance_type}
                      </div>
                      {log.notes && (
                        <div className="text-xs text-slate-500 dark:text-slate-400">{log.notes}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300">
                      {log.service_vendor || 'Campus Workshop'}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {log.service_date}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {log.next_due_date || '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#0B1F3A] dark:text-white">
                      {formatCurrency(log.cost)}
                    </td>
                    <td className="py-3 pl-3">
                      <StatusText
                        status={log.status}
                        tone={log.status === 'Completed' ? 'positive' : 'warning'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Add / Edit Route Modal */}
      <Modal
        open={modalOpen}
        title={editingRoute ? 'Update School Transport Route' : 'Add School Transport Route'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSaveRoute} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Route Code
              </label>
              <input
                disabled={Boolean(editingRoute)}
                value={routeCode}
                onChange={(e) => setRouteCode(e.target.value)}
                placeholder="RTE-05"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white disabled:bg-slate-50 dark:disabled:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Route Name
              </label>
              <input
                required
                value={routeName}
                onChange={(e) => setRouteName(e.target.value)}
                placeholder="e.g. Chevron & Ajah Corridor"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bus Number
              </label>
              <input
                value={busNumber}
                onChange={(e) => setBusNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Driver Name
              </label>
              <input
                required
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Driver Phone
              </label>
              <input
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Monthly Fee ($)
              </label>
              <input
                type="number"
                value={monthlyFee}
                onChange={(e) => setMonthlyFee(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Morning Pickup
              </label>
              <input
                value={pickup}
                onChange={(e) => setPickup(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Afternoon Dropoff
              </label>
              <input
                value={dropoff}
                onChange={(e) => setDropoff(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bus Capacity
              </label>
              <input
                type="number"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assigned Students
              </label>
              <input
                type="number"
                value={assigned}
                onChange={(e) => setAssigned(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Fleet Status
              </label>
              <select
                value={routeStatus}
                onChange={(e) => setRouteStatus(e.target.value as 'Active' | 'Maintenance')}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Active">Active</option>
                <option value="Maintenance">Maintenance</option>
              </select>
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
              {editingRoute ? 'Save Changes' : 'Save Route'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Vehicle Maintenance Modal */}
      <Modal
        open={maintModalOpen}
        title="Log Bus Maintenance & Inspection"
        onClose={() => setMaintModalOpen(false)}
      >
        <form onSubmit={handleSaveMaintenance} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Vehicle / Route
              </label>
              <select
                value={maintRouteId}
                onChange={(e) => setMaintRouteId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.bus_number} — {r.route_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Service Type / Work Performed
              </label>
              <input
                required
                value={maintType}
                onChange={(e) => setMaintType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Service Date
              </label>
              <input
                type="date"
                value={maintDate}
                onChange={(e) => setMaintDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Next Service Due
              </label>
              <input
                type="date"
                value={maintNextDue}
                onChange={(e) => setMaintNextDue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Service Cost ($)
              </label>
              <input
                type="number"
                min={0}
                value={maintCost}
                onChange={(e) => setMaintCost(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={maintStatus}
                onChange={(e) => setMaintStatus(e.target.value as 'Completed' | 'Scheduled')}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Completed">Completed</option>
                <option value="Scheduled">Scheduled</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Vendor &amp; Mechanic Notes
              </label>
              <input
                value={maintVendor}
                onChange={(e) => setMaintVendor(e.target.value)}
                placeholder="Authorized workshop or mechanic"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white mb-2"
              />
              <input
                value={maintNotes}
                onChange={(e) => setMaintNotes(e.target.value)}
                placeholder="Parts replaced or inspection remarks"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMaintModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Save Service Log
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete Transport Route"
        message="Are you sure you want to remove this school bus route? Maintenance logs associated with this bus will also be removed."
        confirmLabel="Delete Route"
        onConfirm={handleDeleteRoute}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
