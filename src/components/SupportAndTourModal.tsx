import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileEdit,
  Link2,
  Mail,
  MessageCircle,
  Phone,
  Power,
  Send,
  Settings,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { SupportSettings } from '../types/sahl';
import {
  DEFAULT_SUPPORT_INFO,
  resolveAppBranding,
  resolveSupportInfo,
} from '../utils/appBranding';
import { OwnerLicenseModal } from './OwnerLicenseModal';

export { DEFAULT_SUPPORT_INFO, resolveSupportInfo };

export function SupportScreen({ tabId }: { tabId: string }) {
  const { db, currentUser, closeTab, showToast } = useSahl();
  const supportInfo: SupportSettings = resolveSupportInfo(db?.settings.supportInfo);

  const canEditSupport = Boolean(currentUser?.permissions.general.manageProgram);

  const [showTeamViewer, setShowTeamViewer] = useState(false);
  const [showOwnerSupportModal, setShowOwnerSupportModal] = useState(false);

  const [chatBubbleVisible, setChatBubbleVisible] = useState(true);
  const [chatExpanded, setChatExpanded] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<Array<{ from: 'agent' | 'user'; text: string }>>([
    { from: 'agent', text: supportInfo.chatGreeting },
  ]);

  useEffect(() => {
    setChatMessages((prev) => {
      if (prev.length === 1 && prev[0].from === 'agent') {
        return [{ from: 'agent', text: supportInfo.chatGreeting }];
      }
      return prev;
    });
  }, [supportInfo.chatGreeting]);

  const openEditModal = () => {
    if (!canEditSupport) {
      showToast('ليس لديك صلاحية تعديل بيانات الدعم الفنى', 'error');
      return;
    }
    setShowOwnerSupportModal(true);
  };

  const sendChatMessage = () => {
    const msg = chatInput.trim();
    if (!msg) return;
    setChatMessages((prev) => [
      ...prev,
      { from: 'user', text: msg },
      {
        from: 'agent',
        text: supportInfo.chatAutoReply,
      },
    ]);
    setChatInput('');
  };

  const copyWithToast = (value: string, label: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    showToast(`تم نسخ ${label}: ${value}`, 'info');
  };

  return (
    <div className="flex-1 bg-white overflow-y-auto p-4 relative">
      <div className="space-y-4">
        {/* Header row matching Screenshot */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-3xl font-bold text-[#8E2433]">الدعم الفنى</h1>
          <div className="flex items-center gap-2">
            {canEditSupport && (
              <button
                type="button"
                onClick={openEditModal}
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <FileEdit className="w-4 h-4 text-[#12A154]" />
                <span>تعديل بيانات الدعم الفنى (للمالك)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => closeTab(tabId)}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <Power className="w-4 h-4 text-rose-600" />
              <span>إغلاق</span>
            </button>
          </div>
        </div>

        {/* Full-width Green Banner */}
        <div className="bg-[#12A154] text-white px-5 py-3 text-center font-bold text-sm">
          {supportInfo.bannerText}
        </div>

        {/* Main Two-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-2 px-2">
          {/* Right Column: Steps + TeamViewer Launcher + Contact + Whatsapp/Viber */}
          <div className="lg:col-span-5 space-y-5 text-sm">
            {/* Steps */}
            <div className="space-y-2.5">
              <h2 className="text-lg font-bold text-[#6EA593]">خطوات الدعم الفنى</h2>
              <ul className="space-y-1.5 text-xs text-slate-800 font-semibold">
                {supportInfo.steps.map((stepText, idx) => (
                  <li key={`${idx}-${stepText}`} className="flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-slate-700 shrink-0" />
                    <span>{stepText}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* TeamViewer Button */}
            <button
              type="button"
              onClick={() => setShowTeamViewer(true)}
              className="w-full max-w-[330px] bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-3 px-4 font-bold text-sm flex items-center justify-center gap-3 cursor-pointer shadow-xs"
            >
              <span className="w-6 h-6 rounded-full bg-[#0A62C9] text-white flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </span>
              <span>{supportInfo.remoteButtonText}</span>
            </button>

            {/* Contact Us */}
            {(supportInfo.website || supportInfo.email || supportInfo.phone) && (
              <div className="space-y-2.5 pt-1">
                <h3 className="text-lg font-bold text-[#6EA593]">للاتصال بنا</h3>
                <div className="space-y-2 text-xs font-semibold text-slate-800 max-w-[260px]">
                  {supportInfo.website && (
                    <button
                      type="button"
                      onClick={() => copyWithToast(supportInfo.website, 'الموقع الإلكترونى')}
                      title="اضغط للنسخ"
                      className="w-full flex items-center justify-between gap-3 hover:text-[#12A154] cursor-pointer text-right"
                    >
                      <Link2 className="w-5 h-5 text-slate-700 shrink-0" />
                      <span dir="ltr" className="truncate">{supportInfo.website}</span>
                    </button>
                  )}
                  {supportInfo.email && (
                    <button
                      type="button"
                      onClick={() => copyWithToast(supportInfo.email, 'البريد الإلكترونى')}
                      title="اضغط للنسخ"
                      className="w-full flex items-center justify-between gap-3 hover:text-[#12A154] cursor-pointer text-right"
                    >
                      <Mail className="w-5 h-5 text-slate-700 shrink-0" />
                      <span dir="ltr" className="truncate">{supportInfo.email}</span>
                    </button>
                  )}
                  {supportInfo.phone && (
                    <button
                      type="button"
                      onClick={() => copyWithToast(supportInfo.phone, 'رقم الهاتف')}
                      title="اضغط للنسخ"
                      className="w-full flex items-center justify-between gap-3 hover:text-[#12A154] cursor-pointer text-right"
                    >
                      <Phone className="w-5 h-5 text-slate-700 shrink-0" />
                      <span dir="ltr" className="font-mono-num truncate">
                        {supportInfo.phone}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Online Contact Badges (Whatsapp & Viber) */}
            {(supportInfo.whatsapp || supportInfo.viber) && (
              <div className="space-y-2 pt-1">
                <h3 className="text-lg font-bold text-[#6EA593]">للاتصال عبر الإنترنت</h3>
                <div className="flex items-center gap-2">
                  {supportInfo.whatsapp && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(supportInfo.whatsapp).catch(() => {});
                        showToast(`واتساب الدعم الفنى: ${supportInfo.whatsapp}`, 'info');
                      }}
                      className="w-16 h-16 bg-[#4FCE5D] hover:bg-[#42b94f] text-white flex flex-col items-center justify-center gap-1 cursor-pointer shadow-xs"
                    >
                      <MessageCircle className="w-7 h-7" />
                      <span className="text-[11px] font-bold">Whatsapp</span>
                    </button>
                  )}
                  {supportInfo.viber && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(supportInfo.viber).catch(() => {});
                        showToast(`فايبر الدعم الفنى: ${supportInfo.viber}`, 'info');
                      }}
                      className="w-16 h-16 bg-[#7D3DAF] hover:bg-[#6d329a] text-white flex flex-col items-center justify-center gap-1 cursor-pointer shadow-xs"
                    >
                      <Phone className="w-7 h-7" />
                      <span className="text-[11px] font-bold">Viber</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Center / Left Column: Live Customer Service Chat Widget */}
          <div className="lg:col-span-7 flex flex-col items-start">
            <h2 className="text-lg font-bold text-[#6EA593] mb-2">التحدث إلى أحد مسئولى خدمة العملاء</h2>
            <div className="w-full max-w-[320px] h-[380px] bg-[#E5E5E5] border border-slate-200 flex flex-col justify-end relative overflow-hidden">
              {chatExpanded ? (
                <div className="flex-1 bg-white flex flex-col overflow-hidden border-b border-slate-300">
                  <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
                    {chatMessages.map((m, i) => (
                      <div
                        key={i}
                        className={`p-2 rounded max-w-[85%] ${
                          m.from === 'user'
                            ? 'bg-[#12A154] text-white mr-auto'
                            : 'bg-slate-100 text-slate-800 ml-auto'
                        }`}
                      >
                        {m.text}
                      </div>
                    ))}
                  </div>
                  <div className="p-2 border-t border-slate-200 flex items-center gap-1.5 bg-slate-50">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && sendChatMessage()}
                      placeholder="اكتب رسالتك..."
                      className="flex-1 border border-slate-300 bg-white px-2 py-1 text-xs focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={sendChatMessage}
                      className="bg-[#12A154] text-white p-1.5 cursor-pointer hover:bg-[#0e8a47]"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                chatBubbleVisible && (
                  <div className="p-3 flex justify-end">
                    <div
                      onClick={() => setChatExpanded(true)}
                      className="bg-[#12A154] text-white rounded-md px-4 py-3 text-xs font-bold shadow-md relative max-w-[165px] text-center cursor-pointer"
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setChatBubbleVisible(false);
                        }}
                        className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-[#12A154] border-2 border-white flex items-center justify-center text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                      تحدث إلى أحد مسئولى خدمة العملاء
                    </div>
                  </div>
                )
              )}

              {/* Bottom Online Bar */}
              <button
                type="button"
                onClick={() => setChatExpanded((v) => !v)}
                className="w-full bg-[#12A154] text-white px-3 py-2 flex items-center justify-between text-sm font-bold cursor-pointer"
              >
                {chatExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                <span dir="ltr">{supportInfo.chatStatusText}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* TeamViewer QuickSupport Modal */}
      {showTeamViewer && (
        <div className="fixed inset-0 bg-black/35 flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-[310px] bg-[#F2F2F2] border border-slate-500 shadow-2xl overflow-hidden text-xs">
            <div className="bg-white px-2.5 py-1 flex items-center justify-between border-b border-slate-300 select-none">
              <button
                type="button"
                onClick={() => setShowTeamViewer(false)}
                className="text-slate-600 hover:text-rose-600 p-0.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <span dir="ltr">TeamViewer</span>
                <span className="w-4 h-4 rounded-xs bg-[#0A62C9] text-white flex items-center justify-center">
                  <ArrowLeftRight className="w-2.5 h-2.5" />
                </span>
              </div>
            </div>

            <div
              dir="ltr"
              className="bg-gradient-to-b from-[#0C6AE0] to-[#084FB0] text-white px-4 py-4 flex items-center justify-between"
            >
              <div>
                <div className="text-xl font-bold tracking-tight leading-none">TeamViewer</div>
                <div className="text-xs opacity-90 mt-1">QuickSupport</div>
              </div>
              <div className="w-11 h-11 rounded-md bg-white flex items-center justify-center shadow">
                <div className="w-8 h-8 rounded-full bg-[#0A62C9] text-white flex items-center justify-center">
                  <ArrowLeftRight className="w-4 h-4" />
                </div>
              </div>
            </div>

            <div className="bg-[#004A8F] text-white px-3 py-1.5 flex items-center justify-between font-bold">
              <Settings className="w-3.5 h-3.5 opacity-85" />
              <span className="flex-1 text-center">إتاحة التحكم عن بعد</span>
              <span className="w-3.5" />
            </div>

            <div className="p-4 space-y-3 bg-[#F4F4F4]">
              <p className="text-center text-slate-700 leading-relaxed font-medium">
                برجاء إبلاغ مشاركك بالهوية التالية لكى يتسنى له الاتصال بجهازك:
              </p>

              <div className="space-y-2">
                <div
                  onClick={() => copyWithToast(supportInfo.teamViewerId, 'رقم الهوية')}
                  className="flex items-stretch border border-slate-300 bg-white cursor-pointer"
                  title="اضغط للنسخ"
                >
                  <div className="bg-[#0B66C3] text-white w-20 py-1.5 px-2 font-bold flex items-center justify-end">
                    هويتك
                  </div>
                  <div
                    dir="ltr"
                    className="flex-1 bg-[#E5E5E5] px-3 py-1.5 font-mono-num text-base font-semibold text-slate-900 text-right"
                  >
                    {supportInfo.teamViewerId}
                  </div>
                </div>

                <div
                  onClick={() => copyWithToast(supportInfo.teamViewerPassword, 'كلمة السر')}
                  className="flex items-stretch border border-slate-300 bg-white cursor-pointer"
                  title="اضغط للنسخ"
                >
                  <div className="bg-[#0B66C3] text-white w-20 py-1.5 px-2 font-bold flex items-center justify-end">
                    كلمة السر
                  </div>
                  <div
                    dir="ltr"
                    className="flex-1 bg-[#E5E5E5] px-3 py-1.5 font-mono-num text-base font-semibold text-slate-900 text-right"
                  >
                    {supportInfo.teamViewerPassword}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 text-[11px] font-semibold text-slate-700 pt-1">
                <span>جاهز للاتصال (اتصال آمن)</span>
                <span className="w-1.5 h-3.5 bg-[#65B32E] inline-block" />
              </div>
            </div>

            <div className="bg-[#E9E9E9] border-t border-slate-300 px-3 py-2 flex items-center justify-between">
              <span dir="ltr" className="text-[11px] text-slate-600 underline">
                www.teamviewer.com
              </span>
              <button
                type="button"
                onClick={() => setShowTeamViewer(false)}
                className="bg-[#F3F4F6] hover:bg-white border border-slate-400 px-6 py-1 text-xs font-bold text-slate-800 cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      <OwnerLicenseModal
        open={showOwnerSupportModal}
        onClose={() => setShowOwnerSupportModal(false)}
        initialTab="support"
      />
    </div>
  );
}

export function QuickTourModal() {
  const { db, showQuickTour, setShowQuickTour, openTab } = useSahl();
  const [step, setStep] = useState(0);
  const { appShortName } = resolveAppBranding(db?.settings);

  if (!showQuickTour) return null;

  const steps = [
    {
      title: '1. إعداد البرنامج والمخازن والخزائن',
      desc: 'ابدأ من "إعداد البرنامج" لإضافة فروعك ومخازنك وخزائنك وتحديد صلاحيات الكاشير والمستخدمين.',
      actionLabel: 'فتح إعداد البرنامج',
      onAction: () => {
        setShowQuickTour(false);
        openTab('settings', 'إعداد البرنامج', undefined, true);
      },
    },
    {
      title: '2. إدخال الأصناف والوحدات',
      desc: 'من شاشة "البضاعة" يمكنك تسجيل الأصناف بأسعار بيع متعددة، وحدات قياس مختلفة، وحد أدنى للتنبيه، وقائمة اللمس.',
      actionLabel: 'فتح شاشة البضاعة',
      onAction: () => {
        setShowQuickTour(false);
        openTab('items', 'البضاعة', undefined, true);
      },
    },
    {
      title: '3. شاشة البيع والشراء السريعة (POS)',
      desc: 'ابحث عن الصنف بالاسم أو الباركود أو استخدم قائمة اللمس، واضغط F12 للحفظ والطباعة فوراً مع حاسبة الباقى.',
      actionLabel: 'فتح فاتورة بيع جديدة',
      onAction: () => {
        setShowQuickTour(false);
        openTab('invoice', 'بيع | جديد', { invoiceType: 'sale' });
      },
    },
    {
      title: '4. الحسابات والخزينة والتقارير',
      desc: 'تابع أرصدة العملاء والموردين وكشف الحساب، وسجل سندات القبض والصرف، وراقب الأرباح من تحليل المبيعات.',
      actionLabel: 'فتح الحركة اليومية',
      onAction: () => {
        setShowQuickTour(false);
        openTab('reports', 'تقرير الحركة اليومية', { reportType: 'daily' }, true);
      },
    },
  ];

  const cur = steps[step];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white w-full max-w-lg border border-slate-400 shadow-2xl overflow-hidden">
        <div className="bg-[#029AE4] text-white px-4 py-3 flex items-center justify-between">
          <h3 className="font-bold text-base">جولة سريعة فى برنامج {appShortName}</h3>
          <button onClick={() => setShowQuickTour(false)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div className="text-xs font-bold text-[#029AE4]">
            الخطوة {step + 1} من {steps.length}
          </div>
          <h4 className="text-xl font-bold text-slate-900">{cur.title}</h4>
          <p className="text-sm text-slate-600 leading-relaxed">{cur.desc}</p>
          <button
            type="button"
            onClick={cur.onAction}
            className="bg-[#12A154] text-white px-4 py-2 text-xs font-bold cursor-pointer"
          >
            {cur.actionLabel}
          </button>
        </div>
        <div className="bg-slate-100 px-4 py-3 flex items-center justify-between">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => s - 1)}
            className="bg-white border border-slate-300 px-4 py-1.5 text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            السابق
          </button>
          <div className="flex gap-2">
            {step < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                className="bg-[#029AE4] text-white px-5 py-1.5 text-xs font-bold cursor-pointer"
              >
                التالى
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowQuickTour(false)}
                className="bg-[#12A154] text-white px-5 py-1.5 text-xs font-bold cursor-pointer"
              >
                إنهاء الجولة
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
