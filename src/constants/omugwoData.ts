import omugwoRecipesData from './data/omugwoData.json';

export interface PostpartumRecipe {
  id: string;
  title: string;
  traditionalName: string;
  category: 'Healing Soup' | 'Lactation Drink' | 'Herbal Tea' | 'Recovery Porridge';
  prepTime: string;
  keyHerbs: string[];
  healingBenefits: string;
  ingredients: string[];
  instructions: string[];
  recommendedTiming: string;
}

export interface VettedCaregiver {
  id: string;
  name: string;
  title: string;
  ageGroup: string;
  location: string;
  languages: string[];
  experienceYears: number;
  rating: number;
  reviewCount: number;
  availability: ('Daily' | 'Weekend' | 'Live-In' | 'Consultation')[];
  dailyRateNGN: number;
  coreServices: string[];
  vettingStatus: {
    identityVerified: boolean;
    backgroundCheckCleared: boolean;
    healthVetting: {
      verifiedHealthStatus: boolean;
      lastScreenedDate: string;
    };
    certifications: string[];
  };
  bio: string;
}

export interface CaregiverShiftEntry {
  id: string;
  caregiverId: string;
  caregiverName: string;
  startTime: string;
  endTime: string;
  handedOverTo: string;
  notes?: string;
  createdAt: string;
}

export interface NourishmentLogEntry {
  id: string;
  recipeId: string;
  title: string;
  category: string;
  benefits: string;
  loggedAt: string;
  notes: string;
}

export interface WisdomJournalEntry {
  id: string;
  authorName: string;
  authorRelation: string;
  category: 'Milestone' | 'Lullaby / Song' | 'Blessing / Prayer' | 'Cultural Story';
  title: string;
  content: string;
  language: string;
  audioDataUrl?: string;
  durationSec?: number;
  createdAt: string;
}

export interface GenerationalCaptureEntry {
  id: string;
  imageUrl: string;
  caption: string;
  detectedMoment: string;
  caregiverName: string;
  aiConfidence: number;
  createdAt: string;
}

export const TRADITIONAL_POSTPARTUM_RECIPES: PostpartumRecipe[] = omugwoRecipesData as PostpartumRecipe[];

export const INITIAL_VETTED_CAREGIVERS: VettedCaregiver[] = [];
