import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Search, Filter, Download, Trophy, Receipt, Wallet, PieChart, ArrowUp, ArrowDown, BarChart3 } from 'lucide-react';

interface ClientSales {
  client_id: number;
  client_name: string;
  total_orders: number;
  total_subtotal: number;
  total_tax: number;
  total_amount: number;
}

const ClientSalesReportPage: React.FC = () => {
  const navigate = useNavigate();
  const [clients, setClients] = useState<ClientSales[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  type SortKey = 'client_name' | 'total_orders' | 'total_subtotal' | 'total_tax' | 'total_amount';
  const [sortKey, setSortKey] = useState<SortKey>('total_amount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Get first and last day of current month as defaults, using local date parts
  // (toISOString() converts to UTC first, which rolls the 1st back to the previous
  // month in timezones ahead of UTC)
  const toLocalISODate = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };
  const today = new Date();
  const firstDayOfMonth = toLocalISODate(new Date(today.getFullYear(), today.getMonth(), 1));
  const lastDayOfMonth = toLocalISODate(new Date(today.getFullYear(), today.getMonth() + 1, 0));

  const [startDate, setStartDate] = useState(firstDayOfMonth);
  const [endDate, setEndDate] = useState(lastDayOfMonth);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [tempStartDate, setTempStartDate] = useState(startDate);
  const [tempEndDate, setTempEndDate] = useState(endDate);

  useEffect(() => {
    fetchClientSales();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate]);

  const fetchClientSales = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ startDate, endDate });
      const response = await fetch(`/api/financial/sales-report/clients?${params}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Failed to fetch client sales report`);
      }

      const data = await response.json();
      if (data.success) {
        setClients(data.data || []);
      } else {
        throw new Error(data.error || 'Failed to fetch client sales report');
      }
    } catch (err: any) {
      console.error('Error fetching client sales report:', err);
      setError(err.message || 'Failed to fetch client sales report');
    } finally {
      setLoading(false);
    }
  };

  const openFilterModal = () => {
    setTempStartDate(startDate);
    setTempEndDate(endDate);
    setShowFilterModal(true);
  };

  const applyFilterChanges = () => {
    setStartDate(tempStartDate);
    setEndDate(tempEndDate);
    setShowFilterModal(false);
  };

  const resetFilters = () => {
    setTempStartDate(firstDayOfMonth);
    setTempEndDate(lastDayOfMonth);
    setStartDate(firstDayOfMonth);
    setEndDate(lastDayOfMonth);
    setShowFilterModal(false);
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'KES' }).format(Number(amount));

  const formatNumber = (num: number) => new Intl.NumberFormat('en-US').format(Number(num));

  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const grandTotal = useMemo(() => clients.reduce((sum, c) => sum + Number(c.total_amount), 0), [clients]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.toLowerCase();
    const list = clients.filter((c) => c.client_name.toLowerCase().includes(q));
    return list.sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      const cmp = sortKey === 'client_name'
        ? String(av).localeCompare(String(bv))
        : Number(av) - Number(bv);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [clients, searchQuery, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'client_name' ? 'asc' : 'desc');
    }
  };

  const presets = [
    { label: 'This month', range: () => [firstDayOfMonth, lastDayOfMonth] },
    {
      label: 'Last month',
      range: () => [
        toLocalISODate(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
        toLocalISODate(new Date(today.getFullYear(), today.getMonth(), 0))
      ]
    },
    {
      label: 'This quarter',
      range: () => {
        const q = Math.floor(today.getMonth() / 3) * 3;
        return [
          toLocalISODate(new Date(today.getFullYear(), q, 1)),
          toLocalISODate(new Date(today.getFullYear(), q + 3, 0))
        ];
      }
    },
    {
      label: 'Year to date',
      range: () => [toLocalISODate(new Date(today.getFullYear(), 0, 1)), toLocalISODate(today)]
    },
    { label: 'All time', range: () => ['2000-01-01', toLocalISODate(today)] }
  ];

  const applyPreset = (range: () => string[]) => {
    const [st, en] = range();
    setStartDate(st);
    setEndDate(en);
  };

  const exportCsv = () => {
    const header = ['Rank', 'Client', 'Orders', 'Net Sales', 'Tax', 'Total Sales', 'Share %'];
    const lines = filteredClients.map((c, i) => [
      i + 1, c.client_name, c.total_orders, Number(c.total_subtotal).toFixed(2),
      Number(c.total_tax).toFixed(2), Number(c.total_amount).toFixed(2),
      grandTotal ? ((Number(c.total_amount) / grandTotal) * 100).toFixed(1) : '0'
    ]);
    const csv = [header, ...lines].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `client-sales-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600 mx-auto"></div>
          <p className="mt-3 text-xs text-gray-600">Loading client sales report...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <p className="text-xs font-semibold text-red-600">Error</p>
          <p className="text-xs text-red-600 mt-1">{error}</p>
          <button
            onClick={fetchClientSales}
            className="mt-3 px-3 py-1.5 text-xs bg-red-600 text-white rounded-md hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const totalOrders = filteredClients.reduce((sum, c) => sum + Number(c.total_orders), 0);
  const totalNet = filteredClients.reduce((sum, c) => sum + Number(c.total_subtotal), 0);
  const totalTax = filteredClients.reduce((sum, c) => sum + Number(c.total_tax), 0);
  const totalAmount = filteredClients.reduce((sum, c) => sum + Number(c.total_amount), 0);
  const activeFilterCount = [startDate !== firstDayOfMonth, endDate !== lastDayOfMonth].filter(Boolean).length;
  const topClient = clients.reduce<ClientSales | null>(
    (b, c) => (!b || Number(c.total_amount) > Number(b.total_amount) ? c : b), null);
  const maxAmount = topClient ? Number(topClient.total_amount) : 0;
  const top3Share = grandTotal
    ? ([...clients].sort((a, b) => Number(b.total_amount) - Number(a.total_amount))
        .slice(0, 3).reduce((s2, c) => s2 + Number(c.total_amount), 0) / grandTotal) * 100
    : 0;

  const cards = [
    { label: 'Total Sales', value: formatCurrency(totalAmount), sub: `${formatNumber(filteredClients.length)} clients`, icon: Wallet, tone: 'text-orange-600' },
    { label: 'Orders', value: formatNumber(totalOrders), sub: totalOrders ? `${formatCurrency(totalAmount / totalOrders)} avg order` : '', icon: Receipt, tone: 'text-gray-900' },
    { label: 'Top Client', value: topClient ? topClient.client_name : '—', sub: topClient ? formatCurrency(topClient.total_amount) : '', icon: Trophy, tone: 'text-gray-900' },
    { label: 'Top 3 Share', value: `${top3Share.toFixed(1)}%`, sub: 'Of all sales in range', icon: PieChart, tone: 'text-gray-900' },
  ];

  const columns: { key: SortKey; label: string; align: 'left' | 'right' }[] = [
    { key: 'client_name', label: 'Client', align: 'left' },
    { key: 'total_orders', label: 'Orders', align: 'right' },
    { key: 'total_subtotal', label: 'Net Sales', align: 'right' },
    { key: 'total_tax', label: 'Tax', align: 'right' },
    { key: 'total_amount', label: 'Total Sales', align: 'left' },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-8xl mx-auto px-4 py-4">
        {/* Header */}
        <div className="bg-white border border-gray-200 rounded-md p-3 mb-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-md bg-red-50 flex items-center justify-center">
                <Users className="h-4 w-4 text-red-600" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-gray-900">Client Sales Report</h1>
                <p className="text-[10px] text-gray-500 mt-0.5">
                  Confirmed sales by client from {formatDate(startDate)} to {formatDate(endDate)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate('/reports/monthly-sales')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-gray-300 text-gray-700 text-xs font-medium rounded-md hover:bg-gray-50"
              >
                <BarChart3 className="h-3 w-3" />
                By Month
              </button>
              <button
                onClick={exportCsv}
                disabled={filteredClients.length === 0}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-orange-600 text-white text-xs font-medium rounded-md hover:bg-orange-700 disabled:opacity-50"
              >
                <Download className="h-3 w-3" />
                Export
              </button>
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        {filteredClients.length > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mb-3">
            {cards.map((c) => (
              <div key={c.label} className="bg-white border border-gray-200 rounded-md p-2.5 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="text-[9px] font-medium text-gray-500 uppercase tracking-wide">{c.label}</p>
                  <c.icon className="h-3.5 w-3.5 text-gray-300" />
                </div>
                <p className={`text-sm font-bold mt-0.5 truncate ${c.tone}`}>{c.value}</p>
                <p className="text-[10px] text-gray-500 mt-0.5">{c.sub}</p>
              </div>
            ))}
          </div>
        )}

        {/* Search, presets and filter */}
        <div className="bg-white border border-gray-200 rounded-md p-3 mb-3 space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-7 pr-2.5 py-1.5 text-xs border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500"
                placeholder="Search clients by name..."
              />
            </div>
            <button
              type="button"
              onClick={openFilterModal}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs border border-gray-300 rounded-md bg-white text-gray-700 hover:bg-gray-50"
            >
              <Filter className="h-3 w-3" />
              Custom Dates
              {activeFilterCount > 0 && (
                <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-red-600 text-white text-[9px] font-bold">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => {
              const [st, en] = p.range();
              const active = st === startDate && en === endDate;
              return (
                <button
                  key={p.label}
                  onClick={() => applyPreset(p.range)}
                  className={`px-2.5 py-1 text-[10px] font-medium rounded-full border ${
                    active
                      ? 'bg-red-600 border-red-600 text-white'
                      : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clients Table */}
        <div className="bg-white border border-gray-200 rounded-md overflow-hidden">
          <div className="px-3 py-2 border-b border-gray-200">
            <h3 className="text-xs font-semibold text-gray-900">Clients ({filteredClients.length})</h3>
          </div>
          {filteredClients.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-xs font-medium text-gray-700">No clients found</p>
              <p className="text-[10px] text-gray-500 mt-1">No confirmed sales in the selected date range.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-[9px] font-semibold text-gray-500 uppercase tracking-wider w-10">#</th>
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        onClick={() => toggleSort(col.key)}
                        className={`px-3 py-2 text-[9px] font-semibold uppercase tracking-wider cursor-pointer select-none hover:text-gray-800 ${
                          col.align === 'right' ? 'text-right' : 'text-left'
                        } ${col.key === 'total_amount' ? 'w-56' : ''} ${sortKey === col.key ? 'text-red-600' : 'text-gray-500'}`}
                      >
                        <span className="inline-flex items-center gap-0.5">
                          {col.label}
                          {sortKey === col.key && (sortDir === 'asc' ? <ArrowUp className="h-2.5 w-2.5" /> : <ArrowDown className="h-2.5 w-2.5" />)}
                        </span>
                      </th>
                    ))}
                    <th className="px-3 py-2 text-right text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {filteredClients.map((client, i) => {
                    const share = grandTotal ? (Number(client.total_amount) / grandTotal) * 100 : 0;
                    return (
                      <tr
                        key={client.client_id}
                        onClick={() => navigate(`/reports/client-sales/${client.client_id}?startDate=${startDate}&endDate=${endDate}`)}
                        className="cursor-pointer hover:bg-red-50"
                      >
                        <td className="px-3 py-2 text-[10px] text-gray-400">{i + 1}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-xs font-medium text-gray-900">{client.client_name}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-right text-xs text-gray-900">{formatNumber(client.total_orders)}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-right text-xs text-gray-700">{formatCurrency(client.total_subtotal)}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-right text-xs text-gray-700">{formatCurrency(client.total_tax)}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <div className="text-xs font-bold text-gray-900">{formatCurrency(client.total_amount)}</div>
                          <div className="mt-1 h-1 w-full rounded-full bg-gray-100">
                            <div
                              className="h-1 rounded-full bg-orange-500"
                              style={{ width: `${maxAmount ? (Number(client.total_amount) / maxAmount) * 100 : 0}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-right text-[10px] font-semibold text-gray-600">{share.toFixed(1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-gray-50 border-t-2 border-gray-200">
                  <tr>
                    <td></td>
                    <td className="px-3 py-2 text-[10px] font-semibold text-gray-700">Total</td>
                    <td className="px-3 py-2 text-right text-xs font-bold text-gray-900">{formatNumber(totalOrders)}</td>
                    <td className="px-3 py-2 text-right text-xs font-bold text-gray-900">{formatCurrency(totalNet)}</td>
                    <td className="px-3 py-2 text-right text-xs font-bold text-gray-900">{formatCurrency(totalTax)}</td>
                    <td className="px-3 py-2 text-xs font-bold text-orange-600">{formatCurrency(totalAmount)}</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Filter Modal */}
      {showFilterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-md shadow-xl p-4 w-full max-w-sm mx-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold text-gray-900">Filter by Date</h2>
              <button
                onClick={() => setShowFilterModal(false)}
                className="text-gray-400 hover:text-gray-700"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-[10px] font-medium text-gray-700 mb-1">Start Date</label>
                <input
                  type="date"
                  value={tempStartDate}
                  onChange={e => setTempStartDate(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-gray-700 mb-1">End Date</label>
                <input
                  type="date"
                  value={tempEndDate}
                  onChange={e => setTempEndDate(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={resetFilters}
                className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
              >
                Reset
              </button>
              <button
                onClick={() => setShowFilterModal(false)}
                className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={applyFilterChanges}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClientSalesReportPage;
