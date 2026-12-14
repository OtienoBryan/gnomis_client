import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  TrendingUpIcon,
  TrendingDownIcon,
  DollarSignIcon,
  ShoppingCartIcon,
  UsersIcon,
  PackageIcon,
  AlertTriangleIcon,
  FileTextIcon,
  BuildingIcon,
  BarChart3Icon,
  BoxIcon,
  ClockIcon,
  SettingsIcon,
  CalculatorIcon,
  PiggyBankIcon,
  MessageSquareIcon,
  ReceiptIcon,
  CarIcon,
  MapPinIcon,
  WalletIcon,
  SlidersIcon
} from 'lucide-react';
import { dashboardService } from '../services/financialService';
import { API_CONFIG } from '../config/api';
import type { DashboardStats } from '../types/financial';

type Accent = 'red' | 'purple' | 'yellow' | 'green' | 'cyan' | 'pink' | 'gray' | 'blue';

const ACCENT_CLASSES: Record<Accent, { iconBg: string; iconText: string; ring: string; cardBg: string }> = {
  red: { iconBg: 'bg-red-50', iconText: 'text-red-600', ring: 'group-hover:ring-red-100', cardBg: 'bg-red-50' },
  purple: { iconBg: 'bg-purple-50', iconText: 'text-purple-600', ring: 'group-hover:ring-purple-100', cardBg: 'bg-purple-50' },
  yellow: { iconBg: 'bg-amber-50', iconText: 'text-amber-600', ring: 'group-hover:ring-amber-100', cardBg: 'bg-amber-50' },
  green: { iconBg: 'bg-emerald-50', iconText: 'text-emerald-600', ring: 'group-hover:ring-emerald-100', cardBg: 'bg-emerald-50' },
  cyan: { iconBg: 'bg-cyan-50', iconText: 'text-cyan-600', ring: 'group-hover:ring-cyan-100', cardBg: 'bg-cyan-50' },
  pink: { iconBg: 'bg-pink-50', iconText: 'text-pink-600', ring: 'group-hover:ring-pink-100', cardBg: 'bg-pink-50' },
  gray: { iconBg: 'bg-gray-100', iconText: 'text-gray-600', ring: 'group-hover:ring-gray-100', cardBg: 'bg-gray-50' },
  blue: { iconBg: 'bg-blue-50', iconText: 'text-blue-600', ring: 'group-hover:ring-blue-100', cardBg: 'bg-blue-50' }
};

interface StatCardProps {
  title: string;
  value: string;
  icon: React.ReactNode;
  accent: Accent;
  onClick?: () => void;
  trend?: 'up' | 'down';
  sub?: string;
  bar?: number; // 0-100, share shown as a progress bar
}

const BAR_COLORS: Record<Accent, string> = {
  red: 'bg-red-500', purple: 'bg-purple-500', yellow: 'bg-amber-500', green: 'bg-emerald-500',
  cyan: 'bg-cyan-500', pink: 'bg-pink-500', gray: 'bg-gray-500', blue: 'bg-blue-500'
};

const StatCard: React.FC<StatCardProps> = ({ title, value, icon, accent, onClick, trend, sub, bar }) => {
  const c = ACCENT_CLASSES[accent];
  return (
    <div
      className="group relative bg-white border border-gray-200 rounded-xl p-3 overflow-hidden cursor-pointer shadow-sm transition-all duration-200 hover:shadow-md hover:-translate-y-0.5"
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      <div className={`absolute left-0 top-0 h-full w-1 ${BAR_COLORS[accent]}`} />
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">{title}</p>
        <div className={`${c.iconBg} ${c.iconText} h-7 w-7 flex items-center justify-center rounded-lg`}>
          {icon}
        </div>
      </div>
      <p className="mt-1.5 text-base font-bold text-gray-900 truncate">{value}</p>
      <div className="mt-0.5 flex items-center gap-1.5 min-h-[16px]">
        {trend && (
          trend === 'up'
            ? <TrendingUpIcon className="h-3.5 w-3.5 text-emerald-500" />
            : <TrendingDownIcon className="h-3.5 w-3.5 text-red-500" />
        )}
        {sub && <span className="text-[11px] text-gray-500">{sub}</span>}
      </div>
      {bar !== undefined && (
        <div className="mt-2 h-1.5 rounded-full bg-gray-100">
          <div className={`h-1.5 rounded-full ${BAR_COLORS[accent]}`} style={{ width: `${Math.max(0, Math.min(100, bar))}%` }} />
        </div>
      )}
    </div>
  );
};

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  accent: Accent;
  badge?: number;
}

