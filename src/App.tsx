import React from 'react';
import { SahlProvider, useSahl } from './context/SahlContext';
import { LoginScreen } from './components/LoginScreen';
import { TopShell } from './components/TopShell';
import { StartDashboard } from './components/StartDashboard';
import { InvoiceScreen } from './components/InvoiceScreen';
import { ItemsScreen } from './components/ItemsScreen';
import { AccountsScreen } from './components/AccountsScreen';
import { AccountStatementScreen } from './components/AccountStatementScreen';
import { TreasuryVoucherScreen } from './components/TreasuryVoucherScreen';
import { TreasuryLedgerScreen } from './components/TreasuryLedgerScreen';
import { TreasuryAnalysisScreen } from './components/TreasuryAnalysisScreen';
import { InvoicesListScreen } from './components/InvoicesListScreen';
import { StockOperationsScreen } from './components/StockOperationsScreen';
import { InstallmentsScreen } from './components/InstallmentsScreen';
import { ReportsScreen } from './components/ReportsScreen';
import { ProgramSettingsScreen } from './components/ProgramSettingsScreen';
import { QuickTourModal, SupportScreen } from './components/SupportAndTourModal';
import { BarcodePrintScreen } from './components/BarcodePrintScreen';
import { BarcodeDesignerScreen } from './components/BarcodeDesignerScreen';
import { BulkPriceEditScreen } from './components/BulkPriceEditScreen';
import { SerialSearchScreen } from './components/SerialSearchScreen';
import { PrintTemplatesScreen } from './components/PrintTemplatesScreen';
import { PartnersScreen } from './components/PartnersScreen';
import { PartnerDistributionsScreen } from './components/PartnerDistributionsScreen';
import { resolveAppBranding } from './utils/appBranding';
import { applyAppearanceToDocument, resolveAppearance } from './utils/appAppearance';

