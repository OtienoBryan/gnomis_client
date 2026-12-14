import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, LineChart, Download, TrendingUp, TrendingDown, Trophy, Receipt, CalendarDays } from 'lucide-react';

interface MonthlySales {
  month_key: string;
  month_label: string;
  total_orders: number;
  total_subtotal: number;
  total_tax: number;
  total_amount: number;
}

const MonthlySalesReportPage: React.FC = () => {
  const navigate = useNavigate();
  const [months, setMonths] = useState<MonthlySales[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState<string>('all');

  useEffect(() => {
    fetchMonthlySales();
  }, []);

  const fetchMonthlySales = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/financial/sales-report/monthly', {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Failed to fetch monthly sales report`);
      }

      const data = await response.json();
      if (data.success) {
        setMonths(data.data || []);
      } else {
        throw new Error(data.error || 'Failed to fetch monthly sales report');
      }
    } catch (err: any) {
      console.error('Error fetching monthly sales report:', err);
      setError(err.message || 'Failed to fetch monthly sales report');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'KES' }).format(Number(amount));

  const formatNumber = (num: number) => new Intl.NumberFormat('en-US').format(Number(num));

  const years = useMemo(
    () => Array.from(new Set(months.map((m) => m.month_key.slice(0, 4)))).sort().reverse(),
    [months]
  );

  // Newest first, with change vs. the previous (older) month computed on the full list
  const rows = useMemo(() => {
    const sorted = [...months].sort((a, b) => b.month_key.localeCompare(a.month_key));
    return sorted
      .map((m, i) => {
        const prev = sorted[i + 1];
        const prevAmt = prev ? Number(prev.total_amount) : 0;
        const change = prev && prevAmt > 0 ? ((Number(m.total_amount) - prevAmt) / prevAmt) * 100 : null;
        return { ...m, change };
      })
      .filter((m) => year === 'all' || m.month_key.startsWith(year));
  }, [months, year]);

  const exportCsv = () => {
    const header = ['Month', 'Orders', 'Net Sales', 'Tax', 'Total Sales', 'Change %'];
    const lines = rows.map((m) => [
      m.month_label, m.total_orders, Number(m.total_subtotal).toFixed(2),
      Number(m.total_tax).toFixed(2), Number(m.total_amount).toFixed(2),
      m.change === null ? '' : m.change.toFixed(1)
    ]);
    const csv = [header, ...lines].map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `monthly-sales-${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600 mx-auto"></div>
          <p className="mt-3 text-xs text-gray-600">Loading sales report...</p>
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
            onClick={fetchMonthlySales}
            className="mt-3 px-3 py-1.5 text-xs bg-red-600 text-white rounded-md hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const totalOrders = rows.reduce((s, m) => s + Number(m.total_orders), 0);
  const totalNet = rows.reduce((s, m) => s + Number(m.total_subtotal), 0);
  const totalTax = rows.reduce((s, m) => s + Number(m.total_tax), 0);
  const totalAmount = rows.reduce((s, m) => s + Number(m.total_amount), 0);
  const avgPerMonth = rows.length ? totalAmount / rows.length : 0;
  const best = rows.reduce<typeof rows[0] | null>(
    (b, m) => (!b || Number(m.total_amount) > Number(b.total_amount) ? m : b), null);
  const maxAmount = best ? Number(best.total_amount) : 0;
  const latest = rows[0];

  const ChangeBadge = ({ value }: { value: number | null }) => {
    if (value === null) return <span className="text-[10px] text-gray-400">—</span>;
    const up = value >= 0;
    const Icon = up ? TrendingUp : TrendingDown;
    return (
      <span className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${up ? 'text-green-600' : 'text-red-600'}`}>
        <Icon className="h-3 w-3" />
        {up ? '+' : ''}{value.toFixed(1)}%
      </span>
    );
  };

  const cards = [
    { label: 'Total Sales', value: formatCurrency(totalAmount), sub: `${formatNumber(rows.length)} months`, icon: BarChart3, tone: 'text-orange-600' },
    { label: 'Total Orders', value: formatNumber(totalOrders), sub: totalOrders ? `${formatCurrency(totalAmount / totalOrders)} per order` : '', icon: Receipt, tone: 'text-gray-900' },
    { label: 'Average / Month', value: formatCurrency(avgPerMonth), sub: `Tax: ${formatCurrency(totalTax)}`, icon: CalendarDays, tone: 'text-gray-900' },
    { label: 'Best Month', value: best ? best.month_label : '—', sub: best ? formatCurrency(best.total_amount) : '', icon: Trophy, tone: 'text-gray-900' },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-8xl mx-auto px-4 py-4">
        {/* Header */}
        <div className="bg-white border border-gray-200 rounded-md p-3 mb-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-md bg-red-50 flex items-center justify-center">
                <BarChart3 className="h-4 w-4 text-red-600" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-gray-900">Sales Report</h1>
                <p className="text-[10px] text-gray-500">Confirmed sales summarized by month</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="px-2 py-1.5 border border-gray-300 text-gray-700 text-xs rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-red-500"
              >
                <option value="all">All years</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <button
                onClick={exportCsv}
                disabled={rows.length === 0}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-gray-300 text-gray-700 text-xs font-medium rounded-md hover:bg-gray-50 disabled:opacity-50"
              >
                <Download className="h-3 w-3" />
                Export
              </button>
              <button
                onClick={() => navigate('/reports/client-sales')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-gray-300 text-gray-700 text-xs font-medium rounded-md hover:bg-gray-50"
              >
                By Client
              </button>
              <button
                onClick={() => navigate('/reports/monthly-sales/graph')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-orange-600 text-white text-xs font-medium rounded-md hover:bg-orange-700"
              >
                <LineChart className="h-3 w-3" />
                View Graph
              </button>
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        {rows.length > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mb-3">
            {cards.map((c) => (
              <div key={c.label} className="bg-white border border-gray-200 rounded-md p-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-[9px] font-medium text-gray-500 uppercase tracking-wide">{c.label}</p>
                  <c.icon className="h-3.5 w-3.5 text-gray-300" />
                </div>
                <p className={`text-sm font-bold mt-0.5 ${c.tone}`}>{c.value}</p>
                <p className="text-[10px] text-gray-500 mt-0.5">{c.sub}</p>
              </div>
            ))}
          </div>
        )}

        {/* Monthly Table */}
        <div className="bg-white border border-gray-200 rounded-md overflow-hidden">
          <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-gray-900">Monthly Summary ({rows.length})</h3>
            {latest && latest.change !== null && (
              <div className="flex items-center gap-1.5 text-[10px] text-gray-500">
                {latest.month_label} vs previous month <ChangeBadge value={latest.change} />
              </div>
            )}
          </div>
          {rows.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-xs font-medium text-gray-700">No sales found</p>
              <p className="text-[10px] text-gray-500 mt-1">No confirmed sales orders for this period.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Month</th>
                    <th className="px-3 py-2 text-right text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Orders</th>
                    <th className="px-3 py-2 text-right text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Net Sales</th>
                    <th className="px-3 py-2 text-right text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Tax</th>
                    <th className="px-3 py-2 text-left text-[9px] font-semibold text-gray-500 uppercase tracking-wider w-48">Total Sales</th>
                    <th className="px-3 py-2 text-right text-[9px] font-semibold text-gray-500 uppercase tracking-wider">vs Prev</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {rows.map((m) => (
                    <tr
                      key={m.month_key}
                      onClick={() => navigate(`/reports/monthly-sales/${m.month_key}`)}
                      className="cursor-pointer hover:bg-red-50"
                    >
                      <td className="px-3 py-2 whitespace-nowrap text-xs font-medium text-gray-900">{m.month_label}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-right text-xs text-gray-900">{formatNumber(m.total_orders)}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-right text-xs text-gray-700">{formatCurrency(m.total_subtotal)}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-right text-xs text-gray-700">{formatCurrency(m.total_tax)}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="text-xs font-bold text-gray-900">{formatCurrency(m.total_amount)}</div>
                        <div className="mt-1 h-1 w-full rounded-full bg-gray-100">
                          <div
                            className="h-1 rounded-full bg-orange-500"
                            style={{ width: `${maxAmount ? (Number(m.total_amount) / maxAmount) * 100 : 0}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-right"><ChangeBadge value={m.change} /></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50 border-t-2 border-gray-200">
                  <tr>
                    <td className="px-3 py-2 text-[10px] font-semibold text-gray-700">Total</td>
                    <td className="px-3 py-2 text-right text-xs font-bold text-gray-900">{formatNumber(totalOrders)}</td>
                    <td className="px-3 py-2 text-right text-xs font-bold text-gray-900">{formatCurrency(totalNet)}</td>
                    <td className="px-3 py-2 text-right text-xs font-bold text-gray-900">{formatCurrency(totalTax)}</td>
                    <td className="px-3 py-2 text-xs font-bold text-orange-600">{formatCurrency(totalAmount)}</td>
                    <td className="px-3 py-2"></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MonthlySalesReportPage;
