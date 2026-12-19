import { BLOG_ARTICLES, type BlogArticle } from "../src/constants/blogArticles";
import { COMMON_INGREDIENTS } from "../src/constants/babyData";
import {
  getCmsSection,
  mergeBlogArticles,
  parseCmsLines,
  parseCmsParagraphs,
  parseUserGuideSectionBody,
  resolveCmsPage,
  type CmsArticleRecord,
  type CmsPageId,
  type CmsPageOverride,
} from "../src/utils/cmsSeeds";
import { applyCspNonceToHtml } from "./csp";

export const ADSENSE_CLIENT_ID = "ca-pub-5528750606185925";

export type PublicRouteMatch =
  | { kind: "landing"; canonicalPath: "/" }
  | { kind: "about"; canonicalPath: "/about" }
  | { kind: "contact"; canonicalPath: "/contact" }
  | { kind: "privacy"; canonicalPath: "/privacy" }
  | { kind: "terms"; canonicalPath: "/terms" }
  | { kind: "blog"; canonicalPath: "/blog" }
  | { kind: "blog-article"; canonicalPath: string; slug: string }
  | { kind: "user-guide"; canonicalPath: "/user-manual" }
  | { kind: "safety-guide"; canonicalPath: "/safety-guide" }
  | { kind: "food-safety"; canonicalPath: "/safety-guides" };

