import { BusinessSettings, Customer, Order, Transaction } from '../types';
import { sanitizeImageUrl } from './security';

interface ReceiptLineItem {
  name: string;
  variantName?: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface ReceiptRenderParams {
  kind: 'SALE' | 'ORDER';
  title: string;
  folio: string;
  dateStr: string;
  deliveryDateStr?: string;
  statusLabel: string;
  statusTone: 'paid' | 'partial' | 'pending';
  customerName: string;
  customerPhone?: string;
  notes?: string;
  items: ReceiptLineItem[];
  subtotal: number;
  discount: number;
  taxAmount: number;
  shipping: number;
  total: number;
  paymentMethodLabel?: string;
  signatureDataUrl?: string;
  signedByName?: string;
  settings: BusinessSettings;
}

const loadImageSafe = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
};

const wrapTextLines = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] => {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
};

const renderReceiptToJpg = async (
  params: ReceiptRenderParams
): Promise<{ blob: Blob; file: File }> => {
  const W = 800;
  const SCALE = 2;
  const PAD = 44;
  const INNER_W = W - PAD * 2;

  // Measure height dynamically first using an offscreen measurement canvas
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = '600 16px Inter, system-ui, -apple-system, sans-serif';

  const itemHeights = params.items.map((item) => {
    const label = item.variantName ? `${item.name} (${item.variantName})` : item.name;
    const lines = wrapTextLines(mctx, label, 350);
    return Math.max(40, lines.length * 22 + 16);
  });

  const notesLines = params.notes
    ? wrapTextLines(mctx, params.notes, INNER_W - 28)
    : [];
  const footerLines = params.settings.receiptFooter
    ? wrapTextLines(mctx, params.settings.receiptFooter, INNER_W)
    : [];

  const headerH = 148;
  const infoBoxH = params.deliveryDateStr || params.customerPhone ? 124 : 96;
  const notesH = notesLines.length > 0 ? notesLines.length * 20 + 36 : 0;
  const tableHeaderH = 40;
  const itemsTotalH = itemHeights.reduce((s, h) => s + h, 0);
  const totalsLinesCount =
    1 +
    (params.discount > 0 ? 1 : 0) +
    (params.taxAmount > 0 ? 1 : 0) +
    (params.shipping > 0 ? 1 : 0) +
    1;
  const totalsH = totalsLinesCount * 28 + 38;
  const sigH = params.signatureDataUrl ? 120 : 0;
  const footerH = Math.max(56, footerLines.length * 20 + 44);

  const H =
    PAD +
    headerH +
    20 +
    infoBoxH +
    (notesH > 0 ? notesH + 16 : 0) +
    20 +
    tableHeaderH +
    itemsTotalH +
    20 +
    totalsH +
    (sigH > 0 ? sigH + 16 : 0) +
    footerH +
    PAD;

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);

  // Outer warm background
  ctx.fillStyle = '#F7F6F2';
  ctx.fillRect(0, 0, W, H);

  // White card container
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 20, 20, W - 40, H - 40, 20);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  let y = PAD;

  // Emerald header banner
  ctx.fillStyle = '#0F6E56';
  drawRoundedRect(ctx, PAD, y, INNER_W, headerH, 16);
  ctx.fill();

  const safeLogo = sanitizeImageUrl(params.settings.receiptLogo || params.settings.logo);
  const logoImg = safeLogo ? await loadImageSafe(safeLogo) : null;
  let textStartX = PAD + 24;

  if (logoImg) {
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, PAD + 20, y + 24, 96, 96, 14);
    ctx.fill();
    ctx.clip();
    const ratio = Math.min(84 / logoImg.width, 84 / logoImg.height);
    const dw = logoImg.width * ratio;
    const dh = logoImg.height * ratio;
    ctx.drawImage(
      logoImg,
      PAD + 20 + (96 - dw) / 2,
      y + 24 + (96 - dh) / 2,
      dw,
      dh
    );
    ctx.restore();
    textStartX = PAD + 132;
  }

  // Business name & contact
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 24px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(params.settings.name || 'LuminaPOS', textStartX, y + 48);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = '500 13px Inter, system-ui, -apple-system, sans-serif';
  if (params.settings.address) {
    ctx.fillText(params.settings.address.slice(0, 52), textStartX, y + 74);
  }
  const contactLine = [params.settings.phone, params.settings.email]
    .filter(Boolean)
    .join(' · ');
  if (contactLine) {
    ctx.fillText(contactLine.slice(0, 56), textStartX, y + 96);
  }

  // Right badge: Title + Folio
  ctx.textAlign = 'right';
  ctx.fillStyle = '#A7F3D0';
  ctx.font = '800 12px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(params.title, PAD + INNER_W - 22, y + 42);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 22px monospace';
  ctx.fillText(`#${params.folio.slice(-8)}`, PAD + INNER_W - 22, y + 72);

  // Status pill
  const pillBg =
    params.statusTone === 'paid'
      ? '#10B981'
      : params.statusTone === 'partial'
      ? '#F59E0B'
      : '#EF4444';
  ctx.font = '800 11px Inter, system-ui, -apple-system, sans-serif';
  const pillW = Math.max(88, ctx.measureText(params.statusLabel).width + 24);
  ctx.fillStyle = pillBg;
  drawRoundedRect(ctx, PAD + INNER_W - 22 - pillW, y + 88, pillW, 26, 13);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(params.statusLabel, PAD + INNER_W - 22 - pillW / 2, y + 105);
  ctx.textAlign = 'left';

  y += headerH + 20;

  // Customer & Meta box
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, PAD, y, INNER_W, infoBoxH, 14);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '700 11px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('CLIENTE', PAD + 18, y + 26);
  ctx.fillText('FECHA DE EMISIÓN', PAD + INNER_W / 2 + 12, y + 26);

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 16px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(params.customerName.slice(0, 32), PAD + 18, y + 50);
  ctx.font = '600 14px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(params.dateStr, PAD + INNER_W / 2 + 12, y + 50);

  if (params.customerPhone || params.deliveryDateStr || params.paymentMethodLabel) {
    ctx.fillStyle = '#475569';
    ctx.font = '600 13px Inter, system-ui, -apple-system, sans-serif';
    if (params.customerPhone) {
      ctx.fillText(`Tel: ${params.customerPhone}`, PAD + 18, y + 78);
    } else if (params.paymentMethodLabel) {
      ctx.fillText(`Pago: ${params.paymentMethodLabel}`, PAD + 18, y + 78);
    }
    if (params.deliveryDateStr) {
      ctx.fillStyle = '#0F6E56';
      ctx.font = '700 13px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(`Entrega: ${params.deliveryDateStr}`, PAD + INNER_W / 2 + 12, y + 78);
    } else if (params.paymentMethodLabel && params.customerPhone) {
      ctx.fillText(`Pago: ${params.paymentMethodLabel}`, PAD + INNER_W / 2 + 12, y + 78);
    }
  }

  y += infoBoxH + 16;

  // Optional notes box
  if (notesLines.length > 0) {
    ctx.fillStyle = '#FFFBEB';
    drawRoundedRect(ctx, PAD, y, INNER_W, notesH, 12);
    ctx.fill();
    ctx.strokeStyle = '#FDE68A';
    ctx.stroke();

    ctx.fillStyle = '#92400E';
    ctx.font = '700 11px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText('NOTAS', PAD + 14, y + 20);
    ctx.font = '500 13px Inter, system-ui, -apple-system, sans-serif';
    notesLines.forEach((line, idx) => {
      ctx.fillText(line, PAD + 14, y + 40 + idx * 20);
    });
    y += notesH + 16;
  }

  y += 4;

  // Table header
  ctx.fillStyle = '#0F172A';
  drawRoundedRect(ctx, PAD, y, INNER_W, tableHeaderH, 10);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 12px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('CANT', PAD + 16, y + 25);
  ctx.fillText('DESCRIPCIÓN', PAD + 88, y + 25);
  ctx.textAlign = 'right';
  ctx.fillText('P. UNIT', PAD + INNER_W - 120, y + 25);
  ctx.fillText('IMPORTE', PAD + INNER_W - 16, y + 25);
  ctx.textAlign = 'left';

  y += tableHeaderH;

  // Table rows
  params.items.forEach((item, idx) => {
    const rowH = itemHeights[idx];
    if (idx % 2 === 1) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(PAD, y, INNER_W, rowH);
    }

    ctx.fillStyle = '#0F6E56';
    ctx.font = '800 15px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(`${item.quantity}`, PAD + 18, y + 26);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 15px Inter, system-ui, -apple-system, sans-serif';
    const label = item.variantName ? `${item.name} (${item.variantName})` : item.name;
    const lines = wrapTextLines(ctx, label, 350);
    lines.forEach((line, lIdx) => {
      ctx.fillText(line, PAD + 88, y + 24 + lIdx * 20);
    });

    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748B';
    ctx.font = '500 14px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(`$${item.unitPrice.toFixed(2)}`, PAD + INNER_W - 120, y + 25);

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 15px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(`$${item.total.toFixed(2)}`, PAD + INNER_W - 16, y + 25);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, y + rowH);
    ctx.lineTo(PAD + INNER_W, y + rowH);
    ctx.stroke();

    y += rowH;
  });

  y += 20;

  // Totals box (right-aligned)
  const totalsBoxW = 320;
  const totalsBoxX = PAD + INNER_W - totalsBoxW;
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, totalsBoxX, y, totalsBoxW, totalsH, 14);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  let ty = y + 26;
  const drawTotalRow = (label: string, val: string, bold = false, color = '#334155') => {
    ctx.fillStyle = color;
    ctx.font = `${bold ? '800 18px' : '600 14px'} Inter, system-ui, -apple-system, sans-serif`;
    ctx.fillText(label, totalsBoxX + 18, ty);
    ctx.textAlign = 'right';
    ctx.fillText(val, totalsBoxX + totalsBoxW - 18, ty);
    ctx.textAlign = 'left';
    ty += 28;
  };

  drawTotalRow('Subtotal', `$${params.subtotal.toFixed(2)}`);
  if (params.discount > 0) drawTotalRow('Descuento', `-$${params.discount.toFixed(2)}`, false, '#DC2626');
  if (params.taxAmount > 0) drawTotalRow('Impuestos', `$${params.taxAmount.toFixed(2)}`);
  if (params.shipping > 0) drawTotalRow('Envío', `$${params.shipping.toFixed(2)}`);

  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(totalsBoxX + 16, ty - 14);
  ctx.lineTo(totalsBoxX + totalsBoxW - 16, ty - 14);
  ctx.stroke();

  ty += 6;
  drawTotalRow('TOTAL', `$${params.total.toFixed(2)}`, true, '#0F6E56');

  y += totalsH + 16;

  // Optional delivery signature
  if (params.signatureDataUrl) {
    const safeSig = sanitizeImageUrl(params.signatureDataUrl);
    const sigImg = safeSig ? await loadImageSafe(safeSig) : null;
    if (sigImg) {
      ctx.fillStyle = '#ECFDF5';
      drawRoundedRect(ctx, PAD, y, INNER_W, sigH, 14);
      ctx.fill();
      ctx.strokeStyle = '#A7F3D0';
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, PAD + 16, y + 16, 170, 86, 10);
      ctx.fill();
      const sRatio = Math.min(154 / sigImg.width, 72 / sigImg.height);
      ctx.drawImage(
        sigImg,
        PAD + 24,
        y + 22,
        sigImg.width * sRatio,
        sigImg.height * sRatio
      );

      ctx.fillStyle = '#065F46';
      ctx.font = '800 12px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText('ACUSE DE RECIBIDO FIRMADO', PAD + 204, y + 44);
      if (params.signedByName) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 15px Inter, system-ui, -apple-system, sans-serif';
        ctx.fillText(params.signedByName, PAD + 204, y + 70);
      }
    }
    y += sigH + 16;
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = '500 13px Inter, system-ui, -apple-system, sans-serif';
  footerLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, y + 16 + idx * 20);
  });
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 11px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Generado por ${params.settings.name || 'LuminaPOS'}`,
    W / 2,
    H - PAD + 4
  );

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo generar la imagen JPG'))),
      'image/jpeg',
      0.92
    );
  });

  const safeFolio = params.folio.replace(/[^a-zA-Z0-9_-]/g, '');
  const file = new File([blob], `Nota_${safeFolio}.jpg`, { type: 'image/jpeg' });
  return { blob, file };
};

export const generateTransactionReceiptJpg = async (
  transaction: Transaction,
  customer: Customer | undefined,
  settings: BusinessSettings
): Promise<{ blob: Blob; file: File }> => {
  const pmMap: Record<string, string> = {
    cash: 'Efectivo',
    card: 'Tarjeta',
    transfer: 'Transferencia',
    credit: 'Crédito',
    split: 'Pago Mixto',
  };

  const statusTone =
    transaction.paymentStatus === 'paid'
      ? 'paid'
      : transaction.paymentStatus === 'partial'
      ? 'partial'
      : 'pending';
  const statusLabel =
    transaction.status === 'returned'
      ? 'DEVOLUCIÓN'
      : statusTone === 'paid'
      ? 'PAGADO'
      : statusTone === 'partial'
      ? 'PAGO PARCIAL'
      : 'PENDIENTE';

  return renderReceiptToJpg({
    kind: 'SALE',
    title: 'NOTA DE VENTA',
    folio: transaction.id,
    dateStr: new Date(transaction.date).toLocaleString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    statusLabel,
    statusTone,
    customerName: customer?.name || 'Cliente General',
    customerPhone: customer?.phone,
    items: transaction.items.map((item) => ({
      name: item.name,
      variantName: item.variantName,
      quantity: item.quantity,
      unitPrice: item.price,
      total: item.price * item.quantity,
    })),
    subtotal: transaction.subtotal,
    discount: transaction.discount || 0,
    taxAmount: transaction.taxAmount || 0,
    shipping: transaction.shipping || 0,
    total: transaction.total,
    paymentMethodLabel: pmMap[transaction.paymentMethod] || transaction.paymentMethod,
    signatureDataUrl: transaction.deliverySignature?.imageDataUrl,
    signedByName: transaction.deliverySignature?.signedByName,
    settings,
  });
};

export const generateOrderReceiptJpg = async (
  order: Order,
  customer: Customer | undefined,
  settings: BusinessSettings
): Promise<{ blob: Blob; file: File }> => {
  const statusLabel =
    order.status === 'READY'
      ? 'LISTO'
      : order.status === 'IN_PROGRESS'
      ? 'EN PRODUCCIÓN'
      : order.status === 'COMPLETED'
      ? 'COMPLETADO'
      : 'PENDIENTE';
  const statusTone =
    order.status === 'READY' || order.status === 'COMPLETED'
      ? 'paid'
      : order.status === 'IN_PROGRESS'
      ? 'partial'
      : 'pending';

  return renderReceiptToJpg({
    kind: 'ORDER',
    title: 'ORDEN DE PEDIDO',
    folio: order.id,
    dateStr: new Date(order.date).toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    deliveryDateStr: order.deliveryDate
      ? new Date(order.deliveryDate + (order.deliveryDate.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('es-MX', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : undefined,
    statusLabel,
    statusTone,
    customerName: order.customerName || customer?.name || 'Cliente General',
    customerPhone: customer?.phone,
    notes: order.notes,
    items: order.items.map((item) => ({
      name: item.name,
      variantName: item.variantName,
      quantity: item.quantity,
      unitPrice: item.price,
      total: item.price * item.quantity,
    })),
    subtotal: order.total,
    discount: 0,
    taxAmount: 0,
    shipping: 0,
    total: order.total,
    settings,
  });
};

export const shareReceiptViaWhatsApp = async (opts: {
  file: File;
  blob: Blob;
  customerPhone?: string;
  customerName: string;
  folio: string;
  total: number;
  businessName: string;
  kind: 'SALE' | 'ORDER';
}): Promise<'SHARED' | 'DOWNLOADED_AND_OPENED'> => {
  const docLabel = opts.kind === 'SALE' ? 'Nota de Venta' : 'Orden de Pedido';
  const message = `Hola ${opts.customerName}, te compartimos tu ${docLabel} #${opts.folio.slice(-8)} de ${opts.businessName || 'nuestro negocio'} por $${opts.total.toFixed(2)}.`;

  // 1. Mobile only: Web Share Level 2 (attaches the actual JPG file directly to WhatsApp app)
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const nav = navigator as any;
  if (isMobile && typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [opts.file] })) {
    try {
      await nav.share({
        title: `${docLabel} #${opts.folio.slice(-8)}`,
        text: message,
        files: [opts.file],
      });
      return 'SHARED';
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw err;
      }
    }
  }

  // 2. Desktop: Download JPG + copy image to clipboard + open WhatsApp Web directly
  const url = URL.createObjectURL(opts.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = opts.file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  if (navigator.clipboard && typeof (window as any).ClipboardItem !== 'undefined') {
    try {
      const imgBitmap = await createImageBitmap(opts.blob);
      const pngCanvas = document.createElement('canvas');
      pngCanvas.width = imgBitmap.width;
      pngCanvas.height = imgBitmap.height;
      const pctx = pngCanvas.getContext('2d');
      if (pctx) {
        pctx.drawImage(imgBitmap, 0, 0);
        const pngBlob: Blob | null = await new Promise((res) =>
          pngCanvas.toBlob((b) => res(b), 'image/png')
        );
        if (pngBlob) {
          const item = new (window as any).ClipboardItem({ 'image/png': pngBlob });
          await navigator.clipboard.write([item]);
        }
      }
    } catch {
      // Clipboard image write is best-effort
    }
  }

  const rawDigits = (opts.customerPhone || '').replace(/\D/g, '');
  const phone = rawDigits.length === 10 ? `52${rawDigits}` : rawDigits;
  const waWebUrl = phone
    ? `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`
    : `https://web.whatsapp.com/send?text=${encodeURIComponent(message)}`;
  window.open(waWebUrl, '_blank', 'noopener,noreferrer');

  return 'DOWNLOADED_AND_OPENED';
};
