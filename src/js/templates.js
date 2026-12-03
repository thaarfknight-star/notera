// Offline bilingual lecture-note page templates for Phase 2
import { getLang } from "./i18n.js";

export const PAGE_TEMPLATES = [
  {
    id: "blank",
    icon: "📄",
    name: { en: "Blank Note", fa: "صفحه خالی" },
    desc: { en: "Clean empty page", fa: "یک صفحه ساده و خالی برای شروع سریع" },
    title: { en: "Untitled Note", fa: "جزوه جدید" },
    html: { en: "<p dir=\"ltr\"></p>", fa: "<p dir=\"rtl\"></p>" },
    tags: { en: [], fa: [] },
  },
  {
    id: "cornell",
    icon: "🎓",
    name: { en: "Cornell Lecture Notes", fa: "جزوه کرنل دانشگاهی" },
    desc: { en: "Cues, detailed notes & summary table", fa: "ساختار کلیدواژه، شرح درس و جمع‌بندی" },
    title: { en: "Lecture — Topic Title", fa: "جزوه جلسه — عنوان درس" },
    html: {
      en: "<h2 dir=\"ltr\">Lecture Overview</h2><p dir=\"ltr\"><strong>Course:</strong> ... &nbsp;|&nbsp; <strong>Instructor:</strong> ...</p><table><thead><tr><th>Key Cues &amp; Questions</th><th>Detailed Lecture Notes</th></tr></thead><tbody><tr><td>Core concept 1</td><td>Write definitions, formulas, and examples here...</td></tr><tr><td>Core concept 2</td><td>Key takeaways from class...</td></tr></tbody></table><h3 dir=\"ltr\">Summary</h3><p dir=\"ltr\">Summarize the lecture in 2–3 sentences.</p>",
      fa: "<h2 dir=\"rtl\">مشخصات جلسه</h2><p dir=\"rtl\"><strong>نام درس:</strong> ... &nbsp;|&nbsp; <strong>استاد:</strong> ...</p><table><thead><tr><th>کلیدواژه‌ها و پرسش‌ها</th><th>شرح کامل جزوه</th></tr></thead><tbody><tr><td>مفهوم کلیدی اول</td><td>تعاریف، فرمول‌ها و مثال‌های کلاس را اینجا بنویسید...</td></tr><tr><td>مفهوم کلیدی دوم</td><td>نکات مهم امتحانی...</td></tr></tbody></table><h3 dir=\"rtl\">جمع‌بندی نهایی</h3><p dir=\"rtl\">خلاصه جلسه را در ۲ تا ۳ خط بنویسید.</p>",
    },
    tags: { en: ["lecture", "cornell"], fa: ["جزوه", "دانشگاه"] },
  },
  {
    id: "lab",
    icon: "🧪",
    name: { en: "Lab / Code Experiment", fa: "گزارش آزمایشگاه / کد" },
    desc: { en: "Objective, code block & observations", fa: "هدف آزمایش، بلوک کد و نتایج" },
    title: { en: "Lab Report — Experiment #1", fa: "گزارش آزمایشگاه — آزمایش ۱" },
    html: {
      en: "<h2 dir=\"ltr\">Objective</h2><p dir=\"ltr\">Describe what this experiment verifies.</p><h3 dir=\"ltr\">Implementation</h3><pre dir=\"ltr\"><code>// Paste or write your code snippet here\n</code></pre><h3 dir=\"ltr\">Results &amp; Observations</h3><ul><li dir=\"ltr\">Observation 1</li><li dir=\"ltr\">Observation 2</li></ul>",
      fa: "<h2 dir=\"rtl\">هدف آزمایش</h2><p dir=\"rtl\">شرح کوتاه هدف و فرضیه‌های آزمایش.</p><h3 dir=\"rtl\">کد یا روش اجرا</h3><pre dir=\"ltr\"><code>// کد یا دستورات اجرا شده را اینجا وارد کنید\n</code></pre><h3 dir=\"rtl\">نتایج و مشاهدات</h3><ul><li dir=\"rtl\">نتیجه اول</li><li dir=\"rtl\">نتیجه دوم</li></ul>",
    },
    tags: { en: ["lab"], fa: ["آزمایشگاه"] },
  },
  {
    id: "study-plan",
    icon: "✅",
    name: { en: "Weekly Study Checklist", fa: "چک‌لیست مطالعه هفتگی" },
    desc: { en: "Interactive tasks & exam goals", fa: "چک‌لیست تعاملی دروس و اهداف هفته" },
    title: { en: "Weekly Study Plan", fa: "برنامه مطالعه این هفته" },
    html: {
      en: "<h2 dir=\"ltr\">This Week's Goals</h2><ul class=\"checklist\"><li data-checked=\"false\"><input type=\"checkbox\"> <span>Review lecture slides &amp; notes</span></li><li data-checked=\"false\"><input type=\"checkbox\"> <span>Solve practice problem set</span></li><li data-checked=\"false\"><input type=\"checkbox\"> <span>Summarize key formulas</span></li></ul>",
      fa: "<h2 dir=\"rtl\">اهداف مطالعه این هفته</h2><ul class=\"checklist\"><li data-checked=\"false\"><input type=\"checkbox\"> <span>مرور کامل جزوه‌های هفته</span></li><li data-checked=\"false\"><input type=\"checkbox\"> <span>حل تمرین‌های سری جدید</span></li><li data-checked=\"false\"><input type=\"checkbox\"> <span>خلاصه‌نویسی نکات امتحانی</span></li></ul>",
    },
    tags: { en: ["plan"], fa: ["برنامه‌ریزی"] },
  },
];

export function openTemplateModal(onPick) {
  const lang = getLang();
  const modalRoot = document.getElementById("modalRoot");
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="tplBackdrop">
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${lang === "fa" ? "انتخاب قالب صفحه" : "Choose a Page Template"}</h3>
          <button class="icon-btn" id="btnCloseTpl">&#x2715;</button>
        </div>
        <div class="modal-body">
          <div class="template-grid">
            ${PAGE_TEMPLATES.map(
              (tpl) => `
              <button class="template-card" data-tpl="${tpl.id}">
                <div class="template-icon">${tpl.icon}</div>
                <div class="template-name">${tpl.name[lang]}</div>
                <div class="template-desc">${tpl.desc[lang]}</div>
              </button>`
            ).join("")}
          </div>
        </div>
      </div>
    </div>
  `;
  const close = () => {
    modalRoot.innerHTML = "";
  };
  document.getElementById("btnCloseTpl").addEventListener("click", close);
  document.getElementById("tplBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "tplBackdrop") close();
  });
  modalRoot.querySelectorAll("[data-tpl]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tpl = PAGE_TEMPLATES.find((x) => x.id === btn.dataset.tpl);
      close();
      if (tpl) onPick(tpl, lang);
    });
  });
}