export function escapeHtml(raw: string): string {
  return String(raw || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function trimTrailingSlashes(raw: string): string {
  let end = raw.length;
  while (end > 0 && raw.charCodeAt(end - 1) === 47) end--;
  return raw.slice(0, end);
}

function normalizePath(rawPath: string): string {
  const pathOnly = String(rawPath || "/").split("?")[0].split("#")[0].trim();
  if (!pathOnly || pathOnly === "/") return "/";
  return trimTrailingSlashes(pathOnly).toLowerCase() || "/";
}

export function matchPublicContentRoute(rawPath: string): PublicRouteMatch | null {
  const p = normalizePath(rawPath);
  if (p === "/" || p === "/landing") {
    return { kind: "landing", canonicalPath: "/" };
  }
  if (p === "/about" || p === "/about-us") {
    return { kind: "about", canonicalPath: "/about" };
  }
  if (p === "/contact") {
    return { kind: "contact", canonicalPath: "/contact" };
  }
  if (p === "/privacy" || p === "/legal") {
    return { kind: "privacy", canonicalPath: "/privacy" };
  }
  if (p === "/terms") {
    return { kind: "terms", canonicalPath: "/terms" };
  }
  if (p === "/blog" || p === "/articles") {
    return { kind: "blog", canonicalPath: "/blog" };
  }
  if (p.startsWith("/blog/") || p.startsWith("/articles/")) {
    const slug = decodeURIComponent(p.split("/")[2] || "").trim();
    if (slug) {
      return { kind: "blog-article", canonicalPath: `/blog/${encodeURIComponent(slug)}`, slug };
    }
  }
  if (p === "/user-manual" || p === "/guide" || p === "/manual") {
    return { kind: "user-guide", canonicalPath: "/user-manual" };
  }
  if (p === "/safety-guide") {
    return { kind: "safety-guide", canonicalPath: "/safety-guide" };
  }
  if (p === "/safety-guides" || p === "/safety" || p === "/food-safety") {
    return { kind: "food-safety", canonicalPath: "/safety-guides" };
  }
  return null;
}

function formatInlineMarkdown(raw: string): string {
  let out = escapeHtml(raw);
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return out;
}

function renderMarkdownToSafeHtml(markdown: string): string {
  const lines = String(markdown || "").split("\n");
  const chunks: string[] = [];
  let inUl = false;
  let inOl = false;
  let inTable = false;
  let tableHeaderDone = false;

  const closeLists = () => {
    if (inUl) {
      chunks.push("</ul>");
      inUl = false;
    }
    if (inOl) {
      chunks.push("</ol>");
      inOl = false;
    }
    if (inTable) {
      chunks.push("</tbody></table>");
      inTable = false;
      tableHeaderDone = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === "---") {
      closeLists();
      continue;
    }
    if (line.startsWith("|") && line.endsWith("|")) {
      const cells = line
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) {
        continue;
      }
      if (!inTable) {
        closeLists();
        chunks.push('<table class="w-full text-left border-collapse my-4 text-sm">');
        inTable = true;
        tableHeaderDone = false;
      }
      if (!tableHeaderDone) {
        chunks.push(
          `<thead><tr>${cells.map((c) => `<th class="border-b p-2 font-bold">${formatInlineMarkdown(c)}</th>`).join("")}</tr></thead><tbody>`
        );
        tableHeaderDone = true;
      } else {
        chunks.push(
          `<tr>${cells.map((c) => `<td class="border-b p-2">${formatInlineMarkdown(c)}</td>`).join("")}</tr>`
        );
      }
      continue;
    }
    if (line.startsWith("### ")) {
      closeLists();
      chunks.push(`<h3 class="text-lg font-bold mt-6 mb-2">${formatInlineMarkdown(line.slice(4))}</h3>`);
      continue;
    }
    if (line.startsWith("## ")) {
      closeLists();
      chunks.push(`<h2 class="text-2xl font-bold mt-8 mb-3">${formatInlineMarkdown(line.slice(3))}</h2>`);
      continue;
    }
    if (/^[-*•]\s+/.test(line)) {
      if (inOl) {
        chunks.push("</ol>");
        inOl = false;
      }
      if (!inUl) {
        if (inTable) {
          chunks.push("</tbody></table>");
          inTable = false;
        }
        chunks.push('<ul class="list-disc pl-6 space-y-1.5 my-3">');
        inUl = true;
      }
      chunks.push(`<li>${formatInlineMarkdown(line.replace(/^[-*•]\s+/, ""))}</li>`);
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      if (inUl) {
        chunks.push("</ul>");
        inUl = false;
      }
      if (!inOl) {
        if (inTable) {
          chunks.push("</tbody></table>");
          inTable = false;
        }
        chunks.push('<ol class="list-decimal pl-6 space-y-1.5 my-3">');
        inOl = true;
      }
      chunks.push(`<li>${formatInlineMarkdown(line.replace(/^\d+\.\s+/, ""))}</li>`);
      continue;
    }
    closeLists();
    chunks.push(`<p class="leading-relaxed my-3">${formatInlineMarkdown(line)}</p>`);
  }

  closeLists();
  return chunks.join("\n");
}

function renderParagraphsHtml(text: string): string {
  return parseCmsParagraphs(text)
    .map((p) => `<p class="leading-relaxed text-slate-700">${escapeHtml(p)}</p>`)
    .join("\n");
}

function renderPublicShell(opts: { activeLabel: string; bodyHtml: string }): string {
  return `
<div data-ssr-page="${escapeHtml(opts.activeLabel)}" class="min-h-screen bg-slate-50 text-slate-900 font-sans">
  <header class="bg-white border-b border-slate-200 px-4 sm:px-8 py-4">
    <div class="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
      <a href="/" class="flex items-center gap-2 font-serif font-black text-lg text-slate-900 no-underline">
        <img src="/assets/aistudio/Untitled_design_20261103_062723_0000_e46b1476.png" alt="Ama Baby Logo" width="40" height="40" />
        <span>Ama Baby</span>
      </a>
      <nav aria-label="Primary Public Navigation" class="flex flex-wrap items-center gap-4 text-sm font-semibold">
        <a href="/" class="text-slate-700 hover:text-indigo-700">Home</a>
        <a href="/blog" class="text-slate-700 hover:text-indigo-700">Blog</a>
        <a href="/user-manual" class="text-slate-700 hover:text-indigo-700">User Manual</a>
        <a href="/safety-guides" class="text-slate-700 hover:text-indigo-700">Food Safety</a>
        <a href="/safety-guide" class="text-slate-700 hover:text-indigo-700">Infant Safety</a>
        <a href="/about" class="text-slate-700 hover:text-indigo-700">About Us</a>
        <a href="/contact" class="text-slate-700 hover:text-indigo-700">Contact</a>
        <a href="/privacy" class="text-slate-700 hover:text-indigo-700">Privacy Policy</a>
      </nav>
    </div>
  </header>
  <main class="max-w-5xl mx-auto px-4 sm:px-8 py-10 space-y-10">
    ${opts.bodyHtml}
  </main>
  <footer class="bg-slate-900 text-slate-300 border-t border-slate-800 py-10 px-6 sm:px-10 mt-12">
    <div class="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 text-xs">
      <div class="space-y-2">
        <h2 class="text-white font-serif font-black text-base">Ama Baby</h2>
        <p class="text-slate-400 leading-relaxed">
          Offline-first, guilt-free baby care tracking, local Tom Brown weaning nutrition, and private family journals.
        </p>
        <p class="text-slate-400">
          c/o St Paul&#39;s Catholic Hospital Road Corridor, Oyigbo, Rivers State, Nigeria
        </p>
      </div>
      <div class="space-y-2">
        <h3 class="text-white font-bold uppercase tracking-wider">Public Guides</h3>
        <ul class="space-y-1.5 list-none p-0 m-0">
          <li><a href="/" class="text-slate-300 hover:text-white">Home</a></li>
          <li><a href="/blog" class="text-slate-300 hover:text-white">Parenting Blog</a></li>
          <li><a href="/user-manual" class="text-slate-300 hover:text-white">User Manual</a></li>
          <li><a href="/safety-guides" class="text-slate-300 hover:text-white">Food &amp; Allergen Safety</a></li>
          <li><a href="/safety-guide" class="text-slate-300 hover:text-white">Infant Safety Hub</a></li>
        </ul>
      </div>
      <div class="space-y-2">
        <h3 class="text-white font-bold uppercase tracking-wider">Company &amp; Policies</h3>
        <ul class="space-y-1.5 list-none p-0 m-0">
          <li><a href="/about" class="text-slate-300 hover:text-white">About Us &amp; Team</a></li>
          <li><a href="/contact" class="text-slate-300 hover:text-white">Contact Us</a></li>
          <li><a href="/privacy" class="text-slate-300 hover:text-white">Privacy Policy (Cookies &amp; Ads)</a></li>
          <li><a href="/terms" class="text-slate-300 hover:text-white">Terms of Service</a></li>
        </ul>
      </div>
      <div class="space-y-2">
        <h3 class="text-white font-bold uppercase tracking-wider">Health Notice</h3>
        <p class="text-slate-400 leading-relaxed">
          Ama Baby educational content supports everyday infant care and does not substitute licensed medical diagnosis or emergency pediatric care.
        </p>
      </div>
    </div>
    <div class="max-w-5xl mx-auto border-t border-slate-800 mt-8 pt-6 text-center text-xs text-slate-400">
      &copy; 2026 Ama Baby Care Initiative &bull; Oyigbo, Rivers State, Nigeria &bull; support@amababy.care
    </div>
  </footer>
</div>`.trim();
}

function renderLandingBody(
  cmsPages: Partial<Record<CmsPageId, CmsPageOverride>>,
  articles: BlogArticle[]
): string {
  const resolved = resolveCmsPage("landing", cmsPages.landing);
  const trustPoints = parseCmsLines(getCmsSection(resolved, "trust-points").body);
  const philMain = getCmsSection(resolved, "philosophy-main");
  const phil1 = getCmsSection(resolved, "philosophy-pillar-1");
  const phil2 = getCmsSection(resolved, "philosophy-pillar-2");
  const philQuote = getCmsSection(resolved, "philosophy-quote");
  const featuresHeader = getCmsSection(resolved, "features-header");
  const features = [
    getCmsSection(resolved, "feature-1"),
    getCmsSection(resolved, "feature-2"),
    getCmsSection(resolved, "feature-3"),
    getCmsSection(resolved, "feature-4"),
  ];
  const presenceHeader = getCmsSection(resolved, "presence-header");
  const presences = [
    getCmsSection(resolved, "presence-1"),
    getCmsSection(resolved, "presence-2"),
    getCmsSection(resolved, "presence-3"),
    getCmsSection(resolved, "presence-4"),
  ];

  return `
<section class="space-y-4">
  <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">${escapeHtml(resolved.badge)}</p>
  <h1 class="text-3xl sm:text-5xl font-serif font-black text-slate-900">${escapeHtml(resolved.heroTitle)}</h1>
  <div class="space-y-3 text-base text-slate-700">${renderParagraphsHtml(resolved.heroSubtitle)}</div>
  <ul class="flex flex-wrap gap-4 list-none p-0 pt-2 text-sm font-semibold text-slate-800">
    ${trustPoints.map((pt) => `<li>&#10003; ${escapeHtml(pt)}</li>`).join("")}
  </ul>
</section>
<section class="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
  <h2 class="text-2xl font-serif font-black">${escapeHtml(philMain.heading)}</h2>
  ${renderParagraphsHtml(philMain.body)}
  <div class="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
    <div><h3 class="font-bold text-lg">${escapeHtml(phil1.heading)}</h3>${renderParagraphsHtml(phil1.body)}</div>
    <div><h3 class="font-bold text-lg">${escapeHtml(phil2.heading)}</h3>${renderParagraphsHtml(phil2.body)}</div>
  </div>
  <blockquote class="italic text-slate-700 border-l-4 border-indigo-600 pl-4">${escapeHtml(philQuote.body)}</blockquote>
</section>
<section class="space-y-4">
  <h2 class="text-2xl font-serif font-black">${escapeHtml(featuresHeader.heading)}</h2>
  <p class="text-slate-600">${escapeHtml(featuresHeader.body)}</p>
  <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
    ${features
      .map(
        (f) =>
          `<article class="bg-white p-6 rounded-2xl border border-slate-200 space-y-2"><h3 class="text-lg font-bold">${escapeHtml(
            f.heading
          )}</h3>${renderParagraphsHtml(f.body)}</article>`
      )
      .join("\n")}
  </div>
</section>
<section class="space-y-4">
  <h2 class="text-2xl font-serif font-black">${escapeHtml(presenceHeader.heading)}</h2>
  <p class="text-slate-600">${escapeHtml(presenceHeader.body)}</p>
  <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
    ${presences
      .map(
        (p) =>
          `<div class="bg-white p-4 rounded-xl border border-slate-200"><h3 class="font-bold text-sm">${escapeHtml(
            p.heading
          )}</h3><p class="text-xs text-slate-600 mt-1">${escapeHtml(p.body)}</p></div>`
      )
      .join("\n")}
  </div>
</section>
<section class="space-y-4">
  <h2 class="text-2xl font-serif font-black">Stories, Science &amp; Real-Life Parenting Reads</h2>
  <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
    ${articles
      .slice(0, 6)
      .map(
        (a) =>
          `<article class="bg-white p-5 rounded-xl border border-slate-200 space-y-2"><p class="text-xs font-bold text-indigo-700">${escapeHtml(
            a.category
          )}</p><h3 class="font-bold text-base"><a href="/blog/${escapeHtml(
            encodeURIComponent(a.slug)
          )}" class="text-slate-900">${escapeHtml(a.title)}</a></h3><p class="text-xs text-slate-600">${escapeHtml(
            a.excerpt
          )}</p></article>`
      )
      .join("\n")}
  </div>
</section>`;
}

function renderAboutBody(cmsPages: Partial<Record<CmsPageId, CmsPageOverride>>): string {
  const resolved = resolveCmsPage("about", cmsPages.about);
  const story = getCmsSection(resolved, "story");
  const pillarsHeader = getCmsSection(resolved, "pillars-header");
  const pillars = [
    getCmsSection(resolved, "pillar-1"),
    getCmsSection(resolved, "pillar-2"),
    getCmsSection(resolved, "pillar-3"),
    getCmsSection(resolved, "pillar-4"),
  ];
  const teamSoftware = getCmsSection(resolved, "team-software");
  const teamClinical = getCmsSection(resolved, "team-clinical");
  const collaborator = getCmsSection(resolved, "collaborator-details");
  const commitmentHeader = getCmsSection(resolved, "commitment-header");
  const commitments = [
    getCmsSection(resolved, "commitment-1"),
    getCmsSection(resolved, "commitment-2"),
    getCmsSection(resolved, "commitment-3"),
    getCmsSection(resolved, "commitment-4"),
  ];

  return `
<section class="space-y-3">
  <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">${escapeHtml(resolved.badge)}</p>
  <h1 class="text-3xl sm:text-4xl font-serif font-black text-slate-900">${escapeHtml(resolved.heroTitle)}</h1>
  <p class="text-base text-slate-700">${escapeHtml(resolved.heroSubtitle)}</p>
</section>
<section class="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
  <h2 class="text-2xl font-serif font-black">${escapeHtml(story.heading)}</h2>
  ${renderParagraphsHtml(story.body)}
</section>
<section class="space-y-4">
  <h2 class="text-2xl font-serif font-black">${escapeHtml(pillarsHeader.heading)}</h2>
  <p class="text-slate-600">${escapeHtml(pillarsHeader.body)}</p>
  <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
    ${pillars
      .map(
        (p) =>
          `<article class="bg-white p-5 rounded-xl border border-slate-200 space-y-2"><h3 class="font-bold text-base">${escapeHtml(
            p.heading
          )}</h3>${renderParagraphsHtml(p.body)}<p class="text-xs font-semibold text-indigo-700">${escapeHtml(
            p.tag || ""
          )}</p></article>`
      )
      .join("\n")}
  </div>
</section>
<section class="grid grid-cols-1 md:grid-cols-2 gap-5">
  <article class="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
    <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">${escapeHtml(teamSoftware.tag || "Software Engineering Team")}</p>
    <h2 class="text-xl font-serif font-black">${escapeHtml(teamSoftware.heading)}</h2>
    ${renderParagraphsHtml(teamSoftware.body)}
  </article>
  <article class="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
    <p class="text-xs font-bold uppercase tracking-wider text-emerald-700">${escapeHtml(teamClinical.tag || "Professional & Clinical Team")}</p>
    <h2 class="text-xl font-serif font-black">${escapeHtml(teamClinical.heading)}</h2>
    ${renderParagraphsHtml(teamClinical.body)}
  </article>
</section>
<section class="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
  <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">${escapeHtml(collaborator.tag || "Clinical Collaborator & Physical Address")}</p>
  <h2 class="text-2xl font-serif font-black">${escapeHtml(collaborator.heading)}</h2>
  ${renderParagraphsHtml(collaborator.body)}
</section>
<section class="bg-slate-900 text-white p-6 rounded-2xl space-y-3">
  <h2 class="text-xl font-serif font-black">${escapeHtml(commitmentHeader.heading)}</h2>
  <p class="text-slate-300 text-sm">${escapeHtml(commitmentHeader.body)}</p>
  <ul class="grid grid-cols-1 sm:grid-cols-2 gap-3 list-none p-0 text-sm">
    ${commitments
      .map((c) => `<li><strong>${escapeHtml(c.heading)}</strong> ${escapeHtml(c.body)}</li>`)
      .join("\n")}
  </ul>
</section>`;
}

function renderContactBody(cmsPages: Partial<Record<CmsPageId, CmsPageOverride>>): string {
  const resolved = resolveCmsPage("contact", cmsPages.contact);
  const channels = getCmsSection(resolved, "channels-overview");
  const email = getCmsSection(resolved, "channel-email");
  const response = getCmsSection(resolved, "channel-response");
  const address = getCmsSection(resolved, "channel-address");
  const privacy = getCmsSection(resolved, "privacy-promise");
  const faqs = [
    getCmsSection(resolved, "faq-1"),
    getCmsSection(resolved, "faq-2"),
    getCmsSection(resolved, "faq-3"),
    getCmsSection(resolved, "faq-4"),
  ];

  return `
<section class="space-y-3">
  <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">${escapeHtml(resolved.badge)}</p>
  <h1 class="text-3xl font-serif font-black text-slate-900">${escapeHtml(resolved.heroTitle)}</h1>
  <p class="text-base text-slate-700">${escapeHtml(resolved.heroSubtitle)}</p>
</section>
<section class="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
  <h2 class="text-xl font-serif font-black">${escapeHtml(channels.heading)}</h2>
  <p class="text-slate-700">${escapeHtml(channels.body)}</p>
  <ul class="space-y-2 text-sm text-slate-800 list-none p-0">
    <li><strong>Support Email:</strong> <a href="mailto:${escapeHtml(email.heading)}">${escapeHtml(email.heading)}</a></li>
    <li><strong>Response Window:</strong> ${escapeHtml(response.heading)} (${escapeHtml(response.body)})</li>
    <li><strong>Physical Address:</strong> ${escapeHtml(address.heading)}</li>
    <li><strong>Clinical Collaborator:</strong> ${escapeHtml(address.body)}</li>
  </ul>
  <p class="text-xs text-slate-600">${escapeHtml(privacy.body)}</p>
</section>
<section class="space-y-3">
  <h2 class="text-2xl font-serif font-black">Frequently Asked Questions</h2>
  ${faqs
    .map(
      (f) =>
        `<article class="bg-white p-5 rounded-xl border border-slate-200 space-y-1"><h3 class="font-bold text-base">${escapeHtml(
          f.heading
        )}</h3><p class="text-sm text-slate-700">${escapeHtml(f.body)}</p></article>`
    )
    .join("\n")}
</section>`;
}

function renderLegalBody(
  cmsPages: Partial<Record<CmsPageId, CmsPageOverride>>,
  mode: "privacy" | "terms"
): string {
  const resolved = resolveCmsPage("legal-terms", cmsPages["legal-terms"]);
  const safePromise = getCmsSection(resolved, "safe-promise");
  const privacySections = [
    getCmsSection(resolved, "privacy-1"),
    getCmsSection(resolved, "privacy-2"),
    getCmsSection(resolved, "privacy-3"),
    getCmsSection(resolved, "privacy-4"),
  ].filter((s) => Boolean(s.heading));
  const termsSections = [
    getCmsSection(resolved, "terms-1"),
    getCmsSection(resolved, "terms-2"),
    getCmsSection(resolved, "terms-3"),
  ].filter((s) => Boolean(s.heading));
  const disclaimerSections = [
    getCmsSection(resolved, "disclaimer-1"),
    getCmsSection(resolved, "disclaimer-features"),
    getCmsSection(resolved, "disclaimer-urgent"),
  ].filter((s) => Boolean(s.heading));
  const complianceSections = [
    getCmsSection(resolved, "compliance-1"),
    getCmsSection(resolved, "compliance-rights"),
    getCmsSection(resolved, "compliance-2"),
    getCmsSection(resolved, "compliance-3"),
  ].filter((s) => Boolean(s.heading));

  const primaryList = mode === "terms" ? termsSections : privacySections;
  const secondaryList = mode === "terms" ? privacySections : termsSections;

  return `
<section class="space-y-3">
  <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">${escapeHtml(resolved.badge)}</p>
  <h1 class="text-3xl font-serif font-black text-slate-900">${escapeHtml(
    mode === "terms" ? "Terms of Service & Caregiver Guidelines" : "Privacy Policy, Cookies & Advertising Disclosures"
  )}</h1>
  <p class="text-base text-slate-700">${escapeHtml(resolved.heroSubtitle)}</p>
  <nav class="flex gap-4 text-sm font-bold pt-2">
    <a href="/privacy" class="text-indigo-700">Privacy Policy</a>
    <a href="/terms" class="text-indigo-700">Terms of Service</a>
  </nav>
</section>
<section class="bg-indigo-50 border border-indigo-200 p-5 rounded-2xl space-y-2">
  <h2 class="font-bold text-base">${escapeHtml(safePromise.heading)}</h2>
  ${renderParagraphsHtml(safePromise.body)}
</section>
<section class="space-y-4">
  ${primaryList
    .map(
      (s) =>
        `<article class="bg-white p-6 rounded-2xl border border-slate-200 space-y-2"><h2 class="text-xl font-serif font-black">${escapeHtml(
          s.heading
        )}</h2>${renderParagraphsHtml(s.body)}</article>`
    )
    .join("\n")}
</section>
<section class="bg-white p-6 rounded-2xl border border-slate-200 space-y-2">
  <h2 class="text-xl font-serif font-black">Google AdSense Advertising &amp; Cookie Opt-Out Links</h2>
  <p class="text-sm text-slate-700">
    Google AdSense serves ads strictly on public content pages and never inside logged-in family workspaces or gated dashboards.
    Third-party vendors including Google use DoubleClick cookies to serve contextual or preference-based ads on public content pages.
    Manage your preferences at
    <a href="https://www.google.com/settings/ads" rel="noopener noreferrer">https://www.google.com/settings/ads</a>
    or opt out of third-party advertising cookies at
    <a href="https://www.aboutads.info/choices/" rel="noopener noreferrer">https://www.aboutads.info/choices/</a>.
  </p>
</section>
<section class="space-y-4">
  ${secondaryList
    .concat(disclaimerSections, complianceSections)
    .map(
      (s) =>
        `<article class="bg-white p-6 rounded-2xl border border-slate-200 space-y-2"><h2 class="text-lg font-bold">${escapeHtml(
          s.heading
        )}</h2>${renderParagraphsHtml(s.body)}</article>`
    )
    .join("\n")}
</section>`;
}

function renderBlogHubBody(articles: BlogArticle[]): string {
  return `
<section class="space-y-3">
  <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">Ama Baby Editorial</p>
  <h1 class="text-3xl sm:text-4xl font-serif font-black text-slate-900">Stories, Science &amp; Real-Life Parenting Articles</h1>
  <p class="text-base text-slate-700">
    Research-backed, practical parenting guides covering infant sleep, Tom Brown local grain weaning, Top-9 allergen observation, and low-pressure care.
  </p>
</section>
<section class="grid grid-cols-1 md:grid-cols-2 gap-6">
  ${articles
    .map(
      (art) => `
<article class="bg-white p-6 rounded-2xl border border-slate-200 space-y-2">
  <p class="text-xs font-bold text-indigo-700">${escapeHtml(art.category)} &bull; ${escapeHtml(art.readTime)}</p>
  <h2 class="text-xl font-serif font-black"><a href="/blog/${escapeHtml(
    encodeURIComponent(art.slug)
  )}" class="text-slate-900">${escapeHtml(art.title)}</a></h2>
  <p class="text-sm text-slate-700">${escapeHtml(art.excerpt)}</p>
</article>`
    )
    .join("\n")}
</section>`;
}

function renderBlogArticleBody(article: BlogArticle): string {
  return `
<article class="bg-white p-6 sm:p-10 rounded-2xl border border-slate-200 space-y-6">
  <header class="space-y-2">
    <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">${escapeHtml(article.category)} &bull; ${escapeHtml(
      article.readTime
    )} &bull; Updated ${escapeHtml(article.updatedDate || article.publishedDate)}</p>
    <h1 class="text-3xl sm:text-4xl font-serif font-black text-slate-900">${escapeHtml(article.title)}</h1>
    <p class="text-base text-slate-700">${escapeHtml(article.excerpt)}</p>
  </header>
  ${
    article.keyTakeaways && article.keyTakeaways.length > 0
      ? `<section class="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-2"><h2 class="text-lg font-bold">Key Takeaways</h2><ul class="list-disc pl-6 space-y-1 text-sm">${article.keyTakeaways
          .map((t) => `<li>${escapeHtml(t)}</li>`)
          .join("\n")}</ul></section>`
      : ""
  }
  <div class="prose max-w-none text-slate-800">
    ${renderMarkdownToSafeHtml(article.content)}
  </div>
  ${
    article.faq && article.faq.length > 0
      ? `<section class="border-t border-slate-200 pt-6 space-y-3"><h2 class="text-xl font-serif font-black">Frequently Asked Questions</h2>${article.faq
          .map(
            (item) =>
              `<div><h3 class="font-bold text-base">${escapeHtml(item.question)}</h3><p class="text-sm text-slate-700">${escapeHtml(
                item.answer
              )}</p></div>`
          )
          .join("\n")}</section>`
      : ""
  }
