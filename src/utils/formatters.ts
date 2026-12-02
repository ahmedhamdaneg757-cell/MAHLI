import { AppSettings, Invoice } from '../types/sahl';

export function formatMoney(val: number): string {
  const num = Number.isFinite(val) ? val : 0;
  return num.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function formatMoneyFixed(val: number): string {
  const num = Number.isFinite(val) ? val : 0;
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatAccountBalanceWithSide(val: number): string {
  const num = Number.isFinite(val) ? Number(val.toFixed(2)) : 0;
  if (Math.abs(num) < 0.005) return '0.00';
  if (num > 0) return `${formatMoneyFixed(num)} (عليه)`;
  return `${formatMoneyFixed(Math.abs(num))} (ليه)`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatItemLocation(
  item?: { locationColumn?: string; locationShelf?: string } | null,
  style: 'full' | 'compact' = 'full'
): string {
  const col = (item?.locationColumn || '').trim();
  const shelf = (item?.locationShelf || '').trim();
  if (!col && !shelf) return '';
  if (style === 'compact') {
    if (col && shelf) return `${col} / ${shelf}`;
    return col || shelf;
  }
  const parts: string[] = [];
  if (col) parts.push(`استاند: ${col}`);
  if (shelf) parts.push(`رف: ${shelf}`);
  return parts.join(' | ');
}

export function matchesItemLocation(
  item: { locationColumn?: string; locationShelf?: string } | null | undefined,
  query: string
): boolean {
  if (!item) return false;
  const q = query.trim().toLowerCase();
  if (!q) return false;
  const col = (item.locationColumn || '').trim().toLowerCase();
  const shelf = (item.locationShelf || '').trim().toLowerCase();
  if (!col && !shelf) return false;
  return (
    col.includes(q) ||
    shelf.includes(q) ||
    formatItemLocation(item, 'full').toLowerCase().includes(q) ||
    formatItemLocation(item, 'compact').toLowerCase().includes(q)
  );
}

export function getInvoiceTypeLabel(type: Invoice['type']): string {
  switch (type) {
    case 'sale':
      return 'بيع';
    case 'purchase':
      return 'شراء';
    case 'sale_return':
      return 'مرتجع بيع';
    case 'purchase_return':
      return 'مرتجع شراء';
    case 'quote':
      return 'عرض أسعار';
    case 'transfer':
      return 'تحويل لمخزن';
    case 'stock_count':
      return 'جرد مخزن';
  }
}

export function getInvoiceBadgeColor(type: Invoice['type']): string {
  switch (type) {
    case 'sale':
      return 'bg-[#0284C7] text-white';
    case 'purchase':
      return 'bg-[#029AE4] text-white';
    case 'sale_return':
      return 'bg-[#029AE4] text-white';
    case 'purchase_return':
      return 'bg-[#882D3A] text-white';
    case 'quote':
      return 'bg-[#0D9488] text-white';
    case 'transfer':
      return 'bg-[#029AE4] text-white';
    case 'stock_count':
      return 'bg-[#029AE4] text-white';
  }
}

export function exportInvoiceToExcel(invoice: Invoice, settings: AppSettings): void {
  const isTransfer = invoice.type === 'transfer';
  const isStockCount = invoice.type === 'stock_count';
  const rowsHtml = invoice.lines
    .map((line, idx) =>
      isTransfer
        ? `
      <tr>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${line.itemCodeNumber}</td>
        <td style="border:1px solid #333;padding:6px;">${line.itemName}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${line.unitName}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${formatMoney(line.quantity)}</td>
      </tr>
    `
        : isStockCount
          ? `
      <tr>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${line.itemCodeNumber}</td>
        <td style="border:1px solid #333;padding:6px;">${line.itemName}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${line.unitName}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${formatMoney(line.availableQty)}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${formatMoney(line.quantity)}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${formatMoney(line.price)}</td>
      </tr>
    `
          : `
      <tr>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #333;padding:6px;">${line.itemName}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${line.quantity} ${line.unitName}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${formatMoney(line.price)}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${formatMoney(line.total)}</td>
      </tr>
    `
    )
    .join('');

  const html = isTransfer
    ? `
    <html dir="rtl" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8" /></head>
      <body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;">
        <table style="border-collapse:collapse;width:600px;">
          <tr><td colspan="5" style="text-align:center;font-size:20px;font-weight:bold;border-bottom:2px solid #000;padding:8px;">${settings.projectName}</td></tr>
          <tr>
            <td style="padding:4px;font-weight:bold;">تحويل لمخزن #</td>
            <td style="padding:4px;">${invoice.invoiceNumber}</td>
            <td style="padding:4px;font-weight:bold;">المخزن</td>
            <td colspan="2" style="padding:4px;">${invoice.warehouseName}</td>
          </tr>
          <tr>
            <td style="padding:4px;font-weight:bold;">تاريخ</td>
            <td style="padding:4px;">${formatDisplayDate(invoice.date)}</td>
            <td style="padding:4px;font-weight:bold;">تحويل إلى</td>
            <td colspan="2" style="padding:4px;">${invoice.toWarehouseName || '-'}</td>
          </tr>
          <tr>
            <td style="padding:4px;font-weight:bold;">المرجع</td>
            <td style="padding:4px;">${invoice.reference || '-'}</td>
            <td style="padding:4px;font-weight:bold;">مستخدم</td>
            <td colspan="2" style="padding:4px;">${invoice.username}</td>
          </tr>
          <tr><td colspan="5" style="height:10px;"></td></tr>
          <tr style="background:#f3f4f6;font-weight:bold;">
            <td style="border:1px solid #333;padding:6px;text-align:center;">م</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">رقم صنف</td>
            <td style="border:1px solid #333;padding:6px;">اسم الصنف</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">الوحدة</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">الكمية</td>
          </tr>
          ${rowsHtml}
        </table>
      </body>
    </html>
  `
    : isStockCount
      ? `
    <html dir="rtl" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8" /></head>
      <body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;">
        <table style="border-collapse:collapse;width:700px;">
          <tr><td colspan="7" style="text-align:center;font-size:20px;font-weight:bold;border-bottom:2px solid #000;padding:8px;">${settings.projectName}</td></tr>
          <tr>
            <td style="padding:4px;font-weight:bold;">جرد مخزن #</td>
            <td style="padding:4px;">${invoice.invoiceNumber}</td>
            <td style="padding:4px;font-weight:bold;">المخزن</td>
            <td colspan="4" style="padding:4px;">${invoice.warehouseName}</td>
          </tr>
          <tr>
            <td style="padding:4px;font-weight:bold;">تاريخ</td>
            <td style="padding:4px;">${formatDisplayDate(invoice.date)}</td>
            <td style="padding:4px;font-weight:bold;">المرجع</td>
            <td colspan="2" style="padding:4px;">${invoice.reference || '-'}</td>
            <td style="padding:4px;font-weight:bold;">مستخدم</td>
            <td style="padding:4px;">${invoice.username}</td>
          </tr>
          <tr><td colspan="7" style="height:10px;"></td></tr>
          <tr style="background:#f3f4f6;font-weight:bold;">
            <td style="border:1px solid #333;padding:6px;text-align:center;">م</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">رقم صنف</td>
            <td style="border:1px solid #333;padding:6px;">اسم الصنف</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">الوحدة</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">المتاح</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">الكمية</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">سعر الشراء</td>
          </tr>
          ${rowsHtml}
        </table>
      </body>
    </html>
  `
        : `
    <html dir="rtl" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8" /></head>
      <body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;">
        <table style="border-collapse:collapse;width:600px;">
          <tr><td colspan="5" style="text-align:center;font-size:20px;font-weight:bold;border-bottom:2px solid #000;padding:8px;">${settings.projectName}</td></tr>
          <tr>
            <td style="padding:4px;font-weight:bold;">${getInvoiceTypeLabel(invoice.type)} #</td>
            <td style="padding:4px;">${invoice.invoiceNumber}</td>
            <td style="padding:4px;font-weight:bold;">المخزن</td>
            <td colspan="2" style="padding:4px;">${invoice.warehouseName}</td>
          </tr>
          <tr>
            <td style="padding:4px;font-weight:bold;">تاريخ</td>
            <td style="padding:4px;">${formatDisplayDate(invoice.date)}</td>
            <td style="padding:4px;font-weight:bold;">${invoice.type === 'quote' && invoice.validUntil ? 'صالح حتى' : 'مندوب'}</td>
            <td colspan="2" style="padding:4px;">${invoice.type === 'quote' && invoice.validUntil ? formatDisplayDate(invoice.validUntil) : invoice.salesRepName || '-'}</td>
          </tr>
          <tr>
            <td style="padding:4px;font-weight:bold;">${invoice.type === 'quote' ? 'العميل / الجهة' : 'الحساب'}</td>
            <td style="padding:4px;">${invoice.accountName || (invoice.type === 'quote' ? 'عميل عرض أسعار' : 'عميل نقدى')}</td>
            <td style="padding:4px;font-weight:bold;">مستخدم</td>
            <td colspan="2" style="padding:4px;">${invoice.username}</td>
          </tr>
          <tr><td colspan="5" style="height:10px;"></td></tr>
          <tr style="background:#f3f4f6;font-weight:bold;">
            <td style="border:1px solid #333;padding:6px;text-align:center;">م</td>
            <td style="border:1px solid #333;padding:6px;">الصنف</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">الكمية</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">السعر</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">الإجمالى</td>
          </tr>
          ${rowsHtml}
          ${
            invoice.type === 'quote'
              ? `
          <tr>
            <td colspan="2"></td>
            <td colspan="2" style="border:1px solid #333;padding:6px;">الإجمالى</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">${formatMoney(invoice.subtotal)}</td>
          </tr>
          ${
            invoice.discountAmount > 0
              ? `<tr>
            <td colspan="2"></td>
            <td colspan="2" style="border:1px solid #333;padding:6px;">الخصم</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">${formatMoney(invoice.discountAmount)}</td>
          </tr>`
              : ''
          }
          <tr>
            <td colspan="2"></td>
            <td colspan="2" style="border:1px solid #333;padding:6px;font-weight:bold;">صافى عرض الأسعار</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;font-weight:bold;">${formatMoney(invoice.netTotal)}</td>
          </tr>
          `
              : `
          <tr>
            <td colspan="2"></td>
            <td colspan="2" style="border:1px solid #333;padding:6px;font-weight:bold;">الصافى</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;font-weight:bold;">${formatMoney(invoice.netTotal)}</td>
          </tr>
          <tr>
            <td colspan="2"></td>
            <td colspan="2" style="border:1px solid #333;padding:6px;">المدفوع</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">${formatMoneyFixed(invoice.tenderedAmount !== undefined ? invoice.tenderedAmount : invoice.paidAmount)}</td>
          </tr>
          ${
            invoice.tenderedAmount !== undefined &&
            Number((invoice.changeAmount ?? invoice.tenderedAmount - invoice.netTotal).toFixed(2)) > 0.009
              ? `<tr>
            <td colspan="2"></td>
            <td colspan="2" style="border:1px solid #333;padding:6px;">الباقى للعميل</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">${formatMoneyFixed(Number((invoice.changeAmount ?? invoice.tenderedAmount - invoice.netTotal).toFixed(2)))}</td>
          </tr>`
              : invoice.tenderedAmount !== undefined &&
                  Number((invoice.changeAmount ?? invoice.tenderedAmount - invoice.netTotal).toFixed(2)) < -0.009
                ? `<tr>
            <td colspan="2"></td>
            <td colspan="2" style="border:1px solid #333;padding:6px;font-weight:bold;color:#be123c;">المتبقى على العميل</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;font-weight:bold;color:#be123c;">${formatMoneyFixed(Math.abs(Number((invoice.changeAmount ?? invoice.tenderedAmount - invoice.netTotal).toFixed(2))))}</td>
          </tr>`
                : ''
          }
          <tr>
            <td colspan="2"></td>
            <td colspan="2" style="border:1px solid #333;padding:6px;">الرصيد السابق</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">${formatAccountBalanceWithSide(invoice.previousBalance)}</td>
          </tr>
          <tr>
            <td colspan="2"></td>
            <td colspan="2" style="border:1px solid #333;padding:6px;">الرصيد الحالى</td>
            <td style="border:1px solid #333;padding:6px;text-align:center;">${formatAccountBalanceWithSide(
              invoice.type === 'sale' &&
                invoice.paymentMethod === 'cash' &&
                invoice.tenderedAmount !== undefined &&
                invoice.tenderedAmount < invoice.netTotal &&
                Math.abs((invoice.currentBalance || 0) - (invoice.previousBalance || 0)) < 0.005
                ? Number(
                    (
                      (invoice.previousBalance || 0) +
                      (invoice.netTotal - Math.max(0, invoice.tenderedAmount))
                    ).toFixed(2)
                  )
                : invoice.currentBalance
            )}</td>
          </tr>
          `
          }
          <tr><td colspan="5" style="text-align:center;padding:12px;font-size:15px;border-top:2px solid #000;">${invoice.type === 'quote' ? 'يسعدنا تقديم عرض الأسعار هذا ونأمل أن ينال رضاكم' : 'شكرا لزيارتكم'}</td></tr>
          <tr><td colspan="5" style="text-align:center;font-size:12px;">${settings.contactLines.filter(Boolean).join(' - ')}</td></tr>
        </table>
      </body>
    </html>
  `;

  const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sahl-${invoice.type}-${invoice.invoiceNumber}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportTableToExcel(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const thead = `<tr>${headers.map((h) => `<th style="border:1px solid #333;background:#16a34a;color:#fff;padding:6px;">${h}</th>`).join('')}</tr>`;
  const tbody = rows
    .map(
      (r) =>
        `<tr>${r.map((cell) => `<td style="border:1px solid #ccc;padding:5px;">${cell ?? ''}</td>`).join('')}</tr>`
    )
    .join('');

  const html = `<html dir="rtl"><head><meta charset="UTF-8"/></head><body style="font-family:Tahoma,sans-serif;direction:rtl;"><table style="border-collapse:collapse;">${thead}${tbody}</table></body></html>`;
  const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
