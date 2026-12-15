import React, { useState } from 'react';
import {
  BookOpen,
  Search,
  ArrowLeft,
  Edit3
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
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100 px-4 py-2 sm:px-8">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-slate-600 hover:text-slate-900 font-bold text-xs uppercase tracking-wider bg-transparent border-none cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{resolved.primaryCtaText || 'Back to Dashboard'}</span>
          </button>
          <div className="flex items-center gap-0">
            <img
              src="/assets/aistudio/Untitled_design_20261103_062723_0000_e46b1476.png"
              alt="Ama Baby Logo"
              className="w-24 h-auto object-contain shrink-0 bg-transparent shadow-none"
            />
            <span className="font-serif font-black text-gray-900 text-base tracking-tight">{guideMeta.tag || 'Ama Baby User Manual'}</span>
          </div>
          <div className="min-w-[48px] flex justify-end">
            {isSuperAdmin && onEditPage && (
              <button
                type="button"
                onClick={onEditPage}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold border-none cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-teal-400" />
                <span>Edit Page</span>
              </button>
            )}
          </div>
        </div>
      </header>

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

        {(resolved.extraSections.length > 0 || resolved.footerNotice) && (
          <section className="space-y-4">
            {resolved.extraSections.map((sec) => (
              <div key={`${sec.heading}-${sec.body.slice(0, 24)}`} className="bg-white rounded-3xl border border-gray-100 p-6 sm:p-8 shadow-xs space-y-2">
                {sec.tag && <span className="text-[10px] font-black uppercase tracking-wider text-primary block">{sec.tag}</span>}
                <h2 className="font-serif font-black text-lg text-slate-900">{sec.heading}</h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">{sec.body}</p>
              </div>
            ))}
            {resolved.footerNotice && (
              <div className="rounded-2xl bg-slate-100 border border-slate-200 px-5 py-3 text-xs text-slate-600 font-medium text-center">
                {resolved.footerNotice}
              </div>
            )}
          </section>
        )}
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
