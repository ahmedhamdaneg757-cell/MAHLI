export interface TriggerPrintOptions {
  element?: HTMLElement | null;
  title?: string;
  filename?: string;
  copies?: number;
  showToast?: (message: string, variant?: 'success' | 'error' | 'info') => void;
  onBlocked?: () => void;
  openNewTabOnBlock?: boolean;
}

function collectHeadStylesHtml(): string {
  const nodes = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'));
  return nodes
    .map((node) => {
      if (node.tagName === 'LINK') {
        const href = (node as HTMLLinkElement).href;
        if (!href) return '';
        const safeHref = href.replace(/"/g, '&quot;');
        return `<link rel="stylesheet" href="${safeHref}" />`;
      }
      const cssText = (node.textContent || '').replace(/<\/style/gi, '<\\/style');
      return `<style>${cssText}</style>`;
    })
    .filter(Boolean)
    .join('\n');
}

function buildPrintableBodyHtml(element: HTMLElement, copies = 1): string {
  const count = Math.max(1, Math.min(20, copies || 1));
  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print').forEach((el) => el.remove());

  const hasExplicitCopies = clone.querySelectorAll('.sahl-print-copy-item').length > 0;
  if (hasExplicitCopies) {
    clone.querySelectorAll('.sahl-print-copies-extra').forEach((el) => {
      el.classList.remove('hidden');
      (el as HTMLElement).style.display = 'block';
    });
    return clone.outerHTML;
  }

  const pages: string[] = [];
  for (let i = 0; i < count; i++) {
    const breakClass = i < count - 1 ? 'sahl-print-page-break' : '';
    pages.push(`<div class="${breakClass}">${clone.outerHTML}</div>`);
  }
  return pages.join('\n');
}

export function openPrintPageInNewTab(
  element: HTMLElement | null | undefined,
  options: { title?: string; copies?: number } = {}
): boolean {
  const target =
    element ||
    (document.querySelector('[data-sahl-active-tab="true"]') as HTMLElement | null) ||
    document.body;
  if (!target) return false;

  const title = options.title || 'طباعة مستند';

  // In top-level browser tabs (e.g. Vercel production), open a standalone client-side Blob print page
  // so printing never depends on server payload limits or serverless routing.
  let isTopLevel = false;
  try {
    isTopLevel = window.self === window.top;
  } catch {
    isTopLevel = false;
  }

  if (isTopLevel) {
    try {
      const html = buildStandalonePrintHtml(target, {
        title,
        copies: options.copies || 1,
      });
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      return true;
    } catch {
      // Fall through to /api/print-view form POST
    }
  }

  const stylesHtml = collectHeadStylesHtml();
  const bodyHtml = buildPrintableBodyHtml(target, options.copies || 1);

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = '/api/print-view';
  form.target = '_blank';
  form.style.display = 'none';

  const appendField = (name: string, value: string) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  };

  appendField('title', title);
  appendField('styles', stylesHtml);
  appendField('html', bodyHtml);

  document.body.appendChild(form);
  form.submit();
  document.body.removeChild(form);
  return true;
}

export function buildStandalonePrintHtml(
  element: HTMLElement,
  options: { title?: string; copies?: number } = {}
): string {
  const title = options.title || 'طباعة مستند';
  const stylesHtml = collectHeadStylesHtml();
  const bodyContent = buildPrintableBodyHtml(element, options.copies || 1);

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title.replace(/</g, '&lt;')}</title>
  ${stylesHtml}
  <style>
    html, body {
      height: auto !important;
      overflow: visible !important;
      background: #f1f5f9 !important;
      margin: 0;
      padding: 0;
      direction: rtl;
    }
    .sahl-standalone-toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: #12A154;
      color: #ffffff;
      padding: 10px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-family: "Cairo", "Segoe UI", Tahoma, sans-serif;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
    }
    .sahl-standalone-btn {
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #cbd5e1;
      padding: 7px 18px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
    }
    .sahl-standalone-sheet {
      padding: 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
    }
    .sahl-print-copies-extra {
      display: block !important;
    }
    .sahl-print-page-break {
      page-break-after: always;
      break-after: page;
    }
    .overflow-auto, .overflow-y-auto, .overflow-hidden {
      overflow: visible !important;
      max-height: none !important;
      height: auto !important;
    }
    @media print {
      html, body {
        background: #ffffff !important;
      }
      .sahl-standalone-toolbar {
        display: none !important;
      }
      .sahl-standalone-sheet {
        padding: 0 !important;
        display: block !important;
      }
    }
  </style>
</head>
<body>
  <div class="sahl-standalone-toolbar">
    <div style="font-weight:700;font-size:14px;">${title.replace(/</g, '&lt;')}</div>
    <button type="button" class="sahl-standalone-btn" onclick="window.print()">طباعة الآن / حفظ PDF</button>
  </div>
  <div class="sahl-standalone-sheet">
    ${bodyContent}
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        try { window.print(); } catch (e) {}
      }, 250);
    });
  </script>
</body>
</html>`;
}

export function downloadPrintableHtml(
  element: HTMLElement | null | undefined,
  options: { filename?: string; title?: string; copies?: number } = {}
): boolean {
  const target =
    element ||
    (document.querySelector('[data-sahl-active-tab="true"]') as HTMLElement | null) ||
    document.body;
  if (!target) return false;

  const html = buildStandalonePrintHtml(target, {
    title: options.title,
    copies: options.copies,
  });
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = options.filename || `sahl-print-${new Date().toISOString().slice(0, 10)}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

export function triggerReliablePrint(options: TriggerPrintOptions = {}): void {
  const {
    element,
    title = 'مستند طباعة',
    copies = 1,
    showToast,
    onBlocked,
    openNewTabOnBlock = true,
  } = options;

  let printDialogOpened = false;
  const onBeforePrint = () => {
    printDialogOpened = true;
  };
  const onAfterPrint = () => {
    window.removeEventListener('beforeprint', onBeforePrint);
    window.removeEventListener('afterprint', onAfterPrint);
  };

  window.addEventListener('beforeprint', onBeforePrint);
  window.addEventListener('afterprint', onAfterPrint);

  try {
    window.print();
  } catch {
    // Blocked by iframe sandbox
  }

  window.removeEventListener('beforeprint', onBeforePrint);

  if (printDialogOpened) {
    return;
  }

  window.removeEventListener('afterprint', onAfterPrint);
  onBlocked?.();

  if (openNewTabOnBlock) {
    openPrintPageInNewTab(element, { title, copies });
    showToast?.('تم فتح صفحة الطباعة فى تبويب جديد', 'info');
  }
}
