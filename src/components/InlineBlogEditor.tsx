import React, { useState, useEffect } from 'react';
import { Trash2, BookOpen, Sparkles } from 'lucide-react';
import { type CmsArticleRecord } from '../utils/cms';
import { InlineEditorDrawer } from './InlineEditorShared';

interface InlineBlogEditorProps {
  isOpen: boolean;
  onClose: () => void;
  articleToEdit?: CmsArticleRecord | null;
  onSaveArticle: (articleData: Partial<CmsArticleRecord>) => Promise<boolean>;
  onDeleteArticle?: (articleId: string) => Promise<boolean>;
}

const CATEGORIES = ['Nutrition', 'Sleep', 'Development', 'Health & Safety', 'Parenting'];

export const InlineBlogEditor: React.FC<InlineBlogEditorProps> = ({
  isOpen,
  onClose,
  articleToEdit,
  onSaveArticle,
  onDeleteArticle,
}) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState('Nutrition');
  const [readTime, setReadTime] = useState('5 min read');
  const [authorName, setAuthorName] = useState('Ogoo (Ama Baby)');
  const [excerpt, setExcerpt] = useState('');
  const [contentText, setContentText] = useState('');
  const [keyTakeawaysText, setKeyTakeawaysText] = useState('');
  const [sourcesText, setSourcesText] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>('published');
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (articleToEdit) {
      setTitle(articleToEdit.title || '');
      setSubtitle(articleToEdit.subtitle || '');
      setCategory(articleToEdit.category || 'Nutrition');
      setReadTime(articleToEdit.readTime || '5 min read');
      setAuthorName(articleToEdit.authorName || 'Ogoo (Ama Baby)');
      setExcerpt(articleToEdit.excerpt || '');
      setContentText(Array.isArray(articleToEdit.content) ? articleToEdit.content.join('\n\n') : '');
      setKeyTakeawaysText(Array.isArray(articleToEdit.keyTakeaways) ? articleToEdit.keyTakeaways.join('\n') : '');
      setSourcesText(Array.isArray(articleToEdit.sources) ? articleToEdit.sources.join('\n') : '');
      setStatus(articleToEdit.status || 'published');
    } else {
      setTitle('');
      setSubtitle('');
      setCategory('Nutrition');
      setReadTime('5 min read');
      setAuthorName('Ogoo (Ama Baby)');
      setExcerpt('');
      setContentText('');
      setKeyTakeawaysText('');
      setSourcesText('');
      setStatus('published');
    }
    setStatusMessage(null);
  }, [isOpen, articleToEdit]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setStatusMessage({ type: 'error', text: 'Article title is required.' });
      return;
    }
    const paragraphs = contentText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (paragraphs.length === 0) {
      setStatusMessage({ type: 'error', text: 'Please add at least one paragraph of content.' });
      return;
    }

    setIsSaving(true);
    setStatusMessage(null);
    try {
      const takeaways = keyTakeawaysText
        .split('\n')
        .map((t) => t.trim().replace(/^[-•*]\s*/, ''))
        .filter(Boolean);
      const sources = sourcesText
        .split('\n')
        .map((s) => s.trim().replace(/^[-•*]\s*/, ''))
        .filter(Boolean);

      const articlePayload: Partial<CmsArticleRecord> = {
        id: articleToEdit?.id,
        title: title.trim(),
        subtitle: subtitle.trim(),
        category,
        readTime: readTime.trim() || '5 min read',
        authorName: authorName.trim() || 'Ogoo (Ama Baby)',
        excerpt: excerpt.trim() || subtitle.trim(),
        content: paragraphs,
        keyTakeaways: takeaways,
        sources,
        status,
      };

      const success = await onSaveArticle(articlePayload);
      if (success) {
        setStatusMessage({ type: 'success', text: 'Article published live!' });
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        setStatusMessage({ type: 'error', text: 'Failed to save article.' });
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Error saving article.' });
    } finally {
      setIsSaving(false);
    }
  };

  const [confirmDeletePending, setConfirmDeletePending] = useState(false);

  const handleDelete = async () => {
    if (!articleToEdit?.id || !onDeleteArticle) return;
    if (!confirmDeletePending) {
      setConfirmDeletePending(true);
      return;
    }
    setIsSaving(true);
    const success = await onDeleteArticle(articleToEdit.id);
    setIsSaving(false);
    setConfirmDeletePending(false);
    if (success) {
      setStatusMessage({ type: 'success', text: 'Article deleted.' });
      setTimeout(() => {
        onClose();
      }, 900);
    }
  };

  return (
    <InlineEditorDrawer
      icon={<BookOpen className="w-4 h-4" />}
      badgeText="Super Admin Blog Studio"
      title={articleToEdit ? 'Edit Article' : 'Write New Article'}
      statusMessage={statusMessage}
      formId="inline-blog-editor-form"
      isSaving={isSaving}
      savingLabel="Publishing..."
      submitLabel="Save & Publish"
      onClose={onClose}
      onSubmit={handleSubmit}
      secondaryAction={
        articleToEdit?.id && onDeleteArticle
          ? {
              icon: <Trash2 className="w-3.5 h-3.5" />,
              label: 'Delete',
              confirmLabel: 'Confirm Delete',
              confirmPending: confirmDeletePending,
              confirmClassName: 'bg-red-600 text-white border-red-600 hover:bg-red-700',
              idleClassName: 'text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border-red-200',
              onClick: handleDelete,
              onCancelConfirm: () => setConfirmDeletePending(false),
            }
          : undefined
      }
    >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="inlineblogeditor-field-1" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Category
              </label>
              <select id="inlineblogeditor-field-1"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-primary"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="inlineblogeditor-field-2" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Status
              </label>
              <select id="inlineblogeditor-field-2"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-primary"
              >
                <option value="published">Published (Live for all visitors)</option>
                <option value="draft">Draft (Saved privately)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="inlineblogeditor-field-3" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Article Title *
            </label>
            <input id="inlineblogeditor-field-3"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Navigating the 4-Month Sleep Regression Without Tears"
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-gray-900 focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label htmlFor="inlineblogeditor-field-4" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Subtitle / Hook
            </label>
            <input id="inlineblogeditor-field-4"
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Brief summary or hook displayed under the title"
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-medium text-gray-800 focus:outline-none focus:border-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="inlineblogeditor-field-5" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Author Byline
              </label>
              <input id="inlineblogeditor-field-5"
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="e.g. Ogoo (Ama Baby Editorial)"
                className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label htmlFor="inlineblogeditor-field-6" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Estimated Read Time
              </label>
              <input id="inlineblogeditor-field-6"
                type="text"
                value={readTime}
                onChange={(e) => setReadTime(e.target.value)}
                placeholder="e.g. 5 min read"
                className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label htmlFor="inlineblogeditor-field-7" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Key Takeaways (one per line)
            </label>
            <textarea id="inlineblogeditor-field-7"
              rows={3}
              value={keyTakeawaysText}
              onChange={(e) => setKeyTakeawaysText(e.target.value)}
              placeholder="• Watch for circadian transitions&#10;• Keep wake windows between 1.5 - 2 hours&#10;• Dim evening lights early"
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-medium text-gray-800 focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label htmlFor="inlineblogeditor-field-8" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Full Article Content * (separate paragraphs with blank lines)
            </label>
            <textarea id="inlineblogeditor-field-8"
              required
              rows={9}
              value={contentText}
              onChange={(e) => setContentText(e.target.value)}
              placeholder="Write your full guide here. Use double line breaks between paragraphs for clean formatting."
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-4 text-xs font-medium text-gray-800 focus:outline-none focus:border-primary leading-relaxed"
            />
          </div>

          <div>
            <label htmlFor="inlineblogeditor-field-9" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Sources & References (one per line)
            </label>
            <textarea id="inlineblogeditor-field-9"
              rows={2}
              value={sourcesText}
              onChange={(e) => setSourcesText(e.target.value)}
              placeholder="WHO Infant Feeding Guidelines 2024&#10;American Academy of Pediatrics Safe Sleep Recommendations"
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-medium text-gray-800 focus:outline-none focus:border-primary"
            />
          </div>
    </InlineEditorDrawer>
  );
};
