import richFoodArticlesData from './data/richFoodArticles.json';

export interface FoodArticle {
  intro: string;
  benefitsOrRisks: string;
  howToChooseAndWash: string;
  safetyChecklist: string[];
  faqs: { q: string; a: string }[];
}

export const RICH_FOOD_ARTICLES: Record<string, FoodArticle> = richFoodArticlesData as Record<string, FoodArticle>;
