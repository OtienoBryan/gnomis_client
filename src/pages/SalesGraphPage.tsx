import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, BarChart3, Download, Trophy, Receipt,
  CalendarDays, TrendingUp, TrendingDown, SlidersHorizontal, X
} from 'lucide-react';
import {
  ComposedChart, Bar, Line, Cell, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, ReferenceLine
} from 'recharts';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

interface MonthlySales {
  month_key: string;
  month_label: string;
  total_orders: number;
  total_subtotal: number;
  total_tax: number;
  total_amount: number;
}

const SalesGraphPage: React.FC = () => {
  const navigate = useNavigate();
  const chartRef = useRef<HTMLDivElement>(null);

  const [months, setMonths]           = useState<MonthlySales[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [year, setYear]               = useState<string>('all');
  const [metric, setMetric]           = useState<'total_amount' | 'total_subtotal'>('total_amount');
  const [showOrders, setShowOrders]   = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => { fetchMonthlySales(); }, []);

  const fetchMonthlySales = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/financial/sales-report/monthly', {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.success) setMonths([...(json.data || [])].reverse());
      else throw new Error(json.error || 'Failed to fetch');
    } catch (err: any) {
      setError(err.message || 'Failed to fetch');
    } finally {
      setLoading(false);
    }
  };

  const fCurrency = (n: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(Number(n));
  const fCompact = (n: number) =>
    new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n));
  const fNum = (n: number) => new Intl.NumberFormat('en-US').format(Number(n));

  const years = useMemo(
    () => Array.from(new Set(months.map(m => m.month_key.slice(0, 4)))).sort().reverse(),
    [months],
  );

  const data = useMemo(() =>
    months
      .filter(m => year === 'all' || m.month_key.startsWith(year))
      .map(m => ({
        ...m,
        value: Number(m[metric]),
        orders: Number(m.total_orders),
        label: year === 'all' ? m.month_label : m.month_label.split(' ')[0],
      })),
    [months, year, metric],
  );

  /* aggregates */
  const total       = data.reduce((s, m) => s + m.value, 0);
  const totalOrders = data.reduce((s, m) => s + m.orders, 0);
  const totalNet    = data.reduce((s, m) => s + Number(m.total_subtotal), 0);
  const totalTax    = data.reduce((s, m) => s + Number(m.total_tax), 0);
  const avg         = data.length ? total / data.length : 0;
  const best        = data.reduce<typeof data[0] | null>((b, m) => (!b || m.value > b.value ? m : b), null);
  const worst       = data.reduce<typeof data[0] | null>((b, m) => (!b || m.value < b.value ? m : b), null);
  const last        = data[data.length - 1];
  const prev        = data[data.length - 2];
  const change      = last && prev && prev.value > 0 ? ((last.value - prev.value) / prev.value) * 100 : null;
  const metricLabel = metric === 'total_amount' ? 'Total Sales' : 'Net Sales';

  const handleExportPDF = async () => {
    if (!chartRef.current) return;
    try {
      setExportingPdf(true);
      const canvas = await html2canvas(chartRef.current, {
        scale: 2.5, useCORS: true, backgroundColor: '#f9fafb', logging: false,
        windowWidth: chartRef.current.scrollWidth, windowHeight: chartRef.current.scrollHeight,
      });
      const pdf = new jsPDF({ orientation: 'l', unit: 'mm', format: 'a4', compress: true });
      const m = 10;
      pdf.setFontSize(13); pdf.text('Monthly Sales Graph', m, m + 2);
      pdf.setFontSize(9); pdf.setTextColor(120);
      pdf.text(`${year === 'all' ? 'All time' : year} · Generated ${new Date().toLocaleDateString()}`, m, m + 7);
      const imgW = 297 - m * 2;
      const imgH = (canvas.height * imgW) / canvas.width;
      pdf.addImage(canvas.toDataURL('image/png', 1), 'PNG', m, m + 12, imgW, Math.min(imgH, 182), undefined, 'FAST');
      pdf.save(`sales-graph-${new Date().toISOString().split('T')[0]}.pdf`);
    } catch { alert('Failed to generate PDF.'); }
    finally { setExportingPdf(false); }
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-screen bg-gray-50">
      <div className="text-center">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-red-600 border-t-transparent mx-auto" />
        <p className="mt-3 text-xs text-gray-500">Loading…</p>
      </div>
    </div>
  );
  if (error) return (
    <div className="flex items-center justify-center min-h-screen bg-gray-50">
      <div className="text-center">
        <p className="text-xs font-semibold text-red-600 mb-1">Error</p>
        <p className="text-xs text-red-500">{error}</p>
        <button onClick={fetchMonthlySales} className="mt-3 px-3 py-1.5 text-xs bg-red-600 text-white rounded-md hover:bg-red-700">Retry</button>
      </div>
    </div>
  );

  const cards = [
    { label: metricLabel,       value: fCurrency(total),       sub: `${data.length} months`,                              icon: BarChart3,   accent: 'text-orange-600' },
    { label: 'Total Orders',    value: fNum(totalOrders),      sub: totalOrders ? `${fCurrency(total / totalOrders)} avg` : '', icon: Receipt,     accent: 'text-gray-900' },
    { label: 'Best Month',      value: best?.month_label ?? '—', sub: best ? fCurrency(best.value) : '',                  icon: Trophy,      accent: 'text-gray-900' },
    { label: 'Avg / Month',     value: fCurrency(avg),         sub: 'Dashed line on chart',                               icon: CalendarDays, accent: 'text-gray-900' },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-8xl mx-auto px-4 py-4 space-y-3">

        {/* back */}
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-red-600 hover:text-red-700">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="text-xs font-medium">Back</span>
        </button>

        {/* header bar */}
        <div className="bg-white border border-gray-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-orange-50 flex items-center justify-center">
              <BarChart3 className="h-4 w-4 text-orange-600" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-gray-900">Sales Graph</h1>
              <p className="text-[10px] text-gray-500">
                {year === 'all' ? 'All time' : year} · {data.length} months
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* year pills */}
            <div className="flex items-center gap-1">
              <button onClick={() => setYear('all')}
                className={`px-2 py-1 text-[10px] font-medium rounded-full border transition-colors ${year === 'all' ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
                All
              </button>
              {years.map(y => (
                <button key={y} onClick={() => setYear(y)}
                  className={`px-2 py-1 text-[10px] font-medium rounded-full border transition-colors ${year === y ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
                  {y}
                </button>
              ))}
            </div>

            {/* filter toggle */}
            <button onClick={() => setShowFilters(v => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${showFilters ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
              <SlidersHorizontal className="h-3 w-3" />
              Options
            </button>

            {/* metric toggle */}
            <div className="inline-flex rounded-md border border-gray-300 overflow-hidden divide-x divide-gray-300">
              {(['total_amount', 'total_subtotal'] as const).map(m => (
                <button key={m} onClick={() => setMetric(m)}
                  className={`px-2.5 py-1.5 text-xs font-medium ${metric === m ? 'bg-orange-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
                  {m === 'total_amount' ? 'Total' : 'Net'}
                </button>
              ))}
            </div>

            {/* export */}
            <button onClick={handleExportPDF} disabled={exportingPdf || !data.length}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-orange-600 text-white text-xs font-medium rounded-md hover:bg-orange-700 disabled:opacity-50">
              {exportingPdf
                ? <><div className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin" />Exporting…</>
                : <><Download className="h-3 w-3" />PDF</>}
            </button>
          </div>
        </div>

        {/* collapsible options panel */}
        {showFilters && (
          <div className="bg-white border border-gray-200 rounded-xl p-3 flex flex-wrap items-center gap-3">
            <button onClick={() => setShowOrders(v => !v)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border ${showOrders ? 'bg-orange-50 border-orange-400 text-orange-700' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
              Orders line {showOrders ? 'on' : 'off'}
            </button>
            <button onClick={() => setShowFilters(false)} className="ml-auto text-gray-400 hover:text-gray-600">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* exportable content */}
        <div ref={chartRef} className="space-y-3">

          {/* summary cards */}
          {data.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {cards.map(c => (
                <div key={c.label} className="bg-white border border-gray-200 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider">{c.label}</p>
                    <c.icon className="h-3.5 w-3.5 text-gray-200" />
                  </div>
                  <p className={`text-sm font-bold truncate ${c.accent}`}>{c.value}</p>
                  <p className="text-[10px] text-gray-500 mt-0.5">{c.sub}</p>
                </div>
              ))}
            </div>
          )}

          {/* chart + sidebar */}
          <div className="grid grid-cols-1 xl:grid-cols-4 gap-3">

            {/* bar chart */}
            <div className="xl:col-span-3 bg-white border border-gray-200 rounded-xl p-4">
              {data.length > 0 ? (
                <>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h2 className="text-xs font-semibold text-gray-900">
                        {metricLabel} by month{year !== 'all' ? ` · ${year}` : ''}
                      </h2>
                      <p className="text-[10px] text-gray-400 mt-0.5">Dashed line = average · Best month darkest</p>
                    </div>
                    {change !== null && (
                      <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-full ${change >= 0 ? 'text-green-700 bg-green-50' : 'text-red-600 bg-red-50'}`}>
                        {change >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        {change >= 0 ? '+' : ''}{change.toFixed(1)}% vs prev month
                      </span>
                    )}
                  </div>
                  <ResponsiveContainer width="100%" height={380}>
                    <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: data.length > 8 ? 60 : 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: '#9ca3af' }}
                        axisLine={false} tickLine={false}
                        interval={0}
                        angle={data.length > 8 ? -35 : 0}
                        textAnchor={data.length > 8 ? 'end' : 'middle'}
                        height={data.length > 8 ? 64 : 24}
                      />
                      <YAxis
                        yAxisId="left"
                        tick={{ fontSize: 10, fill: '#9ca3af' }}
                        axisLine={false} tickLine={false}
                        tickFormatter={v => fCompact(Number(v))}
                        width={54}
                      />
                      {showOrders && (
                        <YAxis
                          yAxisId="right" orientation="right"
                          allowDecimals={false}
                          tick={{ fontSize: 10, fill: '#9ca3af' }}
                          axisLine={false} tickLine={false}
                          width={34}
                        />
                      )}
                      <Tooltip
                        cursor={{ fill: '#fff7ed' }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0].payload as typeof data[0];
                          const share = total > 0 ? ((row.value / total) * 100).toFixed(1) : '0';
                          return (
                            <div className="bg-white border border-gray-200 rounded-xl shadow-lg p-3 min-w-[170px]">
                              <p className="text-xs font-bold text-gray-800 mb-2">{row.month_label}</p>
                              <div className="space-y-1 text-[11px]">
                                <div className="flex justify-between gap-4">
                                  <span className="text-gray-500">{metricLabel}</span>
                                  <span className="font-semibold text-gray-900">{fCurrency(row.value)}</span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span className="text-gray-500">Share</span>
                                  <span className="font-semibold text-orange-600">{share}%</span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span className="text-gray-500">Orders</span>
                                  <span className="font-semibold text-gray-900">{row.orders}</span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span className="text-gray-500">Net</span>
                                  <span className="font-semibold text-gray-900">{fCurrency(Number(row.total_subtotal))}</span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span className="text-gray-500">Tax</span>
                                  <span className="font-semibold text-gray-900">{fCurrency(Number(row.total_tax))}</span>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar yAxisId="left" dataKey="value" name={metricLabel} radius={[5, 5, 0, 0]} maxBarSize={52}>
                        {data.map(m => (
                          <Cell key={m.month_key} fill={best && m.month_key === best.month_key ? '#c2410c' : '#fb923c'} />
                        ))}
                      </Bar>
                      {showOrders && (
                        <Line yAxisId="right" type="monotone" dataKey="orders" name="Orders"
                          stroke="#374151" strokeWidth={2} dot={{ r: 3, fill: '#374151' }} />
                      )}
                      <ReferenceLine yAxisId="left" y={avg} stroke="#d1d5db" strokeDasharray="6 4"
                        label={{ value: `Avg ${fCompact(avg)}`, position: 'insideTopRight', fontSize: 9, fill: '#9ca3af' }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </>
              ) : (
                <div className="h-72 flex flex-col items-center justify-center text-gray-300">
                  <BarChart3 className="h-10 w-10 mb-2 opacity-30" />
                  <p className="text-xs">No sales data available</p>
                </div>
              )}
            </div>

            {/* ranked sidebar */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col">
              <h2 className="text-xs font-semibold text-gray-900 mb-3">Monthly breakdown</h2>
              {data.length === 0 ? (
                <p className="text-xs text-gray-400">No data</p>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {[...data].sort((a, b) => b.value - a.value).map((m, i) => {
                    const share = total > 0 ? (m.value / total) * 100 : 0;
                    const isBest = best?.month_key === m.month_key;
                    return (
                      <div key={m.month_key}>
                        <div className="flex items-center justify-between mb-0.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`text-[10px] font-bold w-5 shrink-0 ${isBest ? 'text-orange-600' : 'text-gray-400'}`}>{i + 1}</span>
                            <span className="text-[10px] font-medium text-gray-800 truncate">{m.month_label}</span>
                          </div>
                          <span className="text-[10px] font-semibold text-gray-700 shrink-0 ml-1">{share.toFixed(1)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-gray-100">
                          <div className="h-1.5 rounded-full"
                            style={{ width: `${share}%`, backgroundColor: isBest ? '#c2410c' : '#fb923c' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {data.length > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-100 space-y-1 text-[10px]">
                  <div className="flex justify-between text-gray-500">
                    <span>{metricLabel}</span>
                    <span className="font-semibold text-gray-800">{fCurrency(total)}</span>
                  </div>
                  <div className="flex justify-between text-gray-500">
                    <span>Net sales</span>
                    <span className="font-semibold text-gray-800">{fCurrency(totalNet)}</span>
                  </div>
                  <div className="flex justify-between text-gray-500">
                    <span>Tax</span>
                    <span className="font-semibold text-gray-800">{fCurrency(totalTax)}</span>
                  </div>
                  <div className="flex justify-between text-gray-500">
                    <span>Orders</span>
                    <span className="font-semibold text-gray-800">{fNum(totalOrders)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SalesGraphPage;
