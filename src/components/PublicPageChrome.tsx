import React from 'react';
import { ArrowLeft, Edit3 } from 'lucide-react';
import type { CmsPageSection } from '../utils/cmsSeeds';

const AMA_LOGO_SRC = '/assets/aistudio/Untitled_design_20261103_062723_0000_e46b1476.png';

interface PublicPageHeaderProps {
  backLabel: string;
  onBack: () => void;
  brandTitle?: string;
  maxWidthClass?: string;
  headerBgClass?: string;
  isSuperAdmin?: boolean;
  onEditPage?: () => void;
}

export const PublicPageHeader: React.FC<PublicPageHeaderProps> = ({
  backLabel,
  onBack,
  brandTitle = 'Ama Baby',
  maxWidthClass = 'max-w-4xl',
  headerBgClass = 'bg-white/90',
  isSuperAdmin,
  onEditPage,
}) => {
  return (
    <header className={`sticky top-0 z-40 ${headerBgClass} backdrop-blur-md border-b border-gray-100 px-4 py-2 sm:px-8`}>
      <div className={`${maxWidthClass} mx-auto flex items-center justify-between`}>
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-slate-600 hover:text-slate-900 font-bold text-xs uppercase tracking-wider bg-transparent border-none cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </button>
        <div className="flex items-center gap-0">
          <img
            src={AMA_LOGO_SRC}
            alt="Ama Baby Logo"
            className="w-24 h-auto object-contain shrink-0 bg-transparent shadow-none"
          />
          <span className="font-serif font-black text-gray-900 text-base tracking-tight">{brandTitle}</span>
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
  );
};

interface CmsExtraSectionsProps {
  extraSections: CmsPageSection[];
  footerNotice?: string;
}

export const CmsExtraSections: React.FC<CmsExtraSectionsProps> = ({ extraSections, footerNotice }) => {
  if (extraSections.length === 0 && !footerNotice) return null;
  return (
    <section className="space-y-4">
      {extraSections.map((sec) => (
        <div
          key={`${sec.heading}-${sec.body.slice(0, 24)}`}
          className="bg-white rounded-3xl border border-gray-100 p-6 sm:p-8 shadow-xs space-y-2"
        >
          {sec.tag && <span className="text-[10px] font-black uppercase tracking-wider text-primary block">{sec.tag}</span>}
          <h2 className="font-serif font-black text-lg text-slate-900">{sec.heading}</h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">{sec.body}</p>
        </div>
      ))}
      {footerNotice && (
        <div className="rounded-2xl bg-slate-100 border border-slate-200 px-5 py-3 text-xs text-slate-600 font-medium text-center">
          {footerNotice}
        </div>
      )}
    </section>
  );
};
