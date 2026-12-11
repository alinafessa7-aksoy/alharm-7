import {
  DEFAULT_SCHOOL_SETTINGS,
  type SchoolBackupPayload,
  type SchoolSettings,
} from '../types/school';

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

  const seedJson = safeJsonForHtml({
    payload: safePayload,
    logoDataUrl: logoDataUrl.startsWith('data:image/') ? logoDataUrl : '',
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
      --text: #0f172a;
      --muted: #64748b;
      --ok-bg: #ecfdf5;
      --ok-fg: #065f46;
      --err-bg: #fef2f2;
      --err-fg: #991b1b;
      --warn-bg: #fffbeb;
      --warn-fg: #92400e;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Tahoma, "Segoe UI", Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .num { font-variant-numeric: tabular-nums; direction: ltr; display: inline-block; }
    button, input, select, textarea { font-family: inherit; }
    .topbar {
      background: #fff;
      border-bottom: 1px solid var(--border);
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .topbar-inner {
      max-width: 1280px;
      margin: 0 auto;
      padding: 12px 18px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .brand-logo { width: 42px; height: 42px; object-fit: contain; flex-shrink: 0; }
    .brand-title { font-size: 15px; font-weight: 700; color: var(--text); }
    .brand-sub { font-size: 12px; color: var(--muted); }
    .offline-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #a7f3d0;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12px;
      font-weight: 700;
    }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; }
    .tab-btn {
      border: 1px solid var(--border);
      background: #fff;
      color: #334155;
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .tab-btn.active {
      background: var(--navy);
      color: #fff;
      border-color: var(--navy);
    }
    .container {
      max-width: 1280px;
      margin: 0 auto;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 16px;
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
      align-items: flex-end;
      justify-content: space-between;
      gap: 14px;
    }
    .field-group { display: flex; flex-direction: column; gap: 4px; }
    .label { font-size: 12px; font-weight: 700; color: var(--muted); }
    .input, .select, .textarea {
      border: 1px solid #cbd5e1;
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
      padding: 9px 14px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .btn-primary { background: var(--navy); color: #fff; }
    .btn-primary:hover { background: var(--navy-dark); }
    .btn-gold { background: var(--gold); color: #fff; }
    .btn-gold:hover { filter: brightness(0.95); }
    .btn-outline { background: #fff; border-color: #cbd5e1; color: #1e293b; }
    .btn-outline:hover { background: #f8fafc; }
    .btn-danger { background: #fff; border-color: #fecaca; color: #b91c1c; }
    .btn-danger:hover { background: #fef2f2; }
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
    }
    .term-btn.active {
      background: #fff;
      color: var(--text);
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
    }
    .grid-scores {
      display: grid;
      grid-template-columns: 310px 1fr;
      gap: 16px;
      align-items: start;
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
    .banner {
      padding: 10px 14px;
      border-radius: 10px;
      font-size: 13px;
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
      z-index: 50;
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
      body { background: #fff !important; }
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

  <div class="no-print" id="app-root" style="display:none;">
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand">
          <span id="header-logo-wrap"></span>
          <div>
            <div class="brand-title" id="header-school-name">نظام نتائج مدرسة الحرم المكي</div>
            <div class="brand-sub" id="header-year-label">نسخة العمل على الكمبيوتر بدون إنترنت</div>
          </div>
          <span class="offline-pill">● يعمل بدون إنترنت — حفظ تلقائي محلي</span>
        </div>

        <nav class="tabs">
          <button type="button" class="tab-btn active" data-tab="scores">إدخال الدرجات والطلاب</button>
          <button type="button" class="tab-btn" data-tab="results">النتائج والطباعة</button>
          <button type="button" class="tab-btn" data-tab="sync">الصفوف والمزامنة للهاتف</button>
        </nav>
      </div>
    </header>

    <main class="container">
      <div id="draft-banner" class="banner banner-info" style="display:none;"></div>
      <div id="sync-download-banner" class="banner banner-ok" style="display:none;"></div>

      <section class="card toolbar">
        <div style="display:flex; flex-wrap:wrap; gap:14px; align-items:flex-end;">
          <div class="field-group">
            <label class="label" for="class-select">الصف الدراسي</label>
            <select id="class-select" class="select" style="min-width:220px;"></select>
          </div>
          <div class="field-group">
            <span class="label">الفترة الدراسية</span>
            <div class="term-switch">
              <button type="button" class="term-btn active" data-term="first">الفترة الأولى</button>
              <button type="button" class="term-btn" data-term="last">الفترة الأخيرة</button>
            </div>
          </div>
        </div>

        <div class="row-actions">
          <button type="button" id="quick-export-sync-btn" class="btn btn-gold">
            تصدير ملف المزامنة للهاتف (.json)
          </button>
        </div>
      </section>

      <section id="tab-scores"></section>
      <section id="tab-results" style="display:none;"></section>
      <section id="tab-sync" style="display:none;"></section>
    </main>
  </div>

  <section id="print-root" class="print-only"></section>
  <div id="toast" class="toast"></div>

  <script type="application/json" id="seed-data">${seedJson}</script>
  <script>
    (function () {
      var jsWarn = document.getElementById('js-warning');
      var appRoot = document.getElementById('app-root');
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
      var seedEl = document.getElementById('seed-data');
      var seedRaw = seedEl ? (seedEl.textContent || seedEl.innerHTML || '{}') : '{}';
      var seedParsed = JSON.parse(seedRaw);
      var seedPayload = normalizeSchoolData(seedParsed.payload || {});
      var logoDataUrl = typeof seedParsed.logoDataUrl === 'string' && seedParsed.logoDataUrl.indexOf('data:image/') === 0
        ? seedParsed.logoDataUrl
        : '';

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

      function makeId(prefix) {
        return (prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)).replace(/[^a-zA-Z0-9_-]/g, '');
      }

      function clone(obj) {
        return JSON.parse(JSON.stringify(obj));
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
      var state = {
        data: loaded.data,
        fromLocal: loaded.fromLocal,
        dirty: loaded.dirty,
        newerSeedAvailable: loaded.newerSeedAvailable,
        savedAt: loaded.savedAt,
        tab: 'scores',
        term: 'first',
        selectedClassId: loaded.data.classes[0] ? loaded.data.classes[0].id : '',
        selectedStudentId: '',
        searchQuery: '',
        editingStudentName: false,
        confirmResetOpen: false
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
        var students = (cls.students || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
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

      function renderHeader() {
        var cls = getActiveClass();
        var header = resolveHeader(cls);
        document.getElementById('header-logo-wrap').innerHTML = logoHtml(42, 42);
        document.getElementById('header-school-name').textContent = header.schoolName;
        document.getElementById('header-year-label').textContent = 'العام الدراسي ' + header.academicYear + ' — نسخة الكمبيوتر بدون إنترنت';

        var banner = document.getElementById('draft-banner');
        if (state.fromLocal) {
          banner.style.display = 'flex';
          banner.className = state.newerSeedAvailable ? 'banner banner-warn' : 'banner banner-info';
          banner.innerHTML =
            '<span>' +
            (state.newerSeedAvailable
              ? 'يوجد نسخة مدرسية أحدث مدمجة في هذا الملف، بينما توجد تعديلات محلية محفوظة مسبقاً على هذا الكمبيوتر. '
              : 'تعمل الآن على البيانات المحفوظة محلياً على هذا الكمبيوتر') +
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
            askBtn.onclick = function () { state.confirmResetOpen = true; renderHeader(); };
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
              showToast('تم تحميل البيانات المدمجة بنجاح.');
              renderAll();
            };
          }
          var noBtn = document.getElementById('confirm-reset-no');
          if (noBtn) {
            noBtn.onclick = function () { state.confirmResetOpen = false; renderHeader(); };
          }
        } else {
          banner.style.display = 'none';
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

        document.querySelectorAll('.term-btn').forEach(function (btn) {
          btn.classList.toggle('active', btn.getAttribute('data-term') === state.term);
        });
        document.querySelectorAll('.tab-btn').forEach(function (btn) {
          btn.classList.toggle('active', btn.getAttribute('data-tab') === state.tab);
        });
      }

      function renderScoresTab() {
        var container = document.getElementById('tab-scores');
        var cls = getActiveClass();
        if (!cls) {
          container.innerHTML = '<div class="card">لا توجد صفوف مسجلة حالياً. انتقل إلى تبويب «الصفوف والمزامنة للهاتف» لإضافة صف ومواد.</div>';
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
          ? '<div style="padding:18px;text-align:center;color:#64748b;font-size:13px;">لا يوجد طلاب مطابقون. أضف طالباً جديداً من الحقل أعلاه.</div>'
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
                ? '<div class="banner banner-warn">لا توجد مواد مضافة لهذا الصف. أضف المواد من تبويب «الصفوف والمزامنة للهاتف».</div>'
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
                '<label class="label" for="new-student-name">إضافة طالب جديد لهذا الصف</label>' +
                '<div class="row-actions">' +
                  '<input type="text" id="new-student-name" class="input" maxlength="100" placeholder="اسم الطالب الرباعي..." style="flex:1;min-width:150px;" />' +
                  '<button type="button" id="add-student-btn" class="btn btn-primary btn-sm">+ إضافة</button>' +
                '</div>' +
              '</div>' +
              '<div class="field-group">' +
                '<label class="label" for="student-search">بحث سريع بالاسم (<span class="num">' + summary.totalStudents + '</span> طالب)</label>' +
                '<input type="text" id="student-search" class="input" value="' + esc(state.searchQuery) + '" placeholder="ابحث عن طالب..." />' +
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

        document.getElementById('add-student-btn').onclick = function () {
          var inp = document.getElementById('new-student-name');
          var name = (inp.value || '').trim().slice(0, 100);
          if (!name) {
            showToast('اكتب اسم الطالب أولاً.');
            return;
          }
          if (!Array.isArray(cls.students)) cls.students = [];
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
                inp.style.borderColor = '#cbd5e1';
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
                inp.style.borderColor = '#cbd5e1';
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
              renderScoresTab();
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

      function renderSyncTab() {
        var container = document.getElementById('tab-sync');
        var cls = getActiveClass();
        var totalStudents = (state.data.classes || []).reduce(function (n, c) { return n + (c.students || []).length; }, 0);
        var totalScores = (state.data.classes || []).reduce(function (n, c) { return n + (c.scores || []).length; }, 0);

        var subjectsListHtml = !cls ? '' : (cls.subjects || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).map(function (s) {
          return '<tr>' +
            '<td class="right" style="font-weight:700;">' + esc(s.name) + '</td>' +
            '<td class="num">' + s.maxFirst + '</td>' +
            '<td class="num">' + s.maxLast + '</td>' +
          '</tr>';
        }).join('');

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

            '<div class="card" style="display:flex;flex-direction:column;gap:14px;">' +
              '<h3 style="margin:0;color:var(--navy);font-size:16px;">2. إضافة صف أو مادة (اختياري)</h3>' +
              '<div class="field-group">' +
                '<label class="label">إضافة صف جديد</label>' +
                '<div class="row-actions">' +
                  '<input type="text" id="new-class-name" class="input" maxlength="80" placeholder="اسم الصف..." style="flex:1;min-width:140px;" />' +
                  '<select id="new-class-stage" class="select">' +
                    '<option value="primary">ابتدائي</option>' +
                    '<option value="middle">متوسط</option>' +
                  '</select>' +
                  '<button type="button" id="add-class-btn" class="btn btn-primary btn-sm">إضافة صف</button>' +
                '</div>' +
              '</div>' +
              (cls ? (
                '<div class="field-group" style="border-top:1px solid var(--border);padding-top:12px;">' +
                  '<label class="label">إضافة مادة لصف: ' + esc(cls.name) + '</label>' +
                  '<div class="row-actions">' +
                    '<input type="text" id="new-subj-name" class="input" maxlength="80" placeholder="اسم المادة..." style="flex:1;min-width:130px;" />' +
                    '<input type="number" id="new-subj-max1" class="input num" value="50" min="1" max="1000" title="الدرجة الكاملة للفترة الأولى" style="width:76px;" />' +
                    '<input type="number" id="new-subj-max2" class="input num" value="50" min="1" max="1000" title="الدرجة الكاملة للفترة الأخيرة" style="width:76px;" />' +
                    '<button type="button" id="add-subj-btn" class="btn btn-primary btn-sm">إضافة مادة</button>' +
                  '</div>' +
                  '<div class="table-wrap" style="margin-top:8px;"><table><thead><tr><th class="right">المادة</th><th>كاملة أولى</th><th>كاملة أخيرة</th></tr></thead><tbody>' + subjectsListHtml + '</tbody></table></div>' +
                '</div>'
              ) : '') +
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
              state.data = parsed;
              state.selectedClassId = parsed.classes[0] ? parsed.classes[0].id : '';
              state.selectedStudentId = '';
              persistState();
              showToast('تم تحميل البيانات بنجاح داخل نسخة الكمبيوتر.');
              renderAll();
            } catch (err) {
              showToast('تعذر قراءة ملف JSON.');
            }
          };
          reader.readAsText(file, 'utf-8');
        };

        document.getElementById('add-class-btn').onclick = function () {
          var name = (document.getElementById('new-class-name').value || '').trim().slice(0, 80);
          var stage = document.getElementById('new-class-stage').value === 'middle' ? 'middle' : 'primary';
          if (!name) { showToast('اكتب اسم الصف أولاً.'); return; }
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
          persistState();
          showToast('تمت إضافة الصف: ' + name);
          renderAll();
        };

        var addSubjBtn = document.getElementById('add-subj-btn');
        if (addSubjBtn && cls) {
          addSubjBtn.onclick = function () {
            var sName = (document.getElementById('new-subj-name').value || '').trim().slice(0, 80);
            var m1 = Number(document.getElementById('new-subj-max1').value);
            var m2 = Number(document.getElementById('new-subj-max2').value);
            if (!sName || !isFinite(m1) || m1 <= 0 || m1 > 1000 || !isFinite(m2) || m2 <= 0 || m2 > 1000) {
              showToast('أدخل اسم المادة والدرجات الكاملة بين 1 و 1000.');
              return;
            }
            var maxOrder = (cls.subjects || []).reduce(function (m, s) { return Math.max(m, Number(s.order) || 0); }, 0);
            cls.subjects.push({ id: makeId('s'), name: sName, maxFirst: m1, maxLast: m2, order: maxOrder + 1 });
            persistState();
            showToast('تمت إضافة المادة: ' + sName);
            renderAll();
          };
        }
      }

      function buildCertificatePageHtml(item, cls, header, termLabel) {
        var totalPass = item.rows.reduce(function (acc, r) { return acc + r.passMark; }, 0);
        return '<div class="print-page">' +
          '<div style="display:grid;grid-template-columns:148px 1fr;align-items:center;gap:14px;padding-bottom:10px;margin-bottom:10px;border-bottom:4px double #b38b24;direction:ltr;">' +
            '<div>' + logoHtml(140, 140) + '</div>' +
            '<div style="text-align:center;font-weight:700;line-height:1.6;direction:rtl;">' +
              '<div style="font-size:14px;">بسم الله الرحمن الرحيم</div>' +
              '<div style="font-size:12px;">' + esc(header.ministryLine) + '</div>' +
              '<div style="font-size:12px;">' + esc(header.localityLine) + '</div>' +
              '<div style="font-size:12px;">' + esc(header.officeLine) + '</div>' +
              '<div style="font-size:18px;color:#173f7b;margin-top:2px;">' + esc(header.schoolName) + '</div>' +
              '<div style="font-size:14px;">نتيجة ' + esc(termLabel) + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="text-align:center;font-size:12px;font-weight:600;margin:8px 0;">' +
            'الصف: ' + esc(cls.name) + ' &nbsp;|&nbsp; العام الدراسي: ' + esc(header.academicYear) + ' &nbsp;|&nbsp; ' + esc(termLabel) +
          '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:16px;margin:14px 0;direction:ltr;min-height:108px;">' +
            '<div style="width:108px;height:108px;border-radius:50%;border:4px double #b38b24;background:linear-gradient(145deg,#fffdf6,#f3ead1);color:#173f7b;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;flex-shrink:0;">' +
              '<strong class="num" style="font-size:22px;line-height:1;">' + (item.rank !== null ? item.rank : '—') + '</strong>' +
              '<span style="font-size:11px;font-weight:700;margin-top:3px;">الترتيب</span>' +
              '<span class="num" style="font-size:13px;font-weight:700;color:#8a6816;margin-top:2px;">' + (item.complete ? item.ratio.toFixed(1) + '%' : '—') + '</span>' +
              '<span style="font-size:10px;">النسبة</span>' +
            '</div>' +
            '<div style="flex:1;text-align:right;font-weight:700;font-size:18px;padding:10px 14px;border-bottom:2px solid #b38b24;direction:rtl;">' +
              'اسم الطالب: ' + esc(item.student.name) +
            '</div>' +
          '</div>' +
          '<div style="width:88%;margin:14px auto;padding:6px;border-radius:12px;border:4px double #b38b24;background:#fffdf7;">' +
            '<table style="width:100%;border-collapse:collapse;text-align:center;font-size:13px;border:2px solid #173f7b;">' +
              '<thead><tr style="background:#edf2f8;color:#173f7b;">' +
                '<th style="border:1px solid #c6ad72;padding:7px 10px;">المادة</th>' +
                '<th style="border:1px solid #c6ad72;padding:7px 10px;">الدرجة الكاملة</th>' +
                '<th style="border:1px solid #c6ad72;padding:7px 10px;">درجة النجاح</th>' +
                '<th style="border:1px solid #c6ad72;padding:7px 10px;">درجة الطالب</th>' +
              '</tr></thead><tbody>' +
              item.rows.map(function (r) {
                return '<tr>' +
                  '<td style="border:1px solid #c6ad72;padding:7px 10px;font-weight:600;">' + esc(r.subjectName) + '</td>' +
                  '<td class="num" style="border:1px solid #c6ad72;padding:7px 10px;">' + r.max + '</td>' +
                  '<td class="num" style="border:1px solid #c6ad72;padding:7px 10px;">' + r.passMark + '</td>' +
                  '<td class="num" style="border:1px solid #c6ad72;padding:7px 10px;font-weight:700;">' + (r.score !== null ? r.score : '—') + '</td>' +
                '</tr>';
              }).join('') +
              '<tr style="background:#e7edf7;color:#132f5c;font-weight:700;">' +
                '<th style="border:1px solid #c6ad72;padding:7px 10px;">المجموع</th>' +
                '<th class="num" style="border:1px solid #c6ad72;padding:7px 10px;">' + item.max + '</th>' +
                '<th class="num" style="border:1px solid #c6ad72;padding:7px 10px;">' + totalPass + '</th>' +
                '<th class="num" style="border:1px solid #c6ad72;padding:7px 10px;">' + item.sum + '</th>' +
              '</tr>' +
              '<tr style="background:#fbf8ef;font-weight:700;font-size:12px;">' +
                '<td style="border:1px solid #c6ad72;padding:7px 10px;">التقدير العام</td>' +
                '<td style="border:1px solid #c6ad72;padding:7px 10px;">' + esc(item.gradeLabel) + '</td>' +
                '<td style="border:1px solid #c6ad72;padding:7px 10px;">النتيجة النهائية</td>' +
                '<td style="border:1px solid #c6ad72;padding:7px 10px;">' + esc(item.statusLabel) + '</td>' +
              '</tr>' +
            '</tbody></table>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:22px;align-items:start;direction:ltr;">' +
            '<div style="text-align:right;font-size:12px;direction:rtl;">' +
              '<div style="font-weight:700;margin-bottom:4px;">ملاحظات مرشد الصف:</div>' +
              (item.notes
                ? '<div style="border:1px solid #cbd5e1;border-radius:6px;padding:8px;min-height:58px;line-height:1.6;">' + esc(item.notes) + '</div>'
                : '<div style="height:28px;border-bottom:1px dotted #64748b;"></div><div style="height:28px;border-bottom:1px dotted #64748b;"></div>') +
            '</div>' +
            '<div style="text-align:center;font-size:12px;line-height:2;direction:rtl;">' +
              '<div>توقيع مرشد الصف: ........................</div>' +
              '<div style="margin-top:18px;">توقيع مدير المدرسة: ........................</div>' +
            '</div>' +
          '</div>' +
        '</div>';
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
        renderHeader();
        document.getElementById('tab-scores').style.display = state.tab === 'scores' ? 'block' : 'none';
        document.getElementById('tab-results').style.display = state.tab === 'results' ? 'block' : 'none';
        document.getElementById('tab-sync').style.display = state.tab === 'sync' ? 'block' : 'none';

        if (state.tab === 'scores') renderScoresTab();
        else if (state.tab === 'results') renderResultsTab();
        else renderSyncTab();
      }

      document.querySelectorAll('.tab-btn').forEach(function (btn) {
        btn.onclick = function () {
          state.tab = btn.getAttribute('data-tab') || 'scores';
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

      document.getElementById('quick-export-sync-btn').onclick = exportSyncJson;

      renderAll();
      if (jsWarn) jsWarn.style.display = 'none';
      if (appRoot) appRoot.style.display = 'block';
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
): OfflineDownloadHandle {
  const html = buildOfflineDesktopHtml(payload, logoDataUrl);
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
): OfflineDownloadHandle {
  const handle = createOfflineDesktopDownload(payload, logoDataUrl, filename);
  const a = document.createElement('a');
  a.href = handle.url;
  a.download = handle.filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return handle;
}
