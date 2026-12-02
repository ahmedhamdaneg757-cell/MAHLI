import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Check,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Item } from '../types/sahl';
import { formatMoney } from '../utils/formatters';
import {
  calculatePricesFromMargin,
  resolveCategoryMarginRule,
} from '../utils/profitMarginPolicy';

interface Props {
  onClose: () => void;
}

type SahlImportField =
  | 'name'
  | 'codeNumber'
  | 'itemCode1'
  | 'itemCode2'
  | 'barcode'
  | 'category'
  | 'brand'
  | 'manufacturer'
  | 'locationColumn'
  | 'locationShelf'
  | 'baseUnit'
  | 'initialStock'
  | 'avgPurchasePrice'
  | 'salePrice'
  | 'salePrice2'
  | 'salePrice3'
  | 'minPrice'
  | 'discountPercent'
  | 'minQuantity';

interface FieldDef {
  key: SahlImportField;
  label: string;
  required?: boolean;
  aliases: string[];
}

const IMPORT_FIELDS: FieldDef[] = [
  {
    key: 'name',
    label: 'اسم الصنف',
    required: true,
    aliases: ['اسم الصنف', 'الصنف', 'الاسم', 'اسم', 'name', 'item name', 'product', 'product name', 'title'],
  },
  {
    key: 'codeNumber',
    label: 'رقم الصنف',
    aliases: ['رقم الصنف', 'رقم صنف', 'رقم', 'code number', 'item number', 'id', 'no'],
  },
  {
    key: 'itemCode1',
    label: 'كود الصنف',
    aliases: ['كود الصنف', 'كود', 'الكود', 'كود1', 'item code', 'code', 'sku', 'code1'],
  },
  {
    key: 'itemCode2',
    label: 'كود آخر للصنف',
    aliases: ['كود اخر للصنف', 'كود آخر للصنف', 'كود 2', 'كود بديل', 'code2', 'alt code'],
  },
  {
    key: 'barcode',
    label: 'الباركود',
    aliases: ['باركود', 'الباركود', 'barcode', 'ean', 'upc'],
  },
  {
    key: 'category',
    label: 'التصنيف',
    aliases: ['تصنيف الصنف', 'التصنيف', 'تصنيف', 'الفئة', 'القسم', 'category', 'group'],
  },
  {
    key: 'brand',
    label: 'الماركة',
    aliases: ['الماركة', 'ماركة', 'العلامة التجارية', 'brand'],
  },
  {
    key: 'manufacturer',
    label: 'المصنع',
    aliases: ['المصنع', 'مصنع', 'الشركة المصنعة', 'manufacturer'],
  },
  {
    key: 'locationColumn',
    label: 'الاستاند',
    aliases: ['الاستاند', 'استاند', 'رقم الاستاند', 'العمود', 'عمود', 'رقم العمود', 'موقع العمود', 'عمود الرف', 'stand', 'column', 'location column', 'aisle', 'rack', 'col'],
  },
  {
    key: 'locationShelf',
    label: 'الرف',
    aliases: ['الرف', 'رف', 'رقم الرف', 'موقع الرف', 'shelf', 'location shelf', 'bin'],
  },
  {
    key: 'baseUnit',
    label: 'الوحدة',
    aliases: ['الوحدة', 'وحدة', 'وحدة القياس', 'unit', 'uom'],
  },
  {
    key: 'initialStock',
    label: 'الكمية المتاحة',
    aliases: [
      'الكمية المتاحة',
      'الكمية',
      'كمية',
      'الرصيد',
      'رصيد اول المدة',
      'الرصيد الافتتاحى',
      'qty',
      'quantity',
      'stock',
    ],
  },
  {
    key: 'avgPurchasePrice',
    label: 'سعر الشراء',
    aliases: [
      'متوسط سعر الشراء',
      'سعر الشراء',
      'اخر سعر شراء',
      'التكلفة',
      'سعر التكلفة',
      'cost',
      'purchase price',
    ],
  },
  {
    key: 'salePrice',
    label: 'سعر البيع',
    aliases: ['سعر البيع', 'السعر', 'سعر القطاعى', 'price', 'sale price', 'selling price'],
  },
  {
    key: 'salePrice2',
    label: 'سعر البيع 2',
    aliases: ['سعر البيع 2', 'سعر الجملة', 'جملة', 'price 2', 'price2', 'wholesale'],
  },
  {
    key: 'salePrice3',
    label: 'سعر البيع 3',
    aliases: ['سعر البيع 3', 'سعر خاص', 'price 3', 'price3'],
  },
  {
    key: 'minPrice',
    label: 'أقل سعر',
    aliases: ['اقل سعر', 'أقل سعر', 'الحد الادنى للسعر', 'min price', 'minprice'],
  },
  {
    key: 'discountPercent',
    label: 'الخصم %',
    aliases: ['الخصم %', 'الخصم', 'نسبة الخصم', 'خصم', 'discount', 'discount %'],
  },
  {
    key: 'minQuantity',
    label: 'أقل كمية',
    aliases: ['اقل كمية', 'أقل كمية', 'الحد الادنى', 'حد الطلب', 'min qty', 'min quantity'],
  },
];

