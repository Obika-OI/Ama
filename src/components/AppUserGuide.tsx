import React, { useState } from 'react';
import {
  BookOpen,
  Search
} from 'lucide-react';
import { buildCanonicalUrl, useSEO } from '../utils/seo';
import {
  getCmsSection,
  parseCmsLines,
  parseUserGuideSectionBody,
  resolveCmsPage,
  type CmsPageOverride,
} from '../utils/cms';
import { UniversalFooter } from './UniversalFooter';
import { CmsExtraSections, PublicPageHeader } from './PublicPageChrome';

interface AppUserGuideProps {
  onClose?: () => void;
  onNavigateToScreen?: (screen: string) => void;
  isPremium?: boolean;
  cmsOverride?: CmsPageOverride;
  isSuperAdmin?: boolean;
  onEditPage?: () => void;
}

interface GuideSection {
  id: string;
  title: string;
  category: string;
  icon: string;
  summary: string;
  steps: string[];
  tips: string[];
  faqs?: { question: string; answer: string }[];
}

const GUIDE_SECTION_KEYS = [
  { key: 'guide-getting-started', defaultCat: 'BASICS', defaultIcon: '👶' },
  { key: 'guide-feeding-nutrition', defaultCat: 'FEEDING', defaultIcon: '🍼' },
  { key: 'guide-allergens-health', defaultCat: 'HEALTH', defaultIcon: '🛡️' },
  { key: 'guide-immunization-alerts', defaultCat: 'HEALTH', defaultIcon: '📅' },
  { key: 'guide-village-rbac', defaultCat: 'SECURITY', defaultIcon: '👥' },
  { key: 'guide-private-sandbox', defaultCat: 'SECURITY', defaultIcon: '🔒' },
  { key: 'guide-cry-analyzer-guide', defaultCat: 'HEALTH', defaultIcon: '🎙️' },
];

