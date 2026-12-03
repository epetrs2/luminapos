// ... (imports remain unchanged)
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Search, Plus, Clock, CheckCircle, Package, ArrowRight, X, AlertCircle, ShoppingCart, Trash2, Printer, Edit2, Check, AlertTriangle, FileText, ChevronRight, MoreHorizontal, Timer, ListChecks, Filter, CheckSquare, Square, FileEdit, Receipt, GripVertical, User, Save, Minus, Scan, QrCode, Layers, PackagePlus, Play, Phone, Eye, Flame, Share2 } from 'lucide-react';
import { useStore } from '../components/StoreContext';
import { Order, CartItem, Product, AppView } from '../types';
import { printOrderInvoice, printProductionSummary, printProductionTicket, printProductionMasterList } from '../utils/printService';
import { generateOrderReceiptJpg, shareReceiptViaWhatsApp } from '../utils/invoiceImage';

// ... (OrderCard, SurplusModal, QrScannerModal components remain unchanged) ...
// --- MEMOIZED ORDER CARD ---
const OrderCard = React.memo(({ 
    order, 
    statusColor, 
    onMove, 
    onPrint, 
    onCancel, 
    isReady, 
    onConvert, 
    onDragStart, 
    onTouchStart,
    onEdit,
    onSurplus,
    onRecordBatch,
    onCompleteWithoutPOS,
    onViewDetail
}: {
    order: Order;
    statusColor: string;
    onMove?: () => void;
    onPrint: () => void;
    onCancel: () => void;
    prevStatus?: boolean;
    isReady?: boolean;
    onConvert?: () => void;
    onDragStart: (e: React.DragEvent, id: string) => void;
    onTouchStart: (e: React.TouchEvent, id: string, name: string, element: HTMLElement | null) => void;
    onEdit: () => void;
    onSurplus: () => void;
    onRecordBatch?: () => void;
    onCompleteWithoutPOS?: () => void;
    onViewDetail?: () => void;
}) => {
    const cardRef = useRef<HTMLDivElement>(null);

    return (
        <div 
            ref={cardRef}
            className={`bg-white dark:bg-slate-800 p-4 rounded-xl border-l-4 ${statusColor} shadow-sm group transition-all relative select-none order-card-item will-change-transform`}
            draggable
            onDragStart={(e) => onDragStart(e, order.id)}
        >
            {/* Mobile Drag Handle */}
            <div 
                className="absolute top-0 right-0 p-2 w-14 h-14 flex justify-end items-start z-20 cursor-grab active:cursor-grabbing text-slate-300 dark:text-slate-600 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ touchAction: 'none' }} 
                onTouchStart={(e) => onTouchStart(e, order.id, order.customerName, cardRef.current)}
            >
                <GripVertical className="w-6 h-6" /> 
            </div>

            <div onClick={onViewDetail} className="cursor-pointer">
                <div className="flex justify-between items-start mb-2 pr-8 gap-2">
                    <div className="min-w-0">
                        <h4 className="font-bold text-slate-800 dark:text-white text-sm line-clamp-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">{order.customerName}</h4>
                        <div className="flex items-center gap-2 mt-0.5">
                            <p className="text-[11px] text-slate-400 font-mono">#{order.id}</p>
                            <span className="text-xs font-black text-slate-700 dark:text-slate-200 tabular-nums">${order.total.toFixed(2)}</span>
                        </div>
                    </div>
                    {order.priority === 'HIGH' && (
                        <span className="bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse shrink-0">URGENTE</span>
                    )}
                </div>
                
                <div className="space-y-1 mb-3">
                    {order.items.slice(0, 3).map((item, idx) => (
                        <div key={idx} className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                            <span className="truncate"><span className="font-bold text-slate-800 dark:text-white">{item.quantity}x</span> {item.name}{item.variantName ? ` (${item.variantName})` : ''}</span>
                        </div>
                    ))}
                    {order.items.length > 3 && (
                        <p className="text-xs text-indigo-500 font-semibold">+ {order.items.length - 3} artículos más...</p>
                    )}
                </div>
            </div>

            {order.notes && (
                <div className="bg-yellow-50 dark:bg-yellow-900/10 p-2 rounded-lg mb-3 border border-yellow-100 dark:border-yellow-900/20">
                    <p className="text-[10px] text-yellow-800 dark:text-yellow-500 italic line-clamp-2">"{order.notes}"</p>
                </div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-100 dark:border-slate-700 pt-2 mb-3 pointer-events-none">
                <span className="flex items-center gap-1" title="Fecha Creación"><Clock className="w-3 h-3"/> {new Date(order.date).toLocaleDateString(undefined, {month:'short', day:'numeric'})}</span>
                {order.deliveryDate && (() => {
                    const delivery = new Date(order.deliveryDate + (order.deliveryDate.length === 10 ? 'T23:59:59' : ''));
                    const nowDate = new Date();
                    const todayKey = nowDate.toDateString();
                    const tomorrow = new Date(nowDate);
                    tomorrow.setDate(tomorrow.getDate() + 1);
                    const isOverdue = delivery < nowDate && delivery.toDateString() !== todayKey;
                    const isToday = delivery.toDateString() === todayKey;
                    const isTomorrow = delivery.toDateString() === tomorrow.toDateString();
                    const badgeStyle = isOverdue
                        ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400'
                        : isToday
                        ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                        : 'text-indigo-500';
                    const label = isOverdue ? 'Atrasado' : isToday ? 'Hoy' : isTomorrow ? 'Mañana' : delivery.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                    return (
                        <span className={`font-bold flex items-center gap-1 px-1.5 py-0.5 rounded-md ${badgeStyle}`} title="Fecha Entrega">
                            <Timer className="w-3 h-3"/> {label}
                        </span>
                    );
                })()}
            </div>

            <div className="flex justify-between items-center gap-2 mt-auto relative z-10">
                <div className="flex gap-1" onTouchStart={(e) => e.stopPropagation()}>
                    <button onClick={onPrint} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-indigo-500 rounded transition-colors" title="Imprimir"><Printer className="w-4 h-4"/></button>
                    <button onClick={onEdit} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-blue-500 rounded transition-colors" title="Editar"><Edit2 className="w-4 h-4"/></button>
                    
                    {/* BATCH-TO-STOCK & SURPLUS BUTTONS - Only for IN_PROGRESS or READY */}
                    {(order.status === 'IN_PROGRESS' || order.status === 'READY') && (
                        <>
                            {order.stockAdded ? (
                                <span className="px-2 py-1 rounded bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold flex items-center gap-0.5" title="Lote fabricado ya ingresado al inventario (protegido contra duplicados)">
                                    <Check className="w-3 h-3" /> Lote OK
                                </span>
                            ) : onRecordBatch ? (
                                <button onClick={onRecordBatch} className="px-2 py-1 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded text-[10px] font-bold flex items-center gap-0.5 transition-colors border border-indigo-200/70 dark:border-indigo-800/60" title="Ingresar solo el faltante fabricado al inventario (evita stock negativo sin inflar bodega)">
                                    <Package className="w-3 h-3" /> + Lote
                                </button>
                            ) : null}
                            <button onClick={onSurplus} className="p-1.5 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-slate-400 hover:text-emerald-500 rounded transition-colors" title="Registrar Sobrante Extra de Producción">
                                <PackagePlus className="w-4 h-4"/>
                            </button>
                        </>
                    )}

                    <button onClick={onCancel} className="p-1.5 hover:bg-red-50 dark:hover:bg-red-900/30 text-slate-400 hover:text-red-500 rounded transition-colors" title="Cancelar"><Trash2 className="w-4 h-4"/></button>
                </div>
                
                {isReady ? (
                    <div className="flex items-center gap-1" onTouchStart={(e) => e.stopPropagation()}>
                        {onCompleteWithoutPOS && (
                            <button
                                onClick={onCompleteWithoutPOS}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-emerald-600 hover:border-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-colors"
                                title="Cerrar pedido sin pasar por POS (útil si ya lo cobraste manualmente)"
                            >
                                <Check className="w-3.5 h-3.5" />
                            </button>
                        )}
                        <button onClick={onConvert} className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm">
                            <CheckCircle className="w-3.5 h-3.5"/> Entregar
                        </button>
                    </div>
                ) : (
                    <button
                        onClick={(e) => { e.stopPropagation(); onMove?.(); }}
                        onTouchStart={(e) => e.stopPropagation()}
                        className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm ${
                            order.status === 'PENDING'
                                ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                        title={order.status === 'PENDING' ? 'Iniciar Producción' : 'Marcar como Listo'}
                    >
                        {order.status === 'PENDING' ? (
                            <>Iniciar <ArrowRight className="w-3.5 h-3.5" /></>
                        ) : (
                            <>Listo <Check className="w-3.5 h-3.5" /></>
                        )}
                    </button>
                )}
            </div>
        </div>
    );
});

const SurplusModal = ({ order, onClose, onConfirm }: { order: Order, onClose: () => void, onConfirm: (items: {itemId: string, variantId?: string, qty: number}[]) => void }) => {
    const [quantities, setQuantities] = useState<Record<string, string>>({});

    const handleQtyChange = (id: string, val: string) => {
        setQuantities(prev => ({ ...prev, [id]: val }));
    };

    const handleSave = () => {
        const surplusItems: {itemId: string, variantId?: string, qty: number}[] = [];
        
        order.items.forEach(item => {
            const key = item.variantId ? `${item.id}-${item.variantId}` : item.id;
            const qty = parseFloat(quantities[key]);
            if (qty > 0) {
                surplusItems.push({
                    itemId: item.id,
                    variantId: item.variantId,
                    qty: qty
                });
            }
        });

        if (surplusItems.length === 0) {
            alert("Ingresa al menos una cantidad mayor a 0.");
            return;
        }

        onConfirm(surplusItems);
    };

    return (
        <div className="fixed inset-0 bg-black/60 z-[130] flex items-center justify-center p-4 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full border border-slate-100 dark:border-slate-800 overflow-hidden">
                <div className="p-5 border-b border-slate-100 dark:border-slate-800 bg-emerald-50 dark:bg-emerald-900/20 flex justify-between items-center">
                    <div>
                        <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                            <PackagePlus className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                            Registrar Sobrante
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Ingresa la cantidad EXTRA producida para sumar al stock.</p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-black/10 rounded-full"><X className="w-5 h-5 opacity-50"/></button>
                </div>
                
                <div className="p-5 max-h-[60vh] overflow-y-auto space-y-4">
                    {order.items.map(item => {
                        const key = item.variantId ? `${item.id}-${item.variantId}` : item.id;
                        return (
                            <div key={key} className="flex items-center justify-between p-3 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                                <div className="flex-1 pr-4">
                                    <p className="font-bold text-slate-700 dark:text-slate-200 text-sm">{item.name}</p>
                                    {item.variantName && <p className="text-xs text-slate-500">{item.variantName}</p>}
                                    <p className="text-xs text-slate-400 mt-1">Pedido: {item.quantity}</p>
                                </div>
                                <div className="flex flex-col items-center gap-1">
                                    <label className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Sobrante</label>
                                    <input 
                                        type="number" 
                                        min="0"
                                        placeholder="0"
                                        className="w-20 p-2 text-center font-bold border border-slate-300 dark:border-slate-600 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 bg-white dark:bg-slate-900 dark:text-white"
                                        value={quantities[key] || ''}
                                        onChange={(e) => handleQtyChange(key, e.target.value)}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="p-5 border-t border-slate-100 dark:border-slate-800 flex gap-3">
                    <button onClick={onClose} className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl">Cancelar</button>
                    <button onClick={handleSave} className="flex-[2] py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 shadow-lg shadow-emerald-200 dark:shadow-none flex items-center justify-center gap-2">
                        <Save className="w-4 h-4" /> Guardar en Inventario
                    </button>
                </div>
            </div>
        </div>
    );
};

const ensureHtml5QrcodeLoaded = (): Promise<any> => {
    if ((window as any).Html5Qrcode) return Promise.resolve((window as any).Html5Qrcode);
    return new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-qr-fallback="1"]') as HTMLScriptElement | null;
        if (existing) {
            existing.addEventListener('load', () => resolve((window as any).Html5Qrcode));
            existing.addEventListener('error', () => reject(new Error('No se pudo cargar el lector QR.')));
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';
        script.crossOrigin = 'anonymous';
        script.referrerPolicy = 'no-referrer';
        script.setAttribute('data-qr-fallback', '1');
        script.onload = () => {
            if ((window as any).Html5Qrcode) resolve((window as any).Html5Qrcode);
            else reject(new Error('Lector QR no disponible.'));
        };
        script.onerror = () => reject(new Error('No se pudo cargar el lector QR. Verifica tu conexión.'));
        document.head.appendChild(script);
    });
};

const QrScannerModal = ({ onClose, onScanSuccess }: { onClose: () => void, onScanSuccess: (id: string) => void }) => {
    const scannerRef = useRef<any>(null);
    const hasScannedRef = useRef(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [status, setStatus] = useState<'loading' | 'scanning' | 'error'>('loading');
    const [errorMsg, setErrorMsg] = useState('');
    const [manualCode, setManualCode] = useState('');

    const stopScannerSafe = async () => {
        const inst = scannerRef.current;
        if (!inst) return;
        try {
            if (inst.isScanning) {
                await inst.stop();
            }
        } catch {
            // ignore stop errors
        }
        try {
            inst.clear();
        } catch {
            // ignore clear errors
        }
    };

    const handleDecoded = async (decodedText: string) => {
        if (hasScannedRef.current) return;
        hasScannedRef.current = true;
        try {
            await stopScannerSafe();
        } finally {
            onScanSuccess(decodedText);
        }
    };

    useEffect(() => {
        let isMounted = true;
        const readerId = 'lumina-qr-reader';

        const startCamera = async () => {
            try {
                const Html5QrcodeCtor = await ensureHtml5QrcodeLoaded();
                if (!isMounted) return;

                const html5QrCode = new Html5QrcodeCtor(readerId, { verbose: false });
                scannerRef.current = html5QrCode;

                const config = { fps: 10, qrbox: { width: 230, height: 230 }, aspectRatio: 1.0 };

                try {
                    await html5QrCode.start(
                        { facingMode: 'environment' },
                        config,
                        (text: string) => { handleDecoded(text); },
                        () => {}
                    );
                } catch {
                    // Fallback for Mac webcams / devices without rear facingMode
                    const cameras = await Html5QrcodeCtor.getCameras();
                    if (!isMounted) return;
                    if (!cameras || cameras.length === 0) {
                        throw new Error('No se detectó ninguna cámara disponible.');
                    }
                    const preferred = cameras.find((c: any) => /back|rear|trasera|environment/i.test(c.label || '')) || cameras[0];
                    await html5QrCode.start(
                        preferred.id,
                        config,
                        (text: string) => { handleDecoded(text); },
                        () => {}
                    );
                }

                if (isMounted) setStatus('scanning');
            } catch (err: any) {
                if (!isMounted) return;
                const raw = err?.message || String(err || '');
                if (/NotAllowedError|Permission/i.test(raw)) {
                    setErrorMsg('Permiso de cámara denegado. Habilita el acceso a la cámara en tu navegador o ingresa el folio abajo.');
                } else {
                    setErrorMsg(raw || 'No se pudo iniciar la cámara. Puedes subir una foto del QR o escribir el folio.');
                }
                setStatus('error');
            }
        };

        startCamera();

        return () => {
            isMounted = false;
            stopScannerSafe();
        };
    }, []);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const Html5QrcodeCtor = await ensureHtml5QrcodeLoaded();
            await stopScannerSafe();
            const fileScanner = new Html5QrcodeCtor('lumina-qr-file-tmp', { verbose: false });
            const decodedText = await fileScanner.scanFile(file, false);
            try { fileScanner.clear(); } catch {}
            handleDecoded(decodedText);
        } catch {
            setErrorMsg('No se encontró un código QR legible en la imagen seleccionada.');
            setStatus('error');
        } finally {
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleManualSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!manualCode.trim()) return;
        handleDecoded(manualCode.trim());
    };

    return (
        <div className="fixed inset-0 bg-black/80 z-[200] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl relative border border-slate-200 dark:border-slate-800">
                <button
                    onClick={async () => { await stopScannerSafe(); onClose(); }}
                    className="absolute top-4 right-4 z-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 p-2 rounded-full"
                >
                    <X className="w-5 h-5" />
                </button>
                <div className="p-6">
                    <div className="text-center mb-4">
                        <h3 className="text-xl font-bold text-slate-800 dark:text-white flex items-center justify-center gap-2">
                            <QrCode className="w-5 h-5 text-indigo-600" /> Escanear Ticket
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">Apunta la cámara al código QR del pedido.</p>
                    </div>

                    <div className="relative rounded-xl overflow-hidden bg-slate-950 min-h-[260px] flex items-center justify-center">
                        <div id="lumina-qr-reader" className="w-full" />
                        <div id="lumina-qr-file-tmp" className="hidden" />
                        {status === 'loading' && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-white/80 gap-2 bg-slate-950/90">
                                <Scan className="w-8 h-8 animate-pulse text-emerald-400" />
                                <span className="text-xs font-bold">Iniciando cámara...</span>
                            </div>
                        )}
                        {status === 'error' && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-slate-900/95 text-slate-200">
                                <AlertCircle className="w-8 h-8 text-orange-400 mb-2" />
                                <p className="text-xs leading-relaxed mb-3">{errorMsg}</p>
                            </div>
                        )}
                    </div>

                    <div className="mt-4 space-y-3">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={handleFileUpload}
                        />
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors"
                        >
                            Escanear desde foto / galería
                        </button>

                        <form onSubmit={handleManualSubmit} className="flex gap-2">
                            <input
                                type="text"
                                value={manualCode}
                                onChange={(e) => setManualCode(e.target.value)}
                                placeholder="O escribe el folio (#1042)..."
                                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <button
                                type="submit"
                                disabled={!manualCode.trim()}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold"
                            >
                                Buscar
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
};

interface OrdersProps {
    setView?: (view: AppView) => void;
}

export const Orders: React.FC<OrdersProps> = ({ setView }) => {
    const { orders, products, customers, addOrder, updateOrder, updateOrderStatus, deleteOrder, settings, sendOrderToPOS, btDevice, sendBtData, notify, adjustStock } = useStore();
    // ... (state declarations remain same)
    const [activeTab, setActiveTab] = useState<'LIST' | 'PRODUCTION' | 'CREATE'>('LIST');
    const [boardSearch, setBoardSearch] = useState('');
    const [boardFilter, setBoardFilter] = useState<'ALL' | 'URGENT' | 'DUE_TODAY'>('ALL');
    const [detailOrder, setDetailOrder] = useState<Order | null>(null);
    const [productionFilter, setProductionFilter] = useState<'SHORTAGE' | 'ALL'>('SHORTAGE');
    const [createCategory, setCreateCategory] = useState<string>('ALL');
    const [mobileCreateStep, setMobileCreateStep] = useState<'CATALOG' | 'DETAILS'>('CATALOG');
    
    // Create Order State
    const [cart, setCart] = useState<CartItem[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCustomerId, setSelectedCustomerId] = useState('');
    const [notes, setNotes] = useState('');
    const [deliveryDate, setDeliveryDate] = useState('');
    const [priority, setPriority] = useState<'NORMAL' | 'HIGH'>('NORMAL');

    // Edit Order State
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editingOrder, setEditingOrder] = useState<Order | null>(null);
    const [editCart, setEditCart] = useState<CartItem[]>([]);
    const [editSearchTerm, setEditSearchTerm] = useState('');
    const [editMobileTab, setEditMobileTab] = useState<'CATALOG' | 'DETAILS'>('DETAILS');

    // Surplus State
    const [surplusOrder, setSurplusOrder] = useState<Order | null>(null);
    const [variantPicker, setVariantPicker] = useState<{ product: Product; target: 'CREATE' | 'EDIT' } | null>(null);

    // Edit Price State
    const [editingItemId, setEditingItemId] = useState<string | null>(null);
    const [editPrice, setEditPrice] = useState<string>('');
    const editInputRef = useRef<HTMLInputElement>(null);

    // Print Modal State
    const [printModalOpen, setPrintModalOpen] = useState(false);
    const [selectedOrdersForPrint, setSelectedOrdersForPrint] = useState<Set<string>>(new Set());
    const [showMasterListPrompt, setShowMasterListPrompt] = useState(false); // NEW STATE FOR WORKFLOW

    // Delete Confirmation State
    const [orderToDelete, setOrderToDelete] = useState<string | null>(null);

    // Scanner State
    const [isScannerOpen, setIsScannerOpen] = useState(false);

    // Desktop DnD State & Mobile Column Tabs
    const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
    const [mobileColumn, setMobileColumn] = useState<'PENDING' | 'IN_PROGRESS' | 'READY'>('PENDING');

    // --- ZERO-LATENCY MOBILE DRAG ENGINE ---
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const ghostRef = useRef<HTMLDivElement>(null); 
    const ghostTextRef = useRef<HTMLHeadingElement>(null);
    
    // Refs to bypass React State
    const dragInfoRef = useRef<{ id: string, originalEl: HTMLElement } | null>(null);
    const currentOverColumnRef = useRef<string | null>(null);
    const currentOverColumnElRef = useRef<HTMLElement | null>(null);
    const autoScrollSpeedRef = useRef(0);
    const animationFrameRef = useRef<number | null>(null);

    const activeOrders = useMemo(() => 
        orders.filter(o => o.status !== 'COMPLETED').sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()), 
    [orders]);

    const isOrderDueTodayOrOverdue = useCallback((order: Order) => {
        if (!order.deliveryDate) return false;
        const delivery = new Date(order.deliveryDate + (order.deliveryDate.length === 10 ? 'T23:59:59' : ''));
        const now = new Date();
        return delivery <= now || delivery.toDateString() === now.toDateString();
    }, []);

    const filteredActiveOrders = useMemo(() => {
        const q = boardSearch.trim().toLowerCase();
        return activeOrders.filter(o => {
            if (boardFilter === 'URGENT' && o.priority !== 'HIGH') return false;
            if (boardFilter === 'DUE_TODAY' && !isOrderDueTodayOrOverdue(o)) return false;
            if (!q) return true;
            return (
                o.customerName.toLowerCase().includes(q) ||
                o.id.toLowerCase().includes(q) ||
                (o.notes || '').toLowerCase().includes(q) ||
                o.items.some(i => i.name.toLowerCase().includes(q))
            );
        });
    }, [activeOrders, boardSearch, boardFilter, isOrderDueTodayOrOverdue]);

    const orderKPIs = useMemo(() => {
        const totalValue = activeOrders.reduce((s, o) => s + o.total, 0);
        const dueTodayCount = activeOrders.filter(isOrderDueTodayOrOverdue).length;
        const inProgressOrders = activeOrders.filter(o => o.status === 'IN_PROGRESS');
        const inProgressUnits = inProgressOrders.reduce((s, o) => s + o.items.reduce((is, i) => is + i.quantity, 0), 0);
        const readyOrders = activeOrders.filter(o => o.status === 'READY');
        const readyValue = readyOrders.reduce((s, o) => s + o.total, 0);
        return {
            activeCount: activeOrders.length,
            totalValue,
            dueTodayCount,
            inProgressCount: inProgressOrders.length,
            inProgressUnits,
            readyCount: readyOrders.length,
            readyValue
        };
    }, [activeOrders, isOrderDueTodayOrOverdue]);

    // Live Consolidated Production Demand (PENDING + IN_PROGRESS orders vs Warehouse Stock)
    const productionDemand = useMemo(() => {
        const demandMap = new Map<string, {
            key: string;
            productId: string;
            variantId?: string;
            name: string;
            variantName?: string;
            requested: number;
            stock: number;
            toProduce: number;
            orders: { id: string; customerName: string; qty: number; status: Order['status'] }[];
        }>();

        activeOrders
            .filter(o => o.status === 'PENDING' || o.status === 'IN_PROGRESS')
            .forEach(order => {
                order.items.forEach(item => {
                    const key = `${item.id}::${item.variantId || ''}`;
                    const existing = demandMap.get(key);
                    if (existing) {
                        existing.requested += item.quantity;
                        existing.orders.push({ id: order.id, customerName: order.customerName, qty: item.quantity, status: order.status });
                    } else {
                        const prod = products.find(p => p.id === item.id);
                        let stock = 0;
                        if (prod) {
                            if (item.variantId && prod.variants) {
                                const v = prod.variants.find(vr => vr.id === item.variantId);
                                stock = v ? v.stock : 0;
                            } else {
                                stock = prod.stock;
                            }
                        }
                        demandMap.set(key, {
                            key,
                            productId: item.id,
                            variantId: item.variantId,
                            name: item.name,
                            variantName: item.variantName,
                            requested: item.quantity,
                            stock: Math.max(0, stock),
                            toProduce: 0,
                            orders: [{ id: order.id, customerName: order.customerName, qty: item.quantity, status: order.status }]
                        });
                    }
                });
            });

        return Array.from(demandMap.values())
            .map(row => ({
                ...row,
                toProduce: Math.max(0, Number((row.requested - row.stock).toFixed(3)))
            }))
            .sort((a, b) => b.toProduce - a.toProduce || b.requested - a.requested);
    }, [activeOrders, products]);
    
    const sellableProducts = useMemo(() =>
        products.filter(p => p.type !== 'SUPPLY' && p.isActive !== false),
    [products]);

    const createCategories = useMemo(() => {
        const cats = Array.from(new Set(sellableProducts.map(p => p.category || 'General')));
        return ['ALL', ...cats.sort()];
    }, [sellableProducts]);

    const filteredProducts = sellableProducts.filter(p => {
        const matchesCat = createCategory === 'ALL' || (p.category || 'General') === createCategory;
        const q = searchTerm.toLowerCase();
        const matchesSearch = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
        return matchesCat && matchesSearch;
    });
    
    const filteredEditProducts = sellableProducts.filter(p =>
        p.name.toLowerCase().includes(editSearchTerm.toLowerCase()) ||
        p.sku.toLowerCase().includes(editSearchTerm.toLowerCase())
    );

    const addDaysStr = useCallback((days: number) => {
        const d = new Date();
        d.setDate(d.getDate() + days);
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        return d.toISOString().split('T')[0];
    }, []);

    const todayStr = useMemo(() => {
        const d = new Date();
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        return d.toISOString().split('T')[0];
    }, []);

    useEffect(() => {
        if (editingItemId && editInputRef.current) {
            editInputRef.current.focus();
            editInputRef.current.select();
        }
    }, [editingItemId]);

    // --- AUTO SCROLL ENGINE ---
    const startAutoScroll = () => {
        if (animationFrameRef.current) return;
        const scrollLoop = () => {
            if (scrollContainerRef.current && autoScrollSpeedRef.current !== 0) {
                scrollContainerRef.current.scrollLeft += autoScrollSpeedRef.current;
            }
            animationFrameRef.current = requestAnimationFrame(scrollLoop);
        };
        animationFrameRef.current = requestAnimationFrame(scrollLoop);
    };

    const stopAutoScroll = () => {
        if (animationFrameRef.current) {
            cancelAnimationFrame(animationFrameRef.current);
            animationFrameRef.current = null;
        }
        autoScrollSpeedRef.current = 0;
    };

    // --- Order Creation Logic (Variant-aware) ---
    const addToCart = (product: Product, chosenVariantId?: string) => {
        if (product.hasVariants && product.variants && product.variants.length > 0 && !chosenVariantId) {
            setVariantPicker({ product, target: 'CREATE' });
            return;
        }
        const chosenVariant = chosenVariantId ? product.variants?.find(v => v.id === chosenVariantId) : undefined;
        const unitPrice = chosenVariant ? chosenVariant.price : product.price;

        setCart(prev => {
            const existing = prev.find(item => item.id === product.id && item.variantId === chosenVariantId);
            if (existing) {
                return prev.map(item =>
                    item.id === product.id && item.variantId === chosenVariantId
                        ? { ...item, quantity: item.quantity + 1 }
                        : item
                );
            }
            return [
                ...prev,
                {
                    ...product,
                    price: unitPrice,
                    originalPrice: unitPrice,
                    quantity: 1,
                    variantId: chosenVariant?.id,
                    variantName: chosenVariant?.name,
                },
            ];
        });
    };

    const removeFromCart = (id: string) => {
        setCart(prev => prev.filter(item => item.id !== id));
    };

    const startEditing = (item: CartItem) => {
        setEditingItemId(item.id);
        setEditPrice(item.price.toString());
    };

    const saveEdit = (id: string) => {
        const newPrice = parseFloat(editPrice);
        if (!isNaN(newPrice) && newPrice >= 0) {
            setCart(prev => prev.map(item => item.id === id ? { ...item, price: newPrice } : item));
        }
        setEditingItemId(null);
    };

    const handleEditKeyDown = (e: React.KeyboardEvent, id: string) => {
        if (e.key === 'Enter') saveEdit(id);
        else if (e.key === 'Escape') setEditingItemId(null);
    };

    const handleCreateOrder = () => {
        if (cart.length === 0) return;
        
        const customer = customers.find(c => c.id === selectedCustomerId);
        const orderTotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

        const newOrder: Order = {
            id: '',
            customerId: selectedCustomerId,
            customerName: customer ? customer.name : 'Cliente General',
            date: new Date().toISOString(),
            deliveryDate: deliveryDate, 
            items: [...cart],
            total: orderTotal,
            status: 'PENDING',
            notes,
            priority
        };

        addOrder(newOrder);
        setCart([]);
        setNotes('');
        setDeliveryDate('');
        setSelectedCustomerId('');
        setActiveTab('LIST');
        setMobileCreateStep('CATALOG');
    };

    // --- ORDER EDITING LOGIC ---
    const handleEditClick = (order: Order) => {
        setEditingOrder(order);
        setEditCart(JSON.parse(JSON.stringify(order.items))); // Deep copy
        setEditSearchTerm('');
        setIsEditModalOpen(true);
        setEditMobileTab('DETAILS');
    };

    const addToEditCart = (product: Product, chosenVariantId?: string) => {
        if (product.hasVariants && product.variants && product.variants.length > 0 && !chosenVariantId) {
            setVariantPicker({ product, target: 'EDIT' });
            return;
        }
        const chosenVariant = chosenVariantId ? product.variants?.find(v => v.id === chosenVariantId) : undefined;
        const unitPrice = chosenVariant ? chosenVariant.price : product.price;

        setEditCart(prev => {
            const existing = prev.find(item => item.id === product.id && item.variantId === chosenVariantId);
            if (existing) {
                return prev.map(item =>
                    item.id === product.id && item.variantId === chosenVariantId
                        ? { ...item, quantity: item.quantity + 1 }
                        : item
                );
            }
            return [
                ...prev,
                {
                    ...product,
                    price: unitPrice,
                    originalPrice: unitPrice,
                    quantity: 1,
                    variantId: chosenVariant?.id,
                    variantName: chosenVariant?.name,
                },
            ];
        });
    };

    const updateEditQty = (itemId: string, delta: number, variantId?: string) => {
        setEditCart(prev => prev.map(item => {
            if (item.id === itemId && item.variantId === variantId) {
                return { ...item, quantity: Math.max(1, item.quantity + delta) };
            }
            return item;
        }));
    };

    const removeFromEditCart = (id: string, variantId?: string) => {
        setEditCart(prev => prev.filter(item => !(item.id === id && item.variantId === variantId)));
    };

    const handleSaveEditedOrder = () => {
        if (!editingOrder) return;
        if (editCart.length === 0) {
            alert("El pedido debe tener al menos un producto.");
            return;
        }

        const newTotal = editCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        
        const updatedOrder: Order = {
            ...editingOrder,
            items: editCart,
            total: newTotal,
            // Allow basic detail updates if bound to inputs in modal
            deliveryDate: editingOrder.deliveryDate, 
            notes: editingOrder.notes,
            priority: editingOrder.priority
        };

        updateOrder(updatedOrder);
        setIsEditModalOpen(false);
        setEditingOrder(null);
        setEditCart([]);
    };

    const confirmDeleteOrder = () => {
        if (orderToDelete) {
            deleteOrder(orderToDelete);
            setOrderToDelete(null);
        }
    };

    const handleDeliverToPOS = useCallback((orderId: string) => {
        const order = orders.find(o => o.id === orderId);
        if (!order) return;

        // Smart check: if batch wasn't added yet AND there's a shortfall, offer 1-click entry before POS
        if (!order.stockAdded) {
            const shortfalls: { item: CartItem; makeQty: number }[] = [];
            order.items.forEach(item => {
                const prod = products.find(p => p.id === item.id);
                let currentStock = 0;
                if (prod) {
                    if (item.variantId && prod.variants) {
                        const v = prod.variants.find(vr => vr.id === item.variantId);
                        currentStock = v ? v.stock : 0;
                    } else {
                        currentStock = prod.stock;
                    }
                }
                const makeQty = Math.max(0, Number((item.quantity - Math.max(0, currentStock)).toFixed(3)));
                if (makeQty > 0) shortfalls.push({ item, makeQty });
            });

            if (shortfalls.length > 0) {
                const totalMissing = shortfalls.reduce((s, x) => s + x.makeQty, 0);
                if (confirm(`Este pedido aún no ingresó su lote fabricado (+${totalMissing} un. faltantes).\n\n¿Ingresar solo el faltante al inventario ahora antes de cobrar en POS?`)) {
                    shortfalls.forEach(({ item, makeQty }) => {
                        adjustStock(item.id, makeQty, 'IN', item.variantId, `Lote Fabricado Pedido #${order.id}`);
                    });
                    updateOrder({ ...order, stockAdded: true });
                }
            }
        }

        sendOrderToPOS(order);
        if (setView) setView(AppView.POS);
    }, [orders, products, adjustStock, updateOrder, sendOrderToPOS, setView]);

    const handlePrintOrder = useCallback((order: Order) => {
        const customer = customers.find(c => c.id === order.customerId);
        printOrderInvoice(order, customer, settings);
    }, [customers, settings]);

    // ... (rest of the file logic remains unchanged) ...
    // ...
    const handleOpenPrintModal = () => {
        if (activeOrders.length === 0) {
            alert("No hay pedidos activos para imprimir.");
            return;
        }
        const allIds = new Set<string>(activeOrders.map(o => o.id));
        setSelectedOrdersForPrint(allIds);
        setShowMasterListPrompt(false); // Reset flow
        setPrintModalOpen(true);
    };

    const togglePrintOrder = (id: string) => {
        const newSet = new Set(selectedOrdersForPrint);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setSelectedOrdersForPrint(newSet);
    };

    const filterPrintSelection = (criteria: 'TODAY_CREATED' | 'TODAY_DELIVERY' | 'TOMORROW_DELIVERY' | 'ALL') => {
        const today = new Date().toDateString();
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowStr = tomorrow.toDateString();

        const filtered = activeOrders.filter(o => {
            if (criteria === 'ALL') return true;
            if (criteria === 'TODAY_CREATED') return new Date(o.date).toDateString() === today;
            if (criteria === 'TODAY_DELIVERY') return o.deliveryDate && new Date(o.deliveryDate + 'T00:00:00').toDateString() === today;
            if (criteria === 'TOMORROW_DELIVERY') return o.deliveryDate && new Date(o.deliveryDate + 'T00:00:00').toDateString() === tomorrowStr;
            return false;
        });

        setSelectedOrdersForPrint(new Set(filtered.map(o => o.id)));
    };

    // --- SURPLUS & BATCH-TO-STOCK HANDLERS ---
    const handleSaveSurplus = (surplusItems: {itemId: string, variantId?: string, qty: number}[]) => {
        surplusItems.forEach(item => {
            adjustStock(item.itemId, item.qty, 'IN', item.variantId, 'Sobrante de Producción');
        });
        notify("Inventario Actualizado", `${surplusItems.length} productos sobrantes agregados al stock.`, "success");
        setSurplusOrder(null);
    };

    const handleRecordBatchToStock = useCallback((order: Order) => {
        if (order.stockAdded) {
            notify("Ya registrado", "El lote fabricado de este pedido ya fue ingresado al inventario.", "info");
            return;
        }
        // Compute EXACT shortfall (never inflates existing warehouse stock!)
        const shortfalls: { item: CartItem; makeQty: number; currentStock: number }[] = [];
        order.items.forEach(item => {
            const prod = products.find(p => p.id === item.id);
            let currentStock = 0;
            if (prod) {
                if (item.variantId && prod.variants) {
                    const v = prod.variants.find(vr => vr.id === item.variantId);
                    currentStock = v ? v.stock : 0;
                } else {
                    currentStock = prod.stock;
                }
            }
            const makeQty = Math.max(0, Number((item.quantity - Math.max(0, currentStock)).toFixed(3)));
            if (makeQty > 0) {
                shortfalls.push({ item, makeQty, currentStock });
            }
        });

        if (shortfalls.length === 0) {
            updateOrder({ ...order, stockAdded: true });
            notify("Stock Suficiente en Bodega", "Todas las piezas ya existen en bodega; no se sumó nada extra para evitar inflar el inventario.", "info");
            return;
        }

        const summaryLines = shortfalls
            .map(s => `• +${s.makeQty} x ${s.item.name}${s.item.variantName ? ` (${s.item.variantName})` : ''} (bodega actual: ${s.currentStock})`)
            .join('\n');

        if (!confirm(`Ingresar SOLO el faltante fabricado del pedido #${order.id}:\n\n${summaryLines}\n\nAl cobrar en POS se descontará el pedido completo quedando el inventario exacto.`)) {
            return;
        }

        shortfalls.forEach(({ item, makeQty }) => {
            adjustStock(item.id, makeQty, 'IN', item.variantId, `Lote Fabricado Pedido #${order.id}`);
        });
        updateOrder({ ...order, stockAdded: true });
        notify("Lote en Inventario", `Se ingresaron únicamente las piezas fabricadas del pedido #${order.id}.`, "success");
    }, [products, adjustStock, updateOrder, notify]);

    // --- SMART PRINT WORKFLOW ---
    const confirmPrintProduction = async (type: 'SHEET' | 'THERMAL' | 'MASTER') => {
        const ordersToPrint = activeOrders.filter(o => selectedOrdersForPrint.has(o.id));
        if (ordersToPrint.length === 0) {
            alert("Selecciona al menos un pedido.");
            return;
        }
        
        if (type === 'SHEET') {
            printProductionSummary(ordersToPrint, settings, products);
            setPrintModalOpen(false);
        } else if (type === 'MASTER') {
            if (!btDevice) { notify("Error", "Conecta la impresora Bluetooth.", "error"); return; }
            printProductionMasterList(ordersToPrint, settings, products, sendBtData);
            setPrintModalOpen(false);
        } else {
            // THERMAL INDIVIDUAL TICKETS FLOW
            if (!btDevice) {
                notify("Error", "Conecta la impresora Bluetooth en Configuración.", "error");
                return;
            }
            
            // 1. Print Individual Tickets (QR) with 10s Delay & virtual stock allocation across orders
            const virtualProducts: Product[] = products.map(p => ({
                ...p,
                variants: p.variants ? p.variants.map(v => ({ ...v })) : undefined
            }));

            for (let i = 0; i < ordersToPrint.length; i++) {
                const order = ordersToPrint[i];
                await printProductionTicket(order, settings, virtualProducts, sendBtData);

                // Deduct virtually picked warehouse stock so subsequent tickets don't double-count bodega!
                order.items.forEach(item => {
                    const vp = virtualProducts.find(p => p.id === item.id);
                    if (!vp) return;
                    if (item.variantId && vp.variants) {
                        const vv = vp.variants.find(v => v.id === item.variantId);
                        if (vv) vv.stock = Math.max(0, vv.stock - item.quantity);
                    } else {
                        vp.stock = Math.max(0, vp.stock - item.quantity);
                    }
                });
                
                // Add delay between tickets (except optionally after the very last one, but safer to keep it)
                if (i < ordersToPrint.length - 1) {
                    notify("Enfriando Impresora", `Esperando 10s para siguiente ticket (${i+1}/${ordersToPrint.length})`, "info");
                    await new Promise(r => setTimeout(r, 10000)); 
                } else {
                    // Small delay after last one before prompt
                    await new Promise(r => setTimeout(r, 1000));
                }
            }

            // 2. Ask user for Master List
            setShowMasterListPrompt(true);
        }
    };

    const handleMasterListResponse = (shouldPrint: boolean) => {
        if (shouldPrint) {
            const ordersToPrint = activeOrders.filter(o => selectedOrdersForPrint.has(o.id));
            printProductionMasterList(ordersToPrint, settings, products, sendBtData);
        }
        setPrintModalOpen(false);
        setShowMasterListPrompt(false);
    };

    // --- SCANNER LOGIC ---
    const handleScanSuccess = (decodedId: string) => {
        setIsScannerOpen(false);
        const clean = decodedId.trim().replace(/^#/, '');
        const cleanLower = clean.toLowerCase();
        const order = orders.find(o =>
            o.id === clean ||
            o.id.toLowerCase() === cleanLower ||
            (clean.length >= 4 && o.id.toLowerCase().endsWith(cleanLower))
        );
        
        if (!order) {
            notify("Pedido no encontrado", `No existe ningún pedido con folio "${clean}".`, "error");
            return;
        }

        if (order.status === 'COMPLETED') {
            notify("Pedido completado", `El pedido #${order.id} ya fue entregado anteriormente.`, "info");
            return;
        }

        let nextStatus: any = order.status;
        let action = "";

        if (order.status === 'PENDING') {
            nextStatus = 'IN_PROGRESS';
            action = "Iniciar Producción";
        } else if (order.status === 'IN_PROGRESS') {
            nextStatus = 'READY';
            action = "Marcar como LISTO";
        } else if (order.status === 'READY') {
            // Deliver
            if (confirm(`¿Entregar pedido de ${order.customerName}? Se enviará a caja para cobro.`)) {
                handleDeliverToPOS(order.id);
                return;
            }
            return;
        }

        if (confirm(`Pedido #${order.id} de ${order.customerName}.\n¿${action}?`)) {
            updateOrderStatus(order.id, nextStatus);
            notify("Actualizado", "Estado del pedido actualizado correctamente.", "success");
        }
    };

    // --- DESKTOP DRAG HANDLERS ---
    const handleDragStart = useCallback((e: React.DragEvent, id: string) => {
        e.dataTransfer.setData("orderId", id);
        e.dataTransfer.effectAllowed = "move";
    }, []);

    const handleDragOver = (e: React.DragEvent, status: string) => {
        e.preventDefault();
        setDragOverColumn(status);
    };

    const handleDrop = (e: React.DragEvent, newStatus: string) => {
        e.preventDefault();
        const orderId = e.dataTransfer.getData("orderId");
        setDragOverColumn(null);
        // FIX: Cast string to valid order status
        if (orderId) updateOrderStatus(orderId, newStatus as Order['status']);
    };

    const handleDragLeave = () => setDragOverColumn(null);

    // --- ZERO LATENCY TOUCH HANDLER ---
    // Uses refs and DOM directly. No React state updates during drag.
    const handleTouchStart = useCallback((e: React.TouchEvent, id: string, name: string, element: HTMLElement | null) => {
        if (!element) return;
        if (navigator.vibrate) navigator.vibrate(50);
        
        const touch = e.touches[0];
        
        // 1. Setup Refs
        dragInfoRef.current = { id, originalEl: element };
        
        // 2. DOM Visuals (Immediate)
        element.style.opacity = '0.3';
        element.style.transform = 'scale(0.95)';
        
        // 3. Setup Ghost
        if (ghostRef.current) {
            ghostRef.current.style.opacity = '1';
            ghostRef.current.style.transform = `translate3d(${touch.clientX - 20}px, ${touch.clientY - 20}px, 0) rotate(3deg)`;
            if (ghostTextRef.current) ghostTextRef.current.innerText = name;
        }

        // 4. Lock Scroll
        document.body.style.overflow = 'hidden'; 
        startAutoScroll();
    }, []);

    // Global Listeners (Passive: false)
    useEffect(() => {
        const handleWindowTouchMove = (e: TouchEvent) => {
            // Only active if we have a drag ref
            if (!dragInfoRef.current) return;
            
            e.preventDefault(); // Stop scroll
            const touch = e.touches[0];
            const x = touch.clientX;
            const y = touch.clientY;
            
            // 1. Move Ghost (Fastest possible way)
            if (ghostRef.current) {
                ghostRef.current.style.transform = `translate3d(${x - 20}px, ${y - 20}px, 0) rotate(3deg)`;
            }

            // 2. Hit Test using elementFromPoint (Robust against scrolling)
            const elUnderFinger = document.elementFromPoint(x, y);
            const colEl = elUnderFinger?.closest('[data-column-status]') as HTMLElement | null;
            const foundStatus = colEl?.getAttribute('data-column-status') || null;

            // 3. Highlight Column (Direct DOM)
            if (currentOverColumnRef.current !== foundStatus) {
                // Clear old
                if (currentOverColumnRef.current && currentOverColumnElRef.current) {
                    const el = currentOverColumnElRef.current;
                    el.style.backgroundColor = '';
                    el.style.borderColor = '';
                    el.style.transform = '';
                }
                
                // Set new
                if (foundStatus && colEl) {
                    colEl.style.backgroundColor = 'rgba(99, 102, 241, 0.1)'; // indigo-50
                    colEl.style.borderColor = '#6366f1';
                    colEl.style.transform = 'scale(1.01)';
                    currentOverColumnElRef.current = colEl;
                } else {
                    currentOverColumnElRef.current = null;
                }
                currentOverColumnRef.current = foundStatus;
            }

            // 4. Auto Scroll (Horizontal)
            const screenW = window.innerWidth;
            const edgeZone = 60; 
            if (x < edgeZone) autoScrollSpeedRef.current = -12; 
            else if (x > screenW - edgeZone) autoScrollSpeedRef.current = 12; 
            else autoScrollSpeedRef.current = 0;
        };

        const handleWindowTouchEnd = (e: TouchEvent) => {
            if (!dragInfoRef.current) return;
            
            // 1. Cleanup Visuals
            stopAutoScroll();
            document.body.style.overflow = '';
            if (ghostRef.current) {
                ghostRef.current.style.opacity = '0';
                ghostRef.current.style.transform = 'translate3d(-1000px, -1000px, 0)';
            }
            if (dragInfoRef.current.originalEl) {
                dragInfoRef.current.originalEl.style.opacity = '1';
                dragInfoRef.current.originalEl.style.transform = 'none';
            }
            
            // Cleanup Highlights
            if (currentOverColumnRef.current && currentOverColumnElRef.current) {
                const el = currentOverColumnElRef.current;
                el.style.backgroundColor = '';
                el.style.borderColor = '';
                el.style.transform = '';
            }

            // 2. Logic Drop
            const finalStatus = currentOverColumnRef.current;
            const orderId = dragInfoRef.current.id;
            
            if (finalStatus) {
                const order = orders.find(o => o.id === orderId);
                if (order && order.status !== finalStatus) {
                    // FIX: Cast string status to Order['status']
                    updateOrderStatus(orderId, finalStatus as Order['status']);
                    if (navigator.vibrate) navigator.vibrate([30, 50, 30]);
                }
            }

            // 3. Reset Refs
            dragInfoRef.current = null;
            currentOverColumnRef.current = null;
            currentOverColumnElRef.current = null;
        };

        // Bind with { passive: false } to allow e.preventDefault()
        window.addEventListener('touchmove', handleWindowTouchMove, { passive: false });
        window.addEventListener('touchend', handleWindowTouchEnd);
        window.addEventListener('touchcancel', handleWindowTouchEnd);

        return () => {
            stopAutoScroll();
            window.removeEventListener('touchmove', handleWindowTouchMove);
            window.removeEventListener('touchend', handleWindowTouchEnd);
            window.removeEventListener('touchcancel', handleWindowTouchEnd);
            document.body.style.overflow = ''; 
        };
    }, [orders, updateOrderStatus]);

    return (
        <div className="p-4 md:p-8 pt-20 md:pt-8 md:pl-72 bg-slate-50 dark:bg-slate-950 min-h-screen transition-colors duration-200">
            {/* OPTIMIZED GHOST ELEMENT */}
            <div 
                ref={ghostRef}
                className="fixed top-0 left-0 z-[9999] pointer-events-none p-4 rounded-xl bg-white dark:bg-slate-800 shadow-2xl border-l-4 border-indigo-500 w-56 opacity-0 will-change-transform transition-opacity duration-75"
                style={{ transform: 'translate3d(-1000px, -1000px, 0)' }}
            >
                <h4 ref={ghostTextRef} className="font-bold text-sm line-clamp-1 text-slate-800 dark:text-white">...</h4>
                <p className="text-xs text-slate-500 flex items-center gap-1 font-bold mt-1">
                    <GripVertical className="w-3 h-3"/> Moviendo...
                </p>
            </div>

            {/* SCANNER MODAL */}
            {isScannerOpen && (
                <QrScannerModal onClose={() => setIsScannerOpen(false)} onScanSuccess={handleScanSuccess} />
            )}

            {/* SURPLUS MODAL */}
            {surplusOrder && (
                <SurplusModal 
                    order={surplusOrder} 
                    onClose={() => setSurplusOrder(null)} 
                    onConfirm={handleSaveSurplus} 
                />
            )}

            <div className="max-w-7xl mx-auto h-full flex flex-col">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
                    <div>
                        <h2 className="text-3xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
                            Pedidos y Producción
                            {activeTab === 'LIST' && <span className="text-sm font-normal text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700">{activeOrders.length} Activos</span>}
                        </h2>
                        <p className="text-slate-500 dark:text-slate-400 mt-1">Gestiona el flujo de trabajo desde la orden hasta la entrega.</p>
                    </div>
                    <div className="flex flex-col md:flex-row w-full md:w-auto gap-2">
                        {(activeTab === 'LIST' || activeTab === 'PRODUCTION') && (
                            <>
                                <button
                                    onClick={() => setIsScannerOpen(true)}
                                    className="bg-orange-600 hover:bg-orange-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors"
                                >
                                    <Scan className="w-4 h-4" /> Escanear
                                </button>
                                <button
                                    onClick={handleOpenPrintModal}
                                    className="bg-slate-800 dark:bg-slate-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-2 shadow-sm hover:bg-slate-700 dark:hover:bg-slate-600 transition-colors"
                                >
                                    <ListChecks className="w-4 h-4" /> Generar Orden
                                </button>
                            </>
                        )}
                        <div className="flex bg-white dark:bg-slate-900 rounded-xl p-1 shadow-sm border border-slate-200 dark:border-slate-800 w-full md:w-auto">
                            <button onClick={() => setActiveTab('LIST')} className={`flex-1 px-4 py-2.5 rounded-lg text-sm font-bold transition-all duration-200 whitespace-nowrap ${activeTab === 'LIST' ? 'bg-slate-800 text-white shadow-md' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>Tablero</button>
                            <button onClick={() => setActiveTab('PRODUCTION')} className={`flex-1 px-4 py-2.5 rounded-lg text-sm font-bold transition-all duration-200 flex items-center justify-center gap-1.5 whitespace-nowrap ${activeTab === 'PRODUCTION' ? 'bg-emerald-700 text-white shadow-md' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                                <Layers className="w-4 h-4" /> Producción
                                {productionDemand.filter(r => r.toProduce > 0).length > 0 && (
                                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${activeTab === 'PRODUCTION' ? 'bg-white/20 text-white' : 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300'}`}>
                                        {productionDemand.filter(r => r.toProduce > 0).length}
                                    </span>
                                )}
                            </button>
                            <button onClick={() => setActiveTab('CREATE')} className={`flex-1 px-4 py-2.5 rounded-lg text-sm font-bold transition-all duration-200 flex items-center justify-center gap-1.5 whitespace-nowrap ${activeTab === 'CREATE' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}><Plus className="w-4 h-4" /> Nuevo</button>
                        </div>
                    </div>
                </div>

                {activeTab === 'LIST' && (
                    <>
                        {/* KPI Summary Strip */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
                            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                                <p className="text-[11px] font-bold uppercase text-slate-400">Activos</p>
                                <div className="flex items-baseline justify-between mt-1">
                                    <span className="text-2xl font-black text-slate-800 dark:text-white tabular-nums">{orderKPIs.activeCount}</span>
                                    <span className="text-xs font-bold text-slate-500">${orderKPIs.totalValue.toFixed(0)}</span>
                                </div>
                            </div>
                            <button
                                onClick={() => setBoardFilter(boardFilter === 'DUE_TODAY' ? 'ALL' : 'DUE_TODAY')}
                                className={`text-left p-4 rounded-2xl border shadow-sm transition-all ${boardFilter === 'DUE_TODAY' ? 'bg-red-50 dark:bg-red-900/20 border-red-400' : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-red-300'}`}
                            >
                                <p className="text-[11px] font-bold uppercase text-red-500">Hoy / Atrasados</p>
                                <div className="flex items-baseline justify-between mt-1">
                                    <span className="text-2xl font-black text-red-600 dark:text-red-400 tabular-nums">{orderKPIs.dueTodayCount}</span>
                                    <span className="text-[11px] font-semibold text-slate-400">{boardFilter === 'DUE_TODAY' ? 'Filtro activo' : 'Filtrar'}</span>
                                </div>
                            </button>
                            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                                <p className="text-[11px] font-bold uppercase text-blue-500">En Producción</p>
                                <div className="flex items-baseline justify-between mt-1">
                                    <span className="text-2xl font-black text-slate-800 dark:text-white tabular-nums">{orderKPIs.inProgressCount}</span>
                                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{orderKPIs.inProgressUnits} uds</span>
                                </div>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                                <p className="text-[11px] font-bold uppercase text-emerald-600">Listos p/ Entrega</p>
                                <div className="flex items-baseline justify-between mt-1">
                                    <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{orderKPIs.readyCount}</span>
                                    <span className="text-xs font-bold text-slate-500">${orderKPIs.readyValue.toFixed(0)}</span>
                                </div>
                            </div>
                        </div>

                        {/* Search & Filter Bar */}
                        <div className="flex flex-col sm:flex-row gap-2.5 mb-5">
                            <div className="relative flex-1">
                                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                                <input
                                    type="text"
                                    placeholder="Buscar por cliente, #pedido, producto o nota..."
                                    value={boardSearch}
                                    onChange={(e) => setBoardSearch(e.target.value)}
                                    className="w-full pl-10 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                {boardSearch && (
                                    <button onClick={() => setBoardSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                                        <X className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                            <div className="flex gap-1.5 overflow-x-auto">
                                {([
                                    { id: 'ALL', label: 'Todos' },
                                    { id: 'URGENT', label: 'Urgentes' },
                                    { id: 'DUE_TODAY', label: 'Hoy / Atrasados' },
                                ] as const).map(f => (
                                    <button
                                        key={f.id}
                                        onClick={() => setBoardFilter(f.id)}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${boardFilter === f.id ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'}`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Mobile Column Selector with Live Counts */}
                        <div className="md:hidden grid grid-cols-3 gap-1.5 mb-4 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                            {([
                                { id: 'PENDING', label: 'Pendientes', dot: 'bg-yellow-400' },
                                { id: 'IN_PROGRESS', label: 'Producción', dot: 'bg-blue-500' },
                                { id: 'READY', label: 'Listos', dot: 'bg-emerald-500' },
                            ] as const).map(col => {
                                const count = filteredActiveOrders.filter(o => o.status === col.id).length;
                                const isSel = mobileColumn === col.id;
                                return (
                                    <button
                                        key={col.id}
                                        onClick={() => setMobileColumn(col.id)}
                                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition-all ${isSel ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                                    >
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${isSel ? 'bg-white' : col.dot}`} />
                                        <span className="truncate">{col.label}</span>
                                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${isSel ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                                            {count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex-1 overflow-x-auto pb-24 md:pb-6 -mx-4 px-4 md:mx-0 md:px-0" ref={scrollContainerRef}>
                            <div className="flex flex-col md:flex-row gap-6 md:min-w-[1000px] h-full">
                                {['PENDING', 'IN_PROGRESS', 'READY'].map(status => {
                                    const title = status === 'PENDING' ? 'Pendientes' : status === 'IN_PROGRESS' ? 'En Producción' : 'Listos / Por Entregar';
                                    const colorClass = status === 'PENDING' ? 'border-yellow-400' : status === 'IN_PROGRESS' ? 'border-blue-500' : 'border-emerald-500';
                                    const badgeColor = status === 'PENDING' ? 'bg-yellow-400' : status === 'IN_PROGRESS' ? 'bg-blue-500' : 'bg-emerald-500';
                                    const columnOrders = filteredActiveOrders.filter(o => o.status === status);
                                    const isDesktopOver = dragOverColumn === status;
                                    const isMobileActive = mobileColumn === status;

                                    return (
                                        <div 
                                            key={status}
                                            data-column-status={status}
                                            className={`${isMobileActive ? 'flex' : 'hidden md:flex'} w-full md:flex-1 flex-col rounded-2xl border transition-all duration-200 backdrop-blur-sm ${isDesktopOver ? 'bg-indigo-50 border-indigo-400' : 'bg-slate-100/60 dark:bg-slate-900/30 border-slate-200/70 dark:border-slate-800'}`}
                                            onDragOver={(e) => handleDragOver(e, status)}
                                            onDrop={(e) => handleDrop(e, status)}
                                            onDragLeave={handleDragLeave}
                                        >
                                        <div className="p-4 border-b flex justify-between items-center rounded-t-2xl bg-slate-100 dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 pointer-events-none">
                                            <div className="flex items-center gap-2">
                                                <div className={`w-3 h-3 rounded-full ${badgeColor} shadow-sm`}></div>
                                                <h3 className="font-bold text-slate-700 dark:text-slate-200">{title}</h3>
                                            </div>
                                            <span className="bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 tabular-nums">
                                                {columnOrders.length} · ${columnOrders.reduce((s, o) => s + o.total, 0).toFixed(0)}
                                            </span>
                                        </div>
                                        <div className="p-3 space-y-3 flex-1 overflow-y-auto custom-scrollbar min-h-[200px]">
                                            {columnOrders.map(order => (
                                                <OrderCard 
                                                    key={order.id}
                                                    order={order} 
                                                    statusColor={colorClass}
                                                    onMove={() => updateOrderStatus(order.id, status === 'PENDING' ? 'IN_PROGRESS' : 'READY')} 
                                                    onPrint={() => handlePrintOrder(order)}
                                                    onCancel={() => setOrderToDelete(order.id)}
                                                    onEdit={() => handleEditClick(order)}
                                                    onViewDetail={() => setDetailOrder(order)}
                                                    isReady={status === 'READY'}
                                                    onConvert={() => handleDeliverToPOS(order.id)}
                                                    onDragStart={handleDragStart}
                                                    onTouchStart={handleTouchStart}
                                                    onSurplus={() => setSurplusOrder(order)}
                                                    onRecordBatch={() => handleRecordBatchToStock(order)}
                                                    onCompleteWithoutPOS={status === 'READY' ? () => {
                                                        if (confirm(`¿Marcar el pedido #${order.id} de ${order.customerName} como COMPLETADO sin pasar por POS?\n\nÚsalo solo si ya lo cobraste manualmente en caja. El pedido se conservará en el historial del cliente.`)) {
                                                            updateOrderStatus(order.id, 'COMPLETED');
                                                            notify("Pedido Cerrado", `Pedido #${order.id} marcado como completado.`, "success");
                                                        }
                                                    } : undefined}
                                                />
                                            ))}
                                            {columnOrders.length === 0 && (
                                                <div className="text-center py-10 opacity-40 pointer-events-none">
                                                    <div className="border-2 border-dashed border-slate-300 rounded-xl p-4 inline-block mb-2"><Package className="w-6 h-6 text-slate-400" /></div>
                                                    <p className="text-sm text-slate-500">Arrastra pedidos aquí</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                    </>
                )}

                {/* Print Selection Modal */}
                {printModalOpen && (
                    <div className="fixed inset-0 bg-black/60 z-[100] flex items-end md:items-center justify-center backdrop-blur-sm p-0 md:p-4 animate-[fadeIn_0.2s_ease-out]">
                        <div className="bg-white dark:bg-slate-900 rounded-t-3xl md:rounded-2xl shadow-2xl max-w-lg w-full flex flex-col max-h-[90vh] border border-slate-100 dark:border-slate-800 animate-[slideUp_0.3s_ease-out]">
                            {showMasterListPrompt ? (
                                // SECONDARY FLOW: ASK FOR MASTER LIST
                                <div className="p-8 text-center flex flex-col items-center">
                                    <div className="w-16 h-16 bg-indigo-100 dark:bg-indigo-900/30 rounded-full flex items-center justify-center mb-4">
                                        <Layers className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
                                    </div>
                                    <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2">Tickets Individuales Enviados</h3>
                                    <p className="text-slate-500 mb-6 text-sm">¿Deseas imprimir también la Lista Maestra consolidada para producción?</p>
                                    
                                    <div className="flex gap-3 w-full">
                                        <button onClick={() => handleMasterListResponse(false)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold">No, Gracias</button>
                                        <button onClick={() => handleMasterListResponse(true)} className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold shadow-lg">Sí, Imprimir</button>
                                    </div>
                                </div>
                            ) : (
                                // PRIMARY FLOW: SELECT ORDERS
                                <>
                                    <div className="p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center rounded-t-3xl md:rounded-t-2xl">
                                        <div>
                                            <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                                                <Printer className="w-5 h-5 text-indigo-500" />
                                                Seleccionar Pedidos
                                            </h3>
                                            <p className="text-xs text-slate-500">Calcula automáticamente qué necesitas producir.</p>
                                        </div>
                                        <button onClick={() => setPrintModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                                            <X className="w-5 h-5" />
                                        </button>
                                    </div>

                                    <div className="p-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800">
                                        <p className="text-xs font-bold text-slate-400 uppercase mb-2">Filtros Rápidos</p>
                                        <div className="flex gap-2 overflow-x-auto pb-2">
                                            <button onClick={() => filterPrintSelection('TODAY_CREATED')} className="px-3 py-1.5 bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 rounded-lg text-xs font-bold border border-indigo-100 dark:border-indigo-800 hover:bg-indigo-100 transition-colors whitespace-nowrap">
                                                Creados Hoy
                                            </button>
                                            <button onClick={() => filterPrintSelection('TODAY_DELIVERY')} className="px-3 py-1.5 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-lg text-xs font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-200 transition-colors whitespace-nowrap">
                                                Entrega Hoy
                                            </button>
                                            <button onClick={() => filterPrintSelection('ALL')} className="px-3 py-1.5 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-lg text-xs font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-200 transition-colors whitespace-nowrap">
                                                Seleccionar Todo
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex-1 overflow-y-auto p-2">
                                        {activeOrders.length === 0 ? (
                                            <p className="text-center text-slate-400 text-sm py-10">No hay pedidos disponibles.</p>
                                        ) : (
                                            <div className="space-y-1">
                                                {activeOrders.map(order => (
                                                    <div 
                                                        key={order.id} 
                                                        onClick={() => togglePrintOrder(order.id)}
                                                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${selectedOrdersForPrint.has(order.id) ? 'bg-indigo-50 border-indigo-200 dark:bg-indigo-900/20 dark:border-indigo-800' : 'bg-white border-transparent hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800'}`}
                                                    >
                                                        <div className={`shrink-0 ${selectedOrdersForPrint.has(order.id) ? 'text-indigo-600' : 'text-slate-300'}`}>
                                                            {selectedOrdersForPrint.has(order.id) ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex justify-between">
                                                                <p className="font-bold text-sm text-slate-800 dark:text-white truncate">{order.customerName}</p>
                                                                <span className="text-xs font-mono text-slate-400">#{order.id.slice(-4)}</span>
                                                            </div>
                                                            <div className="flex justify-between items-end mt-1">
                                                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{order.items.length} items • {order.items[0]?.name}...</p>
                                                                {new Date(order.date).toDateString() === new Date().toDateString() && (
                                                                    <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 rounded font-bold">NUEVO</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex gap-2 flex-wrap">
                                        <button 
                                            onClick={() => confirmPrintProduction('SHEET')}
                                            disabled={selectedOrdersForPrint.size === 0}
                                            className="flex-1 py-3 bg-white border border-slate-300 text-slate-700 rounded-xl font-bold hover:bg-slate-100 disabled:opacity-50 flex items-center justify-center gap-2 text-xs"
                                        >
                                            <FileText className="w-4 h-4"/> Hoja Carta
                                        </button>
                                        <button 
                                            onClick={() => confirmPrintProduction('MASTER')}
                                            disabled={selectedOrdersForPrint.size === 0}
                                            className="flex-1 py-3 bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-white rounded-xl font-bold hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2 text-xs"
                                        >
                                            <Layers className="w-4 h-4"/> Lista Maestra
                                        </button>
                                        <button 
                                            onClick={() => confirmPrintProduction('THERMAL')}
                                            disabled={selectedOrdersForPrint.size === 0}
                                            className="flex-[1.5] py-3 bg-slate-900 dark:bg-indigo-600 text-white rounded-xl font-bold hover:opacity-90 disabled:opacity-50 transition-opacity shadow-lg flex items-center justify-center gap-2 text-xs"
                                        >
                                            <Receipt className="w-4 h-4"/> Ticket Térmico
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === 'PRODUCTION' && (() => {
                    const shortageRows = productionDemand.filter(r => r.toProduce > 0);
                    const coveredCount = productionDemand.length - shortageRows.length;
                    const totalUnitsToProduce = shortageRows.reduce((s, r) => s + r.toProduce, 0);
                    const pendingOrders = activeOrders.filter(o => o.status === 'PENDING');
                    const visibleRows = productionFilter === 'SHORTAGE' ? shortageRows : productionDemand;

                    return (
                    <div className="space-y-5 pb-24 md:pb-8 animate-[fadeIn_0.25s_ease-out]">
                        {/* 3-Card Production Summary Strip */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                                <p className="text-[11px] font-bold uppercase text-orange-500">Unidades por Fabricar</p>
                                <p className="text-2xl font-black text-slate-800 dark:text-white mt-1 tabular-nums">{totalUnitsToProduce}</p>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                                <p className="text-[11px] font-bold uppercase text-indigo-500">Productos con Faltante</p>
                                <p className="text-2xl font-black text-slate-800 dark:text-white mt-1 tabular-nums">{shortageRows.length}</p>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                                <p className="text-[11px] font-bold uppercase text-emerald-600">Cubiertos por Bodega</p>
                                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{coveredCount}</p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
                            <div>
                                <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    <Layers className="w-5 h-5 text-emerald-600" /> Consolidado de Producción
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Demanda total de pedidos <strong>Pendientes</strong> y <strong>En Producción</strong> comparada contra tu stock actual en bodega.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                                    <button
                                        onClick={() => setProductionFilter('SHORTAGE')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${productionFilter === 'SHORTAGE' ? 'bg-white dark:bg-slate-700 text-orange-600 dark:text-orange-300 shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}
                                    >
                                        Solo Faltantes ({shortageRows.length})
                                    </button>
                                    <button
                                        onClick={() => setProductionFilter('ALL')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${productionFilter === 'ALL' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}
                                    >
                                        Todos ({productionDemand.length})
                                    </button>
                                </div>
                                {pendingOrders.length > 0 && (
                                    <button
                                        onClick={() => {
                                            if (confirm(`¿Pasar los ${pendingOrders.length} pedidos pendientes a "En Producción"?`)) {
                                                pendingOrders.forEach(o => updateOrderStatus(o.id, 'IN_PROGRESS'));
                                                notify("Producción Iniciada", `${pendingOrders.length} pedidos movidos a En Producción.`, "success");
                                            }
                                        }}
                                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
                                    >
                                        <Play className="w-3.5 h-3.5" /> Iniciar Pendientes ({pendingOrders.length})
                                    </button>
                                )}
                                <button
                                    onClick={handleOpenPrintModal}
                                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
                                >
                                    <Printer className="w-4 h-4" /> Imprimir Hoja / Tickets
                                </button>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
                            {visibleRows.length === 0 ? (
                                <div className="p-12 text-center text-slate-400">
                                    <CheckCircle className="w-12 h-12 mx-auto mb-3 opacity-25 text-emerald-500" />
                                    <p className="font-bold text-slate-700 dark:text-slate-300">
                                        {productionDemand.length === 0 ? 'Todo al día en producción' : 'Sin faltantes por fabricar'}
                                    </p>
                                    <p className="text-xs mt-1">
                                        {productionDemand.length === 0
                                            ? 'No hay pedidos pendientes ni en proceso por fabricar.'
                                            : 'Tu bodega cubre la demanda actual. Cambia el filtro a "Todos" para revisar el detalle.'}
                                    </p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs uppercase font-semibold">
                                            <tr>
                                                <th className="px-5 py-3.5 text-left">Producto</th>
                                                <th className="px-4 py-3.5 text-center">Pedido</th>
                                                <th className="px-4 py-3.5 text-center">En Bodega</th>
                                                <th className="px-4 py-3.5 text-center">Por Fabricar</th>
                                                <th className="px-5 py-3.5 text-left">Pedidos Asociados</th>
                                                <th className="px-5 py-3.5 text-right">Acción</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {visibleRows.map(row => (
                                                <tr key={row.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                                                    <td className="px-5 py-3.5">
                                                        <p className="font-bold text-slate-800 dark:text-white">{row.name}</p>
                                                        {row.variantName && <p className="text-xs text-slate-500">{row.variantName}</p>}
                                                    </td>
                                                    <td className="px-4 py-3.5 text-center font-bold text-slate-700 dark:text-slate-200 tabular-nums">{row.requested}</td>
                                                    <td className="px-4 py-3.5 text-center font-semibold text-slate-500 dark:text-slate-400 tabular-nums">{row.stock}</td>
                                                    <td className="px-4 py-3.5 text-center">
                                                        {row.toProduce > 0 ? (
                                                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-black bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 tabular-nums">
                                                                +{row.toProduce} uds
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400">
                                                                <Check className="w-3 h-3" /> Cubierto
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-3.5">
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {row.orders.map((o, i) => (
                                                                <span key={`${o.id}-${i}`} className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                                                                    {o.customerName} (<strong>{o.qty}</strong>)
                                                                </span>
                                                            ))}
                                                        </div>
                                                    </td>
                                                    <td className="px-5 py-3.5 text-right">
                                                        {row.toProduce > 0 ? (
                                                            <button
                                                                onClick={() => {
                                                                    if (confirm(`¿Ingresar +${row.toProduce} uds de "${row.name}${row.variantName ? ` (${row.variantName})` : ''}" a bodega como lote fabricado?`)) {
                                                                        adjustStock(row.productId, row.toProduce, 'IN', row.variantId, 'Lote Consolidado de Producción');
                                                                        notify("Lote Registrado", `+${row.toProduce} uds de ${row.name} agregadas al inventario.`, "success");
                                                                    }
                                                                }}
                                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors whitespace-nowrap"
                                                            >
                                                                <Plus className="w-3.5 h-3.5" /> Fabricar (+{row.toProduce})
                                                            </button>
                                                        ) : (
                                                            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Listo</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                    );
                })()}

                {/* ... (Create and Edit Modals omitted for brevity, keeping original logic) ... */}
                {activeTab === 'CREATE' && (
                    <div className="flex flex-col lg:flex-row gap-6 h-full overflow-hidden pb-24 md:pb-6 relative">
                        <div className="md:hidden flex border-b border-slate-200 dark:border-slate-800">
                            <button 
                                onClick={() => setMobileCreateStep('CATALOG')} 
                                className={`flex-1 py-3 text-sm font-bold flex items-center justify-center gap-2 ${mobileCreateStep === 'CATALOG' ? 'bg-indigo-50 text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500'}`}
                            >
                                <Search className="w-4 h-4"/> Catálogo
                            </button>
                            <button 
                                onClick={() => setMobileCreateStep('DETAILS')} 
                                className={`flex-1 py-3 text-sm font-bold flex items-center justify-center gap-2 ${mobileCreateStep === 'DETAILS' ? 'bg-indigo-50 text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500'}`}
                            >
                                <FileEdit className="w-4 h-4"/> Detalles ({cart.length})
                            </button>
                        </div>

                        {/* Left: Product Catalog */}
                        <div className={`flex-1 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col overflow-hidden ${mobileCreateStep === 'DETAILS' ? 'hidden md:flex' : 'flex'}`}>
                            <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 space-y-3">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
                                    <input
                                        type="text"
                                        placeholder="Buscar producto para agregar..."
                                        className="w-full pl-10 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white transition-all shadow-sm text-sm"
                                        value={searchTerm}
                                        onChange={e => setSearchTerm(e.target.value)}
                                        autoFocus
                                    />
                                    {searchTerm && (
                                        <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                                            <X className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                                    {createCategories.map(cat => (
                                        <button
                                            key={cat}
                                            onClick={() => setCreateCategory(cat)}
                                            className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${createCategory === cat ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'}`}
                                        >
                                            {cat === 'ALL' ? 'Todos' : cat}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                    {filteredProducts.map(p => {
                                        const inCartQty = cart.filter(i => i.id === p.id).reduce((s, i) => s + i.quantity, 0);
                                        return (
                                            <button 
                                                key={p.id}
                                                onClick={() => addToCart(p)}
                                                className={`relative group p-4 rounded-xl border transition-all text-left flex flex-col h-36 active:scale-95 ${inCartQty > 0 ? 'border-indigo-400 bg-indigo-50/40 dark:bg-indigo-900/20 shadow-sm' : 'border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-500 hover:shadow-md'}`}
                                            >
                                                {inCartQty > 0 && (
                                                    <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center shadow">
                                                        {inCartQty}
                                                    </span>
                                                )}
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center justify-between gap-1 mb-1">
                                                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider truncate">{p.category}</span>
                                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${p.stock > 0 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'}`}>
                                                            {p.stock > 0 ? `Stock: ${p.stock}` : 'Bajo pedido'}
                                                        </span>
                                                    </div>
                                                    <p className="font-bold text-slate-800 dark:text-white text-sm line-clamp-2 leading-tight">{p.name}</p>
                                                </div>
                                                <div className="flex justify-between items-end mt-2">
                                                    <span className="font-bold text-indigo-600 dark:text-indigo-400 text-lg">${p.price}</span>
                                                    <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-400 group-hover:bg-indigo-600 group-hover:text-white flex items-center justify-center transition-colors shadow-sm">
                                                        <Plus className="w-5 h-5" />
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Right: Order Summary Form */}
                        <div className={`w-full lg:w-[400px] bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-800 flex flex-col h-full overflow-hidden ${mobileCreateStep === 'CATALOG' ? 'hidden md:flex' : 'flex'}`}>
                            <div className="p-5 bg-indigo-600 text-white">
                                <h3 className="font-bold text-lg flex items-center gap-2">
                                    <FileText className="w-5 h-5" /> Nueva Orden
                                </h3>
                                <p className="text-indigo-200 text-xs mt-1">Completa los detalles para producción</p>
                            </div>
                            
                            <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Cliente</label>
                                        <div className="relative">
                                            <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                                            <select 
                                                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium dark:text-white"
                                                value={selectedCustomerId}
                                                onChange={(e) => setSelectedCustomerId(e.target.value)}
                                            >
                                                <option value="">Cliente General</option>
                                                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                            </select>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Fecha de Entrega</label>
                                        <input 
                                            type="date" 
                                            min={todayStr}
                                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 text-sm dark:text-white"
                                            value={deliveryDate}
                                            onChange={(e) => setDeliveryDate(e.target.value)}
                                        />
                                        <div className="flex gap-1.5 mt-2 flex-wrap">
                                            {[
                                                { label: 'Hoy', days: 0 },
                                                { label: 'Mañana', days: 1 },
                                                { label: '+3 días', days: 3 },
                                                { label: '+7 días', days: 7 }
                                            ].map(preset => {
                                                const val = addDaysStr(preset.days);
                                                return (
                                                    <button
                                                        key={preset.label}
                                                        type="button"
                                                        onClick={() => setDeliveryDate(val)}
                                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${deliveryDate === val ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'}`}
                                                    >
                                                        {preset.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Prioridad</label>
                                        <div className="grid grid-cols-2 gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setPriority('NORMAL')}
                                                className={`py-2 rounded-xl text-xs font-bold border transition-all ${priority === 'NORMAL' ? 'bg-slate-900 dark:bg-slate-700 text-white border-slate-900 dark:border-slate-600' : 'bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'}`}
                                            >
                                                Normal
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setPriority('HIGH')}
                                                className={`py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 transition-all ${priority === 'HIGH' ? 'bg-red-600 text-white border-red-600 shadow-sm' : 'bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'}`}
                                            >
                                                <Flame className="w-3.5 h-3.5" /> Urgente
                                            </button>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Notas / Instrucciones</label>
                                        <textarea 
                                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 text-sm dark:text-white resize-none"
                                            rows={2}
                                            placeholder="Detalles especiales..."
                                            value={notes}
                                            onChange={(e) => setNotes(e.target.value)}
                                        />
                                    </div>
                                </div>

                                <div className="border-t border-slate-100 dark:border-slate-700 pt-4">
                                    <p className="text-xs font-bold text-slate-400 uppercase mb-2">Productos ({cart.length})</p>
                                    <div className="space-y-2">
                                        {cart.map((item) => (
                                            <div key={item.id} className="flex justify-between items-center bg-slate-50 dark:bg-slate-800 p-2 rounded-lg group">
                                                <div className="flex-1">
                                                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200 line-clamp-1">{item.name}</p>
                                                    <div className="flex items-center gap-2 mt-1">
                                                        <span className="text-xs font-bold bg-white dark:bg-slate-700 px-2 rounded border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300">x{item.quantity}</span>
                                                        {editingItemId === item.id ? (
                                                            <input
                                                                ref={editInputRef}
                                                                type="number"
                                                                value={editPrice}
                                                                onChange={(e) => setEditPrice(e.target.value)}
                                                                onBlur={() => saveEdit(item.id)}
                                                                onKeyDown={(e) => handleEditKeyDown(e, item.id)}
                                                                className="w-16 p-0.5 text-xs border border-indigo-500 rounded text-center outline-none"
                                                            />
                                                        ) : (
                                                            <span 
                                                                className="text-xs text-indigo-600 dark:text-indigo-400 font-medium cursor-pointer hover:underline"
                                                                onClick={() => startEditing(item)}
                                                            >
                                                                ${item.price.toFixed(2)}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <p className="font-bold text-sm text-slate-800 dark:text-white">${(item.price * item.quantity).toFixed(2)}</p>
                                                    <button onClick={() => removeFromCart(item.id)} className="text-slate-400 hover:text-red-500 p-1"><Trash2 className="w-3.5 h-3.5"/></button>
                                                </div>
                                            </div>
                                        ))}
                                        {cart.length === 0 && <p className="text-center text-slate-400 text-sm italic py-4">Agrega productos del catálogo</p>}
                                    </div>
                                </div>
                            </div>

                            <div className="p-5 border-t border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50">
                                <div className="flex justify-between items-center mb-4">
                                    <span className="text-slate-500 font-medium">Total Estimado</span>
                                    <span className="text-2xl font-black text-slate-800 dark:text-white">
                                        ${cart.reduce((sum, i) => sum + (i.price * i.quantity), 0).toFixed(2)}
                                    </span>
                                </div>
                                <button 
                                    onClick={handleCreateOrder}
                                    disabled={cart.length === 0}
                                    className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-200 dark:shadow-none transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                >
                                    Crear Pedido <ArrowRight className="w-5 h-5"/>
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* EDIT ORDER MODAL */}
            {isEditModalOpen && editingOrder && (
                <div className="fixed inset-0 bg-black/60 z-[110] flex items-center justify-center backdrop-blur-sm p-0 md:p-4">
                    <div className="bg-white dark:bg-slate-900 w-full h-full md:h-[90vh] md:max-w-5xl md:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-[fadeIn_0.2s_ease-out]">
                        <div className="flex justify-between items-center p-4 border-b border-slate-100 dark:border-slate-800">
                            <div>
                                <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                                    <Edit2 className="w-5 h-5 text-indigo-500" />
                                    Editar Pedido #{editingOrder.id.slice(-4)}
                                </h3>
                                <p className="text-xs text-slate-500">{editingOrder.customerName}</p>
                            </div>
                            <button onClick={() => setIsEditModalOpen(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full">
                                <X className="w-6 h-6 text-slate-500" />
                            </button>
                        </div>

                        {/* Mobile Tabs */}
                        <div className="md:hidden flex border-b border-slate-200 dark:border-slate-800">
                            <button onClick={() => setEditMobileTab('DETAILS')} className={`flex-1 py-3 text-sm font-bold ${editMobileTab === 'DETAILS' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500'}`}>Detalles ({editCart.length})</button>
                            <button onClick={() => setEditMobileTab('CATALOG')} className={`flex-1 py-3 text-sm font-bold ${editMobileTab === 'CATALOG' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500'}`}>Agregar Productos</button>
                        </div>

                        <div className="flex flex-1 overflow-hidden">
                            {/* LEFT: Catalog (Hidden on Mobile if Details active) */}
                            <div className={`flex-1 border-r border-slate-100 dark:border-slate-800 flex-col bg-slate-50 dark:bg-slate-950 ${editMobileTab === 'DETAILS' ? 'hidden md:flex' : 'flex'}`}>
                                <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-10">
                                    <div className="relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
                                        <input
                                            type="text"
                                            placeholder="Buscar productos..."
                                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 transition-all dark:text-white"
                                            value={editSearchTerm}
                                            onChange={e => setEditSearchTerm(e.target.value)}
                                            autoFocus
                                        />
                                    </div>
                                </div>
                                <div className="flex-1 overflow-y-auto p-4">
                                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                                        {filteredEditProducts.map(p => (
                                            <button 
                                                key={p.id}
                                                onClick={() => addToEditCart(p)}
                                                className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 transition-all text-left flex flex-col h-28 active:scale-95 shadow-sm"
                                            >
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-bold text-sm text-slate-800 dark:text-white line-clamp-2">{p.name}</p>
                                                    <p className="text-[10px] text-slate-500 uppercase mt-1">{p.category}</p>
                                                </div>
                                                <div className="flex justify-between items-end mt-2">
                                                    <span className="font-bold text-indigo-600 dark:text-indigo-400">${p.price}</span>
                                                    <Plus className="w-5 h-5 text-slate-300" />
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* RIGHT: Order Details (Hidden on Mobile if Catalog active) */}
                            <div className={`w-full md:w-[400px] flex flex-col bg-white dark:bg-slate-900 ${editMobileTab === 'CATALOG' ? 'hidden md:flex' : 'flex'}`}>
                                <div className="flex-1 overflow-y-auto p-4 custom-scrollbar space-y-4">
                                    {/* Order Settings */}
                                    <div className="grid grid-cols-2 gap-3 mb-2">
                                        <div>
                                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Fecha Entrega</label>
                                            <input 
                                                type="date" 
                                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                                                value={editingOrder.deliveryDate || ''}
                                                onChange={(e) => setEditingOrder({...editingOrder, deliveryDate: e.target.value})}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Prioridad</label>
                                            <select 
                                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold dark:text-white"
                                                value={editingOrder.priority}
                                                onChange={(e) => setEditingOrder({...editingOrder, priority: e.target.value as any})}
                                            >
                                                <option value="NORMAL">Normal</option>
                                                <option value="HIGH">Alta / Urgente</option>
                                            </select>
                                        </div>
                                    </div>
                                    
                                    <div>
                                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Notas</label>
                                        <textarea 
                                            rows={2}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white resize-none"
                                            value={editingOrder.notes || ''}
                                            onChange={(e) => setEditingOrder({...editingOrder, notes: e.target.value})}
                                        />
                                    </div>

                                    <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
                                        <div className="space-y-2">
                                            {editCart.map((item: CartItem) => (
                                                <div key={item.variantId ? `${item.id}-${item.variantId}` : item.id} className="flex items-center gap-3 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                                                    <div className="flex flex-col items-center gap-1">
                                                        <button onClick={() => updateEditQty(item.id, 1, item.variantId)} className="w-6 h-6 bg-white dark:bg-slate-700 rounded shadow-sm text-slate-500 hover:text-indigo-600 flex items-center justify-center"><Plus className="w-3 h-3"/></button>
                                                        <span className="text-xs font-bold w-6 text-center dark:text-white">{item.quantity}</span>
                                                        <button onClick={() => updateEditQty(item.id, -1, item.variantId)} className="w-6 h-6 bg-white dark:bg-slate-700 rounded shadow-sm text-slate-500 hover:text-red-600 flex items-center justify-center"><Minus className="w-3 h-3"/></button>
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-bold text-slate-800 dark:text-white truncate">{item.name}{item.variantName ? ` (${item.variantName})` : ''}</p>
                                                        <p className="text-xs text-indigo-600 dark:text-indigo-400 font-bold">${item.price}</p>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-sm font-bold text-slate-800 dark:text-white">${(item.price * item.quantity).toFixed(2)}</p>
                                                        <button onClick={() => removeFromEditCart(item.id, item.variantId)} className="text-xs text-red-400 hover:text-red-600 mt-1">Eliminar</button>
                                                    </div>
                                                </div>
                                            ))}
                                            {editCart.length === 0 && <p className="text-center text-slate-400 py-4 text-sm">Sin productos</p>}
                                        </div>
                                    </div>
                                </div>

                                <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                                    <div className="flex justify-between items-center mb-4">
                                        <span className="text-slate-500 font-bold text-sm">Nuevo Total</span>
                                        <span className="text-2xl font-black text-slate-800 dark:text-white">${editCart.reduce((sum, i) => sum + (i.price * i.quantity), 0).toFixed(2)}</span>
                                    </div>
                                    <button 
                                        onClick={handleSaveEditedOrder}
                                        className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg"
                                    >
                                        <Save className="w-5 h-5" /> Guardar Cambios
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Variant Picker Modal (For Create & Edit Order) */}
            {variantPicker && (
                <div className="fixed inset-0 bg-black/60 z-[150] flex items-center justify-center p-4 backdrop-blur-sm animate-[fadeIn_0.2s]">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-sm w-full border border-slate-100 dark:border-slate-800 p-6">
                        <div className="flex justify-between items-center mb-4">
                            <div>
                                <h3 className="font-bold text-slate-800 dark:text-white">{variantPicker.product.name}</h3>
                                <p className="text-xs text-slate-500">Selecciona una variante para el pedido</p>
                            </div>
                            <button onClick={() => setVariantPicker(null)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
                        </div>
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                            {variantPicker.product.variants?.map(v => (
                                <button
                                    key={v.id}
                                    onClick={() => {
                                        if (variantPicker.target === 'CREATE') addToCart(variantPicker.product, v.id);
                                        else addToEditCart(variantPicker.product, v.id);
                                        setVariantPicker(null);
                                    }}
                                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 flex justify-between items-center text-left transition-all"
                                >
                                    <div>
                                        <p className="font-bold text-sm text-slate-800 dark:text-white">{v.name}</p>
                                        <p className="text-xs text-slate-500">Stock: {v.stock}</p>
                                    </div>
                                    <span className="font-bold text-indigo-600 dark:text-indigo-400">${v.price.toFixed(2)}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* ORDER DETAIL MODAL */}
            {detailOrder && (() => {
                const linkedCustomer = customers.find(c => c.id === detailOrder.customerId);
                const statusInfo = detailOrder.status === 'PENDING'
                    ? { label: 'Pendiente', cls: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300' }
                    : detailOrder.status === 'IN_PROGRESS'
                    ? { label: 'En Producción', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' }
                    : { label: 'Listo para Entrega', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' };

                return (
                    <div className="fixed inset-0 bg-black/60 z-[115] flex items-end sm:items-center justify-center backdrop-blur-sm p-0 sm:p-4 animate-[fadeIn_0.2s_ease-out]">
                        <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-xl w-full border border-slate-100 dark:border-slate-800 max-h-[90vh] flex flex-col overflow-hidden">
                            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${statusInfo.cls}`}>{statusInfo.label}</span>
                                        {detailOrder.priority === 'HIGH' && (
                                            <span className="bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 text-[11px] font-bold px-2.5 py-0.5 rounded-full">URGENTE</span>
                                        )}
                                        <span className="text-xs font-mono text-slate-400">#{detailOrder.id}</span>
                                    </div>
                                    <h3 className="text-xl font-black text-slate-800 dark:text-white mt-1.5">{detailOrder.customerName}</h3>
                                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                                        <span>Creado: {new Date(detailOrder.date).toLocaleDateString()}</span>
                                        {detailOrder.deliveryDate && (
                                            <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                                Entrega: {new Date(detailOrder.deliveryDate + (detailOrder.deliveryDate.length === 10 ? 'T12:00:00' : '')).toLocaleDateString()}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <button onClick={() => setDetailOrder(null)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="p-5 overflow-y-auto space-y-4">
                                {linkedCustomer?.phone && (
                                    <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700 text-xs">
                                        <span className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
                                            <Phone className="w-3.5 h-3.5 text-indigo-500" /> {linkedCustomer.phone}
                                        </span>
                                        <div className="flex gap-2">
                                            <a href={`tel:${linkedCustomer.phone}`} className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 text-slate-700 dark:text-white font-bold border border-slate-200 dark:border-slate-600 hover:bg-slate-100">
                                                Llamar
                                            </a>
                                            <a
                                                href={`https://wa.me/${linkedCustomer.phone.replace(/\D/g, '')}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700"
                                            >
                                                WhatsApp
                                            </a>
                                        </div>
                                    </div>
                                )}

                                {detailOrder.notes && (
                                    <div className="bg-amber-50 dark:bg-amber-900/20 p-3 rounded-xl border border-amber-200/70 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-300">
                                        <strong className="uppercase block text-[10px] mb-0.5">Notas / Instrucciones</strong>
                                        {detailOrder.notes}
                                    </div>
                                )}

                                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                                    <table className="w-full text-sm">
                                        <thead className="bg-slate-50 dark:bg-slate-800 text-[11px] uppercase text-slate-500">
                                            <tr>
                                                <th className="px-4 py-2.5 text-left">Producto</th>
                                                <th className="px-3 py-2.5 text-center">Cant.</th>
                                                <th className="px-3 py-2.5 text-center">Bodega</th>
                                                <th className="px-3 py-2.5 text-right">Precio U.</th>
                                                <th className="px-4 py-2.5 text-right">Subtotal</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {detailOrder.items.map((item, idx) => {
                                                const prod = products.find(p => p.id === item.id);
                                                const stockNow = prod
                                                    ? (item.variantId && prod.variants
                                                        ? (prod.variants.find(v => v.id === item.variantId)?.stock ?? 0)
                                                        : prod.stock)
                                                    : 0;
                                                return (
                                                    <tr key={idx}>
                                                        <td className="px-4 py-2.5">
                                                            <p className="font-bold text-slate-800 dark:text-white">{item.name}</p>
                                                            {item.variantName && <p className="text-xs text-slate-500">{item.variantName}</p>}
                                                        </td>
                                                        <td className="px-3 py-2.5 text-center font-bold text-slate-800 dark:text-white">{item.quantity}</td>
                                                        <td className="px-3 py-2.5 text-center">
                                                            <span className={`text-xs font-bold px-2 py-0.5 rounded ${stockNow >= item.quantity ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'}`}>
                                                                {stockNow}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-2.5 text-right text-slate-500">${item.price.toFixed(2)}</td>
                                                        <td className="px-4 py-2.5 text-right font-bold text-slate-800 dark:text-white">${(item.price * item.quantity).toFixed(2)}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl">
                                    <span className="font-bold text-slate-600 dark:text-slate-300">Total del Pedido</span>
                                    <span className="text-2xl font-black text-slate-800 dark:text-white">${detailOrder.total.toFixed(2)}</span>
                                </div>
                            </div>

                            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                                <button
                                    onClick={() => { const o = detailOrder; setDetailOrder(null); handleEditClick(o); }}
                                    className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs flex items-center gap-1.5"
                                >
                                    <Edit2 className="w-4 h-4" /> Editar
                                </button>
                                <button
                                    onClick={() => handlePrintOrder(detailOrder)}
                                    className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs flex items-center gap-1.5"
                                >
                                    <Printer className="w-4 h-4" /> Imprimir
                                </button>
                                <button
                                    onClick={async () => {
                                        try {
                                            const cust = customers.find(c => c.id === detailOrder.customerId);
                                            const { blob, file } = await generateOrderReceiptJpg(detailOrder, cust, settings);
                                            const mode = await shareReceiptViaWhatsApp({
                                                file,
                                                blob,
                                                customerPhone: cust?.phone,
                                                customerName: detailOrder.customerName || cust?.name || 'Cliente General',
                                                folio: detailOrder.id,
                                                total: detailOrder.total,
                                                businessName: settings.name,
                                                kind: 'ORDER'
                                            });
                                            if (mode === 'DOWNLOADED_AND_OPENED') {
                                                notify('Nota JPG lista', 'Se descargó la orden en JPG y se copió al portapapeles. Pégala o adjúntala en WhatsApp.', 'success');
                                            }
                                        } catch (err: any) {
                                            if (err?.name !== 'AbortError') {
                                                notify('Error', 'No se pudo generar la imagen JPG del pedido.', 'error');
                                            }
                                        }
                                    }}
                                    className="px-4 py-2.5 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl font-bold text-xs flex items-center gap-1.5"
                                >
                                    <Share2 className="w-4 h-4" /> WhatsApp (JPG)
                                </button>
                                {detailOrder.status === 'PENDING' && (
                                    <button
                                        onClick={() => { updateOrderStatus(detailOrder.id, 'IN_PROGRESS'); setDetailOrder(null); notify("Producción Iniciada", `Pedido #${detailOrder.id} en producción.`, "success"); }}
                                        className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm"
                                    >
                                        <Play className="w-4 h-4" /> Iniciar Producción
                                    </button>
                                )}
                                {detailOrder.status === 'IN_PROGRESS' && (
                                    <button
                                        onClick={() => { updateOrderStatus(detailOrder.id, 'READY'); setDetailOrder(null); notify("Pedido Listo", `Pedido #${detailOrder.id} listo para entrega.`, "success"); }}
                                        className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm"
                                    >
                                        <Check className="w-4 h-4" /> Marcar Listo
                                    </button>
                                )}
                                {detailOrder.status === 'READY' && (
                                    <button
                                        onClick={() => { const id = detailOrder.id; setDetailOrder(null); handleDeliverToPOS(id); }}
                                        className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm"
                                    >
                                        <CheckCircle className="w-4 h-4" /> Entregar y Cobrar en POS
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Delete Confirmation Modal */}
            {orderToDelete && (
                <div className="fixed inset-0 bg-black/60 z-[120] flex items-center justify-center backdrop-blur-sm p-4 animate-[fadeIn_0.2s_ease-out]">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl max-w-sm w-full p-6 border border-slate-100 dark:border-slate-800 text-center">
                        <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mx-auto mb-4">
                            <AlertTriangle className="w-8 h-8" />
                        </div>
                        <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-2">¿Eliminar Pedido?</h3>
                        <p className="text-sm text-slate-500 mb-6">Esta acción no se puede deshacer.</p>
                        <div className="flex gap-3">
                            <button onClick={() => setOrderToDelete(null)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold">Cancelar</button>
                            <button onClick={confirmDeleteOrder} className="flex-[2] py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 shadow-lg">Sí, Eliminar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};