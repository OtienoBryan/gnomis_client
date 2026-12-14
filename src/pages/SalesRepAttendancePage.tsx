import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiSearch, FiFilter, FiDownload, FiRefreshCw, FiCalendar, FiX, FiChevronLeft, FiChevronRight, FiChevronDown } from 'react-icons/fi';
import api from '../services/api';

interface AttendanceRecord {
  id: number;
  staff_id: number;
  name: string;
  department: string;
  role?: string;
  photo_url?: string;
  date: string;
  checkin_time: string | null;
  checkout_time: string | null;
}

interface StaffMember {
  id: number;
  name: string;
  role: string;
  department: string;
  photo_url?: string;
  status?: number;
}

interface RepRow {
  staff_id: number;
  name: string;
  department: string;
  role: string;
  photo_url?: string;
  date: string | null;
  first_checkin: string | null;
  last_checkout: string | null;
  absent: boolean;
}

const PAGE_SIZE = 25;
const LUNCH_MINUTES = 30;
const SALES_REP_ROLES = ['sales rep', 'team leader', 'fmr', 'merchandiser', 'van sales'];

const isoDay = (d: Date) => {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 10);
};

const fmtTime = (v: string | null) =>
  v ? new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;

const fmtMins = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

const initials = (name: string) =>
  (name || '?').split(' ').filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join('');

const isLate = (checkin: string | null, date: string | null) =>
  !!checkin && !!date && new Date(checkin) > new Date(`${date} 08:00:00`);