</article>`;
}

function renderUserGuideBody(cmsPages: Partial<Record<CmsPageId, CmsPageOverride>>): string {
  const resolved = resolveCmsPage("user-guide", cmsPages["user-guide"]);
  const guideKeys = [
    "guide-getting-started",
    "guide-feeding-nutrition",
    "guide-allergens-health",
    "guide-immunization-alerts",
    "guide-village-rbac",
    "guide-private-sandbox",
    "guide-cry-analyzer-guide",
  ];
  return `
<section class="space-y-3">
  <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">${escapeHtml(resolved.badge)}</p>
  <h1 class="text-3xl font-serif font-black text-slate-900">${escapeHtml(resolved.heroTitle)}</h1>
  <p class="text-base text-slate-700">${escapeHtml(resolved.heroSubtitle)}</p>
</section>
${guideKeys
  .map((k) => {
    const sec = getCmsSection(resolved, k);
    const parsed = parseUserGuideSectionBody(sec.body);
    return `
<article class="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
  <h2 class="text-xl font-serif font-black">${escapeHtml(sec.heading)}</h2>
  ${renderParagraphsHtml(parsed.summary)}
  ${
    parsed.steps.length > 0
      ? `<h3 class="font-bold">Step-By-Step Workflow</h3><ul class="list-disc pl-6 space-y-1">${parsed.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("\n")}</ul>`
      : ""
  }
  ${
    parsed.tips.length > 0
      ? `<h3 class="font-bold">Practical Tips</h3><ul class="list-disc pl-6 space-y-1">${parsed.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join("\n")}</ul>`
      : ""
  }
</article>`;
  })
  .join("\n")}`;
}

function renderSafetyGuideBody(cmsPages: Partial<Record<CmsPageId, CmsPageOverride>>): string {
  const resolved = resolveCmsPage("safety-guide", cmsPages["safety-guide"]);
  return `
