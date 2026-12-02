import React, { useRef, useState } from 'react';
import { ArrowLeftRight, ArrowUpDown, Check, Power, Printer } from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { defaultBarcodeDesign } from '../data/seedData';
import type { BarcodeDesignSettings } from '../types/sahl';
import { BARCODE_PRINTERS, CrispBarcodeBars, SingleBarcodeLabel } from './BarcodeLabelGraphic';
import { openPrintPageInNewTab, triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
}

export function BarcodeDesignerScreen({ tabId }: Props) {
  const { db, closeTab, updateSettings, showToast } = useSahl();

  const [form, setForm] = useState<BarcodeDesignSettings>(() => ({
    ...defaultBarcodeDesign,
    ...(db?.settings.barcodeDesign || {}),
  }));

  const [testPrintModal, setTestPrintModal] = useState(false);
  const testPrintRef = useRef<HTMLDivElement>(null);

  if (!db) return null;

  const sampleItem = db.items[0] || {
    id: 'sample',
    codeNumber: 18,
    name: 'حفاضات-اطفال بييم 4',
    salePrice: 54,
    discountPercent: 0,
    minPrice: 50,
    category: 'هيات',
    barcode: '6893084954796',
    itemCode1: 'ب-4',
    itemCode2: '',
    minQuantity: 10,
    showInTouchMenu: false,
    isService: false,
    isUnused: false,
    baseUnit: 'بالة',
    units: [],
    stockByWarehouse: {},
    reservedByWarehouse: {},
    avgPurchasePrice: 52,
    lastPurchasePrice: 52,
    purchaseHistory: [],
    serialNumbers: [],
  };

  const handleSaveAndTest = async () => {
    await updateSettings({ barcodeDesign: form });
    showToast('تم حفظ تصميم ملصقات الباركود بنجاح');
    setTestPrintModal(true);
  };

  const SpinnerInput = ({
    value,
    onChange,
    min = 0,
    max = 200,
  }: {
    value: number;
    onChange: (n: number) => void;
    min?: number;
    max?: number;
  }) => (
    <input
      type="number"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || 0)))}
      className="w-20 bg-white border border-slate-400 px-2 py-0.5 text-center text-sm font-mono-num focus:outline-none focus:border-[#3B82F6]"
    />
  );

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden">
      {/* Header */}
      <div className="no-print px-5 py-3 flex items-center justify-between">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#9F2B3B]">تصميم ملصقات الباركود</h1>
        <button
          type="button"
          onClick={() => closeTab(tabId)}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
        >
          <Power className="w-4 h-4 text-rose-600" />
          <span>إغلاق</span>
        </button>
      </div>

      {/* Green Instruction Banner */}
      <div className="no-print bg-[#1BB161] text-white text-center py-2.5 px-4 text-sm font-semibold">
        عدل هذه القياسات واطبع الملصق حتى تصل إلى الشكل الافضل لك ، ابدأ بضبط الهامش الأيسر وعرض الملصق ، ثم الهامش الأعلى والطول
      </div>

      {/* Main Content */}
      <div className="no-print flex-1 overflow-y-auto px-6 py-5 flex flex-col justify-between gap-6">
        {/* Visual Interactive Diagram Canvas (top-left/center matching 2_a3bcbda0, 4_ad221277, 6_c1fde29f) */}
        <div className="flex justify-center lg:justify-end">
          <div className="bg-[#EDEDED] border border-slate-300 p-5 sm:p-6 inline-grid grid-cols-[auto_auto_auto] grid-rows-[auto_auto_auto] gap-3 items-center justify-items-center">
            {/* Top-Center: الهامش العلوى */}
            <div className="col-start-2 row-start-1 flex items-center gap-2">
              <div className="text-center space-y-1">
                <div className="text-xs font-bold text-slate-700">الهامش العلوى</div>
                <SpinnerInput
                  value={form.topMarginMm}
                  onChange={(n) => setForm({ ...form, topMarginMm: n })}
                  min={0}
                  max={50}
                />
              </div>
              <ArrowUpDown className="w-5 h-5 text-slate-700" />
            </div>

            {/* Right in RTL (col-start-1): طول الباركود */}
            <div className="col-start-1 row-start-2 flex items-center gap-2">
              <div className="text-center space-y-1">
                <div className="text-xs font-bold text-slate-700">طول الباركود</div>
                <SpinnerInput
                  value={form.barcodeHeightMm}
                  onChange={(n) => setForm({ ...form, barcodeHeightMm: n })}
                  min={8}
                  max={60}
                />
              </div>
              <ArrowUpDown className="w-5 h-5 text-slate-700" />
            </div>

            {/* Center: Interactive Label Box Preview */}
            <div className="col-start-2 row-start-2 bg-[#DFDFDF] border border-slate-300 p-3 w-[230px] sm:w-[250px] space-y-2 shadow-inner">
              {/* Company Name Toggle Box */}
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, showCompanyName: !form.showCompanyName })}
                  title="اضغط لإظهار أو إخفاء اسم الشركة"
                  className={`w-44 py-0.5 px-2 text-center text-xs font-bold border cursor-pointer ${
                    form.showCompanyName
                      ? 'bg-white border-slate-400 text-slate-900'
                      : 'bg-slate-200 border-dashed border-slate-400 text-slate-400 line-through'
                  }`}
                >
                  اسم الشركة
                </button>
              </div>

              {/* Crisp Barcode Visual */}
              <div className="bg-white/60 px-2 py-1 border border-slate-300/60">
                <CrispBarcodeBars
                  value={sampleItem.barcode || String(sampleItem.codeNumber)}
                  heightPx={Math.max(24, Math.min(72, form.barcodeHeightMm * 2.2))}
                />
              </div>

              {/* Checkboxes inside label box */}
              <div className="grid grid-cols-2 gap-1 text-xs font-semibold text-slate-800 pt-0.5">
                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.showItemName}
                      onChange={(e) => setForm({ ...form, showItemName: e.target.checked })}
                      className="w-3.5 h-3.5 accent-slate-800"
                    />
                    <span>اسم الصنف</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.showItemCode}
                      onChange={(e) => setForm({ ...form, showItemCode: e.target.checked })}
                      className="w-3.5 h-3.5 accent-slate-800"
                    />
                    <span>كود الصنف</span>
                  </label>
                </div>
                <div className="flex items-end justify-end">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.showPrice}
                      onChange={(e) => setForm({ ...form, showPrice: e.target.checked })}
                      className="w-3.5 h-3.5 accent-slate-800"
                    />
                    <span>السعر</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Left in RTL (col-start-3): الهامش الأيسر */}
            <div className="col-start-3 row-start-2 flex flex-col items-center gap-1.5">
              <div className="text-xs font-bold text-slate-700">الهامش الأيسر</div>
              <SpinnerInput
                value={form.leftMarginMm}
                onChange={(n) => setForm({ ...form, leftMarginMm: n })}
                min={0}
                max={50}
              />
              <ArrowLeftRight className="w-6 h-5 text-slate-700 mt-1" />
            </div>

            {/* Bottom-Center: عرض الملصق */}
            <div className="col-start-2 row-start-3 flex flex-col items-center gap-1">
              <ArrowLeftRight className="w-8 h-5 text-slate-700" />
              <div className="text-xs font-bold text-slate-700">عرض الملصق</div>
              <SpinnerInput
                value={form.labelWidthMm}
                onChange={(n) => setForm({ ...form, labelWidthMm: n })}
                min={15}
                max={120}
              />
            </div>
          </div>
        </div>

        {/* Bottom Controls Strip (matching 2_a3bcbda0, 4_ad221277, 6_c1fde29f) */}
        <div className="border-t border-slate-200 pt-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Right Side: Font, Code Type, Font Sizes, Double Label */}
          <div className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-7">
                <label className="block text-xs font-bold text-slate-700 mb-1">الخط المستخدم</label>
                <select
                  value={form.fontFamily}
                  onChange={(e) => setForm({ ...form, fontFamily: e.target.value })}
                  className="w-full border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-center"
                >
                  <option value="Tahoma">Tahoma</option>
                  <option value="Cairo">Cairo</option>
                  <option value="Arial">Arial</option>
                  <option value="IBM Plex Mono">IBM Plex Mono</option>
                </select>
              </div>
              <div className="sm:col-span-5">
                <label className="block text-xs font-bold text-slate-700 mb-1">الكود المستخدم</label>
                <select
                  value={form.codeSource}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      codeSource: e.target.value as BarcodeDesignSettings['codeSource'],
                    })
                  }
                  className="w-full border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-center"
                >
                  <option value="codeNumber">رقم الصنف</option>
                  <option value="barcode">كود الباركود</option>
                  <option value="itemCode1">كود الصنف</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 max-w-md">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">حجم العنوان</label>
                <SpinnerInput
                  value={form.companyFontSize}
                  onChange={(n) => setForm({ ...form, companyFontSize: n })}
                  min={4}
                  max={24}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">حجم اسم الصنف</label>
                <SpinnerInput
                  value={form.itemNameFontSize}
                  onChange={(n) => setForm({ ...form, itemNameFontSize: n })}
                  min={4}
                  max={24}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">حجم السعر</label>
                <SpinnerInput
                  value={form.priceFontSize}
                  onChange={(n) => setForm({ ...form, priceFontSize: n })}
                  min={4}
                  max={24}
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isDoubleLabel}
                  onChange={(e) => setForm({ ...form, isDoubleLabel: e.target.checked })}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>ملصق مزدوج - أى الملصق يحتوى على 2 باركود</span>
              </label>

              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-700">المسافة بين الباركودين</span>
                <SpinnerInput
                  value={form.doubleLabelGapMm}
                  onChange={(n) => setForm({ ...form, doubleLabelGapMm: n })}
                  min={0}
                  max={30}
                />
              </div>
            </div>
          </div>

          {/* Left Side: Printer Dropdown + Save & Test Button */}
          <div className="lg:col-span-5 space-y-3 max-w-xs w-full">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">اختر طابعة الباركود</label>
              <select
                value={form.printerName}
                onChange={(e) => setForm({ ...form, printerName: e.target.value })}
                className="w-full border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-left"
                dir="ltr"
              >
                {BARCODE_PRINTERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSaveAndTest}
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-5 px-6 text-sm font-bold text-slate-800 flex items-center justify-center gap-3 cursor-pointer"
            >
              <Check className="w-7 h-7 text-[#12A154]" strokeWidth={3} />
              <span>حفظ وتجربة</span>
            </button>
          </div>
        </div>
      </div>

      {/* Test Label Preview Modal */}
      {testPrintModal && (
        <div className="sahl-print-modal-root fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="sahl-print-modal-card bg-white w-full max-w-md border border-slate-400 shadow-2xl overflow-hidden">
            <div className="no-print bg-[#12A154] text-white px-4 py-2.5 flex items-center justify-between">
              <span className="font-bold text-sm">معاينة تجريبية للملصق المحفوظ</span>
              <button onClick={() => setTestPrintModal(false)} className="font-bold cursor-pointer">
                ✕
              </button>
            </div>
            <div className="sahl-print-modal-body p-6 bg-slate-100 flex items-center justify-center">
              <div ref={testPrintRef} className="flex items-center justify-center">
                {form.isDoubleLabel ? (
                  <div
                    className="bg-white p-1 border border-dashed border-slate-400 flex items-stretch"
                    style={{ gap: `${Math.max(2, form.doubleLabelGapMm * 4)}px` }}
                  >
                    <SingleBarcodeLabel item={sampleItem} companyName={db.settings.projectName} design={form} />
                    <SingleBarcodeLabel item={sampleItem} companyName={db.settings.projectName} design={form} />
                  </div>
                ) : (
                  <SingleBarcodeLabel item={sampleItem} companyName={db.settings.projectName} design={form} />
                )}
              </div>
            </div>
            <div className="no-print bg-slate-100 px-4 py-3 flex justify-end gap-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setTestPrintModal(false)}
                className="bg-white border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => {
                  openPrintPageInNewTab(testPrintRef.current, {
                    title: 'تجربة ملصق باركود',
                  });
                }}
                className="bg-white border border-slate-300 px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                صفحة الطباعة
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerReliablePrint({
                    element: testPrintRef.current,
                    title: 'تجربة ملصق باركود',
                    showToast,
                    openNewTabOnBlock: true,
                  })
                }
                className="bg-[#12A154] text-white px-5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة تجربة</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
