import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { DateTime } from 'luxon';
import { salesService, SalesRep, Country } from '../services/salesService';
import { Users, ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const isoDay = (d: Date) => {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 10);
};

const API_BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

interface LoginHistory {
  id: number;
  userId: number;
  sessionStart: string;
  sessionEnd?: string;
}

interface JourneyPlan {
  id: number;
  userId: number;
  clientId: number;
  date: string;
  checkInTime?: string;
  status?: number;
}

type ActiveRep = SalesRep & { sessionStart: string; sessionEnd?: string; clientsVisited: number; absent?: boolean };

const formatDate = (dateString: string) => {
  if (!dateString) return 'N/A';
  const date = DateTime.fromISO(dateString);
  if (date.isValid) return date.toFormat('EEE, d MMM yyyy');
  const nativeDate = new Date(dateString);
  if (isNaN(nativeDate.getTime())) return 'Invalid Date';
  return nativeDate.toDateString();
};

const LUNCH_MINUTES = 30;

const fmtMins = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

const calculateWorkingTime = (startTime: string, endTime?: string, pageDate?: string): string => {
  if (!startTime) return 'N/A';
  const start = new Date(startTime);
  const todayIso = isoDay(new Date());
  let end: Date;
  if (endTime) {
    end = new Date(endTime);
  } else if (!pageDate || pageDate === todayIso) {
    end = new Date();
  } else {
    end = new Date(start);
    end.setHours(17, 0, 0, 0);
  }
  const totalMins = Math.floor((end.getTime() - start.getTime()) / 60000);
  if (totalMins < 0) return 'N/A';
  return fmtMins(Math.max(0, totalMins - LUNCH_MINUTES));
};

