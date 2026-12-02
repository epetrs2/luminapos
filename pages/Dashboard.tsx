import React, { useMemo, useState } from 'react';
import { useStore } from '../components/StoreContext';
import {
  DollarSign, ShoppingCart, Package, TrendingUp, TrendingDown,
  AlertTriangle, ArrowRight, Clock, Wallet, ClipboardList, Truck,
  CreditCard, Award, Calendar, CheckCircle2, Users, BarChart3, Plus
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import { computePhysicalCashBalance, roundCurrency } from '../utils/financeHelpers';

type ChartRange = 7 | 14 | 30;

export const Dashboard: React.FC<{ setView: (view: any) => void }> = ({ setView }) => {
  const {
    transactions,
    products,
    orders,
    customers,
    purchases,
    currentUser,
    cashMovements,
    settings
  } = useStore();

  const isDark = settings.theme === 'dark';
  const [chartRange, setChartRange] = useState<ChartRange>(7);

  // Greeting by time of day
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Buenos días';
    if (hour < 19) return 'Buenas tardes';
    return 'Buenas noches';
  }, []);

  // Active (non-cancelled, non-returned) transactions
  const activeTransactions = useMemo(
    () => transactions.filter(t => t.status !== 'cancelled' && t.status !== 'returned'),
    [transactions]
  );

  const now = new Date();
  const todayStr = now.toDateString();
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = yesterdayDate.toDateString();

  // Today vs Yesterday Sales
  const { todaysTransactions, todaysSales, yesterdaysSales, salesDeltaPct, avgTicketToday } = useMemo(() => {
    const todayTx = activeTransactions.filter(t => new Date(t.date).toDateString() === todayStr);
    const yestTx = activeTransactions.filter(t => new Date(t.date).toDateString() === yesterdayStr);
    const todayTotal = roundCurrency(todayTx.reduce((acc, t) => acc + t.total, 0));
    const yestTotal = roundCurrency(yestTx.reduce((acc, t) => acc + t.total, 0));
    const delta = yestTotal > 0 ? ((todayTotal - yestTotal) / yestTotal) * 100 : (todayTotal > 0 ? 100 : 0);
    const avg = todayTx.length > 0 ? roundCurrency(todayTotal / todayTx.length) : 0;
    return {
      todaysTransactions: todayTx,
      todaysSales: todayTotal,
      yesterdaysSales: yestTotal,
      salesDeltaPct: delta,
      avgTicketToday: avg
    };
  }, [activeTransactions, todayStr, yesterdayStr]);

  // Liquidity: Physical Cash + Bank/Virtual
  const { balance: currentBalance } = useMemo(
    () => computePhysicalCashBalance(cashMovements),
    [cashMovements]
  );

  const virtualBalance = useMemo(() => roundCurrency(
    cashMovements
      .filter(m => m.channel === 'VIRTUAL')
      .reduce((acc, curr) => {
        if (curr.type === 'DEPOSIT') return acc + curr.amount;
        if (curr.type === 'EXPENSE' || curr.type === 'WITHDRAWAL') return acc - curr.amount;
        return acc;
      }, 0)
  ), [cashMovements]);

  const totalLiquidity = roundCurrency(currentBalance + virtualBalance);

  // Active Orders
  const activeOrders = useMemo(() =>
    orders
      .filter(o => o.status !== 'COMPLETED')
      .sort((a, b) => {
        const da = a.deliveryDate ? new Date(a.deliveryDate).getTime() : new Date(a.date).getTime();
        const db = b.deliveryDate ? new Date(b.deliveryDate).getTime() : new Date(b.date).getTime();
        return da - db;
      }),
    [orders]
  );

  const readyOrdersCount = useMemo(
    () => activeOrders.filter(o => o.status === 'READY').length,
    [activeOrders]
  );

  // Low stock (Products & Supplies)
  const lowStockItems = useMemo(() => {
    return products
      .filter(p => p.isActive !== false)
      .filter(p => {
        if (p.hasVariants && p.variants && p.variants.length > 0) {
          return p.variants.some(v => v.stock < 5);
        }
        return p.stock < 5;
      })
      .sort((a, b) => a.stock - b.stock);
  }, [products]);

  const lowStockSuppliesCount = useMemo(
    () => lowStockItems.filter(p => p.type === 'SUPPLY').length,
    [lowStockItems]
  );

  // Chart Data (7 / 14 / 30 days: Sales vs Expenses)
  const { chartData, periodSales, periodExpenses } = useMemo(() => {
    const salesByDay = new Map<string, number>();
    const expensesByDay = new Map<string, number>();

    activeTransactions.forEach(t => {
      const key = new Date(t.date).toDateString();
      salesByDay.set(key, roundCurrency((salesByDay.get(key) || 0) + t.total));
    });

    cashMovements
      .filter(m => m.type === 'EXPENSE')
      .forEach(m => {
        const key = new Date(m.date).toDateString();
        expensesByDay.set(key, roundCurrency((expensesByDay.get(key) || 0) + m.amount));
      });

    let totalS = 0;
    let totalE = 0;

    const points = Array.from({ length: chartRange }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (chartRange - 1 - i));
      const key = d.toDateString();
      const s = salesByDay.get(key) || 0;
      const e = expensesByDay.get(key) || 0;
      totalS += s;
      totalE += e;
      return {
        name: chartRange <= 7
          ? d.toLocaleDateString('es-ES', { weekday: 'short' })
          : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }),
        sales: s,
        expenses: e
      };
    });

    return {
      chartData: points,
      periodSales: roundCurrency(totalS),
      periodExpenses: roundCurrency(totalE)
    };
  }, [activeTransactions, cashMovements, chartRange]);

  // Top 5 Products (Last 30 days)
  const topProducts = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const map = new Map<string, { name: string; qty: number; revenue: number }>();

    activeTransactions
      .filter(t => new Date(t.date) >= cutoff)
      .forEach(t => {
        t.items.forEach(item => {
          const existing = map.get(item.id) || { name: item.name, qty: 0, revenue: 0 };
          existing.qty += item.quantity;
          existing.revenue = roundCurrency(existing.revenue + item.price * item.quantity);
          map.set(item.id, existing);
        });
      });

    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [activeTransactions]);

  const maxTopRevenue = topProducts[0]?.revenue || 1;

  // Monthly Summary & Accounts Receivable (CxC)
  const monthlyStats = useMemo(() => {
    const month = now.getMonth();
    const year = now.getFullYear();

    const monthSales = roundCurrency(
      activeTransactions
        .filter(t => {
          const d = new Date(t.date);
          return d.getMonth() === month && d.getFullYear() === year;
        })
        .reduce((sum, t) => sum + t.total, 0)
    );

    const monthPurchases = roundCurrency(
      purchases
        .filter(p => {
          const d = new Date(p.date);
          return d.getMonth() === month && d.getFullYear() === year;
        })
        .reduce((sum, p) => sum + p.total, 0)
    );

    const debtors = customers.filter(c => (c.currentDebt || 0) > 0);
    const totalReceivable = roundCurrency(debtors.reduce((sum, c) => sum + (c.currentDebt || 0), 0));

    return {
      monthSales,
      monthPurchases,
      debtorsCount: debtors.length,
      totalReceivable
    };
  }, [activeTransactions, purchases, customers]);

  // Recent Transactions
  const recentTransactions = useMemo(
    () => [...activeTransactions]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 5),
    [activeTransactions]
  );

  const paymentMethodLabel = (method: string) => {
    if (method === 'cash') return 'Efectivo';
    if (method === 'card') return 'Tarjeta';
    if (method === 'transfer') return 'Transf.';
    if (method === 'credit') return 'Crédito';
    return 'Mixto';
  };

  return (
    <div className="p-4 md:p-8 pt-20 md:pt-8 pb-24 md:pb-10 md:pl-72 bg-slate-50 dark:bg-slate-950 min-h-screen transition-colors duration-200">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* HEADER + QUICK ACTIONS */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-1">
              <Clock className="w-3.5 h-3.5" />
              <span className="capitalize">
                {now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white tracking-tight">
              {greeting}, {currentUser?.fullName?.split(' ')[0] || 'Usuario'}
            </h1>
          </div>

          {/* 1-Click Quick Actions */}
          <div className="flex flex-wrap gap-2 w-full lg:w-auto">
            <button
              onClick={() => setView('POS')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-sm transition-all"
            >
              <ShoppingCart className="w-4 h-4" /> Nueva Venta
            </button>
            <button
              onClick={() => setView('ORDERS')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-xl font-bold text-xs transition-all"
            >
              <ClipboardList className="w-4 h-4 text-indigo-500" /> Pedidos
            </button>
            <button
              onClick={() => setView('SUPPLIERS')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-xl font-bold text-xs transition-all"
            >
              <Truck className="w-4 h-4 text-amber-500" /> Compras
            </button>
            <button
              onClick={() => setView('CASH')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-xl font-bold text-xs transition-all"
            >
              <Wallet className="w-4 h-4 text-emerald-500" /> Caja Chica
            </button>
          </div>
        </div>

        {/* TOP 4 KPI CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5 animate-[slideUp_0.35s_ease-out]">
          {/* 1. Ventas Hoy (Hero Card) */}
          <div className="bg-gradient-to-br from-indigo-600 to-emerald-800 rounded-3xl p-5 text-white shadow-xl shadow-indigo-900/15 dark:shadow-none relative overflow-hidden group">
            <div className="absolute -right-4 -top-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
              <DollarSign className="w-28 h-28" />
            </div>
            <div className="relative z-10 flex flex-col h-full">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-100">Ventas Hoy</span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold backdrop-blur-md ${salesDeltaPct >= 0 ? 'bg-emerald-400/20 text-emerald-100' : 'bg-red-400/25 text-red-100'}`}>
                  {salesDeltaPct >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {yesterdaysSales === 0 && todaysSales === 0 ? '0%' : `${salesDeltaPct >= 0 ? '+' : ''}${salesDeltaPct.toFixed(0)}%`}
                </span>
              </div>
              <h3 className="text-3xl font-black tracking-tight tabular-nums">${todaysSales.toFixed(2)}</h3>
              <div className="mt-4 pt-3 border-t border-white/15 flex items-center justify-between text-xs text-indigo-100">
                <span>{todaysTransactions.length} {todaysTransactions.length === 1 ? 'ticket' : 'tickets'}</span>
                <span>Prom: <strong>${avgTicketToday.toFixed(2)}</strong></span>
              </div>
            </div>
          </div>

          {/* 2. Liquidez (Caja + Banco) */}
          <div
            onClick={() => setView('CASH')}
            className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col cursor-pointer hover:-translate-y-0.5 hover:shadow-md hover:border-emerald-200 dark:hover:border-emerald-900/50 transition-all"
          >
            <div className="flex justify-between items-center mb-3">
              <div className="p-2.5 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl">
                <Wallet className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-bold text-slate-400 uppercase">Liquidez Total</span>
            </div>
            <h3 className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white tabular-nums">${totalLiquidity.toFixed(2)}</h3>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">Caja: ${currentBalance.toFixed(2)}</span>
              <span className="text-blue-600 dark:text-blue-400 font-bold">Banco: ${virtualBalance.toFixed(2)}</span>
            </div>
          </div>

          {/* 3. Pedidos Activos */}
          <div
            onClick={() => setView('ORDERS')}
            className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col cursor-pointer hover:-translate-y-0.5 hover:shadow-md hover:border-indigo-200 dark:hover:border-indigo-900/50 transition-all"
          >
            <div className="flex justify-between items-center mb-3">
              <div className="p-2.5 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-xl">
                <ClipboardList className="w-5 h-5" />
              </div>
              {readyOrdersCount > 0 ? (
                <span className="bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold px-2 py-0.5 rounded-full">
                  {readyOrdersCount} listos
                </span>
              ) : (
                <span className="text-[11px] font-bold text-slate-400 uppercase">Pedidos</span>
              )}
            </div>
            <h3 className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white tabular-nums">{activeOrders.length}</h3>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>En curso / pendientes</span>
              <ArrowRight className="w-4 h-4 text-indigo-500" />
            </div>
          </div>

          {/* 4. Alertas de Stock */}
          <div
            onClick={() => setView('INVENTORY')}
            className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col cursor-pointer hover:-translate-y-0.5 hover:shadow-md hover:border-orange-200 dark:hover:border-orange-900/50 transition-all"
          >
            <div className="flex justify-between items-center mb-3">
              <div className={`p-2.5 rounded-xl ${lowStockItems.length > 0 ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400' : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600'}`}>
                {lowStockItems.length > 0 ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
              </div>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${lowStockItems.length > 0 ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400' : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'}`}>
                {lowStockItems.length > 0 ? 'Stock Bajo' : 'Todo bien'}
              </span>
            </div>
            <h3 className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white tabular-nums">{lowStockItems.length}</h3>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>{lowStockItems.length - lowStockSuppliesCount} prod. · {lowStockSuppliesCount} insumos</span>
              <ArrowRight className="w-4 h-4 text-orange-500" />
            </div>
          </div>
        </div>

        {/* MAIN ROW: DUAL CHART + ACTIVE ORDERS */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Sales vs Expenses Chart */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 md:p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 min-w-0 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-indigo-500" /> Flujo: Ventas vs Gastos
                </h3>
                <div className="flex flex-wrap items-center gap-4 mt-1 text-xs">
                  <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0F6E56]"></span>
                    Ventas: <strong className="text-slate-800 dark:text-white">${periodSales.toFixed(2)}</strong>
                  </span>
                  <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-500"></span>
                    Gastos: <strong className="text-slate-800 dark:text-white">${periodExpenses.toFixed(2)}</strong>
                  </span>
                  <span className={`font-bold ${periodSales - periodExpenses >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                    Neto: {periodSales - periodExpenses >= 0 ? '+' : ''}${(periodSales - periodExpenses).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start sm:self-auto">
                {([7, 14, 30] as ChartRange[]).map(days => (
                  <button
                    key={days}
                    onClick={() => setChartRange(days)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${chartRange === days ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                  >
                    {days}D
                  </button>
                ))}
              </div>
            </div>

            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorSalesDash" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F6E56" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0F6E56" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorExpensesDash" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f97316" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} dy={8} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(val) => `$${val}`} width={54} />
                  <Tooltip
                    formatter={(value: any, name: any) => [
                      `$${Number(value || 0).toFixed(2)}`,
                      name === 'sales' ? 'Ventas' : 'Gastos'
                    ]}
                    contentStyle={{
                      borderRadius: '14px',
                      border: 'none',
                      backgroundColor: isDark ? '#0f172a' : '#ffffff',
                      color: isDark ? '#f8fafc' : '#0f172a',
                      boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.15)',
                      padding: '10px 14px'
                    }}
                  />
                  <Area type="monotone" dataKey="sales" stroke="#0F6E56" strokeWidth={2.5} fillOpacity={1} fill="url(#colorSalesDash)" />
                  <Area type="monotone" dataKey="expenses" stroke="#f97316" strokeWidth={2} fillOpacity={1} fill="url(#colorExpensesDash)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Active Orders Panel */}
          <div className="bg-white dark:bg-slate-900 p-5 md:p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <Calendar className="w-5 h-5 text-indigo-500" /> Próximos Pedidos
              </h3>
              <button
                onClick={() => setView('ORDERS')}
                className="text-xs text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50 dark:bg-indigo-900/30 px-2.5 py-1 rounded-lg hover:bg-indigo-100 transition-colors"
              >
                Ver todos
              </button>
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto custom-scrollbar">
              {activeOrders.length > 0 ? activeOrders.slice(0, 5).map(order => (
                <div
                  key={order.id}
                  onClick={() => setView('ORDERS')}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800 dark:text-white truncate">{order.customerName}</p>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                      <span>{order.items.length} {order.items.length === 1 ? 'item' : 'items'}</span>
                      {order.deliveryDate && (
                        <>
                          <span>·</span>
                          <span>Entrega {new Date(order.deliveryDate).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-black text-slate-800 dark:text-white">${order.total.toFixed(2)}</p>
                    <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mt-0.5 ${
                      order.status === 'READY'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                        : order.status === 'IN_PROGRESS'
                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                    }`}>
                      {order.status === 'READY' ? 'Listo' : order.status === 'IN_PROGRESS' ? 'En proceso' : 'Pendiente'}
                    </span>
                  </div>
                </div>
              )) : (
                <div className="flex-1 flex flex-col items-center justify-center py-10 text-slate-400 text-center">
                  <CheckCircle2 className="w-10 h-10 mb-2 opacity-25" />
                  <p className="text-sm font-medium">Sin pedidos pendientes</p>
                </div>
              )}
            </div>

            <button
              onClick={() => setView('ORDERS')}
              className="w-full mt-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" /> Gestionar Pedidos
            </button>
          </div>
        </div>

        {/* BOTTOM 3 OPERATIONAL WIDGETS */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 1. Recent Sales */}
          <div className="bg-white dark:bg-slate-900 p-5 md:p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-bold text-slate-800 dark:text-white">Ventas Recientes</h3>
              <button
                onClick={() => setView('HISTORY')}
                className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
              >
                Ver historial
              </button>
            </div>
            <div className="space-y-2.5 flex-1">
              {recentTransactions.length > 0 ? recentTransactions.map(t => (
                <div key={t.id} className="flex items-center justify-between p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center shrink-0">
                      <ShoppingCart className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 dark:text-white truncate">${t.total.toFixed(2)}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {paymentMethodLabel(t.paymentMethod)} · {new Date(t.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold shrink-0 ${
                    t.paymentStatus === 'paid'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                      : t.paymentStatus === 'partial'
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                      : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                  }`}>
                    {t.paymentStatus === 'paid' ? 'Pagado' : t.paymentStatus === 'partial' ? 'Parcial' : 'Pend.'}
                  </span>
                </div>
              )) : (
                <div className="text-center py-8 text-slate-400 text-sm">Sin ventas recientes</div>
              )}
            </div>
          </div>

          {/* 2. Top Products (30 days) */}
          <div className="bg-white dark:bg-slate-900 p-5 md:p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" /> Más Vendidos (30D)
              </h3>
              <button
                onClick={() => setView('REPORTS')}
                className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
              >
                Reportes
              </button>
            </div>
            <div className="space-y-3 flex-1">
              {topProducts.length > 0 ? topProducts.map((p, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200 truncate pr-2">{p.name}</span>
                    <span className="text-slate-500 dark:text-slate-400 shrink-0 font-semibold">
                      {p.qty} uds · <strong className="text-slate-800 dark:text-white">${p.revenue.toFixed(0)}</strong>
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full"
                      style={{ width: `${Math.max(8, (p.revenue / maxTopRevenue) * 100)}%` }}
                    />
                  </div>
                </div>
              )) : (
                <div className="text-center py-8 text-slate-400 text-sm">Aún sin datos de ventas</div>
              )}
            </div>
          </div>

          {/* 3. Stock Crítico & Resumen Mensual */}
          <div className="bg-white dark:bg-slate-900 p-5 md:p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col justify-between gap-4">
            <div>
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2">
                  <Package className="w-4 h-4 text-orange-500" /> Stock Crítico
                </h3>
                <button
                  onClick={() => setView('SUPPLIERS')}
                  className="text-xs text-orange-600 dark:text-orange-400 font-bold hover:underline"
                >
                  Reabastecer
                </button>
              </div>
              <div className="space-y-2">
                {lowStockItems.length > 0 ? lowStockItems.slice(0, 4).map(item => (
                  <div key={item.id} className="flex items-center justify-between text-xs p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${item.type === 'SUPPLY' ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'}`}>
                        {item.type === 'SUPPLY' ? 'INS' : 'PRD'}
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
                    </div>
                    <span className={`font-black shrink-0 ml-2 ${item.stock <= 0 ? 'text-red-600' : 'text-orange-600'}`}>
                      {item.stock} uds
                    </span>
                  </div>
                )) : (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium py-2">
                    Todos los productos e insumos tienen stock saludable.
                  </p>
                )}
              </div>
            </div>

            {/* Monthly Pulse + CxC */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2.5">
              <div
                onClick={() => setView('REPORTS')}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <p className="text-[10px] font-bold uppercase text-slate-400">Mes Actual</p>
                <p className="text-sm font-black text-slate-800 dark:text-white mt-0.5">${monthlyStats.monthSales.toFixed(0)}</p>
                <p className="text-[10px] text-slate-500">Compras: ${monthlyStats.monthPurchases.toFixed(0)}</p>
              </div>
              <div
                onClick={() => setView('CUSTOMERS')}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <p className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                  <Users className="w-3 h-3" /> Por Cobrar
                </p>
                <p className="text-sm font-black text-amber-600 dark:text-amber-400 mt-0.5">${monthlyStats.totalReceivable.toFixed(0)}</p>
                <p className="text-[10px] text-slate-500">{monthlyStats.debtorsCount} {monthlyStats.debtorsCount === 1 ? 'cliente' : 'clientes'}</p>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
