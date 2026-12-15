import React from 'react';
import {
  ShieldCheck, BookOpen, CheckCircle2, ArrowRight, ChevronRight, Edit3
} from 'lucide-react';
import { buildCanonicalUrl, useSEO } from '../utils/seo';
import {
  getCmsSection,
  parseCmsLines,
  parseCmsParagraphs,
  resolveCmsPage,
  type CmsPageOverride,
} from '../utils/cms';
import { UniversalFooter } from './UniversalFooter';

interface LandingPageProps {
  onGetStarted: () => void;
  onNavigate: (screen: string, data?: any) => void;
  cmsOverride?: CmsPageOverride;
  isSuperAdmin?: boolean;
  onEditPage?: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onGetStarted,
  onNavigate,
  cmsOverride,
  isSuperAdmin = false,
  onEditPage,
}) => {
  useSEO({
    title: 'Ama Baby: Baby Care App | Feeding, Tom Brown Weaning & Cry Cues',
    description: 'Offline-first baby care app for feeding, sleep patterns, allergy logs, shelf-stable Tom Brown weaning recipes, and family sync.',
    robots: 'index, follow',
    ogType: 'website',
    ogTitle: 'Ama Baby: Baby Care & Offline Weaning Companion',
    ogDescription: 'Track feeds and allergies offline, make shelf-stable Tom Brown cereal, and coordinate baby care across your family circle.',
    canonicalUrl: buildCanonicalUrl('/')
  });

  const resolved = resolveCmsPage('landing', cmsOverride);
  const heroParagraphs = parseCmsParagraphs(resolved.heroSubtitle);

  const heroNavSec = getCmsSection(resolved, 'hero-secondary-cta');
  const headerTagParts = (heroNavSec.tag || '').split('|').map((s) => s.trim());
  const openAppButtonText = headerTagParts[1] || 'Open App';
  const navParts = (heroNavSec.body || '').split('|').map((s) => s.trim());
  const navBlogText = navParts[0] || 'Blog';
  const navManualText = navParts[1] || 'Manual';

  const trustPoints = parseCmsLines(getCmsSection(resolved, 'trust-points').body);
  const philMain = getCmsSection(resolved, 'philosophy-main');
  const philPillar1 = getCmsSection(resolved, 'philosophy-pillar-1');
  const philPillar2 = getCmsSection(resolved, 'philosophy-pillar-2');
  const philQuote = getCmsSection(resolved, 'philosophy-quote');

  const featuresHeader = getCmsSection(resolved, 'features-header');
  const feature1 = getCmsSection(resolved, 'feature-1');
  const feature2 = getCmsSection(resolved, 'feature-2');
  const feature3 = getCmsSection(resolved, 'feature-3');
  const feature4 = getCmsSection(resolved, 'feature-4');

  const presenceHeader = getCmsSection(resolved, 'presence-header');
  const presence1 = getCmsSection(resolved, 'presence-1');
  const presence2 = getCmsSection(resolved, 'presence-2');
  const presence3 = getCmsSection(resolved, 'presence-3');
  const presence4 = getCmsSection(resolved, 'presence-4');
  const presence4Btns = getCmsSection(resolved, 'presence-4-buttons');

  const blogStripHeader = getCmsSection(resolved, 'blog-strip-header');
  const blogStrip1 = getCmsSection(resolved, 'blog-strip-1');
  const blogStrip2 = getCmsSection(resolved, 'blog-strip-2');
  const blogStrip3 = getCmsSection(resolved, 'blog-strip-3');

  const featureCards = [
    { icon: '🎙️', bgClass: 'bg-primary/10 text-primary', sec: feature1 },
    { icon: '🥗', bgClass: 'bg-teal-50 text-teal-600', sec: feature2 },
    { icon: '💊', bgClass: 'bg-sky-50 text-sky-600', sec: feature3 },
    { icon: '🔒', bgClass: 'bg-sky-50 text-sky-600', sec: feature4 },
  ];

  const presenceCards = [
    { icon: '🌿', bgClass: 'bg-teal-50 text-teal-700', tagClass: 'text-teal-700', sec: presence1 },
    { icon: '🤝', bgClass: 'bg-sky-50 text-sky-700', tagClass: 'text-sky-700', sec: presence2 },
    { icon: '🌱', bgClass: 'bg-indigo-50 text-indigo-700', tagClass: 'text-indigo-700', sec: presence3 },
  ];

  const blogTeasers = [
    { sec: blogStrip1, fallbackSlug: 'guilt-free-baby-care-without-tracking-anxiety' },
    { sec: blogStrip2, fallbackSlug: 'zero-fridge-local-tom-brown-weaning-guide' },
    { sec: blogStrip3, fallbackSlug: 'ama-baby-vs-surveillance-baby-trackers' },
  ];

  return (
    <div className="min-h-screen bg-background text-gray-800 text-left font-sans">

      {/* Clean Single-Row Top Header Bar */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-200/70 px-4 sm:px-8 py-3 shadow-xs">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <button type="button" className="flex items-center gap-2 cursor-pointer bg-transparent border-none p-0 text-left" onClick={onGetStarted}>
            <img
              src="/assets/aistudio/Untitled_design_20261103_062723_0000_e46b1476.png"
              alt="Ama Baby Logo"
              className="w-12 h-12 object-contain shrink-0 bg-transparent shadow-none"
            />
            <span className="font-serif font-black text-xl text-gray-900 tracking-tight">
              Ama Baby
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-5 text-xs font-semibold text-gray-700">
            <button
              type="button"
              onClick={() => onNavigate('blog')}
              className="hover:text-primary transition-colors cursor-pointer border-none bg-transparent font-semibold text-xs whitespace-nowrap"
            >
              {navBlogText}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('user-guide')}
              className="hover:text-primary transition-colors cursor-pointer border-none bg-transparent font-semibold text-xs whitespace-nowrap"
            >
              {navManualText}
            </button>
          </nav>

          <div className="flex items-center gap-2">
            {isSuperAdmin && onEditPage && (
              <button
                type="button"
                onClick={onEditPage}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 border-none whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-teal-400" />
                <span>Edit Page</span>
              </button>
            )}
            <button
              type="button"
              onClick={onGetStarted}
              className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5 border-none whitespace-nowrap"
            >
              <span>{openAppButtonText}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-24 text-center space-y-8">
        <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-black uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <span>{resolved.badge}</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-serif font-black text-gray-900 leading-tight max-w-4xl mx-auto">
          {resolved.heroTitle}
        </h1>

        <div className="text-base sm:text-lg text-gray-700 max-w-3xl mx-auto leading-relaxed space-y-4">
          {heroParagraphs.map((para) => (
            <p key={para.slice(0, 40)}>{para}</p>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
          <button
            type="button"
            onClick={onGetStarted}
            className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-primary text-white font-bold text-sm shadow-lg hover:bg-primary/95 transition-all cursor-pointer border-none flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <span>{resolved.primaryCtaText}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('blog')}
            className="w-full sm:w-auto px-6 py-4 rounded-2xl bg-white hover:bg-slate-50 text-gray-800 font-bold text-sm border border-slate-200 shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <BookOpen className="w-4 h-4 text-primary" />
            <span>{heroNavSec.heading || 'Read the Parenting Blog'}</span>
          </button>
        </div>

        {/* Simple Trust Points */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-8 border-t border-white/60 text-xs font-semibold text-gray-700 max-w-3xl mx-auto">
          {trustPoints.map((point) => (
            <div key={point} className="flex items-center justify-center gap-2 bg-white/80 backdrop-blur-xs p-3 rounded-2xl border border-white shadow-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{point}</span>
            </div>
          ))}
        </div>

        {/* The Ama Philosophy */}
        <div className="max-w-4xl mx-auto bg-card rounded-[40px] border border-white p-8 sm:p-12 shadow-xl shadow-card/20 text-left space-y-8">
          <div className="space-y-4">
            <h2 className="text-2xl sm:text-3xl font-serif font-black text-gray-900">
              {philMain.heading}
            </h2>
            <p className="text-sm sm:text-base text-gray-700 leading-relaxed whitespace-pre-line">
              {philMain.body}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
            <div className="space-y-3">
              <h3 className="font-black text-primary uppercase tracking-wider text-xs">{philPillar1.heading}</h3>
              <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">{philPillar1.body}</p>
            </div>
            <div className="space-y-3">
              <h3 className="font-black text-primary uppercase tracking-wider text-xs">{philPillar2.heading}</h3>
              <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">{philPillar2.body}</p>
            </div>
          </div>

          <div className="p-6 bg-white/80 rounded-[28px] border border-white shadow-xs">
            <p className="text-xs text-gray-600 italic leading-relaxed whitespace-pre-line">
              {philQuote.body}
            </p>
          </div>
        </div>
      </section>

      {/* About the App / Feature Grid */}
      <section id="about" className="px-4 sm:px-8 py-16">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center space-y-4">
            <h2 className="text-2xl sm:text-4xl font-serif font-black text-gray-900">
              {featuresHeader.heading}
            </h2>
            <p className="text-xs sm:text-sm text-gray-600 max-w-3xl mx-auto leading-relaxed">
              {featuresHeader.body}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {featureCards.map((card) => (
              <div key={card.sec.id || card.sec.heading} className="bg-white/90 backdrop-blur-xs p-8 rounded-[36px] border border-white shadow-xl shadow-card/10 space-y-4 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className={`w-12 h-12 rounded-2xl ${card.bgClass} flex items-center justify-center text-xl font-bold`}>
                    {card.icon}
                  </div>
                  <h3 className="font-serif font-black text-lg text-gray-900">{card.sec.heading}</h3>
                  {parseCmsParagraphs(card.sec.body).map((para) => (
                    <p key={para.slice(0, 32)} className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                      {para}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Presence Over Pressure & Search/AI Discovery Strip */}
      <section id="presence-first" className="px-4 sm:px-8 py-16 text-left">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center space-y-4">
            <h2 className="text-2xl sm:text-4xl font-serif font-black text-gray-900">
              {presenceHeader.heading}
            </h2>
            <p className="text-xs sm:text-sm text-gray-600 max-w-3xl mx-auto leading-relaxed">
              {presenceHeader.body}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {presenceCards.map((card) => (
              <article key={card.sec.id || card.sec.heading} className="bg-white p-7 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
                <div className={`w-11 h-11 rounded-xl ${card.bgClass} flex items-center justify-center text-xl font-bold`}>
                  {card.icon}
                </div>
                <h3 className="font-serif font-black text-lg text-gray-900">{card.sec.heading}</h3>
                <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line">
                  {card.sec.body}
                </p>
              </article>
            ))}

            <article className="bg-white p-7 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center text-xl font-bold">
                🏘️
              </div>
              <h3 className="font-serif font-black text-lg text-gray-900">{presence4.heading}</h3>
              <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line">
                {presence4.body}
              </p>
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('blog-article', { slug: 'offline-shared-phone-baby-log-granny-mode' })}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold border-none cursor-pointer hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 text-teal-400" />
                  <span>{presence4Btns.heading || 'Read Granny Mode Story'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('blog')}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold border border-slate-200 cursor-pointer hover:bg-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 text-primary" />
                  <span>{presence4Btns.body || 'Read Blog'}</span>
                </button>
              </div>
            </article>
          </div>

          {/* Engaging Parenting Articles & Stories Strip */}
          <article className="bg-slate-900 text-white rounded-2xl p-7 sm:p-9 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-serif font-bold text-xl sm:text-2xl text-white">
                  {blogStripHeader.heading}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  {blogStripHeader.body}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('blog')}
                className="px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-bold border-none cursor-pointer hover:bg-primary/90 shrink-0 inline-flex items-center gap-1.5"
              >
                <span>{blogStripHeader.tag || 'Explore All Articles'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
              {blogTeasers.map((teaser) => (
                <button
                  key={teaser.sec.id || teaser.fallbackSlug}
                  type="button"
                  onClick={() => onNavigate('blog-article', { slug: teaser.sec.body?.trim() || teaser.fallbackSlug })}
                  className="p-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-left cursor-pointer transition-colors space-y-1"
                >
                  <span className="text-[11px] font-bold text-teal-300 block">{teaser.sec.tag}</span>
                  <span className="text-sm font-bold text-white block leading-snug">
                    {teaser.sec.heading}
                  </span>
                </button>
              ))}
            </div>
          </article>
        </div>
      </section>

      {(resolved.extraSections.length > 0 || resolved.footerNotice) && (
        <section className="max-w-6xl mx-auto px-4 sm:px-8 pb-10 space-y-4 text-left">
          {resolved.extraSections.map((sec) => (
            <div key={`${sec.heading}-${sec.body.slice(0, 24)}`} className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs space-y-2">
              {sec.tag && <span className="text-[10px] font-black uppercase tracking-wider text-primary block">{sec.tag}</span>}
              <h3 className="font-serif font-black text-lg text-gray-900">{sec.heading}</h3>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed whitespace-pre-line">{sec.body}</p>
            </div>
          ))}
          {resolved.footerNotice && (
            <div className="rounded-2xl bg-slate-100 border border-slate-200 px-5 py-3 text-xs text-slate-600 font-medium text-center">
              {resolved.footerNotice}
            </div>
          )}
        </section>
      )}

      {/* Universal Footer */}
      <UniversalFooter onNavigate={onNavigate} activeScreen="landing" />
    </div>
  );
};