const AttendanceActiveRepsPage: React.FC = () => {
  const { date: dateParam } = useParams<{ date: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const todayStr = isoDay(new Date());

  const date = dateParam || todayStr;

  const shiftDate = (n: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + n);
    navigate(`/overall-attendance/reps/${isoDay(d)}`);
  };

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [journeyPlans, setJourneyPlans] = useState<JourneyPlan[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistory[]>([]);
  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryFilter, setCountryFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError(null);

    const journeyPlansParams = new URLSearchParams({ startDate: date, endDate: date });
    if (user?.role === 'leader' && user?.id) {
      journeyPlansParams.append('team_leader_id', user.id.toString());
    }
    const salesRepsParams = new URLSearchParams({ status: '1' });
    if (user?.role === 'leader' && user?.id) {
      salesRepsParams.append('leader_id', user.id.toString());
    }

    Promise.all([
      axios.get(`${API_BASE_URL}/journey-plans?${journeyPlansParams.toString()}`, { headers: getAuthHeaders(), signal }),
      axios.get(`${API_BASE_URL}/login-history?startDate=${date}&endDate=${date}`, { headers: getAuthHeaders(), signal }),
      axios.get(`${API_BASE_URL}/sales-reps?${salesRepsParams.toString()}`, { headers: getAuthHeaders(), signal }),
      salesService.getCountries().catch(() => []),
    ])
      .then(([journeyRes, loginRes, salesRepsRes, countriesData]) => {
        const salesRepsData = salesRepsRes.data?.success && Array.isArray(salesRepsRes.data.data)
          ? salesRepsRes.data.data
          : (Array.isArray(salesRepsRes.data) ? salesRepsRes.data : []);
        setJourneyPlans(Array.isArray(journeyRes.data) ? journeyRes.data : []);
        setLoginHistory(Array.isArray(loginRes.data) ? loginRes.data : []);
        setSalesReps(Array.isArray(salesRepsData) ? salesRepsData : []);
        setCountries(Array.isArray(countriesData) ? countriesData : []);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'CanceledError') return;
        console.error('Error fetching active sales reps:', err);
        setError(`Failed to fetch data: ${err.response?.data?.message || err.message || 'Unknown error'}`);
        setLoading(false);
      });

    return () => controller.abort();
  }, [date, user?.role, user?.id]);

  const allRepsWithStatus: ActiveRep[] = useMemo(() => {
    const activeRepIds = new Set(
      journeyPlans
        .filter(jp => (jp.status === 1 || jp.status === 2) && jp.userId)
        .map(jp => jp.userId)
    );

    return salesReps.map((rep): ActiveRep => {
      if (!activeRepIds.has(rep.id)) {
        return { ...rep, sessionStart: '', sessionEnd: undefined, clientsVisited: 0, absent: true };
      }
      const login = loginHistory.find(lh => lh.userId === rep.id);
      const clientsVisited = journeyPlans.filter(jp =>
        jp.userId === rep.id && jp.checkInTime && (jp.status === 1 || jp.status === 2)
      ).length;
      return { ...rep, sessionStart: login?.sessionStart || '', sessionEnd: login?.sessionEnd, clientsVisited, absent: false };
    }).sort((a, b) => {
      if (a.absent && !b.absent) return 1;
      if (!a.absent && b.absent) return -1;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [journeyPlans, loginHistory, salesReps]);

  const roles = useMemo(() => [...new Set(allRepsWithStatus.map(r => r.role).filter(Boolean))].sort(), [allRepsWithStatus]);

  const filteredReps = useMemo(() => {
    let reps = allRepsWithStatus;
    if (countryFilter) reps = reps.filter(r => r.country === countryFilter);
    if (roleFilter) reps = reps.filter(r => r.role === roleFilter);
    return reps;
  }, [allRepsWithStatus, countryFilter, roleFilter]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="w-full mx-auto px-4 py-4">
        {/* Header */}
        <div className="bg-white border border-gray-200 rounded-md p-3 mb-3 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <button onClick={() => navigate(-1)} className="p-1.5 rounded-md hover:bg-gray-100 text-gray-600">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="bg-red-50 text-red-600 p-1.5 rounded-md">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-gray-900">Sales Reps Attendance</h1>
              <p className="text-[10px] text-gray-500 mt-0.5">{date && formatDate(date)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Date navigator */}
            <div className="flex items-center gap-1 border border-gray-200 rounded-md bg-white px-1">
              <button onClick={() => shiftDate(-1)} className="p-1 rounded hover:bg-gray-100 text-gray-600">
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <input
                type="date"
                value={date}
                max={todayStr}
                onChange={e => e.target.value && navigate(`/overall-attendance/reps/${e.target.value}`)}
                className="text-xs font-medium text-gray-900 border-0 focus:ring-0 bg-transparent cursor-pointer py-1"
              />
              <button onClick={() => shiftDate(1)} disabled={date >= todayStr} className="p-1 rounded hover:bg-gray-100 text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed">
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {date !== todayStr && (
              <button
                onClick={() => navigate(`/overall-attendance/reps/${todayStr}`)}
                className="px-2 py-1 text-xs font-medium border border-gray-300 rounded-md hover:bg-gray-50 text-gray-600"
              >
                Today
              </button>
            )}
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="border border-gray-300 rounded-md px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-red-500"
            >
              <option value="">All Roles</option>
              {roles.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="border border-gray-300 rounded-md px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-red-500"
            >
              <option value="">All Countries</option>
              {countries.map((country) => (
                <option key={country.id} value={country.name}>{country.name}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-10 w-10 border-2 border-red-600 border-t-transparent"></div>
          </div>
        ) : error ? (
          <div className="bg-white border border-gray-200 rounded-md text-center py-16">
            <h3 className="text-sm font-medium text-red-900">Error Loading Data</h3>
            <p className="mt-2 text-xs text-red-600">{error}</p>
          </div>
        ) : (
          <div className="bg-white border border-gray-200 rounded-md overflow-hidden">
            {filteredReps.length === 0 ? (
              <div className="text-center py-12">
                <h3 className="text-xs font-semibold text-gray-900 mb-1.5">
                  {countryFilter ? `No Sales Representatives from ${countryFilter}` : 'No Sales Representatives'}
                </h3>
                <p className="text-[10px] text-gray-500">
                  {countryFilter ? `No sales representatives found for ${countryFilter} on this date.` : 'No sales representatives found for this date.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Sales Representative</th>
                      <th className="px-3 py-2 text-left text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Role</th>
                      <th className="px-3 py-2 text-center text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Clients Visited</th>
                      <th className="px-3 py-2 text-center text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Session Start</th>
                      <th className="px-3 py-2 text-center text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Session End</th>
                      <th className="px-3 py-2 text-center text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Lunch</th>
                      <th className="px-3 py-2 text-center text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Working Hours</th>
                      <th className="px-3 py-2 text-center text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredReps.map((rep, index) => (
                      <tr
                        key={index}
                        onClick={() => navigate(`/activity?startDate=${date}&endDate=${date}&search=${encodeURIComponent(rep.name)}`)}
                        className={`cursor-pointer hover:bg-blue-50 ${rep.absent ? 'bg-red-50/30' : ''}`}
                      >
                        <td className="px-3 py-2 whitespace-nowrap text-xs font-medium text-gray-900">
                          {rep.name}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-700 capitalize">
                          {rep.role || <span className="text-gray-400">-</span>}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-center">
                          {rep.absent ? (
                            <span className="text-xs text-gray-400">-</span>
                          ) : (
                            <>
                              <div className="text-xs font-semibold text-green-600">{rep.clientsVisited}</div>
                              <div className="text-[9px] text-gray-500">visits</div>
                            </>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-center text-xs text-gray-700">
                          {rep.sessionStart ? new Date(rep.sessionStart).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : <span className="text-gray-400">-</span>}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-center text-xs text-gray-700">
                          {rep.absent ? (
                            <span className="text-gray-400">-</span>
                          ) : rep.sessionEnd ? (
                            new Date(rep.sessionEnd).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
                          ) : date === todayStr ? (
                            'Active'
                          ) : (
                            '05:00 PM'
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-center text-xs text-gray-600">
                          {rep.absent ? <span className="text-gray-400">-</span> : `${LUNCH_MINUTES}m`}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-center text-xs font-semibold text-red-600">
                          {rep.absent ? <span className="text-gray-400">-</span> : calculateWorkingTime(rep.sessionStart, rep.sessionEnd, date)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-center">
                          {rep.absent ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-100 text-red-700">Not checked in</span>
                          ) : !rep.sessionEnd && date === todayStr ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-yellow-100 text-yellow-800">Active</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-green-100 text-green-800">Present</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-3 py-2 border-t border-gray-200 text-[10px] text-gray-500">
              {filteredReps.filter(r => !r.absent).length} present · {filteredReps.filter(r => r.absent).length} not checked in
              {countryFilter && ` · ${countryFilter}`}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AttendanceActiveRepsPage;