export const AppUserGuide: React.FC<AppUserGuideProps> = ({
  onClose,
  onNavigateToScreen,
  cmsOverride,
  isSuperAdmin = false,
  onEditPage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  useSEO({
    title: 'User Manual & Safety Guide | Ama Baby',
    description: 'Learn how to use Ama Baby all-in-one baby care tracking tools, prepare cheap local weaning cereals, and manage infant food allergies offline.',
    robots: 'index, follow',
    ogType: 'article',
    ogTitle: 'User Manual & Safety Guide | Ama Baby',
    ogDescription: 'Step-by-step instructions on breastfeeding timers, immunization checklists, and offline data sandboxing for resourceful mothers.',
    publishedTime: '2026-10-03T12:00:00Z',
    author: 'Ama Care Team',
    canonicalUrl: buildCanonicalUrl('/user-manual')
  });

  const resolved = resolveCmsPage('user-guide', cmsOverride);
  const guideMeta = getCmsSection(resolved, 'guide-meta');
  const guideLabelLines = parseCmsLines(guideMeta.body);
  const labelContext = guideLabelLines[0] || 'Detailed Usage & Context';
  const labelSteps = guideLabelLines[1] || 'Step-By-Step Workflow';
  const labelTips = guideLabelLines[2] || 'Resourceful & Cautious Tips';
  const labelFaqs = guideLabelLines[3] || 'Frequently Asked Questions';

  const guideSections: GuideSection[] = GUIDE_SECTION_KEYS.map(({ key, defaultCat, defaultIcon }) => {
    const sec = getCmsSection(resolved, key);
    const tagParts = (sec.tag || '').split('|').map((s) => s.trim());
    const parsed = parseUserGuideSectionBody(sec.body);
    return {
      id: key,
      title: sec.heading,
      category: tagParts[0] || defaultCat,
      icon: tagParts[1] || defaultIcon,
      summary: parsed.summary,
      steps: parsed.steps,
      tips: parsed.tips,
      faqs: parsed.faqs,
    };
  });

  const filteredSections = guideSections.filter(section => {
    const matchesSearch = section.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          section.summary.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'ALL' || section.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      {/* Navigation Header */}
      <PublicPageHeader
        backLabel={resolved.primaryCtaText || 'Back to Dashboard'}
        onBack={() => onClose?.()}
        brandTitle={guideMeta.tag || 'Ama Baby User Manual'}
        headerBgClass="bg-white/80"
        isSuperAdmin={isSuperAdmin}
        onEditPage={onEditPage}
      />

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-8 py-12 space-y-10 w-full text-left">
        <div className="space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-[10px] font-black uppercase tracking-wider">
            <BookOpen className="w-3.5 h-3.5" />
            {resolved.badge}
          </span>
          <h1 className="text-3xl sm:text-5xl font-serif font-black text-slate-900 tracking-tight">
            {resolved.heroTitle}
          </h1>
          <p className="text-slate-500 max-w-2xl text-sm sm:text-base leading-relaxed whitespace-pre-line">
            {resolved.heroSubtitle}
          </p>
        </div>

        {/* Search & Categories */}
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder={guideMeta.heading || 'Search user guides, local ingredients, vaccine dates...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 rounded-2xl border border-gray-200 bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all shadow-xs"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1.5 scrollbar-thin">
            {['ALL', 'BASICS', 'FEEDING', 'HEALTH', 'SECURITY'].map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap cursor-pointer transition-all border-none ${
                  selectedCategory === cat
                    ? 'bg-primary text-white shadow-sm'
                    : 'bg-white text-slate-500 border border-gray-100 hover:bg-gray-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Comprehensive Guide Sections */}
        <div className="space-y-6">
          {filteredSections.map(section => (
            <article
              key={section.id}
              className="bg-white rounded-[2rem] border border-gray-100 shadow-xs p-6 sm:p-8 space-y-6 text-left"
            >
              <div className="flex items-center gap-3 border-b border-gray-100 pb-4">
                <span className="text-3xl shrink-0">{section.icon}</span>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-primary">
                    {section.category} Guide
                  </span>
                  <h2 className="font-serif font-black text-slate-900 text-lg sm:text-xl">
                    {section.title}
                  </h2>
                </div>
              </div>

              {/* Summary / Detailed Context */}
              {section.summary && (
                <div className="space-y-2">
                  <span className="text-[10px] font-black text-primary uppercase tracking-widest block">
                    {labelContext}
                  </span>
                  <p className="bg-slate-50 p-5 rounded-2xl border border-gray-50 text-slate-700 leading-relaxed text-xs sm:text-sm whitespace-pre-line">
                    {section.summary}
                  </p>
                </div>
              )}

              {/* Steps */}
              {section.steps.length > 0 && (
                <div className="space-y-3">
                  <span className="text-[10px] font-black text-gray-900 uppercase tracking-widest block">
                    {labelSteps}
                  </span>
                  <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm">
                    {section.steps.map((step) => (
                      <li key={step} className="pl-1 text-slate-700 font-medium">
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Tips */}
              {section.tips.length > 0 && (
                <div className="space-y-3">
                  <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest block">
                    {labelTips}
                  </span>
                  <ul className="list-disc list-inside space-y-1.5 text-slate-600 text-xs sm:text-sm">
                    {section.tips.map((tip) => (
                      <li key={tip} className="pl-1">{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* FAQs if present */}
              {section.faqs && section.faqs.length > 0 && (
                <div className="space-y-3 pt-3 border-t border-gray-100">
                  <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest block">
                    {labelFaqs}
                  </span>
                  <div className="space-y-2">
                    {section.faqs.map((f) => (
                      <div key={f.question} className="bg-gray-50/70 p-4 rounded-xl border border-gray-100 space-y-1">
                        <p className="font-bold text-slate-900 text-xs">Q: {f.question}</p>
                        <p className="text-slate-600 text-xs leading-relaxed">A: {f.answer}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>

        <CmsExtraSections extraSections={resolved.extraSections} footerNotice={resolved.footerNotice} />
      </main>

      {/* Universal Footer */}
      <UniversalFooter
        onNavigate={(screen) => {
          if (onNavigateToScreen) {
            onNavigateToScreen(screen);
          } else if (onClose) {
            onClose();
          }
        }}
        activeScreen="user-guide"
      />
    </div>
  );
};
