import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, BarChart3, Download, TrendingUp, TrendingDown,
  Trophy, Package, Layers, SlidersHorizontal, X
} from 'lucide-react';
import {
  ComposedChart, Bar, Line, Cell, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, ReferenceLine
} from 'recharts';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

interface ProductSaleData {
  id: number;
  product_name: string;
  product_code: string;
  category_name: string;
  total_quantity: number;
  total_amount: number;
  total_orders: number;
  average_price: number;
}

const toLocalISODate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};

const today = new Date();
const PRESETS = [
  { label: 'This month', start: () => toLocalISODate(new Date(today.getFullYear(), today.getMonth(), 1)), end: () => toLocalISODate(new Date(today.getFullYear(), today.getMonth() + 1, 0)) },
  { label: 'Last month', start: () => toLocalISODate(new Date(today.getFullYear(), today.getMonth() - 1, 1)), end: () => toLocalISODate(new Date(today.getFullYear(), today.getMonth(), 0)) },
  { label: 'This quarter', start: () => { const q = Math.floor(today.getMonth() / 3) * 3; return toLocalISODate(new Date(today.getFullYear(), q, 1)); }, end: () => { const q = Math.floor(today.getMonth() / 3) * 3; return toLocalISODate(new Date(today.getFullYear(), q + 3, 0)); } },
  { label: 'Year to date', start: () => toLocalISODate(new Date(today.getFullYear(), 0, 1)), end: () => toLocalISODate(today) },
];

/* gradient palette — darkest first, fades gently but stays legible */
const BAR_PALETTE = ['#c2410c', '#ea580c', '#f97316', '#fb923c', '#fdba74', '#fcd298', '#fde0b8', '#fdecd4'];
const barColor = (i: number, total: number) => {
  if (total <= BAR_PALETTE.length) return BAR_PALETTE[i];
  // interpolate opacity so even the last bar is still visible (min 45%)
  const opacity = Math.max(0.45, 1 - (i / (total - 1)) * 0.55);
  const hex = Math.round(opacity * 255).toString(16).padStart(2, '0');
  return `#f97316${hex}`;
};

