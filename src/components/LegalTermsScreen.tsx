import { useEffect, useState } from 'react';
import { Shield, ArrowLeft, Lock, CheckCircle2, ShieldCheck, Scale, Globe, Edit3 } from 'lucide-react';
import { buildCanonicalUrl, useSEO } from '../utils/seo';
import {
  getCmsSection,
  parseCmsParagraphs,
  resolveCmsPage,
  type CmsPageOverride,
} from '../utils/cms';
import { UniversalFooter } from './UniversalFooter';

export const LegalTermsScreen = ({
  onBack,
  onNavigate,
  cmsOverride,
  isSuperAdmin = false,
  onEditPage,
  initialTab,
}: {
  onBack?: () => void;
  onNavigate?: (screen: string, data?: any) => void;
  isPremium?: boolean;
  onOpenSubscriptionModal?: () => void;
  cmsOverride?: CmsPageOverride;
  isSuperAdmin?: boolean;
  onEditPage?: () => void;
  initialTab?: 'terms' | 'privacy' | 'disclaimer' | 'compliance';
}) => {
  const [activeTab, setActiveTab] = useState<'terms' | 'privacy' | 'disclaimer' | 'compliance'>(() => {
    if (initialTab) return initialTab;
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      const h = window.location.hash.toLowerCase();
      if (p === '/terms' || h === '#terms') return 'terms';
    }
    return 'privacy';
  });

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useSEO({
    title:
      activeTab === 'terms'
        ? 'Terms of Service | Ama Baby'
        : 'Privacy Policy, Cookies & Advertising Disclosures | Ama Baby',
    description:
      activeTab === 'terms'
        ? 'Read the Ama Baby Terms of Service, caregiver role access, non-medical disclaimers across cry/diaper/meal/growth tools, and limitation of liability.'
        : 'Read the Ama Baby Privacy Policy covering NDPA 2023 / NDPR & GDPR compliance, AES-256-GCM encryption, Zero AI model training, Google AdSense cookies, and ad opt-out controls.',
    robots: 'index, follow',
    ogType: 'article',
    ogTitle:
      activeTab === 'terms'
        ? 'Terms of Service & Non-Medical Disclaimers | Ama Baby'
        : 'Privacy Policy, NDPR/GDPR & Advertising Disclosures | Ama Baby',
    ogDescription:
      'NDPA 2023 / NDPR & GDPR compliance, Google AdSense cookie disclosures, opt-out links, non-medical disclaimers, and Terms of Service for Ama Baby.',
    publishedTime: '2026-09-19T12:00:00Z',
    author: 'Ama Legal Department',
    canonicalUrl: buildCanonicalUrl(activeTab === 'terms' ? '/terms' : '/privacy'),
  });

  const resolved = resolveCmsPage('legal-terms', cmsOverride);
  const tabMeta = getCmsSection(resolved, 'tab-labels');
  const tabLabelParts = (tabMeta.heading || '').split('|').map((s) => s.trim());
  const safePromise = getCmsSection(resolved, 'safe-promise');
  const privacy1 = getCmsSection(resolved, 'privacy-1');
  const privacy2 = getCmsSection(resolved, 'privacy-2');
  const privacy3 = getCmsSection(resolved, 'privacy-3');
  const privacy4 = getCmsSection(resolved, 'privacy-4');
  const terms1 = getCmsSection(resolved, 'terms-1');
  const terms2 = getCmsSection(resolved, 'terms-2');
  const terms3 = getCmsSection(resolved, 'terms-3');
  const disclaimer1 = getCmsSection(resolved, 'disclaimer-1');
  const disclaimerFeatures = getCmsSection(resolved, 'disclaimer-features');
  const disclaimerUrgent = getCmsSection(resolved, 'disclaimer-urgent');
  const compliance1 = getCmsSection(resolved, 'compliance-1');
  const complianceRights = getCmsSection(resolved, 'compliance-rights');
  const compliance2 = getCmsSection(resolved, 'compliance-2');
  const compliance3 = getCmsSection(resolved, 'compliance-3');

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (onNavigate) {
      onNavigate('settings');
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 lg:p-10 pb-32 space-y-8 bg-background min-h-screen text-left">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="p-2.5 rounded-2xl bg-white border border-gray-100 hover:bg-gray-50 shadow-xs cursor-pointer text-gray-600 transition-colors"
            title={resolved.primaryCtaText || 'Go Back'}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-[10px] font-black uppercase tracking-wider mb-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{resolved.badge}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-black text-gray-800">
              {resolved.heroTitle}
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 font-medium whitespace-pre-line">
              {resolved.heroSubtitle}
            </p>
          </div>
        </div>
        {isSuperAdmin && onEditPage && (
          <button
            type="button"
            onClick={onEditPage}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold border-none cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
          >
            <Edit3 className="w-3.5 h-3.5 text-teal-400" />
            <span>Edit Page</span>
          </button>
        )}
      </header>

      <div className="flex gap-2 overflow-x-auto border-b border-gray-200 pb-2">
        {[
          { id: 'privacy', label: tabLabelParts[0] || 'Privacy Policy', icon: Lock },
          { id: 'terms', label: tabLabelParts[1] || 'Terms of Use', icon: Scale },
          { id: 'disclaimer', label: tabLabelParts[2] || 'Medical Disclaimer', icon: Shield },
          { id: 'compliance', label: tabLabelParts[3] || 'Child Privacy & Data Control', icon: Globe },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveTab(tab.id as 'terms' | 'privacy' | 'disclaimer' | 'compliance')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider whitespace-nowrap cursor-pointer transition-all ${
                activeTab === tab.id
                  ? 'bg-primary text-white shadow-md shadow-primary/20'
                  : 'bg-card text-gray-600 border border-white hover:bg-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="bg-card p-6 sm:p-10 rounded-[36px] border border-white shadow-sm space-y-8 max-w-4xl text-gray-700 leading-relaxed text-sm">
        <div className="bg-primary/5 border border-primary/20 rounded-2xl p-5 space-y-2">
          <h4 className="font-serif font-black text-gray-900 text-sm flex items-center gap-2">
            <span>🌟</span> {safePromise.heading}
          </h4>
          <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
            {safePromise.body}
          </p>
        </div>

        {activeTab === 'privacy' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-black text-gray-900 mb-2">{privacy1.heading}</h2>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-4">{tabMeta.body || 'Last Updated: October 2026'}</p>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed whitespace-pre-line">
                {privacy1.body}
              </p>
            </div>

            <div className="space-y-3 bg-white p-5 rounded-2xl border border-gray-100">
              <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary" />
                {privacy2.heading}
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
                {privacy2.body}
              </p>
            </div>

            <div className="space-y-3 bg-white p-5 rounded-2xl border border-gray-100">
              <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary" />
                {privacy3.heading}
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
                {privacy3.body}
              </p>
              <div className="pt-2 border-t border-gray-100 text-xs text-gray-700 space-y-1">
                <p className="font-semibold text-gray-900">Advertising Cookie Controls:</p>
                <p>
                  Opt out of personalized Google ads via{' '}
                  <a
                    href="https://www.google.com/settings/ads"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary font-bold underline"
                  >
                    Google Ads Settings
                  </a>{' '}
                  or manage third-party vendor cookies at{' '}
                  <a
                    href="https://www.aboutads.info/choices/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary font-bold underline"
                  >
                    AboutAds.info Choices
                  </a>
                  .
                </p>
              </div>
            </div>

            {privacy4.heading && (
              <div className="space-y-3 bg-white p-5 rounded-2xl border border-gray-100">
                <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                  {privacy4.heading}
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
                  {privacy4.body}
                </p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'terms' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-black text-gray-900 mb-2">{terms1.heading}</h2>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed whitespace-pre-line">
                {terms1.body}
              </p>
            </div>

            <div className="space-y-3 bg-white p-5 rounded-2xl border border-gray-100">
              <h3 className="font-bold text-gray-900 text-base">{terms2.heading}</h3>
              <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
                {terms2.body}
              </p>
            </div>

            <div className="space-y-3 bg-white p-5 rounded-2xl border border-gray-100">
              <h3 className="font-bold text-gray-900 text-base">{terms3.heading}</h3>
              <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
                {terms3.body}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'disclaimer' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-black text-gray-900 mb-2">{disclaimer1.heading}</h2>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed whitespace-pre-line">
                {disclaimer1.body}
              </p>
            </div>

            {disclaimerFeatures.heading && (
              <div className="space-y-3 bg-white p-5 rounded-2xl border border-gray-100">
                <h3 className="font-bold text-gray-900 text-base">{disclaimerFeatures.heading}</h3>
                <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
                  {disclaimerFeatures.body}
                </p>
              </div>
            )}

            <div className="bg-sky-50 border border-sky-100 p-6 rounded-2xl text-sky-900 space-y-3 text-xs">
              <p className="font-bold flex items-center gap-2 text-sky-700">
                <span>⚠️</span> {disclaimerUrgent.heading}
              </p>
              {parseCmsParagraphs(disclaimerUrgent.body).map((para) => (
                <p key={para.slice(0, 32)} className="leading-relaxed">
                  {para}
                </p>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'compliance' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-black text-gray-900 mb-2">{compliance1.heading}</h2>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed whitespace-pre-line">
                {compliance1.body}
              </p>
            </div>

            {complianceRights.heading && (
              <div className="space-y-3 bg-white p-5 rounded-2xl border border-gray-100 text-xs text-gray-600 leading-relaxed">
                <p className="font-bold text-gray-900 text-sm">{complianceRights.heading}</p>
                <p className="whitespace-pre-line">{complianceRights.body}</p>
              </div>
            )}

            <div className="space-y-3 bg-white p-5 rounded-2xl border border-gray-100 text-xs text-gray-600 leading-relaxed">
              <p className="font-bold text-gray-900 text-sm">{compliance2.heading}</p>
              <p className="whitespace-pre-line">{compliance2.body}</p>
            </div>

            <div className="space-y-3 bg-white p-5 rounded-2xl border border-gray-100 text-xs text-gray-600 leading-relaxed">
              <p className="font-bold text-gray-900 text-sm">{compliance3.heading}</p>
              <p className="whitespace-pre-line">{compliance3.body}</p>
            </div>
          </div>
        )}

        {(resolved.extraSections.length > 0 || resolved.footerNotice) && (
          <div className="space-y-4 pt-4 border-t border-gray-200/70">
            {resolved.extraSections.map((sec) => (
              <div key={`${sec.heading}-${sec.body.slice(0, 24)}`} className="bg-white p-5 rounded-2xl border border-gray-100 space-y-2">
                {sec.tag && <span className="text-[10px] font-black uppercase tracking-wider text-primary block">{sec.tag}</span>}
                <h3 className="font-bold text-gray-900 text-base">{sec.heading}</h3>
                <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">{sec.body}</p>
              </div>
            ))}
            {resolved.footerNotice && (
              <p className="text-xs text-gray-500 font-medium text-center pt-1">{resolved.footerNotice}</p>
            )}
          </div>
        )}
      </div>

      <UniversalFooter onNavigate={onNavigate || (() => undefined)} activeScreen="legal-terms" />
    </div>
  );
};
