import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, RotateCcw, Plus, Trash2, CheckCircle2, AlertCircle, Loader2, Edit3, Search, ChevronDown, ChevronUp } from 'lucide-react';
import {
  CMS_PAGE_LABELS,
  DEFAULT_CMS_PAGE_SEEDS,
  MAX_CMS_SECTIONS,
  resolveCmsPage,
  type CmsPageId,
  type CmsPageOverride,
  type CmsPageSection,
} from '../utils/cms';
import { createSecureId } from '../utils/ids';

interface InlinePageEditorProps {
  pageId: CmsPageId;
  isOpen: boolean;
  onClose: () => void;
  cmsPages: Partial<Record<CmsPageId, CmsPageOverride>>;
  onSavePage: (pageId: CmsPageId, pageData: Omit<CmsPageOverride, 'updatedAt' | 'updatedBy'>) => Promise<boolean>;
  onResetPage?: (pageId: CmsPageId) => Promise<boolean>;
}

type EditableSection = CmsPageSection & { rowKey: string };

export const InlinePageEditor: React.FC<InlinePageEditorProps> = ({
  pageId,
  isOpen,
  onClose,
  cmsPages,
  onSavePage,
  onResetPage,
}) => {
  const [badge, setBadge] = useState('');
  const [heroTitle, setHeroTitle] = useState('');
  const [heroSubtitle, setHeroSubtitle] = useState('');
  const [primaryCtaText, setPrimaryCtaText] = useState('');
  const [footerNotice, setFooterNotice] = useState('');
  const [sections, setSections] = useState<EditableSection[]>([]);
  const [sectionFilter, setSectionFilter] = useState('');
  const [collapsedKeys, setCollapsedKeys] = useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const resolved = resolveCmsPage(pageId, cmsPages[pageId]);
    setBadge(resolved.badge);
    setHeroTitle(resolved.heroTitle);
    setHeroSubtitle(resolved.heroSubtitle);
    setPrimaryCtaText(resolved.primaryCtaText);
    setSections(resolved.sections.map((s) => ({ ...s, rowKey: createSecureId('sec') })));
    setFooterNotice(resolved.footerNotice);
    setSectionFilter('');
    setCollapsedKeys({});
    setStatusMessage(null);
  }, [isOpen, pageId, cmsPages]);

  const filteredSections = useMemo(() => {
    const q = sectionFilter.trim().toLowerCase();
    if (!q) return sections;
    return sections.filter((s) =>
      (s.id || '').toLowerCase().includes(q) ||
      (s.tag || '').toLowerCase().includes(q) ||
      s.heading.toLowerCase().includes(q) ||
      s.body.toLowerCase().includes(q)
    );
  }, [sections, sectionFilter]);

  if (!isOpen) return null;

  const handleAddSection = () => {
    if (sections.length >= MAX_CMS_SECTIONS) return;
    setSections((prev) => [
      ...prev,
      { tag: '', heading: 'New Section Heading', body: 'Add your informational guidance here.', rowKey: createSecureId('sec') },
    ]);
  };

  const handleRemoveSection = (rowKey: string) => {
    setSections((prev) => prev.filter((s) => s.rowKey !== rowKey));
  };

  const handleSectionChange = (rowKey: string, field: 'tag' | 'heading' | 'body', value: string) => {
    setSections((prev) =>
      prev.map((s) => (s.rowKey === rowKey ? { ...s, [field]: value } : s))
    );
  };

  const toggleCollapse = (rowKey: string) => {
    setCollapsedKeys((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }));
  };

  const handleCollapseAll = (collapsed: boolean) => {
    const next: Record<string, boolean> = {};
    for (const sec of sections) next[sec.rowKey] = collapsed;
    setCollapsedKeys(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!heroTitle.trim()) {
      setStatusMessage({ type: 'error', text: 'Hero title is required.' });
      return;
    }
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const cleanSections: CmsPageSection[] = sections
        .map((s) => {
          const out: CmsPageSection = {
            heading: s.heading.trim(),
            body: s.body.trim(),
          };
          if (s.id) out.id = s.id;
          if (s.tag && s.tag.trim()) out.tag = s.tag.trim();
          return out;
        })
        .filter((s) => s.heading.length > 0 || s.body.length > 0);

      const pageData = {
        pageId,
        badge: badge.trim(),
        heroTitle: heroTitle.trim(),
        heroSubtitle: heroSubtitle.trim(),
        primaryCtaText: primaryCtaText.trim() || 'Continue',
        sections: cleanSections,
        footerNotice: footerNotice.trim(),
      };

      const success = await onSavePage(pageId, pageData);
      if (success) {
        setStatusMessage({ type: 'success', text: 'Page updated live on the website!' });
        setTimeout(() => {
          onClose();
        }, 900);
      } else {
        setStatusMessage({ type: 'error', text: 'Failed to save page changes.' });
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Error saving page.' });
    } finally {
      setIsSaving(false);
    }
  };

  const [confirmResetPending, setConfirmResetPending] = useState(false);

  const handleResetToSeed = async () => {
    if (!confirmResetPending) {
      setConfirmResetPending(true);
      return;
    }
    if (onResetPage) {
      setIsSaving(true);
      try {
        const success = await onResetPage(pageId);
        if (success) {
          const seed = DEFAULT_CMS_PAGE_SEEDS[pageId];
          setBadge(seed.badge);
          setHeroTitle(seed.heroTitle);
          setHeroSubtitle(seed.heroSubtitle);
          setPrimaryCtaText(seed.primaryCtaText);
          setSections(seed.sections.map((s) => ({ ...s, rowKey: createSecureId('sec') })));
          setFooterNotice(seed.footerNotice);
          setStatusMessage({ type: 'success', text: 'Reset to default template.' });
        }
      } finally {
        setIsSaving(false);
        setConfirmResetPending(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200">
      <div className="w-full max-w-2xl h-full bg-white shadow-2xl flex flex-col border-l border-gray-200 text-left overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gray-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
              <Edit3 className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                Super Admin Full-Page Editor
              </span>
              <h3 className="text-base font-black text-gray-900 mt-0.5">
                Editing {CMS_PAGE_LABELS[pageId] || pageId}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-200/80 hover:bg-gray-300 flex items-center justify-center text-gray-600 border-none cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status banner */}
        {statusMessage && (
          <div
            className={`px-5 py-2.5 text-xs font-bold flex items-center gap-2 border-b ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-800 border-red-200'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Form Body */}
        <form id="inline-page-editor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Badge / Category Tag
            </label>
            <input
              type="text"
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder="Page eyebrow or badge"
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Hero Main Headline *
            </label>
            <textarea
              required
              rows={2}
              value={heroTitle}
              onChange={(e) => setHeroTitle(e.target.value)}
              placeholder="Main page headline"
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-primary resize-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Hero Subtitle / Intro Copy (Separate paragraphs with a blank line)
            </label>
            <textarea
              rows={4}
              value={heroSubtitle}
              onChange={(e) => setHeroSubtitle(e.target.value)}
              placeholder="Detailed description shown under the main headline"
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-medium text-gray-800 focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Primary Action Button Text
            </label>
            <input
              type="text"
              value={primaryCtaText}
              onChange={(e) => setPrimaryCtaText(e.target.value)}
              placeholder="e.g. Launch Free App Now"
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                All Page Copy &amp; Sections ({sections.length}/{MAX_CMS_SECTIONS})
              </label>
              <div className="flex items-center gap-3">
                {sections.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCollapseAll(false)}
                      className="text-[11px] font-semibold text-gray-500 hover:text-gray-800 bg-transparent border-none cursor-pointer"
                    >
                      Expand All
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCollapseAll(true)}
                      className="text-[11px] font-semibold text-gray-500 hover:text-gray-800 bg-transparent border-none cursor-pointer"
                    >
                      Collapse All
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleAddSection}
                  disabled={sections.length >= MAX_CMS_SECTIONS}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline bg-transparent border-none cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Custom Section</span>
                </button>
              </div>
            </div>

            {sections.length > 3 && (
              <div className="relative mb-3">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  value={sectionFilter}
                  onChange={(e) => setSectionFilter(e.target.value)}
                  placeholder="Find any section, heading, or text to edit..."
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-gray-700 focus:outline-none focus:border-primary"
                />
              </div>
            )}

            <div className="space-y-3">
              {filteredSections.map((section, idx) => {
                const isCollapsed = Boolean(collapsedKeys[section.rowKey]);
                return (
                  <div key={section.rowKey} className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 relative group">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <button
                        type="button"
                        onClick={() => toggleCollapse(section.rowKey)}
                        className="flex items-center gap-2 text-left bg-transparent border-none cursor-pointer p-0 flex-1 min-w-0"
                      >
                        {isCollapsed ? (
                          <ChevronDown className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                        ) : (
                          <ChevronUp className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                        )}
                        <span className="text-[10px] font-black uppercase text-gray-500 shrink-0">
                          {section.id ? section.id : `Section ${idx + 1}`}
                        </span>
                        {isCollapsed && section.heading && (
                          <span className="text-xs font-bold text-gray-700 truncate">
                            — {section.heading}
                          </span>
                        )}
                      </button>
                      {!section.id && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSection(section.rowKey)}
                          className="text-gray-400 hover:text-red-500 bg-transparent border-none cursor-pointer p-1"
                          title="Remove custom section"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {!isCollapsed && (
                      <>
                        <input
                          type="text"
                          value={section.tag || ''}
                          onChange={(e) => handleSectionChange(section.rowKey, 'tag', e.target.value)}
                          placeholder="Optional Label / Badge / Tag"
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-primary mb-2 focus:outline-none focus:border-primary"
                        />
                        <input
                          type="text"
                          value={section.heading}
                          onChange={(e) => handleSectionChange(section.rowKey, 'heading', e.target.value)}
                          placeholder="Section Heading"
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 mb-2 focus:outline-none focus:border-primary"
                        />
                        <textarea
                          rows={4}
                          value={section.body}
                          onChange={(e) => handleSectionChange(section.rowKey, 'body', e.target.value)}
                          placeholder="Section body text..."
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium text-gray-700 focus:outline-none focus:border-primary"
                        />
                      </>
                    )}
                  </div>
                );
              })}
              {filteredSections.length === 0 && (
                <p className="text-xs text-gray-400 italic text-center py-3 bg-gray-50/50 rounded-2xl border border-dashed border-gray-200">
                  {sectionFilter.trim()
                    ? 'No sections match that search.'
                    : 'No sections loaded yet. Tap "Add Custom Section" above to add paragraphs.'}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Footer Disclaimer / Notice
            </label>
            <textarea
              rows={2}
              value={footerNotice}
              onChange={(e) => setFooterNotice(e.target.value)}
              placeholder="e.g. Informational guidance only. Does not replace pediatric care."
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-medium text-gray-800 focus:outline-none focus:border-primary"
            />
          </div>
        </form>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-gray-100 bg-gray-50/90 flex items-center justify-between gap-3">
          {onResetPage ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isSaving}
                onClick={handleResetToSeed}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-bold border cursor-pointer disabled:opacity-50 transition-colors ${
                  confirmResetPending
                    ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
                    : 'text-gray-600 hover:text-gray-900 bg-white border-gray-200 hover:bg-gray-100'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{confirmResetPending ? 'Confirm Reset' : 'Reset Default'}</span>
              </button>
              {confirmResetPending && (
                <button
                  type="button"
                  onClick={() => setConfirmResetPending(false)}
                  className="px-2.5 py-2 rounded-xl text-xs font-semibold text-gray-600 bg-white border border-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          ) : <div />}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-2xl text-xs font-bold text-gray-600 bg-transparent hover:bg-gray-200/50 border-none cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="inline-page-editor-form"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider text-white bg-primary hover:bg-primary/90 shadow-md border-none cursor-pointer disabled:opacity-50 transition-all"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{isSaving ? 'Saving...' : 'Publish Live'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