function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function parseNumberCell(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  if (typeof val === 'number') return Number.isFinite(val) ? val : undefined;
  const cleaned = String(val)
    .trim()
    .replace(/[,،\s]/g, '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

export function ItemsImportModal({ onClose }: Props) {
  const { db, importItems, showToast } = useSahl();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Array<Array<unknown>>>([]);
  const [mapping, setMapping] = useState<Partial<Record<SahlImportField, number>>>({});

  const [warehouseId, setWarehouseId] = useState<string>(db?.warehouses[0]?.id || '');
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update' | 'create_new'>('skip');
  const [updateStockOnMatch, setUpdateStockOnMatch] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const loadSheetData = (wb: XLSX.WorkBook, sheetName: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const matrix = XLSX.utils.sheet_to_json<Array<unknown>>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    // Find first non-empty row with at least 1 populated cell as header row
    const headerIdx = matrix.findIndex((row) =>
      Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
    );
    if (headerIdx < 0) {
      showToast('الملف أو الورقة المحددة فارغة', 'error');
      setHeaders([]);
      setRawRows([]);
      setMapping({});
      return;
    }

    const headerRow = matrix[headerIdx].map((h, i) => String(h ?? '').trim() || `عمود ${i + 1}`);
    const bodyRows = matrix
      .slice(headerIdx + 1)
      .filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''));

    // Auto-map headers
    const nextMapping: Partial<Record<SahlImportField, number>> = {};
    const usedCols = new Set<number>();

    for (const field of IMPORT_FIELDS) {
      const normalizedAliases = field.aliases.map(normalizeHeader);
      // Exact match first
      let matchIdx = headerRow.findIndex(
        (h, idx) => !usedCols.has(idx) && normalizedAliases.includes(normalizeHeader(h))
      );
      // Partial match fallback
      if (matchIdx < 0) {
        matchIdx = headerRow.findIndex((h, idx) => {
          if (usedCols.has(idx)) return false;
          const nh = normalizeHeader(h);
          return normalizedAliases.some((al) => nh.includes(al) || (al.length >= 4 && al.includes(nh) && nh.length >= 3));
        });
      }
      if (matchIdx >= 0) {
        nextMapping[field.key] = matchIdx;
        usedCols.add(matchIdx);
      }
    }

    setHeaders(headerRow);
    setRawRows(bodyRows);
    setMapping(nextMapping);
  };

  const handleFile = async (file: File) => {
    try {
      const lower = file.name.toLowerCase();
      let wb: XLSX.WorkBook;

      if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
        const buf = await file.arrayBuffer();
        let text = '';
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
        } catch {
          // Windows-1256 Arabic fallback for legacy Excel CSV exports
          text = new TextDecoder('windows-1256').decode(buf);
        }
        wb = XLSX.read(text, { type: 'string' });
      } else {
        const buf = await file.arrayBuffer();
        wb = XLSX.read(buf, { type: 'array' });
      }

      if (!wb.SheetNames.length) {
        showToast('تعذر قراءة أوراق العمل داخل الملف', 'error');
        return;
      }

      setFileName(file.name);
      setWorkbook(wb);
      setSheetNames(wb.SheetNames);
      const firstSheet = wb.SheetNames[0];
      setSelectedSheet(firstSheet);
      loadSheetData(wb, firstSheet);
    } catch {
      showToast('تعذر قراءة الملف. تأكد أنه بصيغة Excel أو CSV صالحة', 'error');
    }
  };

  const downloadTemplate = (format: 'xlsx' | 'csv') => {
    const templateHeaders = [
      'الاستاند',
      'الرف',
      'رقم الصنف',
      'كود الصنف',
      'الباركود',
      'اسم الصنف',
      'التصنيف',
      'الماركة',
      'المصنع',
      'الوحدة',
      'الكمية المتاحة',
      'سعر الشراء',
      'سعر البيع',
      'سعر البيع 2',
      'سعر البيع 3',
      'أقل سعر',
      'الخصم %',
      'أقل كمية',
    ];
    const sampleRows = [
      ['A1', '3', 101, 'ITM-101', '6221000001011', 'ماوس لاسلكى لوجيتك M185', 'اكسسوارات كمبيوتر', 'Logitech', 'Logitech', 'قطعة', 25, 180, 260, 240, 230, 210, 0, 5],
      ['B2', '1', 102, 'ITM-102', '6221000001028', 'شاحن لاب توب ديل 65 وات', 'شواحن وكابلات', 'Dell', 'Dell', 'قطعة', 12, 320, 450, 420, 400, 380, 0, 3],
    ];

    if (format === 'csv') {
      const csvLines = [templateHeaders, ...sampleRows]
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
        .join('\r\n');
      const blob = new Blob(['\ufeff' + csvLines], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'نموذج-استيراد-الأصناف.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else {
      const ws = XLSX.utils.aoa_to_sheet([templateHeaders, ...sampleRows]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'الأصناف');
      XLSX.writeFile(wb, 'نموذج-استيراد-الأصناف.xlsx');
    }
    showToast('تم تحميل نموذج الاستيراد بنجاح');
  };

  const parsedItems = useMemo(() => {
    if (!db || rawRows.length === 0) return [];

    const getCell = (row: Array<unknown>, field: SahlImportField): unknown => {
      const colIdx = mapping[field];
      if (colIdx === undefined || colIdx < 0) return undefined;
      return row[colIdx];
    };

    return rawRows.map((row, idx) => {
      const name = String(getCell(row, 'name') ?? '').trim();
      const codeNumber = parseNumberCell(getCell(row, 'codeNumber'));
      const itemCode1 = String(getCell(row, 'itemCode1') ?? '').trim();
      const itemCode2 = String(getCell(row, 'itemCode2') ?? '').trim();
      const barcode = String(getCell(row, 'barcode') ?? '').trim();
      const category = String(getCell(row, 'category') ?? '').trim();
      const brand = String(getCell(row, 'brand') ?? '').trim();
      const manufacturer = String(getCell(row, 'manufacturer') ?? '').trim();
      const locationColumn = String(getCell(row, 'locationColumn') ?? '').trim();
      const locationShelf = String(getCell(row, 'locationShelf') ?? '').trim();
      const baseUnit = String(getCell(row, 'baseUnit') ?? '').trim() || 'قطعة';
      const initialStock = parseNumberCell(getCell(row, 'initialStock'));
      const avgPurchasePrice = parseNumberCell(getCell(row, 'avgPurchasePrice'));
      let salePrice = parseNumberCell(getCell(row, 'salePrice'));
      const salePrice2 = parseNumberCell(getCell(row, 'salePrice2'));
      const salePrice3 = parseNumberCell(getCell(row, 'salePrice3'));
      let minPrice = parseNumberCell(getCell(row, 'minPrice'));
      const discountPercent = parseNumberCell(getCell(row, 'discountPercent'));
      const minQuantity = parseNumberCell(getCell(row, 'minQuantity'));

      if ((salePrice === undefined || salePrice === 0) && avgPurchasePrice && avgPurchasePrice > 0) {
        const resolved = resolveCategoryMarginRule(db.settings, category);
        if (resolved) {
          const calc = calculatePricesFromMargin(avgPurchasePrice, resolved.rule);
          salePrice = calc.salePrice;
          if ((minPrice === undefined || minPrice === 0) && calc.minPrice !== undefined) {
            minPrice = calc.minPrice;
          }
        }
      }

      const existingMatch =
        !name || duplicateMode === 'create_new'
          ? undefined
          : db.items.find(
              (ex) =>
                (codeNumber && codeNumber > 0 && ex.codeNumber === Math.floor(codeNumber)) ||
                (barcode !== '' && ex.barcode === barcode) ||
                (itemCode1 !== '' && ex.itemCode1 === itemCode1) ||
                ex.name.trim().toLowerCase() === name.toLowerCase()
            );

      const status: 'new' | 'update' | 'skip' | 'invalid' = !name
        ? 'invalid'
        : existingMatch
          ? duplicateMode === 'update'
            ? 'update'
            : 'skip'
          : 'new';

      const payload: Partial<Item> & { name: string; initialStock?: number } = {
        name,
        codeNumber: codeNumber && codeNumber > 0 ? Math.floor(codeNumber) : undefined,
        itemCode1,
        itemCode2,
        barcode,
        category,
        brand,
        manufacturer,
        locationColumn,
        locationShelf,
        baseUnit,
        initialStock,
        avgPurchasePrice,
        lastPurchasePrice: avgPurchasePrice,
        salePrice,
        salePrice2,
        salePrice3,
        minPrice,
        discountPercent,
        minQuantity,
      };

      return { rowNumber: idx + 1, status, payload };
    });
  }, [db, rawRows, mapping, duplicateMode]);

  const stats = useMemo(() => {
    let newCount = 0;
    let updateCount = 0;
    let skipCount = 0;
    let invalidCount = 0;
    for (const r of parsedItems) {
      if (r.status === 'new') newCount += 1;
      else if (r.status === 'update') updateCount += 1;
      else if (r.status === 'skip') skipCount += 1;
      else invalidCount += 1;
    }
    return { newCount, updateCount, skipCount, invalidCount, total: parsedItems.length };
  }, [parsedItems]);

  const handleConfirmImport = async () => {
    const validPayloads = parsedItems
      .filter((r) => r.status !== 'invalid')
      .map((r) => r.payload);

    if (validPayloads.length === 0) {
      showToast('يرجى التأكد من ربط عمود "اسم الصنف" ووجود صفوف صالحة للاستيراد', 'error');
      return;
    }

    setImporting(true);
    try {
      const summary = await importItems({
        items: validPayloads,
        warehouseId,
        duplicateMode,
        updateStockOnMatch,
      });
      showToast(
        `تم الاستيراد بنجاح: إضافة ${summary.addedCount} صنف، تحديث ${summary.updatedCount}، تخطى ${summary.skippedCount}`,
        'success'
      );
      onClose();
    } catch {
      // Error toast already handled by apiMutate
    } finally {
      setImporting(false);
    }
  };

  if (!db) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-5">
      <div className="bg-white w-full max-w-6xl max-h-[94vh] border border-slate-400 shadow-2xl flex flex-col overflow-hidden">
        {/* Title Bar */}
        <div className="bg-[#12A154] text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5" />
            <h2 className="font-bold text-base">استيراد قائمة الأصناف من Excel أو CSV</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hover:bg-white/15 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4 text-xs flex-1">
          {/* Step 1: Upload Zone & Templates */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`lg:col-span-8 border-2 border-dashed p-4 flex flex-col sm:flex-row items-center justify-between gap-3 cursor-pointer transition-colors ${
                dragging
                  ? 'border-[#12A154] bg-emerald-50'
                  : 'border-slate-300 bg-[#F8FAFC] hover:border-[#12A154]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                  e.target.value = '';
                }}
              />
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-[#12A154]/10 text-[#12A154] flex items-center justify-center shrink-0">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-900">
                    {fileName ? `الملف المحدد: ${fileName}` : 'اضغط لاختيار ملف Excel أو CSV أو اسحبه هنا'}
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    يدعم ملفات Excel (.xlsx / .xls) وملفات CSV باللغة العربية والإنجليزية
                  </div>
                </div>
              </div>
              <span className="bg-white border border-slate-400 px-4 py-1.5 font-bold shrink-0">
                اختيار ملف
              </span>
            </div>

            <div className="lg:col-span-4 border border-slate-300 bg-slate-50 p-3 flex flex-col justify-between gap-2">
              <div className="font-bold text-slate-800">تحميل ملف نموذج جاهز</div>
              <p className="text-[11px] text-slate-600">
                يمكنك تحميل ملف نموذج يحتوى على الأعمدة القياسية وتعبئته بأصنافك ثم رفعه هنا.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => downloadTemplate('xlsx')}
                  className="bg-white hover:bg-emerald-50 border border-slate-300 py-1.5 px-2 font-bold flex items-center justify-center gap-1 cursor-pointer text-[#12A154]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>نموذج Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadTemplate('csv')}
                  className="bg-white hover:bg-sky-50 border border-slate-300 py-1.5 px-2 font-bold flex items-center justify-center gap-1 cursor-pointer text-[#0284C7]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>نموذج CSV</span>
                </button>
              </div>
            </div>
          </div>

          {headers.length > 0 && (
            <>
              {/* Sheet selector + Import Options */}
              <div className="border border-slate-300 bg-[#F8FAFC] p-3 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                {sheetNames.length > 1 && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">ورقة العمل (Sheet)</label>
                    <select
                      value={selectedSheet}
                      onChange={(e) => {
                        const sName = e.target.value;
                        setSelectedSheet(sName);
                        if (workbook) loadSheetData(workbook, sName);
                      }}
                      className="w-full border border-slate-400 px-2 py-1.5 bg-white"
                    >
                      {sheetNames.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    المخزن المستهدف للرصيد الافتتاحى
                  </label>
                  <select
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="w-full border border-slate-400 px-2 py-1.5 bg-white"
                  >
                    {db.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    عند وجود صنف مكرر (بالاسم أو الكود أو الباركود)
                  </label>
                  <select
                    value={duplicateMode}
                    onChange={(e) =>
                      setDuplicateMode(e.target.value as 'skip' | 'update' | 'create_new')
                    }
                    className="w-full border border-slate-400 px-2 py-1.5 bg-white"
                  >
                    <option value="skip">تخطى المكرر (إضافة الجديد فقط)</option>
                    <option value="update">تحديث بيانات الصنف الموجود</option>
                    <option value="create_new">إضافة كصنف جديد دائماً</option>
                  </select>
                </div>

                {duplicateMode === 'update' && (
                  <label className="flex items-center gap-2 font-semibold text-slate-800 pb-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updateStockOnMatch}
                      onChange={(e) => setUpdateStockOnMatch(e.target.checked)}
                      className="accent-[#12A154]"
                    />
                    <span>تحديث الكمية المتاحة عند التطابق</span>
                  </label>
                )}
              </div>

              {/* Column Mapping */}
              <div className="border border-slate-300 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    ربط أعمدة الملف بحقول البرنامج (تم الربط التلقائى)
                  </span>
                  {mapping.name === undefined && (
                    <span className="text-rose-600 font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>يجب اختيار عمود «اسم الصنف» على الأقل</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {IMPORT_FIELDS.map((field) => (
                    <div key={field.key}>
                      <label className="block font-semibold text-slate-700 mb-0.5">
                        {field.label}
                        {field.required && <span className="text-rose-600"> *</span>}
                      </label>
                      <select
                        value={mapping[field.key] ?? -1}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setMapping((prev) => {
                            const next = { ...prev };
                            if (val < 0) delete next[field.key];
                            else next[field.key] = val;
                            return next;
                          });
                        }}
                        className={`w-full border px-2 py-1 bg-white ${
                          field.required && mapping[field.key] === undefined
                            ? 'border-rose-500 bg-rose-50'
                            : 'border-slate-400'
                        }`}
                      >
                        <option value={-1}>-- تجاهل --</option>
                        {headers.map((h, i) => (
                          <option key={`${i}-${h}`} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Summary Badges */}
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                <span className="bg-slate-100 border border-slate-300 px-3 py-1">
                  إجمالى الصفوف: <span className="font-mono-num">{stats.total}</span>
                </span>
                <span className="bg-emerald-100 text-emerald-900 border border-emerald-300 px-3 py-1">
                  أصناف جديدة: <span className="font-mono-num">{stats.newCount}</span>
                </span>
                <span className="bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1">
                  تحديث موجود: <span className="font-mono-num">{stats.updateCount}</span>
                </span>
                <span className="bg-slate-200 text-slate-800 border border-slate-300 px-3 py-1">
                  تخطى مكرر: <span className="font-mono-num">{stats.skipCount}</span>
                </span>
                {stats.invalidCount > 0 && (
                  <span className="bg-rose-100 text-rose-800 border border-rose-300 px-3 py-1">
                    بدون اسم (سيُتجاهل): <span className="font-mono-num">{stats.invalidCount}</span>
                  </span>
                )}
              </div>

              {/* Preview Table */}
              <div className="border border-slate-300 overflow-auto max-h-[260px]">
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold sticky top-0">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-center w-10">صف</th>
                      <th className="p-2 border-l border-slate-200 text-center">الحالة</th>
                      <th className="p-2 border-l border-slate-200 text-center bg-sky-50/70 text-[#0B3C5D]">الاستاند</th>
                      <th className="p-2 border-l border-slate-200 text-center bg-indigo-50/70 text-indigo-950">الرف</th>
                      <th className="p-2 border-l border-slate-200 text-center">رقم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-center">كود الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-center">الباركود</th>
                      <th className="p-2 border-l border-slate-200 text-right min-w-[160px]">اسم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-center">التصنيف</th>
                      <th className="p-2 border-l border-slate-200 text-center">الوحدة</th>
                      <th className="p-2 border-l border-slate-200 text-center">الكمية</th>
                      <th className="p-2 border-l border-slate-200 text-center">سعر الشراء</th>
                      <th className="p-2 text-center">سعر البيع</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedItems.slice(0, 100).map((row) => (
                      <tr key={row.rowNumber} className="border-b border-slate-200 hover:bg-slate-50">
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {row.rowNumber}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-bold">
                          {row.status === 'new' && (
                            <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5">جديد</span>
                          )}
                          {row.status === 'update' && (
                            <span className="bg-amber-100 text-amber-800 px-2 py-0.5">تحديث</span>
                          )}
                          {row.status === 'skip' && (
                            <span className="bg-slate-200 text-slate-700 px-2 py-0.5">تخطى</span>
                          )}
                          {row.status === 'invalid' && (
                            <span className="bg-rose-100 text-rose-700 px-2 py-0.5">ناقص الاسم</span>
                          )}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {row.payload.locationColumn ? (
                            <span className="inline-block bg-sky-50 border border-sky-200 text-[#0B3C5D] px-2 py-0.5 text-[11px] font-bold">
                              {row.payload.locationColumn}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {row.payload.locationShelf ? (
                            <span className="inline-block bg-indigo-50 border border-indigo-200 text-indigo-900 px-2 py-0.5 text-[11px] font-bold">
                              {row.payload.locationShelf}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {row.payload.codeNumber ?? 'تلقائى'}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {row.payload.itemCode1 || '-'}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {row.payload.barcode || '-'}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 font-semibold">
                          {row.payload.name || <span className="text-rose-500">—</span>}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center">
                          {row.payload.category || '-'}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center">
                          {row.payload.baseUnit}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(row.payload.initialStock ?? 0)}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(row.payload.avgPurchasePrice ?? 0)}
                        </td>
                        <td className="p-1.5 text-center font-mono-num font-bold">
                          {formatMoney(row.payload.salePrice ?? 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parsedItems.length > 100 && (
                  <div className="p-2 text-center text-[11px] bg-slate-50 text-slate-600 font-semibold border-t border-slate-200">
                    يتم عرض أول 100 صف في المعاينة فقط، وسيتم استيراد جميع الصفوف الصالحة ({stats.newCount + stats.updateCount}).
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-100 border-t border-slate-300 px-4 py-3 flex items-center justify-between gap-2 text-xs">
          <div className="text-slate-600">
            {headers.length > 0
              ? `جاهز لمعالجة ${stats.newCount + stats.updateCount} صنف`
              : 'اختر ملف Excel أو CSV لعرض المعاينة والبدء فى الاستيراد'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="bg-white hover:bg-slate-50 border border-slate-300 px-5 py-1.5 font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={importing || (stats.newCount + stats.updateCount === 0)}
              onClick={handleConfirmImport}
              className="bg-[#12A154] hover:bg-[#0e8846] disabled:opacity-45 text-white px-6 py-1.5 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{importing ? 'جارى الاستيراد...' : 'بدء الاستيراد والحفظ'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