const SalesRepAttendancePage: React.FC = () => {
  const navigate = useNavigate();
  const todayStr = isoDay(new Date());

  const [rawRecords, setRawRecords] = useState<AttendanceRecord[]>([]);
  const [allReps, setAllReps] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [date, setDate] = useState(todayStr);
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'present' | 'absent'>('all');

  const [sortBy, setSortBy] = useState<'name' | 'checkin' | 'dept'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  // Fetch staff list once
  useEffect(() => {
    api.get('/staff')
      .then(res => {
        const all: StaffMember[] = Array.isArray(res.data) ? res.data : [];
        setAllReps(all.filter(s =>
          (s.status === undefined || s.status === 1) &&
          SALES_REP_ROLES.some(r => (s.role || '').toLowerCase().includes(r))
        ));
      })
      .catch(() => {});
  }, []);

  // Fetch attendance for the selected date
  useEffect(() => {
    const fetch = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.append('start_date', date);
        params.append('end_date', date);
        const res = await api.get(`/attendance?${params.toString()}`);
        setRawRecords(Array.isArray(res.data) ? res.data : []);
        setPage(1);
      } catch (err: any) {
        setError(err.response?.data?.message || err.message || 'Failed to fetch data');
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [date, reloadKey]);

  // Group attendance records by staff_id for the selected date
  const attendanceByRep = useMemo(() => {
    const map = new Map<number, { first_checkin: string | null; last_checkout: string | null }>();
    for (const r of rawRecords) {
      const existing = map.get(r.staff_id);
      if (!existing) {
        map.set(r.staff_id, { first_checkin: r.checkin_time, last_checkout: r.checkout_time });
      } else {
        if (r.checkin_time && (!existing.first_checkin || new Date(r.checkin_time) < new Date(existing.first_checkin))) {
          existing.first_checkin = r.checkin_time;
        }
        if (r.checkout_time && (!existing.last_checkout || new Date(r.checkout_time) > new Date(existing.last_checkout))) {
          existing.last_checkout = r.checkout_time;
        }
      }
    }
    return map;
  }, [rawRecords]);

  // Build full rows: all sales reps, with attendance data or absent
  const rows = useMemo<RepRow[]>(() => {
    return allReps.map(rep => {
      const att = attendanceByRep.get(rep.id);
      return {
        staff_id: rep.id,
        name: rep.name,
        department: rep.department,
        role: rep.role,
        photo_url: rep.photo_url,
        date,
        first_checkin: att?.first_checkin ?? null,
        last_checkout: att?.last_checkout ?? null,
        absent: !att,
      };
    });
  }, [allReps, attendanceByRep, date]);

  const departments = useMemo(
    () => [...new Set(rows.map(r => r.department).filter(Boolean))].sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    let data = rows;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      data = data.filter(r => r.name.toLowerCase().includes(q) || r.department.toLowerCase().includes(q) || r.role.toLowerCase().includes(q));
    }
    if (deptFilter) data = data.filter(r => r.department === deptFilter);
    if (statusFilter === 'present') data = data.filter(r => !r.absent);
    if (statusFilter === 'absent') data = data.filter(r => r.absent);

    return [...data].sort((a, b) => {
      let av: string, bv: string;
      if (sortBy === 'checkin') { av = a.first_checkin || ''; bv = b.first_checkin || ''; }
      else if (sortBy === 'dept') { av = a.department.toLowerCase(); bv = b.department.toLowerCase(); }
      else { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      if (sortOrder === 'asc') return av < bv ? -1 : av > bv ? 1 : 0;
      return av > bv ? -1 : av < bv ? 1 : 0;
    });
  }, [rows, searchTerm, deptFilter, statusFilter, sortBy, sortOrder]);

  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);

  const stats = useMemo(() => {
    const present = rows.filter(r => !r.absent).length;
    const absent = rows.filter(r => r.absent).length;
    const late = rows.filter(r => isLate(r.first_checkin, r.date)).length;
    return { total: rows.length, present, absent, late };
  }, [rows]);

  const workingMins = (r: RepRow) => {
    if (!r.first_checkin) return null;
    const out = r.last_checkout ? new Date(r.last_checkout) : new Date();
    const spent = Math.floor((out.getTime() - new Date(r.first_checkin).getTime()) / 60000);
    return spent < 0 ? null : Math.max(0, spent - LUNCH_MINUTES);
  };

  const exportCSV = () => {
    const headers = ['Name', 'Department', 'Role', 'Date', 'First Check-in', 'Last Check-out', 'Working Hours', 'Status'];
    const csvRows = filtered.map(r => {
      const wh = workingMins(r);
      return [
        r.name, r.department, r.role,
        r.date || '',
        fmtTime(r.first_checkin) || '-',
        fmtTime(r.last_checkout) || '-',
        wh === null ? '-' : fmtMins(wh),
        r.absent ? 'Not checked in' : !r.last_checkout ? 'No checkout' : 'Present',
      ].join(',');
    });
    const blob = new Blob([[headers.join(','), ...csvRows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-rep-attendance-${date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shiftDate = (n: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + n);
    setDate(isoDay(d));
  };

  const sortHeader = (key: 'name' | 'checkin' | 'dept', label: string) => (
    <button
      type="button"
      onClick={() => { setSortBy(key); setSortOrder(sortBy === key && sortOrder === 'asc' ? 'desc' : 'asc'); setPage(1); }}
      className="inline-flex items-center gap-1 hover:text-gray-900"
    >
      {label}
      <span className={sortBy === key ? 'text-red-600' : 'text-gray-300'}>
        {sortBy === key ? (sortOrder === 'asc' ? '↑' : '↓') : '↕'}
      </span>
    </button>
  );

  const pageNumbers = (): (number | '…')[] => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const out: (number | '…')[] = [1];
    const from = Math.max(2, page - 1);
    const to = Math.min(totalPages - 1, page + 1);
    if (from > 2) out.push('…');
    for (let i = from; i <= to; i++) out.push(i);
    if (to < totalPages - 1) out.push('…');
    out.push(totalPages);
    return out;
  };

  const inputCls = 'block w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-1 focus:ring-red-500 focus:border-red-500 text-sm';

  return (
    <div className="w-full min-h-screen bg-gray-50 py-6 px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sales Rep Attendance</h1>
          <p className="mt-1 text-sm text-gray-500">
            {new Date(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => navigate(-1)} className="inline-flex items-center px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 bg-white hover:bg-gray-50">
            <FiChevronLeft className="w-4 h-4 mr-1" /> Back
          </button>
          <button onClick={() => setReloadKey(k => k + 1)} className="inline-flex items-center px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 bg-white hover:bg-gray-50">
            <FiRefreshCw className={`w-4 h-4 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={exportCSV} className="inline-flex items-center px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 bg-white hover:bg-gray-50">
            <FiDownload className="w-4 h-4 mr-1" /> Export CSV
          </button>
        </div>
      </div>

      {/* Date navigator */}
      <div className="bg-white rounded-xl border border-gray-200 p-3 mb-4 flex items-center gap-3">
        <button onClick={() => shiftDate(-1)} className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-600">
          <FiChevronLeft className="w-4 h-4" />
        </button>
        <div className="flex-1 flex items-center gap-2">
          <FiCalendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
          <input
            type="date"
            value={date}
            onChange={e => { setDate(e.target.value); setPage(1); }}
            className="flex-1 text-sm font-medium text-gray-900 border-0 focus:ring-0 bg-transparent cursor-pointer"
          />
        </div>
        <div className="flex gap-1.5">
          {[
            { label: 'Today', val: todayStr },
            { label: 'Yesterday', val: isoDay(new Date(Date.now() - 86400000)) },
          ].map(q => (
            <button
              key={q.label}
              onClick={() => { setDate(q.val); setPage(1); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                date === q.val ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <button onClick={() => shiftDate(1)} disabled={date >= todayStr} className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed">
          <FiChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-3 mb-4">
        {[
          { label: 'Total Reps', value: stats.total, text: 'text-gray-900', onClick: undefined },
          { label: 'Present', value: stats.present, text: 'text-green-700', onClick: () => { setStatusFilter('present'); setPage(1); } },
          { label: 'Not Checked In', value: stats.absent, text: 'text-red-700', onClick: () => { setStatusFilter('absent'); setPage(1); } },
          { label: 'Late Arrivals', value: stats.late, text: 'text-amber-700', onClick: undefined },
        ].map(c => (
          <div
            key={c.label}
            onClick={c.onClick}
            role={c.onClick ? 'button' : undefined}
            tabIndex={c.onClick ? 0 : undefined}
            onKeyDown={c.onClick ? e => { if (e.key === 'Enter') c.onClick!(); } : undefined}
            className={`bg-white rounded-lg border border-gray-200 px-3 py-2 ${c.onClick ? 'cursor-pointer hover:border-red-300 hover:shadow-sm transition' : ''}`}
          >
            <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">{c.label}</p>
            <p className={`mt-0.5 text-xl font-bold leading-none ${c.text}`}>{loading ? '–' : c.value}</p>
          </div>
        ))}
      </div>

      {/* Collapsible filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-5">
        <button
          type="button"
          onClick={() => setShowFilters(v => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-gray-900">
            <FiFilter className="w-4 h-4 text-gray-500" />
            Filters
            {(searchTerm || deptFilter || statusFilter !== 'all') && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-100 text-red-700">Active</span>
            )}
          </span>
          <FiChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
        </button>

        {showFilters && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-1">
              <label className="block text-xs font-medium text-gray-600 mb-1">Search</label>
              <div className="relative">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Name, department or role..."
                  value={searchTerm}
                  onChange={e => { setSearchTerm(e.target.value); setPage(1); }}
                  className={`${inputCls} pl-9`}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Department</label>
              <select value={deptFilter} onChange={e => { setDeptFilter(e.target.value); setPage(1); }} className={inputCls}>
                <option value="">All departments</option>
                {departments.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
              <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value as any); setPage(1); }} className={inputCls}>
                <option value="all">All</option>
                <option value="present">Present</option>
                <option value="absent">Not checked in</option>
              </select>
            </div>
            {(searchTerm || deptFilter || statusFilter !== 'all') && (
              <div className="md:col-span-3 flex justify-end">
                <button
                  onClick={() => { setSearchTerm(''); setDeptFilter(''); setStatusFilter('all'); setPage(1); }}
                  className="text-xs text-red-600 hover:text-red-800 font-medium"
                >
                  Reset filters
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-5 flex items-center text-sm">
          <span className="text-red-700">{error}</span>
          <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700 text-lg leading-none"><FiX /></button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">
            Reps <span className="text-gray-400 font-normal">({filtered.length})</span>
          </h3>
          {loading && <span className="text-xs text-gray-500">Loading…</span>}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <th className="px-5 py-3">{sortHeader('name', 'Sales Rep')}</th>
                <th className="px-5 py-3">{sortHeader('dept', 'Department')}</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">{sortHeader('checkin', 'First Check-in')}</th>
                <th className="px-5 py-3">Last Check-out</th>
                <th className="px-5 py-3">Working Hours</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {loading && paginated.length === 0 ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-5 py-4">
                      <div className="h-8 rounded bg-gray-100 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-14 text-center text-gray-500">
                    <FiCalendar className="w-10 h-10 mx-auto mb-3 text-gray-300" />
                    <div className="text-base font-medium text-gray-700">No reps found</div>
                    <div className="text-sm">Try clearing the filters</div>
                  </td>
                </tr>
              ) : (
                paginated.map(r => {
                  const late = isLate(r.first_checkin, r.date);
                  const wh = workingMins(r);
                  const open = !r.absent && !r.last_checkout;
                  return (
                    <tr key={r.staff_id} className={`hover:bg-gray-50 transition-colors ${r.absent ? 'bg-red-50/30' : ''}`}>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          {r.photo_url ? (
                            <img src={r.photo_url} alt={r.name} className="h-8 w-8 rounded-full object-cover border border-gray-200 flex-shrink-0" />
                          ) : (
                            <div className="h-8 w-8 rounded-full bg-red-100 text-red-700 flex items-center justify-center text-xs font-semibold flex-shrink-0">
                              {initials(r.name)}
                            </div>
                          )}
                          <span className="text-sm font-medium text-gray-900">{r.name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-sm text-gray-700">{r.department || '-'}</td>
                      <td className="px-5 py-3 whitespace-nowrap text-sm text-gray-700">{r.role || '-'}</td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        {r.first_checkin ? (
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-gray-900">{fmtTime(r.first_checkin)}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${late ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}>
                              {late ? 'Late' : 'On time'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-sm text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-sm text-gray-900">
                        {fmtTime(r.last_checkout) || <span className="text-gray-400">-</span>}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                        {wh === null ? (
                          <span className="text-gray-400">-</span>
                        ) : (
                          <>
                            {fmtMins(wh)}
                            {open && <span className="ml-1 text-xs text-gray-400">(running)</span>}
                          </>
                        )}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        {r.absent ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">Not checked in</span>
                        ) : open ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">No checkout</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">Present</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-5 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-gray-200">
            <p className="text-sm text-gray-600">
              Showing <span className="font-medium">{(page - 1) * PAGE_SIZE + 1}</span>–
              <span className="font-medium">{Math.min(page * PAGE_SIZE, filtered.length)}</span> of{' '}
              <span className="font-medium">{filtered.length}</span>
            </p>
            <nav className="inline-flex items-center gap-1">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="p-2 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">
                <FiChevronLeft className="h-4 w-4" />
              </button>
              {pageNumbers().map((n, i) =>
                n === '…' ? (
                  <span key={`e${i}`} className="px-2 text-gray-400">…</span>
                ) : (
                  <button
                    key={n}
                    onClick={() => setPage(n)}
                    className={`min-w-[2.25rem] px-2 py-1.5 rounded-lg border text-sm font-medium ${
                      n === page ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {n}
                  </button>
                )
              )}
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="p-2 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">
                <FiChevronRight className="h-4 w-4" />
              </button>
            </nav>
          </div>
        )}
      </div>
    </div>
  );
};

export default SalesRepAttendancePage;
