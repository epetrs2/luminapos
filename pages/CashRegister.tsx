import React, { useState, useMemo } from 'react';
import { useStore } from '../components/StoreContext';
import { ArrowUpCircle, ArrowDownCircle, Lock, PieChart as PieChartIcon, Trash2, Loader2, DollarSign, Activity, CheckCircle2, TrendingUp, Briefcase, User, Calculator, Save, KeyRound, Printer, RefreshCw, AlertTriangle, Tag, List, Repeat, CreditCard, Wallet } from 'lucide-react';
import { CashMovement, BudgetCategory, ZReportData } from '../types';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { printZCutTicket } from '../utils/printService';
import { computePhysicalCashBalance, roundCurrency, generateId } from '../utils/financeHelpers';

// Consistent colors for financial categories
const CAT_COLORS: Record<string, string> = {
    'SALES': '#10b981', // Emerald
    'OPERATIONAL': '#ef4444', // Red
    'EQUITY': '#3b82f6', // Blue
    'PROFIT': '#ec4899', // Pink
    'THIRD_PARTY': '#f97316', // Orange
    'LOAN': '#8b5cf6', // Violet
    'OTHER': '#64748b' // Slate
};

const CAT_LABELS: Record<string, string> = {
    'SALES': 'Ventas',
    'OPERATIONAL': 'Gastos Op.',
    'EQUITY': 'Aporte Dueño',
    'PROFIT': 'Retiro Ganancia',
    'THIRD_PARTY': 'Liq. Terceros',
    'LOAN': 'Reembolso/Préstamo',
    'OTHER': 'Otros'
};

