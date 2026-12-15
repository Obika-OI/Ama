import React, { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  HelpCircle,
  Mic,
  Moon,
  Printer,
  Share2,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import { motion } from 'motion/react';
import { type BlogArticle, BLOG_ARTICLES } from '../constants/blogArticles';
import { safeExternalUrl } from '../utils/helpers';
import { buildCanonicalUrl, useSEO } from '../utils/seo';
import { AdSenseBanner } from './AdSenseBanner';
import { UniversalFooter } from './UniversalFooter';

interface BlogArticleDetailProps {
  article: BlogArticle;
  onBack: () => void;
  onSelectArticle: (article: BlogArticle) => void;
  onNavigateApp: (screen: string) => void;
  isPremium?: boolean;
  articles?: BlogArticle[];
  isSuperAdmin?: boolean;
  onEditArticle?: (article: BlogArticle) => void;
}

export const BlogArticleDetail: React.FC<BlogArticleDetailProps> = ({
  article,
  onBack,
  onSelectArticle,
  onNavigateApp,
  isPremium = false,
  articles = BLOG_ARTICLES,
  isSuperAdmin = false,
  onEditArticle,
}) => {
  const [copied, setCopied] = useState(false);
  const [readingProgress, setReadingProgress] = useState(0);

  useSEO({
    title: `${article.seoTitle} | Ama Baby`,
    description: article.metaDescription,
    robots: 'index, follow',
    ogType: 'article',
    ogTitle: article.title,
    ogDescription: article.metaDescription,
    publishedTime: new Date(article.publishedDate).toISOString(),
    canonicalUrl: buildCanonicalUrl(`/blog/${article.slug}`),
  });

  useEffect(() => {
    const handleScroll = () => {
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const currentProgress = (window.scrollY / totalHeight) * 100;
        setReadingProgress(Math.min(100, Math.max(0, currentProgress)));
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const scriptId = `json-ld-article-${article.id}`;
    let scriptElement = document.getElementById(scriptId) as HTMLScriptElement | null;

    if (!scriptElement) {
      scriptElement = document.createElement('script');
      scriptElement.id = scriptId;
      scriptElement.type = 'application/ld+json';
      document.head.appendChild(scriptElement);
    }

    const schemaData = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BlogPosting',
          headline: article.title,
          description: article.metaDescription,
          datePublished: new Date(article.publishedDate).toISOString(),
          dateModified: new Date(article.updatedDate).toISOString(),
          author: { '@type': 'Organization', name: 'Ama Baby', url: window.location.origin },
          publisher: {
            '@type': 'Organization',
            name: 'Ama Baby',
            url: window.location.origin,
            logo: {
              '@type': 'ImageObject',
              url: `${window.location.origin}/assets/aistudio/Untitled_design_20261103_062723_0000_e46b1476.png`,
            },
          },
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': `${window.location.origin}#article=${article.slug}`,
          },
          keywords: article.tags.join(', '),
          articleSection: article.category,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: window.location.origin },
            { '@type': 'ListItem', position: 2, name: 'Blog', item: `${window.location.origin}#blog` },
            { '@type': 'ListItem', position: 3, name: article.title, item: `${window.location.origin}#article=${article.slug}` },
          ],
        },
        ...(article.faq.length > 0
          ? [
              {
                '@type': 'FAQPage',
                mainEntity: article.faq.map((item) => ({
                  '@type': 'Question',
                  name: item.question,
                  acceptedAnswer: { '@type': 'Answer', text: item.answer },
                })),
              },
            ]
          : []),
      ],
    };

    scriptElement.textContent = JSON.stringify(schemaData);

    return () => {
      const el = document.getElementById(scriptId);
      if (el) el.remove();
    };
  }, [article]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleShare = async () => {
    const url = `${window.location.origin}${window.location.pathname}#article=${article.slug}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: article.title, text: article.metaDescription, url });
      } catch {
        copyToClipboard(url);
      }
    } else {
      copyToClipboard(url);
    }
  };

  const relatedArticles = useMemo(() => {
    const sourceList = articles.length > 0 ? articles : BLOG_ARTICLES;
    return sourceList.filter(
      (a) => a.id !== article.id && (article.relatedSlugs.includes(a.slug) || a.category === article.category)
    ).slice(0, 3);
  }, [article, articles]);

  const toolBridge = useMemo(() => {
    if (article.category === 'Sleep') {
      return {
        title: 'Track Sleep & Predict Optimal Nap Windows',
        desc: 'Log wake times with 1-tap and let Ama calculate exact subsequent wake windows automatically.',
        actionLabel: 'Open Sleep & Nap Tracker',
        icon: <Moon className="w-5 h-5 text-sky-500" />,
        screen: 'sleep',
      };
    }
    if (article.category === 'Nutrition') {
      return {
        title: 'Generate Personalized 7-Day Solid Meal Plans',
        desc: 'Explore age-appropriate baby recipes, iron trackers, and 100 First Foods allergen checklists in Ama.',
        actionLabel: 'Open Solid Food & Recipe Hub',
        icon: <Utensils className="w-5 h-5 text-emerald-500" />,
        screen: 'recipes',
      };
    }
    if (article.category === 'Health & Safety') {
      return {
        title: 'Check CDC/WHO Vaccine Schedules & Diaper Health',
        desc: 'Log immunizations, check normal stool color milestones, and keep a clean pediatric health record.',
        actionLabel: 'Open Health & Journal Hub',
        icon: <ShieldCheck className="w-5 h-5 text-sky-500" />,
        screen: 'journal',
      };
    }
    return {
      title: 'Analyze Baby Cries with Acoustic AI Guidance',
      desc: 'Differentiate hunger, fatigue, gas, and discomfort sounds with acoustic feedback and care timers.',
      actionLabel: 'Try Acoustic Cry Analyzer',
      icon: <Mic className="w-5 h-5 text-purple-500" />,
      screen: 'cry-analyzer',
    };
  }, [article.category]);

  return (
    <article className="min-h-screen bg-background text-foreground text-left font-sans selection:bg-primary/20 pb-32">
      <div className="fixed top-0 left-0 w-full h-1.5 bg-gray-100 z-50">
        <motion.div className="h-full bg-primary transition-all duration-150" style={{ width: `${readingProgress}%` }} />
      </div>

      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-gray-100 px-4 sm:px-8 py-3.5 shadow-sm">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors cursor-pointer border-none"
          >
            <ArrowLeft className="w-4 h-4 text-gray-600" />
            <span>Back to Blog</span>
          </button>

          <div className="flex items-center gap-2">
            {isSuperAdmin && onEditArticle && (
              <button
                type="button"
                onClick={() => onEditArticle(article)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer border-none shadow-xs"
              >
                <Edit3 className="w-3.5 h-3.5 text-teal-400" />
                <span>Edit Article</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void handleShare();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold transition-colors cursor-pointer border-none"
              title="Share article"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
              <span>{copied ? 'Link Copied!' : 'Share'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors cursor-pointer border-none"
              title="Print article"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 space-y-8">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[11px] font-bold text-gray-500 overflow-x-auto whitespace-nowrap pb-1">
          <button
            type="button"
            onClick={() => onNavigateApp('landing')}
            className="hover:text-primary transition-colors cursor-pointer border-none bg-transparent p-0"
          >
            Home
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <button
            type="button"
            onClick={onBack}
            className="hover:text-primary transition-colors cursor-pointer border-none bg-transparent p-0"
          >
            Blog
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <span className="text-primary truncate max-w-[200px] sm:max-w-xs">{article.category}</span>
        </nav>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-primary text-white text-[10px] font-black uppercase tracking-wider">
              {article.category}
            </span>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-gray-100 text-gray-700 text-[10px] font-bold">
              <Clock className="w-3 h-3 text-gray-500" />
              {article.readTime}
            </span>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-[10px] font-bold">
              <BookOpen className="w-3 h-3 text-primary" />
              Blog Article
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-serif font-black text-gray-900 leading-tight tracking-tight">
            {article.title}
          </h1>

          <p className="text-base sm:text-lg text-gray-600 leading-relaxed font-normal">{article.excerpt}</p>

          <div className="p-4 sm:p-5 rounded-3xl bg-white border border-gray-200/80 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-xl shrink-0">
                📖
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-gray-900">Ama Baby Editorial</span>
                  <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                </div>
                <p className="text-xs text-gray-500 font-medium">Engaging Stories, Real Science &amp; Everyday Family Wisdom</p>
                <div className="flex items-center gap-3 text-[10px] text-gray-400 mt-1 font-medium">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Published: {article.publishedDate}
                  </span>
                  <span>•</span>
                  <span>Updated: {article.updatedDate}</span>
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right border-t sm:border-t-0 sm:border-l border-gray-100 pt-2 sm:pt-0 sm:pl-4 w-full sm:w-auto">
              <span className="text-[10px] font-black text-primary uppercase tracking-wider block">Parenting Read</span>
              <span className="text-xs font-semibold text-gray-700 block">Informative &amp; Relatable</span>
            </div>
          </div>
        </div>

        <section
          aria-labelledby="key-takeaways"
          className="p-6 rounded-3xl bg-gradient-to-br from-sky-500/10 via-sky-500/5 to-transparent border border-sky-500/20 space-y-3"
        >
          <div className="flex items-center gap-2 text-sky-900 font-serif font-black text-sm uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-sky-600" />
            <span id="key-takeaways">Highlights From This Article</span>
          </div>
          <ul className="space-y-2">
            {article.keyTakeaways.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-800 font-medium leading-relaxed">
                <Check className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </section>

        <AdSenseBanner isPremium={isPremium} slotId="8472910384" className="my-6" />

        <div className="prose prose-slate max-w-none prose-p:text-gray-700 prose-headings:font-serif prose-headings:text-gray-900 prose-strong:text-gray-900 prose-strong:font-bold">
          <ReactMarkdown
            components={{
              h2: ({ children }) => (
                <h2 className="text-xl sm:text-2xl font-serif font-black text-gray-900 mt-10 mb-4 tracking-tight leading-snug">
                  {children}
                </h2>
              ),
              h3: ({ children }) => (
                <h3 className="text-base sm:text-lg font-serif font-bold text-gray-800 mt-6 mb-2 tracking-tight leading-snug">
                  {children}
                </h3>
              ),
              p: ({ children }) => <p className="text-sm sm:text-base text-gray-700 my-4 leading-relaxed font-normal">{children}</p>,
              blockquote: ({ children }) => (
                <blockquote className="border-l-4 border-primary bg-primary/5 p-4 rounded-r-2xl my-6 text-sm text-gray-800 font-semibold italic">
                  {children}
                </blockquote>
              ),
              ul: ({ children }) => <ul className="ml-4 list-disc space-y-1.5 my-3">{children}</ul>,
              ol: ({ children }) => <ol className="ml-4 list-decimal space-y-1.5 my-3">{children}</ol>,
              li: ({ children }) => <li className="text-sm sm:text-base text-gray-700 leading-relaxed font-normal">{children}</li>,
              hr: () => <hr className="my-8 border-gray-200/80" />,
              table: ({ children }) => (
                <div className="overflow-x-auto my-6 rounded-2xl border border-gray-200">
                  <table className="w-full text-left text-xs border-collapse">{children}</table>
                </div>
              ),
              thead: ({ children }) => <thead className="bg-gray-50 border-b border-gray-200">{children}</thead>,
              tr: ({ children }) => <tr className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors">{children}</tr>,
              th: ({ children }) => (
                <th className="px-4 py-3 font-black text-gray-900 uppercase tracking-wider text-[11px]">{children}</th>
              ),
              td: ({ children }) => <td className="px-4 py-3.5 text-gray-700 font-medium">{children}</td>,
              a: ({ href, children }) => {
                const validated = safeExternalUrl(href);
                if (!validated) return <span>{children}</span>;
                return (
                  <a href={validated} target="_blank" rel="noopener noreferrer" className="text-primary underline hover:text-primary/80">
                    {children}
                  </a>
                );
              },
            }}
          >
            {article.content}
          </ReactMarkdown>
        </div>

        <section className="p-6 rounded-3xl bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 my-8">
          <div className="space-y-1.5 max-w-md">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-white shadow-sm">{toolBridge.icon}</div>
              <h3 className="font-serif font-black text-base text-gray-900">{toolBridge.title}</h3>
            </div>
            <p className="text-xs text-gray-600 leading-relaxed font-medium">{toolBridge.desc}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateApp(toolBridge.screen)}
            className="px-5 py-3 rounded-2xl bg-primary hover:bg-primary/95 text-white text-xs font-black uppercase tracking-wider shadow-md shadow-primary/20 transition-all cursor-pointer border-none shrink-0 flex items-center gap-2"
          >
            <span>{toolBridge.actionLabel}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </section>

        {article.faq && article.faq.length > 0 && (
          <section aria-labelledby="faq-heading" className="space-y-4 pt-6 border-t border-gray-200">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-primary" />
              <h2 id="faq-heading" className="font-serif font-black text-xl text-gray-900">
                Commonly Asked Parenting Questions
              </h2>
            </div>

            <div className="space-y-4">
              {article.faq.map((item) => (
                <article key={item.question} className="rounded-2xl border border-gray-200 bg-white p-5 space-y-2.5 shadow-2xs text-left">
                  <h3 className="font-serif font-black text-sm sm:text-base text-gray-900 flex items-start gap-2">
                    <span className="text-primary font-bold text-xs uppercase px-2 py-0.5 rounded-md bg-primary/10 shrink-0 mt-0.5">Q</span>
                    <span>{item.question}</span>
                  </h3>
                  <div className="pl-6 text-xs sm:text-sm text-gray-600 leading-relaxed font-normal border-l-2 border-primary/20 ml-1">
                    {item.answer}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-4">
          <span className="text-xs font-bold text-gray-400">Related Topics:</span>
          {article.tags.map((tag) => (
            <span key={tag} className="px-3 py-1 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold hover:bg-gray-200 transition-colors">
              #{tag}
            </span>
          ))}
        </div>

        <AdSenseBanner isPremium={isPremium} slotId="9582048123" className="my-6" />

        {relatedArticles.length > 0 && (
          <section className="space-y-4 pt-8 border-t border-gray-200">
            <h3 className="font-serif font-black text-xl text-gray-900">Related Blog Articles</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {relatedArticles.map((rel) => (
                <button
                  type="button"
                  key={rel.id}
                  onClick={() => {
                    onSelectArticle(rel);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="p-4 rounded-2xl bg-white border border-gray-200/80 hover:border-primary/40 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between space-y-3 group text-left"
                >
                  <div className="space-y-2">
                    <span className="text-[10px] font-black uppercase text-primary tracking-wider block">{rel.category}</span>
                    <h4 className="font-serif font-bold text-sm text-gray-900 group-hover:text-primary transition-colors line-clamp-2 leading-snug">
                      {rel.title}
                    </h4>
                    <p className="text-xs text-gray-500 line-clamp-2 font-normal">{rel.excerpt}</p>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-gray-400 font-semibold pt-2 border-t border-gray-100 w-full">
                    <span>{rel.readTime}</span>
                    <span className="text-primary font-bold group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5">
                      Read Article <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        <UniversalFooter onNavigate={onNavigateApp} activeScreen="blog-article" className="-mx-4 sm:-mx-6" />
      </main>
    </article>
  );
};
