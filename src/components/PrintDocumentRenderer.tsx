import React from 'react';
import type {
  AppSettings,
  CustomPrintTemplate,
  Invoice,
  TreasuryTransaction,
} from '../types/sahl';
import {
  formatAccountBalanceWithSide,
  formatDisplayDate,
  formatMoney,
  formatMoneyFixed,
  getInvoiceTypeLabel,
} from '../utils/formatters';
import {
  interpolateTemplateTags,
  numberToArabicWords,
} from '../utils/printTemplates';

interface Props {
  settings: AppSettings;
  template: CustomPrintTemplate;
  invoice?: Invoice;
  voucher?: {
    tx: TreasuryTransaction;
    afterBalance: number | null;
  };
  compactPreview?: boolean;
}

export function PrintDocumentRenderer({
  settings,
  template,
  invoice,
  voucher,
  compactPreview = false,
}: Props) {
  const accent = template.accentColor || '#2D2D2D';
  const widthClass =
    template.paperWidth === '80mm'
      ? 'w-full max-w-[330px]'
      : template.paperWidth === 'a5'
        ? 'w-full max-w-[520px]'
        : 'w-full max-w-[680px]';

  const paddingClass =
    template.paperWidth === '80mm'
      ? 'p-4'
      : compactPreview
        ? 'p-5'
        : 'p-6';

  if (voucher) {
    const { tx, afterBalance } = voucher;
    const isReceipt = tx.type === 'receipt';
    const docTitle = template.documentTitle || (isReceipt ? 'سند قبض' : 'سند صرف');
    const amountWords = numberToArabicWords(tx.amount);
    const interpolatedHeader = interpolateTemplateTags(template.customHeaderTags, {
      id: String(tx.movementNumber),
      reference: tx.reference || '-',
      date: formatDisplayDate(tx.date),
      accountTitle: tx.accountName || '-',
      subtotal: formatMoney(tx.amount),
      discount: '0',
      netTotal: formatMoney(tx.amount),
      amountWords,
    });
    const interpolatedFooter = interpolateTemplateTags(template.customFooterTags, {
      id: String(tx.movementNumber),
      reference: tx.reference || '-',
      date: formatDisplayDate(tx.date),
      accountTitle: tx.accountName || '-',
      subtotal: formatMoney(tx.amount),
      discount: '0',
      netTotal: formatMoney(tx.amount),
      amountWords,
    });

    return (
      <div
        dir="rtl"
        className={`${widthClass} mx-auto bg-white text-slate-900 ${paddingClass} border border-slate-200 shadow-sm space-y-4`}
      >
        {template.headerGreeting && (
          <div className="text-center text-xs font-semibold text-slate-600">
            {template.headerGreeting}
          </div>
        )}

        {template.baseTemplateId === 'Small Receipt' ? (
          <div className="text-center border-b-2 border-black pb-2 space-y-1">
            <h2 className="text-xl font-bold">{settings.projectName}</h2>
            <div className="text-sm font-bold">{docTitle}</div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-4 border-b-2 pb-3" style={{ borderColor: accent }}>
            {template.showLogoBadge ? (
              <div
                className="px-5 py-3 text-white font-bold text-xl tracking-wide shrink-0"
                style={{ backgroundColor: accent }}
              >
                {docTitle}
              </div>
            ) : (
              <h2 className="text-2xl font-bold" style={{ color: accent }}>
                {docTitle}
              </h2>
            )}
            <div className="text-left space-y-0.5">
              <div className="text-lg font-bold text-slate-900">{settings.projectName}</div>
              {template.showContactLines &&
                settings.contactLines.filter(Boolean).map((line, i) => (
                  <div key={i} className="text-[11px] text-slate-600">
                    {line}
                  </div>
                ))}
            </div>
          </div>
        )}

        {interpolatedHeader && (
          <div className="text-xs bg-slate-50 border border-slate-200 px-3 py-1.5 whitespace-pre-wrap">
            {interpolatedHeader}
          </div>
        )}

        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs bg-slate-100 p-3 border border-slate-200">
          <div className="flex justify-between">
            <span className="font-bold">رقم الحركة</span>
            <span className="font-mono-num font-bold">{tx.movementNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-bold">التاريخ</span>
            <span className="font-mono-num">{formatDisplayDate(tx.date)}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-bold">الوقت</span>
            <span className="font-mono-num">{tx.time}</span>
          </div>
          {template.showUsername && (
            <div className="flex justify-between">
              <span className="font-bold">المستخدم</span>
              <span>{tx.username}</span>
            </div>
          )}
        </div>

        <div className="space-y-2 text-xs">
          <div
            className="flex items-center justify-between px-4 py-2.5 border"
            style={{ backgroundColor: '#F8FAFC', borderColor: accent }}
          >
            <span className="font-bold text-sm">المبلغ</span>
            <span className="text-xl font-extrabold font-mono-num" style={{ color: accent }}>
              {formatMoneyFixed(tx.amount)}
            </span>
          </div>
          {template.showAmountInWords && (
            <div className="text-xs text-slate-700 bg-slate-50 px-3 py-1.5 border border-slate-200">
              <span className="font-bold">فقط وقدره: </span>
              <span>{amountWords}</span>
            </div>
          )}
          {template.showAccountDetails && tx.accountName && (
            <div className="flex justify-between border-b border-slate-200 pb-1">
              <span className="font-bold">الحساب</span>
              <span className="font-semibold">{tx.accountName}</span>
            </div>
          )}
          {template.showBalanceSummary && afterBalance !== null && (
            <div className="flex justify-between border-b border-slate-200 pb-1">
              <span className="font-bold">الرصيد الحالى</span>
              <span className="font-mono-num font-bold">
                {formatMoney(Math.abs(afterBalance))}{' '}
                {afterBalance === 0 ? '' : afterBalance > 0 ? 'عليه' : 'له'}
              </span>
            </div>
          )}
          {tx.category && (
            <div className="flex justify-between border-b border-slate-200 pb-1">
              <span className="font-bold">{isReceipt ? 'بند الإيراد' : 'بند المصروف'}</span>
              <span>{tx.category}</span>
            </div>
          )}
          {tx.safeName && (
            <div className="flex justify-between border-b border-slate-200 pb-1">
              <span className="font-bold">الخزينة / طريقة السداد</span>
              <span>{tx.safeName}</span>
            </div>
          )}
          {tx.reference && (
            <div className="flex justify-between border-b border-slate-200 pb-1">
              <span className="font-bold">المرجع</span>
              <span className="font-mono-num">{tx.reference}</span>
            </div>
          )}
          {tx.notes && (
            <div className="flex justify-between border-b border-slate-200 pb-1">
              <span className="font-bold">ملاحظات</span>
              <span>{tx.notes}</span>
            </div>
          )}
        </div>

        {interpolatedFooter && (
          <div className="text-xs bg-slate-50 border border-slate-200 px-3 py-1.5 whitespace-pre-wrap">
            {interpolatedFooter}
          </div>
        )}

        <div className="text-center border-t border-slate-300 pt-3 space-y-1">
          {template.footerMessage && (
            <div className="text-sm font-bold" style={{ color: accent }}>
              {template.footerMessage}
            </div>
          )}
          {template.baseTemplateId === 'Small Receipt' &&
            template.showContactLines &&
            settings.contactLines.filter(Boolean).map((line, i) => (
              <div key={i} className="text-[11px] text-slate-600">
                {line}
              </div>
            ))}
        </div>
      </div>
    );
  }

  if (!invoice) return null;

  const isTransfer = invoice.type === 'transfer';
  const isStockCount = invoice.type === 'stock_count';
  const isQuote = invoice.type === 'quote';
  const isNonFinancial = isTransfer || isStockCount;
  const docTitle = template.documentTitle || getInvoiceTypeLabel(invoice.type);
  const amountWords = numberToArabicWords(invoice.netTotal);

  const interpolatedHeader = interpolateTemplateTags(template.customHeaderTags, {
    id: String(invoice.invoiceNumber),
    reference: invoice.reference || '-',
    date: formatDisplayDate(invoice.date),
    accountTitle: invoice.accountName || '-',
    subtotal: formatMoneyFixed(invoice.subtotal),
    discount: formatMoneyFixed(invoice.discountAmount),
    netTotal: formatMoneyFixed(invoice.netTotal),
    amountWords,
  });

  const interpolatedFooter = interpolateTemplateTags(template.customFooterTags, {
    id: String(invoice.invoiceNumber),
    reference: invoice.reference || '-',
    date: formatDisplayDate(invoice.date),
    accountTitle: invoice.accountName || '-',
    subtotal: formatMoneyFixed(invoice.subtotal),
    discount: formatMoneyFixed(invoice.discountAmount),
    netTotal: formatMoneyFixed(invoice.netTotal),
    amountWords,
  });

  // Template: Small Receipt (matches Screenshot 4_95ac181b.jpg)
  if (template.baseTemplateId === 'Small Receipt') {
    return (
      <div
        dir="rtl"
        className="w-full max-w-[330px] mx-auto bg-white text-slate-900 p-4 border border-slate-200 shadow-sm space-y-3 text-xs"
      >
        {template.headerGreeting && (
          <div className="text-center font-semibold text-slate-600">{template.headerGreeting}</div>
        )}
        <div className="text-center border-b-2 border-black pb-2">
          <h2 className="text-xl font-bold">{settings.projectName}</h2>
          {isQuote && <div className="font-bold mt-0.5">{docTitle}</div>}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-b border-slate-300 pb-2 text-[11px]">
          <div className="flex justify-between">
            <span className="font-bold">{docTitle} #</span>
            <span className="font-mono-num">{invoice.invoiceNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-bold">{isTransfer ? 'من مخزن' : 'المخزن'}</span>
            <span>{invoice.warehouseName}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-bold">تاريخ</span>
            <span className="font-mono-num">{formatDisplayDate(invoice.date)}</span>
          </div>
          {template.showSalesRep && !isNonFinancial && (
            <div className="flex justify-between">
              <span className="font-bold">مندوب</span>
              <span>{invoice.salesRepName || '-'}</span>
            </div>
          )}
          {template.showAccountDetails && !isNonFinancial && (
            <div className="flex justify-between">
              <span className="font-bold">{isQuote ? 'العميل' : 'العميل'}</span>
              <span className="truncate max-w-[95px]">{invoice.accountName}</span>
            </div>
          )}
          {template.showUsername && (
            <div className="flex justify-between">
              <span className="font-bold">مستخدم</span>
              <span>{invoice.username}</span>
            </div>
          )}
        </div>

        {interpolatedHeader && (
          <div className="text-[11px] bg-slate-50 border border-slate-200 p-1.5 whitespace-pre-wrap">
            {interpolatedHeader}
          </div>
        )}

        <table className="w-full text-[11px] border-collapse border border-black">
          <thead>
            <tr className="bg-slate-100 border-b border-black font-bold">
              <th className="p-1 border-l border-black">م</th>
              <th className="p-1 border-l border-black text-right">الصنف</th>
              <th className="p-1 border-l border-black">الكمية</th>
              {!isNonFinancial && (
                <>
                  <th className="p-1 border-l border-black">السعر</th>
                  <th className="p-1">الإجمالى</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((l, i) => (
              <tr key={l.id} className="border-b border-slate-300">
                <td className="p-1 text-center border-l border-black font-mono-num">{i + 1}</td>
                <td className="p-1 text-right border-l border-black">
                  <div>{l.itemName}</div>
                  {template.showSerials && l.serials?.length > 0 && (
                    <div className="text-[10px] font-mono-num text-slate-600">
                      SN: {l.serials.join(', ')}
                    </div>
                  )}
                </td>
                <td className="p-1 text-center border-l border-black font-mono-num">
                  {l.quantity}
                  {template.showUnit ? ` ${l.unitName}` : ''}
                </td>
                {!isNonFinancial && (
                  <>
                    <td className="p-1 text-center border-l border-black font-mono-num">
                      {formatMoney(l.price)}
                    </td>
                    <td className="p-1 text-center font-mono-num">{formatMoney(l.total)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {!isNonFinancial && (() => {
          const displayedPaid =
            invoice.tenderedAmount !== undefined ? invoice.tenderedAmount : invoice.paidAmount;
          const tenderDiff =
            invoice.tenderedAmount !== undefined
              ? Number((invoice.changeAmount ?? invoice.tenderedAmount - invoice.netTotal).toFixed(2))
              : 0;
          const displayedPrevBalance = Number((invoice.previousBalance || 0).toFixed(2));
          const unpaidOnTender =
            invoice.type === 'sale' &&
            invoice.paymentMethod === 'cash' &&
            invoice.tenderedAmount !== undefined &&
            invoice.tenderedAmount < invoice.netTotal
              ? Number((invoice.netTotal - Math.max(0, invoice.tenderedAmount)).toFixed(2))
              : 0;
          const displayedCurrentBalance =
            unpaidOnTender > 0 && Math.abs((invoice.currentBalance || 0) - displayedPrevBalance) < 0.005
              ? Number((displayedPrevBalance + unpaidOnTender).toFixed(2))
              : Number((invoice.currentBalance ?? displayedPrevBalance).toFixed(2));
          return (
            <div className="w-52 mr-auto border border-black text-[11px]">
              {template.showDiscount && (
                <div className="flex justify-between p-1 border-b border-black">
                  <span>خصم</span>
                  <span className="font-mono-num">{formatMoney(invoice.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between p-1 border-b border-black font-bold">
                <span>{isQuote ? 'صافى العرض' : 'الإجمالى'}</span>
                <span className="font-mono-num">{formatMoney(invoice.netTotal)}</span>
              </div>
              {!isQuote && (
                <>
                  <div className="flex justify-between p-1 border-b border-black">
                    <span>المدفوع</span>
                    <span className="font-mono-num">{formatMoneyFixed(displayedPaid)}</span>
                  </div>
                  {invoice.tenderedAmount !== undefined && tenderDiff > 0.009 && (
                    <div className="flex justify-between p-1 border-b border-black">
                      <span>الباقى للعميل</span>
                      <span className="font-mono-num">{formatMoneyFixed(tenderDiff)}</span>
                    </div>
                  )}
                  {invoice.tenderedAmount !== undefined && tenderDiff < -0.009 && (
                    <div className="flex justify-between p-1 border-b border-black font-bold text-rose-700">
                      <span>المتبقى على العميل</span>
                      <span className="font-mono-num">{formatMoneyFixed(Math.abs(tenderDiff))}</span>
                    </div>
                  )}
                  {template.showBalanceSummary && (
                    <>
                      <div className="flex justify-between p-1 border-b border-black">
                        <span>الرصيد السابق</span>
                        <span className="font-mono-num">{formatAccountBalanceWithSide(displayedPrevBalance)}</span>
                      </div>
                      <div
                        className={`flex justify-between p-1 font-bold ${
                          displayedCurrentBalance > 0.005
                            ? 'text-rose-700'
                            : displayedCurrentBalance < -0.005
                              ? 'text-emerald-700'
                              : ''
                        }`}
                      >
                        <span>الرصيد الحالى</span>
                        <span className="font-mono-num">{formatAccountBalanceWithSide(displayedCurrentBalance)}</span>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          );
        })()}

        {template.showAmountInWords && !isNonFinancial && (
          <div className="text-[11px] text-center font-semibold text-slate-700">{amountWords}</div>
        )}
        {interpolatedFooter && (
          <div className="text-[11px] bg-slate-50 border border-slate-200 p-1.5 whitespace-pre-wrap">
            {interpolatedFooter}
          </div>
        )}

        <div className="text-center border-t-2 border-black pt-2 space-y-0.5">
          {template.footerMessage && <div className="text-sm font-bold">{template.footerMessage}</div>}
          {template.showContactLines &&
            settings.contactLines.filter(Boolean).map((line, i) => (
              <div key={i} className="text-[11px] text-slate-600">
                {line}
              </div>
            ))}
        </div>
      </div>
    );
  }

  // Template 04 (matches Screenshot 3_b040a3a0.jpg: Colored Project Card on Left + Colored Title on Right)
  if (template.baseTemplateId === 'Template 04') {
    const color = accent || '#5BA15A';
    return (
      <div
        dir="rtl"
        className={`${widthClass} mx-auto bg-white text-slate-900 ${paddingClass} border border-slate-200 shadow-sm space-y-5 text-xs`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2 flex-1">
            {template.headerGreeting && (
              <div className="text-xs font-semibold text-slate-500">{template.headerGreeting}</div>
            )}
            <h2 className="text-3xl font-light" style={{ color }}>
              {docTitle}
            </h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 max-w-[260px] text-[11px]">
              <span className="font-bold text-slate-700">فاتورة رقم</span>
              <span className="font-mono-num">{invoice.invoiceNumber}</span>
              <span className="font-bold text-slate-700">التاريخ</span>
              <span className="font-mono-num">{formatDisplayDate(invoice.date)}</span>
              {template.showAccountDetails && !isNonFinancial && (
                <>
                  <span className="font-bold text-slate-700">العميل</span>
                  <span>{invoice.accountName}</span>
                </>
              )}
              {template.showSalesRep && !isNonFinancial && (
                <>
                  <span className="font-bold text-slate-700">مندوب</span>
                  <span>{invoice.salesRepName || '-'}</span>
                </>
              )}
              {template.showUsername && (
                <>
                  <span className="font-bold text-slate-700">المستخدم</span>
                  <span>{invoice.username}</span>
                </>
              )}
              {!isNonFinancial && !isQuote && (
                <>
                  <span className="font-bold text-slate-700">نوع الفاتورة</span>
                  <span>{invoice.paymentMethod === 'cash' ? 'نقدى' : 'آجل'}</span>
                </>
              )}
            </div>
          </div>

          <div
            className="w-52 p-4 text-white text-center space-y-1 shrink-0"
            style={{ backgroundColor: color }}
          >
            <div className="text-base font-bold">{settings.projectName}</div>
            {template.showContactLines &&
              settings.contactLines.filter(Boolean).map((line, i) => (
                <div key={i} className="text-[11px] opacity-95">
                  {line}
                </div>
              ))}
          </div>
        </div>

        {interpolatedHeader && (
          <div className="text-xs bg-slate-50 border border-slate-200 px-3 py-1.5 whitespace-pre-wrap">
            {interpolatedHeader}
          </div>
        )}

        <div className="border-y-2 py-1" style={{ borderColor: color }}>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="font-bold text-sm" style={{ color }}>
                {template.showItemCode && <th className="p-2 text-center">رقم الصنف</th>}
                <th className="p-2 text-right">اسم الصنف</th>
                {template.showUnit && <th className="p-2 text-center">الوحدة</th>}
                <th className="p-2 text-center">الكمية</th>
                {!isNonFinancial && (
                  <>
                    <th className="p-2 text-center">السعر</th>
                    {template.showDiscount && <th className="p-2 text-center">الخصم</th>}
                    <th className="p-2 text-center">الإجمالى</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((l, idx) => (
                <tr
                  key={l.id}
                  className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}
                >
                  {template.showItemCode && (
                    <td className="p-2 text-center font-mono-num">{l.itemCodeNumber}</td>
                  )}
                  <td className="p-2 text-right font-medium">
                    <div>{l.itemName}</div>
                    {template.showSerials && l.serials?.length > 0 && (
                      <div className="text-[10px] font-mono-num text-slate-500">
                        السيريال: {l.serials.join(' , ')}
                      </div>
                    )}
                  </td>
                  {template.showUnit && <td className="p-2 text-center">{l.unitName}</td>}
                  <td className="p-2 text-center font-mono-num">{l.quantity}</td>
                  {!isNonFinancial && (
                    <>
                      <td className="p-2 text-center font-mono-num">{formatMoneyFixed(l.price)}</td>
                      {template.showDiscount && (
                        <td className="p-2 text-center font-mono-num">{formatMoney(l.discountAmount)}</td>
                      )}
                      <td className="p-2 text-center font-mono-num font-semibold">
                        {formatMoneyFixed(l.total)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!isNonFinancial && (() => {
          const displayedPaid =
            invoice.tenderedAmount !== undefined ? invoice.tenderedAmount : invoice.paidAmount;
          const tenderDiff =
            invoice.tenderedAmount !== undefined
              ? Number((invoice.changeAmount ?? invoice.tenderedAmount - invoice.netTotal).toFixed(2))
              : 0;
          const displayedPrevBalance = Number((invoice.previousBalance || 0).toFixed(2));
          const unpaidOnTender =
            invoice.type === 'sale' &&
            invoice.paymentMethod === 'cash' &&
            invoice.tenderedAmount !== undefined &&
            invoice.tenderedAmount < invoice.netTotal
              ? Number((invoice.netTotal - Math.max(0, invoice.tenderedAmount)).toFixed(2))
              : 0;
          const displayedCurrentBalance =
            unpaidOnTender > 0 && Math.abs((invoice.currentBalance || 0) - displayedPrevBalance) < 0.005
              ? Number((displayedPrevBalance + unpaidOnTender).toFixed(2))
              : Number((invoice.currentBalance ?? displayedPrevBalance).toFixed(2));
          return (
            <div className="grid grid-cols-2 gap-6 text-xs pt-1">
              {!isQuote ? (
                <div className="space-y-1 max-w-[235px]">
                  {template.showBalanceSummary && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">الرصيد السابق</span>
                      <span className="font-mono-num">{formatAccountBalanceWithSide(displayedPrevBalance)}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">المدفوع</span>
                    <span className="font-mono-num">{formatMoneyFixed(displayedPaid)}</span>
                  </div>
                  {invoice.tenderedAmount !== undefined && tenderDiff > 0.009 && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">الباقى للعميل</span>
                      <span className="font-mono-num">{formatMoneyFixed(tenderDiff)}</span>
                    </div>
                  )}
                  {invoice.tenderedAmount !== undefined && tenderDiff < -0.009 && (
                    <div className="flex justify-between gap-2 font-bold text-rose-700">
                      <span>المتبقى على العميل</span>
                      <span className="font-mono-num">{formatMoneyFixed(Math.abs(tenderDiff))}</span>
                    </div>
                  )}
                  {template.showBalanceSummary && (
                    <div
                      className={`flex justify-between gap-2 font-bold ${
                        displayedCurrentBalance > 0.005
                          ? 'text-rose-700'
                          : displayedCurrentBalance < -0.005
                            ? 'text-emerald-700'
                            : 'text-slate-800'
                      }`}
                    >
                      <span>الرصيد الحالى</span>
                      <span className="font-mono-num">{formatAccountBalanceWithSide(displayedCurrentBalance)}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div />
              )}

              <div className="space-y-1 max-w-[220px] mr-auto w-full">
                <div className="flex justify-between">
                  <span className="text-slate-600">الإجمالى</span>
                  <span className="font-mono-num">{formatMoneyFixed(invoice.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">خصم</span>
                  <span className="font-mono-num">{formatMoneyFixed(invoice.discountAmount)}</span>
                </div>
                <div className="flex justify-between items-center pt-1 font-bold text-base">
                  <span style={{ color }}>الصافى</span>
                  <span className="font-mono-num">{formatMoneyFixed(invoice.netTotal)}</span>
                </div>
              </div>
            </div>
          );
        })()}

        {template.showAmountInWords && !isNonFinancial && (
          <div className="text-xs text-slate-700 border-t border-slate-200 pt-2">
            <span className="font-bold">فقط وقدره: </span>
            <span>{amountWords}</span>
          </div>
        )}

        {interpolatedFooter && (
          <div className="text-xs bg-slate-50 border border-slate-200 px-3 py-1.5 whitespace-pre-wrap">
            {interpolatedFooter}
          </div>
        )}

        {template.footerMessage && (
          <div className="text-center text-lg font-light pt-2" style={{ color }}>
            {template.footerMessage}
          </div>
        )}
      </div>
    );
  }

  // Basic / Template 01 / Template 02 / Template 03 (matches Screenshot 2_c4c9e337.jpg & 5_ca326e35.jpg)
  const isT2 = template.baseTemplateId === 'Template 02';
  const isT3 = template.baseTemplateId === 'Template 03';
  const headerAccent =
    template.baseTemplateId === 'Template 02'
      ? template.accentColor || '#0284C7'
      : template.baseTemplateId === 'Template 01'
        ? template.accentColor || '#1E293B'
        : template.accentColor || '#2D2D2D';

  return (
    <div
      dir="rtl"
      className={`${widthClass} mx-auto bg-white text-slate-900 ${paddingClass} border border-slate-200 shadow-sm space-y-4 text-xs`}
    >
      {template.headerGreeting && (
        <div className="text-center text-sm font-semibold text-slate-700">
          {template.headerGreeting}
        </div>
      )}

      {/* Header */}
      {isT2 ? (
        <div
          className="text-white px-5 py-4 flex items-center justify-between"
          style={{ backgroundColor: headerAccent }}
        >
          <div>
            <h2 className="text-2xl font-bold">{docTitle}</h2>
            <div className="text-xs opacity-90 font-mono-num mt-0.5">
              # {invoice.invoiceNumber} — {formatDisplayDate(invoice.date)}
            </div>
          </div>
          <div className="text-left space-y-0.5">
            <div className="text-base font-bold">{settings.projectName}</div>
            {template.showContactLines &&
              settings.contactLines.filter(Boolean).map((line, i) => (
                <div key={i} className="text-[11px] opacity-90">
                  {line}
                </div>
              ))}
          </div>
        </div>
      ) : isT3 ? (
        <div className="flex items-start justify-between border-b border-slate-300 pb-3">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-900">{docTitle}</h2>
            <div className="text-[11px] text-slate-600 font-mono-num">
              رقم {invoice.invoiceNumber} • {formatDisplayDate(invoice.date)}
            </div>
          </div>
          <div className="text-left">
            <div className="text-base font-bold">{settings.projectName}</div>
            {template.showContactLines &&
              settings.contactLines.filter(Boolean).map((line, i) => (
                <div key={i} className="text-[11px] text-slate-600">
                  {line}
                </div>
              ))}
          </div>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
          {template.showLogoBadge ? (
            <div
              className="px-10 py-6 text-white text-2xl font-bold flex items-center justify-center shrink-0"
              style={{ backgroundColor: headerAccent }}
            >
              {docTitle}
            </div>
          ) : (
            <h2 className="text-2xl font-bold pt-2" style={{ color: headerAccent }}>
              {docTitle}
            </h2>
          )}
          <div className="text-left space-y-0.5">
            <div className="text-xl font-bold text-slate-800">{settings.projectName}</div>
            {template.showContactLines &&
              settings.contactLines.filter(Boolean).map((line, i) => (
                <div key={i} className="text-[11px] text-slate-600">
                  {line}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Metadata Strip (gray box matching Basic screenshot 2_c4c9e337.jpg) */}
      <div className="bg-[#EAEAEA] px-4 py-2.5 grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
        <div className="space-y-1">
          {template.showAccountDetails && !isNonFinancial && (
            <div className="font-bold text-slate-800">{invoice.accountName}</div>
          )}
          <div className="text-[11px] text-slate-600">
            {isTransfer
              ? `${invoice.warehouseName} ← ${invoice.toWarehouseName || ''}`
              : `المخزن: ${invoice.warehouseName}`}
          </div>
          {invoice.reference && (
            <div className="text-[11px] text-slate-600 font-mono-num">
              المرجع: {invoice.reference}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
          <span className="font-bold text-slate-700">رقم الفاتورة</span>
          <span className="font-mono-num font-bold">{invoice.invoiceNumber}</span>

          <span className="font-bold text-slate-700">التاريخ</span>
          <span className="font-mono-num">{formatDisplayDate(invoice.date)}</span>

          {!isNonFinancial && !isQuote && (
            <>
              <span className="font-bold text-slate-700">نوع الفاتورة</span>
              <span>{invoice.paymentMethod === 'cash' ? 'نقدى' : 'آجل'}</span>
            </>
          )}

          {isQuote && invoice.validUntil && (
            <>
              <span className="font-bold text-slate-700">صالح حتى</span>
              <span className="font-mono-num">{formatDisplayDate(invoice.validUntil)}</span>
            </>
          )}

          {!isQuote && invoice.paymentMethod === 'credit' && invoice.dueDate && (
            <>
              <span className="font-bold text-slate-700">موعد الاستحقاق</span>
              <span className="font-mono-num font-bold text-rose-700">
                {formatDisplayDate(invoice.dueDate)}
              </span>
            </>
          )}

          {template.showSalesRep && !isNonFinancial && (
            <>
              <span className="font-bold text-slate-700">مندوب</span>
              <span>{invoice.salesRepName || '-'}</span>
            </>
          )}

          {template.showUsername && (
            <>
              <span className="font-bold text-slate-700">المستخدم</span>
              <span>{invoice.username}</span>
            </>
          )}
        </div>
      </div>

      {interpolatedHeader && (
        <div className="text-xs bg-slate-50 border border-slate-200 px-3 py-1.5 whitespace-pre-wrap">
          {interpolatedHeader}
        </div>
      )}

      {/* Line Items Table */}
      <table className="w-full text-xs border-collapse border border-slate-400">
        <thead>
          <tr
            className={`border-b border-slate-400 font-bold ${isT2 ? 'text-white' : 'bg-[#F8FAFC] text-slate-800'}`}
            style={isT2 ? { backgroundColor: headerAccent } : undefined}
          >
            <th className="p-1.5 border-l border-slate-300 text-center w-8">م</th>
            {template.showItemCode && (
              <th className="p-1.5 border-l border-slate-300 text-center w-16">رقم الصنف</th>
            )}
            <th className="p-1.5 border-l border-slate-300 text-right">اسم الصنف</th>
            {template.showUnit && (
              <th className="p-1.5 border-l border-slate-300 text-center w-16">الوحدة</th>
            )}
            <th className="p-1.5 border-l border-slate-300 text-center w-14">الكمية</th>
            {isStockCount && <th className="p-1.5 text-center w-20">سعر الشراء</th>}
            {!isNonFinancial && (
              <>
                <th className="p-1.5 border-l border-slate-300 text-center w-20">السعر</th>
                {template.showDiscount && (
                  <th className="p-1.5 border-l border-slate-300 text-center w-14">الخصم</th>
                )}
                <th className="p-1.5 text-center w-24">الإجمالى</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((l, idx) => (
            <tr key={l.id} className="border-b border-slate-300">
              <td className="p-1.5 text-center border-l border-slate-300 font-mono-num">{idx + 1}</td>
              {template.showItemCode && (
                <td className="p-1.5 text-center border-l border-slate-300 font-mono-num">
                  {l.itemCodeNumber}
                </td>
              )}
              <td className="p-1.5 text-right border-l border-slate-300 font-medium">
                <div>{l.itemName}</div>
                {template.showSerials && l.serials?.length > 0 && (
                  <div className="text-[10px] font-mono-num text-slate-600">
                    السيريال: {l.serials.join(' , ')}
                  </div>
                )}
              </td>
              {template.showUnit && (
                <td className="p-1.5 text-center border-l border-slate-300">{l.unitName}</td>
              )}
              <td className="p-1.5 text-center border-l border-slate-300 font-mono-num">
                {l.quantity}
              </td>
              {isStockCount && (
                <td className="p-1.5 text-center font-mono-num">{formatMoneyFixed(l.price)}</td>
              )}
              {!isNonFinancial && (
                <>
                  <td className="p-1.5 text-center border-l border-slate-300 font-mono-num">
                    {formatMoneyFixed(l.price)}
                  </td>
                  {template.showDiscount && (
                    <td className="p-1.5 text-center border-l border-slate-300 font-mono-num">
                      {formatMoney(l.discountAmount)}
                    </td>
                  )}
                  <td className="p-1.5 text-center font-mono-num font-semibold">
                    {formatMoneyFixed(l.total)}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals Footer Box */}
      {!isNonFinancial && (() => {
        const displayedPaid =
          invoice.tenderedAmount !== undefined ? invoice.tenderedAmount : invoice.paidAmount;
        const tenderDiff =
          invoice.tenderedAmount !== undefined
            ? Number((invoice.changeAmount ?? invoice.tenderedAmount - invoice.netTotal).toFixed(2))
            : 0;
        const displayedPrevBalance = Number((invoice.previousBalance || 0).toFixed(2));
        const unpaidOnTender =
          invoice.type === 'sale' &&
          invoice.paymentMethod === 'cash' &&
          invoice.tenderedAmount !== undefined &&
          invoice.tenderedAmount < invoice.netTotal
            ? Number((invoice.netTotal - Math.max(0, invoice.tenderedAmount)).toFixed(2))
            : 0;
        const displayedCurrentBalance =
          unpaidOnTender > 0 && Math.abs((invoice.currentBalance || 0) - displayedPrevBalance) < 0.005
            ? Number((displayedPrevBalance + unpaidOnTender).toFixed(2))
            : Number((invoice.currentBalance ?? displayedPrevBalance).toFixed(2));
        return (
          <div className="bg-[#EAEAEA] p-3 flex flex-col items-center">
            <div className="w-64 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="font-semibold">الإجمالى</span>
                <span className="font-mono-num">{formatMoneyFixed(invoice.subtotal)}</span>
              </div>
              {template.showDiscount && (
                <div className="flex justify-between">
                  <span className="font-semibold">خصم</span>
                  <span className="font-mono-num">
                    {invoice.discountAmount > 0 ? `${formatMoneyFixed(invoice.discountAmount)}-` : '0.00'}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center border-t border-slate-400 pt-1 text-base font-bold">
                <span>{isQuote ? 'صافى العرض' : 'الصافى'}</span>
                <span className="font-mono-num">{formatMoneyFixed(invoice.netTotal)}</span>
              </div>
              {!isQuote && (
                <>
                  <div className="flex justify-between pt-1">
                    <span>المدفوع</span>
                    <span className="font-mono-num">{formatMoneyFixed(displayedPaid)}</span>
                  </div>
                  {invoice.tenderedAmount !== undefined && tenderDiff > 0.009 && (
                    <div className="flex justify-between">
                      <span>الباقى للعميل</span>
                      <span className="font-mono-num">{formatMoneyFixed(tenderDiff)}</span>
                    </div>
                  )}
                  {invoice.tenderedAmount !== undefined && tenderDiff < -0.009 && (
                    <div className="flex justify-between font-bold text-rose-700">
                      <span>المتبقى على العميل</span>
                      <span className="font-mono-num">{formatMoneyFixed(Math.abs(tenderDiff))}</span>
                    </div>
                  )}
                  {template.showBalanceSummary && (
                    <>
                      <div className="flex justify-between">
                        <span>الرصيد السابق</span>
                        <span className="font-mono-num">{formatAccountBalanceWithSide(displayedPrevBalance)}</span>
                      </div>
                      <div
                        className={`flex justify-between font-bold ${
                          displayedCurrentBalance > 0.005
                            ? 'text-rose-700'
                            : displayedCurrentBalance < -0.005
                              ? 'text-emerald-700'
                              : ''
                        }`}
                      >
                        <span>الرصيد الحالى</span>
                        <span className="font-mono-num">{formatAccountBalanceWithSide(displayedCurrentBalance)}</span>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })()}

      {template.showAmountInWords && !isNonFinancial && (
        <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 px-3 py-1.5 text-center font-semibold">
          {amountWords}
        </div>
      )}

      {invoice.notes && (
        <div className="text-xs border border-slate-200 bg-slate-50 px-3 py-1.5">
          <span className="font-bold">ملاحظات: </span>
          <span>{invoice.notes}</span>
        </div>
      )}

      {interpolatedFooter && (
        <div className="text-xs bg-slate-50 border border-slate-200 px-3 py-1.5 whitespace-pre-wrap">
          {interpolatedFooter}
        </div>
      )}

      {template.baseTemplateId === 'Template 01' && (
        <div className="grid grid-cols-2 gap-8 pt-4 text-center text-[11px] text-slate-600">
          <div className="border-t border-dashed border-slate-400 pt-1">توقيع المستلم</div>
          <div className="border-t border-dashed border-slate-400 pt-1">توقيع المحاسب / الإدارة</div>
        </div>
      )}

      {template.footerMessage && (
        <div className="text-center text-base font-semibold pt-2 border-t border-slate-200">
          {template.footerMessage}
        </div>
      )}
    </div>
  );
}
