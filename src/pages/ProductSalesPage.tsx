import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { loadLogo, drawLogo } from '../utils/pdfLogo';

interface ProductSale {
  product_id: number;
  product_name?: string | null;
  quantity: number | string;
  unit_price: number | string;
  total_price: number | string;
  sales_count: number | string;
}

const toIso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const money = (n: number | string) =>
  Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qty = (n: number | string) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const inputClass =
  'border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500';

const ProductSalesPage: React.FC = () => {
  const today = new Date();
  const [startDate, setStartDate] = useState(toIso(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [endDate, setEndDate] = useState(toIso(today));
  const [products, setProducts] = useState<ProductSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [vanFilter, setVanFilter] = useState('');
  const [vans, setVans] = useState<{ id: number; name: string }[]>([]);
  const [staffFilter, setStaffFilter] = useState('');
  const [staffList, setStaffList] = useState<{ id: number; name: string }[]>([]);

  const fetchProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axios.get('/api/financial/van-sales/products', {
        params: { start_date: startDate || undefined, end_date: endDate || undefined, store_id: vanFilter || undefined, staff_id: staffFilter || undefined },
      });
      if (res.data?.success) setProducts(res.data.data || []);
      else setError(res.data?.error || 'Failed to load product sales');
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Failed to load product sales');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, vanFilter, staffFilter]);

  // Van list for the filter: vans that sold something in the selected period
  useEffect(() => {
    axios
      .get('/api/financial/van-sales', { params: { start_date: startDate || undefined, end_date: endDate || undefined } })
      .then(res => {
        const map = new Map<number, string>();
        (res.data?.data || []).forEach((s: any) => map.set(s.store_id, s.store_name || `Store ${s.store_id}`));
        setVans(Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)));
        const staffMap = new Map<number, string>();
        (res.data?.data || []).forEach((s: any) => staffMap.set(s.staff_id, s.staff_name || `User ${s.staff_id}`));
        setStaffList(Array.from(staffMap, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)));
      })
      .catch(() => {});
  }, [startDate, endDate]);

  const setPreset = (preset: 'today' | 'week' | 'month' | 'last30' | 'all') => {
    const now = new Date();
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'today') {
      setStartDate(toIso(now));
      setEndDate(toIso(now));
    } else if (preset === 'week') {
      const monday = new Date(now);
      monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
      setStartDate(toIso(monday));
      setEndDate(toIso(now));
    } else if (preset === 'month') {
      setStartDate(toIso(new Date(now.getFullYear(), now.getMonth(), 1)));
      setEndDate(toIso(now));
    } else {
      const from = new Date(now);
      from.setDate(now.getDate() - 29);
      setStartDate(toIso(from));
      setEndDate(toIso(now));
    }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? products.filter(p => (p.product_name || `Product ${p.product_id}`).toLowerCase().includes(q)) : products;
  }, [products, search]);

  const totalAmount = rows.reduce((t, p) => t + (Number(p.total_price) || 0), 0);
  const totalQuantity = rows.reduce((t, p) => t + (Number(p.quantity) || 0), 0);
  const topProduct = rows.reduce<ProductSale | null>(
    (best, p) => (!best || Number(p.total_price) > Number(best.total_price) ? p : best),
    null
  );

  const exportPdf = async () => {
    const logo = await loadLogo();
    const doc = new jsPDF();
    const titleX = drawLogo(doc, logo);
    doc.setFontSize(14);
    doc.text('Van Sales - Product Sales', titleX, 17);
    doc.setFontSize(9);
    const period = startDate || endDate ? `${startDate || '...'} to ${endDate || '...'}` : 'All time';
    const van = vans.find(v => String(v.id) === vanFilter)?.name || 'All vans';
    const staff = staffList.find(v => String(v.id) === staffFilter)?.name || 'All staff';
    doc.text(`Period: ${period}   Van: ${van}   Staff: ${staff}`, 14, 30);
    doc.text(`Total sales: ${money(totalAmount)}   Units sold: ${qty(totalQuantity)}   Products: ${rows.length}`, 14, 35);
    autoTable(doc, {
      startY: 40,
      head: [['Product', 'Qty', 'Unit price', 'Total']],
      body: rows.map(p => [p.product_name || `Product ${p.product_id}`, qty(p.quantity), money(p.unit_price), money(p.total_price)]),
      foot: [['Total', qty(totalQuantity), '', money(totalAmount)]],
      styles: { fontSize: 8 },
      headStyles: { fillColor: [220, 38, 38] },
      footStyles: { fillColor: [243, 244, 246], textColor: 20 },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
    });
    doc.save(`product-sales-${toIso(new Date())}.pdf`);
  };

  const th = 'px-4 py-2.5 text-[10px] font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap';

  const stat = (label: string, value: string, hint: string) => (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 min-w-0">
      <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">{label}</p>
      <p className="text-lg font-bold text-gray-900 truncate">{value}</p>
      <p className="text-[10px] text-gray-400 truncate">{hint}</p>
    </div>
  );

  const presetBtn = (label: string, value: Parameters<typeof setPreset>[0]) => (
    <button
      type="button"
      onClick={() => setPreset(value)}
      className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
    >
      {label}
    </button>
  );

  return (
    <div className="min-h-screen bg-[#f3f5fd]">
      <div className="w-full py-5 px-4 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-lg font-bold text-gray-900">Product Sales</h1>
            <p className="text-xs text-gray-500 mt-0.5">What was sold from the sales vans, totalled per product.</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/van-sales"
              className="px-3 py-1.5 border border-gray-200 rounded-lg shadow-sm text-xs font-medium text-gray-700 bg-white hover:bg-gray-50"
            >
              ← Van sales
            </Link>
            <button
              type="button"
              onClick={exportPdf}
              disabled={loading || rows.length === 0}
              className="px-3 py-1.5 border border-gray-200 rounded-lg shadow-sm text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
            >
              Export PDF
            </button>
            <button
              type="button"
              onClick={fetchProducts}
              disabled={loading}
              className="px-3 py-1.5 border border-gray-200 rounded-lg shadow-sm text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
            >
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-xl p-3 text-red-700 text-xs">{error}</div>}

        {/* Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          {stat('Total sales', money(totalAmount), 'Amount sold')}
          {stat('Units sold', qty(totalQuantity), 'Across all products')}
          {stat('Products sold', String(rows.length), 'Distinct products')}
          {stat(
            'Top product',
            topProduct ? topProduct.product_name || `Product ${topProduct.product_id}` : '—',
            topProduct ? `${money(topProduct.total_price)} · ${qty(topProduct.quantity)} units` : 'No sales'
          )}
        </div>

        {/* Date filter */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-4 py-3 mb-4 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[10px] font-medium text-gray-500 mb-0.5">From</label>
            <input type="date" className={inputClass} value={startDate} max={endDate || undefined} onChange={e => setStartDate(e.target.value)} />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-gray-500 mb-0.5">To</label>
            <input type="date" className={inputClass} value={endDate} min={startDate || undefined} onChange={e => setEndDate(e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
            {presetBtn('Today', 'today')}
            {presetBtn('This week', 'week')}
            {presetBtn('This month', 'month')}
            {presetBtn('Last 30 days', 'last30')}
            {presetBtn('All time', 'all')}
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center gap-2 justify-end">
            <select className={`${inputClass} w-44`} value={vanFilter} onChange={e => setVanFilter(e.target.value)}>
              <option value="">All vans</option>
              {vans.map(v => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
            <select className={`${inputClass} w-44`} value={staffFilter} onChange={e => setStaffFilter(e.target.value)}>
              <option value="">All staff</option>
              {staffList.map(v => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
            <input className={`${inputClass} w-56`} placeholder="Search product..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>

          {loading ? (
            <div className="p-12 text-center">
              <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-red-600 mx-auto"></div>
            </div>
          ) : rows.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-400">
              {products.length === 0 ? 'No product sales in this period.' : 'No products match your search.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100">
                <thead className="bg-gray-50">
                  <tr>
                    <th className={`${th} text-left`}>Product</th>
                    <th className={`${th} text-right`}>Qty</th>
                    <th className={`${th} text-right`}>Unit price</th>
                    <th className={`${th} text-right`}>Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map(p => (
                    <tr key={p.product_id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-2.5 text-xs font-semibold text-gray-900">{p.product_name || `Product ${p.product_id}`}</td>
                      <td className="px-4 py-2.5 text-right text-xs text-gray-900">{qty(p.quantity)}</td>
                      <td className="px-4 py-2.5 text-right text-xs text-gray-700">{money(p.unit_price)}</td>
                      <td className="px-4 py-2.5 text-right text-xs font-semibold text-gray-900">{money(p.total_price)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td className="px-4 py-2.5 text-[11px] font-semibold text-gray-600 text-right">Total</td>
                    <td className="px-4 py-2.5 text-right text-xs font-bold text-gray-900">{qty(totalQuantity)}</td>
                    <td></td>
                    <td className="px-4 py-2.5 text-right text-xs font-bold text-gray-900">{money(totalAmount)}</td>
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

export default ProductSalesPage;