export const CashRegister: React.FC = () => {
  const { cashMovements, addCashMovement, deleteCashMovement, settings, transactions, purchases, btDevice, sendBtData, currentUser, notify } = useStore();

  const formatSubCategory = (movement: CashMovement) => {
      if (!movement.subCategory) {
          return movement.category === 'OPERATIONAL' ? 'General' : '-';
      }
      const normalized = movement.subCategory.trim().toUpperCase();
      if (normalized === 'PURCHASE' || normalized === 'PURCHASES') return 'Compras';
      if (normalized === 'PURCHASE_REVERSAL') return 'Reversión Compra';
      if (normalized === 'RECONCILIATION') return 'Cuadre';
      if (normalized === 'DEBT_PAYMENT') return 'Abono';
      if (normalized === 'GENERAL') return 'General';
      return movement.subCategory;
  };

  const formatDescription = (movement: CashMovement) => {
      const legacyMatch = movement.description.match(/^Compra\s+#([0-9a-f-]+)(?:\s+a\s+(.+))?/i);
      if (legacyMatch) {
          const idPrefix = legacyMatch[1].toLowerCase();
          const linkedPurchase = purchases.find(p => p.id.toLowerCase().startsWith(idPrefix));
          if (linkedPurchase) {
              const itemPreview = linkedPurchase.items.slice(0, 2).map(i => `${i.quantity}x ${i.name}`).join(', ');
              const extraCount = linkedPurchase.items.length > 2 ? ` +${linkedPurchase.items.length - 2} más` : '';
              return `Compra a ${linkedPurchase.supplierName}${itemPreview ? ` — ${itemPreview}${extraCount}` : ''}`;
          }
          if (legacyMatch[2]) return `Compra a ${legacyMatch[2]}`;
          return 'Compra a Proveedor';
      }
      return movement.description;
  };
  const isManagerOrAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'MANAGER';
  const [reconcileModalOpen, setReconcileModalOpen] = useState(false);
  const [targetBankBalance, setTargetBankBalance] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [subCategory, setSubCategory] = useState(''); 
  const [type, setType] = useState<CashMovement['type']>('EXPENSE');
  const [category, setCategory] = useState<BudgetCategory>('OPERATIONAL'); 
  const [paymentChannel, setPaymentChannel] = useState<'CASH' | 'VIRTUAL'>('CASH');
  
  // Open Register State
  const [openRegisterModalOpen, setOpenRegisterModalOpen] = useState(false);
  const [initialFund, setInitialFund] = useState('');

  // Z-Cut State
  const [zCutModalOpen, setZCutModalOpen] = useState(false);
  const [declaredCash, setDeclaredCash] = useState('');
  const [savingZCut, setSavingZCut] = useState(false);

  // Delete Confirmation State
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Get unique used subcategories for suggestions
  const suggestedSubCategories = useMemo(() => {
      const unique = new Set<string>();
      cashMovements.forEach(m => {
          if (m.subCategory) unique.add(m.subCategory);
      });
      return Array.from(unique);
  }, [cashMovements]);

  // --- LOGIC TO FIND CURRENT SHIFT BALANCE ---
  // Memoize sorted movements to prevent re-sorting on every render and fix table order
  const sortedMovements = useMemo(() => {
      return [...cashMovements].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [cashMovements]);

  const { isOpen: isRegisterOpen, balance: cashBalance, sessionStartDate: shiftStartDate } = useMemo(
      () => computePhysicalCashBalance(cashMovements),
      [cashMovements]
  );

  const lastCloseIndex = sortedMovements.findIndex(m => m.type === 'CLOSE');
  const currentSessionMovements = useMemo(
      () => (lastCloseIndex === -1 ? sortedMovements : sortedMovements.slice(0, lastCloseIndex)),
      [sortedMovements, lastCloseIndex]
  );

  // Calculate Virtual Balance (Global) - VIRTUAL funds don't reset on "Close Register", they persist
  const virtualBalance = useMemo(() => roundCurrency(
    cashMovements
      .filter(m => m.channel === 'VIRTUAL')
      .reduce((acc, curr) => {
          if (curr.type === 'DEPOSIT') return acc + curr.amount;
          if (curr.type === 'EXPENSE' || curr.type === 'WITHDRAWAL') return acc - curr.amount;
          return acc;
      }, 0)
  ), [cashMovements]);

  // Filter movements for today (memoized so categoryData memoization actually works)
  const today = new Date().toDateString();
  const todaysMovements = useMemo(
      () => cashMovements.filter(m => new Date(m.date).toDateString() === today && !m.isZCut),
      [cashMovements, today]
  );

  // Totals for today (Cash Flow — exclude OPEN so it matches categoryData donut)
  const incomeToday = useMemo(
      () => roundCurrency(todaysMovements.filter(m => m.type === 'DEPOSIT').reduce((a, b) => a + b.amount, 0)),
      [todaysMovements]
  );
  const expenseToday = useMemo(
      () => roundCurrency(todaysMovements.filter(m => m.type === 'EXPENSE' || m.type === 'WITHDRAWAL').reduce((a, b) => a + b.amount, 0)),
      [todaysMovements]
  );
  
  const virtualExpenseToday = useMemo(
      () => roundCurrency(todaysMovements
        .filter(m => m.channel === 'VIRTUAL' && (m.type === 'EXPENSE' || m.type === 'WITHDRAWAL'))
        .reduce((a, b) => a + b.amount, 0)),
      [todaysMovements]
  );

  // --- DETAILED CHART DATA (By Category) ---
  const categoryData = useMemo(() => {
      const grouped: Record<string, number> = {};
      
      todaysMovements.forEach(m => {
          if (m.type === 'OPEN') return;
          const catKey = m.category || 'OTHER';
          grouped[catKey] = roundCurrency((grouped[catKey] || 0) + m.amount);
      });

      return Object.keys(grouped).map(key => ({
          name: CAT_LABELS[key] || key,
          value: grouped[key],
          color: CAT_COLORS[key] || '#94a3b8'
      }));
  }, [todaysMovements]);

  const handleTypeChange = (newType: CashMovement['type'], specificCategory?: BudgetCategory) => {
      setType(newType);
      setSubCategory('');
      if (specificCategory) {
          setCategory(specificCategory);
      } else {
          if (newType === 'EXPENSE') setCategory('OPERATIONAL');
          else if (newType === 'WITHDRAWAL') setCategory('PROFIT');
          else if (newType === 'DEPOSIT') setCategory('SALES');
          else setCategory('OTHER');
      }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = roundCurrency(parseFloat(amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        alert("Ingresa un monto válido mayor a 0.");
        return;
    }

    if (paymentChannel === 'CASH' && !isRegisterOpen) {
        alert("La caja física está cerrada. Abre caja primero o selecciona el canal Virtual/Banco.");
        return;
    }
    
    if (type === 'OPEN' && isRegisterOpen) {
        alert("La caja ya está abierta.");
        return;
    }

    addCashMovement({
      id: generateId(),
      type,
      amount: parsedAmount,
      description: description.trim() || 'Movimiento manual',
      date: new Date().toISOString(),
      category,
      subCategory: subCategory.trim() || undefined,
      channel: paymentChannel
    });
    setAmount('');
    setDescription('');
    setSubCategory('');
  };

  const handleOpenRegister = () => {
      const parsedFund = parseFloat(initialFund);
      const fund = Number.isFinite(parsedFund) && parsedFund >= 0 ? roundCurrency(parsedFund) : 0;
      addCashMovement({
          id: generateId(),
          type: 'OPEN',
          amount: fund,
          description: 'Apertura de Caja (Fondo Inicial)',
          date: new Date().toISOString(),
          category: 'OPERATIONAL',
          channel: 'CASH'
      });
      setOpenRegisterModalOpen(false);
      setInitialFund('');
  };

  const handlePerformZCut = () => {
      const systemExpected = roundCurrency(cashBalance);
      const parsedCounted = parseFloat(declaredCash);
      if (declaredCash !== '' && (!Number.isFinite(parsedCounted) || parsedCounted < 0)) {
          alert("El efectivo contado no puede ser negativo.");
          return;
      }
      const counted = Number.isFinite(parsedCounted) && parsedCounted >= 0 ? roundCurrency(parsedCounted) : 0;
      const diff = roundCurrency(counted - systemExpected);

      setSavingZCut(true);
      
      const lastOpen = currentSessionMovements.find(m => m.type === 'OPEN');
      const sessionStartDate = shiftStartDate || new Date(new Date().setHours(0,0,0,0));
      const sessionTx = transactions.filter(t =>
          new Date(t.date) >= sessionStartDate &&
          t.status !== 'cancelled' &&
          t.status !== 'returned'
      );

      const splitCashTotal = sessionTx.filter(t => t.paymentMethod === 'split').reduce((sum, t) => sum + (t.splitDetails?.cash || 0), 0);
      const splitOtherTotal = sessionTx.filter(t => t.paymentMethod === 'split').reduce((sum, t) => sum + (t.splitDetails?.other || 0), 0);
      
      const zData: ZReportData = {
          openingFund: roundCurrency(lastOpen?.amount || 0),
          grossSales: roundCurrency(sessionTx.reduce((sum, t) => sum + t.total, 0)),
          cashSales: roundCurrency(
              sessionTx.filter(t => t.paymentMethod === 'cash').reduce((sum, t) => sum + (t.amountPaid || 0), 0) +
              sessionTx.filter(t => t.paymentMethod === 'credit').reduce((sum, t) => sum + (t.amountPaid || 0), 0) +
              splitCashTotal
          ),
          cardSales: roundCurrency(
              sessionTx.filter(t => t.paymentMethod === 'card').reduce((sum, t) => sum + (t.amountPaid || 0), 0) +
              splitOtherTotal
          ),
          transferSales: roundCurrency(sessionTx.filter(t => t.paymentMethod === 'transfer').reduce((sum, t) => sum + (t.amountPaid || 0), 0)),
          creditSales: roundCurrency(sessionTx.filter(t => t.paymentMethod === 'credit').reduce((sum, t) => sum + Math.max(0, t.total - (t.amountPaid || 0)), 0)),
          expenses: roundCurrency(currentSessionMovements.filter(m => m.type === 'EXPENSE' && m.channel !== 'VIRTUAL').reduce((sum, m) => sum + m.amount, 0)),
          withdrawals: roundCurrency(currentSessionMovements.filter(m => m.type === 'WITHDRAWAL' && m.channel !== 'VIRTUAL').reduce((sum, m) => sum + m.amount, 0)),
          expectedCash: systemExpected,
          declaredCash: counted,
          difference: diff,
          timestamp: new Date().toISOString()
      };

      const zCutMovement: CashMovement = {
          id: generateId(),
          type: 'CLOSE',
          amount: 0, 
          description: `Cierre Z - Declarado: $${counted.toFixed(2)} | Dif: $${diff.toFixed(2)}`,
          date: new Date().toISOString(),
          category: 'OTHER',
          isZCut: true,
          zReportData: zData,
          channel: 'CASH'
      };

      addCashMovement(zCutMovement);

      setTimeout(() => {
          setSavingZCut(false);
          setZCutModalOpen(false);
          setDeclaredCash('');
          printZCutTicket(zCutMovement, settings, btDevice ? sendBtData : undefined);
      }, 600);
  };

  const confirmDelete = () => {
      if (deleteId) {
          deleteCashMovement(deleteId);
          setDeleteId(null);
      }
  };

  const reprintZReport = (movement: CashMovement) => {
      printZCutTicket(movement, settings, btDevice ? sendBtData : undefined);
  };

  // --- SELECTIVE CASH & BANK RESET / RECONCILIATION ---
  const handleResetPhysicalCashToZero = () => {
      if (!confirm('¿Cerrar y reiniciar la Caja Física a $0.00? Podrás volver a abrir caja limpia desde $0.00 enseguida.')) return;
      addCashMovement({
          id: generateId(),
          type: 'CLOSE',
          amount: Math.max(0, roundCurrency(cashBalance)),
          description: 'Reinicio / Cuadre de Caja Física a $0.00',
          date: new Date().toISOString(),
          category: 'OTHER',
          subCategory: 'RECONCILIATION',
          channel: 'CASH',
          isZCut: false,
      });
      notify('Caja Reiniciada', 'Caja física reiniciada a $0.00.', 'success');
      setReconcileModalOpen(false);
  };

  const handleSetBankBalance = (target: number) => {
      const cleanTarget = roundCurrency(Math.max(0, target));
      const diff = roundCurrency(cleanTarget - virtualBalance);
      if (Math.abs(diff) < 0.01) {
          notify('Sin cambios', `Banco / Virtual ya está en $${cleanTarget.toFixed(2)}.`, 'info');
          setReconcileModalOpen(false);
          return;
      }
      addCashMovement({
          id: generateId(),
          type: diff > 0 ? 'DEPOSIT' : 'WITHDRAWAL',
          amount: Math.abs(diff),
          description: cleanTarget === 0 ? 'Reinicio / Cuadre de Banco a $0.00' : `Cuadre manual de Banco a $${cleanTarget.toFixed(2)}`,
          date: new Date().toISOString(),
          category: 'OTHER',
          subCategory: 'RECONCILIATION',
          channel: 'VIRTUAL',
      });
      notify('Banco Cuadrado', `Saldo de Banco / Virtual fijado en $${cleanTarget.toFixed(2)}.`, 'success');
      setReconcileModalOpen(false);
  };

  const handleResetBothToZero = () => {
      if (!confirm('¿Reiniciar TANTO Caja Física COMO Banco / Virtual a $0.00 ahora mismo?')) return;
      if (isRegisterOpen || cashBalance !== 0) {
          addCashMovement({
              id: generateId(),
              type: 'CLOSE',
              amount: Math.max(0, roundCurrency(cashBalance)),
              description: 'Reinicio Global de Caja Física a $0.00',
              date: new Date().toISOString(),
              category: 'OTHER',
              subCategory: 'RECONCILIATION',
              channel: 'CASH',
          });
      }
      if (Math.abs(virtualBalance) >= 0.01) {
          addCashMovement({
              id: generateId(),
              type: virtualBalance > 0 ? 'WITHDRAWAL' : 'DEPOSIT',
              amount: Math.abs(virtualBalance),
              description: 'Reinicio Global de Banco a $0.00',
              date: new Date().toISOString(),
              category: 'OTHER',
              subCategory: 'RECONCILIATION',
              channel: 'VIRTUAL',
          });
      }
      notify('Cuadre Completo', 'Caja física y Banco reiniciados a $0.00.', 'success');
      setReconcileModalOpen(false);
  };

  return (
    <div className="p-4 md:p-8 pt-20 md:pt-8 md:pl-72 bg-slate-50 dark:bg-slate-950 min-h-screen transition-colors duration-200">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
            <div>
                <h2 className="text-2xl md:text-3xl font-bold text-slate-800 dark:text-white mb-2">Caja Chica</h2>
                <div className="flex items-center gap-2">
                    <p className="text-slate-500 dark:text-slate-400">Control financiero diario</p>
                    {isRegisterOpen ? (
                        <span className="bg-emerald-100 text-emerald-700 text-xs px-2 py-0.5 rounded-full font-bold">CAJA ABIERTA</span>
                    ) : (
                        <span className="bg-red-100 text-red-700 text-xs px-2 py-0.5 rounded-full font-bold">CAJA CERRADA</span>
                    )}
                </div>
            </div>
            
            <div className="flex flex-wrap gap-3">
                {isManagerOrAdmin && (
                    <button
                        onClick={() => { setTargetBankBalance(String(virtualBalance)); setReconcileModalOpen(true); }}
                        className="bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-4 py-3 rounded-xl font-bold text-sm flex items-center gap-2 transition-all active:scale-95"
                        title="Reiniciar o cuadrar Caja Física y Banco a $0.00"
                    >
                        <RefreshCw className="w-4 h-4" /> Cuadrar / Reiniciar
                    </button>
                )}
                {!isRegisterOpen && (
                    <button 
                        onClick={() => setOpenRegisterModalOpen(true)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-bold shadow-lg flex items-center gap-2 animate-[pulse_2s_infinite]"
                    >
                        <KeyRound className="w-5 h-5" /> Abrir Caja
                    </button>
                )}
                {isRegisterOpen && (
                    <button 
                        onClick={() => setZCutModalOpen(true)}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-indigo-200 dark:shadow-none flex items-center gap-2"
                    >
                        <Lock className="w-5 h-5" /> Realizar Cierre Z
                    </button>
                )}
            </div>
        </div>

        {/* Top Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <div className={`col-span-2 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden transition-colors ${isRegisterOpen ? 'bg-gradient-to-br from-indigo-600 to-violet-700' : 'bg-slate-700'}`}>
                <div className="absolute right-0 top-0 p-6 opacity-10">
                    <DollarSign className="w-24 h-24" />
                </div>
                <div className="relative z-10">
                    <p className="text-indigo-100 font-medium mb-1 flex items-center gap-2"><Lock className="w-4 h-4"/> Efectivo en Caja</p>
                    <h3 className="text-4xl font-bold tracking-tight">${cashBalance.toFixed(2)}</h3>
                    {!isRegisterOpen && <p className="text-xs text-orange-300 mt-1">Caja cerrada. Balance reiniciado.</p>}
                </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col justify-between relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-5"><CreditCard className="w-16 h-16 text-blue-500" /></div>
                <div>
                    <p className="text-slate-500 dark:text-slate-400 text-sm font-bold mb-1 flex items-center gap-2"><CreditCard className="w-4 h-4 text-blue-500"/> Banco / Virtual</p>
                    <h3 className="text-2xl font-bold text-slate-800 dark:text-white">${virtualBalance.toFixed(2)}</h3>
                </div>
                <p className="text-xs text-slate-400 mt-2">Saldo acumulado en cuentas digitales.</p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col justify-between">
                <div>
                    <p className="text-slate-500 dark:text-slate-400 text-sm font-medium mb-1">Flujo Hoy (Global)</p>
                    <div className="flex justify-between items-center mt-2">
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1"><ArrowUpCircle className="w-4 h-4"/> ${incomeToday.toFixed(0)}</span>
                        <span className="text-red-600 dark:text-red-400 font-bold flex items-center gap-1"><ArrowDownCircle className="w-4 h-4"/> ${expenseToday.toFixed(0)}</span>
                    </div>
                    {virtualExpenseToday > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                            <span className="text-[10px] text-blue-500 font-bold uppercase">Gastos Virtuales</span>
                            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">-${virtualExpenseToday.toFixed(0)}</span>
                        </div>
                    )}
                </div>
            </div>
        </div>

        {/* Improved Visualizations & Form Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 p-6 min-w-0 flex flex-col">
                 <h3 className="font-bold text-slate-800 dark:text-white mb-6 flex items-center gap-2">
                    <PieChartIcon className="w-5 h-5 text-indigo-500" />
                    Distribución de Movimientos (Hoy)
                 </h3>
                 <div className="flex-1 flex flex-col md:flex-row items-center gap-8 justify-center">
                     {categoryData.length > 0 ? (
                         <>
                            <div className="w-full md:w-1/2 h-64 relative">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie 
                                            data={categoryData} 
                                            cx="50%" 
                                            cy="50%" 
                                            innerRadius={60} 
                                            outerRadius={80} 
                                            paddingAngle={5} 
                                            dataKey="value" 
                                            stroke="none"
                                        >
                                            {categoryData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                                        </Pie>
                                        <RechartsTooltip formatter={(value: number) => `$${value.toFixed(2)}`} contentStyle={{borderRadius:'8px', border:'none'}} />
                                    </PieChart>
                                </ResponsiveContainer>
                                {/* Center Text */}
                                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                    <span className="text-xs text-slate-400 font-medium">Movimiento</span>
                                    <span className="text-lg font-bold text-slate-800 dark:text-white">${(incomeToday + expenseToday).toFixed(0)}</span>
                                </div>
                            </div>
                            
                            <div className="w-full md:w-1/2 grid grid-cols-1 gap-3">
                                {categoryData.map((cat, idx) => (
                                    <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700">
                                        <div className="flex items-center gap-3">
                                            <div className="w-3 h-3 rounded-full" style={{backgroundColor: cat.color}}></div>
                                            <span className="text-sm font-bold text-slate-700 dark:text-slate-300">{cat.name}</span>
                                        </div>
                                        <span className="text-sm font-bold dark:text-white">${cat.value.toFixed(2)}</span>
                                    </div>
                                ))}
                            </div>
                         </>
                     ) : (
                         <div className="text-center py-12 text-slate-400">
                             <PieChartIcon className="w-16 h-16 mx-auto mb-4 opacity-20" />
                             <p>Sin movimientos hoy.</p>
                         </div>
                     )}
                 </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-6 border border-slate-200 dark:border-slate-800">
                 <h3 className="font-bold text-slate-800 dark:text-white mb-4">Registrar Movimiento</h3>
                 {!isRegisterOpen && (
                     <div className="mb-4 p-3 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-lg text-sm text-orange-800 dark:text-orange-300 flex items-start gap-2">
                         <KeyRound className="w-4 h-4 mt-0.5 shrink-0" />
                         <p>La caja está cerrada. Debes hacer una "Apertura" primero.</p>
                     </div>
                 )}
                 <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-2">
                         {/* BASIC INCOME */}
                         <button type="button" onClick={() => handleTypeChange('DEPOSIT', 'SALES')} className={`py-2 rounded-lg text-xs font-bold border transition-all ${type === 'DEPOSIT' && category === 'SALES' ? 'bg-emerald-100 border-emerald-300 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>Ingreso Venta</button>
                         {/* BASIC EXPENSE */}
                         <button type="button" onClick={() => handleTypeChange('EXPENSE', 'OPERATIONAL')} className={`py-2 rounded-lg text-xs font-bold border transition-all ${type === 'EXPENSE' ? 'bg-red-100 border-red-300 text-red-800 dark:bg-red-900/40 dark:text-red-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>Gasto Op.</button>
                         {/* OWNER EQUITY (NEW) */}
                         <button type="button" onClick={() => handleTypeChange('DEPOSIT', 'EQUITY')} className={`py-2 rounded-lg text-xs font-bold border transition-all ${type === 'DEPOSIT' && category === 'EQUITY' ? 'bg-blue-100 border-blue-300 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>Aporte Dueño</button>
                         {/* PROFIT WITHDRAWAL */}
                         <button type="button" onClick={() => handleTypeChange('WITHDRAWAL', 'PROFIT')} className={`py-2 rounded-lg text-xs font-bold border transition-all ${type === 'WITHDRAWAL' && category === 'PROFIT' ? 'bg-pink-100 border-pink-300 text-pink-800 dark:bg-pink-900/40 dark:text-pink-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>Retiro Ganancia</button>
                         {/* NEW: INVESTMENT WITHDRAWAL */}
                         <button type="button" onClick={() => { handleTypeChange('WITHDRAWAL', 'OTHER'); setSubCategory('Retiro Inversión'); }} className={`py-2 rounded-lg text-xs font-bold border transition-all ${type === 'WITHDRAWAL' && category === 'OTHER' && subCategory === 'Retiro Inversión' ? 'bg-cyan-100 border-cyan-300 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>Retiro Inversión</button>
                         {/* REEMBOLSO */}
                         <button type="button" onClick={() => handleTypeChange('WITHDRAWAL', 'LOAN')} className={`py-2 rounded-lg text-xs font-bold border transition-all ${type === 'WITHDRAWAL' && category === 'LOAN' ? 'bg-violet-100 border-violet-300 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>Reembolso Dueño</button>
                         {/* THIRD PARTY PAYOUT */}
                         <button type="button" onClick={() => handleTypeChange('WITHDRAWAL', 'THIRD_PARTY')} className={`col-span-2 py-2 rounded-lg text-xs font-bold border transition-all ${type === 'WITHDRAWAL' && category === 'THIRD_PARTY' ? 'bg-orange-100 border-orange-300 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>Liq. Tercero</button>
                    </div>
                    
                    {/* CHANNEL SELECTOR */}
                    <div className="flex bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                        <button type="button" onClick={() => setPaymentChannel('CASH')} className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1 transition-all ${paymentChannel === 'CASH' ? 'bg-emerald-100 text-emerald-800' : 'text-slate-500'}`}>
                            <DollarSign className="w-3 h-3"/> Efectivo
                        </button>
                        <button type="button" onClick={() => setPaymentChannel('VIRTUAL')} className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1 transition-all ${paymentChannel === 'VIRTUAL' ? 'bg-blue-100 text-blue-800' : 'text-slate-500'}`}>
                            <CreditCard className="w-3 h-3"/> Virtual/Banco
                        </button>
                    </div>

                    <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                        <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="w-full pl-8 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold outline-none" disabled={!isRegisterOpen && paymentChannel === 'CASH'} />
                    </div>
                    
                    {/* Category Input (Autocomplete) */}
                    {(type === 'EXPENSE' || category === 'THIRD_PARTY' || category === 'LOAN') && (
                        <div className="relative">
                            <Tag className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                            <input 
                                list="categories-list"
                                type="text"
                                value={subCategory}
                                onChange={(e) => setSubCategory(e.target.value)}
                                placeholder={category === 'THIRD_PARTY' ? "Nombre del Proveedor / Dueño..." : category === 'LOAN' ? "Motivo del reembolso (Ej. Pago Luz)" : "Categoría (Luz, Renta, Limpieza...)"}
                                className="w-full pl-9 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm outline-none font-medium"
                                disabled={!isRegisterOpen && paymentChannel === 'CASH'}
                            />
                            <datalist id="categories-list">
                                {suggestedSubCategories.map((sc, idx) => (
                                    <option key={idx} value={sc} />
                                ))}
                            </datalist>
                        </div>
                    )}

                    <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descripción detallada..." className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm outline-none" disabled={!isRegisterOpen && paymentChannel === 'CASH'} />
                    
                    <button type="submit" className="w-full bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white font-bold py-3 rounded-xl shadow-lg disabled:opacity-50 disabled:cursor-not-allowed" disabled={!isRegisterOpen && paymentChannel === 'CASH'}>Guardar Movimiento</button>
                 </form>
            </div>
        </div>

        {/* History Table */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs uppercase font-semibold">
                <tr>
                  <th className="px-6 py-3 text-left">Fecha</th>
                  <th className="px-6 py-3 text-left">Tipo</th>
                  <th className="px-6 py-3 text-left">Origen</th>
                  <th className="px-6 py-3 text-left">Categoría</th>
                  <th className="px-6 py-3 text-left">Descripción</th>
                  <th className="px-6 py-3 text-right">Monto</th>
                  <th className="px-6 py-3 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sortedMovements.map((movement) => {
                    const isEquity = movement.category === 'EQUITY';
                    const isThirdParty = movement.category === 'THIRD_PARTY';
                    const isLoan = movement.category === 'LOAN';
                    const isExpense = movement.type === 'EXPENSE';
                    
                    return (
                      <tr key={movement.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 group">
                        <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">{new Date(movement.date).toLocaleDateString()} {new Date(movement.date).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${movement.isZCut ? 'bg-indigo-100 text-indigo-700' : movement.type === 'OPEN' ? 'bg-teal-100 text-teal-700' : movement.type === 'CLOSE' ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' : isExpense ? 'bg-red-100 text-red-700' : isLoan ? 'bg-violet-100 text-violet-700' : isThirdParty ? 'bg-orange-100 text-orange-700' : isEquity ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>
                            {movement.isZCut ? 'CORTE Z' : movement.type === 'OPEN' ? 'APERTURA' : movement.type === 'CLOSE' ? 'CUADRE' : isEquity ? 'APORTE' : isLoan ? 'REEMBOLSO' : isThirdParty ? 'LIQ. 3RO' : movement.type === 'DEPOSIT' ? 'INGRESO' : movement.type === 'WITHDRAWAL' ? 'RETIRO' : 'GASTO'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                            {movement.channel === 'VIRTUAL' ? (
                                <span className="flex items-center gap-1 text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100"><CreditCard className="w-3 h-3"/> Virtual</span>
                            ) : (
                                <span className="flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100"><DollarSign className="w-3 h-3"/> Caja</span>
                            )}
                        </td>
                        <td className="px-6 py-4 text-sm font-bold text-slate-500">
                            {formatSubCategory(movement) === 'Compras' ? (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                                    Compras
                                </span>
                            ) : (
                                formatSubCategory(movement)
                            )}
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-800 dark:text-slate-200 font-medium truncate max-w-[280px]" title={formatDescription(movement)}>
                            {formatDescription(movement)}
                        </td>
                        <td className={`px-6 py-4 text-right font-bold text-sm ${movement.isZCut ? 'text-indigo-600' : movement.type === 'CLOSE' ? 'text-slate-500' : (isExpense || movement.type === 'WITHDRAWAL' ? 'text-red-600' : 'text-emerald-600')}`}>
                            {movement.isZCut ? '---' : `$${movement.amount.toFixed(2)}`}
                        </td>
                        <td className="px-6 py-4 text-center">
                            {movement.isZCut ? (
                                <button onClick={() => reprintZReport(movement)} className="text-indigo-500 hover:text-indigo-700 transition-colors" title="Reimprimir Reporte"><Printer className="w-4 h-4" /></button>
                            ) : movement.type === 'OPEN' && isRegisterOpen && currentSessionMovements.some(m => m.id === movement.id) ? (
                                <span className="text-slate-300 dark:text-slate-600" title="No puedes eliminar la apertura de un turno activo"><Lock className="w-4 h-4 mx-auto" /></span>
                            ) : (
                                <button onClick={() => setDeleteId(movement.id)} className="text-slate-400 hover:text-red-600 transition-colors"><Trash2 className="w-4 h-4" /></button>
                            )}
                        </td>
                      </tr>
                    );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteId && (
          <div className="fixed inset-0 bg-black/60 z-[110] flex items-center justify-center backdrop-blur-sm p-4 animate-[fadeIn_0.2s]">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-sm w-full p-6 border border-slate-100 dark:border-slate-800">
                  <div className="text-center mb-6">
                      <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Trash2 className="w-8 h-8" />
                      </div>
                      <h3 className="text-xl font-bold text-slate-800 dark:text-white">¿Eliminar Movimiento?</h3>
                      <p className="text-sm text-slate-500 mt-2">
                          Esta acción eliminará únicamente este movimiento de caja. Para anular una venta y devolver inventario, hazlo desde <strong>Historial de Ventas</strong>.
                      </p>
                  </div>
                  <div className="flex gap-3">
                      <button onClick={() => setDeleteId(null)} className="flex-1 py-3 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-medium">Cancelar</button>
                      <button onClick={confirmDelete} className="flex-[2] py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-lg">Sí, Eliminar</button>
                  </div>
              </div>
          </div>
      )}

      {/* Open Register Modal */}
      {openRegisterModalOpen && (
          <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center backdrop-blur-sm p-4 animate-[fadeIn_0.2s]">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-sm w-full p-6 border border-slate-100 dark:border-slate-800">
                  <div className="text-center mb-6">
                      <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-4">
                          <KeyRound className="w-8 h-8" />
                      </div>
                      <h3 className="text-xl font-bold text-slate-800 dark:text-white">Apertura de Caja</h3>
                      <p className="text-sm text-slate-500">Inicia el turno ingresando el fondo inicial.</p>
                  </div>
                  
                  <div className="mb-6">
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Fondo / Base en Efectivo</label>
                      <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                          <input 
                            type="number" 
                            autoFocus
                            value={initialFund} 
                            onChange={(e) => setInitialFund(e.target.value)} 
                            className="w-full pl-8 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-lg font-bold outline-none focus:ring-2 focus:ring-emerald-500 dark:text-white"
                            placeholder="0.00"
                          />
                      </div>
                  </div>

                  <div className="flex gap-3">
                      <button onClick={() => setOpenRegisterModalOpen(false)} className="flex-1 py-3 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-medium">Cancelar</button>
                      <button 
                        onClick={handleOpenRegister}
                        className="flex-[2] py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-lg"
                      >
                          Iniciar Turno
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* Z-Cut Modal */}
      {zCutModalOpen && (
          <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center backdrop-blur-sm p-4 animate-[fadeIn_0.2s]">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-sm w-full p-6 border border-slate-100 dark:border-slate-800">
                  <div className="text-center mb-6">
                      <div className="w-16 h-16 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Lock className="w-8 h-8" />
                      </div>
                      <h3 className="text-xl font-bold text-slate-800 dark:text-white">Cierre de Caja (Corte Z)</h3>
                      <p className="text-sm text-slate-500">Genera reporte detallado y concilia el efectivo.</p>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-xl mb-6">
                      <div className="flex justify-between text-sm mb-2">
                          <span className="text-slate-500">Saldo Esperado (Físico):</span>
                          <span className="font-bold dark:text-white">${cashBalance.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Efectivo Declarado:</span>
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">${(parseFloat(declaredCash)||0).toFixed(2)}</span>
                      </div>
                      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between text-sm font-bold">
                          <span>Diferencia:</span>
                          <span className={`${((parseFloat(declaredCash)||0) - cashBalance) >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                              ${((parseFloat(declaredCash)||0) - cashBalance).toFixed(2)}
                          </span>
                      </div>
                  </div>

                  <div className="mb-6">
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Dinero en Caja (Contado)</label>
                      <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                          <input 
                            type="number" 
                            autoFocus
                            value={declaredCash} 
                            onChange={(e) => setDeclaredCash(e.target.value)} 
                            className="w-full pl-8 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-lg font-bold outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white"
                          />
                      </div>
                  </div>

                  <div className="flex gap-3">
                      <button onClick={() => setZCutModalOpen(false)} className="flex-1 py-3 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-medium">Cancelar</button>
                      <button 
                        onClick={handlePerformZCut}
                        disabled={!declaredCash || savingZCut}
                        className="flex-[2] py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-lg flex items-center justify-center gap-2"
                      >
                          {savingZCut ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                          {savingZCut ? 'Guardando...' : 'Finalizar Cierre'}
                      </button>
                  </div>
              </div>
          </div>
      )}
      {/* Reconcile / Reset Cash & Bank Modal */}
      {reconcileModalOpen && (
          <div className="fixed inset-0 bg-black/60 z-[120] flex items-center justify-center backdrop-blur-sm p-4 animate-[fadeIn_0.2s_ease-out]">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-100 dark:border-slate-800">
                  <div className="flex justify-between items-center mb-2">
                      <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                          <RefreshCw className="w-5 h-5 text-amber-500" /> Cuadrar / Reiniciar Saldos
                      </h3>
                      <button onClick={() => setReconcileModalOpen(false)} className="text-slate-400 hover:text-slate-600 text-sm font-bold">✕</button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                      Si no pudiste cerrar caja en días anteriores, reinicia aquí tu <strong>Caja Física</strong> y/o <strong>Banco</strong> a $0.00 (o al saldo real) para empezar limpio.
                  </p>

                  <div className="space-y-4">
                      {/* Physical Cash Reset */}
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                          <div>
                              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">1. Caja Física</p>
                              <p className="text-[11px] text-slate-500">Actual: <strong>${cashBalance.toFixed(2)}</strong></p>
                          </div>
                          <button onClick={handleResetPhysicalCashToZero} className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold">
                              Reiniciar a $0.00
                          </button>
                      </div>

                      {/* Bank / Virtual Set or Reset */}
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                          <div className="flex items-center justify-between">
                              <div>
                                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">2. Banco / Virtual</p>
                                  <p className="text-[11px] text-slate-500">Actual: <strong>${virtualBalance.toFixed(2)}</strong></p>
                              </div>
                              <button onClick={() => handleSetBankBalance(0)} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold">
                                  Poner en $0.00
                              </button>
                          </div>
                          <div className="flex gap-2">
                              <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={targetBankBalance}
                                  onChange={e => setTargetBankBalance(e.target.value)}
                                  placeholder="Saldo real en banco..."
                                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                              />
                              <button onClick={() => handleSetBankBalance(parseFloat(targetBankBalance) || 0)} className="px-3.5 py-2 bg-slate-800 dark:bg-slate-700 text-white rounded-lg text-xs font-bold hover:opacity-90">
                                  Fijar Banco
                              </button>
                          </div>
                      </div>

                      {/* Reset Both */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex gap-2">
                          <button onClick={() => setReconcileModalOpen(false)} className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold text-xs">
                              Cancelar
                          </button>
                          <button onClick={handleResetBothToZero} className="flex-[2] py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-xs shadow-lg">
                              Reiniciar Caja + Banco a $0.00
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
};