<section class="space-y-3">
  <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">${escapeHtml(resolved.badge)}</p>
  <h1 class="text-3xl font-serif font-black text-slate-900">${escapeHtml(resolved.heroTitle)}</h1>
  <p class="text-base text-slate-700">${escapeHtml(resolved.heroSubtitle)}</p>
</section>
${resolved.sections
  .filter((s) => s.id !== "header-title" && (s.heading || s.body))
  .map((s) => `<article class="bg-white p-5 rounded-xl border border-slate-200 space-y-2"><h2 class="text-xl font-bold">${escapeHtml(s.heading)}</h2>${renderParagraphsHtml(s.body)}</article>`)
  .join("\n")}
${resolved.footerNotice ? `<p class="text-xs text-slate-600">${escapeHtml(resolved.footerNotice)}</p>` : ""}`;
}

function renderFoodSafetyBody(cmsPages: Partial<Record<CmsPageId, CmsPageOverride>>): string {
  const resolved = resolveCmsPage("food-safety", cmsPages["food-safety"]);
  return `
<section class="space-y-3">
  <p class="text-xs font-bold uppercase tracking-wider text-indigo-700">${escapeHtml(resolved.badge)}</p>
  <h1 class="text-3xl font-serif font-black text-slate-900">${escapeHtml(resolved.heroTitle)}</h1>
  <p class="text-base text-slate-700">${escapeHtml(resolved.heroSubtitle)}</p>