function SahlWorkspace() {
  const { db, currentUser, tabs, activeTabId, toast } = useSahl();

  React.useEffect(() => {
    const { appName, appShortName, appSubtitle, logoColorKey } = resolveAppBranding(db?.settings);
    document.title = `${appName} — إدارة المخازن والمحلات`;
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) {
      const hexMap: Record<string, string> = {
        emerald: '#0E8F4B',
        blue: '#0284C7',
        slate: '#1E293B',
        rose: '#BE123C',
        amber: '#D97706',
        purple: '#7C3AED',
        teal: '#0D9488',
        orange: '#EA580C',
      };
      themeMeta.content = hexMap[logoColorKey] || '#12A154';
    }
    const appleTitleMeta = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (appleTitleMeta) appleTitleMeta.content = appShortName;
    const descMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (descMeta) descMeta.content = appSubtitle;
  }, [db?.settings]);

  React.useEffect(() => {
    const customLogo = db?.settings.appLogoImage;
    if (!customLogo) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = customLogo;
  }, [db?.settings.appLogoImage]);

  React.useEffect(() => {
    applyAppearanceToDocument(resolveAppearance(db?.settings));
  }, [db?.settings?.appearance]);

  if (!currentUser) {
    return (
      <>
        <LoginScreen />
        <ToastBanner toast={toast} />
      </>
    );
  }

  return (
    <div className="sahl-app-shell h-full flex flex-col overflow-hidden bg-[#F3F4F6]">
      <TopShell />

      <main className="sahl-app-main flex-1 flex flex-col overflow-hidden relative">
        {tabs.map((tab) => {
          const isVisible = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              data-sahl-active-tab={isVisible ? 'true' : 'false'}
              className={`flex-1 flex flex-col overflow-hidden ${isVisible ? 'flex' : 'hidden'}`}
            >
              {tab.screen === 'start' && <StartDashboard />}
              {tab.screen === 'invoice' && (
                <InvoiceScreen
                  tabId={tab.id}
                  initialType={tab.payload?.invoiceType || 'sale'}
                  initialInvoiceId={tab.payload?.invoiceId}
                  initialDraft={tab.payload?.prefillInvoice}
                />
              )}
              {tab.screen === 'items' && (
                <ItemsScreen
                  tabId={tab.id}
                  openNewToken={tab.payload?.openNewToken}
                  openImportToken={tab.payload?.openImportToken}
                  onlyLowStockToken={tab.payload?.onlyLowStockToken}
                />
              )}
              {tab.screen === 'accounts' && (
                <AccountsScreen tabId={tab.id} openNewToken={tab.payload?.openNewToken} />
              )}
              {tab.screen === 'account_statement' && (
                <AccountStatementScreen
                  tabId={tab.id}
                  initialAccountId={tab.payload?.accountId || ''}
                  withItems={Boolean(tab.payload?.statementWithItems)}
                />
              )}
              {tab.screen === 'treasury_voucher' && (
                <TreasuryVoucherScreen
                  tabId={tab.id}
                  voucherType={tab.payload?.voucherType || 'receipt'}
                  initialVoucherId={tab.payload?.voucherId}
                  prefillAccountId={tab.payload?.prefillAccountId}
                  prefillAmount={tab.payload?.prefillAmount}
                />
              )}
              {tab.screen === 'treasury_ledger' && <TreasuryLedgerScreen tabId={tab.id} />}
              {tab.screen === 'treasury_analysis' && (
                <TreasuryAnalysisScreen
                  tabId={tab.id}
                  mode={tab.payload?.analysisMode || 'expenses'}
                />
              )}
              {tab.screen === 'invoices_list' && (
                <InvoicesListScreen
                  tabId={tab.id}
                  initialFilter={tab.payload?.invoicesListFilter}
                />
              )}
              {tab.screen === 'stock_operation' && (
                <StockOperationsScreen
                  tabId={tab.id}
                  opType={tab.payload?.stockOpType || 'count'}
                />
              )}
              {tab.screen === 'installments' && <InstallmentsScreen tabId={tab.id} />}
              {tab.screen === 'partners' && <PartnersScreen tabId={tab.id} />}
              {tab.screen === 'partner_distributions' && <PartnerDistributionsScreen tabId={tab.id} />}
              {tab.screen === 'reports' && (
                <ReportsScreen
                  tabId={tab.id}
                  initialReport={tab.payload?.reportType || 'daily'}
                  initialItemId={tab.payload?.itemId}
                  initialPartnerId={tab.payload?.partnerId}
                />
              )}
              {tab.screen === 'settings' && <ProgramSettingsScreen tabId={tab.id} />}
              {tab.screen === 'support' && <SupportScreen tabId={tab.id} />}
              {tab.screen === 'barcode_print' && (
                <BarcodePrintScreen tabId={tab.id} initialItems={tab.payload?.barcodeItems} />
              )}
              {tab.screen === 'barcode_designer' && <BarcodeDesignerScreen tabId={tab.id} />}
              {tab.screen === 'bulk_prices' && (
                <BulkPriceEditScreen tabId={tab.id} itemIds={tab.payload?.bulkPriceItemIds} />
              )}
              {tab.screen === 'serial_search' && (
                <SerialSearchScreen tabId={tab.id} initialQuery={tab.payload?.initialSerialQuery} />
              )}
              {tab.screen === 'print_templates' && <PrintTemplatesScreen tabId={tab.id} />}
            </div>
          );
        })}
      </main>

      <QuickTourModal />
      <ToastBanner toast={toast} />
    </div>
  );
}

function ToastBanner({
  toast,
}: {
  toast: { id: number; text: string; variant: 'success' | 'error' | 'info' | 'warning' } | null;
}) {
  if (!toast) return null;
  const bg =
    toast.variant === 'error'
      ? 'bg-[#DC2626] text-white'
      : toast.variant === 'warning'
        ? 'bg-[#F59E0B] text-slate-950 font-extrabold border-t-2 border-amber-700'
        : toast.variant === 'info'
          ? 'bg-[#0284C7] text-white'
          : 'bg-[#12A154] text-slate-950 font-extrabold';

  return (
    <div className="no-print fixed bottom-0 inset-x-0 z-[100] pointer-events-none">
      <div className={`${bg} py-2.5 px-6 text-center text-lg shadow-2xl`}>{toast.text}</div>
    </div>
  );
}

export default function App() {
  return (
    <SahlProvider>
      <SahlWorkspace />
    </SahlProvider>
  );
}
