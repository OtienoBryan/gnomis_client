import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from '../services/api';
import LeaveReportPage from './LeaveReportPage';
import { loadLogo, drawLogo } from '../utils/pdfLogo';

interface LeaveType {
  id: number;
  name: string;
  default_days: number;
}

interface Balance {
  leave_type_id: number;
  entitlement: number;
  taken: number;
  balance: number;
}

interface EmployeeBalances {
  id: number;
  name: string;
  employeeNumber: string;
  department: string;
  balances: Balance[];
}

const inputClass =
  'border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500';

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

const LeaveBalancesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'report' ? 'report' : 'balances';
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [employees, setEmployees] = useState<EmployeeBalances[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [exporting, setExporting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/leave-requests/balances', { params: { year } });
      setLeaveTypes(res.data.leave_types || []);
      setEmployees(res.data.employees || []);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to load leave balances');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  const departments = useMemo(
    () => Array.from(new Set(employees.map(e => e.department).filter(d => d && d !== '-'))).sort(),
    [employees]
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter(e => {
      if (department && e.department !== department) return false;
      if (!q) return true;
      return e.name.toLowerCase().includes(q) || String(e.employeeNumber).toLowerCase().includes(q);
    });
  }, [employees, search, department]);

  const annualId = leaveTypes.find(t => t.name.toLowerCase().includes('annual'))?.id;
  const annualOf = (e: EmployeeBalances) => e.balances.find(b => b.leave_type_id === annualId);
  const lowAnnual = rows.filter(e => (annualOf(e)?.balance ?? Infinity) <= 5).length;
  const annualTaken = rows.reduce((t, e) => t + (annualOf(e)?.taken || 0), 0);
  const avgAnnual = rows.length ? rows.reduce((t, e) => t + (annualOf(e)?.balance || 0), 0) / rows.length : 0;

  const exportPdf = async () => {
    setExporting(true);
    try {
      const logo = await loadLogo();
      const doc = new jsPDF({ orientation: 'landscape' });
      const titleX = drawLogo(doc, logo);
      doc.setFontSize(14);
      doc.text(`Leave Balances ${year}`, titleX, 17);
      doc.setFontSize(9);
      doc.text(`Department: ${department || 'All'}   Employees: ${rows.length}   Balance = entitlement - approved days taken`, 14, 30);
      autoTable(doc, {
        startY: 35,
        head: [['Employee', 'Dept', ...leaveTypes.map(t => `${t.name} (of ${t.default_days})`)]],
        body: rows.map(e => [
          e.name,
          e.department,
          ...leaveTypes.map(t => {
            const b = e.balances.find(x => x.leave_type_id === t.id);
            return b ? `${fmt(b.balance)} (taken ${fmt(b.taken)})` : '-';
          }),
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [220, 38, 38] },
      });
      doc.save(`leave-balances-${year}.pdf`);
    } finally {
      setExporting(false);
    }
  };

  const th = 'px-4 py-2.5 text-[10px] font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap';
  const stat = (label: string, value: string, hint: string) => (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 min-w-0">
      <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">{label}</p>
      <p className="text-lg font-bold text-gray-900 truncate">{value}</p>
      <p className="text-[10px] text-gray-400">{hint}</p>
    </div>
  );

  const tabBtn = (key: 'balances' | 'report', label: string) => (
    <button
      type="button"
      onClick={() => setSearchParams(key === 'report' ? { tab: 'report' } : {})}
      className={`px-4 py-2 text-xs font-medium border-b-2 -mb-px transition-colors ${
        tab === key ? 'border-red-600 text-red-600' : 'border-transparent text-gray-500 hover:text-gray-700'
      }`}
    >
      {label}
    </button>
  );

  const tabs = (
    <div className="px-4 sm:px-6 lg:px-8 pt-3 bg-white border-b border-gray-200 flex gap-2">
      {tabBtn('balances', 'Leave Balances')}
      {tabBtn('report', 'Annual Leave Report')}
    </div>
  );

  if (tab === 'report') {
    return (
      <div>
        {tabs}
        <LeaveReportPage />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f3f5fd]">
      {tabs}
      <div className="w-full py-5 px-4 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-lg font-bold text-gray-900">Leave Balances</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Days remaining per leave type for every active employee: entitlement minus approved leave taken in {year}.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select className={inputClass} value={year} onChange={e => setYear(Number(e.target.value))}>
              {[thisYear, thisYear - 1, thisYear - 2].map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={exportPdf}
              disabled={loading || exporting || rows.length === 0}
              className="px-3 py-1.5 border border-gray-200 rounded-lg shadow-sm text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
            >
              {exporting ? 'Exporting...' : 'Export PDF'}
            </button>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="px-3 py-1.5 border border-gray-200 rounded-lg shadow-sm text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
            >
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-xl p-3 text-red-700 text-xs">{error}</div>}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          {stat('Employees', String(rows.length), department || 'All departments')}
          {stat('Annual leave taken', fmt(annualTaken), 'Days, all employees shown')}
          {stat('Avg annual balance', fmt(Math.round(avgAnnual * 10) / 10), 'Days remaining per employee')}
          {stat('Low annual balance', String(lowAnnual), '5 days or fewer left')}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center gap-2 justify-end">
            <select className={`${inputClass} w-44`} value={department} onChange={e => setDepartment(e.target.value)}>
              <option value="">All departments</option>
              {departments.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <input
              className={`${inputClass} w-56`}
              placeholder="Search name or employee no..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          {loading ? (
            <div className="p-12 text-center">
              <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-red-600 mx-auto"></div>
            </div>
          ) : rows.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-400">No employees found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100">
                <thead className="bg-gray-50">
                  <tr>
                    <th className={`${th} text-left`}>Employee</th>
                    <th className={`${th} text-left`}>Department</th>
                    {leaveTypes.map(t => (
                      <th key={t.id} className={`${th} text-right`}>
                        {t.name}
                        <span className="block normal-case font-normal text-gray-400">of {t.default_days} days</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map(e => (
                    <tr key={e.id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="text-xs font-semibold text-gray-900">{e.name}</div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-xs text-gray-700">{e.department}</td>
                      {leaveTypes.map(t => {
                        const b = e.balances.find(x => x.leave_type_id === t.id);
                        if (!b) return <td key={t.id} className="px-4 py-2.5 text-right text-xs text-gray-400">-</td>;
                        const low = b.entitlement > 0 && b.balance <= 0;
                        return (
                          <td key={t.id} className="px-4 py-2.5 whitespace-nowrap text-right">
                            <div className={`text-xs font-semibold ${low ? 'text-red-600' : 'text-gray-900'}`}>{fmt(b.balance)}</div>
                            <div className="text-[10px] text-gray-400">taken {fmt(b.taken)}</div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LeaveBalancesPage;
