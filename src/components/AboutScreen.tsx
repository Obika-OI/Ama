import React from 'react';
import { Heart, Shield, Users, CheckCircle2, Sprout, Lock, Award } from 'lucide-react';
import { buildCanonicalUrl, useSEO } from '../utils/seo';
import {
  getCmsSection,
  parseCmsParagraphs,
  resolveCmsPage,
  type CmsPageOverride,
} from '../utils/cms';
import { UniversalFooter } from './UniversalFooter';
import { CmsExtraSections, PublicPageHeader } from './PublicPageChrome';

interface AboutScreenProps {
  onBack: () => void;
  onNavigateApp: (screen: string) => void;
  cmsOverride?: CmsPageOverride;
  isSuperAdmin?: boolean;
  onEditPage?: () => void;
}

export const AboutScreen: React.FC<AboutScreenProps> = ({
  onBack,
  onNavigateApp,
  cmsOverride,
  isSuperAdmin = false,
  onEditPage,
}) => {
  useSEO({
    title: 'About Ama Baby | Engineering Team, Clinical Collaborator & Mission',
    description: 'Meet the Ama Baby software engineering and clinical advisory team, operating from Oyigbo, Rivers State, Nigeria with St Paul\'s Catholic Hospital, Oyigbo.',
    robots: 'index, follow',
    ogType: 'website',
    ogTitle: 'About Ama Baby | Engineering Team, Clinical Collaborator & Mission',
    ogDescription: 'Lightweight, offline-capable baby care tracking with our software engineering team, maternal-pediatric advisors, and collaborator St Paul\'s Catholic Hospital, Oyigbo.',
    canonicalUrl: buildCanonicalUrl('/about')
  });

  const resolved = resolveCmsPage('about', cmsOverride);
  const storySec = getCmsSection(resolved, 'story');
  const pillarsHeader = getCmsSection(resolved, 'pillars-header');
  const pillar1 = getCmsSection(resolved, 'pillar-1');
  const pillar2 = getCmsSection(resolved, 'pillar-2');
  const pillar3 = getCmsSection(resolved, 'pillar-3');
  const pillar4 = getCmsSection(resolved, 'pillar-4');
  const teamSoftware = getCmsSection(resolved, 'team-software');
  const teamClinical = getCmsSection(resolved, 'team-clinical');
  const collaboratorDetails = getCmsSection(resolved, 'collaborator-details');
  const commitmentHeader = getCmsSection(resolved, 'commitment-header');
  const commitmentPoints = [
    getCmsSection(resolved, 'commitment-1'),
    getCmsSection(resolved, 'commitment-2'),
    getCmsSection(resolved, 'commitment-3'),
    getCmsSection(resolved, 'commitment-4'),
  ];

  const pillars = [
    { sec: pillar1, icon: Sprout, iconBoxClass: 'bg-teal-50 text-teal-700', footerClass: 'text-teal-800' },
    { sec: pillar2, icon: Shield, iconBoxClass: 'bg-sky-50 text-sky-700', footerClass: 'text-sky-800' },
    { sec: pillar3, icon: Award, iconBoxClass: 'bg-sky-50 text-sky-700', footerClass: 'text-sky-800' },
    { sec: pillar4, icon: Lock, iconBoxClass: 'bg-sky-50 text-sky-700', footerClass: 'text-sky-800' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-gray-800 flex flex-col font-sans text-left">
      {/* Navigation Header */}
      <PublicPageHeader
        backLabel={resolved.primaryCtaText || 'Back'}
        onBack={onBack}
        isSuperAdmin={isSuperAdmin}
        onEditPage={onEditPage}
      />

      {/* Hero Section */}
      <section className="bg-gradient-to-b from-white to-slate-50 border-b border-gray-100 py-16 px-4 text-center">
        <div className="max-w-3xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-black uppercase tracking-wider">
            <Heart className="w-3.5 h-3.5" />
            {resolved.badge}
          </span>
          <h1 className="text-3xl sm:text-5xl font-serif font-black text-slate-900 leading-tight">
            {resolved.heroTitle}
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed font-normal whitespace-pre-line">
            {resolved.heroSubtitle}
          </p>
        </div>
      </section>

      {/* Main Content Details */}
      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-8 py-12 space-y-12">
        {/* Why Ama Baby Was Built */}
        <section className="bg-white rounded-[2.5rem] p-6 sm:p-10 border border-gray-100 shadow-xs space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-primary">{storySec.tag}</span>
              <h2 className="text-xl sm:text-2xl font-serif font-black text-slate-900">
                {storySec.heading}
              </h2>
            </div>
          </div>

          <div className="space-y-4 text-slate-600 text-sm sm:text-base leading-relaxed">
            {parseCmsParagraphs(storySec.body).map((para) => (
              <p key={para.slice(0, 32)}>{para}</p>
            ))}
          </div>
        </section>

        {/* Four Committed Pillars */}
        <section className="space-y-6">
          <div className="space-y-1 text-left px-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-primary">{pillarsHeader.tag}</span>
            <h2 className="text-2xl font-serif font-black text-slate-900">{pillarsHeader.heading}</h2>
            <p className="text-sm text-slate-500">{pillarsHeader.body}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {pillars.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.sec.id || item.sec.heading} className="p-7 bg-white rounded-3xl border border-gray-100 shadow-xs space-y-3.5 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className={`w-10 h-10 rounded-xl ${item.iconBoxClass} flex items-center justify-center`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{item.sec.heading}</h3>
                    <p className="text-slate-600 text-xs sm:text-sm leading-relaxed whitespace-pre-line">
                      {item.sec.body}
                    </p>
                  </div>
                  {item.sec.tag && (
                    <div className={`pt-2 border-t border-gray-100 text-[11px] font-bold ${item.footerClass}`}>
                      {item.sec.tag}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Engineering & Clinical Team + Collaborator Verification */}
        <section className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-gray-100 shadow-xs space-y-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-primary block">
                {teamSoftware.tag}
              </span>
              <h2 className="text-lg font-serif font-black text-slate-900">{teamSoftware.heading}</h2>
              <div className="space-y-3 text-slate-600 text-xs sm:text-sm leading-relaxed">
                {parseCmsParagraphs(teamSoftware.body).map((para) => (
                  <p key={para.slice(0, 32)}>{para}</p>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-gray-100 shadow-xs space-y-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700 block">
                {teamClinical.tag}
              </span>
              <h2 className="text-lg font-serif font-black text-slate-900">{teamClinical.heading}</h2>
              <div className="space-y-3 text-slate-600 text-xs sm:text-sm leading-relaxed">
                {parseCmsParagraphs(teamClinical.body).map((para) => (
                  <p key={para.slice(0, 32)}>{para}</p>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[2.5rem] p-6 sm:p-8 border border-gray-100 shadow-xs space-y-3">
            <span className="text-[10px] font-black uppercase tracking-widest text-primary block">
              {collaboratorDetails.tag}
            </span>
            <h2 className="text-xl font-serif font-black text-slate-900">{collaboratorDetails.heading}</h2>
            <div className="space-y-3 text-slate-600 text-xs sm:text-sm leading-relaxed">
              {parseCmsParagraphs(collaboratorDetails.body).map((para) => (
                <p key={para.slice(0, 32)}>{para}</p>
              ))}
            </div>
          </div>
        </section>

        {/* Community & Safety Commitment */}
        <section className="bg-slate-900 text-white p-8 sm:p-10 rounded-[2.5rem] space-y-5">
          <div className="space-y-1.5 text-left">
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
              {commitmentHeader.tag}
            </span>
            <h2 className="text-xl sm:text-2xl font-serif font-black">{commitmentHeader.heading}</h2>
            <p className="text-slate-400 text-xs sm:text-sm">
              {commitmentHeader.body}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm text-left pt-2">
            {commitmentPoints.map((pt) => (
              <div key={pt.id || pt.heading} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <span><strong>{pt.heading}</strong> {pt.body}</span>
              </div>
            ))}
          </div>
        </section>

        <CmsExtraSections extraSections={resolved.extraSections} footerNotice={resolved.footerNotice} />
      </main>

      {/* Universal Footer */}
      <UniversalFooter onNavigate={onNavigateApp} activeScreen="about" />
    </div>
  );
};
