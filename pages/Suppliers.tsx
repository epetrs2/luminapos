
// ... existing imports
import React, { useState, useMemo } from 'react';
import { Plus, Minus, Edit2, Trash2, Search, Truck, Mail, Phone, Building, ShoppingCart, Archive, DollarSign, Calendar, X, Save, ArrowRight, Package, Check, AlertCircle, PackagePlus, History, Zap, Box, Tag, Receipt, List, ArrowDownAZ, ArrowUpNarrowWide, Filter, Clock, Activity, Eye, RotateCcw, CreditCard, Wallet, Ban, Layers } from 'lucide-react';
import { useStore } from '../components/StoreContext';
import { Supplier, Product, PurchaseItem, Purchase, ProductType } from '../types';

export const Suppliers: React.FC = () => {
  const { suppliers, addSupplier, updateSupplier, deleteSupplier, products, addProduct, categories, addPurchase, purchases, deletePurchase, notify } = useStore();
  
  // Tabs State
  const [activeTab, setActiveTab] = useState<'DIRECTORY' | 'PURCHASES'>('DIRECTORY');
  const [subTab, setSubTab] = useState<'LIST' | 'NEW'>('LIST'); 
  const [mobilePurchaseStep, setMobilePurchaseStep] = useState<'CATALOG' | 'TICKET'>('CATALOG');

  // ... (existing state for suppliers modal, search, filters) ...
  // Suppliers CRUD State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [formData, setFormData] = useState<Partial<Supplier>>({});
  const [searchTerm, setSearchTerm] = useState('');

  // Suppliers Filter & Sort State
  const [filterType, setFilterType] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [sortBy, setSortBy] = useState<'NAME' | 'VOLUME'>('NAME');

  // Purchase State
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [catalogTypeFilter, setCatalogTypeFilter] = useState<'ALL' | 'SUPPLY' | 'PRODUCT'>('ALL');
  const [purchaseCart, setPurchaseCart] = useState<PurchaseItem[]>([]);
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [purchaseShipping, setPurchaseShipping] = useState('');
  const [paymentChannel, setPaymentChannel] = useState<'CASH' | 'VIRTUAL' | 'NONE'>('CASH');
  const [variantPickerProduct, setVariantPickerProduct] = useState<Product | null>(null);

  // Purchase History Filter & Detail State
  const [historySearch, setHistorySearch] = useState('');
  const [historySupplierFilter, setHistorySupplierFilter] = useState('');
  const [selectedPurchaseDetail, setSelectedPurchaseDetail] = useState<Purchase | null>(null);

  // Quick Product Create State
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false);
  const [quickProduct, setQuickProduct] = useState({ name: '', price: '', cost: '', category: 'General', sku: '', type: 'SUPPLY' as ProductType });

  // ... (Supplier handlers: handleOpenModal, handleSave) ...
  const handleOpenModal = (supplier?: Supplier) => {
    if (supplier) {
      setEditingSupplier(supplier);
      setFormData(supplier);
    } else {
      setEditingSupplier(null);
      setFormData({ name: '', contactPerson: '', email: '', phone: '', address: '' });
    }
    setIsModalOpen(true);
  };

  const handleSave = () => {
    if (!formData.name) return;

    if (editingSupplier) {
      updateSupplier({ ...editingSupplier, ...formData } as Supplier);
    } else {
      addSupplier({ ...formData, id: crypto.randomUUID() } as Supplier);
    }
    setIsModalOpen(false);
  };

  // ... (Stats Calculation Memo) ...
  const supplierStats = useMemo(() => {
      const stats: Record<string, { totalSpent: number, count: number, lastDate: number }> = {};
      
      // Initialize
      suppliers.forEach(s => {
          stats[s.id] = { totalSpent: 0, count: 0, lastDate: 0 };
      });

      // Calculate from purchases
      purchases.forEach(p => {
          if (stats[p.supplierId]) {
              stats[p.supplierId].totalSpent += p.total;
              stats[p.supplierId].count += 1;
              const dateTs = new Date(p.date).getTime();
              if (dateTs > stats[p.supplierId].lastDate) {
                  stats[p.supplierId].lastDate = dateTs;
              }
          }
      });
      return stats;
  }, [suppliers, purchases]);

  // ... (Filtering & Sorting Memos) ...
  const filteredSuppliers = useMemo(() => {
      let result = suppliers.filter(s => 
        s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        s.contactPerson?.toLowerCase().includes(searchTerm.toLowerCase())
      );

      // Filter
      if (filterType === 'ACTIVE') {
          result = result.filter(s => supplierStats[s.id]?.count > 0);
      } else if (filterType === 'INACTIVE') {
          result = result.filter(s => supplierStats[s.id]?.count === 0);
      }

      // Sort
      result.sort((a, b) => {
          if (sortBy === 'VOLUME') {
              return (supplierStats[b.id]?.totalSpent || 0) - (supplierStats[a.id]?.totalSpent || 0);
          }
          return a.name.localeCompare(b.name);
      });

      return result;
  }, [suppliers, searchTerm, filterType, sortBy, supplierStats]);

  const counts = useMemo(() => {
      const activeCount = suppliers.filter(s => supplierStats[s.id]?.count > 0).length;
      return {
          all: suppliers.length,
          active: activeCount,
          inactive: suppliers.length - activeCount
      };
  }, [suppliers, supplierStats]);

  // Purchase Catalog Filtering (Visual Grid + Search)
  const catalogItems = useMemo(() => {
      const q = productSearch.trim().toLowerCase();
      return products
          .filter(p => p.isActive !== false)
          .filter(p => {
              if (catalogTypeFilter === 'SUPPLY') return p.type === 'SUPPLY';
              if (catalogTypeFilter === 'PRODUCT') return p.type !== 'SUPPLY';
              return true;
          })
          .filter(p => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q))
          .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, productSearch, catalogTypeFilter]);

  const catalogCounts = useMemo(() => {
      const active = products.filter(p => p.isActive !== false);
      const supplies = active.filter(p => p.type === 'SUPPLY').length;
      return { all: active.length, supplies, products: active.length - supplies };
  }, [products]);

  const getCartQtyForProduct = (productId: string) => {
      return purchaseCart.filter(i => i.productId === productId).reduce((sum, i) => sum + i.quantity, 0);
  };

  const addToPurchaseCart = (product: Product, variantId?: string) => {
      setPurchaseCart(prev => {
          const existing = prev.find(i => i.productId === product.id && i.variantId === variantId);
          if (existing) {
              return prev.map(i => i.productId === product.id && i.variantId === variantId 
                  ? { ...i, quantity: i.quantity + 1, total: (i.quantity + 1) * i.unitCost } 
                  : i
              );
          }
          const variant = variantId ? product.variants?.find(v => v.id === variantId) : null;
          const initialCost = variant ? (product.cost || variant.price) : (product.cost ?? product.price ?? 0);
          return [...prev, {
              productId: product.id,
              variantId,
              variantName: variant?.name,
              name: product.name,
              quantity: 1,
              unitCost: initialCost,
              total: initialCost,
              type: product.type
          }];
      });
  };

  const handleSelectCatalogProduct = (product: Product) => {
      if (product.hasVariants && product.variants && product.variants.length > 0) {
          setVariantPickerProduct(product);
      } else {
          addToPurchaseCart(product);
      }
  };

  const updateCartItem = (index: number, field: 'quantity' | 'unitCost', value: number) => {
      setPurchaseCart(prev => prev.map((item, idx) => {
          if (idx !== index) return item;
          const safeValue = Math.max(0, value);
          const updated = { ...item, [field]: safeValue };
          updated.total = updated.quantity * updated.unitCost;
          return updated;
      }));
  };

  const removeCartItem = (index: number) => {
      setPurchaseCart(prev => prev.filter((_, idx) => idx !== index));
  };

  const subtotal = purchaseCart.reduce((sum, item) => sum + item.total, 0);
  const shippingCost = parseFloat(purchaseShipping) || 0;
  const purchaseTotal = subtotal + shippingCost;

  const handleConfirmPurchase = () => {
      if (!selectedSupplierId) {
          notify('Proveedor requerido', 'Selecciona un proveedor antes de confirmar la compra.', 'warning');
          return;
      }
      if (purchaseCart.length === 0) {
          notify('Carrito vacío', 'Agrega al menos un insumo o producto a la compra.', 'warning');
          return;
      }
      if (purchaseCart.some(i => i.quantity <= 0)) {
          notify('Cantidad inválida', 'Todos los artículos deben tener cantidad mayor a 0.', 'warning');
          return;
      }

      const supplier = suppliers.find(s => s.id === selectedSupplierId);
      
      const newPurchase: Purchase = {
          id: crypto.randomUUID(),
          supplierId: selectedSupplierId,
          supplierName: supplier?.name || 'Desconocido',
          date: new Date().toISOString(),
          items: purchaseCart,
          shippingCost: shippingCost,
          total: purchaseTotal,
          status: 'COMPLETED',
          notes: purchaseNotes.trim() || undefined,
          paymentChannel
      };

      addPurchase(newPurchase, paymentChannel === 'VIRTUAL' ? 'VIRTUAL' : 'CASH');
      
      // Reset Form
      setPurchaseCart([]);
      setPurchaseNotes('');
      setPurchaseShipping('');
      setProductSearch('');
      setPaymentChannel('CASH');
      setSubTab('LIST');
      setMobilePurchaseStep('CATALOG');
  };

  const handleRepeatPurchase = (purchase: Purchase) => {
      setSelectedSupplierId(purchase.supplierId);
      setPurchaseCart(purchase.items.map(item => ({ ...item })));
      setPurchaseShipping(purchase.shippingCost ? String(purchase.shippingCost) : '');
      setPurchaseNotes(purchase.notes || '');
      setPaymentChannel(purchase.paymentChannel || 'CASH');
      setSelectedPurchaseDetail(null);
      setSubTab('NEW');
      setMobilePurchaseStep('TICKET');
      notify('Compra cargada', 'Puedes ajustar cantidades o costos antes de confirmar.', 'info');
  };

  const handleDeletePurchase = (id: string) => {
      if (window.confirm("¿Seguro que deseas eliminar esta compra? Se revertirá el stock agregado y se eliminará el movimiento asociado en caja.")) {
          deletePurchase(id);
          if (selectedPurchaseDetail?.id === id) setSelectedPurchaseDetail(null);
      }
  };

  // Quick Create Logic
  const initiateQuickCreate = () => {
      setQuickProduct({
          name: productSearch,
          price: '',
          cost: '',
          category: categories[0] || 'General',
          sku: `INS-${Date.now().toString().slice(-4)}`,
          type: catalogTypeFilter === 'PRODUCT' ? 'PRODUCT' : 'SUPPLY'
      });
      setIsQuickCreateOpen(true);
  };

  const saveQuickProduct = () => {
      if (!quickProduct.name.trim()) {
          notify('Nombre requerido', 'Ingresa el nombre del insumo o producto.', 'warning');
          return;
      }
      
      const newProd: Product = {
          id: crypto.randomUUID(),
          name: quickProduct.name.trim(),
          price: quickProduct.type === 'SUPPLY' ? 0 : (parseFloat(quickProduct.price) || 0),
          cost: parseFloat(quickProduct.cost) || 0,
          stock: 0,
          category: quickProduct.category,
          sku: quickProduct.sku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
          taxRate: 0,
          hasVariants: false,
          type: quickProduct.type,
          unit: 'PIECE',
          isActive: true
      };

      addProduct(newProd);
      addToPurchaseCart(newProd);
      setIsQuickCreateOpen(false);
      setProductSearch('');
  };

  const sortedPurchases = useMemo(() => {
      const q = historySearch.trim().toLowerCase();
      return [...purchases]
          .filter(p => !historySupplierFilter || p.supplierId === historySupplierFilter)
          .filter(p => !q ||
              p.supplierName.toLowerCase().includes(q) ||
              (p.notes || '').toLowerCase().includes(q) ||
              p.items.some(i => i.name.toLowerCase().includes(q))
          )
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [purchases, historySearch, historySupplierFilter]);

  const purchaseKPIs = useMemo(() => {
      const now = new Date();
      const thisMonthTotal = purchases
          .filter(p => {
              const d = new Date(p.date);
              return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
          })
          .reduce((sum, p) => sum + p.total, 0);
      const totalSpent = purchases.reduce((sum, p) => sum + p.total, 0);
      const avgTicket = purchases.length > 0 ? totalSpent / purchases.length : 0;

      const bySupplier: Record<string, { name: string; total: number }> = {};
      purchases.forEach(p => {
          if (!bySupplier[p.supplierId]) bySupplier[p.supplierId] = { name: p.supplierName, total: 0 };
          bySupplier[p.supplierId].total += p.total;
      });
      const topSupplier = Object.values(bySupplier).sort((a, b) => b.total - a.total)[0] || null;

      return { thisMonthTotal, totalSpent, count: purchases.length, avgTicket, topSupplier };
  }, [purchases]);

  return (
    <div className="p-4 md:p-8 pt-20 md:pt-8 md:pl-72 bg-slate-50 dark:bg-slate-950 min-h-screen transition-colors duration-200">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div>
            <h2 className="text-3xl font-bold text-slate-800 dark:text-white">Proveedores y Compras</h2>
            <p className="text-slate-500 dark:text-slate-400 mt-1">Gestión de relaciones comerciales y abastecimiento.</p>
          </div>
          
          {/* Main Tabs */}
          <div className="flex bg-white dark:bg-slate-900 rounded-xl p-1 shadow-sm border border-slate-200 dark:border-slate-800 w-full md:w-auto overflow-x-auto">
             <button 
                onClick={() => setActiveTab('DIRECTORY')}
                className={`flex-1 flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'DIRECTORY' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
             >
                <Truck className="w-4 h-4" /> Directorio
             </button>
             <button 
                onClick={() => setActiveTab('PURCHASES')}
                className={`flex-1 flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'PURCHASES' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
             >
                <ShoppingCart className="w-4 h-4" /> Compras
             </button>
          </div>
        </div>

        {/* --- DIRECTORY TAB (Content remains the same) --- */}
        {activeTab === 'DIRECTORY' && (
            // ... directory content (same as before) ...
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden animate-[fadeIn_0.3s_ease-out] flex flex-col">
                {/* ... filters and table ... */}
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row gap-4 justify-between items-center bg-slate-50/50 dark:bg-slate-800/20">
                    {/* Filters */}
                    <div className="flex p-1 bg-slate-200 dark:bg-slate-800 rounded-xl overflow-x-auto w-full lg:w-auto custom-scrollbar">
                        <button onClick={() => setFilterType('ALL')} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${filterType === 'ALL' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                            Todos <span className="bg-slate-100 dark:bg-slate-900 px-1.5 py-0.5 rounded-md text-[10px]">{counts.all}</span>
                        </button>
                        <button onClick={() => setFilterType('ACTIVE')} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${filterType === 'ACTIVE' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                            <Activity className="w-3 h-3"/> Con Movimientos <span className="bg-slate-100 dark:bg-slate-900 px-1.5 py-0.5 rounded-md text-[10px]">{counts.active}</span>
                        </button>
                        <button onClick={() => setFilterType('INACTIVE')} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${filterType === 'INACTIVE' ? 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                            <Box className="w-3 h-3"/> Sin Movimientos <span className="bg-slate-100 dark:bg-slate-900 px-1.5 py-0.5 rounded-md text-[10px]">{counts.inactive}</span>
                        </button>
                    </div>

                    <div className="flex gap-3 w-full lg:w-auto">
                        <div className="relative flex-1 lg:w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                            <input
                                type="text"
                                placeholder="Buscar proveedor..."
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none text-sm transition-all"
                            />
                        </div>
                        <button
                            onClick={() => setSortBy(prev => prev === 'NAME' ? 'VOLUME' : 'NAME')}
                            className="flex items-center justify-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                            title={sortBy === 'NAME' ? 'Ordenar por Volumen de Compra' : 'Ordenar Alfabéticamente'}
                        >
                            {sortBy === 'NAME' ? <ArrowDownAZ className="w-4 h-4"/> : <ArrowUpNarrowWide className="w-4 h-4 text-emerald-500"/>}
                            <span className="hidden md:inline">{sortBy === 'NAME' ? 'Alfabético' : 'Mayor Compra'}</span>
                        </button>
                        <button
                            onClick={() => handleOpenModal()}
                            className="flex items-center justify-center bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl transition-all shadow-md active:scale-95"
                        >
                            <Plus className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredSuppliers.map(supplier => {
                        const stats = supplierStats[supplier.id] || { totalSpent: 0, count: 0 };
                        return (
                            <div key={supplier.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                <div className="flex justify-between items-start mb-2">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                                            <Building className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-slate-800 dark:text-white">{supplier.name}</h3>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">{supplier.contactPerson}</p>
                                        </div>
                                    </div>
                                    {stats.totalSpent > 0 && (
                                        <div className="text-right">
                                            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">${stats.totalSpent.toLocaleString()}</p>
                                            <p className="text-[10px] text-slate-400">{stats.count} compras</p>
                                        </div>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 gap-1 text-sm text-slate-600 dark:text-slate-300 mb-3 pl-[52px]">
                                    {supplier.phone && <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5"/> {supplier.phone}</div>}
                                    {supplier.email && <div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5"/> {supplier.email}</div>}
                                </div>
                                <div className="flex justify-end gap-2 pl-[52px]">
                                    <button onClick={() => handleOpenModal(supplier)} className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg"><Edit2 className="w-4 h-4"/></button>
                                    <button onClick={() => deleteSupplier(supplier.id)} className="p-2 bg-slate-100 dark:bg-slate-800 text-red-500 rounded-lg"><Trash2 className="w-4 h-4"/></button>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-sm uppercase font-semibold">
                            <tr>
                            <th className="px-6 py-4 text-left">Empresa</th>
                            <th className="px-6 py-4 text-left">Contacto</th>
                            <th className="px-6 py-4 text-left">Detalles</th>
                            <th className="px-6 py-4 text-right">Volumen Compras</th>
                            <th className="px-6 py-4 text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredSuppliers.map(supplier => {
                                const stats = supplierStats[supplier.id] || { totalSpent: 0, count: 0 };
                                return (
                                    <tr key={supplier.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group">
                                        <td className="px-6 py-4 font-medium text-slate-800 dark:text-slate-200">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                                                    <Building className="w-4 h-4" />
                                                </div>
                                                {supplier.name}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                                            {supplier.contactPerson || 'N/A'}
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex flex-col gap-1 text-sm">
                                                {supplier.email && (
                                                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                                                        <Mail className="w-3 h-3" /> {supplier.email}
                                                    </div>
                                                )}
                                                {supplier.phone && (
                                                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                                                        <Phone className="w-3 h-3" /> {supplier.phone}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            {stats.count > 0 ? (
                                                <div>
                                                    <span className="font-bold text-slate-800 dark:text-white">${stats.totalSpent.toLocaleString()}</span>
                                                    <p className="text-xs text-slate-400">{stats.count} compras</p>
                                                </div>
                                            ) : (
                                                <span className="text-xs text-slate-400 italic">Sin actividad</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                        <div className="flex justify-end gap-2">
                                            <button onClick={() => handleOpenModal(supplier)} className="p-2 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg transition-colors">
                                            <Edit2 className="w-4 h-4" />
                                            </button>
                                            <button onClick={() => deleteSupplier(supplier.id)} className="p-2 hover:bg-red-50 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg transition-colors">
                                            <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        )}

        {/* --- PURCHASES TAB --- */}
        {activeTab === 'PURCHASES' && (
            <div className="space-y-6 animate-[fadeIn_0.3s_ease-out]">
                {/* Sub-Nav */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex bg-slate-200 dark:bg-slate-800 p-1 rounded-xl w-full sm:w-fit">
                        <button 
                            onClick={() => setSubTab('LIST')}
                            className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg text-sm font-bold transition-all ${subTab === 'LIST' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                        >
                            <History className="w-4 h-4" /> Historial ({purchases.length})
                        </button>
                        <button 
                            onClick={() => setSubTab('NEW')}
                            className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg text-sm font-bold transition-all ${subTab === 'NEW' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                        >
                            <Plus className="w-4 h-4" /> Nueva Compra
                        </button>
                    </div>
                </div>

                {subTab === 'LIST' && (
                    <div className="space-y-5">
                        {/* KPI Summary Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm">
                                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Comprado Este Mes</p>
                                <p className="text-2xl font-black text-slate-800 dark:text-white">${purchaseKPIs.thisMonthTotal.toFixed(2)}</p>
                                <p className="text-xs text-slate-500 mt-1">Histórico total: ${purchaseKPIs.totalSpent.toFixed(2)}</p>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm">
                                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Compras Registradas</p>
                                <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400">{purchaseKPIs.count}</p>
                                <p className="text-xs text-slate-500 mt-1">Ticket promedio: ${purchaseKPIs.avgTicket.toFixed(2)}</p>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm">
                                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Proveedor Principal</p>
                                <p className="text-lg font-black text-slate-800 dark:text-white truncate">
                                    {purchaseKPIs.topSupplier ? purchaseKPIs.topSupplier.name : 'Sin registros'}
                                </p>
                                <p className="text-xs text-slate-500 mt-1">
                                    {purchaseKPIs.topSupplier ? `$${purchaseKPIs.topSupplier.total.toFixed(2)} acumulado` : 'Registra tu primera compra'}
                                </p>
                            </div>
                        </div>

                        {/* History Search & Filter Bar */}
                        <div className="flex flex-col sm:flex-row gap-3">
                            <div className="relative flex-1">
                                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                                <input
                                    type="text"
                                    placeholder="Buscar por proveedor, insumo, producto o nota..."
                                    value={historySearch}
                                    onChange={(e) => setHistorySearch(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <select
                                value={historySupplierFilter}
                                onChange={(e) => setHistorySupplierFilter(e.target.value)}
                                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="">Todos los proveedores</option>
                                {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </select>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden">
                            {sortedPurchases.length === 0 ? (
                                <div className="p-12 text-center">
                                    <ShoppingCart className="w-14 h-14 mx-auto text-slate-300 dark:text-slate-700 mb-3" />
                                    <p className="font-bold text-slate-700 dark:text-slate-300 mb-1">
                                        {purchases.length === 0 ? 'Aún no hay compras registradas' : 'No se encontraron compras con ese filtro'}
                                    </p>
                                    <p className="text-sm text-slate-500 mb-5">
                                        {purchases.length === 0 ? 'Registra compras de insumos o productos para actualizar stock y gastos automáticamente.' : 'Prueba limpiando los filtros de búsqueda.'}
                                    </p>
                                    {purchases.length === 0 && (
                                        <button
                                            onClick={() => setSubTab('NEW')}
                                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-md"
                                        >
                                            <Plus className="w-4 h-4" /> Registrar Primera Compra
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <>
                                    {/* Mobile Cards for Purchases */}
                                    <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                                        {sortedPurchases.map(purchase => (
                                            <div key={purchase.id} onClick={() => setSelectedPurchaseDetail(purchase)} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer">
                                                <div className="flex justify-between items-start mb-2">
                                                    <div>
                                                        <p className="font-bold text-slate-800 dark:text-white">{purchase.supplierName}</p>
                                                        <p className="text-xs text-slate-500">{new Date(purchase.date).toLocaleDateString()} - {new Date(purchase.date).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</p>
                                                    </div>
                                                    <div className="text-right">
                                                        <span className="font-black text-slate-800 dark:text-white block">${purchase.total.toFixed(2)}</span>
                                                        <button onClick={(e) => { e.stopPropagation(); handleDeletePurchase(purchase.id); }} className="text-red-400 hover:text-red-600 p-1"><Trash2 className="w-4 h-4" /></button>
                                                    </div>
                                                </div>
                                                <div className="bg-slate-50 dark:bg-slate-800/60 p-2 rounded-lg text-xs text-slate-600 dark:text-slate-400 mb-2 truncate">
                                                    {purchase.items.length} items: {purchase.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}
                                                </div>
                                                <div className="flex justify-between items-center gap-2">
                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                                        {purchase.paymentChannel === 'VIRTUAL' ? 'Banco / Virtual' : purchase.paymentChannel === 'NONE' ? 'Sin caja' : 'Caja (Efectivo)'}
                                                    </span>
                                                    {(purchase.shippingCost || 0) > 0 && <span className="text-[10px] text-slate-400 flex items-center gap-1"><Truck className="w-3 h-3"/> ${purchase.shippingCost?.toFixed(2)}</span>}
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ml-auto">
                                                        <Check className="w-3 h-3" /> Completado
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Desktop Table */}
                                    <div className="hidden md:block overflow-x-auto">
                                        <table className="w-full">
                                            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs uppercase font-semibold">
                                                <tr>
                                                    <th className="px-6 py-4 text-left">Fecha</th>
                                                    <th className="px-6 py-4 text-left">Proveedor</th>
                                                    <th className="px-6 py-4 text-left">Artículos</th>
                                                    <th className="px-6 py-4 text-left">Origen Pago</th>
                                                    <th className="px-6 py-4 text-right">Envío</th>
                                                    <th className="px-6 py-4 text-right">Total</th>
                                                    <th className="px-6 py-4 text-center">Acciones</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {sortedPurchases.map(purchase => (
                                                    <tr key={purchase.id} onClick={() => setSelectedPurchaseDetail(purchase)} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors">
                                                        <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                                            <div className="flex flex-col">
                                                                <span className="font-bold text-slate-800 dark:text-white">{new Date(purchase.date).toLocaleDateString()}</span>
                                                                <span className="text-xs">{new Date(purchase.date).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4 font-bold text-indigo-600 dark:text-indigo-400">{purchase.supplierName}</td>
                                                        <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                                                            <span className="font-bold text-slate-700 dark:text-slate-200">{purchase.items.length}</span> {purchase.items.length === 1 ? 'artículo' : 'artículos'}
                                                            <div className="text-xs text-slate-400 truncate max-w-[240px]">
                                                                {purchase.items.map(i => `${i.quantity}x ${i.name}${i.variantName ? ` (${i.variantName})` : ''}`).join(', ')}
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            {purchase.paymentChannel === 'VIRTUAL' ? (
                                                                <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 bg-blue-50 dark:bg-blue-900/30 dark:text-blue-400 px-2.5 py-1 rounded-lg">
                                                                    <CreditCard className="w-3.5 h-3.5" /> Banco / Virtual
                                                                </span>
                                                            ) : purchase.paymentChannel === 'NONE' ? (
                                                                <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                                                                    <Ban className="w-3.5 h-3.5" /> Sin caja
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 dark:text-emerald-400 px-2.5 py-1 rounded-lg">
                                                                    <DollarSign className="w-3.5 h-3.5" /> Caja
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-6 py-4 text-right text-slate-500 dark:text-slate-400 font-medium text-sm">
                                                            {purchase.shippingCost ? `$${purchase.shippingCost.toFixed(2)}` : '-'}
                                                        </td>
                                                        <td className="px-6 py-4 text-right font-black text-slate-800 dark:text-white">${purchase.total.toFixed(2)}</td>
                                                        <td className="px-6 py-4 text-center" onClick={(e) => e.stopPropagation()}>
                                                            <div className="inline-flex items-center gap-1">
                                                                <button onClick={() => setSelectedPurchaseDetail(purchase)} className="p-2 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-slate-400 hover:text-indigo-600 rounded-lg transition-colors" title="Ver Detalle">
                                                                    <Eye className="w-4 h-4" />
                                                                </button>
                                                                <button onClick={() => handleRepeatPurchase(purchase)} className="p-2 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-slate-400 hover:text-emerald-600 rounded-lg transition-colors" title="Repetir Compra">
                                                                    <RotateCcw className="w-4 h-4" />
                                                                </button>
                                                                <button onClick={() => handleDeletePurchase(purchase.id)} className="p-2 hover:bg-red-50 dark:hover:bg-red-900/30 text-slate-400 hover:text-red-600 rounded-lg transition-colors" title="Eliminar y Revertir Stock">
                                                                    <Trash2 className="w-4 h-4" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {/* NEW PURCHASE WORKSPACE */}
                {subTab === 'NEW' && (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden flex flex-col lg:flex-row min-h-[640px] relative">
                        {/* Mobile Toggle Bar */}
                        <div className="lg:hidden flex border-b border-slate-200 dark:border-slate-800">
                            <button 
                                onClick={() => setMobilePurchaseStep('CATALOG')} 
                                className={`flex-1 py-3 text-sm font-bold flex items-center justify-center gap-2 ${mobilePurchaseStep === 'CATALOG' ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500'}`}
                            >
                                <Search className="w-4 h-4"/> Catálogo
                            </button>
                            <button 
                                onClick={() => setMobilePurchaseStep('TICKET')} 
                                className={`flex-1 py-3 text-sm font-bold flex items-center justify-center gap-2 ${mobilePurchaseStep === 'TICKET' ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500'}`}
                            >
                                <Receipt className="w-4 h-4"/> Resumen ({purchaseCart.length})
                            </button>
                        </div>

                        {/* LEFT SIDE: SUPPLIER + VISUAL CATALOG */}
                        <div className={`flex-1 flex flex-col min-w-0 ${mobilePurchaseStep === 'TICKET' ? 'hidden lg:flex' : 'flex'}`}>
                            {/* Supplier & Date Header */}
                            <div className="p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                                    <div className="sm:col-span-2">
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Proveedor *</label>
                                        <div className="relative">
                                            <Truck className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                                            <select 
                                                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 font-medium text-sm"
                                                value={selectedSupplierId}
                                                onChange={(e) => setSelectedSupplierId(e.target.value)}
                                            >
                                                <option value="">-- Selecciona un proveedor --</option>
                                                {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                            </select>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Fecha</label>
                                        <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium text-sm">
                                            <Calendar className="w-4 h-4 text-indigo-500 shrink-0" />
                                            <span>{new Date().toLocaleDateString()}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Search + Filter Pills + Quick Create */}
                            <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                                <div className="flex gap-2">
                                    <div className="relative flex-1">
                                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                                        <input 
                                            type="text" 
                                            placeholder="Filtrar insumos o productos por nombre o SKU..."
                                            className="w-full pl-10 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 text-sm transition-all"
                                            value={productSearch}
                                            onChange={(e) => setProductSearch(e.target.value)}
                                        />
                                        {productSearch && (
                                            <button onClick={() => setProductSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                                                <X className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                    <button 
                                        onClick={initiateQuickCreate}
                                        className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                                    >
                                        <Zap className="w-4 h-4" /> <span>Crear Nuevo</span>
                                    </button>
                                </div>

                                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                                    <button
                                        onClick={() => setCatalogTypeFilter('ALL')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${catalogTypeFilter === 'ALL' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'}`}
                                    >
                                        Todos ({catalogCounts.all})
                                    </button>
                                    <button
                                        onClick={() => setCatalogTypeFilter('SUPPLY')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${catalogTypeFilter === 'SUPPLY' ? 'bg-orange-500 text-white shadow-sm' : 'bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400 hover:bg-orange-100'}`}
                                    >
                                        Insumos ({catalogCounts.supplies})
                                    </button>
                                    <button
                                        onClick={() => setCatalogTypeFilter('PRODUCT')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${catalogTypeFilter === 'PRODUCT' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100'}`}
                                    >
                                        Productos ({catalogCounts.products})
                                    </button>
                                </div>
                            </div>

                            {/* Interactive Catalog Grid */}
                            <div className="flex-1 bg-slate-50/50 dark:bg-slate-950/30 p-4 overflow-y-auto max-h-[480px] custom-scrollbar">
                                {catalogItems.length === 0 ? (
                                    <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-slate-400 text-center p-6">
                                        <PackagePlus className="w-12 h-12 mb-3 opacity-30" />
                                        <p className="font-bold text-slate-600 dark:text-slate-300 mb-1">No hay artículos que coincidan</p>
                                        <p className="text-xs mb-4">Puedes crear un insumo o producto nuevo y agregarlo al instante.</p>
                                        <button
                                            onClick={initiateQuickCreate}
                                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                                        >
                                            <Plus className="w-4 h-4" /> Crear "{productSearch || 'Nuevo Artículo'}"
                                        </button>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                                        {catalogItems.map(p => {
                                            const inCartQty = getCartQtyForProduct(p.id);
                                            const isSupply = p.type === 'SUPPLY';
                                            return (
                                                <button
                                                    key={p.id}
                                                    onClick={() => handleSelectCatalogProduct(p)}
                                                    className={`text-left p-3.5 rounded-xl border transition-all relative group flex flex-col justify-between ${inCartQty > 0 ? 'bg-indigo-50/70 dark:bg-indigo-900/20 border-indigo-400 dark:border-indigo-500 shadow-sm' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:shadow-sm'}`}
                                                >
                                                    {inCartQty > 0 && (
                                                        <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center shadow">
                                                            {inCartQty}
                                                        </span>
                                                    )}
                                                    <div>
                                                        <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                                                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${isSupply ? 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800' : 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:border-indigo-800'}`}>
                                                                {isSupply ? 'INSUMO' : 'PRODUCTO'}
                                                            </span>
                                                            {p.hasVariants && (
                                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center gap-0.5">
                                                                    <Layers className="w-2.5 h-2.5" /> Variantes
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="font-bold text-sm text-slate-800 dark:text-white line-clamp-2 leading-snug">{p.name}</p>
                                                    </div>
                                                    <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                                                        <span className="text-slate-500 dark:text-slate-400">Stock: <strong className="text-slate-700 dark:text-slate-200">{p.stock}</strong></span>
                                                        <span className="font-bold text-slate-800 dark:text-white">
                                                            ${(p.cost ?? p.price ?? 0).toFixed(2)}
                                                        </span>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* RIGHT SIDE: PURCHASE CART / TICKET */}
                        <div className={`w-full lg:w-[420px] bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col ${mobilePurchaseStep === 'CATALOG' ? 'hidden lg:flex' : 'flex'}`}>
                            <div className="p-4 bg-slate-100/80 dark:bg-slate-800/80 font-bold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                <span className="flex items-center gap-2"><Receipt className="w-4 h-4 text-indigo-500" /> Resumen de Compra</span>
                                {purchaseCart.length > 0 && (
                                    <button onClick={() => setPurchaseCart([])} className="text-xs font-semibold text-slate-400 hover:text-red-500 transition-colors">
                                        Vaciar
                                    </button>
                                )}
                            </div>
                            
                            <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[320px] lg:max-h-[340px] custom-scrollbar">
                                {purchaseCart.length === 0 ? (
                                    <div className="text-center py-10 text-slate-400">
                                        <ShoppingCart className="w-10 h-10 mx-auto mb-2 opacity-25" />
                                        <p className="text-sm font-medium">Selecciona insumos o productos del catálogo.</p>
                                    </div>
                                ) : (
                                    purchaseCart.map((item, idx) => (
                                        <div key={`${item.productId}-${item.variantId || idx}`} className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 border border-slate-200 dark:border-slate-700 relative">
                                            <button onClick={() => removeCartItem(idx)} className="absolute top-2.5 right-2.5 text-slate-400 hover:text-red-500 transition-colors"><X className="w-4 h-4"/></button>
                                            <div className="flex items-center gap-1.5 pr-6">
                                                <p className="font-bold text-slate-800 dark:text-white text-sm truncate">{item.name}</p>
                                                {item.type === 'SUPPLY' && (
                                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300 shrink-0">INSUMO</span>
                                                )}
                                            </div>
                                            {item.variantName && <p className="text-xs text-slate-500 mt-0.5">{item.variantName}</p>}
                                            
                                            <div className="flex items-end gap-2.5 mt-2.5">
                                                <div>
                                                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Cant.</label>
                                                    <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-lg overflow-hidden">
                                                        <button
                                                            type="button"
                                                            onClick={() => item.quantity > 1 ? updateCartItem(idx, 'quantity', item.quantity - 1) : removeCartItem(idx)}
                                                            className="px-2 py-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                                        >
                                                            <Minus className="w-3 h-3" />
                                                        </button>
                                                        <input 
                                                            type="number" min="1" 
                                                            className="w-12 py-1 text-center bg-transparent text-sm font-bold outline-none dark:text-white"
                                                            value={item.quantity}
                                                            onChange={(e) => updateCartItem(idx, 'quantity', parseInt(e.target.value) || 0)}
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => updateCartItem(idx, 'quantity', item.quantity + 1)}
                                                            className="px-2 py-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                                        >
                                                            <Plus className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                </div>
                                                <div>
                                                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Costo U.</label>
                                                    <div className="relative">
                                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">$</span>
                                                        <input 
                                                            type="number" min="0" step="0.01"
                                                            className="w-24 pl-6 pr-2 py-1 text-right bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-lg text-sm font-bold outline-none focus:border-indigo-500 dark:text-white"
                                                            value={item.unitCost}
                                                            onChange={(e) => updateCartItem(idx, 'unitCost', parseFloat(e.target.value) || 0)}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="flex-1 text-right">
                                                    <p className="text-[10px] uppercase font-bold text-slate-400">Subtotal</p>
                                                    <p className="font-black text-slate-800 dark:text-white text-sm">${item.total.toFixed(2)}</p>
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30 space-y-3.5">
                                {/* Payment Channel Selector */}
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Origen del Pago (Caja Chica)</label>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setPaymentChannel('CASH')}
                                            className={`py-2 px-2 rounded-xl text-xs font-bold border flex flex-col items-center gap-1 transition-all ${paymentChannel === 'CASH' ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-500 text-emerald-700 dark:text-emerald-300' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'}`}
                                        >
                                            <DollarSign className="w-3.5 h-3.5" /> Caja
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPaymentChannel('VIRTUAL')}
                                            className={`py-2 px-2 rounded-xl text-xs font-bold border flex flex-col items-center gap-1 transition-all ${paymentChannel === 'VIRTUAL' ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-500 text-blue-700 dark:text-blue-300' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'}`}
                                        >
                                            <CreditCard className="w-3.5 h-3.5" /> Banco
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPaymentChannel('NONE')}
                                            className={`py-2 px-2 rounded-xl text-xs font-bold border flex flex-col items-center gap-1 transition-all ${paymentChannel === 'NONE' ? 'bg-slate-200 dark:bg-slate-700 border-slate-400 text-slate-800 dark:text-white' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'}`}
                                        >
                                            <Ban className="w-3.5 h-3.5" /> Sin caja
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Envío / Flete</label>
                                        <div className="relative">
                                            <Truck className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5" />
                                            <input 
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                placeholder="0.00"
                                                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none font-medium dark:text-white"
                                                value={purchaseShipping}
                                                onChange={(e) => setPurchaseShipping(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Notas</label>
                                        <input 
                                            type="text"
                                            placeholder="Factura, ref..."
                                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none dark:text-white"
                                            value={purchaseNotes}
                                            onChange={(e) => setPurchaseNotes(e.target.value)}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1 pt-1 text-sm">
                                    <div className="flex justify-between text-slate-500 text-xs">
                                        <span>Subtotal ({purchaseCart.reduce((s, i) => s + i.quantity, 0)} uds)</span>
                                        <span>${subtotal.toFixed(2)}</span>
                                    </div>
                                    {shippingCost > 0 && (
                                        <div className="flex justify-between text-slate-500 text-xs">
                                            <span>Envío / Flete</span>
                                            <span>${shippingCost.toFixed(2)}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between items-end pt-1">
                                        <span className="text-slate-600 dark:text-slate-300 font-bold">Total a Pagar</span>
                                        <span className="text-2xl font-black text-slate-800 dark:text-white">${purchaseTotal.toFixed(2)}</span>
                                    </div>
                                </div>
                                <button 
                                    onClick={handleConfirmPurchase}
                                    disabled={purchaseCart.length === 0 || !selectedSupplierId}
                                    className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold shadow-lg flex items-center justify-center gap-2 transition-all"
                                >
                                    <Check className="w-5 h-5" /> Confirmar Compra
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        )}
      </div>

      {/* Supplier Modal (Existing) */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-end md:items-center justify-center backdrop-blur-sm p-0 md:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl md:rounded-2xl shadow-2xl p-6 md:p-8 max-w-lg w-full animate-[slideUp_0.3s_ease-out] border border-slate-100 dark:border-slate-800 max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold mb-6 text-slate-800 dark:text-white">
              {editingSupplier ? 'Editar Proveedor' : 'Nuevo Proveedor'}
            </h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Nombre de la Empresa *</label>
                <input
                  type="text"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                  value={formData.name || ''}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Persona de Contacto</label>
                <input
                  type="text"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                  value={formData.contactPerson || ''}
                  onChange={e => setFormData({ ...formData, contactPerson: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
                    <input
                      type="email"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                      value={formData.email || ''}
                      onChange={e => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Teléfono</label>
                    <input
                      type="text"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                      value={formData.phone || ''}
                      onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Dirección / Detalles</label>
                <textarea
                  rows={3}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                  value={formData.address || ''}
                  onChange={e => setFormData({ ...formData, address: e.target.value })}
                />
              </div>

              <div className="flex justify-end gap-3 mt-8">
                <button onClick={() => setIsModalOpen(false)} className="hidden md:block px-6 py-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium">Cancelar</button>
                <button onClick={handleSave} className="w-full md:w-auto px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium">Guardar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QUICK PRODUCT CREATE MODAL */}
      {isQuickCreateOpen && (
          <div className="fixed inset-0 bg-black/60 z-[120] flex items-end md:items-center justify-center backdrop-blur-sm p-0 md:p-4">
              <div className="bg-white dark:bg-slate-900 rounded-t-3xl md:rounded-3xl shadow-2xl p-6 max-w-md w-full border border-slate-100 dark:border-slate-800 animate-[slideUp_0.3s_ease-out]">
                  <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100 dark:border-slate-800">
                      <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                          <PackagePlus className="w-6 h-6 text-indigo-500" />
                          Crear Item Rápido
                      </h3>
                      <button onClick={() => setIsQuickCreateOpen(false)} className="text-slate-400 hover:text-slate-600"><X className="w-6 h-6"/></button>
                  </div>
                  
                  <div className="space-y-5">
                      {/* Type Toggle */}
                      <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                          <button 
                            onClick={() => setQuickProduct({...quickProduct, type: 'PRODUCT'})}
                            className={`flex-1 py-3 md:py-2 text-sm font-bold rounded-lg transition-all ${quickProduct.type === 'PRODUCT' ? 'bg-white dark:bg-slate-700 shadow-sm text-indigo-600 dark:text-white' : 'text-slate-500'}`}
                          >
                              Producto (Venta)
                          </button>
                          <button 
                            onClick={() => setQuickProduct({...quickProduct, type: 'SUPPLY'})}
                            className={`flex-1 py-3 md:py-2 text-sm font-bold rounded-lg transition-all ${quickProduct.type === 'SUPPLY' ? 'bg-white dark:bg-slate-700 shadow-sm text-orange-600 dark:text-orange-400' : 'text-slate-500'}`}
                          >
                              Insumo / Gasto
                          </button>
                      </div>

                      <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nombre del Item</label>
                          <input type="text" autoFocus value={quickProduct.name} onChange={(e) => setQuickProduct({...quickProduct, name: e.target.value})} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500" placeholder={quickProduct.type === 'SUPPLY' ? 'Ej. Rollo Etiquetas, Leche, Empaques' : 'Ej. Coca Cola 600ml'} />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Costo Compra</label>
                              <div className="relative">
                                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                                  <input type="number" min="0" step="0.01" value={quickProduct.cost} onChange={(e) => setQuickProduct({...quickProduct, cost: e.target.value})} className="w-full pl-6 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 font-bold"/>
                              </div>
                          </div>
                          
                          {quickProduct.type === 'PRODUCT' ? (
                              <div>
                                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Precio Venta</label>
                                  <div className="relative">
                                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                                      <input type="number" min="0" step="0.01" value={quickProduct.price} onChange={(e) => setQuickProduct({...quickProduct, price: e.target.value})} className="w-full pl-6 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 font-bold"/>
                                  </div>
                              </div>
                          ) : (
                              <div className="flex flex-col justify-center px-4 py-2 bg-orange-50 dark:bg-orange-900/20 rounded-xl border border-orange-100 dark:border-orange-800">
                                  <span className="text-xs font-bold text-orange-600 dark:text-orange-400 mb-1">Uso Interno</span>
                                  <span className="text-[10px] text-orange-800 dark:text-orange-300 leading-tight">No aparecerá en Punto de Venta ni en Pedidos.</span>
                              </div>
                          )}
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Categoría</label>
                              <select value={quickProduct.category} onChange={(e) => setQuickProduct({...quickProduct, category: e.target.value})} className="w-full px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 text-sm">
                                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                              </select>
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">SKU (Opcional)</label>
                              <input type="text" value={quickProduct.sku} onChange={(e) => setQuickProduct({...quickProduct, sku: e.target.value})} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-sm" placeholder="Auto-generado"/>
                          </div>
                      </div>
                  </div>

                  <div className="flex gap-3 mt-8">
                      <button onClick={() => setIsQuickCreateOpen(false)} className="flex-1 py-3 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold">Cancelar</button>
                      <button onClick={saveQuickProduct} className="flex-[2] py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-200 dark:shadow-none transition-transform hover:scale-105 active:scale-95">Guardar y Agregar</button>
                  </div>
              </div>
          </div>
      )}
      {/* VARIANT PICKER MODAL */}
      {variantPickerProduct && (
          <div className="fixed inset-0 bg-black/60 z-[120] flex items-end sm:items-center justify-center backdrop-blur-sm p-0 sm:p-4">
              <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl shadow-2xl p-6 max-w-md w-full border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div>
                          <h3 className="text-base font-bold text-slate-800 dark:text-white">{variantPickerProduct.name}</h3>
                          <p className="text-xs text-slate-500">Selecciona la variante a comprar</p>
                      </div>
                      <button onClick={() => setVariantPickerProduct(null)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                      {variantPickerProduct.variants?.map(v => (
                          <button
                              key={v.id}
                              onClick={() => {
                                  addToPurchaseCart(variantPickerProduct, v.id);
                                  setVariantPickerProduct(null);
                              }}
                              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-900/20 flex items-center justify-between transition-all text-left"
                          >
                              <div>
                                  <p className="font-bold text-sm text-slate-800 dark:text-white">{v.name}</p>
                                  <p className="text-xs text-slate-500">Stock actual: {v.stock} · SKU: {v.sku}</p>
                              </div>
                              <span className="font-bold text-indigo-600 dark:text-indigo-400 text-sm">+ Agregar</span>
                          </button>
                      ))}
                  </div>
              </div>
          </div>
      )}

      {/* PURCHASE DETAIL MODAL */}
      {selectedPurchaseDetail && (
          <div className="fixed inset-0 bg-black/60 z-[120] flex items-end sm:items-center justify-center backdrop-blur-sm p-0 sm:p-4">
              <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-xl w-full border border-slate-100 dark:border-slate-800 max-h-[90vh] flex flex-col overflow-hidden">
                  <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between">
                      <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-indigo-500">Detalle de Compra</span>
                          <h3 className="text-xl font-black text-slate-800 dark:text-white mt-0.5">{selectedPurchaseDetail.supplierName}</h3>
                          <p className="text-xs text-slate-500 mt-1">
                              {new Date(selectedPurchaseDetail.date).toLocaleDateString()} · {new Date(selectedPurchaseDetail.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                      </div>
                      <button onClick={() => setSelectedPurchaseDetail(null)} className="text-slate-400 hover:text-slate-600 p-1"><X className="w-5 h-5" /></button>
                  </div>

                  <div className="p-6 overflow-y-auto space-y-4">
                      <div className="flex flex-wrap gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                              Origen: {selectedPurchaseDetail.paymentChannel === 'VIRTUAL' ? 'Banco / Virtual' : selectedPurchaseDetail.paymentChannel === 'NONE' ? 'Sin afectar caja' : 'Caja (Efectivo)'}
                          </span>
                          {selectedPurchaseDetail.notes && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300">
                                  Nota: {selectedPurchaseDetail.notes}
                              </span>
                          )}
                      </div>

                      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                          <table className="w-full text-sm">
                              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                                  <tr>
                                      <th className="px-4 py-2.5 text-left">Artículo</th>
                                      <th className="px-4 py-2.5 text-center">Cant.</th>
                                      <th className="px-4 py-2.5 text-right">Costo U.</th>
                                      <th className="px-4 py-2.5 text-right">Total</th>
                                  </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {selectedPurchaseDetail.items.map((item, i) => (
                                      <tr key={i}>
                                          <td className="px-4 py-2.5">
                                              <p className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                                                  {item.name}
                                                  {item.type === 'SUPPLY' && <span className="text-[9px] px-1.5 py-0.5 rounded bg-orange-100 text-orange-700">INSUMO</span>}
                                              </p>
                                              {item.variantName && <p className="text-xs text-slate-500">{item.variantName}</p>}
                                          </td>
                                          <td className="px-4 py-2.5 text-center font-bold text-slate-700 dark:text-slate-300">{item.quantity}</td>
                                          <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-400">${item.unitCost.toFixed(2)}</td>
                                          <td className="px-4 py-2.5 text-right font-bold text-slate-800 dark:text-white">${item.total.toFixed(2)}</td>
                                      </tr>
                                  ))}
                              </tbody>
                          </table>
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 space-y-1.5 text-sm">
                          <div className="flex justify-between text-slate-500">
                              <span>Subtotal</span>
                              <span>${(selectedPurchaseDetail.total - (selectedPurchaseDetail.shippingCost || 0)).toFixed(2)}</span>
                          </div>
                          {(selectedPurchaseDetail.shippingCost || 0) > 0 && (
                              <div className="flex justify-between text-slate-500">
                                  <span>Envío / Flete</span>
                                  <span>${selectedPurchaseDetail.shippingCost?.toFixed(2)}</span>
                              </div>
                          )}
                          <div className="flex justify-between font-black text-lg text-slate-800 dark:text-white pt-1 border-t border-slate-200 dark:border-slate-700">
                              <span>Total</span>
                              <span>${selectedPurchaseDetail.total.toFixed(2)}</span>
                          </div>
                      </div>
                  </div>

                  <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex gap-3">
                      <button
                          onClick={() => handleRepeatPurchase(selectedPurchaseDetail)}
                          className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2"
                      >
                          <RotateCcw className="w-4 h-4" /> Repetir Compra
                      </button>
                      <button
                          onClick={() => handleDeletePurchase(selectedPurchaseDetail.id)}
                          className="px-4 py-2.5 bg-red-50 hover:bg-red-100 dark:bg-red-900/20 text-red-600 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5"
                      >
                          <Trash2 className="w-4 h-4" /> Eliminar
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
};
