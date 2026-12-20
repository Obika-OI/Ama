import blogArticlesData from './data/blogArticles.json';

export interface BlogArticle {
  id: string;
  slug: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  category: 'Sleep' | 'Nutrition' | 'Development' | 'Health & Safety' | 'Parenting';
  readTime: string;
  publishedDate: string;
  updatedDate: string;
  excerpt: string;
  tags: string[];
  keyTakeaways: string[];
  content: string;
  faq: {
    question: string;
    answer: string;
  }[];
  relatedSlugs: string[];
}

export const BLOG_ARTICLES: BlogArticle[] = blogArticlesData as BlogArticle[];