const NavTile: React.FC<NavItem> = ({ to, label, icon, accent, badge }) => {
  const c = ACCENT_CLASSES[accent];
  return (
    <Link
      to={to}
      className="group relative w-32 min-h-[84px] bg-white border border-gray-200 rounded-xl px-2 py-3 flex flex-col items-center justify-center text-center gap-2 shadow-sm transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 hover:border-gray-300"
    >
      <div className={`${c.iconBg} ${c.iconText} h-9 w-9 flex items-center justify-center rounded-xl ring-4 ring-transparent ${c.ring} transition-all`}>
        {icon}
      </div>
      <span className="text-[11px] font-medium text-gray-700 leading-tight">{label}</span>
      {!!badge && badge > 0 && (
        <span className="absolute -top-2 -right-2 inline-flex items-center justify-center h-5 min-w-[1.25rem] px-1 rounded-full text-[10px] font-semibold bg-red-500 text-white shadow">
          {badge}
        </span>
      )}
    </Link>
  );
};

const CACHE_TTL = 2 * 60 * 1000; // 2 minutes

function readCache<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const { value, ts } = JSON.parse(raw);
    if (Date.now() - ts > CACHE_TTL) { sessionStorage.removeItem(key); return null; }
    return value as T;
  } catch { return null; }
}

function writeCache(key: string, value: unknown) {
  try { sessionStorage.setItem(key, JSON.stringify({ value, ts: Date.now() })); } catch {}
}

