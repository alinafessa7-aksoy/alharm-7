import {
  DEFAULT_SCHOOL_SETTINGS,
  type SchoolBackupPayload,
  type SchoolSettings,
} from '../types/school';

export interface OfflineOperatorInfo {
  displayName: string;
  username?: string;
  roleLabel?: string;
}

function safeJsonForHtml(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export async function fetchLogoDataUrl(): Promise<string> {
  try {
    const res = await fetch('/school-logo.png', { cache: 'force-cache' });
    if (!res.ok) return '';
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        resolve(result.startsWith('data:image/') ? result : '');
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

export function buildStarterOfflinePayload(settings?: SchoolSettings): SchoolBackupPayload {
  const s = settings || DEFAULT_SCHOOL_SETTINGS;
  return {
    version: 4,
    exportedAt: new Date().toISOString(),
    settings: {
      schoolName: s.schoolName,
      ministryLine: s.ministryLine,
      localityLine: s.localityLine,
      officeLine: s.officeLine,
      middleSchoolName: s.middleSchoolName || DEFAULT_SCHOOL_SETTINGS.middleSchoolName,
      middleOfficeLine: s.middleOfficeLine || DEFAULT_SCHOOL_SETTINGS.middleOfficeLine,
      academicYear: s.academicYear,
    },
    classes: [
      {
        id: 'c1',
        name: 'الصف الأول الابتدائي',
        stage: 'primary',
        order: 1,
        subjects: [
          { id: 's1', name: 'اللغة العربية', maxFirst: 50, maxLast: 50, order: 1 },
          { id: 's2', name: 'اللغة الإنجليزية', maxFirst: 50, maxLast: 50, order: 2 },
          { id: 's3', name: 'الرياضيات', maxFirst: 50, maxLast: 50, order: 3 },
          { id: 's4', name: 'التربية الإسلامية', maxFirst: 50, maxLast: 50, order: 4 },
        ],
        students: [],
        scores: [],
      },
    ],
  };
}

export function buildOfflineDesktopHtml(
  payload: SchoolBackupPayload,
  logoDataUrl = '',
  operator?: OfflineOperatorInfo,
): string {
  const safePayload: SchoolBackupPayload = {
    version: 4,
    exportedAt: payload.exportedAt || new Date().toISOString(),
    settings: {
      schoolName: payload.settings.schoolName || DEFAULT_SCHOOL_SETTINGS.schoolName,
      ministryLine: payload.settings.ministryLine || DEFAULT_SCHOOL_SETTINGS.ministryLine,
      localityLine: payload.settings.localityLine || DEFAULT_SCHOOL_SETTINGS.localityLine,
      officeLine: payload.settings.officeLine || DEFAULT_SCHOOL_SETTINGS.officeLine,
      middleSchoolName:
        payload.settings.middleSchoolName || DEFAULT_SCHOOL_SETTINGS.middleSchoolName,
      middleOfficeLine:
        payload.settings.middleOfficeLine || DEFAULT_SCHOOL_SETTINGS.middleOfficeLine,
      academicYear: payload.settings.academicYear || DEFAULT_SCHOOL_SETTINGS.academicYear,
    },
    classes: Array.isArray(payload.classes) ? payload.classes : [],
  };

  const safeOperator =
    operator && operator.displayName.trim()
      ? {
          displayName: operator.displayName.trim().slice(0, 80),
          username: (operator.username || '').trim().slice(0, 100),
          roleLabel: (operator.roleLabel || 'مستخدم نسخة الكمبيوتر').trim().slice(0, 60),
        }
      : null;

  const seedJson = safeJsonForHtml({
    payload: safePayload,
    logoDataUrl: logoDataUrl.startsWith('data:image/') ? logoDataUrl : '',
    operator: safeOperator,
  });

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>نسخة الكمبيوتر (بدون إنترنت) — نظام نتائج مدرسة الحرم المكي</title>
  <style>
    :root {
      --navy: #173f7b;
      --navy-dark: #102d59;
      --gold: #b38b24;
      --bg: #f8fafc;
      --card: #ffffff;
      --border: #e2e8f0;
      --border-soft: #f1f5f9;
      --text: #0f172a;
      --text-soft: #334155;
      --muted: #64748b;
      --ok-bg: #ecfdf5;
      --ok-fg: #065f46;
      --err-bg: #fef2f2;
      --err-fg: #991b1b;
      --warn-bg: #fffbeb;
      --warn-fg: #92400e;
    }
    * { box-sizing: border-box; }
    html, body {
      max-width: 100%;
      overflow-x: hidden;
    }
    body {
      margin: 0;
      font-family: Tahoma, "Segoe UI", Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      min-height: 100vh;
    }
    .num { font-variant-numeric: tabular-nums; direction: ltr; display: inline-block; }
    button, input, select, textarea { font-family: inherit; }

    /* Operator Login Gate (when no username is set yet) */
    .gate-wrap {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: var(--bg);
    }
    .gate-card {
      width: 100%;
      max-width: 780px;
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 14px;
      overflow: hidden;
      display: grid;
      grid-template-columns: 2fr 3fr;
    }
    .gate-brand {
      background: var(--navy);
      color: #fff;
      padding: 28px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 24px;
    }
    .gate-logo-box {
      width: 76px;
      height: 76px;
      border-radius: 12px;
      background: #fff;
      padding: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 18px;
    }
    .gate-form {
      padding: 28px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 14px;
    }
    @media (max-width: 720px) {
      .gate-card { grid-template-columns: 1fr; }
    }

    /* App Shell (mirrors phone/web App.tsx) */
    .shell {
      min-height: 100vh;
      width: 100%;
      max-width: 100%;
      overflow-x: clip;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      background: #fff;
      border-bottom: 1px solid var(--border);
      position: sticky;
      top: 0;
      z-index: 30;
      width: 100%;
      overflow-x: clip;
    }
    .topbar-inner {
      max-width: 1280px;
      width: 100%;
      margin: 0 auto;
      padding: 0 20px;
      height: 64px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .brand-title {
      font-size: 14px;
      font-weight: 700;
      color: var(--text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .brand-sub {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .desktop-nav {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .nav-btn {
      border: 0;
      background: transparent;
      color: var(--text-soft);
      padding: 8px 13px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .nav-btn:hover { background: #f1f5f9; }
    .nav-btn.active { background: var(--navy); color: #fff; }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .mobile-menu-btn {
      display: none;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #fff;
      color: var(--text-soft);
      cursor: pointer;
      font-size: 14px;
      font-weight: 700;
    }
    .mobile-drawer {
      display: none;
      background: #fff;
      border-bottom: 1px solid var(--border);
      padding: 12px 16px;
      flex-direction: column;
      gap: 6px;
    }
    .mobile-drawer.open { display: flex; }

    .workspace {
      flex: 1;
      max-width: 1280px;
      width: 100%;
      margin: 0 auto;
      display: flex;
      overflow-x: clip;
    }
    .sidebar {
      width: 248px;
      flex-shrink: 0;
      border-left: 1px solid var(--border);
      background: #fff;
      padding: 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 20px;
    }
    .sidebar-section-title {
      font-size: 12px;
      font-weight: 700;
      color: #94a3b8;
      margin-bottom: 8px;
    }
    .sidebar-nav {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .side-btn {
      width: 100%;
      text-align: right;
      border: 0;
      background: transparent;
      color: var(--text-soft);
      padding: 10px 12px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
      white-space: nowrap;
    }
    .side-btn:hover { background: #f8fafc; }
    .side-btn.active { background: #f1f5f9; color: var(--navy); font-weight: 700; }

    .sidebar-user {
      padding-top: 14px;
      border-top: 1px solid var(--border-soft);
      font-size: 12px;
    }
    .main-area {
      flex: 1;
      min-width: 0;
      max-width: 100%;
      overflow-x: clip;
      padding: 20px 24px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    @media (max-width: 1024px) {
      .sidebar { display: none; }
      .desktop-nav { display: none; }
      .mobile-menu-btn { display: inline-flex; align-items: center; justify-content: center; }
      .main-area { padding: 14px; gap: 14px; }
    }
    @media (max-width: 640px) {
      .header-user-meta { display: none; }
      .topbar-inner { padding: 0 12px; gap: 10px; }
    }

    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
    }
    .field-group { display: flex; flex-direction: column; gap: 4px; }
    .label { font-size: 12px; font-weight: 700; color: var(--muted); }
    .input, .select, .textarea {
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 14px;
      background: #fff;
      color: var(--text);
    }
    .input:focus, .select:focus, .textarea:focus {
      outline: none;
      border-color: var(--navy);
      box-shadow: 0 0 0 3px rgba(23, 63, 123, 0.14);
    }
    .btn {
      border: 1px solid transparent;
      border-radius: 8px;
      padding: 8px 14px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      white-space: nowrap;
      transition: background-color 0.15s ease, filter 0.15s ease;
    }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-primary { background: var(--navy); color: #fff; }
    .btn-primary:hover:not(:disabled) { background: var(--navy-dark); }
    .btn-gold { background: var(--gold); color: #fff; }
    .btn-gold:hover:not(:disabled) { filter: brightness(0.95); }
    .btn-outline { background: #fff; border-color: var(--border); color: var(--text-soft); }
    .btn-outline:hover:not(:disabled) { background: #f8fafc; }
    .btn-danger { background: #fff; border-color: #fecaca; color: #b91c1c; }
    .btn-danger:hover:not(:disabled) { background: #fef2f2; }
    .btn-sm { padding: 6px 10px; font-size: 12px; }

    .term-switch {
      display: inline-flex;
      background: #f1f5f9;
      padding: 4px;
      border-radius: 8px;
      gap: 4px;
    }
    .term-btn {
      border: 0;
      background: transparent;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 700;
      color: #475569;
      cursor: pointer;
      white-space: nowrap;
    }
    .term-btn.active {
      background: #fff;
      color: var(--text);
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
    }

    .grid-scores {
      display: grid;
      grid-template-columns: 300px 1fr;
      gap: 16px;
      align-items: start;
      width: 100%;
      min-width: 0;
    }
    .grid-scores > * {
      min-width: 0;
    }
    @media (max-width: 900px) {
      .grid-scores { grid-template-columns: 1fr; }
    }
    .student-list {
      max-height: 520px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 10px;
    }
    .student-item {
      width: 100%;
      text-align: right;
      border: 1px solid var(--border);
      background: #fff;
      border-radius: 8px;
      padding: 9px 11px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .student-item:hover { background: #f8fafc; }
    .student-item.active {
      border-color: var(--navy);
      background: #eff6ff;
    }
    .badge {
      font-size: 11px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
      white-space: nowrap;
    }
    .badge-ok { background: var(--ok-bg); color: var(--ok-fg); }
    .badge-warn { background: var(--warn-bg); color: var(--warn-fg); }
    .badge-err { background: var(--err-bg); color: var(--err-fg); }
    .badge-muted { background: #f1f5f9; color: #475569; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid var(--border); padding: 8px 10px; text-align: center; }
    th { background: #f1f5f9; color: var(--navy); font-weight: 700; }
    td.right, th.right { text-align: right; }

    .class-row {
      padding: 12px 0;
      border-bottom: 1px solid var(--border-soft);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .class-row:last-child { border-bottom: 0; }
    .class-title-btn {
      border: 0;
      background: transparent;
      padding: 0;
      font-size: 14px;
      font-weight: 700;
      color: var(--text);
      cursor: pointer;
      text-align: right;
    }
    .class-title-btn:hover, .class-title-btn.active {
      color: var(--navy);
      text-decoration: underline;
      text-underline-offset: 4px;
    }

    .banner {
      padding: 10px 14px;
      border-radius: 10px;
      font-size: 12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .banner-info { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; }
    .banner-warn { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; }
    .banner-ok { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; }

    .toast {
      position: fixed;
      bottom: 20px;
      left: 20px;
      z-index: 60;
      background: #0f172a;
      color: #fff;
      padding: 10px 16px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.25);
      display: none;
    }
    .row-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .print-only { display: none; }

    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none !important; }
      .print-only { display: block !important; }
      .print-page { page-break-after: always; break-after: page; max-width: 190mm; margin: 0 auto; color: #111; }
      .print-page:last-child { page-break-after: auto; break-after: auto; }
    }
  </style>
</head>
<body>
  <div id="js-warning" style="max-width:680px;margin:24px auto;padding:16px 20px;background:#fffbeb;border:2px solid #f59e0b;border-radius:12px;color:#92400e;font-family:Tahoma,Arial,sans-serif;font-size:14px;line-height:1.8;">
    <strong>تنبيه التشغيل:</strong> إذا بقيت هذه الرسالة ظاهرة ولم يفتح البرنامج، فهذا يعني أن التطبيق الذي فتحت به الملف عطّل تشغيل JavaScript (مثل عارض HTML الافتراضي في الهاتف).<br />
    يرجى فتح هذا الملف باستخدام متصفح <strong>Google Chrome</strong> أو <strong>Microsoft Edge</strong> أو <strong>Firefox</strong> على الكمبيوتر.
  </div>
  <div id="runtime-error-box" style="display:none;max-width:680px;margin:16px auto;padding:14px 18px;background:#fef2f2;border:2px solid #ef4444;border-radius:12px;color:#991b1b;font-family:Tahoma,Arial,sans-serif;font-size:13px;line-height:1.7;"></div>

  <!-- Operator Sign-In / Name Gate (shown only when username is not set or user clicks switch user) -->
  <div id="operator-gate" class="no-print gate-wrap" style="display:none;"></div>

  <!-- Main Workspace Shell (mirrors phone/web App.tsx) -->
  <div class="no-print shell" id="app-root" style="display:none;">
    <header class="topbar">
      <div class="topbar-inner">
        <!-- Zone 1: Mobile Menu + Crest + Brand -->
        <div class="brand">
          <button type="button" id="mobile-menu-toggle" class="mobile-menu-btn" aria-label="القائمة الرئيسية">☰</button>
          <span id="header-logo-wrap"></span>
          <div style="min-width:0;">
            <div class="brand-title" id="header-school-name">نظام نتائج مدرسة الحرم المكي</div>
            <div class="brand-sub" id="header-year-label">العام الدراسي 2026 / 2027 · بدون إنترنت</div>
          </div>
        </div>

        <!-- Zone 2: Horizontal Navigation (mirrors phone/web header tabs) -->
        <nav class="desktop-nav" aria-label="التنقل الرئيسي">
          <button type="button" class="nav-btn active" data-tab="scores">إدخال الدرجات</button>
          <button type="button" class="nav-btn" data-tab="results">كشوف النتائج</button>
          <button type="button" class="nav-btn" data-tab="classes">إدارة الصفوف والطلاب</button>
          <button type="button" class="nav-btn" data-tab="sync">المزامنة للهاتف</button>
        </nav>

        <!-- Zone 3: End Actions + Signed-in Operator Identity -->
        <div class="header-actions">
          <div class="header-user-meta" style="text-align:left;padding-left:8px;border-left:1px solid var(--border);">
            <div id="header-operator-name" style="font-size:12px;font-weight:700;color:var(--text);"></div>
            <div id="header-operator-role" style="font-size:11px;color:var(--muted);"></div>
          </div>
          <button type="button" id="quick-export-sync-btn" class="btn btn-outline">تصدير المزامنة</button>
          <button type="button" id="header-switch-user-btn" class="btn btn-outline">تبديل المستخدم</button>
        </div>
      </div>

      <!-- Mobile Drawer (mirrors phone App.tsx mobileMenuOpen) -->
      <div id="mobile-drawer" class="mobile-drawer">
        <button type="button" class="side-btn" data-tab="scores">إدخال الدرجات</button>
        <button type="button" class="side-btn" data-tab="results">كشوف النتائج</button>
        <button type="button" class="side-btn" data-tab="classes">إدارة الصفوف والطلاب</button>
        <button type="button" class="side-btn" data-tab="sync">المزامنة للهاتف</button>
        <div id="mobile-drawer-user" style="padding-top:8px;margin-top:4px;border-top:1px solid var(--border-soft);display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:var(--muted);"></div>
      </div>
    </header>

    <div class="workspace">
      <!-- Fixed 248px Desktop Right Sidebar (mirrors phone/web App.tsx) -->
      <aside class="sidebar">
        <div style="display:flex;flex-direction:column;gap:22px;">
          <div>
            <div class="sidebar-section-title">أقسام النظام</div>
            <div class="sidebar-nav">
              <button type="button" class="side-btn active" data-tab="scores">إدخال الدرجات</button>
              <button type="button" class="side-btn" data-tab="results">كشوف النتائج</button>
              <button type="button" class="side-btn" data-tab="classes">إدارة الصفوف والطلاب</button>
              <button type="button" class="side-btn" data-tab="sync">المزامنة للهاتف</button>
            </div>
          </div>

          <div id="sidebar-class-summary"></div>
        </div>

        <div class="sidebar-user" id="sidebar-user-card"></div>
      </aside>

      <!-- Main Workspace Area -->
      <main class="main-area">
        <div id="draft-banner" class="banner banner-info" style="display:none;"></div>
        <div id="sync-download-banner" class="banner banner-ok" style="display:none;"></div>

        <!-- Shared Class + Term Toolbar (shown on scores & results, hidden on classes & sync like App.tsx) -->
        <section class="card toolbar" id="shared-toolbar">
          <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-end;">
            <div class="field-group">
              <label class="label" for="class-select">الصف الدراسي</label>
              <select id="class-select" class="select" style="min-width:210px;"></select>
            </div>
            <div class="field-group">
              <span class="label">الفترة الدراسية</span>
              <div class="term-switch">
                <button type="button" class="term-btn active" data-term="first">الفترة الأولى</button>
                <button type="button" class="term-btn" data-term="last">الفترة الأخيرة</button>
              </div>
            </div>
          </div>
          <div id="toolbar-header-lines" style="font-size:12px;color:var(--muted);line-height:1.6;"></div>
        </section>

        <section id="tab-scores"></section>
        <section id="tab-results" style="display:none;"></section>
        <section id="tab-classes" style="display:none;"></section>
        <section id="tab-sync" style="display:none;"></section>
      </main>
    </div>
  </div>

  <section id="print-root" class="print-only"></section>
  <div id="toast" class="toast"></div>

  <script type="application/json" id="seed-data">${seedJson}</script>
  <script>
    (function () {
      var jsWarn = document.getElementById('js-warning');
      var appRoot = document.getElementById('app-root');
      var gateRoot = document.getElementById('operator-gate');
      var errBox = document.getElementById('runtime-error-box');

      function showFatalError(message) {
        if (errBox) {
          errBox.style.display = 'block';
          errBox.textContent = 'تعذر تشغيل نسخة الكمبيوتر: ' + message;
        }
      }

      if (typeof window !== 'undefined') {
        window.onerror = function (msg) {
          showFatalError(String(msg || 'خطأ غير متوقع'));
          return false;
        };
      }

      try {
      var STORAGE_KEY = 'haram_school_offline_pc_v1';
      var OPERATOR_KEY = 'haram_school_offline_pc_operator_v1';
      var seedEl = document.getElementById('seed-data');
      var seedRaw = seedEl ? (seedEl.textContent || seedEl.innerHTML || '{}') : '{}';
      var seedParsed = JSON.parse(seedRaw);
      var seedPayload = normalizeSchoolData(seedParsed.payload || {});
      var seedOperator = normalizeOperator(seedParsed.operator);
      var logoDataUrl = typeof seedParsed.logoDataUrl === 'string' && seedParsed.logoDataUrl.indexOf('data:image/') === 0
        ? seedParsed.logoDataUrl
        : '';

      function normalizeOperator(raw) {
        if (!raw || typeof raw !== 'object') return null;
        var name = String(raw.displayName || '').trim().slice(0, 80);
        if (!name) return null;
        return {
          displayName: name,
          username: String(raw.username || '').trim().slice(0, 100),
          roleLabel: String(raw.roleLabel || 'مستخدم نسخة الكمبيوتر').trim().slice(0, 60)
        };
      }

      function normalizeSchoolData(raw) {
        var obj = raw && typeof raw === 'object' ? raw : {};
        var classes = Array.isArray(obj.classes) ? obj.classes : [];
        return {
          version: 4,
          exportedAt: obj.exportedAt || new Date().toISOString(),
          settings: obj.settings && typeof obj.settings === 'object' ? obj.settings : {},
          classes: classes.map(function (c, idx) {
            return {
              id: c && c.id ? String(c.id) : makeId('c'),
              name: c && c.name ? String(c.name) : ('صف ' + (idx + 1)),
              stage: c && c.stage === 'middle' ? 'middle' : 'primary',
              order: Number(c && c.order) || (idx + 1),
              subjects: Array.isArray(c && c.subjects) ? c.subjects : [],
              students: Array.isArray(c && c.students) ? c.students : [],
              scores: Array.isArray(c && c.scores) ? c.scores : []
            };
          })
        };
      }

      function esc(val) {
        return String(val == null ? '' : val)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function normalizeArabic(val) {
        return String(val == null ? '' : val)
          .replace(/[\\u064B-\\u065F\\u0640]/g, '')
          .replace(/[أإآ]/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/ى/g, 'ي')
          .replace(/\\s+/g, ' ')
          .trim()
          .toLowerCase();
      }

      function compareArabicNames(a, b) {
        var na = normalizeArabic(a);
        var nb = normalizeArabic(b);
        return na.localeCompare(nb, 'ar') || String(a || '').localeCompare(String(b || ''), 'ar');
      }

      function makeId(prefix) {
        return (prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)).replace(/[^a-zA-Z0-9_-]/g, '');
      }

      function clone(obj) {
        return JSON.parse(JSON.stringify(obj));
      }

      function loadOperator() {
        try {
          var savedRaw = localStorage.getItem(OPERATOR_KEY);
          if (savedRaw) {
            var parsed = JSON.parse(savedRaw);
            var op = normalizeOperator(parsed && parsed.operator ? parsed.operator : parsed);
            var sameSeed = parsed && parsed.seedExportedAt && parsed.seedExportedAt === seedPayload.exportedAt;
            if (op && (sameSeed || !seedOperator || parsed.custom)) {
              return op;
            }
          }
        } catch (e) {}
        return seedOperator ? clone(seedOperator) : null;
      }

      function saveOperator(op, isCustom) {
        try {
          localStorage.setItem(OPERATOR_KEY, JSON.stringify({
            seedExportedAt: seedPayload.exportedAt,
            custom: Boolean(isCustom),
            operator: op
          }));
        } catch (e) {}
      }

      function loadState() {
        try {
          var saved = localStorage.getItem(STORAGE_KEY);
          if (saved) {
            var parsed = JSON.parse(saved);
            if (parsed && parsed.data && Array.isArray(parsed.data.classes)) {
              var sameSeed = parsed.seedExportedAt && parsed.seedExportedAt === seedPayload.exportedAt;
              if (!sameSeed && !parsed.dirty) {
                return { data: clone(seedPayload), fromLocal: false, dirty: false, newerSeedAvailable: false, savedAt: '' };
              }
              return {
                data: normalizeSchoolData(parsed.data),
                fromLocal: true,
                dirty: Boolean(parsed.dirty),
                newerSeedAvailable: !sameSeed && Boolean(parsed.dirty),
                savedAt: parsed.savedAt || ''
              };
            }
          }
        } catch (e) {}
        return { data: clone(seedPayload), fromLocal: false, dirty: false, newerSeedAvailable: false, savedAt: '' };
      }

      var loaded = loadState();
      var initialOperator = loadOperator();
      var state = {
        data: loaded.data,
        fromLocal: loaded.fromLocal,
        dirty: loaded.dirty,
        newerSeedAvailable: loaded.newerSeedAvailable,
        savedAt: loaded.savedAt,
        operator: initialOperator,
        gateOpen: !initialOperator,
        mobileMenuOpen: false,
        tab: 'scores',
        term: 'first',
        selectedClassId: loaded.data.classes[0] ? loaded.data.classes[0].id : '',
        selectedStudentId: '',
        searchQuery: '',
        editingStudentName: false,
        confirmResetOpen: false,
        expandedClassId: null,
        detailSection: null,
        editingClassId: null,
        editingSubjId: null,
        editingAdminStudentId: null,
        showBulkBox: false
      };

      function persistState() {
        try {
          var now = new Date().toISOString();
          state.savedAt = now;
          state.fromLocal = true;
          state.dirty = true;
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            savedAt: now,
            seedExportedAt: seedPayload.exportedAt,
            dirty: true,
            data: state.data
          }));
        } catch (e) {
          showToast('تعذر الحفظ التلقائي في المتصفح؛ يمكنك تصدير ملف المزامنة مباشرة.');
        }
      }

      var toastTimer = null;
      function showToast(msg) {
        var el = document.getElementById('toast');
        if (!el) return;
        el.textContent = msg;
        el.style.display = 'block';
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
          el.style.display = 'none';
        }, 3600);
      }

      function logoHtml(widthPx, heightPx) {
        if (logoDataUrl) {
          return '<img src="' + esc(logoDataUrl) + '" alt="شعار المدرسة" style="width:' + widthPx + 'px;height:' + heightPx + 'px;object-fit:contain;" />';
        }
        return '<svg viewBox="0 0 64 64" width="' + widthPx + '" height="' + heightPx + '" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="14" fill="#173f7b"/><circle cx="32" cy="32" r="22" fill="none" stroke="#b38b24" stroke-width="2.5"/><text x="32" y="38" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="bold">الحرم</text></svg>';
      }

      function getActiveClass() {
        var classes = state.data.classes || [];
        for (var i = 0; i < classes.length; i++) {
          if (classes[i].id === state.selectedClassId) return classes[i];
        }
        if (classes.length > 0) {
          state.selectedClassId = classes[0].id;
          return classes[0];
        }
        state.selectedClassId = '';
        return null;
      }

      function getClassById(cid) {
        var classes = state.data.classes || [];
        for (var i = 0; i < classes.length; i++) {
          if (classes[i].id === cid) return classes[i];
        }
        return null;
      }

      function resolveHeader(cls) {
        var s = state.data.settings || {};
        var isMid = cls && cls.stage === 'middle';
        return {
          schoolName: isMid ? (s.middleSchoolName || 'مدرسة الحرم المكي المتوسطة الخاصة') : (s.schoolName || 'مدرسة الحرم المكي الابتدائية الخاصة'),
          ministryLine: s.ministryLine || 'وزارة التعليم والتربية الوطنية',
          localityLine: s.localityLine || 'محلية أم درمان',
          officeLine: isMid ? (s.middleOfficeLine || 'إدارة التعليم المتوسط الخاص') : (s.officeLine || 'إدارة التعليم الابتدائي الخاص'),
          academicYear: s.academicYear || '2026 / 2027'
        };
      }

      function subjectMax(subj, term) {
        return term === 'first' ? Number(subj.maxFirst) || 50 : Number(subj.maxLast) || 50;
      }

      function passMarkFor(maxVal) {
        return Math.ceil(maxVal * 0.5);
      }

      function gradeLabel(ratio) {
        if (ratio >= 90) return 'ممتاز';
        if (ratio >= 80) return 'جيد جداً';
        if (ratio >= 70) return 'جيد';
        if (ratio >= 50) return 'مقبول';
        return 'ضعيف';
      }

      function findScoreRecord(cls, studentId, term) {
        if (!cls || !Array.isArray(cls.scores)) return null;
        for (var i = 0; i < cls.scores.length; i++) {
          if (cls.scores[i].studentId === studentId && cls.scores[i].term === term) {
            return cls.scores[i];
          }
        }
        return null;
      }

      function ensureScoreRecord(cls, studentId, term) {
        var existing = findScoreRecord(cls, studentId, term);
        if (existing) return existing;
        var rec = { studentId: studentId, term: term, values: {}, notes: '' };
        cls.scores.push(rec);
        return rec;
      }

      function computeClassSummary(cls, term) {
        if (!cls) {
          return { results: [], subjectAverages: [], totalStudents: 0, completeCount: 0, passedCount: 0, failedCount: 0 };
        }
        var subjects = (cls.subjects || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
        var students = (cls.students || []).slice().sort(function (a, b) { return compareArabicNames(a.name, b.name); });
        var hasSubjects = subjects.length > 0;

        var results = students.map(function (st, idx) {
          var rec = findScoreRecord(cls, st.id, term);
          var vals = (rec && rec.values) ? rec.values : {};
          var notes = (rec && rec.notes) ? rec.notes : '';
          var sum = 0;
          var max = 0;
          var complete = hasSubjects;

          var rows = subjects.map(function (subj) {
            var m = subjectMax(subj, term);
            var pm = passMarkFor(m);
            var raw = vals[subj.id];
            var valid = typeof raw === 'number' && isFinite(raw) && raw >= 0 && raw <= m;
            if (!valid) complete = false;
            var sc = valid ? raw : null;
            if (sc !== null) sum += sc;
            max += m;
            return {
              subjectId: subj.id,
              subjectName: subj.name,
              score: sc,
              max: m,
              passMark: pm,
              passedSubject: sc !== null && sc >= pm
            };
          });

          var ratio = max > 0 ? (sum / max) * 100 : 0;
          var passedAll = hasSubjects && complete && rows.every(function (r) { return r.passedSubject; });
          var statusKind = !hasSubjects ? 'empty' : !complete ? 'incomplete' : passedAll ? 'pass' : 'fail';
          var statusLabel = !hasSubjects ? 'لا توجد مواد' : !complete ? 'غير مكتمل' : passedAll ? 'ناجح' : 'راسب في مادة';

          return {
            student: st,
            listIndex: idx,
            rank: null,
            rows: rows,
            sum: sum,
            max: max,
            ratio: ratio,
            complete: complete,
            gradeLabel: complete ? gradeLabel(ratio) : '—',
            statusKind: statusKind,
            statusLabel: statusLabel,
            notes: notes
          };
        });

        results.forEach(function (item) {
          if (!item.complete || item.max <= 0) return;
          var higher = 0;
          results.forEach(function (other) {
            if (other.student.id !== item.student.id && other.complete && other.max > 0 && other.ratio > item.ratio + 1e-9) {
              higher += 1;
            }
          });
          item.rank = 1 + higher;
        });

        var subjectAverages = subjects.map(function (subj) {
          var m = subjectMax(subj, term);
          var sum = 0;
          var count = 0;
          students.forEach(function (st) {
            var rec = findScoreRecord(cls, st.id, term);
            var raw = rec && rec.values ? rec.values[subj.id] : undefined;
            if (typeof raw === 'number' && isFinite(raw) && raw >= 0 && raw <= m) {
              sum += raw;
              count += 1;
            }
          });
          var avg = count > 0 ? sum / count : null;
          return {
            subjectId: subj.id,
            subjectName: subj.name,
            max: m,
            gradedCount: count,
            totalStudents: students.length,
            average: avg,
            averageRatio: avg !== null && m > 0 ? (avg / m) * 100 : null
          };
        });

        return {
          results: results,
          subjectAverages: subjectAverages,
          totalStudents: students.length,
          completeCount: results.filter(function (r) { return r.complete; }).length,
          passedCount: results.filter(function (r) { return r.statusKind === 'pass'; }).length,
          failedCount: results.filter(function (r) { return r.statusKind === 'fail'; }).length
        };
      }

      function renderOperatorGate() {
        if (!gateRoot) return;
        var header = resolveHeader(null);
        var cur = state.operator || { displayName: '', username: '', roleLabel: 'مرشد صف معتمد' };
        gateRoot.innerHTML =
          '<div class="gate-card">' +
            '<div class="gate-brand">' +
              '<div>' +
                '<div class="gate-logo-box">' + logoHtml(64, 64) + '</div>' +
                '<h1 style="margin:0;font-size:20px;line-height:1.4;">' + esc(header.schoolName) + '</h1>' +
                '<p style="margin:10px 0 0 0;font-size:13px;color:#e2e8f0;line-height:1.7;">نسخة العمل على الكمبيوتر بدون إنترنت، مطابقة لنسخة الهاتف لرصد الدرجات وإصدار الشهادات وكشوف النتائج.</p>' +
              '</div>' +
              '<div style="border-top:1px solid rgba(255,255,255,0.2);padding-top:14px;font-size:12px;color:#e2e8f0;">' +
                '<div>' + esc(header.ministryLine) + '</div>' +
                '<div>' + esc(header.localityLine) + ' · ' + esc(header.officeLine) + '</div>' +
              '</div>' +
            '</div>' +
            '<form id="operator-gate-form" class="gate-form">' +
              '<h2 style="margin:0;font-size:18px;color:var(--text);">تحديد اسم المستخدم للدخول</h2>' +
              '<p style="margin:0;font-size:13px;color:var(--muted);">أدخل اسمك وصفتك الوظيفية ليظهر اسم المستخدم في واجهة البرنامج أثناء العمل.</p>' +
              '<div class="field-group">' +
                '<label class="label" for="gate-display-name">اسم المستخدم (الاسم الكامل)</label>' +
                '<input type="text" id="gate-display-name" class="input" maxlength="80" value="' + esc(cur.displayName) + '" placeholder="مثال: الأستاذ علي محمد" required />' +
              '</div>' +
              '<div class="field-group">' +
                '<label class="label" for="gate-role-label">الصفة الوظيفية</label>' +
                '<select id="gate-role-label" class="select">' +
                  '<option value="المدير والمشرف"' + (cur.roleLabel === 'المدير والمشرف' ? ' selected' : '') + '>المدير والمشرف</option>' +
                  '<option value="وكيل المدرسة"' + (cur.roleLabel === 'وكيل المدرسة' ? ' selected' : '') + '>وكيل المدرسة</option>' +
                  '<option value="مرشد صف معتمد"' + (cur.roleLabel === 'مرشد صف معتمد' || !cur.roleLabel ? ' selected' : '') + '>مرشد صف معتمد</option>' +
                '</select>' +
              '</div>' +
              '<div class="field-group">' +
                '<label class="label" for="gate-username">اسم الحساب أو البريد (اختياري)</label>' +
                '<input type="text" id="gate-username" class="input" maxlength="100" dir="ltr" value="' + esc(cur.username || '') + '" placeholder="username or email" />' +
              '</div>' +
              '<div class="row-actions" style="margin-top:6px;">' +
                '<button type="submit" class="btn btn-primary" style="flex:1;padding:11px 16px;font-size:14px;">دخول للنظام</button>' +
                (state.operator ? '<button type="button" id="gate-cancel-btn" class="btn btn-outline" style="padding:11px 16px;">رجوع</button>' : '') +
              '</div>' +
            '</form>' +
          '</div>';

        document.getElementById('operator-gate-form').onsubmit = function (e) {
          e.preventDefault();
          var dName = (document.getElementById('gate-display-name').value || '').trim().slice(0, 80);
          var rLabel = (document.getElementById('gate-role-label').value || 'مرشد صف معتمد').trim().slice(0, 60);
          var uName = (document.getElementById('gate-username').value || '').trim().slice(0, 100);
          if (!dName) {
            showToast('يرجى كتابة اسم المستخدم أولاً.');
            return;
          }
          state.operator = { displayName: dName, roleLabel: rLabel, username: uName || dName };
          state.gateOpen = false;
          saveOperator(state.operator, true);
          showToast('مرحباً ' + dName);
          renderAll();
        };

        var cancelBtn = document.getElementById('gate-cancel-btn');
        if (cancelBtn) {
          cancelBtn.onclick = function () {
            state.gateOpen = false;
            renderAll();
          };
        }
      }

      function renderShellChrome() {
        var cls = getActiveClass();
        var header = resolveHeader(cls);
        var op = state.operator || { displayName: 'مستخدم محلي', username: '', roleLabel: 'نسخة الكمبيوتر' };

        document.getElementById('header-logo-wrap').innerHTML = logoHtml(36, 36);
        document.getElementById('header-school-name').textContent = header.schoolName;
        document.getElementById('header-year-label').textContent = 'العام الدراسي ' + header.academicYear + ' · بدون إنترنت';
        document.getElementById('header-operator-name').textContent = op.displayName;
        document.getElementById('header-operator-role').textContent = op.roleLabel;

        var drawer = document.getElementById('mobile-drawer');
        if (drawer) drawer.classList.toggle('open', Boolean(state.mobileMenuOpen));
        var toggleBtn = document.getElementById('mobile-menu-toggle');
        if (toggleBtn) toggleBtn.textContent = state.mobileMenuOpen ? '✕' : '☰';

        var mobileUser = document.getElementById('mobile-drawer-user');
        if (mobileUser) {
          mobileUser.innerHTML =
            '<span>' + esc(op.displayName) + ' · ' + esc(op.roleLabel) + '</span>' +
            '<button type="button" id="mobile-switch-user-btn" class="btn btn-outline btn-sm">تبديل المستخدم</button>';
          document.getElementById('mobile-switch-user-btn').onclick = function () {
            state.mobileMenuOpen = false;
            state.gateOpen = true;
            renderAll();
          };
        }

        // Sidebar bottom user profile card (identical structure to App.tsx)
        var userCard = document.getElementById('sidebar-user-card');
        if (userCard) {
          userCard.innerHTML =
            '<div style="font-weight:700;color:var(--text);font-size:13px;">' + esc(op.displayName) + '</div>' +
            '<div style="color:var(--muted);margin-top:2px;">' + esc(op.roleLabel) + '</div>' +
            (op.username ? '<div class="num" style="color:#94a3b8;margin-top:3px;max-width:100%;overflow:hidden;text-overflow:ellipsis;">' + esc(op.username) + '</div>' : '') +
            '<button type="button" id="sidebar-sync-btn" class="btn btn-outline" style="width:100%;margin-top:10px;color:var(--navy);">المزامنة للهاتف</button>' +
            '<button type="button" id="sidebar-switch-user-btn" class="btn btn-outline" style="width:100%;margin-top:6px;">تبديل المستخدم</button>';

          document.getElementById('sidebar-sync-btn').onclick = function () {
            state.tab = 'sync';
            renderAll();
          };
          document.getElementById('sidebar-switch-user-btn').onclick = function () {
            state.gateOpen = true;
            renderAll();
          };
        }

        // Sidebar current class summary (visible on scores & results, hidden on classes & sync like App.tsx)
        var summaryBox = document.getElementById('sidebar-class-summary');
        if (summaryBox) {
          if (state.tab === 'classes' || state.tab === 'sync') {
            summaryBox.innerHTML = '';
          } else if (!cls) {
            summaryBox.innerHTML =
              '<div class="sidebar-section-title">ملخص الصف الحالي</div>' +
              '<div style="font-size:12px;color:var(--muted);">لا يوجد صف محدد</div>';
          } else {
            var sum = computeClassSummary(cls, state.term);
            var stageText = cls.stage === 'middle' ? 'المرحلة المتوسطة' : 'المرحلة الابتدائية';
            summaryBox.innerHTML =
              '<div class="sidebar-section-title">ملخص الصف الحالي</div>' +
              '<div style="font-size:12px;color:var(--text-soft);display:flex;flex-direction:column;gap:5px;">' +
                '<div style="font-weight:700;color:var(--text);">' + esc(cls.name) + '</div>' +
                '<div style="color:var(--muted);">' + esc(stageText) + '</div>' +
                '<div class="num">الطلاب: ' + (cls.students || []).length + '</div>' +
                '<div class="num">المواد: ' + (cls.subjects || []).length + '</div>' +
                '<div class="num">المرصود مكتمل: ' + sum.completeCount + ' / ' + sum.totalStudents + '</div>' +
              '</div>';
          }
        }

        // Draft banner
        var banner = document.getElementById('draft-banner');
        if (state.fromLocal) {
          banner.style.display = 'flex';
          banner.className = state.newerSeedAvailable ? 'banner banner-warn' : 'banner banner-info';
          banner.innerHTML =
            '<span>' +
            (state.newerSeedAvailable
              ? 'يوجد نسخة مدرسية أحدث مدمجة في هذا الملف، بينما توجد تعديلات محلية محفوظة مسبقاً على هذا الكمبيوتر. '
              : 'حفظ تلقائي محلي نشط على هذا الكمبيوتر') +
            (state.savedAt ? ' (آخر حفظ: <span class="num">' + esc(state.savedAt.slice(0, 16).replace('T', ' ')) + '</span>)' : '') +
            '</span>' +
            '<div class="row-actions">' +
            (state.confirmResetOpen
              ? '<span style="font-weight:700;color:#991b1b;">هل تريد استبدال المسودة المحلية بالبيانات المدمجة في هذا الملف؟</span>' +
                '<button type="button" id="confirm-reset-yes" class="btn btn-danger btn-sm">نعم، تحميل بيانات الملف</button>' +
                '<button type="button" id="confirm-reset-no" class="btn btn-outline btn-sm">إلغاء</button>'
              : '<button type="button" id="ask-reset-btn" class="btn btn-outline btn-sm">' + (state.newerSeedAvailable ? 'تحميل بيانات الملف الأحدث' : 'استعادة البيانات المدمجة') + '</button>') +
            '</div>';

          var askBtn = document.getElementById('ask-reset-btn');
          if (askBtn) {
            askBtn.onclick = function () { state.confirmResetOpen = true; renderShellChrome(); };
          }
          var yesBtn = document.getElementById('confirm-reset-yes');
          if (yesBtn) {
            yesBtn.onclick = function () {
              try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
              state.data = clone(seedPayload);
              state.fromLocal = false;
              state.dirty = false;
              state.newerSeedAvailable = false;
              state.savedAt = '';
              state.confirmResetOpen = false;
              state.selectedClassId = state.data.classes[0] ? state.data.classes[0].id : '';
              state.selectedStudentId = '';
              state.expandedClassId = null;
              state.detailSection = null;
              showToast('تم تحميل البيانات المدمجة بنجاح.');
              renderAll();
            };
          }
          var noBtn = document.getElementById('confirm-reset-no');
          if (noBtn) {
            noBtn.onclick = function () { state.confirmResetOpen = false; renderShellChrome(); };
          }
        } else {
          banner.style.display = 'none';
        }

        // Shared toolbar visibility (hidden on classes & sync like App.tsx)
        var toolbar = document.getElementById('shared-toolbar');
        if (toolbar) {
          toolbar.style.display = (state.tab === 'scores' || state.tab === 'results') ? 'flex' : 'none';
        }

        var select = document.getElementById('class-select');
        var classes = state.data.classes || [];
        if (classes.length === 0) {
          select.innerHTML = '<option value="">لا توجد صفوف</option>';
        } else {
          select.innerHTML = classes.map(function (c) {
            var stageText = c.stage === 'middle' ? 'المرحلة المتوسطة' : 'المرحلة الابتدائية';
            return '<option value="' + esc(c.id) + '"' + (c.id === state.selectedClassId ? ' selected' : '') + '>' + esc(c.name) + ' (' + esc(stageText) + ')</option>';
          }).join('');
        }

        var linesEl = document.getElementById('toolbar-header-lines');
        if (linesEl) {
          linesEl.innerHTML = '<div>' + esc(header.ministryLine) + '</div><div>' + esc(header.localityLine) + ' · ' + esc(header.officeLine) + '</div>';
        }

        document.querySelectorAll('.term-btn').forEach(function (btn) {
          btn.classList.toggle('active', btn.getAttribute('data-term') === state.term);
        });
        document.querySelectorAll('[data-tab]').forEach(function (btn) {
          btn.classList.toggle('active', btn.getAttribute('data-tab') === state.tab);
        });
      }

      function renderScoresTab() {
        var container = document.getElementById('tab-scores');
        var cls = getActiveClass();
        if (!cls) {
          container.innerHTML =
            '<div class="card" style="text-align:center;padding:36px;">' +
              '<div style="font-size:15px;font-weight:700;margin-bottom:8px;">لا توجد صفوف مسجلة حالياً</div>' +
              '<p style="font-size:13px;color:var(--muted);margin:0 0 14px 0;">انتقل إلى «إدارة الصفوف والطلاب» لإضافة الصف الأول والمواد.</p>' +
              '<button type="button" id="go-classes-from-empty" class="btn btn-primary">الانتقال إلى إدارة الصفوف والطلاب</button>' +
            '</div>';
          var goBtn = document.getElementById('go-classes-from-empty');
          if (goBtn) goBtn.onclick = function () { state.tab = 'classes'; renderAll(); };
          return;
        }

        var summary = computeClassSummary(cls, state.term);
        var qNorm = normalizeArabic(state.searchQuery);
        var filtered = summary.results.filter(function (r) {
          return !qNorm || normalizeArabic(r.student.name).indexOf(qNorm) !== -1;
        });

        if (!state.selectedStudentId && filtered.length > 0) {
          state.selectedStudentId = filtered[0].student.id;
        } else if (summary.results.length > 0 && !summary.results.some(function (r) { return r.student.id === state.selectedStudentId; })) {
          state.selectedStudentId = summary.results[0].student.id;
        }

        var activeResult = null;
        for (var i = 0; i < summary.results.length; i++) {
          if (summary.results[i].student.id === state.selectedStudentId) {
            activeResult = summary.results[i];
            break;
          }
        }

        var listHtml = filtered.length === 0
          ? '<div style="padding:18px;text-align:center;color:#64748b;font-size:13px;">لا يوجد طلاب مطابقون. يمكنك إضافة طالب جديد أدناه أو من إدارة الصفوف.</div>'
          : filtered.map(function (r) {
              var hasAny = r.rows.some(function (row) { return row.score !== null; });
              var badgeClass = r.complete ? 'badge-ok' : hasAny ? 'badge-warn' : 'badge-muted';
              var badgeText = r.complete ? 'مكتمل' : hasAny ? 'جزئي' : 'غير مرصود';
              return '<button type="button" class="student-item' + (r.student.id === state.selectedStudentId ? ' active' : '') + '" data-student-id="' + esc(r.student.id) + '">' +
                '<span style="font-weight:700;font-size:13px;">' + esc((r.listIndex + 1) + '. ' + r.student.name) + '</span>' +
                '<span class="badge ' + badgeClass + '">' + badgeText + '</span>' +
              '</button>';
            }).join('');

        var detailHtml = '';
        if (!activeResult) {
          detailHtml = '<div class="card" style="text-align:center;padding:36px;color:#64748b;">اختر طالباً من القائمة أو أضف طالباً جديداً لبدء إدخال الدرجات.</div>';
        } else {
          var st = activeResult.student;
          var rec = findScoreRecord(cls, st.id, state.term);
          var vals = (rec && rec.values) ? rec.values : {};
          var notesVal = (rec && rec.notes) ? rec.notes : '';

          var idxInSummary = summary.results.findIndex(function (r) { return r.student.id === st.id; });
          var prevId = idxInSummary > 0 ? summary.results[idxInSummary - 1].student.id : '';
          var nextId = idxInSummary >= 0 && idxInSummary < summary.results.length - 1 ? summary.results[idxInSummary + 1].student.id : '';

          var subjectRowsHtml = (cls.subjects || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).map(function (subj) {
            var m = subjectMax(subj, state.term);
            var pm = passMarkFor(m);
            var curVal = vals[subj.id];
            var valStr = (typeof curVal === 'number' && isFinite(curVal)) ? String(curVal) : '';
            return '<tr>' +
              '<td class="right" style="font-weight:700;">' + esc(subj.name) + '</td>' +
              '<td class="num">' + m + '</td>' +
              '<td class="num">' + pm + '</td>' +
              '<td><input type="number" step="0.5" min="0" max="' + m + '" class="input num score-input" data-subject-id="' + esc(subj.id) + '" data-max="' + m + '" value="' + esc(valStr) + '" placeholder="—" style="width:100px;text-align:center;font-weight:700;" /></td>' +
              '<td id="subj-status-' + esc(subj.id) + '">' +
                (valStr === '' ? '<span class="badge badge-muted">—</span>' : (Number(valStr) >= pm ? '<span class="badge badge-ok">ناجح</span>' : '<span class="badge badge-err">دون النجاح</span>')) +
              '</td>' +
            '</tr>';
          }).join('');

          detailHtml =
            '<div class="card" style="display:flex;flex-direction:column;gap:14px;">' +
              '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid var(--border);padding-bottom:12px;">' +
                '<div style="flex:1;min-width:220px;">' +
                  (state.editingStudentName
                    ? '<div class="row-actions">' +
                        '<input type="text" id="edit-student-name-input" class="input" maxlength="100" value="' + esc(st.name) + '" style="flex:1;min-width:180px;" />' +
                        '<button type="button" id="save-student-name-btn" class="btn btn-primary btn-sm">حفظ الاسم</button>' +
                        '<button type="button" id="cancel-student-name-btn" class="btn btn-outline btn-sm">إلغاء</button>' +
                      '</div>'
                    : '<div class="row-actions">' +
                        '<h3 style="margin:0;font-size:18px;color:var(--navy);">' + esc(st.name) + '</h3>' +
                        '<button type="button" id="start-edit-student-name-btn" class="btn btn-outline btn-sm">تعديل الاسم</button>' +
                      '</div>') +
                  '<div id="live-student-summary" style="font-size:12px;color:var(--muted);margin-top:4px;">' +
                    'المجموع: <strong class="num">' + activeResult.sum + ' / ' + activeResult.max + '</strong> · النسبة: <strong class="num">' + (activeResult.complete ? activeResult.ratio.toFixed(1) + '%' : 'غير مكتمل') + '</strong> · التقدير: <strong>' + esc(activeResult.gradeLabel) + '</strong> · الحالة: <strong>' + esc(activeResult.statusLabel) + '</strong>' +
                  '</div>' +
                '</div>' +
                '<div class="row-actions">' +
                  '<button type="button" id="prev-student-btn" class="btn btn-outline btn-sm"' + (prevId ? '' : ' disabled') + '>السابق</button>' +
                  '<button type="button" id="next-student-btn" class="btn btn-outline btn-sm"' + (nextId ? '' : ' disabled') + '>التالي</button>' +
                  '<button type="button" id="print-current-student-btn" class="btn btn-gold btn-sm">طباعة الشهادة</button>' +
                '</div>' +
              '</div>' +

              ((cls.subjects || []).length === 0
                ? '<div class="banner banner-warn"><span>لا توجد مواد مضافة لهذا الصف. أضف المواد من «إدارة الصفوف والطلاب».</span><button type="button" id="go-add-subjects-btn" class="btn btn-primary btn-sm">إضافة مواد الآن</button></div>'
                : '<div class="table-wrap"><table><thead><tr><th class="right">المادة</th><th>الدرجة الكاملة</th><th>درجة النجاح</th><th>درجة الطالب</th><th>التقييم</th></tr></thead><tbody>' + subjectRowsHtml + '</tbody></table></div>') +

              '<div class="field-group">' +
                '<label class="label" for="student-notes-input">ملاحظات مرشد الصف</label>' +
                '<textarea id="student-notes-input" class="textarea" rows="2" maxlength="500" placeholder="اكتب ملاحظات مرشد الصف هنا...">' + esc(notesVal) + '</textarea>' +
              '</div>' +

              '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
                '<span style="font-size:12px;color:var(--muted);">يتم الحفظ تلقائياً في الكمبيوتر فور التعديل، ويمكنك ترك بعض المواد فارغة وإكمالها لاحقاً.</span>' +
                '<button type="button" id="save-student-scores-btn" class="btn btn-primary">حفظ وتأكيد الدرجات</button>' +
              '</div>' +
            '</div>';
        }

        container.innerHTML =
          '<div class="grid-scores">' +
            '<aside class="card">' +
              '<div class="field-group" style="margin-bottom:10px;">' +
                '<label class="label" for="new-student-name">إضافة طالب سريع لهذا الصف</label>' +
                '<div class="row-actions">' +
                  '<input type="text" id="new-student-name" class="input" maxlength="100" placeholder="اسم الطالب الرباعي..." style="flex:1;min-width:140px;" />' +
                  '<button type="button" id="add-student-btn" class="btn btn-primary btn-sm">+ إضافة</button>' +
                '</div>' +
              '</div>' +
              '<div class="field-group">' +
                '<label class="label" for="student-search">قائمة الطلاب (<span class="num">' + summary.totalStudents + '</span> طالب)</label>' +
                '<input type="text" id="student-search" class="input" value="' + esc(state.searchQuery) + '" placeholder="ابحث باسم الطالب..." />' +
              '</div>' +
              '<div class="student-list" id="student-list-box">' + listHtml + '</div>' +
            '</aside>' +
            '<div>' + detailHtml + '</div>' +
          '</div>';

        function bindStudentListClicks() {
          container.querySelectorAll('.student-item').forEach(function (btn) {
            btn.onclick = function () {
              state.selectedStudentId = btn.getAttribute('data-student-id') || '';
              state.editingStudentName = false;
              renderScoresTab();
            };
          });
        }
        bindStudentListClicks();

        var goAddSubjBtn = document.getElementById('go-add-subjects-btn');
        if (goAddSubjBtn) {
          goAddSubjBtn.onclick = function () {
            state.tab = 'classes';
            state.expandedClassId = cls.id;
            state.detailSection = 'subjects';
            renderAll();
          };
        }

        document.getElementById('add-student-btn').onclick = function () {
          var inp = document.getElementById('new-student-name');
          var name = (inp.value || '').trim().slice(0, 100);
          if (!name) {
            showToast('اكتب اسم الطالب أولاً.');
            return;
          }
          if (!Array.isArray(cls.students)) cls.students = [];
          if (cls.students.some(function (s) { return s.name.trim() === name; })) {
            showToast('هذا الطالب موجود بالفعل في الصف.');
            return;
          }
          var newId = makeId('st');
          var maxOrder = cls.students.reduce(function (m, s) { return Math.max(m, Number(s.order) || 0); }, 0);
          cls.students.push({ id: newId, name: name, order: maxOrder + 1 });
          state.selectedStudentId = newId;
          state.searchQuery = '';
          persistState();
          showToast('تمت إضافة الطالب: ' + name);
          renderAll();
        };

        document.getElementById('new-student-name').onkeydown = function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            document.getElementById('add-student-btn').click();
          }
        };

        document.getElementById('student-search').oninput = function (e) {
          state.searchQuery = e.target.value;
          var listBox = document.getElementById('student-list-box');
          if (!listBox) return;
          var nextSummary = computeClassSummary(cls, state.term);
          var q = normalizeArabic(state.searchQuery);
          var nextFiltered = nextSummary.results.filter(function (r) {
            return !q || normalizeArabic(r.student.name).indexOf(q) !== -1;
          });
          listBox.innerHTML = nextFiltered.length === 0
            ? '<div style="padding:18px;text-align:center;color:#64748b;font-size:13px;">لا يوجد طلاب مطابقون.</div>'
            : nextFiltered.map(function (r) {
                var hasAny = r.rows.some(function (row) { return row.score !== null; });
                var badgeClass = r.complete ? 'badge-ok' : hasAny ? 'badge-warn' : 'badge-muted';
                var badgeText = r.complete ? 'مكتمل' : hasAny ? 'جزئي' : 'غير مرصود';
                return '<button type="button" class="student-item' + (r.student.id === state.selectedStudentId ? ' active' : '') + '" data-student-id="' + esc(r.student.id) + '">' +
                  '<span style="font-weight:700;font-size:13px;">' + esc((r.listIndex + 1) + '. ' + r.student.name) + '</span>' +
                  '<span class="badge ' + badgeClass + '">' + badgeText + '</span>' +
                '</button>';
              }).join('');
          bindStudentListClicks();
        };

        if (activeResult) {
          var stId = activeResult.student.id;
          var startEditBtn = document.getElementById('start-edit-student-name-btn');
          if (startEditBtn) {
            startEditBtn.onclick = function () {
              state.editingStudentName = true;
              renderScoresTab();
            };
          }
          var cancelEditBtn = document.getElementById('cancel-student-name-btn');
          if (cancelEditBtn) {
            cancelEditBtn.onclick = function () {
              state.editingStudentName = false;
              renderScoresTab();
            };
          }
          var saveNameBtn = document.getElementById('save-student-name-btn');
          if (saveNameBtn) {
            saveNameBtn.onclick = function () {
              var newName = (document.getElementById('edit-student-name-input').value || '').trim().slice(0, 100);
              if (!newName) {
                showToast('اسم الطالب مطلوب.');
                return;
              }
              activeResult.student.name = newName;
              state.editingStudentName = false;
              persistState();
              showToast('تم تعديل اسم الطالب.');
              renderAll();
            };
          }

          var prevBtn = document.getElementById('prev-student-btn');
          if (prevBtn) {
            prevBtn.onclick = function () {
              var idx = summary.results.findIndex(function (r) { return r.student.id === stId; });
              if (idx > 0) {
                state.selectedStudentId = summary.results[idx - 1].student.id;
                state.editingStudentName = false;
                renderScoresTab();
              }
            };
          }
          var nextBtn = document.getElementById('next-student-btn');
          if (nextBtn) {
            nextBtn.onclick = function () {
              var idx = summary.results.findIndex(function (r) { return r.student.id === stId; });
              if (idx >= 0 && idx < summary.results.length - 1) {
                state.selectedStudentId = summary.results[idx + 1].student.id;
                state.editingStudentName = false;
                renderScoresTab();
              }
            };
          }
          var printOneBtn = document.getElementById('print-current-student-btn');
          if (printOneBtn) {
            printOneBtn.onclick = function () { printTarget({ type: 'student', studentId: stId }); };
          }

          function syncCurrentInputsToMemory(showMsg) {
            var record = ensureScoreRecord(cls, stId, state.term);
            var inputs = container.querySelectorAll('.score-input');
            var nextValues = {};
            var hasInvalid = false;
            inputs.forEach(function (inp) {
              var sid = inp.getAttribute('data-subject-id');
              var maxV = Number(inp.getAttribute('data-max')) || 100;
              var rawStr = (inp.value || '').trim();
              var statusCell = document.getElementById('subj-status-' + sid);
              if (rawStr === '') {
                inp.style.borderColor = '#e2e8f0';
                if (statusCell) {
                  statusCell.innerHTML = '<span class="badge badge-muted">—</span>';
                }
                return;
              }
              var num = Number(rawStr);
              if (!isFinite(num) || num < 0 || num > maxV) {
                hasInvalid = true;
                inp.style.borderColor = '#dc2626';
              } else {
                inp.style.borderColor = '#e2e8f0';
                nextValues[sid] = num;
              }
              if (statusCell) {
                var pm = passMarkFor(maxV);
                statusCell.innerHTML = (!isFinite(num) || num < 0 || num > maxV)
                  ? '<span class="badge badge-err">خارج الحد</span>'
                  : (num >= pm ? '<span class="badge badge-ok">ناجح</span>' : '<span class="badge badge-err">دون النجاح</span>');
              }
            });
            record.values = nextValues;
            var notesBox = document.getElementById('student-notes-input');
            record.notes = notesBox ? (notesBox.value || '').trim().slice(0, 500) : '';
            persistState();

            var freshSummary = computeClassSummary(cls, state.term);
            var freshRes = freshSummary.results.find(function (r) { return r.student.id === stId; });
            var sumEl = document.getElementById('live-student-summary');
            if (freshRes && sumEl) {
              sumEl.innerHTML =
                'المجموع: <strong class="num">' + freshRes.sum + ' / ' + freshRes.max + '</strong> · النسبة: <strong class="num">' + (freshRes.complete ? freshRes.ratio.toFixed(1) + '%' : 'غير مكتمل') + '</strong> · التقدير: <strong>' + esc(freshRes.gradeLabel) + '</strong> · الحالة: <strong>' + esc(freshRes.statusLabel) + '</strong>';
            }
            if (showMsg) {
              showToast(hasInvalid ? 'يرجى مراجعة الدرجات المحددة بالأحمر (خارج الدرجة الكاملة).' : 'تم حفظ درجات وملاحظات الطالب محلياً.');
              renderAll();
            }
          }

          container.querySelectorAll('.score-input').forEach(function (inp) {
            inp.addEventListener('input', function () { syncCurrentInputsToMemory(false); });
          });
          var notesBox = document.getElementById('student-notes-input');
          if (notesBox) {
            notesBox.addEventListener('input', function () { syncCurrentInputsToMemory(false); });
          }
          var saveScoresBtn = document.getElementById('save-student-scores-btn');
          if (saveScoresBtn) {
            saveScoresBtn.onclick = function () { syncCurrentInputsToMemory(true); };
          }
        }
      }

      function renderResultsTab() {
        var container = document.getElementById('tab-results');
        var cls = getActiveClass();
        if (!cls) {
          container.innerHTML = '<div class="card">لا توجد صفوف مسجلة.</div>';
          return;
        }
        var summary = computeClassSummary(cls, state.term);
        var subjects = (cls.subjects || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
        var ranked = summary.results.slice().sort(function (a, b) {
          if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
          if (a.rank !== null) return -1;
          if (b.rank !== null) return 1;
          return a.listIndex - b.listIndex;
        });

        var rowsHtml = ranked.length === 0
          ? '<tr><td colspan="' + (subjects.length + 7) + '" style="padding:24px;color:#64748b;">لا يوجد طلاب في هذا الصف بعد.</td></tr>'
          : ranked.map(function (r) {
              var badge = r.statusKind === 'pass' ? 'badge-ok' : r.statusKind === 'fail' ? 'badge-err' : 'badge-warn';
              return '<tr>' +
                '<td class="num" style="font-weight:700;">' + (r.rank !== null ? r.rank : '—') + '</td>' +
                '<td class="right" style="font-weight:700;">' + esc(r.student.name) + '</td>' +
                r.rows.map(function (subRow) {
                  return '<td class="num">' + (subRow.score !== null ? subRow.score : '—') + '</td>';
                }).join('') +
                '<td class="num">' + r.sum + '/' + r.max + '</td>' +
                '<td class="num">' + (r.complete ? r.ratio.toFixed(1) + '%' : '—') + '</td>' +
                '<td>' + esc(r.gradeLabel) + '</td>' +
                '<td><span class="badge ' + badge + '">' + esc(r.statusLabel) + '</span></td>' +
                '<td><button type="button" class="btn btn-outline btn-sm print-student-row-btn" data-student-id="' + esc(r.student.id) + '">طباعة الشهادة</button></td>' +
              '</tr>';
            }).join('');

        var avgHtml = summary.subjectAverages.map(function (a) {
          return '<tr>' +
            '<td class="right" style="font-weight:700;">' + esc(a.subjectName) + '</td>' +
            '<td class="num">' + (a.average !== null ? a.average.toFixed(2) : '—') + '</td>' +
            '<td class="num">' + a.max + '</td>' +
            '<td class="num">' + (a.averageRatio !== null ? a.averageRatio.toFixed(1) + '%' : '—') + '</td>' +
            '<td class="num">' + a.gradedCount + ' / ' + a.totalStudents + '</td>' +
          '</tr>';
        }).join('');

        var incompleteCount = summary.totalStudents - summary.completeCount;
        var passRate = summary.completeCount > 0 ? (summary.passedCount / summary.completeCount) * 100 : 0;
        var failRate = summary.completeCount > 0 ? (summary.failedCount / summary.completeCount) * 100 : 0;
        var completeList = ranked.filter(function (r) { return r.complete && r.max > 0; });
        var passedTop = completeList.filter(function (r) { return r.passedAll; });
        var topSource = (passedTop.length > 0 ? passedTop : completeList).slice(0, 5);

        var radius = 48;
        var circ = 2 * Math.PI * radius;
        var donutSegs = [
          { count: summary.passedCount, color: '#16a34a' },
          { count: summary.failedCount, color: '#dc2626' },
          { count: incompleteCount, color: '#d97706' }
        ];
        var accLen = 0;
        var donutCircles = summary.totalStudents > 0 ? donutSegs.filter(function (s) { return s.count > 0; }).map(function (s) {
          var len = (s.count / summary.totalStudents) * circ;
          var offset = -accLen;
          accLen += len;
          return '<circle cx="64" cy="64" r="' + radius + '" fill="none" stroke="' + s.color + '" stroke-width="14" stroke-dasharray="' + len.toFixed(2) + ' ' + circ.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '" />';
        }).join('') : '';

        var gradeBuckets = [
          { label: 'ممتاز', color: '#15803d', count: 0 },
          { label: 'جيد جداً', color: '#173f7b', count: 0 },
          { label: 'جيد', color: '#0284c7', count: 0 },
          { label: 'مقبول', color: '#d97706', count: 0 },
          { label: 'ضعيف', color: '#dc2626', count: 0 }
        ];
        completeList.forEach(function (r) {
          for (var i = 0; i < gradeBuckets.length; i++) {
            if (gradeBuckets[i].label === r.gradeLabel) { gradeBuckets[i].count += 1; break; }
          }
        });
        var gradeBarsHtml = gradeBuckets.map(function (b) {
          var pct = completeList.length > 0 ? (b.count / completeList.length) * 100 : 0;
          var w = b.count > 0 ? Math.max(3, Math.min(100, pct)) : 0;
          return '<div style="margin-bottom:8px;">' +
            '<div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">' +
              '<span style="font-weight:700;">' + esc(b.label) + '</span>' +
              '<span class="num">' + b.count + ' (' + pct.toFixed(1) + '%)</span>' +
            '</div>' +
            '<div style="height:8px;background:#e2e8f0;border-radius:4px;overflow:hidden;">' +
              '<div style="height:100%;width:' + w.toFixed(1) + '%;background:' + b.color + ';"></div>' +
            '</div>' +
          '</div>';
        }).join('');

        var topHtml = topSource.length === 0
          ? '<div style="font-size:13px;color:var(--muted);padding:12px 0;">لا توجد نتائج مكتملة لعرض الأوائل بعد.</div>'
          : '<div class="table-wrap"><table><thead><tr><th>المركز</th><th class="right">اسم الطالب</th><th>المجموع</th><th>النسبة</th><th>التقدير</th></tr></thead><tbody>' +
            topSource.map(function (t) {
              return '<tr>' +
                '<td class="num" style="font-weight:800;color:var(--navy);">' + (t.rank !== null ? t.rank : '—') + '</td>' +
                '<td class="right" style="font-weight:700;">' + esc(t.student.name) + '</td>' +
                '<td class="num">' + t.sum + ' / ' + t.max + '</td>' +
                '<td class="num" style="font-weight:700;color:var(--navy);">' + t.ratio.toFixed(1) + '%</td>' +
                '<td>' + esc(t.gradeLabel) + '</td>' +
              '</tr>';
            }).join('') +
            '</tbody></table></div>';

        var analyticsSectionHtml =
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;padding:12px 0;border-top:1px solid var(--border-soft);border-bottom:1px solid var(--border-soft);">' +
            '<div style="display:flex;align-items:center;gap:14px;">' +
              '<div style="position:relative;width:128px;height:128px;flex-shrink:0;">' +
                '<svg viewBox="0 0 128 128" style="width:128px;height:128px;transform:rotate(-90deg);">' +
                  '<circle cx="64" cy="64" r="' + radius + '" fill="none" stroke="#e2e8f0" stroke-width="14" />' +
                  donutCircles +
                '</svg>' +
                '<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;">' +
                  '<strong class="num" style="font-size:18px;color:var(--text);">' + (summary.completeCount > 0 ? passRate.toFixed(1) + '%' : '—') + '</strong>' +
                  '<span style="font-size:11px;color:var(--muted);">نسبة النجاح</span>' +
                '</div>' +
              '</div>' +
              '<div style="flex:1;font-size:12px;display:flex;flex-direction:column;gap:6px;">' +
                '<div style="display:flex;justify-content:space-between;"><span style="color:#15803d;font-weight:700;">ناجح:</span><span class="num">' + summary.passedCount + ' (' + (summary.completeCount > 0 ? passRate.toFixed(1) : '0.0') + '%)</span></div>' +
                '<div style="display:flex;justify-content:space-between;"><span style="color:#b91c1c;font-weight:700;">راسب:</span><span class="num">' + summary.failedCount + ' (' + (summary.completeCount > 0 ? failRate.toFixed(1) : '0.0') + '%)</span></div>' +
                '<div style="display:flex;justify-content:space-between;"><span style="color:#b45309;font-weight:700;">غير مكتمل:</span><span class="num">' + incompleteCount + '</span></div>' +
              '</div>' +
            '</div>' +
            '<div>' +
              '<div style="font-size:13px;font-weight:700;color:var(--navy);margin-bottom:8px;">توزيع التقديرات</div>' +
              gradeBarsHtml +
            '</div>' +
          '</div>' +
          '<div>' +
            '<h4 style="margin:0 0 8px 0;font-size:14px;color:var(--navy);">ترتيب الأوائل في الصف</h4>' +
            topHtml +
          '</div>';

        container.innerHTML =
          '<div class="card" style="display:flex;flex-direction:column;gap:14px;">' +
            '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">' +
              '<div style="font-size:14px;font-weight:700;">' +
                'الطلاب: <span class="num">' + summary.totalStudents + '</span> · مكتمل: <span class="num">' + summary.completeCount + '</span> · ناجح: <span class="num">' + summary.passedCount + '</span> · راسب: <span class="num">' + summary.failedCount + '</span>' +
              '</div>' +
              '<div class="row-actions">' +
                '<button type="button" id="print-class-sheet-btn" class="btn btn-outline">طباعة كشف الفصل</button>' +
                '<button type="button" id="print-all-certs-btn" class="btn btn-primary">طباعة كل الشهادات</button>' +
              '</div>' +
            '</div>' +
            analyticsSectionHtml +
            '<div class="table-wrap"><table><thead><tr>' +
              '<th>الترتيب</th><th class="right">اسم الطالب</th>' +
              subjects.map(function (s) { return '<th>' + esc(s.name) + '</th>'; }).join('') +
              '<th>المجموع</th><th>النسبة</th><th>التقدير</th><th>النتيجة</th><th>الشهادة</th>' +
            '</tr></thead><tbody>' + rowsHtml + '</tbody></table></div>' +
            '<div style="margin-top:8px;">' +
              '<h4 style="margin:0 0 8px 0;font-size:14px;color:var(--navy);">عائد التحصيل لكل مادة</h4>' +
              '<div class="table-wrap"><table><thead><tr><th class="right">المادة</th><th>المتوسط</th><th>الدرجة الكاملة</th><th>نسبة التحصيل</th><th>المرصودون</th></tr></thead><tbody>' + avgHtml + '</tbody></table></div>' +
            '</div>' +
          '</div>';

        document.getElementById('print-class-sheet-btn').onclick = function () { printTarget({ type: 'class' }); };
        document.getElementById('print-all-certs-btn').onclick = function () { printTarget({ type: 'all-students' }); };
        container.querySelectorAll('.print-student-row-btn').forEach(function (btn) {
          btn.onclick = function () {
            printTarget({ type: 'student', studentId: btn.getAttribute('data-student-id') });
          };
        });
      }

      /* Classes Management Tab — Progressive Disclosure matching AdminView.tsx */
      function renderClassesTab() {
        var container = document.getElementById('tab-classes');
        var classes = (state.data.classes || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
        var detailCls = state.expandedClassId ? getClassById(state.expandedClassId) : null;
        if (!detailCls && state.expandedClassId) {
          state.expandedClassId = null;
          state.detailSection = null;
        }

        var classesRowsHtml = classes.length === 0
          ? '<div style="padding:18px 0;color:var(--muted);font-size:13px;">لا توجد صفوف مسجلة بعد. أضف الصف الأول من النموذج أعلاه.</div>'
          : classes.map(function (cls) {
              var isEditing = state.editingClassId === cls.id;
              var isExpanded = state.expandedClassId === cls.id;
              var stageText = cls.stage === 'middle' ? 'متوسط' : 'ابتدائي';
              if (isEditing) {
                return '<div class="class-row">' +
                  '<div class="row-actions" style="flex:1;">' +
                    '<input type="text" id="edit-class-name-input" class="input" maxlength="80" value="' + esc(cls.name) + '" style="min-width:180px;" />' +
                    '<select id="edit-class-stage-select" class="select">' +
                      '<option value="primary"' + (cls.stage !== 'middle' ? ' selected' : '') + '>ابتدائي</option>' +
                      '<option value="middle"' + (cls.stage === 'middle' ? ' selected' : '') + '>متوسط</option>' +
                    '</select>' +
                  '</div>' +
                  '<div class="row-actions">' +
                    '<button type="button" id="save-class-edit-btn" class="btn btn-primary btn-sm">حفظ</button>' +
                    '<button type="button" id="cancel-class-edit-btn" class="btn btn-outline btn-sm">إلغاء</button>' +
                  '</div>' +
                '</div>';
              }
              return '<div class="class-row">' +
                '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
                  '<button type="button" class="class-title-btn' + (isExpanded ? ' active' : '') + '" data-select-class="' + esc(cls.id) + '">' + esc(cls.name) + '</button>' +
                  '<span style="font-size:12px;color:var(--muted);">(' + esc(stageText) + ')</span>' +
                '</div>' +
                '<div class="row-actions">' +
                  '<button type="button" class="btn ' + (isExpanded && state.detailSection === 'subjects' ? 'btn-primary' : 'btn-outline') + ' btn-sm" data-open-section="subjects" data-cid="' + esc(cls.id) + '">المواد والدرجات</button>' +
                  '<button type="button" class="btn ' + (isExpanded && state.detailSection === 'students' ? 'btn-primary' : 'btn-outline') + ' btn-sm" data-open-section="students" data-cid="' + esc(cls.id) + '">الطلاب</button>' +
                  '<button type="button" class="btn btn-outline btn-sm" data-edit-class="' + esc(cls.id) + '">تعديل</button>' +
                  '<button type="button" class="btn btn-danger btn-sm" data-delete-class="' + esc(cls.id) + '">حذف</button>' +
                '</div>' +
              '</div>';
            }).join('');

        var detailPanelHtml = '';
        if (detailCls && state.detailSection === null) {
          detailPanelHtml =
            '<div class="card" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">' +
              '<div style="font-size:14px;font-weight:700;">تم اختيار <span style="color:var(--navy);">' + esc(detailCls.name) + '</span> — اختر القسم لعرض تفاصيله:</div>' +
              '<div class="row-actions">' +
                '<button type="button" id="chooser-subjects-btn" class="btn btn-primary btn-sm">المواد والدرجات</button>' +
                '<button type="button" id="chooser-students-btn" class="btn btn-primary btn-sm">الطلاب</button>' +
                '<button type="button" id="chooser-hide-btn" class="btn btn-outline btn-sm">إخفاء</button>' +
              '</div>' +
            '</div>';
        } else if (detailCls && state.detailSection === 'subjects') {
          var subjRows = (detailCls.subjects || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).map(function (s) {
            if (state.editingSubjId === s.id) {
              return '<tr>' +
                '<td class="right"><input type="text" id="edit-subj-name" class="input" maxlength="80" value="' + esc(s.name) + '" style="width:100%;" /></td>' +
                '<td><input type="number" id="edit-subj-max1" class="input num" min="1" max="1000" value="' + Number(s.maxFirst) + '" style="width:78px;text-align:center;" /></td>' +
                '<td><input type="number" id="edit-subj-max2" class="input num" min="1" max="1000" value="' + Number(s.maxLast) + '" style="width:78px;text-align:center;" /></td>' +
                '<td><div class="row-actions" style="justify-content:center;">' +
                  '<button type="button" id="save-subj-edit-btn" class="btn btn-primary btn-sm">حفظ</button>' +
                  '<button type="button" id="cancel-subj-edit-btn" class="btn btn-outline btn-sm">إلغاء</button>' +
                '</div></td>' +
              '</tr>';
            }
            return '<tr>' +
              '<td class="right" style="font-weight:700;">' + esc(s.name) + '</td>' +
              '<td class="num">' + Number(s.maxFirst) + '</td>' +
              '<td class="num">' + Number(s.maxLast) + '</td>' +
              '<td><div class="row-actions" style="justify-content:center;">' +
                '<button type="button" class="btn btn-outline btn-sm" data-edit-subj="' + esc(s.id) + '">تعديل</button>' +
                '<button type="button" class="btn btn-danger btn-sm" data-del-subj="' + esc(s.id) + '">حذف</button>' +
              '</div></td>' +
            '</tr>';
          }).join('');

          detailPanelHtml =
            '<div style="display:flex;flex-direction:column;gap:14px;">' +
              renderDetailSwitcher(detailCls) +
              '<div class="card" style="display:flex;flex-direction:column;gap:14px;">' +
                '<div>' +
                  '<h3 style="margin:0;font-size:15px;color:var(--text);">مواد ' + esc(detailCls.name) + '</h3>' +
                  '<p style="margin:4px 0 0 0;font-size:12px;color:var(--muted);">حدد الدرجة الكاملة لكل فترة بصورة مستقلة.</p>' +
                '</div>' +
                '<div class="row-actions" style="padding-bottom:12px;border-bottom:1px solid var(--border-soft);">' +
                  '<input type="text" id="new-subj-name" class="input" maxlength="80" placeholder="اسم المادة..." style="flex:1;min-width:160px;" />' +
                  '<input type="number" id="new-subj-max1" class="input num" value="50" min="1" max="1000" title="كاملة أولى" style="width:82px;text-align:center;" />' +
                  '<input type="number" id="new-subj-max2" class="input num" value="50" min="1" max="1000" title="كاملة أخيرة" style="width:82px;text-align:center;" />' +
                  '<button type="button" id="add-subj-btn" class="btn btn-primary">+ إضافة مادة</button>' +
                '</div>' +
                ((detailCls.subjects || []).length === 0
                  ? '<div style="font-size:13px;color:var(--muted);padding:12px 0;">لا توجد مواد مضافة لهذا الصف بعد.</div>'
                  : '<div class="table-wrap"><table><thead><tr><th class="right">المادة</th><th>كاملة ف1</th><th>كاملة ف2</th><th>إجراءات</th></tr></thead><tbody>' + subjRows + '</tbody></table></div>') +
              '</div>' +
            '</div>';
        } else if (detailCls && state.detailSection === 'students') {
          var studRows = (detailCls.students || []).slice().sort(function (a, b) { return compareArabicNames(a.name, b.name); }).map(function (st, idx) {
            if (state.editingAdminStudentId === st.id) {
              return '<tr>' +
                '<td class="num">' + (idx + 1) + '</td>' +
                '<td class="right"><input type="text" id="edit-admin-student-name" class="input" maxlength="100" value="' + esc(st.name) + '" style="width:100%;" /></td>' +
                '<td><div class="row-actions" style="justify-content:center;">' +
                  '<button type="button" id="save-admin-student-btn" class="btn btn-primary btn-sm">حفظ</button>' +
                  '<button type="button" id="cancel-admin-student-btn" class="btn btn-outline btn-sm">إلغاء</button>' +
                '</div></td>' +
              '</tr>';
            }
            return '<tr>' +
              '<td class="num">' + (idx + 1) + '</td>' +
              '<td class="right" style="font-weight:700;">' + esc(st.name) + '</td>' +
              '<td><div class="row-actions" style="justify-content:center;">' +
                '<button type="button" class="btn btn-outline btn-sm" data-edit-admin-st="' + esc(st.id) + '">تعديل</button>' +
                '<button type="button" class="btn btn-danger btn-sm" data-del-admin-st="' + esc(st.id) + '">حذف</button>' +
              '</div></td>' +
            '</tr>';
          }).join('');

          detailPanelHtml =
            '<div style="display:flex;flex-direction:column;gap:14px;">' +
              renderDetailSwitcher(detailCls) +
              '<div class="card" style="display:flex;flex-direction:column;gap:14px;">' +
                '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">' +
                  '<div>' +
                    '<h3 style="margin:0;font-size:15px;color:var(--text);">طلاب ' + esc(detailCls.name) + ' (<span class="num">' + (detailCls.students || []).length + '</span>)</h3>' +
                    '<p style="margin:4px 0 0 0;font-size:12px;color:var(--muted);">إضافة فردية أو لصق قائمة أسماء دفعة واحدة.</p>' +
                  '</div>' +
                  '<button type="button" id="toggle-bulk-students-btn" class="btn btn-outline btn-sm">' + (state.showBulkBox ? 'إغلاق الإضافة الجماعية' : 'إضافة قائمة أسماء دفعة واحدة') + '</button>' +
                '</div>' +
                '<div class="row-actions" style="padding-bottom:12px;border-bottom:1px solid var(--border-soft);">' +
                  '<input type="text" id="admin-new-student-name" class="input" maxlength="100" placeholder="اسم الطالب الرباعي..." style="flex:1;min-width:180px;" />' +
                  '<button type="button" id="admin-add-student-btn" class="btn btn-primary">+ إضافة طالب</button>' +
                '</div>' +
                (state.showBulkBox
                  ? '<div style="display:flex;flex-direction:column;gap:8px;padding:12px;background:#f8fafc;border:1px solid var(--border);border-radius:10px;">' +
                      '<label class="label" for="bulk-students-textarea">الصق أسماء الطلاب (كل اسم في سطر مستقل)</label>' +
                      '<textarea id="bulk-students-textarea" class="textarea" rows="4" placeholder="أحمد محمد علي&#10;فاطمة إبراهيم حسن"></textarea>' +
                      '<div class="row-actions"><button type="button" id="run-bulk-students-btn" class="btn btn-primary btn-sm">إضافة القائمة</button></div>' +
                    '</div>'
                  : '') +
                ((detailCls.students || []).length === 0
                  ? '<div style="font-size:13px;color:var(--muted);padding:12px 0;">لا يوجد طلاب مسجلون في هذا الصف بعد.</div>'
                  : '<div class="table-wrap"><table><thead><tr><th style="width:60px;">م</th><th class="right">اسم الطالب</th><th style="width:150px;">إجراءات</th></tr></thead><tbody>' + studRows + '</tbody></table></div>') +
              '</div>' +
            '</div>';
        }

        container.innerHTML =
          '<div style="display:flex;flex-direction:column;gap:18px;">' +
            '<div class="card">' +
              '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--border-soft);">' +
                '<h2 style="margin:0;font-size:16px;color:var(--text);">إدارة الصفوف الدراسية</h2>' +
                '<div class="row-actions">' +
                  '<input type="text" id="new-class-name" class="input" maxlength="80" placeholder="مثال: الصف الثاني الابتدائي" style="min-width:190px;" />' +
                  '<select id="new-class-stage" class="select">' +
                    '<option value="primary">ابتدائي</option>' +
                    '<option value="middle">متوسط</option>' +
                  '</select>' +
                  '<button type="button" id="add-class-btn" class="btn btn-primary">+ إضافة صف</button>' +
                '</div>' +
              '</div>' +
              '<div style="margin-top:4px;">' + classesRowsHtml + '</div>' +
            '</div>' +
            detailPanelHtml +
          '</div>';

        function renderDetailSwitcher(clsObj) {
          return '<div class="card" style="padding:12px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">' +
            '<div style="font-size:14px;font-weight:700;">تفاصيل: <span style="color:var(--navy);">' + esc(clsObj.name) + '</span></div>' +
            '<div class="row-actions">' +
              '<button type="button" id="detail-switch-subjects" class="btn ' + (state.detailSection === 'subjects' ? 'btn-primary' : 'btn-outline') + ' btn-sm">المواد والدرجات</button>' +
              '<button type="button" id="detail-switch-students" class="btn ' + (state.detailSection === 'students' ? 'btn-primary' : 'btn-outline') + ' btn-sm">الطلاب</button>' +
              '<button type="button" id="detail-hide-btn" class="btn btn-outline btn-sm">إخفاء التفاصيل</button>' +
            '</div>' +
          '</div>';
        }

        // Bind class management actions
        document.getElementById('add-class-btn').onclick = function () {
          var name = (document.getElementById('new-class-name').value || '').trim().slice(0, 80);
          var stage = document.getElementById('new-class-stage').value === 'middle' ? 'middle' : 'primary';
          if (!name) { showToast('اكتب اسم الصف أولاً.'); return; }
          if ((state.data.classes || []).some(function (c) { return c.name.trim() === name; })) {
            showToast('يوجد صف بهذا الاسم بالفعل.');
            return;
          }
          var newCid = makeId('c');
          var maxOrder = (state.data.classes || []).reduce(function (m, c) { return Math.max(m, Number(c.order) || 0); }, 0);
          state.data.classes.push({
            id: newCid,
            name: name,
            stage: stage,
            order: maxOrder + 1,
            subjects: [],
            students: [],
            scores: []
          });
          state.selectedClassId = newCid;
          state.selectedStudentId = '';
          state.expandedClassId = newCid;
          state.detailSection = null;
          persistState();
          showToast('تمت إضافة "' + name + '". اختر المواد أو الطلاب لعرض تفاصيله.');
          renderAll();
        };

        container.querySelectorAll('[data-select-class]').forEach(function (btn) {
          btn.onclick = function () {
            var cid = btn.getAttribute('data-select-class');
            if (state.expandedClassId === cid && state.detailSection === null) {
              state.expandedClassId = null;
            } else {
              state.selectedClassId = cid;
              state.expandedClassId = cid;
              state.detailSection = null;
            }
            renderAll();
          };
        });

        container.querySelectorAll('[data-open-section]').forEach(function (btn) {
          btn.onclick = function () {
            var cid = btn.getAttribute('data-cid');
            var sec = btn.getAttribute('data-open-section');
            state.selectedClassId = cid;
            state.expandedClassId = cid;
            state.detailSection = sec === 'students' ? 'students' : 'subjects';
            state.editingSubjId = null;
            state.editingAdminStudentId = null;
            renderAll();
          };
        });

        container.querySelectorAll('[data-edit-class]').forEach(function (btn) {
          btn.onclick = function () {
            state.editingClassId = btn.getAttribute('data-edit-class');
            renderClassesTab();
          };
        });

        container.querySelectorAll('[data-delete-class]').forEach(function (btn) {
          btn.onclick = function () {
            var cid = btn.getAttribute('data-delete-class');
            var target = getClassById(cid);
            if (!target) return;
            state.data.classes = state.data.classes.filter(function (c) { return c.id !== cid; });
            if (state.expandedClassId === cid) {
              state.expandedClassId = null;
              state.detailSection = null;
            }
            if (state.selectedClassId === cid) {
              state.selectedClassId = state.data.classes[0] ? state.data.classes[0].id : '';
              state.selectedStudentId = '';
            }
            persistState();
            showToast('تم حذف الصف: ' + target.name);
            renderAll();
          };
        });

        var saveClassEditBtn = document.getElementById('save-class-edit-btn');
        if (saveClassEditBtn) {
          saveClassEditBtn.onclick = function () {
            var target = getClassById(state.editingClassId);
            if (!target) return;
            var newName = (document.getElementById('edit-class-name-input').value || '').trim().slice(0, 80);
            var newStage = document.getElementById('edit-class-stage-select').value === 'middle' ? 'middle' : 'primary';
            if (!newName) { showToast('اسم الصف مطلوب.'); return; }
            target.name = newName;
            target.stage = newStage;
            state.editingClassId = null;
            persistState();
            showToast('تم تحديث بيانات الصف.');
            renderAll();
          };
        }
        var cancelClassEditBtn = document.getElementById('cancel-class-edit-btn');
        if (cancelClassEditBtn) {
          cancelClassEditBtn.onclick = function () { state.editingClassId = null; renderClassesTab(); };
        }

        // Chooser / Switcher handlers
        var chSubj = document.getElementById('chooser-subjects-btn');
        if (chSubj) chSubj.onclick = function () { state.detailSection = 'subjects'; renderClassesTab(); };
        var chStud = document.getElementById('chooser-students-btn');
        if (chStud) chStud.onclick = function () { state.detailSection = 'students'; renderClassesTab(); };
        var chHide = document.getElementById('chooser-hide-btn');
        if (chHide) chHide.onclick = function () { state.expandedClassId = null; renderClassesTab(); };

        var swSubj = document.getElementById('detail-switch-subjects');
        if (swSubj) swSubj.onclick = function () { state.detailSection = 'subjects'; renderClassesTab(); };
        var swStud = document.getElementById('detail-switch-students');
        if (swStud) swStud.onclick = function () { state.detailSection = 'students'; renderClassesTab(); };
        var hideDet = document.getElementById('detail-hide-btn');
        if (hideDet) hideDet.onclick = function () { state.expandedClassId = null; state.detailSection = null; renderClassesTab(); };

        // Subjects CRUD inside detailCls
        var addSubjBtn = document.getElementById('add-subj-btn');
        if (addSubjBtn && detailCls) {
          addSubjBtn.onclick = function () {
            var sName = (document.getElementById('new-subj-name').value || '').trim().slice(0, 80);
            var m1 = Number(document.getElementById('new-subj-max1').value);
            var m2 = Number(document.getElementById('new-subj-max2').value);
            if (!sName || !isFinite(m1) || m1 <= 0 || m1 > 1000 || !isFinite(m2) || m2 <= 0 || m2 > 1000) {
              showToast('أدخل اسم المادة والدرجات الكاملة بين 1 و 1000.');
              return;
            }
            if ((detailCls.subjects || []).some(function (s) { return s.name.trim() === sName; })) {
              showToast('هذه المادة مضافة بالفعل لهذا الصف.');
              return;
            }
            var maxOrder = (detailCls.subjects || []).reduce(function (m, s) { return Math.max(m, Number(s.order) || 0); }, 0);
            detailCls.subjects.push({ id: makeId('s'), name: sName, maxFirst: m1, maxLast: m2, order: maxOrder + 1 });
            persistState();
            showToast('تمت إضافة المادة: ' + sName);
            renderAll();
          };
        }

        container.querySelectorAll('[data-edit-subj]').forEach(function (btn) {
          btn.onclick = function () { state.editingSubjId = btn.getAttribute('data-edit-subj'); renderClassesTab(); };
        });
        container.querySelectorAll('[data-del-subj]').forEach(function (btn) {
          btn.onclick = function () {
            if (!detailCls) return;
            var sid = btn.getAttribute('data-del-subj');
            detailCls.subjects = (detailCls.subjects || []).filter(function (s) { return s.id !== sid; });
            (detailCls.scores || []).forEach(function (sc) {
              if (sc && sc.values && Object.prototype.hasOwnProperty.call(sc.values, sid)) {
                delete sc.values[sid];
              }
            });
            persistState();
            showToast('تم حذف المادة.');
            renderAll();
          };
        });
        var saveSubjEditBtn = document.getElementById('save-subj-edit-btn');
        if (saveSubjEditBtn && detailCls) {
          saveSubjEditBtn.onclick = function () {
            var sName = (document.getElementById('edit-subj-name').value || '').trim().slice(0, 80);
            var m1 = Number(document.getElementById('edit-subj-max1').value);
            var m2 = Number(document.getElementById('edit-subj-max2').value);
            if (!sName || !isFinite(m1) || m1 <= 0 || m1 > 1000 || !isFinite(m2) || m2 <= 0 || m2 > 1000) {
              showToast('تأكد من اسم المادة والدرجات الكاملة.');
              return;
            }
            var target = (detailCls.subjects || []).find(function (s) { return s.id === state.editingSubjId; });
            if (target) {
              target.name = sName;
              target.maxFirst = m1;
              target.maxLast = m2;
            }
            state.editingSubjId = null;
            persistState();
            showToast('تم تحديث المادة.');
            renderAll();
          };
        }
        var cancelSubjEditBtn = document.getElementById('cancel-subj-edit-btn');
        if (cancelSubjEditBtn) {
          cancelSubjEditBtn.onclick = function () { state.editingSubjId = null; renderClassesTab(); };
        }

        // Students CRUD inside detailCls
        var adminAddStBtn = document.getElementById('admin-add-student-btn');
        if (adminAddStBtn && detailCls) {
          adminAddStBtn.onclick = function () {
            var name = (document.getElementById('admin-new-student-name').value || '').trim().slice(0, 100);
            if (!name) { showToast('اكتب اسم الطالب.'); return; }
            if ((detailCls.students || []).some(function (s) { return s.name.trim() === name; })) {
              showToast('هذا الطالب موجود بالفعل في الصف.');
              return;
            }
            var maxOrder = (detailCls.students || []).reduce(function (m, s) { return Math.max(m, Number(s.order) || 0); }, 0);
            detailCls.students.push({ id: makeId('st'), name: name, order: maxOrder + 1 });
            persistState();
            showToast('تمت إضافة الطالب: ' + name);
            renderAll();
          };
        }

        var toggleBulkBtn = document.getElementById('toggle-bulk-students-btn');
        if (toggleBulkBtn) {
          toggleBulkBtn.onclick = function () { state.showBulkBox = !state.showBulkBox; renderClassesTab(); };
        }
        var runBulkBtn = document.getElementById('run-bulk-students-btn');
        if (runBulkBtn && detailCls) {
          runBulkBtn.onclick = function () {
            var raw = document.getElementById('bulk-students-textarea').value || '';
            var lines = raw.split(/\\r?\\n/).map(function (l) { return l.trim().slice(0, 100); }).filter(Boolean);
            if (lines.length === 0) { showToast('أدخل اسماً واحداً على الأقل.'); return; }
            var existing = {};
            (detailCls.students || []).forEach(function (s) { existing[s.name.trim()] = true; });
            var maxOrder = (detailCls.students || []).reduce(function (m, s) { return Math.max(m, Number(s.order) || 0); }, 0);
            var added = 0;
            lines.forEach(function (line) {
              if (!existing[line]) {
                existing[line] = true;
                maxOrder += 1;
                detailCls.students.push({ id: makeId('st'), name: line, order: maxOrder });
                added += 1;
              }
            });
            state.showBulkBox = false;
            if (added > 0) {
              persistState();
              showToast('تمت إضافة ' + added + ' طالب بنجاح.');
            } else {
              showToast('جميع الأسماء المدخلة مسجلة بالفعل.');
            }
            renderAll();
          };
        }

        container.querySelectorAll('[data-edit-admin-st]').forEach(function (btn) {
          btn.onclick = function () { state.editingAdminStudentId = btn.getAttribute('data-edit-admin-st'); renderClassesTab(); };
        });
        container.querySelectorAll('[data-del-admin-st]').forEach(function (btn) {
          btn.onclick = function () {
            if (!detailCls) return;
            var stId = btn.getAttribute('data-del-admin-st');
            detailCls.students = (detailCls.students || []).filter(function (s) { return s.id !== stId; });
            detailCls.scores = (detailCls.scores || []).filter(function (sc) { return sc.studentId !== stId; });
            if (state.selectedStudentId === stId) state.selectedStudentId = '';
            persistState();
            showToast('تم حذف الطالب ودرجاته.');
            renderAll();
          };
        });
        var saveAdminStBtn = document.getElementById('save-admin-student-btn');
        if (saveAdminStBtn && detailCls) {
          saveAdminStBtn.onclick = function () {
            var newName = (document.getElementById('edit-admin-student-name').value || '').trim().slice(0, 100);
            if (!newName) { showToast('اسم الطالب مطلوب.'); return; }
            var st = (detailCls.students || []).find(function (s) { return s.id === state.editingAdminStudentId; });
            if (st) st.name = newName;
            state.editingAdminStudentId = null;
            persistState();
            showToast('تم تحديث اسم الطالب.');
            renderAll();
          };
        }
        var cancelAdminStBtn = document.getElementById('cancel-admin-student-btn');
        if (cancelAdminStBtn) {
          cancelAdminStBtn.onclick = function () { state.editingAdminStudentId = null; renderClassesTab(); };
        }
      }

      function renderSyncTab() {
        var container = document.getElementById('tab-sync');
        var totalStudents = (state.data.classes || []).reduce(function (n, c) { return n + (c.students || []).length; }, 0);
        var totalScores = (state.data.classes || []).reduce(function (n, c) { return n + (c.scores || []).length; }, 0);
        var s = state.data.settings || {};

        container.innerHTML =
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;">' +
            '<div class="card" style="display:flex;flex-direction:column;gap:12px;">' +
              '<h3 style="margin:0;color:var(--navy);font-size:16px;">1. نقل البيانات من الكمبيوتر إلى الهاتف (المزامنة)</h3>' +
              '<p style="margin:0;font-size:13px;color:#475569;">' +
                'إجمالي البيانات الحالية على هذا الكمبيوتر: <strong class="num">' + (state.data.classes || []).length + '</strong> صفوف · <strong class="num">' + totalStudents + '</strong> طالب · <strong class="num">' + totalScores + '</strong> سجل درجات.' +
              '</p>' +
              '<ol style="margin:0;padding-right:18px;font-size:13px;color:#334155;line-height:1.8;">' +
                '<li>اضغط زر <strong>«تصدير ملف المزامنة للهاتف (.json)»</strong> أدناه.</li>' +
                '<li>أرسل الملف إلى هاتفك (عبر واتساب، تلغرام، البلوتوث أو كابل USB).</li>' +
                '<li>افتح التطبيق على الهاتف واضغط <strong>«نسخة الكمبيوتر والمزامنة»</strong> ثم اختر الملف لدمجه بأمان في قاعدة البيانات السحابية.</li>' +
              '</ol>' +
              '<button type="button" id="sync-tab-export-btn" class="btn btn-gold">تصدير ملف المزامنة للهاتف (.json)</button>' +
              '<div style="border-top:1px solid var(--border);padding-top:12px;display:flex;flex-direction:column;gap:8px;">' +
                '<span class="label">أو استيراد ملف بيانات (.json) إلى هذا الكمبيوتر:</span>' +
                '<input type="file" id="import-json-file" accept=".json,application/json" class="input" />' +
              '</div>' +
            '</div>' +

            '<div class="card" style="display:flex;flex-direction:column;gap:12px;">' +
              '<h3 style="margin:0;color:var(--navy);font-size:16px;">2. بيانات المدرسة والعام الدراسي</h3>' +
              '<div class="field-group">' +
                '<label class="label" for="sync-school-name">اسم المدرسة الابتدائية</label>' +
                '<input type="text" id="sync-school-name" class="input" maxlength="100" value="' + esc(s.schoolName || '') + '" />' +
              '</div>' +
              '<div class="field-group">' +
                '<label class="label" for="sync-middle-name">اسم المدرسة المتوسطة</label>' +
                '<input type="text" id="sync-middle-name" class="input" maxlength="100" value="' + esc(s.middleSchoolName || '') + '" />' +
              '</div>' +
              '<div class="field-group">' +
                '<label class="label" for="sync-academic-year">العام الدراسي</label>' +
                '<input type="text" id="sync-academic-year" class="input num" maxlength="30" value="' + esc(s.academicYear || '2026 / 2027') + '" />' +
              '</div>' +
              '<button type="button" id="save-offline-settings-btn" class="btn btn-primary">حفظ بيانات المدرسة</button>' +
            '</div>' +
          '</div>';

        document.getElementById('sync-tab-export-btn').onclick = exportSyncJson;
        document.getElementById('import-json-file').onchange = function (e) {
          var file = e.target.files && e.target.files[0];
          if (!file) return;
          var reader = new FileReader();
          reader.onload = function () {
            try {
              var parsed = JSON.parse(String(reader.result || ''));
              if (!parsed || !Array.isArray(parsed.classes) || !parsed.settings) {
                showToast('صيغة الملف غير صالحة.');
                return;
              }
              delete parsed.staffAccounts;
              state.data = normalizeSchoolData(parsed);
              state.selectedClassId = state.data.classes[0] ? state.data.classes[0].id : '';
              state.selectedStudentId = '';
              state.expandedClassId = null;
              state.detailSection = null;
              persistState();
              showToast('تم تحميل البيانات بنجاح داخل نسخة الكمبيوتر.');
              renderAll();
            } catch (err) {
              showToast('تعذر قراءة ملف JSON.');
            }
          };
          reader.readAsText(file, 'utf-8');
        };

        document.getElementById('save-offline-settings-btn').onclick = function () {
          var scName = (document.getElementById('sync-school-name').value || '').trim().slice(0, 100);
          var midName = (document.getElementById('sync-middle-name').value || '').trim().slice(0, 100);
          var year = (document.getElementById('sync-academic-year').value || '').trim().slice(0, 30);
          if (!scName || !year) {
            showToast('اسم المدرسة والعام الدراسي مطلوبان.');
            return;
          }
          state.data.settings.schoolName = scName;
          if (midName) state.data.settings.middleSchoolName = midName;
          state.data.settings.academicYear = year;
          persistState();
          showToast('تم حفظ بيانات المدرسة.');
          renderAll();
        };
      }

      function formatOfflineApprovalDate() {
        var d = new Date();
        var day = String(d.getDate()).padStart(2, '0');
        var month = String(d.getMonth() + 1).padStart(2, '0');
        var year = d.getFullYear();
        return day + ' / ' + month + ' / ' + year + 'م';
      }

      function buildCertificatePageHtml(item, cls, header, termLabel) {
        var totalPass = item.rows.reduce(function (acc, r) { return acc + r.passMark; }, 0);
        var approvalDateText = formatOfflineApprovalDate();
        var guideLine = state.operator && state.operator.displayName ? state.operator.displayName : '........................';

        var page1 =
          '<div class="print-page" style="border:2.5px solid #1e293b;padding:10px 14px;min-height:270mm;box-sizing:border-box;background:#ffffff;display:flex;flex-direction:column;justify-content:space-between;">' +
            '<div>' +
              '<div style="display:grid;grid-template-columns:94px 1fr 94px;align-items:center;gap:12px;padding-bottom:8px;margin-bottom:8px;direction:rtl;">' +
                '<div style="display:flex;justify-content:center;">' + logoHtml(90, 90) + '</div>' +
                '<div style="text-align:center;font-weight:700;line-height:1.45;">' +
                  '<div style="font-size:13px;">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>' +
                  '<div style="font-size:12px;color:#1e293b;margin-top:2px;">﴿ وقل رب زدني علماً ﴾</div>' +
                  '<div style="font-size:11px;margin-top:2px;">' + esc(header.ministryLine) + '</div>' +
                  '<div style="font-size:11px;">' + esc(header.localityLine) + '</div>' +
                  '<div style="font-size:11px;">' + esc(header.officeLine) + '</div>' +
                  '<div style="font-size:16px;color:#0f172a;text-decoration:underline;text-underline-offset:4px;margin-top:3px;">' + esc(header.schoolName) + '</div>' +
                  '<div style="font-size:13px;margin-top:3px;">نتيجة ' + esc(termLabel) + ' — العام الدراسي <span class="num">' + esc(header.academicYear) + '</span></div>' +
                '</div>' +
                '<div style="display:flex;justify-content:center;">' + logoHtml(90, 90) + '</div>' +
              '</div>' +

              '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;padding:6px 10px;margin-bottom:10px;font-size:13px;font-weight:700;border-top:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;background:#f8fafc;direction:rtl;">' +
                '<div>الاسم : <span style="color:#173f7b;font-size:14px;margin-right:4px;">' + esc(item.student.name) + '</span></div>' +
                '<div>الصف : <span style="color:#173f7b;margin-right:4px;">' + esc(cls.name) + '</span></div>' +
              '</div>' +

              '<div style="display:grid;grid-template-columns:1fr 205px;gap:12px;align-items:stretch;position:relative;direction:rtl;">' +
                '<div style="position:relative;display:flex;flex-direction:column;justify-content:space-between;">' +
                  '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0.09;z-index:0;">' +
                    logoHtml(230, 230) +
                  '</div>' +
                  '<div style="position:relative;z-index:1;">' +
                    '<table style="width:100%;border-collapse:collapse;text-align:center;font-size:12px;border:2px solid #0f172a;">' +
                      '<thead><tr style="background:#e2e8f0;color:#0f172a;">' +
                        '<th style="border:1px solid #1e293b;padding:5px 8px;font-weight:700;">المادة</th>' +
                        '<th style="border:1px solid #1e293b;padding:5px 8px;font-weight:700;">الدرجة القصوى</th>' +
                        '<th style="border:1px solid #1e293b;padding:5px 8px;font-weight:700;">درجة النجاح</th>' +
                        '<th style="border:1px solid #1e293b;padding:5px 8px;font-weight:700;">درجة الطالب</th>' +
                      '</tr></thead><tbody>' +
                      item.rows.map(function (r) {
                        return '<tr>' +
                          '<td style="border:1px solid #1e293b;padding:5px 8px;font-weight:700;text-align:right;">' + esc(r.subjectName) + '</td>' +
                          '<td class="num" style="border:1px solid #1e293b;padding:5px 8px;">' + r.max + '</td>' +
                          '<td class="num" style="border:1px solid #1e293b;padding:5px 8px;">' + r.passMark + '</td>' +
                          '<td class="num" style="border:1px solid #1e293b;padding:5px 8px;font-weight:700;">' + (r.score !== null ? r.score : '—') + '</td>' +
                        '</tr>';
                      }).join('') +
                    '</tbody></table>' +

                    '<table style="width:100%;border-collapse:collapse;text-align:center;font-size:12px;border:2px solid #0f172a;margin-top:10px;">' +
                      '<tbody><tr style="font-weight:700;">' +
                        '<th style="border:1px solid #1e293b;padding:5px 8px;background:#e2e8f0;color:#0f172a;width:38%;">المجموع</th>' +
                        '<td class="num" style="border:1px solid #1e293b;padding:5px 8px;width:20%;">' + item.max + '</td>' +
                        '<td class="num" style="border:1px solid #1e293b;padding:5px 8px;width:20%;">' + totalPass + '</td>' +
                        '<td class="num" style="border:1px solid #1e293b;padding:5px 8px;width:22%;">' + item.sum + '</td>' +
                      '</tr></tbody>' +
                    '</table>' +
                  '</div>' +
                '</div>' +

                '<div style="display:flex;flex-direction:column;gap:10px;position:relative;z-index:1;">' +
                  '<div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:7px;font-size:11px;font-weight:700;">' +
                    '<div style="display:flex;justify-content:space-between;background:#e2e8f0;border:1px solid #94a3b8;border-radius:6px;padding:5px 8px;"><span>الترتيب :</span><span class="num" style="color:#173f7b;">' + (item.rank !== null ? item.rank : '—') + '</span></div>' +
                    '<div style="display:flex;justify-content:space-between;background:#e2e8f0;border:1px solid #94a3b8;border-radius:6px;padding:5px 8px;"><span>النسبة :</span><span class="num" style="color:#173f7b;">' + (item.complete ? item.ratio.toFixed(1) + '%' : '—') + '</span></div>' +
                    '<div style="display:flex;justify-content:space-between;background:#e2e8f0;border:1px solid #94a3b8;border-radius:6px;padding:5px 8px;"><span>التقدير :</span><span>' + esc(item.gradeLabel) + '</span></div>' +
                    '<div style="display:flex;justify-content:space-between;background:#e2e8f0;border:1px solid #94a3b8;border-radius:6px;padding:5px 8px;"><span>النتيجة :</span><span>' + esc(item.statusLabel) + '</span></div>' +
                  '</div>' +

                  '<div style="flex:1;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;padding:10px;display:flex;flex-direction:column;">' +
                    '<div style="text-align:center;font-size:12px;font-weight:700;margin-bottom:8px;">الملاحظات</div>' +
                    (item.notes
                      ? '<div style="font-size:11px;line-height:1.6;color:#0f172a;white-space:pre-wrap;">' + esc(item.notes) + '</div>'
                      : '<div style="display:flex;flex-direction:column;gap:14px;margin-top:4px;"><div style="border-bottom:1px dotted #64748b;height:12px;"></div><div style="border-bottom:1px dotted #64748b;height:12px;"></div><div style="border-bottom:1px dotted #64748b;height:12px;"></div><div style="border-bottom:1px dotted #64748b;height:12px;"></div><div style="border-bottom:1px dotted #64748b;height:12px;"></div><div style="border-bottom:1px dotted #64748b;height:12px;"></div></div>') +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div style="display:flex;align-items:center;justify-content:space-between;gap:20px;padding-top:12px;margin-top:14px;border-top:1px solid #cbd5e1;font-size:12px;font-weight:700;direction:rtl;">' +
              '<div style="display:flex;align-items:center;gap:6px;">' +
                '<span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#173f7b;color:#fff;font-size:11px;">✎</span>' +
                '<span>مرشد الصف : ' + esc(guideLine) + '</span>' +
              '</div>' +
              '<div style="display:flex;align-items:center;gap:6px;">' +
                '<span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#173f7b;color:#fff;font-size:11px;">✓</span>' +
                '<span>المدير : ........................</span>' +
              '</div>' +
            '</div>' +
          '</div>';

        var page2 =
          '<div class="print-page" style="border:2.5px solid #1e293b;padding:14px 18px;min-height:270mm;box-sizing:border-box;background:#ffffff;display:flex;flex-direction:column;justify-content:space-between;position:relative;direction:rtl;">' +
            '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0.08;z-index:0;">' +
              logoHtml(340, 340) +
            '</div>' +
            '<div style="position:relative;z-index:1;text-align:center;font-weight:700;line-height:1.6;">' +
              '<div style="font-size:13px;">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>' +
              '<div style="font-size:12px;">' + esc(header.ministryLine) + '</div>' +
              '<div style="font-size:12px;">' + esc(header.localityLine) + '</div>' +
              '<div style="font-size:12px;">' + esc(header.officeLine) + '</div>' +
              '<div style="font-size:17px;color:#0f172a;text-decoration:underline;text-underline-offset:4px;margin-top:3px;">' + esc(header.schoolName) + '</div>' +
            '</div>' +

            '<div style="position:relative;z-index:1;text-align:right;margin:16px 0;line-height:2;">' +
              '<h2 style="margin:0 0 14px 0;font-size:18px;font-weight:700;text-decoration:underline;text-underline-offset:4px;color:#0f172a;">إرشادات عامة :-</h2>' +
              '<div style="margin-bottom:16px;font-size:14px;">' +
                '<div style="font-weight:700;font-size:15px;color:#173f7b;margin-bottom:6px;">السيد ولي الأمر :</div>' +
                '<div style="padding-right:12px;">* حضوركم للمدرسة يشرفنا وتعاونكم معنا زادنا لتحقيق خططنا وبرامجنا.</div>' +
                '<div style="padding-right:12px;">* تربية وتعليم الأبناء مشروع استثماري مستقبلي.</div>' +
              '</div>' +
              '<div style="font-size:14px;">' +
                '<div style="font-weight:700;font-size:15px;color:#173f7b;margin-bottom:6px;">أيها التلميذ :</div>' +
                '<ul style="margin:0;padding-right:24px;line-height:2.1;">' +
                  '<li>حافظ على أداء الصلوات في مواعيدها.</li>' +
                  '<li>احترم معلميك وتعاون معهم لمصلحتك ومصلحة أسرتك والمجتمع والوطن.</li>' +
                  '<li>اظهر بالمظهر المشرف وتحلى بالسلوك القويم داخل وخارج المدرسة.</li>' +
                  '<li>ساعد أسرتك في ما تطلبه من أعمال.</li>' +
                  '<li>اجتهد في استذكار دروسك اليومية لتحقيق النجاح والتفوق.</li>' +
                '</ul>' +
              '</div>' +
            '</div>' +

            '<div style="position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:10px 0;">' +
              '<div style="margin-bottom:8px;">' + logoHtml(100, 100) + '</div>' +
              '<div style="font-size:13px;font-weight:700;color:#0f172a;">تاريخ اعتماد النتيجة : <span class="num">' + esc(approvalDateText) + '</span></div>' +
            '</div>' +
          '</div>';

        return page1 + page2;
      }

      function printTarget(target) {
        var cls = getActiveClass();
        if (!cls) return;
        var summary = computeClassSummary(cls, state.term);
        var header = resolveHeader(cls);
        var termLabel = state.term === 'first' ? 'الفترة الأولى' : 'الفترة الأخيرة';
        var printRoot = document.getElementById('print-root');

        if (target.type === 'student') {
          var item = summary.results.find(function (r) { return r.student.id === target.studentId; });
          if (!item) return;
          printRoot.innerHTML = buildCertificatePageHtml(item, cls, header, termLabel);
        } else if (target.type === 'all-students') {
          var ranked = summary.results.slice().sort(function (a, b) {
            if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
            if (a.rank !== null) return -1;
            if (b.rank !== null) return 1;
            return a.listIndex - b.listIndex;
          }).filter(function (r) { return r.rows.some(function (row) { return row.score !== null; }); });
          if (ranked.length === 0) {
            showToast('لا توجد درجات مرصودة للطباعة.');
            return;
          }
          printRoot.innerHTML = ranked.map(function (r) { return buildCertificatePageHtml(r, cls, header, termLabel); }).join('');
        } else {
          var subjects = (cls.subjects || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
          var rankedList = summary.results.slice().sort(function (a, b) {
            if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
            if (a.rank !== null) return -1;
            if (b.rank !== null) return 1;
            return a.listIndex - b.listIndex;
          });
          printRoot.innerHTML =
            '<div class="print-page">' +
              '<div style="text-align:center;line-height:1.6;border-bottom:2px solid #1e293b;padding-bottom:10px;margin-bottom:10px;">' +
                '<div style="font-size:14px;font-weight:700;">بسم الله الرحمن الرحيم</div>' +
                '<div style="font-size:12px;">' + esc(header.ministryLine) + '</div>' +
                '<div style="font-size:12px;">' + esc(header.localityLine) + ' — ' + esc(header.officeLine) + '</div>' +
                '<h2 style="margin:4px 0;font-size:18px;">' + esc(header.schoolName) + '</h2>' +
                '<div style="font-size:14px;font-weight:700;">كشف نتائج ' + esc(termLabel) + '</div>' +
              '</div>' +
              '<div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:10px;">' +
                '<span>الصف: ' + esc(cls.name) + '</span>' +
                '<span>العام الدراسي: ' + esc(header.academicYear) + '</span>' +
                '<span>عدد الطلاب: ' + summary.totalStudents + '</span>' +
              '</div>' +
              '<table style="width:100%;border-collapse:collapse;text-align:center;font-size:11px;margin-bottom:16px;">' +
                '<thead><tr style="background:#f1f5f9;color:#173f7b;">' +
                  '<th style="border:1px solid #94a3b8;padding:5px;">الترتيب</th>' +
                  '<th style="border:1px solid #94a3b8;padding:5px;text-align:right;">اسم الطالب</th>' +
                  subjects.map(function (s) { return '<th style="border:1px solid #94a3b8;padding:5px;">' + esc(s.name) + '</th>'; }).join('') +
                  '<th style="border:1px solid #94a3b8;padding:5px;">المجموع</th>' +
                  '<th style="border:1px solid #94a3b8;padding:5px;">النسبة</th>' +
                  '<th style="border:1px solid #94a3b8;padding:5px;">التقدير</th>' +
                  '<th style="border:1px solid #94a3b8;padding:5px;">النتيجة</th>' +
                '</tr></thead><tbody>' +
                rankedList.map(function (r) {
                  return '<tr>' +
                    '<td class="num" style="border:1px solid #cbd5e1;padding:5px;">' + (r.rank !== null ? r.rank : '—') + '</td>' +
                    '<td style="border:1px solid #cbd5e1;padding:5px;text-align:right;font-weight:600;">' + esc(r.student.name) + '</td>' +
                    r.rows.map(function (row) { return '<td class="num" style="border:1px solid #cbd5e1;padding:5px;">' + (row.score !== null ? row.score : '—') + '</td>'; }).join('') +
                    '<td class="num" style="border:1px solid #cbd5e1;padding:5px;">' + r.sum + '/' + r.max + '</td>' +
                    '<td class="num" style="border:1px solid #cbd5e1;padding:5px;">' + (r.complete ? r.ratio.toFixed(1) + '%' : 'غير مكتمل') + '</td>' +
                    '<td style="border:1px solid #cbd5e1;padding:5px;">' + esc(r.gradeLabel) + '</td>' +
                    '<td style="border:1px solid #cbd5e1;padding:5px;">' + esc(r.statusLabel) + '</td>' +
                  '</tr>';
                }).join('') +
              '</tbody></table>' +
              '<div style="display:flex;justify-content:space-between;font-size:12px;margin-top:26px;">' +
                '<span>توقيع مرشد الصف: ........................</span>' +
                '<span>اعتماد مدير المدرسة: ........................</span>' +
              '</div>' +
            '</div>';
        }

        setTimeout(function () { window.print(); }, 60);
      }

      function exportSyncJson() {
        var exportPayload = {
          version: 4,
          exportedAt: new Date().toISOString(),
          settings: state.data.settings,
          classes: (state.data.classes || []).map(function (c, cIdx) {
            return {
              id: /^[a-zA-Z0-9_-]+$/.test(c.id) ? c.id : makeId('c'),
              name: String(c.name || '').trim().slice(0, 80),
              stage: c.stage === 'middle' ? 'middle' : 'primary',
              order: Number(c.order) || (cIdx + 1),
              subjects: (c.subjects || []).map(function (s, sIdx) {
                return {
                  id: /^[a-zA-Z0-9_-]+$/.test(s.id) ? s.id : makeId('s'),
                  name: String(s.name || '').trim().slice(0, 80),
                  maxFirst: Number(s.maxFirst) || 50,
                  maxLast: Number(s.maxLast) || 50,
                  order: Number(s.order) || (sIdx + 1)
                };
              }),
              students: (c.students || []).map(function (st, stIdx) {
                return {
                  id: /^[a-zA-Z0-9_-]+$/.test(st.id) ? st.id : makeId('st'),
                  name: String(st.name || '').trim().slice(0, 100),
                  order: Number(st.order) || (stIdx + 1)
                };
              }),
              scores: (c.scores || []).filter(function (sc) {
                return sc && (sc.term === 'first' || sc.term === 'last');
              }).map(function (sc) {
                return {
                  studentId: sc.studentId,
                  term: sc.term,
                  values: sc.values || {},
                  notes: String(sc.notes || '').trim().slice(0, 500)
                };
              })
            };
          })
        };

        var dateStamp = new Date().toISOString().slice(0, 10);
        var syncFileName = 'haram_offline_sync_' + dateStamp + '.json';
        var blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = syncFileName;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 60000);

        var syncBanner = document.getElementById('sync-download-banner');
        if (syncBanner) {
          syncBanner.style.display = 'flex';
          syncBanner.innerHTML =
            '<span>تم تجهيز ملف المزامنة للهاتف (<strong class="num">' + esc(syncFileName) + '</strong>). إذا لم يبدأ التنزيل تلقائياً اضغط الرابط المباشر:</span>' +
            '<a href="' + esc(url) + '" download="' + esc(syncFileName) + '" class="btn btn-primary btn-sm" style="text-decoration:none;">تنزيل ملف المزامنة الآن</a>';
        }
        showToast('تم تصدير ملف المزامنة للهاتف بنجاح.');
      }

      function renderAll() {
        if (state.gateOpen || !state.operator) {
          if (appRoot) appRoot.style.display = 'none';
          if (gateRoot) gateRoot.style.display = 'flex';
          renderOperatorGate();
          return;
        }
        if (gateRoot) gateRoot.style.display = 'none';
        if (appRoot) appRoot.style.display = 'flex';

        renderShellChrome();
        document.getElementById('tab-scores').style.display = state.tab === 'scores' ? 'block' : 'none';
        document.getElementById('tab-results').style.display = state.tab === 'results' ? 'block' : 'none';
        document.getElementById('tab-classes').style.display = state.tab === 'classes' ? 'block' : 'none';
        document.getElementById('tab-sync').style.display = state.tab === 'sync' ? 'block' : 'none';

        if (state.tab === 'scores') renderScoresTab();
        else if (state.tab === 'results') renderResultsTab();
        else if (state.tab === 'classes') renderClassesTab();
        else renderSyncTab();
      }

      document.querySelectorAll('[data-tab]').forEach(function (btn) {
        btn.onclick = function () {
          state.tab = btn.getAttribute('data-tab') || 'scores';
          state.mobileMenuOpen = false;
          renderAll();
        };
      });

      document.querySelectorAll('.term-btn').forEach(function (btn) {
        btn.onclick = function () {
          state.term = btn.getAttribute('data-term') === 'last' ? 'last' : 'first';
          renderAll();
        };
      });

      document.getElementById('class-select').onchange = function (e) {
        state.selectedClassId = e.target.value;
        state.selectedStudentId = '';
        state.editingStudentName = false;
        renderAll();
      };

      document.getElementById('mobile-menu-toggle').onclick = function () {
        state.mobileMenuOpen = !state.mobileMenuOpen;
        renderShellChrome();
      };

      document.getElementById('quick-export-sync-btn').onclick = exportSyncJson;
      document.getElementById('header-switch-user-btn').onclick = function () {
        state.gateOpen = true;
        renderAll();
      };

      renderAll();
      if (jsWarn) jsWarn.style.display = 'none';
      } catch (fatalErr) {
        showFatalError(fatalErr && fatalErr.message ? fatalErr.message : String(fatalErr));
      }
    })();
  </script>
</body>
</html>`;
}

export interface OfflineDownloadHandle {
  url: string;
  filename: string;
  revoke: () => void;
}

export function createOfflineDesktopDownload(
  payload: SchoolBackupPayload,
  logoDataUrl = '',
  filename?: string,
  operator?: OfflineOperatorInfo,
): OfflineDownloadHandle {
  const html = buildOfflineDesktopHtml(payload, logoDataUrl, operator);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const finalName = filename || `haram_school_offline_pc_${dateStamp}.html`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const timerId = window.setTimeout(() => URL.revokeObjectURL(url), 120000);
  return {
    url,
    filename: finalName,
    revoke: () => {
      window.clearTimeout(timerId);
      URL.revokeObjectURL(url);
    },
  };
}

export function downloadOfflineDesktopHtml(
  payload: SchoolBackupPayload,
  logoDataUrl = '',
  filename?: string,
  operator?: OfflineOperatorInfo,
): OfflineDownloadHandle {
  const handle = createOfflineDesktopDownload(payload, logoDataUrl, filename, operator);
  const a = document.createElement('a');
  a.href = handle.url;
  a.download = handle.filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return handle;
}
