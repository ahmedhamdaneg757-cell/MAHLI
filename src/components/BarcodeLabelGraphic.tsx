import React from 'react';
import type { BarcodeDesignSettings, Item } from '../types/sahl';
import { formatMoney } from '../utils/formatters';

export const BARCODE_PRINTERS = [
  'HP LaserJet Professional P 1102w',
  'XP-365B Barcode Printer',
  'Zebra ZD220 Thermal Printer',
  'Bixolon SLP-TX400',
  'طابعة المتصفح الافتراضية / PDF',
];

export function CrispBarcodeBars({
  value,
  heightPx = 38,
}: {
  value: string;
  heightPx?: number;
}) {
  const clean = value || '000000';
  // Deterministic crisp bar sequence simulating Code-128 density
  const bars: Array<{ w: number; black: boolean }> = [
    { w: 2, black: true },
    { w: 1, black: false },
    { w: 1, black: true },
    { w: 2, black: false },
  ];

  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    bars.push({ w: (code % 3) + 1, black: true });
    bars.push({ w: ((code >> 1) % 2) + 1, black: false });
    bars.push({ w: ((code >> 2) % 2) + 1, black: true });
    bars.push({ w: (code % 2) + 1, black: false });
  }
  bars.push({ w: 2, black: true }, { w: 1, black: false }, { w: 2, black: true });

  const totalUnits = bars.reduce((acc, b) => acc + b.w, 0);
  let cursor = 0;

  return (
    <svg
      viewBox={`0 0 ${totalUnits} ${heightPx}`}
      preserveAspectRatio="none"
      className="w-full"
      style={{ height: `${heightPx}px` }}
    >
      {bars.map((bar, idx) => {
        const x = cursor;
        cursor += bar.w;
        if (!bar.black) return null;
        return <rect key={idx} x={x} y={0} width={bar.w} height={heightPx} fill="#000000" />;
      })}
    </svg>
  );
}

export function SingleBarcodeLabel({
  item,
  companyName,
  design,
}: {
  item: Item;
  companyName: string;
  design: BarcodeDesignSettings;
}) {
  const codeValue =
    design.codeSource === 'barcode'
      ? item.barcode || String(item.codeNumber)
      : design.codeSource === 'itemCode1'
        ? item.itemCode1 || item.barcode || String(item.codeNumber)
        : item.barcode || String(item.codeNumber);

  const displayCode =
    design.codeSource === 'codeNumber'
      ? String(item.codeNumber)
      : design.codeSource === 'itemCode1'
        ? item.itemCode1 || String(item.codeNumber)
        : item.barcode || String(item.codeNumber);

  const labelWidthPx = Math.max(100, Math.round(design.labelWidthMm * 4.2));
  const barHeightPx = Math.max(18, Math.round(design.barcodeHeightMm * 2.1));

  return (
    <div
      className="bg-white border border-slate-300 text-black flex flex-col justify-between overflow-hidden break-inside-avoid"
      style={{
        width: `${labelWidthPx}px`,
        paddingTop: `${Math.max(2, design.topMarginMm)}px`,
        paddingLeft: `${Math.max(4, design.leftMarginMm)}px`,
        paddingRight: `${Math.max(4, design.leftMarginMm)}px`,
        paddingBottom: '4px',
        fontFamily: design.fontFamily || 'Tahoma, Cairo, sans-serif',
      }}
    >
      {design.showCompanyName && (
        <div
          className="text-center font-bold truncate leading-tight"
          style={{ fontSize: `${Math.max(7, design.companyFontSize + 3)}px` }}
        >
          {companyName}
        </div>
      )}

      <div className="my-0.5 px-1">
        <CrispBarcodeBars value={codeValue} heightPx={barHeightPx} />
      </div>

      {design.showItemName && (
        <div
          className="text-center font-semibold truncate leading-tight"
          style={{ fontSize: `${Math.max(7, design.itemNameFontSize + 3)}px` }}
        >
          {item.name}
        </div>
      )}

      {(design.showItemCode || design.showPrice) && (
        <div
          className="flex items-center justify-between gap-1 font-mono-num font-bold leading-tight pt-0.5"
          style={{ fontSize: `${Math.max(7, design.priceFontSize + 3)}px` }}
        >
          <span>{design.showItemCode ? displayCode : ''}</span>
          <span>{design.showPrice ? `${formatMoney(item.salePrice)} ج.م` : ''}</span>
        </div>
      )}
    </div>
  );
}
