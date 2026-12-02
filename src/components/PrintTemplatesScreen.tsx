import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileEdit,
  FolderOpen,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type {
  BuiltInPrintTemplateId,
  CustomPrintTemplate,
  PrintDocType,
} from '../types/sahl';
import {
  BUILTIN_PRINT_TEMPLATES,
  PRINT_DOC_TYPES,
  TEMPLATE_EXCEL_TAGS,
  buildSamplePreviewData,
  getBuiltInTemplateConfig,
  getPrintDocTypeLabel,
} from '../utils/printTemplates';
import { PrintDocumentRenderer } from './PrintDocumentRenderer';

interface Props {
  tabId: string;
}

const ACCENT_SWATCHES = ['#2D2D2D', '#5BA15A', '#12A154', '#0284C7', '#9F2B3B', '#1E293B', '#D97706'];

export function PrintTemplatesScreen({ tabId }: Props) {
  const { db, updateSettings, closeTab, showToast } = useSahl();

  const [selectedDocType, setSelectedDocType] = useState<PrintDocType>('sale');
  const [previewSelection, setPreviewSelection] = useState<{
    source: 'builtin' | 'custom';
    id: string;
  }>(() => {
    const active = db?.settings.selectedPrintTemplates?.sale || 'Basic';
    const isCustom = (db?.settings.customPrintTemplates || []).some((t) => t.id === active);
    return { source: isCustom ? 'custom' : 'builtin', id: active };
  });

  // Modals matching Screenshots 5, 6, 7
  const [confirmAddModal, setConfirmAddModal] = useState<BuiltInPrintTemplateId | null>(null);
  const [nameInputModal, setNameInputModal] = useState<{
    baseId: BuiltInPrintTemplateId;
    name: string;
  } | null>(null);
  const [editorDraft, setEditorDraft] = useState<CustomPrintTemplate | null>(null);
  const [activeTagField, setActiveTagField] = useState<'header' | 'footer'>('header');
  const [confirmDeleteCustom, setConfirmDeleteCustom] = useState<CustomPrintTemplate | null>(null);
  const [showFolderModal, setShowFolderModal] = useState(false);

  const customTemplatesForDoc = useMemo(() => {
    if (!db) return [];
    return (db.settings.customPrintTemplates || []).filter((t) => t.docType === selectedDocType);
  }, [db, selectedDocType]);

  // Sync preview selection when user switches document type
  const handleSelectDocType = (docType: PrintDocType) => {
    setSelectedDocType(docType);
    const activeId = db?.settings.selectedPrintTemplates?.[docType] || 'Basic';
    const customMatch = (db?.settings.customPrintTemplates || []).find((t) => t.id === activeId);
    if (customMatch) {
      setPreviewSelection({ source: 'custom', id: customMatch.id });
    } else if ((BUILTIN_PRINT_TEMPLATES as string[]).includes(activeId)) {
      setPreviewSelection({ source: 'builtin', id: activeId });
    } else {
      setPreviewSelection({ source: 'builtin', id: 'Basic' });
    }
  };

  useEffect(() => {
    if (!confirmAddModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1' || e.key === 'Enter') {
        e.preventDefault();
        const base = confirmAddModal;
        setConfirmAddModal(null);
        setNameInputModal({ baseId: base, name: `${base}-Custom` });
      } else if (e.key === '2' || e.key === '3' || e.key === 'Escape') {
        e.preventDefault();
        setConfirmAddModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmAddModal]);

  if (!db) return null;

  const activeTemplateConfig: CustomPrintTemplate = useMemo(() => {
    if (previewSelection.source === 'custom') {
      const found = (db.settings.customPrintTemplates || []).find(
        (t) => t.id === previewSelection.id
      );
      if (found) return found;
    }
    const baseId = (BUILTIN_PRINT_TEMPLATES as string[]).includes(previewSelection.id)
      ? (previewSelection.id as BuiltInPrintTemplateId)
      : 'Basic';
    return getBuiltInTemplateConfig(baseId, selectedDocType);
  }, [db.settings.customPrintTemplates, previewSelection, selectedDocType]);

  const sampleData = useMemo(() => buildSamplePreviewData(selectedDocType), [selectedDocType]);

  const handleApplyAndClose = async () => {
    const nextSelected = {
      ...(db.settings.selectedPrintTemplates || {}),
      [selectedDocType]: previewSelection.id,
    };
    await updateSettings({ selectedPrintTemplates: nextSelected });
    closeTab(tabId);
  };

  const handleConfirmCreateCustom = async () => {
    if (!nameInputModal) return;
    const trimmed = nameInputModal.name.trim();
    if (!trimmed) {
      showToast('يرجى إدخال اسم التصميم الجديد', 'error');
      return;
    }
    const baseCfg = getBuiltInTemplateConfig(nameInputModal.baseId, selectedDocType);
    const created: CustomPrintTemplate = {
      ...baseCfg,
      id: `tpl-${Date.now()}`,
      name: trimmed,
      updatedAt: new Date().toISOString(),
    };
    const nextList = [...(db.settings.customPrintTemplates || []), created];
    const nextSelected = {
      ...(db.settings.selectedPrintTemplates || {}),
      [selectedDocType]: created.id,
    };
    await updateSettings({
      customPrintTemplates: nextList,
      selectedPrintTemplates: nextSelected,
    });
    setNameInputModal(null);
    setPreviewSelection({ source: 'custom', id: created.id });
    setEditorDraft(structuredClone(created));
  };

  const handleSaveEditorDraft = async () => {
    if (!editorDraft) return;
    if (!editorDraft.name.trim()) {
      showToast('يرجى إدخال اسم التصميم', 'error');
      return;
    }
    const updated: CustomPrintTemplate = {
      ...editorDraft,
      name: editorDraft.name.trim(),
      updatedAt: new Date().toISOString(),
    };
    const existing = db.settings.customPrintTemplates || [];
    const nextList = existing.some((t) => t.id === updated.id)
      ? existing.map((t) => (t.id === updated.id ? updated : t))
      : [...existing, updated];
    await updateSettings({ customPrintTemplates: nextList });
    setPreviewSelection({ source: 'custom', id: updated.id });
    setEditorDraft(null);
  };

  const handleDeleteCustomTemplate = async (tpl: CustomPrintTemplate) => {
    const nextList = (db.settings.customPrintTemplates || []).filter((t) => t.id !== tpl.id);
    const nextSelected = { ...(db.settings.selectedPrintTemplates || {}) };
    if (nextSelected[tpl.docType] === tpl.id) {
      nextSelected[tpl.docType] = 'Basic';
    }
    await updateSettings({
      customPrintTemplates: nextList,
      selectedPrintTemplates: nextSelected,
    });
    setConfirmDeleteCustom(null);
    setPreviewSelection({ source: 'builtin', id: 'Basic' });
  };

  const exportTemplateHtml = (tpl: CustomPrintTemplate) => {
    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<title>${tpl.name} - ${getPrintDocTypeLabel(tpl.docType)}</title>
<style>
  body { font-family: Tahoma, Arial, sans-serif; padding: 24px; color: #111827; }
  .sheet { max-width: ${tpl.paperWidth === '80mm' ? '320px' : '680px'}; margin: 0 auto; border: 1px solid #cbd5e1; padding: 20px; }
  .title { color: ${tpl.accentColor}; font-size: 24px; font-weight: bold; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
  th, td { border: 1px solid #94a3b8; padding: 6px; text-align: center; }
</style>
</head>
<body>
  <div class="sheet">
    ${tpl.headerGreeting ? `<div>${tpl.headerGreeting}</div>` : ''}
    <div class="title">${tpl.documentTitle}</div>
    <div>رقم المستند: &lt;Data.id#&gt; | التاريخ: &lt;Data.date1#&gt; | العميل: &lt;Account_title#&gt;</div>
    ${tpl.customHeaderTags ? `<p>${tpl.customHeaderTags}</p>` : ''}
    <table>
      <thead><tr><th>اسم الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالى</th></tr></thead>
      <tbody><tr><td>&lt;Items.title#&gt;</td><td>&lt;Items.qty#&gt;</td><td>&lt;Items.price#&gt;</td><td>&lt;Items.total_price#&gt;</td></tr></tbody>
    </table>
    <p>الإجمالى: &lt;Data.total_price#&gt; | الخصم: &lt;Data.discount#&gt; | الصافى: &lt;Data.net_price#&gt;</p>
    ${tpl.showAmountInWords ? `<p>تفقيط: &lt;AmountString#&gt;</p>` : ''}
    ${tpl.customFooterTags ? `<p>${tpl.customFooterTags}</p>` : ''}
    <div style="text-align:center;margin-top:16px;">${tpl.footerMessage}</div>
  </div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tpl.name.replace(/\s+/g, '_')}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('تم تصدير ملف النموذج بنجاح');
  };

  const selectedCustomObj =
    previewSelection.source === 'custom'
      ? customTemplatesForDoc.find((t) => t.id === previewSelection.id) || null
      : null;

  return (
    <div className="flex-1 bg-[#F8FAFC] flex flex-col overflow-hidden select-none">
      {/* Top Header Row matching Screenshots 2_c4c9e337, 3_b040a3a0, 4_95ac181b */}
      <div className="px-4 pt-2.5 pb-2 flex flex-wrap items-center justify-between gap-3 bg-white border-b border-slate-200 shrink-0">
        <h1 className="text-[28px] font-normal text-[#9F2B3B] leading-tight">
          تصميم نماذج الطباعة
        </h1>

        <div className="bg-[#FCD34D] border border-amber-400 px-6 py-2 text-xs font-bold text-slate-900 text-center">
          اختر نوع المستند ، ثم اختر أحد التصميمات الجاهزة ، أو أضف إلى تصميماتك لتعديله بسهولة
        </div>

        <button
          type="button"
          onClick={handleApplyAndClose}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-400 px-10 py-2 text-sm font-bold text-slate-800 cursor-pointer shadow-xs"
        >
          موافق
        </button>
      </div>

      {/* Main 4-Part Body: [1 & 2 Right Lists] | [Preview] | [Action Buttons] | [3 Left Custom List] */}
      <div className="flex-1 flex flex-col lg:flex-row gap-3 p-3 overflow-hidden">
        {/* RIGHT PANEL: [1] Document Types + [2] Built-in Templates */}
        <div className="w-full lg:w-56 shrink-0 flex flex-col gap-3 overflow-hidden">
          {/* [1] حدد نوع المستند */}
          <div className="flex flex-col gap-1 flex-1 min-h-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <span className="bg-[#12A154] text-white w-4 h-4 inline-flex items-center justify-center text-[11px] font-mono-num">
                1
              </span>
              <span>حدد نوع المستند</span>
            </div>
            <div className="flex-1 bg-white border border-slate-400 overflow-y-auto divide-y divide-slate-100 text-xs">
              {PRINT_DOC_TYPES.map((doc) => {
                const isSel = selectedDocType === doc.id;
                const activeForDoc = db.settings.selectedPrintTemplates?.[doc.id] || 'Basic';
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => handleSelectDocType(doc.id)}
                    className={`w-full px-2.5 py-1.5 text-right flex items-center justify-between gap-1 cursor-pointer ${
                      isSel
                        ? 'bg-[#0078D7] text-white font-bold'
                        : 'text-slate-800 hover:bg-sky-50'
                    }`}
                  >
                    <span>{doc.label}</span>
                    {activeForDoc !== 'Basic' && (
                      <span
                        className={`text-[10px] px-1 ${
                          isSel ? 'bg-white/20 text-white' : 'text-emerald-700'
                        }`}
                      >
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* [2] اختر أحد التصميمات الجاهزة */}
          <div className="flex flex-col gap-1 h-52 shrink-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <span className="bg-[#12A154] text-white w-4 h-4 inline-flex items-center justify-center text-[11px] font-mono-num">
                2
              </span>
              <span>اختر أحد التصميمات الجاهزة</span>
            </div>
            <div className="flex-1 bg-white border border-slate-400 overflow-y-auto divide-y divide-slate-100 text-xs">
              {BUILTIN_PRINT_TEMPLATES.map((tplName) => {
                const isSel =
                  previewSelection.source === 'builtin' && previewSelection.id === tplName;
                return (
                  <button
                    key={tplName}
                    type="button"
                    onClick={() => setPreviewSelection({ source: 'builtin', id: tplName })}
                    className={`w-full px-3 py-1.5 text-left font-medium cursor-pointer ${
                      isSel
                        ? 'bg-[#0078D7] text-white font-bold'
                        : 'text-slate-800 hover:bg-sky-50'
                    }`}
                  >
                    {tplName}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* CENTER: Live Template Document Preview */}
        <div className="flex-1 bg-[#E5E7EB] border border-slate-300 overflow-auto p-4 flex justify-center items-start">
          <div className="w-full flex justify-center">
            <PrintDocumentRenderer
              settings={db.settings}
              template={activeTemplateConfig}
              invoice={sampleData.invoice}
              voucher={sampleData.voucher}
              compactPreview
            />
          </div>
        </div>

        {/* ACTION BUTTONS COLUMN */}
        <div className="w-full lg:w-28 shrink-0 flex lg:flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              const baseId =
                previewSelection.source === 'builtin'
                  ? (previewSelection.id as BuiltInPrintTemplateId)
                  : activeTemplateConfig.baseTemplateId;
              setConfirmAddModal(baseId);
            }}
            className="flex-1 lg:flex-none bg-[#F3F4F6] hover:bg-slate-200 border border-slate-400 py-4 px-2 text-xs font-bold text-slate-800 flex flex-col items-center justify-center gap-1 text-center cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
            <span>أضف إلى تصميماتى</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (selectedCustomObj) {
                setEditorDraft(structuredClone(selectedCustomObj));
              } else {
                const baseId = activeTemplateConfig.baseTemplateId;
                setConfirmAddModal(baseId);
              }
            }}
            className="flex-1 lg:flex-none bg-[#F3F4F6] hover:bg-slate-200 border border-slate-400 py-4 px-2 text-xs font-bold text-slate-800 flex flex-col items-center justify-center gap-1 text-center cursor-pointer shadow-xs"
          >
            <FileEdit className="w-4 h-4 text-amber-600" />
            <span>تعديل</span>
          </button>

          <button
            type="button"
            disabled={!selectedCustomObj}
            onClick={() => selectedCustomObj && setConfirmDeleteCustom(selectedCustomObj)}
            className="flex-1 lg:flex-none bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-45 border border-slate-400 py-4 px-2 text-xs font-bold text-slate-800 flex flex-col items-center justify-center gap-1 text-center cursor-pointer shadow-xs"
          >
            <Trash2 className="w-4 h-4 text-rose-600" />
            <span>حذف</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFolderModal(true)}
            className="flex-1 lg:flex-none bg-[#F3F4F6] hover:bg-slate-200 border border-slate-400 py-4 px-2 text-xs font-bold text-slate-800 flex flex-col items-center justify-center gap-1 text-center cursor-pointer shadow-xs"
          >
            <FolderOpen className="w-4 h-4 text-[#0284C7]" />
            <span>عرض مجلد التصميمات</span>
          </button>
        </div>

        {/* FAR LEFT PANEL: [3] Custom Modified Templates */}
        <div className="w-full lg:w-52 shrink-0 flex flex-col gap-1 overflow-hidden">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <span className="bg-[#12A154] text-white w-4 h-4 inline-flex items-center justify-center text-[11px] font-mono-num">
              3
            </span>
            <span>أو اختر أحد تصميماتك المُعدّلة</span>
          </div>
          <div className="flex-1 bg-white border border-slate-400 overflow-y-auto divide-y divide-slate-100 text-xs">
            {customTemplatesForDoc.length === 0 ? (
              <div className="p-4 text-center text-slate-400 leading-relaxed">
                لا توجد تصميمات مُعدّلة لهذا المستند بعد. اضغط «أضف إلى تصميماتى» لإنشاء تصميم خاص.
              </div>
            ) : (
              customTemplatesForDoc.map((tpl) => {
                const isSel =
                  previewSelection.source === 'custom' && previewSelection.id === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setPreviewSelection({ source: 'custom', id: tpl.id })}
                    onDoubleClick={() => setEditorDraft(structuredClone(tpl))}
                    className={`w-full px-3 py-2 text-right flex items-center justify-between gap-2 cursor-pointer ${
                      isSel
                        ? 'bg-[#0078D7] text-white font-bold'
                        : 'text-slate-800 hover:bg-sky-50'
                    }`}
                  >
                    <span className="truncate">{tpl.name}</span>
                    <span className={`text-[10px] ${isSel ? 'text-white/80' : 'text-slate-400'}`}>
                      {tpl.baseTemplateId}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Coral Confirm Modal (Screenshot 5_ca326e35.jpg) */}
      {confirmAddModal && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-[540px] border border-slate-600 shadow-2xl overflow-hidden bg-white">
            <div className="bg-white px-3 py-1 text-xs font-semibold text-slate-800 border-b border-slate-300">
              هل ترغب بإضافة هذا التصميم إلى تصميماتك لتعديله ؟
            </div>
            <div className="bg-[#F26C57] text-white px-8 py-10 text-center space-y-8">
              <div className="text-2xl sm:text-3xl font-bold leading-snug">
                هل ترغب بإضافة هذا التصميم إلى تصميماتك لتعديله ؟
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      const base = confirmAddModal;
                      setConfirmAddModal(null);
                      setNameInputModal({ baseId: base, name: `${base}-Custom` });
                    }}
                    className="w-full bg-[#F3F4F6] hover:bg-white text-slate-900 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                    <span>نعم</span>
                  </button>
                  <div className="text-xs font-bold font-mono-num">1</div>
                </div>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setConfirmAddModal(null)}
                    className="w-full bg-[#F3F4F6] hover:bg-white text-slate-900 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <X className="w-4 h-4 text-rose-600" strokeWidth={3} />
                    <span>لا</span>
                  </button>
                  <div className="text-xs font-bold font-mono-num">2</div>
                </div>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setConfirmAddModal(null)}
                    className="w-full bg-[#F3F4F6] hover:bg-white text-slate-900 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <RotateCcw className="w-4 h-4 text-[#E85222]" />
                    <span>تراجع</span>
                  </button>
                  <div className="text-xs font-bold font-mono-num">3</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Blue Name Input Modal (Screenshot 6_81f5d49c.jpg) */}
      {nameInputModal && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="bg-[#00A2E8] w-full max-w-[540px] border border-slate-500 shadow-2xl overflow-hidden">
            <div className="bg-white px-3 py-1 text-xs font-semibold border-b border-slate-300 text-slate-800">
              ما اسم تصميمك الجديد ؟ يُفضل بالانجليزية
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleConfirmCreateCustom();
              }}
              className="p-8 text-center space-y-6"
            >
              <h3 className="text-2xl sm:text-3xl font-bold text-white leading-snug">
                ما اسم تصميمك الجديد ؟
                <br />
                يُفضل بالانجليزية
              </h3>
              <input
                type="text"
                autoFocus
                value={nameInputModal.name}
                onChange={(e) => setNameInputModal({ ...nameInputModal, name: e.target.value })}
                className="w-full max-w-sm mx-auto block bg-white px-4 py-2.5 text-lg text-center border border-slate-300"
              />
              <div className="flex justify-center gap-8">
                <button
                  type="submit"
                  className="bg-[#F3F4F6] hover:bg-white border border-slate-400 px-8 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                  <span>موافق</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNameInputModal(null)}
                  className="bg-[#F3F4F6] hover:bg-white border border-slate-400 px-8 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-orange-600" />
                  <span>إغلاق</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Template Visual & Tag Editor Modal (inspired by Screenshot 7_9e7ba1c4.jpg) */}
      {editorDraft && (
        <div className="fixed inset-0 bg-black/55 flex items-center justify-center z-50 p-3">
          <div className="bg-white w-full max-w-6xl h-[90vh] border border-slate-500 shadow-2xl flex flex-col overflow-hidden">
            {/* Title bar */}
            <div className="bg-[#1E7145] text-white px-4 py-2 flex items-center justify-between text-xs font-bold shrink-0">
              <span>
                تعديل نموذج الطباعة : {editorDraft.name} ({getPrintDocTypeLabel(editorDraft.docType)})
              </span>
              <button
                type="button"
                onClick={() => setEditorDraft(null)}
                className="cursor-pointer hover:text-amber-200 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
              {/* Settings & Excel-Tag Builder Pane */}
              <div className="w-full lg:w-[440px] border-l border-slate-300 p-4 overflow-y-auto space-y-4 text-xs bg-[#F8FAFC]">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">اسم النموذج</label>
                    <input
                      type="text"
                      value={editorDraft.name}
                      onChange={(e) => setEditorDraft({ ...editorDraft, name: e.target.value })}
                      className="w-full border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">مقاس الورق</label>
                    <select
                      value={editorDraft.paperWidth}
                      onChange={(e) =>
                        setEditorDraft({
                          ...editorDraft,
                          paperWidth: e.target.value as 'a4' | 'a5' | '80mm',
                        })
                      }
                      className="w-full border border-slate-300 bg-white px-2 py-1.5"
                    >
                      <option value="a4">A4 كامل</option>
                      <option value="a5">A5 نصف صفحة</option>
                      <option value="80mm">إيصال حرارى 80 مم</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">عنوان المستند</label>
                    <input
                      type="text"
                      value={editorDraft.documentTitle}
                      onChange={(e) =>
                        setEditorDraft({ ...editorDraft, documentTitle: e.target.value })
                      }
                      className="w-full border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">رسالة الترحيب أعلى المستند</label>
                    <input
                      type="text"
                      value={editorDraft.headerGreeting}
                      onChange={(e) =>
                        setEditorDraft({ ...editorDraft, headerGreeting: e.target.value })
                      }
                      placeholder="أهلا بكم"
                      className="w-full border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">رسالة التذييل</label>
                  <input
                    type="text"
                    value={editorDraft.footerMessage}
                    onChange={(e) =>
                      setEditorDraft({ ...editorDraft, footerMessage: e.target.value })
                    }
                    className="w-full border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </div>

                {/* Color Accent */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">لون النموذج</label>
                  <div className="flex items-center gap-2">
                    {ACCENT_SWATCHES.map((clr) => (
                      <button
                        key={clr}
                        type="button"
                        onClick={() => setEditorDraft({ ...editorDraft, accentColor: clr })}
                        className={`w-6 h-6 border cursor-pointer ${
                          editorDraft.accentColor === clr ? 'ring-2 ring-offset-1 ring-slate-900' : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: clr }}
                      />
                    ))}
                    <input
                      type="color"
                      value={editorDraft.accentColor}
                      onChange={(e) =>
                        setEditorDraft({ ...editorDraft, accentColor: e.target.value })
                      }
                      className="w-8 h-6 border border-slate-300 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Visibility Toggles */}
                <div className="bg-white border border-slate-300 p-3 space-y-2">
                  <div className="font-bold text-slate-800 border-b border-slate-200 pb-1">
                    الحقول والأعمدة الظاهرة فى الطباعة
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['showLogoBadge', 'شعار / مربع العنوان'],
                        ['showContactLines', 'بيانات الاتصال والعنوان'],
                        ['showAccountDetails', 'اسم العميل / المورد'],
                        ['showSalesRep', 'اسم المندوب'],
                        ['showUsername', 'اسم المستخدم'],
                        ['showBalanceSummary', 'الرصيد السابق والحالى'],
                        ['showItemCode', 'عمود رقم الصنف'],
                        ['showUnit', 'عمود الوحدة'],
                        ['showDiscount', 'عمود الخصم'],
                        ['showSerials', 'أكواد السيريال'],
                        ['showAmountInWords', 'تفقيط المبلغ (<AmountString#>)'],
                      ] as const
                    ).map(([field, label]) => (
                      <label key={field} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editorDraft[field]}
                          onChange={(e) =>
                            setEditorDraft({ ...editorDraft, [field]: e.target.checked })
                          }
                          className="w-3.5 h-3.5 accent-[#12A154]"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Sahl Excel Tag Customization Box (matching Screenshot 7_9e7ba1c4.jpg) */}
                <div className="bg-white border border-slate-300 p-3 space-y-2">
                  <div className="font-bold text-[#1E7145]">
                    حقول وأكواد Excel الديناميكية (اضغط على الكود لإدراجه)
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {TEMPLATE_EXCEL_TAGS.map((item) => (
                      <button
                        key={item.tag}
                        type="button"
                        title={item.label}
                        onClick={() => {
                          if (activeTagField === 'header') {
                            setEditorDraft({
                              ...editorDraft,
                              customHeaderTags: `${editorDraft.customHeaderTags ? `${editorDraft.customHeaderTags} ` : ''}${item.label}: ${item.tag}`,
                            });
                          } else {
                            setEditorDraft({
                              ...editorDraft,
                              customFooterTags: `${editorDraft.customFooterTags ? `${editorDraft.customFooterTags} ` : ''}${item.label}: ${item.tag}`,
                            });
                          }
                        }}
                        className="bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 px-2 py-0.5 text-[11px] font-mono-num text-emerald-900 cursor-pointer"
                      >
                        {item.tag}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">سطر إضافى أعلى الجدول</label>
                    <textarea
                      rows={2}
                      value={editorDraft.customHeaderTags}
                      onFocus={() => setActiveTagField('header')}
                      onChange={(e) =>
                        setEditorDraft({ ...editorDraft, customHeaderTags: e.target.value })
                      }
                      placeholder="مثال: رقم: <Data.id#> | المرجع: <Data.reference#>"
                      className="w-full border border-slate-300 px-2 py-1 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">سطر إضافى أسفل الجدول</label>
                    <textarea
                      rows={2}
                      value={editorDraft.customFooterTags}
                      onFocus={() => setActiveTagField('footer')}
                      onChange={(e) =>
                        setEditorDraft({ ...editorDraft, customFooterTags: e.target.value })
                      }
                      placeholder="مثال: تفقيط المبلغ: <AmountString#>"
                      className="w-full border border-slate-300 px-2 py-1 font-mono-num"
                    />
                  </div>
                </div>
              </div>

              {/* Live Preview Pane inside Editor */}
              <div className="flex-1 bg-[#E5E7EB] p-5 overflow-auto flex justify-center items-start">
                <PrintDocumentRenderer
                  settings={db.settings}
                  template={editorDraft}
                  invoice={sampleData.invoice}
                  voucher={sampleData.voucher}
                  compactPreview
                />
              </div>
            </div>

            <div className="bg-slate-100 border-t border-slate-300 px-5 py-2.5 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => exportTemplateHtml(editorDraft)}
                className="bg-white hover:bg-slate-50 border border-slate-300 px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>تصدير كملف HTML</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveEditorDraft}
                  className="bg-[#12A154] hover:bg-[#0e8a47] text-white px-6 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" strokeWidth={3} />
                  <span>حفظ التعديلات</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditorDraft(null)}
                  className="bg-white border border-slate-300 px-5 py-1.5 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Custom Template */}
      {confirmDeleteCustom && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-sm border border-slate-400 shadow-2xl p-5 space-y-4">
            <h3 className="font-bold text-base text-rose-700">تأكيد حذف نموذج الطباعة</h3>
            <p className="text-xs text-slate-700">
              هل تريد حذف التصميم <span className="font-bold">"{confirmDeleteCustom.name}"</span>؟
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCustom(null)}
                className="bg-slate-100 border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCustomTemplate(confirmDeleteCustom)}
                className="bg-rose-600 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                حذف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Templates Folder Modal ("عرض مجلد التصميمات") */}
      {showFolderModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-2xl border border-slate-400 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="bg-[#0284C7] text-white px-4 py-2 flex items-center justify-between text-xs font-bold">
              <span>مجلد تصميمات الطباعة المحفوظة</span>
              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                className="cursor-pointer font-bold"
              >
                ✕
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2 text-xs">
              {(db.settings.customPrintTemplates || []).length === 0 ? (
                <div className="py-10 text-center text-slate-400">
                  لا توجد ملفات تصميمات مُعدّلة محفوظة حالياً. استخدم «أضف إلى تصميماتى» لحفظ تصميم جديد.
                </div>
              ) : (
                <table className="w-full border-collapse border border-slate-300">
                  <thead className="bg-slate-100 font-bold">
                    <tr>
                      <th className="p-2 border-l border-slate-300 text-right">اسم التصميم</th>
                      <th className="p-2 border-l border-slate-300 text-center">نوع المستند</th>
                      <th className="p-2 border-l border-slate-300 text-center">القالب الأساسى</th>
                      <th className="p-2 text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(db.settings.customPrintTemplates || []).map((tpl) => (
                      <tr key={tpl.id} className="border-t border-slate-200">
                        <td className="p-2 border-l border-slate-200 font-bold">{tpl.name}</td>
                        <td className="p-2 border-l border-slate-200 text-center">
                          {getPrintDocTypeLabel(tpl.docType)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {tpl.baseTemplateId}
                        </td>
                        <td className="p-2 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => exportTemplateHtml(tpl)}
                              className="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-2.5 py-1 font-bold cursor-pointer"
                            >
                              تصدير HTML
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowFolderModal(false);
                                handleSelectDocType(tpl.docType);
                                setPreviewSelection({ source: 'custom', id: tpl.id });
                                setEditorDraft(structuredClone(tpl));
                              }}
                              className="bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 px-2.5 py-1 font-bold cursor-pointer"
                            >
                              تعديل
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="bg-slate-100 border-t border-slate-300 px-4 py-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                className="bg-white border border-slate-300 px-5 py-1.5 text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
