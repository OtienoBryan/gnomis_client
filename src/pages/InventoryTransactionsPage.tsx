import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { inventoryTransactionsService, productsService } from '../services/financialService';
import { storeService } from '../services/storeService';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { loadLogo, drawLogo } from '../utils/pdfLogo';

interface InventoryTransaction {
  id: number;
  product_id: number;
  reference: string;
  amount_in: number;
  amount_out: number;
  balance: number;
  date_received: string;
  store_id: number;
  staff_id: number;
  product_name?: string;
  store_name?: string;
  staff_name?: string;
}

interface Product {
  id: number;
  product_code: string;
  product_name: string;
}

interface Store {
  id: number;
  store_name: string;
}

const InventoryTransactionsPage: React.FC = () => {
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [searchParams] = useSearchParams();
  const [selectedProduct, setSelectedProduct] = useState<string>(searchParams.get('product') || '');
  const [selectedStore, setSelectedStore] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pageSize] = useState(50);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    fetchProducts();
    fetchStores();
  }, []);

  useEffect(() => {
    fetchTransactions();
    // eslint-disable-next-line
  }, [selectedProduct, selectedStore, page]);

  const fetchTransactions = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: any = {};
      if (selectedProduct) params.product_id = selectedProduct;
      if (selectedStore) params.store_id = selectedStore;
      params.page = page;
      params.limit = pageSize;
      params.orderBy = 'id';
      params.orderDirection = 'DESC';
      const response = await inventoryTransactionsService.getAll(params);
      if (response.success && response.data) {
        setTransactions(response.data);
        if (response.pagination && response.pagination.totalPages) setTotalPages(response.pagination.totalPages);
        else setTotalPages(1);
      } else {
        setError(response.error || 'Failed to fetch inventory transactions');
        setTotalPages(1);
      }
    } catch (err) {
      setError('Failed to fetch inventory transactions');
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  };

  // Exports every transaction matching the current filters, not just the page on screen
  const exportPdf = async () => {
    setExporting(true);
    try {
      const params: any = { page: 1, limit: 100000, orderBy: 'id', orderDirection: 'DESC' };
      if (selectedProduct) params.product_id = selectedProduct;
      if (selectedStore) params.store_id = selectedStore;
      const [response, logo] = await Promise.all([inventoryTransactionsService.getAll(params), loadLogo()]);
      if (!response.success || !response.data) {
        setError(response.error || 'Failed to export inventory transactions');
        return;
      }
      const rows: InventoryTransaction[] = response.data;
      const num = (n: number | null | undefined) => (n ? Number(n).toLocaleString() : '-');

      const doc = new jsPDF({ orientation: 'landscape' });
      const titleX = drawLogo(doc, logo);
      doc.setFontSize(14);
      doc.text('Inventory Transactions', titleX, 17);
      doc.setFontSize(9);
      const product = products.find(p => String(p.id) === selectedProduct);
      const store = stores.find(st => String(st.id) === selectedStore);
      doc.text(
        `Product: ${product ? `${product.product_code} - ${product.product_name}` : 'All products'}   Store: ${store ? store.store_name : 'All stores'}   Transactions: ${rows.length}`,
        14,
        30
      );
      autoTable(doc, {
        startY: 35,
        head: [['Date Received', 'Product', 'Reference', 'Amount In', 'Amount Out', 'Balance', 'Store']],
        body: rows.map(tx => [
          tx.date_received ? new Date(tx.date_received).toLocaleString() : '-',
          tx.product_name || '-',
          tx.reference || '-',
          num(tx.amount_in),
          num(tx.amount_out),
          Number(tx.balance || 0).toLocaleString(),
          tx.store_name || '-',
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [220, 38, 38] },
        columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
      });
      doc.save(`inventory-transactions${product ? `-${product.product_code}` : ''}.pdf`);
    } catch {
      setError('Failed to export inventory transactions');
    } finally {
      setExporting(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const response = await productsService.getAll();
      if (response.success && response.data) {
        setProducts(response.data);
      }
    } catch {}
  };

  const fetchStores = async () => {
    try {
      const response = await storeService.getAllStores();
      if (response.success && response.data) {
        setStores(response.data);
      }
    } catch (err) {
      console.error('Error fetching stores:', err);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-4 px-4 sm:px-6 lg:px-8">
      <div className="w-full">
        <h1 className="text-sm font-bold text-gray-900 mb-4">Inventory Transactions</h1>
        <div className="mb-3 flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="product-select" className="text-[10px] font-medium text-gray-700">Product:</label>
            <select
              id="product-select"
              className="border border-gray-300 rounded px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-red-500 focus:border-red-500"
              value={selectedProduct}
              onChange={e => setSelectedProduct(e.target.value)}
            >
              <option value="">All Products</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>{p.product_code} - {p.product_name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="store-select" className="text-[10px] font-medium text-gray-700">Store:</label>
            <select
              id="store-select"
              className="border border-gray-300 rounded px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-red-500 focus:border-red-500"
              value={selectedStore}
              onChange={e => setSelectedStore(e.target.value)}
            >
              <option value="">All Stores</option>
              {stores.map(s => (
                <option key={s.id} value={s.id}>{s.store_name}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={exportPdf}
            disabled={exporting || loading || transactions.length === 0}
            className="md:ml-auto px-3 py-1.5 border border-gray-300 rounded text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
          >
            {exporting ? 'Exporting...' : 'Export PDF'}
          </button>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
          {loading ? (
            <div className="flex justify-center items-center h-24">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-red-600"></div>
            </div>
          ) : error ? (
            <div className="text-red-600 text-center">
              <div className="mb-2 text-xs">{error}</div>
              <button onClick={fetchTransactions} className="bg-red-600 text-white px-3 py-1.5 rounded-md hover:bg-red-700 text-xs">Retry</button>
            </div>
          ) : transactions.length === 0 ? (
            <div className="text-gray-500 text-center text-xs py-4">No inventory transactions found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead>
                  <tr>
                    <th className="px-3 py-2 text-left text-[9px] font-medium text-gray-500 uppercase tracking-wider">Date Received</th>
                    <th className="px-3 py-2 text-left text-[9px] font-medium text-gray-500 uppercase tracking-wider">Product</th>
                    <th className="px-3 py-2 text-left text-[9px] font-medium text-gray-500 uppercase tracking-wider">Reference</th>
                    <th className="px-3 py-2 text-right text-[9px] font-medium text-green-700 uppercase tracking-wider">Amount In</th>
                    <th className="px-3 py-2 text-right text-[9px] font-medium text-red-700 uppercase tracking-wider">Amount Out</th>
                    <th className="px-3 py-2 text-right text-[9px] font-medium text-red-700 uppercase tracking-wider bg-red-50">Balance</th>
                    <th className="px-3 py-2 text-left text-[9px] font-medium text-gray-500 uppercase tracking-wider">Store</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {transactions.map(tx => (
                    <tr key={tx.id} className="hover:bg-gray-50">
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-700">{tx.date_received ? new Date(tx.date_received).toLocaleString() : '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-700">{tx.product_name || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-700">{tx.reference || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-green-700 text-right font-medium">{tx.amount_in ? tx.amount_in.toLocaleString() : '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-red-700 text-right font-medium">{tx.amount_out ? tx.amount_out.toLocaleString() : '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-red-900 font-bold text-right bg-red-50">{tx.balance.toLocaleString()}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-700">{tx.store_name || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {totalPages > 1 && (
          <div className="flex justify-center items-center gap-2 mt-3">
            <button
              className="px-2.5 py-1 rounded border bg-white disabled:opacity-50 text-xs hover:bg-gray-50 transition-colors"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
            >
              Previous
            </button>
            <span className="text-[10px] text-gray-600">Page {page} of {totalPages}</span>
            <button
              className="px-2.5 py-1 rounded border bg-white disabled:opacity-50 text-xs hover:bg-gray-50 transition-colors"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default InventoryTransactionsPage; 