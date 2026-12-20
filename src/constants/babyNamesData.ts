import babyNamesData from './data/babyNames.json';

export interface BabyNameEntry {
  id: string;
  name: string;
  meaning: string;
  significance: string;
  gender: 'Male' | 'Female' | 'Unisex';
  origin: string;
  language: string;
  pronunciation?: string;
  contributedBy?: string;
  authorId?: string;
  isPublic?: boolean;
  createdAt?: string;
}

export const INITIAL_GLOBAL_BABY_NAMES: BabyNameEntry[] = babyNamesData as BabyNameEntry[];
