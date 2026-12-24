import questsData from './constants/data/quests.json';
import { Activity } from './types';
import { STANDARD_RECIPES } from './constants/standardRecipes';

export { STANDARD_RECIPES };

export const THEME = {
  primary: '#37b1f5', // Sky blue (water)
  secondary: '#FFD6E8', // Soft Pastel Pink
  accent: '#0ea5e9', // Accent Blue
  background: '#D2E9F9', // Light Blue background
  card: '#FFD6E8', // Soft Pastel Pink Cards
  text: '#2D3436',
  muted: '#636E72',
  fontSerif: '"Playfair Display", serif',
};

export const QUEST_POOL: Activity[] = questsData as Activity[];

export const DEFAULT_ACTIVITIES: Activity[] = QUEST_POOL.slice(0, 3);

export const DEFAULT_REMINDERS: any[] = [];

// Default Standard Reference Libraries
export const STANDARD_MEALS = STANDARD_RECIPES;
export const DEFAULT_ACTIVITIES_LIST = DEFAULT_ACTIVITIES;
export const DEFAULT_REMINDERS_LIST = DEFAULT_REMINDERS;

// Backward-compatible exports
export const MOCK_MEALS = STANDARD_RECIPES;
export const MOCK_ACTIVITIES = DEFAULT_ACTIVITIES;
export const MOCK_REMINDERS = DEFAULT_REMINDERS;