</section>
${resolved.sections
  .map((s) => `<article class="bg-white p-5 rounded-xl border border-slate-200 space-y-2"><h2 class="text-xl font-bold">${escapeHtml(s.heading)}</h2>${renderParagraphsHtml(s.body)}</article>`)
  .join("\n")}
<section class="space-y-4">
  <h2 class="text-2xl font-serif font-black">Ingredient Safety Reference Directory</h2>
  ${COMMON_INGREDIENTS.slice(0, 24)
    .map(
      (ing) =>
        `<div class="bg-white p-4 rounded-xl border border-slate-200 space-y-1"><h3 class="font-bold">${escapeHtml(ing.name)} &mdash; ${escapeHtml(ing.category)}</h3><p class="text-sm text-slate-700">${escapeHtml(ing.warning)}</p><p class="text-xs text-slate-600">6m+: ${escapeHtml(ing.prep6m)} | 12m+: ${escapeHtml(ing.prep12m)}</p></div>`
    )
    .join("\n")}
</section>
${resolved.footerNotice ? `<p class="text-xs text-slate-600">${escapeHtml(resolved.footerNotice)}</p>` : ""}`;
}

function upsertHeadMeta(html: string, opts: {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  ogType: "website" | "article";
  adsenseHead: string;
}): string {
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(opts.title)}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeHtml(opts.description)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${escapeHtml(opts.title)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${escapeHtml(opts.description)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${escapeHtml(opts.ogType)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${escapeHtml(opts.canonicalUrl)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeHtml(opts.title)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeHtml(opts.description)}" />`
  );
  out = out.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${escapeHtml(opts.robots)}" />`
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtml(opts.canonicalUrl)}" />`
  );
  out = out.replace("<!-- __ADSENSE_HEAD__ -->", opts.adsenseHead);
  return out;
}

