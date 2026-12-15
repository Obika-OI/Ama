import { Meal, Activity } from './types';

export const STANDARD_RECIPES: Meal[] = [];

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

export const QUEST_POOL: Activity[] = [
  {
    id: 'q-tummy-1',
    title: 'Tummy Time Explorer',
    description: 'Place a bright cloth or rattle just within reach during supervised tummy time to build neck and shoulder strength.',
    points: 20,
    category: 'physical',
    isCompleted: false,
    icon: '🤸',
  },
  {
    id: 'q-peekaboo-2',
    title: 'Peek-a-Boo Connections',
    description: 'Play gentle peek-a-boo with your hands or a soft scarf to nurture object permanence and joyful eye contact.',
    points: 15,
    category: 'social',
    isCompleted: false,
    icon: '🙈',
  },
  {
    id: 'q-sensory-3',
    title: 'Texture Basket Discovery',
    description: 'Let baby safely touch contrasting household textures like a wooden spoon, soft cotton cloth, and smooth silicone cup.',
    points: 20,
    category: 'sensory',
    isCompleted: false,
    icon: '🧸',
  },
  {
    id: 'q-vocal-4',
    title: 'Babble & Echo Chat',
    description: 'Pause and repeat back baby’s coos and babbles during diaper changes or feeding to build conversational turn-taking.',
    points: 15,
    category: 'social',
    isCompleted: false,
    icon: '🗣️',
  },
  {
    id: 'q-visual-5',
    title: 'Slow Tracking Arc',
    description: 'Hold a high-contrast toy 10 inches from baby’s face and slowly move it left to right to encourage smooth eye tracking.',
    points: 15,
    category: 'cognitive',
    isCompleted: false,
    icon: '👀',
  },
  {
    id: 'q-rhythm-6',
    title: 'Lullaby & Sway',
    description: 'Sing a familiar song while swaying gently or clapping baby’s hands together to build rhythm and bonding.',
    points: 15,
    category: 'sensory',
    isCompleted: false,
    icon: '🎶',
  },
  {
    id: 'q-grasp-7',
    title: 'Reach & Grasp Practice',
    description: 'Offer a lightweight ring or clean wooden spoon near baby’s palm to encourage intentional reaching and finger grasp.',
    points: 20,
    category: 'physical',
    isCompleted: false,
    icon: '✋',
  },
  {
    id: 'q-mirror-8',
    title: 'Mirror Smile Time',
    description: 'Hold baby in front of a baby-safe mirror and name eyes, nose, and smiles together.',
    points: 15,
    category: 'social',
    isCompleted: false,
    icon: '🪞',
  },
  {
    id: 'q-kick-9',
    title: 'Bicycle Kick Play',
    description: 'Gently cycle baby’s legs during awake mat time while counting aloud to ease tummy gas and engage leg muscles.',
    points: 20,
    category: 'physical',
    isCompleted: false,
    icon: '🦶',
  },
  {
    id: 'q-hide-10',
    title: 'Under-the-Cloth Surprise',
    description: 'Partially cover a favorite toy with a light cloth and celebrate when baby pulls or looks under to find it.',
    points: 25,
    category: 'cognitive',
    isCompleted: false,
    icon: '🧣',
  },
  {
    id: 'q-sound-11',
    title: 'Gentle Sound Localization',
    description: 'Shake a soft rattle softly to one side and let baby turn their head to discover where the sound comes from.',
    points: 20,
    category: 'sensory',
    isCompleted: false,
    icon: '🔔',
  },
  {
    id: 'q-nature-12',
    title: 'Window & Breeze Watch',
    description: 'Carry baby near an open window or shaded porch to point out leaves, sunlight patterns, and outdoor sounds.',
    points: 15,
    category: 'cognitive',
    isCompleted: false,
    icon: '🌿',
  },
];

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
