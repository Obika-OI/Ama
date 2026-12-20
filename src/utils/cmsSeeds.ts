import { BLOG_ARTICLES, type BlogArticle } from '../constants/blogArticles';
import defaultCmsPageSeedsData from './data/cmsSeeds.json';

export type CmsPageId =
  | 'landing'
  | 'about'
  | 'contact'
  | 'user-guide'
  | 'safety-guide'
  | 'food-safety'
  | 'legal-terms';

export interface CmsPageSection {
  id?: string;
  tag?: string;
  heading: string;
  body: string;
}

export interface CmsPageOverride {
  pageId: CmsPageId;
  badge: string;
  heroTitle: string;
  heroSubtitle: string;
  primaryCtaText: string;
  sections: CmsPageSection[];
  footerNotice: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CmsArticleRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: string;
  readTime: string;
  publishedDate: string;
  authorName: string;
  excerpt: string;
  keyTakeaways: string[];
  content: string[];
  sources: string[];
  status: 'published' | 'draft';
  updatedAt: string;
  updatedBy: string;
}

export const CMS_PAGE_LABELS: Record<CmsPageId, string> = {
  landing: 'Home / Landing Page',
  about: 'About Us',
  contact: 'Contact & Help Desk',
  'user-guide': 'User Manual',
  'safety-guide': 'Infant Safety Guide',
  'food-safety': 'Food & Safety Guide',
  'legal-terms': 'Privacy & Terms',
};

export const MAX_CMS_SECTIONS = 60;

export const DEFAULT_CMS_PAGE_SEEDS: Record<CmsPageId, Omit<CmsPageOverride, 'updatedAt' | 'updatedBy'>> =
  defaultCmsPageSeedsData as Record<CmsPageId, Omit<CmsPageOverride, 'updatedAt' | 'updatedBy'>>;

export interface ResolvedCmsPage {
  pageId: CmsPageId;
  badge: string;
  heroTitle: string;
  heroSubtitle: string;
  primaryCtaText: string;
  footerNotice: string;
  sections: CmsPageSection[];
  sectionMap: Record<string, CmsPageSection>;
  extraSections: CmsPageSection[];
}

export function resolveCmsPage(pageId: CmsPageId, override?: CmsPageOverride): ResolvedCmsPage {
  const seed = DEFAULT_CMS_PAGE_SEEDS[pageId];
  const seedIds = new Set(seed.sections.map((s) => s.id).filter(Boolean) as string[]);
  const overrideSections = override?.sections || [];

  const overrideById = new Map<string, CmsPageSection>();
  const extraSections: CmsPageSection[] = [];

  for (const sec of overrideSections) {
    if (sec.id && seedIds.has(sec.id)) {
      overrideById.set(sec.id, sec);
    } else {
      extraSections.push(sec);
    }
  }

  const mergedSeedSections = seed.sections.map((seedSec) => {
    const matched = seedSec.id ? overrideById.get(seedSec.id) : undefined;
    return matched
      ? {
          id: seedSec.id,
          tag: matched.tag !== undefined ? matched.tag : seedSec.tag,
          heading: matched.heading,
          body: matched.body,
        }
      : { ...seedSec };
  });

  const sections = [...mergedSeedSections, ...extraSections];
  const sectionMap: Record<string, CmsPageSection> = {};
  for (const sec of mergedSeedSections) {
    if (sec.id) sectionMap[sec.id] = sec;
  }

  return {
    pageId,
    badge: override?.badge || seed.badge,
    heroTitle: override?.heroTitle || seed.heroTitle,
    heroSubtitle: override?.heroSubtitle || seed.heroSubtitle,
    primaryCtaText: override?.primaryCtaText || seed.primaryCtaText,
    footerNotice: override?.footerNotice !== undefined ? override.footerNotice : seed.footerNotice,
    sections,
    sectionMap,
    extraSections,
  };
}

export function getCmsSection(resolved: ResolvedCmsPage, id: string): CmsPageSection {
  return resolved.sectionMap[id] || { id, tag: '', heading: '', body: '' };
}

