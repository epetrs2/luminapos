
import React, { useState } from 'react';
import { LayoutDashboard, ShoppingCart, Package, DollarSign, PieChart, Store, Users, Truck, History, Settings, LogOut, Shield, Menu, X, ClipboardList, Cloud, CloudOff, RefreshCw, AlertCircle, Bluetooth, Lock, EyeOff } from 'lucide-react';
import { AppView } from '../types';
import { useStore } from './StoreContext';
import { isSupabaseConfigured } from '../services/supabaseClient';

interface SidebarProps {
  currentView: AppView;
  setView: (view: AppView) => void;
  privacyMode?: boolean;
  onTogglePrivacy?: () => void;
  onLockApp?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ currentView, setView, privacyMode, onTogglePrivacy, onLockApp }) => {
  const { products, settings, currentUser, logout, isSyncing, hasPendingChanges, pullFromCloud, syncFromSupabase, notify, btDevice, connectBtPrinter, disconnectBtPrinter } = useStore();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSbRefreshing, setIsSbRefreshing] = useState(false);
  const supabaseActive = isSupabaseConfigured() && Boolean(currentUser?.email);
  const cloudEnabled = supabaseActive || Boolean(settings.enableCloudSync);
  const busySyncing = isSyncing || isSbRefreshing;

  // IGNORE INACTIVE PRODUCTS IN LOW STOCK COUNT (including variants)
  const lowStockCount = products.filter(p => {
    if (p.isActive === false) return false;
    if (p.hasVariants && p.variants && p.variants.length > 0) {
      return p.variants.some(v => v.stock < 5);
    }
    return p.stock < 5;
  }).length;
  
  const role = currentUser?.role || 'CASHIER';
  const isAdmin = role === 'ADMIN';
  const isManager = role === 'MANAGER' || role === 'ADMIN';

  let menuItems = [
    { id: AppView.DASHBOARD, label: 'Dashboard', icon: LayoutDashboard, allowed: true },
    { id: AppView.POS, label: 'Punto de Venta', icon: ShoppingCart, allowed: true },
    { id: AppView.ORDERS, label: 'Pedidos / Prod.', icon: ClipboardList, allowed: true },
    { id: AppView.INVENTORY, label: 'Inventario', icon: Package, badge: lowStockCount > 0 ? lowStockCount : undefined, allowed: isManager },
    { id: AppView.HISTORY, label: 'Historial', icon: History, allowed: isManager },
    { id: AppView.CUSTOMERS, label: 'Clientes', icon: Users, allowed: true },
    { id: AppView.SUPPLIERS, label: 'Proveedores', icon: Truck, allowed: isManager },
    { id: AppView.CASH, label: 'Caja Chica', icon: DollarSign, allowed: true },
    { id: AppView.REPORTS, label: 'Reportes', icon: PieChart, allowed: isManager },
    { id: AppView.USERS, label: 'Usuarios', icon: Shield, allowed: isAdmin },
  ];

  const filteredMenu = menuItems.filter(item => item.allowed);

  const handleNavClick = (view: AppView) => {
    setView(view);
    setIsMobileMenuOpen(false);
  };

  const handleForceSync = async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (busySyncing) return;
      if (supabaseActive) {
          setIsSbRefreshing(true);
          try {
              await syncFromSupabase(false);
          } finally {
              setIsSbRefreshing(false);
          }
          return;
      }
      notify("Sincronizando", "Conectando con la nube...", "info");
      await pullFromCloud();
  };

  const handleQuickBluetooth = async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (btDevice) {
          if (confirm(`Impresora conectada: ${btDevice.name || 'Bluetooth'}.\n¿Deseas desconectarla?`)) {
              disconnectBtPrinter();
          }
      } else {
          await connectBtPrinter();
      }
  };

  return (
    <>
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-[#0E1F1A] border-b border-white/10 z-[60] flex items-center justify-between px-4 shadow-md">
         <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center overflow-hidden shrink-0">
                {settings.logo ? <img src={settings.logo} alt="Logo" className="w-full h-full object-contain rounded" /> : <Store className="w-5 h-5 text-white" />}
            </div>
            <span className="font-bold text-white truncate">{settings.name}</span>
         </div>
         <div className="flex items-center gap-1 shrink-0">
             <button
                 onClick={handleQuickBluetooth}
                 aria-label={btDevice ? `Impresora conectada: ${btDevice.name}` : 'Conectar Impresora Bluetooth'}
                 title={btDevice ? `Conectada: ${btDevice.name}` : 'Conectar Impresora Bluetooth'}
                 className={`p-2.5 rounded-lg active:scale-95 transition-transform ${btDevice ? 'text-emerald-400 bg-emerald-500/10' : 'text-slate-300 hover:text-white hover:bg-white/10'}`}
             >
                 <Bluetooth className="w-5 h-5" />
             </button>
             {cloudEnabled && (
                 <button onClick={handleForceSync} disabled={busySyncing} aria-label="Sincronizar con Supabase" className={`p-2.5 text-emerald-300 hover:text-white hover:bg-white/10 rounded-lg active:scale-95 transition-transform ${busySyncing ? 'opacity-50' : ''}`}>
                     <RefreshCw className={`w-5 h-5 ${busySyncing ? 'animate-spin' : ''}`} />
                 </button>
             )}
             {onLockApp && (
                 <button onClick={onLockApp} aria-label="Bloquear pantalla" title="Bloquear pantalla" className="p-2.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg active:scale-95 transition-transform">
                     <Lock className="w-5 h-5" />
                 </button>
             )}
             <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} aria-label="Menú" className="p-2.5 text-white hover:bg-white/10 rounded-lg active:scale-95 transition-transform">
                {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
             </button>
         </div>
      </div>

      {isMobileMenuOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 md:hidden backdrop-blur-sm" onClick={() => setIsMobileMenuOpen(false)} />
      )}

      <div className={`fixed top-0 left-0 h-screen bg-[#0E1F1A] text-white flex flex-col shadow-xl border-r border-white/10 z-50 transition-transform duration-300 ease-in-out w-72 md:w-64 ${isMobileMenuOpen ? 'translate-x-0 pt-16' : '-translate-x-full pt-0'} md:translate-x-0 md:pt-0`}>
        <div className="hidden md:flex p-6 items-center gap-3 border-b border-white/10">
            <div className="w-10 h-10 rounded-lg overflow-hidden bg-white/10 flex items-center justify-center shrink-0">
            {settings.logo ? <img src={settings.logo} alt="Logo" className="w-full h-full object-contain" /> : <Store className="w-6 h-6 text-white" />}
            </div>
            <div className="overflow-hidden flex-1">
            <h1 className="text-lg font-bold tracking-tight truncate">{settings.name || 'LuminaPOS'}</h1>
            <div className="flex items-center gap-1">
                {cloudEnabled ? (
                    busySyncing ? (
                        <div title="Sincronizando..." className="flex items-center gap-1 text-[10px] text-orange-400 font-bold uppercase animate-pulse">
                            <RefreshCw className="w-2.5 h-2.5 animate-spin" /> Sincronizando...
                        </div>
                    ) : (!supabaseActive && hasPendingChanges) ? (
                        <div title="Cambios sin guardar en la nube" className="flex items-center gap-1 text-[10px] text-yellow-400 font-bold uppercase">
                            <AlertCircle className="w-2.5 h-2.5" /> Sin Guardar
                        </div>
                    ) : (
                        <div title={supabaseActive ? "Conectado en tiempo real a Supabase" : "Todo sincronizado"} className="flex items-center gap-1 text-[10px] text-emerald-400 font-bold uppercase">
                            <Cloud className="w-2.5 h-2.5" /> {supabaseActive ? 'Supabase OK' : 'Nube OK'}
                        </div>
                    )
                ) : (
                    <div title="Sólo memoria local" className="flex items-center gap-1 text-[10px] text-slate-500 font-bold uppercase">
                        <CloudOff className="w-2.5 h-2.5" /> Local
                    </div>
                )}
                {cloudEnabled && (
                    <button 
                        onClick={handleForceSync} 
                        disabled={busySyncing}
                        className={`ml-auto p-2 bg-slate-800 hover:bg-slate-700 rounded-full transition-all active:scale-95 border border-slate-700 ${busySyncing ? 'cursor-not-allowed opacity-50' : 'hover:text-white text-indigo-400 hover:border-indigo-500'}`} 
                        title={supabaseActive ? "Actualizar desde Supabase" : "Forzar Sincronización"}
                    >
                        <RefreshCw className={`w-4 h-4 ${busySyncing ? 'animate-spin text-white' : ''}`} />
                    </button>
                )}
            </div>
            </div>
        </div>
        
        <nav className="flex-1 p-4 space-y-2 mt-2 overflow-y-auto custom-scrollbar">
            {filteredMenu.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
                <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-4 py-4 md:py-3 rounded-xl transition-all duration-200 group ${isActive ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/50 translate-x-1' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                <div className="flex items-center gap-3">
                    <Icon className={`w-6 h-6 md:w-5 md:h-5 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
                    <span className="font-medium text-base md:text-sm">{item.label}</span>
                </div>
                {item.badge !== undefined && (
                    <span className={`flex items-center justify-center min-w-[24px] h-6 md:min-w-[20px] md:h-5 px-1.5 rounded-full text-xs font-bold ${isActive ? 'bg-white text-indigo-600' : 'bg-red-500 text-white'}`}>{item.badge}</span>
                )}
                </button>
            );
            })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2 pb-20 md:pb-4">
            <button
                onClick={handleQuickBluetooth}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 border ${btDevice ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'}`}
                title={btDevice ? `Impresora conectada: ${btDevice.name}` : 'Conectar Impresora Bluetooth sin salir de tu pantalla'}
            >
                <div className="flex items-center gap-3 min-w-0">
                    <Bluetooth className={`w-5 h-5 shrink-0 ${btDevice ? 'text-emerald-400' : 'text-emerald-300'}`} />
                    <span className="font-medium text-sm truncate">{btDevice ? (btDevice.name || 'Impresora BT') : 'Conectar Impresora'}</span>
                </div>
                <span className={`w-2 h-2 rounded-full shrink-0 ${btDevice ? 'bg-emerald-400' : 'bg-slate-600'}`} />
            </button>
            {(onTogglePrivacy || onLockApp) && (
                <div className="grid grid-cols-2 gap-2">
                    {onTogglePrivacy && (
                        <button
                            onClick={onTogglePrivacy}
                            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all border ${privacyMode ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'}`}
                            title="Modo Privacidad (Ocultar Pantalla)"
                        >
                            <EyeOff className="w-3.5 h-3.5" /> Privacidad
                        </button>
                    )}
                    {onLockApp && (
                        <button
                            onClick={onLockApp}
                            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white transition-all"
                            title="Bloquear Pantalla"
                        >
                            <Lock className="w-3.5 h-3.5" /> Bloquear
                        </button>
                    )}
                </div>
            )}
            {isAdmin && (
                <button onClick={() => handleNavClick(AppView.SETTINGS)} className={`w-full flex items-center gap-3 px-4 py-4 md:py-3 rounded-xl transition-all duration-200 group ${currentView === AppView.SETTINGS ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/50' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
                <Settings className={`w-6 h-6 md:w-5 md:h-5 ${currentView === AppView.SETTINGS ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
                <span className="font-medium text-base md:text-sm">Configuración</span>
                </button>
            )}
            <button onClick={logout} className="w-full flex items-center gap-3 px-4 py-4 md:py-3 rounded-xl transition-all duration-200 text-red-400 hover:bg-red-900/20 hover:text-red-300">
                <LogOut className="w-6 h-6 md:w-5 md:h-5" />
                <span className="font-medium text-base md:text-sm">Cerrar Sesión</span>
            </button>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar for 1-Tap Field Delivery Workflow */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 dark:bg-[#111917]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-2 pt-1.5 pb-safe shadow-[0_-4px_20px_-4px_rgba(0,0,0,0.08)]">
        <div className="flex items-center justify-around">
          {[
            { id: AppView.POS, label: 'POS', icon: ShoppingCart },
            { id: AppView.ORDERS, label: 'Pedidos', icon: ClipboardList },
            isManager
              ? { id: AppView.HISTORY, label: 'Historial', icon: History }
              : { id: AppView.CASH, label: 'Caja', icon: DollarSign },
            { id: AppView.CUSTOMERS, label: 'Clientes', icon: Users },
          ].map(tab => {
            const TabIcon = tab.icon;
            const active = currentView === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleNavClick(tab.id)}
                className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl min-w-[60px] transition-colors ${active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`}
              >
                <div className={`p-1 rounded-lg transition-colors ${active ? 'bg-indigo-50 dark:bg-indigo-900/30' : ''}`}>
                  <TabIcon className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold mt-0.5 leading-none">{tab.label}</span>
              </button>
            );
          })}
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl min-w-[60px] transition-colors ${isMobileMenuOpen ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`}
          >
            <div className={`p-1 rounded-lg transition-colors ${isMobileMenuOpen ? 'bg-indigo-50 dark:bg-indigo-900/30' : ''}`}>
              <Menu className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold mt-0.5 leading-none">Más</span>
          </button>
        </div>
      </nav>
    </>
  );
};
