import React, { useState } from 'react';
import {
  Plus,
  FileEdit,
  X,
  Power,
  Hand,
  Check,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  Percent,
  Settings2,
  Type,
  ZoomIn,
  ZoomOut,
  Bold,
  Palette,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type {
  AppAppearanceSettings,
  UserAccount,
} from '../types/sahl';
import { UserPermissionsModal } from './UserPermissionsModal';
import { SahlLogo } from './SahlLogo';
import { CategoryMarginPolicyView } from './CategoryMarginPolicyView';
import { resolveAppBranding } from '../utils/appBranding';
import {
  APP_FONT_COLOR_PRESETS,
  APP_FONT_OPTIONS,
  applyAppearanceToDocument,
  clampFontScalePercent,
  clampZoomPercent,
  DEFAULT_APPEARANCE,
  getFontCssValue,
  resolveAppearance,
} from '../utils/appAppearance';

interface Props {
  tabId: string;
}

export function ProgramSettingsScreen({ tabId }: Props) {
  const {
    db,
    closeTab,
    updateSettings,
    saveWarehouse,
    deleteWarehouse,
    saveSafe,
    deleteSafe,
    reorderEntities,
    saveUser,
    deleteUser,
    showToast,
  } = useSahl();

  const [selectedWhId, setSelectedWhId] = useState<string>(db?.warehouses[0]?.id || '');
  const [selectedSafeId, setSelectedSafeId] = useState<string>(db?.safes[0]?.id || '');
  const [selectedUserId, setSelectedUserId] = useState<string>(db?.users[0]?.id || '');

  // Prompt modal for Warehouse ("اسم المخزن ؟")
  const [nameDialog, setNameDialog] = useState<{
    mode: 'new' | 'edit';
    id?: string;
    value: string;
  } | null>(null);

  // Payment Method / Safe Modal ("خزينة / طريقة السداد") matching Screenshot 3_2b8d276c.jpg
  const [safeModal, setSafeModal] = useState<{
    mode: 'new' | 'edit';
    id?: string;
    name: string;
    commissionPercent: string;
    minCommission: string;
    fixedCommission: string;
    isActive: boolean;
  } | null>(null);

  const [userModal, setUserModal] = useState<{ open: boolean; user: UserAccount | null }>({
    open: false,
    user: null,
  });

  const [activeView, setActiveView] = useState<'general' | 'margin_policy'>('general');
  const [showAdvancedModal, setShowAdvancedModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'warehouse' | 'safe' | 'user';
    id: string;
    label: string;
  } | null>(null);

  const [appearanceDraft, setAppearanceDraft] = useState<AppAppearanceSettings>(() =>
    resolveAppearance(db?.settings)
  );

  React.useEffect(() => {
    setAppearanceDraft(resolveAppearance(db?.settings));
  }, [db?.settings?.appearance]);

  if (!db) return null;
  const s = db.settings;
  const enabledMarginsCount = Object.values(s.categoryProfitMargins || {}).filter((r) => r.enabled).length;
  const activeShortName = resolveAppBranding(s).appShortName;

  const previewAppearance = (partial: Partial<AppAppearanceSettings>) => {
    const next = resolveAppearance({
      appearance: { ...appearanceDraft, ...partial },
    });
    setAppearanceDraft(next);
    applyAppearanceToDocument(next);
    return next;
  };

  const commitAppearance = (next: AppAppearanceSettings) => {
    setAppearanceDraft(next);
    applyAppearanceToDocument(next);
    void updateSettings({ appearance: next });
  };

  const handleSaveNameDialog = async () => {
    if (!nameDialog || !nameDialog.value.trim()) return;
    await saveWarehouse(nameDialog.value, nameDialog.id);
    setNameDialog(null);
  };

  const handleSaveSafeModal = async () => {
    if (!safeModal) return;
    if (!safeModal.name.trim()) {
      showToast('يرجى إدخال اسم الخزينة / طريقة السداد', 'error');
      return;
    }
    await saveSafe({
      id: safeModal.id,
      name: safeModal.name.trim(),
      commissionPercent: Math.max(0, Number(safeModal.commissionPercent) || 0),
      minCommission: Math.max(0, Number(safeModal.minCommission) || 0),
      fixedCommission: Math.max(0, Number(safeModal.fixedCommission) || 0),
      isActive: safeModal.isActive,
    });
    setSafeModal(null);
  };

  const moveItem = async (kind: 'warehouses' | 'safes' | 'users', id: string, dir: -1 | 1) => {
    const list =
      kind === 'warehouses'
        ? db.warehouses
        : kind === 'safes'
          ? db.safes
          : db.users;
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const ids = list.map((x) => x.id);
    const [removed] = ids.splice(idx, 1);
    ids.splice(targetIdx, 0, removed);
    await reorderEntities(kind, ids);
  };

  return (
    <div className="flex-1 bg-white overflow-y-auto p-6">
      <div className="max-w-[1160px] mx-auto space-y-6">
        {activeView === 'margin_policy' ? (
          <CategoryMarginPolicyView onBack={() => setActiveView('general')} />
        ) : (
          <>
        {/* Top Row: Title & internal screen tabs right, Close button left */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="text-3xl font-bold text-[#489578]">إعداد {activeShortName}</h1>
            <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 p-1">
              <button
                type="button"
                onClick={() => setActiveView('general')}
                className="bg-white text-[#489578] border border-slate-300 px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>الإعدادات العامة</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('margin_policy')}
                className="text-slate-700 hover:bg-white hover:text-[#489578] px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Percent className="w-3.5 h-3.5 text-[#12A154]" />
                <span>سياسة هوامش الربح للتصنيفات</span>
                {enabledMarginsCount > 0 && (
                  <span className="bg-[#12A154] text-white text-[10px] font-mono-num px-1.5 py-0.5">
                    {enabledMarginsCount}
                  </span>
                )}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#FAD961] hover:bg-[#f6cf43] border border-amber-400 px-8 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer shadow-xs"
          >
            <Power className="w-4 h-4 text-slate-800" />
            <span>إغلاق</span>
          </button>
        </div>

        {/* Main 2-Column Split: Right = Lists (Warehouses, Safes/Payment Methods, Users), Left = Project & Price Lists & Options */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Right Column: Warehouses, Safes / Payment Methods, Users */}
          <div className="lg:col-span-5 space-y-6">
            {/* المخازن / الفروع */}
            <EntityListBlock
              title="المخازن / الفروع"
              items={db.warehouses.map((w) => ({
                id: w.id,
                label: w.name,
                isActive: w.isActive !== false,
              }))}
              selectedId={selectedWhId}
              onSelect={setSelectedWhId}
              onToggleActive={async (id, nextActive) => {
                const wh = db.warehouses.find((w) => w.id === id);
                if (wh) await saveWarehouse(wh.name, wh.id, nextActive);
              }}
              onMoveUp={() => moveItem('warehouses', selectedWhId, -1)}
              onMoveDown={() => moveItem('warehouses', selectedWhId, 1)}
              onNew={() => setNameDialog({ mode: 'new', value: '' })}
              onEdit={() => {
                const wh = db.warehouses.find((w) => w.id === selectedWhId);
                if (wh) setNameDialog({ mode: 'edit', id: wh.id, value: wh.name });
              }}
              onDelete={() => {
                const wh = db.warehouses.find((w) => w.id === selectedWhId);
                if (wh) setConfirmDelete({ kind: 'warehouse', id: wh.id, label: wh.name });
              }}
            />

            {/* الخزائن / طرق السداد */}
            <EntityListBlock
              title="الخزائن / طرق السداد"
              items={db.safes.map((sf) => {
                const parts: string[] = [];
                if ((sf.commissionPercent || 0) > 0) parts.push(`${sf.commissionPercent}%`);
                if ((sf.fixedCommission || 0) > 0) parts.push(`+${sf.fixedCommission}`);
                return {
                  id: sf.id,
                  label: sf.name,
                  badge: parts.length > 0 ? parts.join(' ') : undefined,
                  isActive: sf.isActive !== false,
                };
              })}
              selectedId={selectedSafeId}
              onSelect={setSelectedSafeId}
              onToggleActive={async (id, nextActive) => {
                const sf = db.safes.find((x) => x.id === id);
                if (sf) await saveSafe({ id: sf.id, isActive: nextActive });
              }}
              onMoveUp={() => moveItem('safes', selectedSafeId, -1)}
              onMoveDown={() => moveItem('safes', selectedSafeId, 1)}
              onNew={() =>
                setSafeModal({
                  mode: 'new',
                  name: '',
                  commissionPercent: '0',
                  minCommission: '0',
                  fixedCommission: '0',
                  isActive: true,
                })
              }
              onEdit={() => {
                const sf = db.safes.find((x) => x.id === selectedSafeId);
                if (sf) {
                  setSafeModal({
                    mode: 'edit',
                    id: sf.id,
                    name: sf.name,
                    commissionPercent: String(sf.commissionPercent ?? 0),
                    minCommission: String(sf.minCommission ?? 0),
                    fixedCommission: String(sf.fixedCommission ?? 0),
                    isActive: sf.isActive !== false,
                  });
                }
              }}
              onDelete={() => {
                const sf = db.safes.find((x) => x.id === selectedSafeId);
                if (sf) setConfirmDelete({ kind: 'safe', id: sf.id, label: sf.name });
              }}
            />

            {/* مستخدمى البرنامج */}
            <EntityListBlock
              title="مستخدمى البرنامج"
              items={db.users.map((u) => ({
                id: u.id,
                label: u.username,
                isActive: u.isActive !== false,
              }))}
              selectedId={selectedUserId}
              onSelect={setSelectedUserId}
              onToggleActive={async (id, nextActive) => {
                const usr = db.users.find((u) => u.id === id);
                if (usr) {
                  if (usr.id === 'usr-admin' && !nextActive) {
                    showToast('لا يمكن تعطيل مدير النظام الأساسي', 'error');
                    return;
                  }
                  await saveUser({ ...usr, isActive: nextActive });
                }
              }}
              onMoveUp={() => moveItem('users', selectedUserId, -1)}
              onMoveDown={() => moveItem('users', selectedUserId, 1)}
              onNew={() => setUserModal({ open: true, user: null })}
              onEdit={() => {
                const usr = db.users.find((u) => u.id === selectedUserId);
                if (usr) setUserModal({ open: true, user: usr });
              }}
              onDelete={() => {
                const usr = db.users.find((u) => u.id === selectedUserId);
                if (usr) setConfirmDelete({ kind: 'user', id: usr.id, label: usr.username });
              }}
            />
          </div>

          {/* Left Column: Appearance, Project Details, Price Lists, Other Options, Advanced */}
          <div className="lg:col-span-7 space-y-7">

            {/* مظهر العرض والخطوط وحجم التطبيق */}
            <div className="bg-slate-50 border border-slate-300 rounded-lg p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded bg-[#12A154] text-white flex items-center justify-center shrink-0">
                    <Type className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#489578]">مظهر التطبيق والخطوط</h2>
                    <p className="text-[11px] text-slate-500">
                      تكبير وتصغير التطبيق والخط، اختيار نوع الخط، التغليظ (Bold)، ولون الخط
                    </p>
                  </div>
                </div>
                {(appearanceDraft.appZoomPercent !== 100 ||
                  appearanceDraft.fontScalePercent !== 100 ||
                  appearanceDraft.fontFamily !== 'cairo' ||
                  appearanceDraft.fontBold ||
                  Boolean(appearanceDraft.fontColor)) && (
                  <button
                    type="button"
                    onClick={() => commitAppearance({ ...DEFAULT_APPEARANCE })}
                    className="text-xs font-semibold text-slate-600 hover:text-rose-600 underline cursor-pointer flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>استعادة الافتراضي</span>
                  </button>
                )}
              </div>

              {/* 1. App Zoom + Font Size */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* تكبير / تصغير التطبيق */}
                <div className="bg-white border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">حجم التطبيق (تكبير / تصغير)</span>
                    <span className="font-mono-num text-xs font-bold bg-emerald-50 text-[#0B723A] border border-emerald-200 px-2 py-0.5">
                      {appearanceDraft.appZoomPercent}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      title="تصغير التطبيق"
                      onClick={() =>
                        commitAppearance(
                          previewAppearance({
                            appZoomPercent: clampZoomPercent(appearanceDraft.appZoomPercent - 5),
                          })
                        )
                      }
                      className="bg-slate-100 hover:bg-slate-200 border border-slate-300 p-1.5 cursor-pointer"
                    >
                      <ZoomOut className="w-3.5 h-3.5 text-slate-700" />
                    </button>
                    <input
                      type="range"
                      min={75}
                      max={140}
                      step={5}
                      value={appearanceDraft.appZoomPercent}
                      onChange={(e) =>
                        previewAppearance({ appZoomPercent: Number(e.target.value) })
                      }
                      onPointerUp={() => commitAppearance(appearanceDraft)}
                      onKeyUp={() => commitAppearance(appearanceDraft)}
                      className="flex-1 accent-[#12A154] cursor-pointer"
                    />
                    <button
                      type="button"
                      title="تكبير التطبيق"
                      onClick={() =>
                        commitAppearance(
                          previewAppearance({
                            appZoomPercent: clampZoomPercent(appearanceDraft.appZoomPercent + 5),
                          })
                        )
                      }
                      className="bg-slate-100 hover:bg-slate-200 border border-slate-300 p-1.5 cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5 text-slate-700" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    {[85, 100, 110, 125].map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() => commitAppearance(previewAppearance({ appZoomPercent: z }))}
                        className={`flex-1 py-0.5 text-[11px] font-mono-num font-bold border cursor-pointer ${
                          appearanceDraft.appZoomPercent === z
                            ? 'bg-[#12A154] text-white border-[#0E8F4B]'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {z}%
                      </button>
                    ))}
                  </div>
                </div>

                {/* تكبير / تصغير الخط */}
                <div className="bg-white border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">حجم الخط</span>
                    <span className="font-mono-num text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200 px-2 py-0.5">
                      {appearanceDraft.fontScalePercent}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      title="تصغير الخط"
                      onClick={() =>
                        commitAppearance(
                          previewAppearance({
                            fontScalePercent: clampFontScalePercent(
                              appearanceDraft.fontScalePercent - 5
                            ),
                          })
                        )
                      }
                      className="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-2 py-1 text-xs font-bold cursor-pointer"
                    >
                      أ-
                    </button>
                    <input
                      type="range"
                      min={80}
                      max={140}
                      step={5}
                      value={appearanceDraft.fontScalePercent}
                      onChange={(e) =>
                        previewAppearance({ fontScalePercent: Number(e.target.value) })
                      }
                      onPointerUp={() => commitAppearance(appearanceDraft)}
                      onKeyUp={() => commitAppearance(appearanceDraft)}
                      className="flex-1 accent-[#0284C7] cursor-pointer"
                    />
                    <button
                      type="button"
                      title="تكبير الخط"
                      onClick={() =>
                        commitAppearance(
                          previewAppearance({
                            fontScalePercent: clampFontScalePercent(
                              appearanceDraft.fontScalePercent + 5
                            ),
                          })
                        )
                      }
                      className="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-2 py-1 text-xs font-bold cursor-pointer"
                    >
                      أ+
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    {[90, 100, 115, 130].map((fs) => (
                      <button
                        key={fs}
                        type="button"
                        onClick={() => commitAppearance(previewAppearance({ fontScalePercent: fs }))}
                        className={`flex-1 py-0.5 text-[11px] font-mono-num font-bold border cursor-pointer ${
                          appearanceDraft.fontScalePercent === fs
                            ? 'bg-[#0284C7] text-white border-sky-700'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {fs}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 2. Font Family */}
              <div className="bg-white border border-slate-200 p-3 space-y-2">
                <div className="text-xs font-bold text-slate-800">نوع الخط</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {APP_FONT_OPTIONS.map((font) => {
                    const selected = appearanceDraft.fontFamily === font.key;
                    return (
                      <button
                        key={font.key}
                        type="button"
                        onClick={() =>
                          commitAppearance(previewAppearance({ fontFamily: font.key }))
                        }
                        style={{ fontFamily: font.cssValue }}
                        className={`p-2 text-right border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-emerald-50 border-[#12A154] ring-1 ring-[#12A154] text-[#0B723A]'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                        }`}
                      >
                        <div className="text-xs font-bold truncate">{font.label}</div>
                        <div className="text-[10px] opacity-75 truncate">{font.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Bold Toggle + Font Color */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                {/* Bold Toggle */}
                <div className="sm:col-span-4 bg-white border border-slate-200 p-3 flex flex-col justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800">سمك الخط</div>
                  <button
                    type="button"
                    onClick={() =>
                      commitAppearance(previewAppearance({ fontBold: !appearanceDraft.fontBold }))
                    }
                    className={`w-full py-2 px-3 border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                      appearanceDraft.fontBold
                        ? 'bg-[#12A154] text-white border-[#0E8F4B] shadow-xs'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-300'
                    }`}
                  >
                    <Bold className="w-4 h-4" strokeWidth={2.8} />
                    <span>{appearanceDraft.fontBold ? 'خط عريض (BOLD) مفعل' : 'تفعيل خط عريض (BOLD)'}</span>
                  </button>
                </div>

                {/* Font Color */}
                <div className="sm:col-span-8 bg-white border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-[#489578]" />
                      <span>لون الخط</span>
                    </span>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                      <span>لون مخصص:</span>
                      <input
                        type="color"
                        value={appearanceDraft.fontColor || '#0F172A'}
                        onChange={(e) => previewAppearance({ fontColor: e.target.value })}
                        onBlur={() => commitAppearance(appearanceDraft)}
                        className="w-7 h-6 border border-slate-300 bg-white cursor-pointer p-0"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {APP_FONT_COLOR_PRESETS.map((preset) => {
                      const active = appearanceDraft.fontColor === preset.value;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            commitAppearance(previewAppearance({ fontColor: preset.value }))
                          }
                          className={`px-2 py-1 border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                            active
                              ? 'border-slate-900 bg-slate-100 ring-1 ring-slate-400'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 border border-slate-300 shrink-0"
                            style={{ backgroundColor: preset.value || '#0F172A' }}
                          />
                          <span className="sahl-ignore-color text-slate-800">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Live Preview Box */}
              <div className="bg-white border border-dashed border-slate-300 p-3 flex flex-wrap items-center justify-between gap-3">
                <div
                  style={{
                    fontFamily: getFontCssValue(appearanceDraft.fontFamily),
                    fontWeight: appearanceDraft.fontBold ? 700 : 500,
                    color: appearanceDraft.fontColor || '#0F172A',
                  }}
                  className="sahl-ignore-bold sahl-ignore-color text-sm"
                >
                  معاينة الخط: فاتورة مبيعات رقم 3201 — الإجمالى 1,250.00 ج.م
                </div>
                <button
                  type="button"
                  onClick={() => commitAppearance(appearanceDraft)}
                  className="bg-[#12A154] hover:bg-[#0E8F4B] text-white px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>حفظ إعدادات المظهر</span>
                </button>
              </div>
            </div>

            {/* المشروع */}
            <div className="space-y-3">
              <h2 className="text-xl font-bold text-[#489578]">المشروع</h2>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">اسم المشروع / الشركة</label>
                <input
                  type="text"
                  value={s.projectName}
                  onChange={(e) => updateSettings({ projectName: e.target.value })}
                  className="w-full max-w-md border border-slate-400 px-3 py-1.5 text-sm text-right"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-slate-700">
                  بيانات الاتصال (تظهر فى طباعة الفواتير)
                </label>
                {[0, 1, 2].map((idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={s.contactLines[idx] || ''}
                    onChange={(e) => {
                      const next: [string, string, string] = [...s.contactLines] as [string, string, string];
                      next[idx] = e.target.value;
                      updateSettings({ contactLines: next });
                    }}
                    className="w-full border border-slate-400 px-3 py-1.5 text-sm text-right"
                  />
                ))}
              </div>
            </div>

            {/* قوائم أسعار البيع */}
            <div className="space-y-3">
              <h2 className="text-xl font-bold text-[#489578]">قوائم أسعار البيع</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  'اسم سعر البيع الأول',
                  'اسم سعر البيع الثانى',
                  'اسم سعر البيع الثالث',
                ].map((label, idx) => (
                  <div key={label}>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">{label}</label>
                    <input
                      type="text"
                      value={s.priceListNames[idx] || ''}
                      onChange={(e) => {
                        const next: [string, string, string] = [...s.priceListNames] as [string, string, string];
                        next[idx] = e.target.value;
                        updateSettings({ priceListNames: next });
                      }}
                      className="w-full border border-slate-400 px-2.5 py-1.5 text-sm text-center"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* خيارات أخرى */}
            <div className="space-y-2.5">
              <h2 className="text-xl font-bold text-[#489578]">خيارات أخرى</h2>
              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.showSerialInInvoice}
                  onChange={(e) => updateSettings({ showSerialInInvoice: e.target.checked })}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>إظهار أكواد السيريال (Serial Numbers) فى الفاتورة</span>
              </label>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.showShipmentInInvoice}
                  onChange={(e) => updateSettings({ showShipmentInInvoice: e.target.checked })}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>إظهار كود الشحنة فى الفاتورة</span>
              </label>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.autoShowItemDetailsAfterAdd}
                  onChange={(e) => updateSettings({ autoShowItemDetailsAfterAdd: e.target.checked })}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>عرض شاشة تفاصيل الصنف (الخصم | رقم السيريال | الشحنة) بعد إضافته تلقائيا</span>
              </label>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.showChangeCalculatorAfterSale}
                  onChange={(e) => updateSettings({ showChangeCalculatorAfterSale: e.target.checked })}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>إظهار حاسبة باقى المبلغ الذى دفعه العميل بعد حفظ فاتورة المبيعات</span>
              </label>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.showReorderAlertOnLogin !== false}
                  onChange={(e) => updateSettings({ showReorderAlertOnLogin: e.target.checked })}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>عرض تنبيه حد الطلب تلقائياً في لوحة التحكم عند تسجيل الدخول</span>
              </label>
            </div>

            {/* سياسة هوامش الربح + إعدادات متقدمة Buttons */}
            <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveView('margin_policy')}
                className="bg-[#F2FBF6] hover:bg-[#e3f7ec] border border-[#12A154]/50 text-[#0B723A] px-5 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                <Percent className="w-4 h-4 text-[#12A154]" />
                <span>سياسة هوامش الربح للتصنيفات</span>
                {enabledMarginsCount > 0 && (
                  <span className="bg-[#12A154] text-white text-[10px] font-mono-num px-1.5 py-0.5">
                    {enabledMarginsCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowAdvancedModal(true)}
                className="bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 px-6 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                <Hand className="w-4 h-4 text-[#0284C7]" />
                <span>إعدادات متقدمة</span>
              </button>
            </div>
          </div>
        </div>
          </>
        )}
      </div>

      {/* Blue Name Modal: "اسم المخزن ؟" */}
      {nameDialog && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-[560px] border border-slate-500 shadow-2xl overflow-hidden bg-[#00A2E8]">
            <div className="bg-white px-3 py-1 text-xs text-slate-700 font-semibold border-b border-slate-300">
              اسم المخزن ؟
            </div>
            <div className="p-8 text-center space-y-6">
              <h3 className="text-3xl font-bold text-white">اسم المخزن ؟</h3>
              <input
                type="text"
                autoFocus
                value={nameDialog.value}
                onChange={(e) => setNameDialog({ ...nameDialog, value: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveNameDialog()}
                className="w-full max-w-md mx-auto block bg-white border border-slate-300 px-4 py-2.5 text-lg text-center text-slate-900 focus:outline-none"
              />
              <div className="flex items-center justify-center gap-10">
                <button
                  type="button"
                  onClick={handleSaveNameDialog}
                  className="bg-[#F3F4F6] hover:bg-white border border-slate-400 px-8 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-5 h-5 text-[#12A154]" strokeWidth={3} />
                  <span>موافق</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNameDialog(null)}
                  className="bg-[#F3F4F6] hover:bg-white border border-slate-400 px-8 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-5 h-5 text-orange-600" />
                  <span>إغلاق</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Safe / Payment Method Modal ("خزينة / طريقة السداد") matching Screenshot 3_2b8d276c.jpg */}
      {safeModal && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-[760px] border border-slate-500 shadow-2xl overflow-hidden">
            {/* Title Bar */}
            <div className="bg-white border-b border-slate-200 px-3 py-1.5 flex items-center justify-between text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <SahlLogo size="sm" className="w-4 h-4 rounded-sm" />
                <span className="font-semibold">خزينة / طريقة السداد</span>
              </div>
              <button
                type="button"
                onClick={() => setSafeModal(null)}
                className="text-slate-600 hover:text-rose-600 font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              <h3 className="text-2xl font-bold text-[#489578] text-left sm:text-right">
                خزينة / طريقة السداد
              </h3>

              {/* Name + examples */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">اسم الخزينة</label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <input
                    type="text"
                    autoFocus
                    value={safeModal.name}
                    onChange={(e) => setSafeModal({ ...safeModal, name: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveSafeModal()}
                    className="w-full sm:w-[270px] border border-[#3B82F6] px-3 py-1.5 text-sm font-semibold text-right focus:outline-none"
                  />
                  <span className="text-[11px] text-slate-500 leading-relaxed">
                    مثال : درج النقدية، فيزا ، شبكة ، درج نقدية كاشير 1 ، الخزينة الرئيسية ، اسم البنك ، خزينة سيارة التوزيع
                  </span>
                </div>
              </div>

              {/* Commission Banner */}
              <div className="bg-[#EFEFEF] border-y border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700">
                حدد خيارات الخصم فى بطاقات الإئتمان ومحافظ الموبايل وغيرها من خيارات السداد
              </div>

              {/* 3 Commission Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 max-w-2xl">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نسبة العمولة</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={safeModal.commissionPercent}
                      onChange={(e) => setSafeModal({ ...safeModal, commissionPercent: e.target.value })}
                      className="w-full border border-slate-400 focus:border-[#3B82F6] px-3 py-1.5 text-sm font-mono-num text-left focus:outline-none"
                      dir="ltr"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-bold pointer-events-none">
                      %
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الحد الأدنى للعمولة</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={safeModal.minCommission}
                    onChange={(e) => setSafeModal({ ...safeModal, minCommission: e.target.value })}
                    className="w-full border border-slate-400 focus:border-[#3B82F6] px-3 py-1.5 text-sm font-mono-num text-left focus:outline-none"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">عمولة ثابتة</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={safeModal.fixedCommission}
                    onChange={(e) => setSafeModal({ ...safeModal, fixedCommission: e.target.value })}
                    className="w-full border border-slate-400 focus:border-[#3B82F6] px-3 py-1.5 text-sm font-mono-num text-left focus:outline-none"
                    dir="ltr"
                  />
                </div>
              </div>

              {/* Active checkbox */}
              <div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={safeModal.isActive}
                    onChange={(e) => setSafeModal({ ...safeModal, isActive: e.target.checked })}
                    className="w-4 h-4 accent-[#12A154]"
                  />
                  <span>نشط</span>
                </label>
              </div>

              {/* Bottom Action Buttons (Left-aligned in RTL matching 3_2b8d276c.jpg) */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveSafeModal}
                  className="bg-[#FAD961] hover:bg-[#f6cf43] border border-amber-400 px-10 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                  <span>حفظ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSafeModal(null)}
                  className="bg-[#E5E7EB] hover:bg-[#D1D5DB] border border-slate-300 px-8 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-slate-700" />
                  <span>تراجع</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Advanced Settings Modal */}
      {showAdvancedModal && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-[680px] border border-slate-400 shadow-2xl overflow-hidden">
            <div className="bg-white border-b border-slate-200 px-3 py-1.5 flex items-center justify-between text-xs text-slate-700">
              <span className="font-semibold">إعدادات متقدمة</span>
              <button
                onClick={() => setShowAdvancedModal(false)}
                className="text-slate-600 hover:text-rose-600 font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-2xl font-bold text-[#9F2B3B]">إعدادات متقدمة</h3>
                <button
                  type="button"
                  onClick={() => setShowAdvancedModal(false)}
                  className="bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 px-5 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Power className="w-4 h-4 text-rose-600" />
                  <span>إغلاق</span>
                </button>
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.usePreviousCustomerPrice}
                  onChange={(e) => updateSettings({ usePreviousCustomerPrice: e.target.checked })}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>عند بيع صنف لعميل اشتراه سابقا ، استخدم سعر البيع السابق له ، حتى لو اختلف عن السعر الحالى</span>
              </label>

              <div className="space-y-2.5">
                <h4 className="text-lg font-bold text-[#489578]">تصنيفات إضافية للأصناف</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {['اسم التصنيف الثانى', 'اسم التصنيف الثالث', 'اسم التصنيف الرابع'].map((lbl, idx) => (
                    <div key={lbl}>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">{lbl}</label>
                      <input
                        type="text"
                        value={s.extraCategoryLabels[idx] || ''}
                        onChange={(e) => {
                          const next: [string, string, string] = [...s.extraCategoryLabels] as [
                            string,
                            string,
                            string,
                          ];
                          next[idx] = e.target.value;
                          updateSettings({ extraCategoryLabels: next });
                        }}
                        className="w-full border border-slate-400 px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="max-w-xs">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  عدد نسخ طباعة فاتورة المبيعات
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={s.salesPrintCopies}
                  onChange={(e) => updateSettings({ salesPrintCopies: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-full border border-slate-400 px-3 py-1.5 text-sm tabular-nums"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* User Permissions Modal */}
      {userModal.open && (
        <UserPermissionsModal
          user={userModal.user}
          onClose={() => setUserModal({ open: false, user: null })}
        />
      )}

      {/* Confirm Delete Warehouse / Safe / User Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-sm border border-slate-400 shadow-2xl p-5 space-y-4">
            <h3 className="font-bold text-base text-rose-700">تأكيد الحذف</h3>
            <p className="text-sm text-slate-700">
              هل تريد حذف <span className="font-bold">"{confirmDelete.label}"</span>؟
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="bg-slate-100 border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (confirmDelete.kind === 'warehouse') await deleteWarehouse(confirmDelete.id);
                  else if (confirmDelete.kind === 'safe') await deleteSafe(confirmDelete.id);
                  else await deleteUser(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className="bg-rose-600 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                حذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EntityListBlock({
  title,
  items,
  selectedId,
  onSelect,
  onToggleActive,
  onMoveUp,
  onMoveDown,
  onNew,
  onEdit,
  onDelete,
}: {
  title: string;
  items: Array<{ id: string; label: string; badge?: string; isActive: boolean }>;
  selectedId: string;
  onSelect: (id: string) => void;
  onToggleActive: (id: string, nextActive: boolean) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onNew: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-lg font-bold text-[#489578]">{title}</h3>
      <div className="grid grid-cols-12 gap-2.5 items-stretch">
        <div className="col-span-8 border border-slate-400 h-32 overflow-y-auto bg-white">
          {items.map((item) => {
            const selected = item.id === selectedId;
            return (
              <div
                key={item.id}
                onClick={() => onSelect(item.id)}
                onDoubleClick={onEdit}
                className={`w-full px-2.5 py-1.5 text-sm cursor-pointer flex items-center justify-between gap-2 select-none ${
                  selected
                    ? 'bg-[#12A154] text-white font-semibold'
                    : 'text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={item.isActive}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onToggleActive(item.id, e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#0f7e41] shrink-0 cursor-pointer"
                  />
                  <span className={`truncate ${!item.isActive ? 'opacity-55 line-through' : ''}`}>
                    {item.label}
                  </span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[10px] font-mono-num px-1.5 py-0.5 shrink-0 ${
                      selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="col-span-4 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onNew}
            className="flex-1 bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer py-1"
          >
            <Plus className="w-4 h-4 text-[#0284C7]" strokeWidth={3} />
            <span>جديد</span>
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="flex-1 bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer py-1"
          >
            <FileEdit className="w-4 h-4 text-amber-500" />
            <span>تعديل</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="flex-1 bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer py-1"
          >
            <X className="w-4 h-4 text-rose-600" strokeWidth={3} />
            <span>حذف</span>
          </button>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              title="تحريك لأسفل"
              onClick={onMoveDown}
              className="bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 py-0.5 flex items-center justify-center cursor-pointer"
            >
              <ChevronDown className="w-4 h-4 text-slate-700" />
            </button>
            <button
              type="button"
              title="تحريك لأعلى"
              onClick={onMoveUp}
              className="bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 py-0.5 flex items-center justify-center cursor-pointer"
            >
              <ChevronUp className="w-4 h-4 text-slate-700" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