const ProductsSaleGraphPage: React.FC = () => {
  const navigate = useNavigate();
  const chartRef = useRef<HTMLDivElement>(null);

  const defaultStart = toLocalISODate(new Date(today.getFullYear(), today.getMonth(), 1));
  const defaultEnd   = toLocalISODate(new Date(today.getFullYear(), today.getMonth() + 1, 0));

  const [products, setProducts]       = useState<ProductSaleData[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  /* controls */
  const [startDate, setStartDate]     = useState(defaultStart);
  const [endDate, setEndDate]         = useState(defaultEnd);
  const [pendingStart, setPendingStart] = useState(defaultStart);
  const [pendingEnd, setPendingEnd]     = useState(defaultEnd);
  const [category, setCategory]       = useState('');
  const [metric, setMetric]           = useState<'total_amount' | 'total_quantity'>('total_amount');
  const [showOrders, setShowOrders]   = useState(false);
  const [topN, setTopN]               = useState(0); // 0 = all
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => { fetchData(); }, [startDate, endDate]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ startDate, endDate });
      const res = await fetch(`/api/financial/products-sale-report?${params}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.success) setProducts(json.data || []);
      else throw new Error(json.error || 'Failed to fetch data');
    } catch (err: any) {
      setError(err.message || 'Failed to fetch data');
    } finally {
      setLoading(false);
    }
  };

  const applyDates = () => { setStartDate(pendingStart); setEndDate(pendingEnd); };
  const applyPreset = (p: typeof PRESETS[0]) => {
    const s = p.start(), e = p.end();
    setPendingStart(s); setPendingEnd(e);
    setStartDate(s); setEndDate(e);
  };

  const categories = useMemo(
    () => Array.from(new Set(products.map(p => p.category_name).filter(Boolean))).sort(),
    [products],
  );

  const data = useMemo(() => {
    const list = category ? products.filter(p => p.category_name === category) : products;
    const sorted = [...list].sort((a, b) => Number(b[metric]) - Number(a[metric]));
    return (topN > 0 ? sorted.slice(0, topN) : sorted)
      .map(p => ({
        ...p,
        label: p.product_name.length > 16 ? p.product_name.slice(0, 14) + '…' : p.product_name,
        value: Number(p[metric]),
        orders: Number(p.total_orders),
      }));
  }, [products, category, metric, topN]);

  /* aggregates */
  const totalRevenue = data.reduce((s, p) => s + Number(p.total_amount), 0);
  const totalQty     = data.reduce((s, p) => s + Number(p.total_quantity), 0);
  const totalOrders  = data.reduce((s, p) => s + p.orders, 0);
  const totalValue   = data.reduce((s, p) => s + p.value, 0);
  const avg          = data.length ? totalValue / data.length : 0;
  const best         = data[0] ?? null;
  const worst        = data[data.length - 1] ?? null;

  /* formatters */
  const fCurrency = (n: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(n);
  const fCompact = (n: number) =>
    new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  const fNum = (n: number) => new Intl.NumberFormat('en-US').format(n);

  const metricLabel = metric === 'total_amount' ? 'Total Sales' : 'Qty Sold';
  const metricFmt   = (v: number) => metric === 'total_amount' ? fCurrency(v) : fNum(v);

  /* date badge */
  const fDate = (s: string) => new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const handleExportPDF = async () => {
    if (!chartRef.current) return;
    try {
      setExportingPdf(true);
      const canvas = await html2canvas(chartRef.current, { scale: 2.5, useCORS: true, backgroundColor: '#f9fafb', logging: false });
      const pdf = new jsPDF({ orientation: 'l', unit: 'mm', format: 'a4', compress: true });
      const m = 10;
      pdf.setFontSize(13); pdf.text('Products Sale Graph', m, m + 2);
      pdf.setFontSize(9); pdf.setTextColor(120);
      pdf.text(`${fDate(startDate)} – ${fDate(endDate)} · Generated ${new Date().toLocaleDateString()}`, m, m + 7);
      const imgW = 297 - m * 2;
      const imgH = (canvas.height * imgW) / canvas.width;
      pdf.addImage(canvas.toDataURL('image/png', 1), 'PNG', m, m + 12, imgW, Math.min(imgH, 182), undefined, 'FAST');
      pdf.save(`products-sale-graph-${startDate}.pdf`);
    } catch { alert('Failed to generate PDF.'); }
    finally { setExportingPdf(false); }
  };

  /* ── loading / error ── */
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
        <button onClick={fetchData} className="mt-3 px-3 py-1.5 text-xs bg-red-600 text-white rounded-md hover:bg-red-700">Retry</button>
      </div>
    </div>
  );

  const cards = [
    { label: 'Total Revenue', value: fCurrency(totalRevenue), sub: `${fNum(data.length)} products shown`, icon: BarChart3, accent: 'text-orange-600' },
    { label: 'Units Sold', value: fNum(totalQty), sub: `${fNum(totalOrders)} total orders`, icon: Layers, accent: 'text-gray-900' },
    { label: 'Top Product', value: best?.product_name ?? '—', sub: best ? metricFmt(best.value) : '', icon: Trophy, accent: 'text-gray-900' },
    { label: 'Bottom Product', value: worst?.product_name ?? '—', sub: worst ? metricFmt(worst.value) : '', icon: Package, accent: 'text-gray-500' },
  ];

  const activePreset = PRESETS.find(p => p.start() === startDate && p.end() === endDate);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-8xl mx-auto px-4 py-4 space-y-3">

        {/* ── Back ── */}
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-red-600 hover:text-red-700">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="text-xs font-medium">Back</span>
        </button>

        {/* ── Header bar ── */}
        <div className="bg-white border border-gray-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-orange-50 flex items-center justify-center">
              <BarChart3 className="h-4 w-4 text-orange-600" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-gray-900">Products Sale Graph</h1>
              <p className="text-[10px] text-gray-500">
                {fDate(startDate)} – {fDate(endDate)}{category ? ` · ${category}` : ''} · {topN > 0 ? `Top ${topN}` : 'All products'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* preset pills */}
            <div className="flex items-center gap-1">
              {PRESETS.map(p => (
                <button key={p.label} onClick={() => applyPreset(p)}
                  className={`px-2 py-1 text-[10px] font-medium rounded-full border transition-colors ${
                    activePreset?.label === p.label
                      ? 'bg-red-600 border-red-600 text-white'
                      : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                  }`}>
                  {p.label}
                </button>
              ))}
            </div>

            {/* filter toggle */}
            <button onClick={() => setShowFilters(v => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                showFilters ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}>
              <SlidersHorizontal className="h-3 w-3" />
              Filters
            </button>

            {/* metric toggle */}
            <div className="inline-flex rounded-md border border-gray-300 overflow-hidden divide-x divide-gray-300">
              {(['total_amount', 'total_quantity'] as const).map(m => (
                <button key={m} onClick={() => setMetric(m)}
                  className={`px-2.5 py-1.5 text-xs font-medium ${metric === m ? 'bg-orange-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
                  {m === 'total_amount' ? 'Sales' : 'Qty'}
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

        {/* ── Collapsible filter panel ── */}
        {showFilters && (
          <div className="bg-white border border-gray-200 rounded-xl p-3 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[10px] font-medium text-gray-500 mb-1">From</label>
              <input type="date" value={pendingStart} onChange={e => setPendingStart(e.target.value)}
                className="px-2 py-1.5 border border-gray-300 text-xs rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-[10px] font-medium text-gray-500 mb-1">To</label>
              <input type="date" value={pendingEnd} onChange={e => setPendingEnd(e.target.value)}
                className="px-2 py-1.5 border border-gray-300 text-xs rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-red-500" />
            </div>
            <button onClick={applyDates}
              className="px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded-md hover:bg-red-700">
              Apply
            </button>
            <div>
              <label className="block text-[10px] font-medium text-gray-500 mb-1">Category</label>
              <select value={category} onChange={e => setCategory(e.target.value)}
                className="px-2 py-1.5 border border-gray-300 text-xs rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-red-500">
                <option value="">All categories</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-medium text-gray-500 mb-1">Show top</label>
              <select value={topN} onChange={e => setTopN(Number(e.target.value))}
                className="px-2 py-1.5 border border-gray-300 text-xs rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-red-500">
                <option value={0}>All</option>
              {[5, 10, 15, 20].map(n => <option key={n} value={n}>Top {n}</option>)}
              </select>
            </div>
            <button onClick={() => setShowOrders(v => !v)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border ${showOrders ? 'bg-orange-50 border-orange-400 text-orange-700' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
              Orders line {showOrders ? 'on' : 'off'}
            </button>
            <button onClick={() => setShowFilters(false)} className="ml-auto text-gray-400 hover:text-gray-600">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ── Exportable content ── */}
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
                  <p className="text-[10px] text-gray-500 mt-0.5 truncate">{c.sub}</p>
                </div>
              ))}
            </div>
          )}

          {/* main chart + sidebar */}
          <div className="grid grid-cols-1 xl:grid-cols-4 gap-3">

            {/* bar chart */}
            <div className="xl:col-span-3 bg-white border border-gray-200 rounded-xl p-4">
              {data.length > 0 ? (
                <>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h2 className="text-xs font-semibold text-gray-900">
                        {metricLabel} by product{category ? ` · ${category}` : ''} · {topN > 0 ? `Top ${topN}` : `All ${data.length}`}
                      </h2>
                      <p className="text-[10px] text-gray-400 mt-0.5">Dashed line = average · #1 bar darkest</p>
                    </div>
                    {best && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-600 bg-orange-50 px-2 py-1 rounded-full">
                        <TrendingUp className="h-3 w-3" />
                        {best.product_name}
                      </span>
                    )}
                  </div>
                  <ResponsiveContainer width="100%" height={380}>
                    <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: data.length > 7 ? 72 : 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: '#9ca3af' }}
                        axisLine={false} tickLine={false}
                        angle={data.length > 7 ? -38 : 0}
                        textAnchor={data.length > 7 ? 'end' : 'middle'}
                        interval={0}
                        height={data.length > 7 ? 76 : 24}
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
                          const share = totalValue > 0 ? ((row.value / totalValue) * 100).toFixed(1) : '0';
                          return (
                            <div className="bg-white border border-gray-200 rounded-xl shadow-lg p-3 min-w-[170px]">
                              <p className="text-xs font-bold text-gray-800 mb-0.5">{row.product_name}</p>
                              <p className="text-[10px] text-gray-400 mb-2">{row.category_name || 'Uncategorized'}</p>
                              <div className="space-y-1 text-[11px]">
                                <div className="flex justify-between gap-4">
                                  <span className="text-gray-500">{metricLabel}</span>
                                  <span className="font-semibold text-gray-900">{metricFmt(row.value)}</span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span className="text-gray-500">Share</span>
                                  <span className="font-semibold text-orange-600">{share}%</span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span className="text-gray-500">Qty sold</span>
                                  <span className="font-semibold text-gray-900">{fNum(Number(row.total_quantity))}</span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span className="text-gray-500">Orders</span>
                                  <span className="font-semibold text-gray-900">{row.orders}</span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span className="text-gray-500">Revenue</span>
                                  <span className="font-semibold text-gray-900">{fCurrency(Number(row.total_amount))}</span>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar yAxisId="left" dataKey="value" name={metricLabel} radius={[5, 5, 0, 0]} maxBarSize={52}>
                        {data.map((_, i) => <Cell key={i} fill={barColor(i, data.length)} />)}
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
                  <p className="text-xs">No data for this period</p>
                </div>
              )}
            </div>

            {/* ranked sidebar */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col">
              <h2 className="text-xs font-semibold text-gray-900 mb-3">Ranked list</h2>
              {data.length === 0 ? (
                <p className="text-xs text-gray-400">No data</p>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {data.map((p, i) => {
                    const share = totalValue > 0 ? (p.value / totalValue) * 100 : 0;
                    return (
                      <div key={p.id}>
                        <div className="flex items-center justify-between mb-0.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`text-[10px] font-bold w-5 shrink-0 ${i === 0 ? 'text-orange-600' : 'text-gray-400'}`}>
                              {i + 1}
                            </span>
                            <span className="text-[10px] font-medium text-gray-800 truncate">{p.product_name}</span>
                          </div>
                          <span className="text-[10px] font-semibold text-gray-700 shrink-0 ml-1">{share.toFixed(1)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-gray-100">
                          <div className="h-1.5 rounded-full" style={{ width: `${share}%`, backgroundColor: barColor(i, data.length) }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {data.length > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-100 space-y-1 text-[10px]">
                  <div className="flex justify-between text-gray-500">
                    <span>Total {metricLabel}</span>
                    <span className="font-semibold text-gray-800">{metricFmt(totalValue)}</span>
                  </div>
                  <div className="flex justify-between text-gray-500">
                    <span>Total orders</span>
                    <span className="font-semibold text-gray-800">{fNum(totalOrders)}</span>
                  </div>
                  <div className="flex justify-between text-gray-500">
                    <span>Units sold</span>
                    <span className="font-semibold text-gray-800">{fNum(totalQty)}</span>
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

export default ProductsSaleGraphPage;