export function parseCmsParagraphs(text: string): string[] {
  return String(text || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function parseCmsLines(text: string): string[] {
  return String(text || '')
    .split('\n')
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);
}

export interface ParsedUserGuideBody {
  summary: string;
  steps: string[];
  tips: string[];
  faqs: { question: string; answer: string }[];
}

export function parseUserGuideSectionBody(body: string): ParsedUserGuideBody {
  const lines = String(body || '').split('\n');
  let mode: 'SUMMARY' | 'STEPS' | 'TIPS' | 'FAQS' = 'SUMMARY';
  const summaryParts: string[] = [];
  const steps: string[] = [];
  const tips: string[] = [];
  const faqs: { question: string; answer: string }[] = [];
  let pendingQuestion = '';

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const upper = trimmed.toUpperCase();
    if (upper === 'SUMMARY' || upper === 'SUMMARY:') {
      mode = 'SUMMARY';
      continue;
    }
    if (upper === 'STEPS' || upper === 'STEPS:') {
      mode = 'STEPS';
      continue;
    }
    if (upper === 'TIPS' || upper === 'TIPS:') {
      mode = 'TIPS';
      continue;
    }
    if (upper === 'FAQS' || upper === 'FAQS:') {
      mode = 'FAQS';
      continue;
    }

    const cleanBullet = trimmed.replace(/^[-•*]\s*/, '').trim();
    if (mode === 'SUMMARY') {
      summaryParts.push(trimmed);
    } else if (mode === 'STEPS') {
      steps.push(cleanBullet);
    } else if (mode === 'TIPS') {
      tips.push(cleanBullet);
    } else if (mode === 'FAQS') {
      if (/^Q:\s*/i.test(cleanBullet)) {
        pendingQuestion = cleanBullet.replace(/^Q:\s*/i, '').trim();
      } else if (/^A:\s*/i.test(cleanBullet)) {
        const answer = cleanBullet.replace(/^A:\s*/i, '').trim();
        if (pendingQuestion || answer) {
          faqs.push({ question: pendingQuestion || 'Question', answer });
          pendingQuestion = '';
        }
      } else if (faqs.length > 0) {
        faqs[faqs.length - 1].answer = `${faqs[faqs.length - 1].answer} ${cleanBullet}`.trim();
      }
    }
  }

  return {
    summary: summaryParts.join('\n\n'),
    steps,
    tips,
    faqs,
  };
}

function mapCategory(raw: string): BlogArticle['category'] {
  const allowed: BlogArticle['category'][] = ['Sleep', 'Nutrition', 'Development', 'Health & Safety', 'Parenting'];
  const match = allowed.find((c) => c.toLowerCase() === raw.trim().toLowerCase());
  return match || 'Parenting';
}

export function cmsArticleToBlogArticle(record: CmsArticleRecord): BlogArticle {
  const sourcesBlock =
    record.sources.length > 0
      ? `\n\n### Editorial References\n\n${record.sources.map((src) => `- ${src}`).join('\n')}`
      : '';

  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    seoTitle: record.title,
    metaDescription: record.excerpt || record.subtitle,
    category: mapCategory(record.category),
    readTime: record.readTime || '5 min read',
    publishedDate: record.publishedDate || record.updatedAt.slice(0, 10),
    updatedDate: record.updatedAt.slice(0, 10),
    excerpt: record.excerpt || record.subtitle,
    tags: [record.category, 'Ama Baby Editorial'],
    keyTakeaways:
      record.keyTakeaways.length > 0
        ? record.keyTakeaways
        : ['Written by Ama Baby editorial team for practical everyday parenting.'],
    content: `${record.content.join('\n\n')}${sourcesBlock}`,
    faq: [],
    relatedSlugs: [],
  };
}

export function blogArticleToCmsRecord(art: BlogArticle): CmsArticleRecord {
  return {
    id: art.id,
    slug: art.slug,
    title: art.title,
    subtitle: art.excerpt,
    category: art.category,
    readTime: art.readTime,
    publishedDate: art.publishedDate,
    authorName: 'Ama Baby Editorial',
    excerpt: art.excerpt,
    keyTakeaways: art.keyTakeaways || [],
    content: art.content ? art.content.split(/\n{2,}/) : [],
    sources: [],
    status: 'published',
    updatedAt: new Date().toISOString(),
    updatedBy: 'super-admin',
  };
}

export function mergeBlogArticles(
  baseArticles: BlogArticle[] = BLOG_ARTICLES,
  cmsArticles: CmsArticleRecord[] = []
): BlogArticle[] {
  const publishedCms = cmsArticles.filter((a) => a.status === 'published').map(cmsArticleToBlogArticle);
  const overrideBySlug = new Map<string, BlogArticle>();
  const overrideById = new Map<string, BlogArticle>();
  for (const item of publishedCms) {
    overrideBySlug.set(item.slug, item);
    overrideById.set(item.id, item);
  }

  const remainingBase = baseArticles.filter(
    (base) => !overrideBySlug.has(base.slug) && !overrideById.has(base.id)
  );
  return [...publishedCms, ...remainingBase];
}