export function renderPublicOrGatedHtml(params: {
  templateHtml: string;
  reqPath: string;
  origin: string;
  cmsPages?: Partial<Record<CmsPageId, CmsPageOverride>>;
  cmsArticles?: CmsArticleRecord[];
  cspNonce?: string;
}): { html: string; isPublicContentPage: boolean } {
  const { templateHtml, reqPath, origin, cmsPages = {}, cmsArticles = [], cspNonce } = params;
  const route = matchPublicContentRoute(reqPath);
  const cleanOrigin = trimTrailingSlashes(origin);

  if (!route) {
    const cleanPath = normalizePath(reqPath);
    const nonPublicTitleMap: Record<string, string> = {
      "/dashboard": "Family Dashboard | Ama Baby",
      "/home": "Family Care Home | Ama Baby",
      "/admin": "Super Admin Studio | Ama Baby",
      "/admin-studio": "Super Admin Studio | Ama Baby",
      "/monitor": "Care Village Baby Monitor | Ama Baby",
      "/journal": "Daily Baby Care Journal | Ama Baby",
      "/feeding": "Feeding & Hydration Tracker | Ama Baby",
      "/sleep": "Sleep & Comfort Tracker | Ama Baby",
      "/settings": "Family Settings | Ama Baby",
    };
    const gatedTitle = nonPublicTitleMap[cleanPath] || "Ama Baby App Workspace";
    let html = upsertHeadMeta(templateHtml, {
      title: gatedTitle,
      description: "Private family workspace for Ama Baby Care.",
      canonicalUrl: `${cleanOrigin}/`,
      robots: "noindex, nofollow",
      ogType: "website",
      adsenseHead: "",
    });
    if (cspNonce) {
      html = applyCspNonceToHtml(html, cspNonce);
    }
    return { html, isPublicContentPage: false };
  }

  const adsenseHead = [
    `<meta name="google-adsense-account" content="${ADSENSE_CLIENT_ID}" />`,
    `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}" crossorigin="anonymous"></script>`,
  ].join("\n    ");

  const mergedArticles = mergeBlogArticles(BLOG_ARTICLES, cmsArticles);

  let title = "Ama Baby – Guilt-Free Baby Care & Local Weaning App";
  let description =
    "Offline-first baby care app for feeding, sleep patterns, allergy logs, shelf-stable Tom Brown weaning recipes, and family sync.";
  let ogType: "website" | "article" = "website";
  let bodyHtml = "";

  switch (route.kind) {
    case "landing":
      title = "Ama Baby: Baby Care App | Feeding, Tom Brown Weaning & Cry Cues";
      description =
        "Offline-first baby care app for feeding, sleep patterns, allergy logs, shelf-stable Tom Brown weaning recipes, and family sync.";
      bodyHtml = renderLandingBody(cmsPages, mergedArticles);
      break;
    case "about":
      title = "About Ama Baby | Engineering Team, Clinical Collaborator & Mission";
      description =
        "Meet the Ama Baby software engineering and clinical advisory team, operating from Oyigbo, Rivers State, Nigeria with St Paul's Catholic Hospital, Oyigbo.";
      bodyHtml = renderAboutBody(cmsPages);
      break;
    case "contact":
      title = "Contact Us & Help Desk | Ama Baby";
      description =
        "Get in touch with the Ama Baby support desk in Oyigbo, Rivers State, Nigeria (support@amababy.care) or browse our offline parenting FAQs.";
      bodyHtml = renderContactBody(cmsPages);
      break;
    case "privacy":
      title = "Privacy Policy, Cookies & Advertising Disclosures | Ama Baby";
      description =
        "Read the Ama Baby Privacy Policy covering local-first baby care logs, cookies, Google AdSense advertising on public pages only, and opt-out controls.";
      ogType = "article";
      bodyHtml = renderLegalBody(cmsPages, "privacy");
      break;
    case "terms":
      title = "Terms of Service | Ama Baby";
      description =
        "Read the Ama Baby Terms of Service, caregiver role access standards, and operator correspondence details for Oyigbo, Rivers State, Nigeria.";
      ogType = "article";
      bodyHtml = renderLegalBody(cmsPages, "terms");
      break;
    case "blog":
      title = "Stories, Science & Real-Life Parenting Articles | Ama Baby Blog";
      description =
        "Read engaging, research-backed articles on newborn sleep wake windows, kitchen-smart Tom Brown weaning, decoding 2 AM cries, and parenting without guilt.";
      bodyHtml = renderBlogHubBody(mergedArticles);
      break;
    case "blog-article": {
      const matched =
        mergedArticles.find((a) => a.slug === route.slug || a.id === route.slug) || mergedArticles[0];
      title = `${matched.seoTitle} | Ama Baby`;
      description = matched.metaDescription;
      ogType = "article";
      bodyHtml = renderBlogArticleBody(matched);
      break;
    }
    case "user-guide":
      title = "User Manual & Safety Guide | Ama Baby";
      description =
        "Step-by-step instructions on breastfeeding timers, Tom Brown local weaning recipes, allergen tracking, immunization checklists, and offline storage.";
      ogType = "article";
      bodyHtml = renderUserGuideBody(cmsPages);
      break;
    case "safety-guide":
      title = "Infant Safety Hub & Emergency Guide | Ama Baby";
      description =
        "Practical first aid guidelines for infant choking airway support, fever observations, safe sleep, and household babyproofing.";
      bodyHtml = renderSafetyGuideBody(cmsPages);
      break;
    case "food-safety":
      title = "Food & Allergen Safety Guide | Ama Baby";
      description =
        "Search our safety-aware infant food directory for choking prevention, honey precautions, allergen timing, and dry Tom Brown storage guidance.";
      bodyHtml = renderFoodSafetyBody(cmsPages);
      break;
  }

  const canonicalUrl = `${cleanOrigin}${route.canonicalPath}`;
  const ssrMarkup = renderPublicShell({
    activeLabel: route.kind,
    bodyHtml,
  });

  let html = upsertHeadMeta(templateHtml, {
    title,
    description,
    canonicalUrl,
    robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
    ogType,
    adsenseHead,
  });

  html = html.replace('<div id="root"></div>', `<div id="root">${ssrMarkup}</div>`);
  if (cspNonce) {
    html = applyCspNonceToHtml(html, cspNonce);
  }
  return { html, isPublicContentPage: true };
}