const FinancialDashboardPage = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [newOrdersCount, setNewOrdersCount] = useState<number>(readCache<number>('dash_orders') ?? 0);
  const [newCreditNotesCount, setNewCreditNotesCount] = useState<number>(readCache<number>('dash_credit_notes') ?? 0);
  const [pendingPaymentsCount, setPendingPaymentsCount] = useState<number>(readCache<number>('dash_pending') ?? 0);
  const [hasNewChat, setHasNewChat] = useState<boolean>(readCache<boolean>('dash_chat') ?? false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) { navigate('/login', { replace: true }); return; }

    const headers = { Authorization: `Bearer ${token}` };

    // ── stats (not cached — financial data should be fresh) ──
    dashboardService.getStats()
      .then(res => {
        if (res.success && res.data) {
          setStats(res.data);
        } else if (/unauthor|token|401|forbidden/i.test(String(res.error || ''))) {
          navigate('/login', { replace: true });
        } else {
          setError(res.error || 'Failed to load dashboard stats');
        }
      })
      .catch(() => setError('Failed to load dashboard stats'));

    // ── badges — fire all in parallel, skip if cached ──
    const needOrders  = readCache<number>('dash_orders')       === null;
    const needNotes   = readCache<number>('dash_credit_notes') === null;
    const needPending = readCache<number>('dash_pending')      === null;
    const needChat    = readCache<boolean>('dash_chat')        === null;

    if (needOrders) fetch(API_CONFIG.getUrl('/financial/sales-orders-all'), { headers })
      .then(r => r.json()).then(d => {
        if (d?.success && Array.isArray(d.data)) {
          const count = d.data.filter((o: any) => String(o.my_status || '0') === '0').length;
          setNewOrdersCount(count);
          writeCache('dash_orders', count);
        }
      }).catch(() => {});

    if (needNotes) fetch(API_CONFIG.getUrl('/financial/credit-notes'), { headers })
      .then(r => r.json()).then(d => {
        if (d?.success && Array.isArray(d.data)) {
          const count = d.data.filter((cn: any) => String(cn.my_status || '0') === '0').length;
          setNewCreditNotesCount(count);
          writeCache('dash_credit_notes', count);
        }
      }).catch(() => {});

    if (needPending) fetch(API_CONFIG.getUrl('/financial/expense-payments/pending'), { headers })
      .then(r => r.json()).then(d => {
        if (d?.success && Array.isArray(d.data)) {
          setPendingPaymentsCount(d.data.length);
          writeCache('dash_pending', d.data.length);
        }
      }).catch(() => {});

    if (needChat) fetch(API_CONFIG.getUrl('/chat/latest'), { headers })
      .then(r => r.json()).then(d => {
        if (d?.success) {
          const lastMsg = d.last_message_at ? new Date(d.last_message_at).getTime() : 0;
          const lastVisited = Number(localStorage.getItem('chat_last_visited_ts') || 0);
          const val = lastMsg > lastVisited;
          setHasNewChat(val);
          writeCache('dash_chat', val);
        }
      }).catch(() => {});
  }, []);

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: 'KES',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  // Percentage of total sales, 0 when there are no sales yet
  const share = (n?: number): number => {
    const total = stats?.totalSales || 0;
    return total > 0 && n !== undefined ? Math.round((n / total) * 1000) / 10 : 0;
  };

  const navSections: { title: string; items: NavItem[] }[] = [
    {
      title: 'Sales & Orders',
      items: [
        { to: '/financial/create-customer-order', label: 'Create Order', icon: <PackageIcon className="h-4 w-4" />, accent: 'green' },
        { to: '/financial/customer-orders', label: 'Customer Orders', icon: <PackageIcon className="h-4 w-4" />, accent: 'red', badge: newOrdersCount },
        { to: '/clients-list', label: 'Clients', icon: <UsersIcon className="h-4 w-4" />, accent: 'green' },
        { to: '/suppliers', label: 'Vendors', icon: <BuildingIcon className="h-4 w-4" />, accent: 'purple' },
        { to: '/riders', label: 'Drivers', icon: <UsersIcon className="h-4 w-4" />, accent: 'purple' },
        { to: '/vehicles', label: 'Vehicles', icon: <CarIcon className="h-4 w-4" />, accent: 'purple' },
        { to: '/loading-sheet', label: 'Loading Sheet', icon: <PackageIcon className="h-4 w-4" />, accent: 'red' },
        { to: '/live-location', label: 'Live Location', icon: <MapPinIcon className="h-4 w-4" />, accent: 'green' },
      ]
    },
    {
      title: 'Sales Team',
      items: [
        { to: '/sales-reps', label: 'Sales Reps', icon: <UsersIcon className="h-4 w-4" />, accent: 'purple' },
        { to: '/visits', label: 'Visits Report', icon: <MapPinIcon className="h-4 w-4" />, accent: 'green' },
        { to: '/sales-rep-working-days', label: 'Working Days', icon: <MapPinIcon className="h-4 w-4" />, accent: 'green' },
        { to: '/sales-rep-leaves', label: 'Sales Rep Leaves', icon: <MapPinIcon className="h-4 w-4" />, accent: 'green' },
        { to: '/overall-attendance', label: 'Visits Summary', icon: <MapPinIcon className="h-4 w-4" />, accent: 'blue' },
        { to: '/activity', label: 'Sales Rep Activity', icon: <MapPinIcon className="h-4 w-4" />, accent: 'blue' },
        { to: '/staff-location', label: 'Staff Location', icon: <MapPinIcon className="h-4 w-4" />, accent: 'pink' },
      ]
    },
    {
      title: 'Purchasing & Inventory',
      items: [
        { to: '/purchase-orders', label: 'Purchase Orders', icon: <ShoppingCartIcon className="h-4 w-4" />, accent: 'red' },
        { to: '/store-inventory', label: 'Store Inventory', icon: <PackageIcon className="h-4 w-4" />, accent: 'purple' },
        { to: '/products', label: 'Products', icon: <BoxIcon className="h-4 w-4" />, accent: 'red' },
        { to: '/raw-materials-inventory', label: 'Raw Materials Inventory', icon: <BoxIcon className="h-4 w-4" />, accent: 'yellow' },
        // { to: '/assets', label: 'Assets', icon: <BoxIcon className="h-4 w-4" />, accent: 'red' }
      ]
    },
    {
      title: 'Billing & Payments',
      items: [
        { to: '/invoice-list', label: 'Invoices', icon: <FileTextIcon className="h-4 w-4" />, accent: 'yellow' },
        // { to: '/create-credit-note', label: 'Create Credit Note', icon: <FileTextIcon className="h-4 w-4" />, accent: 'purple' },
        { to: '/credit-notes', label: 'Credit Notes', icon: <FileTextIcon className="h-4 w-4" />, accent: 'yellow', badge: newCreditNotesCount },
        { to: '/payables', label: 'Payables', icon: <DollarSignIcon className="h-4 w-4" />, accent: 'red' },
        { to: '/supplier-payments', label: 'Supplier Payments', icon: <ReceiptIcon className="h-4 w-4" />, accent: 'purple' },
        { to: '/receivables', label: 'Receivables', icon: <PiggyBankIcon className="h-4 w-4" />, accent: 'green' },
        { to: '/pending-payments', label: 'Pending Payments', icon: <ClockIcon className="h-4 w-4" />, accent: 'yellow', badge: pendingPaymentsCount },
        { to: '/payment-collections', label: 'Payment Collections', icon: <ReceiptIcon className="h-4 w-4" />, accent: 'green' },
      ]
    },
    {
      title: 'Payroll',
      items: [
        { to: '/payroll-management', label: 'Staff Payroll', icon: <UsersIcon className="h-4 w-4" />, accent: 'red' },
        { to: '/payroll-staff', label: 'Payroll Setup', icon: <UsersIcon className="h-4 w-4" />, accent: 'cyan' },
        { to: '/payroll-statutory', label: 'Statutory Deductions', icon: <SlidersIcon className="h-4 w-4" />, accent: 'purple' },
        { to: '/payroll-accounts', label: 'Payroll Accounts', icon: <FileTextIcon className="h-4 w-4" />, accent: 'yellow' },
        { to: '/sales-rep-payroll', label: 'Sales Rep Payroll', icon: <WalletIcon className="h-4 w-4" />, accent: 'green' },
      ]
    },
    {
      title: 'Accounting',
      items: [
        { to: '/add-expense', label: 'Add Expense', icon: <DollarSignIcon className="h-4 w-4" />, accent: 'red' },
        { to: '/expense-summary', label: 'Expenses', icon: <DollarSignIcon className="h-4 w-4" />, accent: 'red' },
        { to: '/cash-equivalents', label: 'Cash & Equivalents', icon: <PiggyBankIcon className="h-4 w-4" />, accent: 'cyan' },
        { to: '/petty-cash/balances', label: 'Staff Petty Cash', icon: <WalletIcon className="h-4 w-4" />, accent: 'green' },
      ]
    },
    {
      title: 'Reports & Tools',
      items: [
        { to: '/reports', label: 'Financial Reports', icon: <BarChart3Icon className="h-4 w-4" />, accent: 'green' },
        { to: '/reports/monthly-sales', label: 'Sales Report', icon: <BarChart3Icon className="h-4 w-4" />, accent: 'red' },
        { to: '/master-sales', label: 'Master Sales Report', icon: <BarChart3Icon className="h-4 w-4" />, accent: 'red' },
        { to: '/reports/client-sales', label: 'Client Sales Report', icon: <UsersIcon className="h-4 w-4" />, accent: 'purple' },
        { to: '/products-sale-report', label: 'Products Sale Report', icon: <BoxIcon className="h-4 w-4" />, accent: 'red' },
        { to: '/van-sales', label: 'Van Sales', icon: <BarChart3Icon className="h-4 w-4" />, accent: 'blue' },
        { to: '/instant-chat', label: 'Team Chat', icon: <MessageSquareIcon className="h-4 w-4" />, accent: 'blue', badge: hasNewChat ? 1 : 0 },
        { to: '/settings', label: 'Settings', icon: <SettingsIcon className="h-4 w-4" />, accent: 'gray' }
      ]
    }
  ];


  return (
    <div className="min-h-screen bg-[#f3f5fd]">
      <div className="w-full px-4 sm:px-6 lg:px-8 py-5">
        {/* Grouped quick links */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-5">
          {navSections.map((section, index) => (
            <div key={section.title} className={index > 0 ? 'mt-5 pt-5 border-t border-gray-200' : ''}>
              <h2 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-3">
                {section.title}
              </h2>
              <div className="flex flex-wrap gap-3.5">
                {section.items.map(item => (
                  <NavTile key={item.to + item.label} {...item} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default FinancialDashboardPage;
