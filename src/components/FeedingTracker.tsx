import { useState, useEffect } from 'react';
import { Timer, ChevronLeft, AlertCircle, Info, Check, Heart, PlusCircle, CheckCircle2, Lock, Flame, Dna, Shield, Search, ChevronRight, Edit3 } from 'lucide-react';
import { CircularProgress } from './CircularProgress';
import { motion, AnimatePresence } from 'motion/react';
import { COMMON_INGREDIENTS } from '../constants/babyData';
import { RICH_FOOD_ARTICLES } from '../constants/richFoodArticles';
import { THEME } from '../constants';
import { createSecureId } from '../utils/ids';
import {
  type FluidUnit,
  getStoredFluidUnit,
  setStoredFluidUnit,
  mlToDisplay,
  inputToMl,
  readNursingTimerState,
  writeNursingTimerState,
  computeNursingDisplaySeconds,
  type NursingTimerState,
} from '../utils/fluidUnits';
import {
  getCmsSection,
  parseCmsLines,
  parseCmsParagraphs,
  resolveCmsPage,
  type CmsPageOverride,
} from '../utils/cms';
import { buildCanonicalUrl, useSEO } from '../utils/seo';
import { setSafeJsonStorageItem } from '../utils/safeStorage';

const FOOD_BADGE_CLASS: Record<string, string> = {
  green: 'bg-primary/10 text-primary border-primary/20',
  amber: 'bg-gray-100 text-gray-700 border-gray-200',
  red: 'bg-sky-100 text-gray-800 border-sky-200'
};

const FOOD_BADGE_LABEL: Record<string, string> = {
  green: 'Safe to Serve',
  amber: 'Prepare with Caution',
  red: 'Avoid Under 12m'
};

const FOOD_ALERT_CLASS: Record<string, string> = {
  red: 'bg-sky-50 text-gray-800 border-sky-100',
  amber: 'bg-gray-50 text-gray-700 border-gray-200',
  green: 'bg-primary/5 text-primary border-primary/10'
};

const FOOD_DOT_CLASS: Record<string, string> = {
  green: 'bg-primary',
  amber: 'bg-sky-400',
  red: 'bg-sky-500'
};

const FOOD_ICON_CLASS: Record<string, string> = {
  green: 'text-emerald-500',
  amber: 'text-sky-500',
  red: 'text-sky-500'
};

const MEAL_ICON_BY_TYPE: Record<string, string> = {
  Breakfast: '🥣',
  Lunch: '🍲'
};

const DEFAULT_ALLERGEN_MATRIX = [
  { id: 'peanuts', name: 'Peanuts', status: 'Not Introduced', progressDay: 0 },
  { id: 'egg', name: 'Egg', status: 'Not Introduced', progressDay: 0 },
  { id: 'treenuts', name: 'Tree Nuts', status: 'Not Introduced', progressDay: 0 },
  { id: 'dairy', name: 'Dairy', status: 'Not Introduced', progressDay: 0 },
  { id: 'soy', name: 'Soy', status: 'Not Introduced', progressDay: 0 },
  { id: 'sesame', name: 'Sesame', status: 'Not Introduced', progressDay: 0 },
  { id: 'wheat', name: 'Wheat', status: 'Not Introduced', progressDay: 0 },
  { id: 'shellfish', name: 'Shellfish', status: 'Not Introduced', progressDay: 0 }
];

export const FeedingTracker = ({ 
  fluidMl, 
  fluidTarget, 
  onAddFluid,
  onRemoveFluid,
  onSetTarget, 
  scheduledMeals, 
  setScheduledMeals,
  onNavigate,
  allergenMatrix,
  setAllergenMatrix,
  loggedMeals,
  feedingLogs: propFeedingLogs,
  setFeedingLogs: propSetFeedingLogs,
  userRole = 'admin',
  initialTab,
  onTabChange,
  isAuthenticated = true,
  foodSafetyOverride,
  isSuperAdmin = false,
  onEditFoodSafety,
}: { 
  fluidMl: number; 
  fluidTarget: number; 
  onAddFluid: (amount?: number) => void;
  onRemoveFluid?: (amount: number) => void;
  onSetTarget: (target: number) => void; 
  scheduledMeals: any[]; 
  setScheduledMeals: (meals: any[]) => void;
  onNavigate: (screen: string, data?: any, autoOpenLog?: boolean) => void;
  allergenMatrix: any[];
  setAllergenMatrix: (matrix: any[]) => void;
  loggedMeals: any[];
  feedingLogs?: any[];
  setFeedingLogs?: React.Dispatch<React.SetStateAction<any[]>>;
  userRole?: string;
  initialTab?: 'today' | 'allergen' | 'guide';
  onTabChange?: (tab: 'today' | 'allergen' | 'guide') => void;
  isAuthenticated?: boolean;
  foodSafetyOverride?: CmsPageOverride;
  isSuperAdmin?: boolean;
  onEditFoodSafety?: () => void;
}) => {
  const [activeTab, setActiveTab] = useState<'today' | 'allergen' | 'guide'>(initialTab || 'today');

  useSEO(
    activeTab === 'guide'
      ? {
          title: 'Food & Allergen Safety Guide | Ama Baby',
          description:
            'Search baby-safe food textures, choking cut shapes, washing protocols, and careful 3-day infant allergen timing without signing in.',
          robots: 'index, follow',
          ogType: 'article',
          ogTitle: 'Food & Allergen Safety Guide | Ama Baby',
          ogDescription:
            'Open public food safety database for infants and toddlers: safe textures, cut shapes, and Top-9 allergen prep.',
          canonicalUrl: buildCanonicalUrl('/safety-guides'),
        }
      : {
          title: 'Feeding & Hydration Tracker | Ama Baby',
          description: 'Log nursing timers, bottles, hydration, and local weaning meals with Ama Baby.',
          robots: 'noindex, nofollow',
        }
  );

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleSelectTab = (tab: 'today' | 'allergen' | 'guide') => {
    if (!isAuthenticated && !isSuperAdmin && tab !== 'guide') {
      onNavigate('home');
      return;
    }
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  const [isEditingTarget, setIsEditingTarget] = useState(false);
  const [editTargetValue, setEditTargetValue] = useState(fluidTarget.toString());

  // Dedicated breastfeeding Left/Right interactive exclusive timers (persisted across navigation/reload)
  const [nursingState, setNursingState] = useState<NursingTimerState>(() => readNursingTimerState());
  const [timerTick, setTimerTick] = useState(() => Date.now());
  const computedTimers = computeNursingDisplaySeconds(nursingState, timerTick);
  const leftTimer = computedTimers.left;
  const rightTimer = computedTimers.right;
  const isLeftActive = nursingState.activeSide === 'left';
  const isRightActive = nursingState.activeSide === 'right';

  // Fluid unit toggle (ml / oz), synced across app
  const [fluidUnit, setFluidUnit] = useState<FluidUnit>(() => getStoredFluidUnit());

  useEffect(() => {
    const onUnitChange = (e: Event) => {
      const detail = (e as CustomEvent<FluidUnit>).detail;
      if (detail === 'ml' || detail === 'oz') setFluidUnit(detail);
    };
    const onTimerChange = (e: Event) => {
      const detail = (e as CustomEvent<NursingTimerState>).detail;
      if (detail) setNursingState(detail);
    };
    window.addEventListener('ama-fluid-unit-change', onUnitChange);
    window.addEventListener('ama-nursing-timer-change', onTimerChange);
    return () => {
      window.removeEventListener('ama-fluid-unit-change', onUnitChange);
      window.removeEventListener('ama-nursing-timer-change', onTimerChange);
    };
  }, []);

  const updateNursingState = (next: NursingTimerState) => {
    setNursingState(next);
    writeNursingTimerState(next);
    setTimerTick(Date.now());
  };

  const handleToggleFluidUnit = (nextUnit: FluidUnit) => {
    setFluidUnit(nextUnit);
    setStoredFluidUnit(nextUnit);
  };

  // Bottle logger state
  const [bottleInput, setBottleInput] = useState('');
  const [bottleType, setBottleType] = useState<'Pumped' | 'Formula'>('Pumped');

  // Local feeding history logs with exact timestamps (or lifted App state synced to Firestore)
  const [localFeedingLogs, setLocalFeedingLogs] = useState<any[]>(() => {
    const saved = localStorage.getItem('local_feeding_logs');
    return saved ? JSON.parse(saved) : [];
  });
  const feedingLogs = propFeedingLogs !== undefined ? propFeedingLogs : localFeedingLogs;
  const setFeedingLogs = propSetFeedingLogs || setLocalFeedingLogs;

  useEffect(() => {
    if (propFeedingLogs === undefined) {
      setSafeJsonStorageItem('local_feeding_logs', feedingLogs);
    }
  }, [feedingLogs, propFeedingLogs]);

  // Tick once per second while either nursing timer is active
  useEffect(() => {
    if (!nursingState.activeSide) return;
    const interval = setInterval(() => setTimerTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [nursingState.activeSide]);

  const handleStartLeft = () => {
    const current = computeNursingDisplaySeconds(nursingState);
    updateNursingState({
      leftAccum: current.left,
      rightAccum: current.right,
      activeSide: 'left',
      startedAtMs: Date.now(),
    });
  };

  const handleStartRight = () => {
    const current = computeNursingDisplaySeconds(nursingState);
    updateNursingState({
      leftAccum: current.left,
      rightAccum: current.right,
      activeSide: 'right',
      startedAtMs: Date.now(),
    });
  };

  const handlePauseTimers = () => {
    const current = computeNursingDisplaySeconds(nursingState);
    updateNursingState({
      leftAccum: current.left,
      rightAccum: current.right,
      activeSide: null,
      startedAtMs: null,
    });
  };

  const handleSaveNursingSession = () => {
    const current = computeNursingDisplaySeconds(nursingState);
    if (current.left === 0 && current.right === 0) return;
    const now = new Date();
    const newLog = {
      id: `nursing-${Date.now()}`,
      type: 'Nursing Session',
      leftDuration: current.left,
      rightDuration: current.right,
      timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      date: now.toLocaleDateString(),
      exactTime: now.toISOString()
    };
    setFeedingLogs([newLog, ...feedingLogs]);
    
    // Reset persisted timers
    updateNursingState({ leftAccum: 0, rightAccum: 0, activeSide: null, startedAtMs: null });
  };

  const handleSaveBottleLog = () => {
    const parsed = Number.parseFloat(bottleInput);
    const amountMl = inputToMl(parsed, fluidUnit);
    if (amountMl <= 0) return;
    const now = new Date();
    const newLog = {
      id: `bottle-${Date.now()}`,
      type: 'Bottle Feed',
      bottleType: bottleType,
      amount: amountMl,
      displayUnit: fluidUnit,
      timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      date: now.toLocaleDateString(),
      exactTime: now.toISOString()
    };
    setFeedingLogs([newLog, ...feedingLogs]);
    
    // Add amount (in ml) to total fluid intake
    onAddFluid(amountMl);

    // Reset input
    setBottleInput('');
  };

  const handleDeleteFeedingLog = (id: string) => {
    if (userRole !== 'admin') return;
    const removed = feedingLogs.find(log => log.id === id);
    if (removed && removed.type === 'Bottle Feed' && Number(removed.amount) > 0) {
      onRemoveFluid?.(Number(removed.amount));
    }
    setFeedingLogs(feedingLogs.filter(log => log.id !== id));
  };

  // Allergen states
  const [selectedAllergen, setSelectedAllergen] = useState<any | null>(null);
  const [editStatus, setEditStatus] = useState<string>('');
  const [editDay, setEditDay] = useState<number>(1);
  const [editNotes, setEditNotes] = useState<string>('');

  // Search in safety guide
  const [searchQuery, setSearchQuery] = useState('');
  const [guideFilter, setGuideFilter] = useState<'all' | 'green' | 'caution' | 'avoid'>('all');
  const [selectedFood, setSelectedFood] = useState<any | null>(null);
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getAllergenEmoji = (name: string) => {
    switch (name) {
      case 'Peanuts': return '🥜';
      case 'Egg': return '🥚';
      case 'Tree Nuts': return '🌰';
      case 'Dairy': return '🥛';
      case 'Soy': return '🫘';
      case 'Sesame': return '🌾';
      case 'Wheat': return '🌾';
      case 'Shellfish': return '🍤';
      default: return '🥑';
    }
  };

  const handleOpenAllergenModal = (allergen: any) => {
    setSelectedAllergen(allergen);
    setEditStatus(allergen.status);
    setEditDay(allergen.day || 1);
    setEditNotes(allergen.notes || '');
  };

  const effectiveAllergenMatrix =
    Array.isArray(allergenMatrix) && allergenMatrix.length > 0
      ? allergenMatrix
      : DEFAULT_ALLERGEN_MATRIX;

  const handleSaveAllergen = () => {
    if (!selectedAllergen) return;
    let nextDay = 0;
    if (editStatus === 'In Progress') {
      nextDay = editDay;
    } else if (editStatus === 'Cleared' || editStatus === '3-Day Log Complete') {
      nextDay = 3;
    }
    const updated = effectiveAllergenMatrix.map(item => {
      if (item.id === selectedAllergen.id) {
        return {
          ...item,
          status: editStatus,
          day: nextDay,
          notes: editNotes
        };
      }
      return item;
    });
    setAllergenMatrix(updated);
    setSelectedAllergen(null);
  };

  // Sync allergen reaction status from logged meals
  useEffect(() => {
    // If there is any logged meal with an allergy reaction, check if we can mark the suspected allergen
    const reactMeals = loggedMeals.filter(m => m.allergyReaction);
    if (reactMeals.length > 0) {
      let changed = false;
      const updated = effectiveAllergenMatrix.map(allergen => {
        // Simple search: does any meal title or allergy notes match or mention the allergen?
        const matchedMeal = reactMeals.find(m => {
          const text = `${m.title} ${m.allergyNotes} ${m.notes}`.toLowerCase();
          return text.includes(allergen.name.toLowerCase()) || 
                 (allergen.name === 'Dairy' && (text.includes('milk') || text.includes('cheese') || text.includes('yogurt'))) ||
                 (allergen.name === 'Peanuts' && text.includes('peanut')) ||
                 (allergen.name === 'Egg' && text.includes('egg'));
        });
        if (matchedMeal && allergen.status !== 'Suspected Reaction') {
          changed = true;
          return { ...allergen, status: 'Suspected Reaction', notes: `System correlated with allergic reaction log: ${matchedMeal.title}.` };
        }
        return allergen;
      });
      if (changed) {
        setAllergenMatrix(updated);
      }
    }
  }, [loggedMeals]);

  const isSameDay = (d1: Date, d2: Date) => {
    return d1.getDate() === d2.getDate() && d1.getMonth() === d2.getMonth() && d1.getFullYear() === d2.getFullYear();
  };

  const todayDateObj = new Date();
  const todayScheduledMeals = scheduledMeals.filter(m => !m.date || isSameDay(new Date(m.date), todayDateObj));
  
  const todayLoggedMeals = (loggedMeals || []).filter(m => {
    if (!m.date) return false;
    const d = new Date(m.date);
    return Number.isNaN(d.getTime()) ? m.date === new Date().toLocaleDateString() : isSameDay(d, todayDateObj);
  });

  const todayFeedingLogs = (feedingLogs || []).filter(f => {
    if (!f.date) return false;
    const d = new Date(f.date);
    return Number.isNaN(d.getTime()) ? f.date === new Date().toLocaleDateString() : isSameDay(d, todayDateObj);
  });

  // Calculate calories from planned meals, logged solid meals, and bottle/nursing feeds
  const scheduledCalories = todayScheduledMeals.reduce((acc, m) => {
    const hasEnergy = m.nutrients?.find((n: any) => n.label === 'Energy' || n.label === 'Calories');
    if (hasEnergy?.value === 'High') return acc + 250;
    if (hasEnergy?.value === 'Good') return acc + 150;
    return acc + 100;
  }, 0);

  const loggedMealCalories = todayLoggedMeals.reduce((acc, m) => {
    const hasEnergy = m.nutrients?.find((n: any) => n.label === 'Energy' || n.label === 'Calories');
    if (hasEnergy?.value === 'High') return acc + 250;
    if (hasEnergy?.value === 'Good') return acc + 150;
    return acc + 130;
  }, 0);

  const milkCalories = todayFeedingLogs.reduce((acc, f) => {
    if (f.type === 'Bottle Feed') {
      const ml = Number.parseFloat(f.amount) || 120;
      return acc + Math.round(ml * 0.68); // ~68 kcal per 100ml
    } else {
      const totalSec = (f.leftDuration || 0) + (f.rightDuration || 0);
      const mins = totalSec / 60;
      return acc + Math.round(mins * 7); // ~105 kcal for 15m nursing
    }
  }, 0);

  const estimatedCalories = Math.max(scheduledCalories, loggedMealCalories) + (loggedMealCalories > 0 && scheduledCalories > loggedMealCalories ? Math.round((scheduledCalories - loggedMealCalories) * 0.5) : 0) + milkCalories;

  // Protein calculation
  const scheduledProtein = todayScheduledMeals.reduce((acc, m) => {
    const hasProtein = m.nutrients?.find((n: any) => n.label === 'Protein');
    if (hasProtein?.value === 'High') return acc + 15;
    if (hasProtein?.value === 'Good') return acc + 8;
    if (hasProtein?.value === 'Source') return acc + 4;
    return acc + 2;
  }, 0);

  const loggedProtein = todayLoggedMeals.reduce((acc, m) => {
    const hasProtein = m.nutrients?.find((n: any) => n.label === 'Protein');
    if (hasProtein?.value === 'High') return acc + 15;
    if (hasProtein?.value === 'Good') return acc + 8;
    if (hasProtein?.value === 'Source') return acc + 4;
    return acc + 3.5;
  }, 0);

  const milkProtein = todayFeedingLogs.reduce((acc, f) => {
    if (f.type === 'Bottle Feed') {
      const ml = Number.parseFloat(f.amount) || 120;
      return acc + Math.round((ml * 0.014) * 10) / 10;
    } else {
      const totalSec = (f.leftDuration || 0) + (f.rightDuration || 0);
      const mins = totalSec / 60;
      return acc + Math.round((mins * 0.15) * 10) / 10;
    }
  }, 0);

  const estimatedProtein = Math.round((Math.max(scheduledProtein, loggedProtein) + milkProtein) * 10) / 10;

  const estimatedVitamins = (() => {
    const vits = new Set<string>();
    [...todayScheduledMeals, ...todayLoggedMeals].forEach(m => {
      (m.nutrients || []).forEach((n: any) => {
        if (n.label && (n.label.toLowerCase().includes('vit') || n.label.toLowerCase().includes('iron') || n.label.toLowerCase().includes('calc') || n.label.toLowerCase().includes('zinc') || n.label.toLowerCase().includes('folate') || n.label.toLowerCase().includes('fiber'))) {
          vits.add(n.label);
        }
      });
      if (m.meal?.nutrients) {
        m.meal.nutrients.forEach((n: any) => {
          if (n.label && (n.label.toLowerCase().includes('vit') || n.label.toLowerCase().includes('iron') || n.label.toLowerCase().includes('calc') || n.label.toLowerCase().includes('zinc') || n.label.toLowerCase().includes('folate') || n.label.toLowerCase().includes('fiber'))) {
            vits.add(n.label);
          }
        });
      }
    });

    if (todayFeedingLogs.length > 0) {
      vits.add('Vit D');
      vits.add('Calcium');
    }

    if ((todayScheduledMeals.length > 0 || todayLoggedMeals.length > 0) && vits.size === 0) {
      vits.add('Vit A');
      vits.add('Vit C');
      vits.add('Iron');
      if (todayScheduledMeals.length > 1 || todayLoggedMeals.length > 1) vits.add('Vit D');
      if (todayScheduledMeals.length > 2 || todayLoggedMeals.length > 2) vits.add('Calcium');
    }
    return Array.from(vits);
  })();


  return (
    <div className="p-4 sm:p-6 md:p-8 lg:p-10 pb-32 space-y-8 bg-background min-h-screen">
      <header className="flex justify-between items-center pt-3 sm:pt-4 pb-2 px-1">
        <div className="flex items-center gap-3">
          {!isAuthenticated && !isSuperAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('safety-guide')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-gray-100 text-gray-700 text-xs font-bold border border-gray-200 shadow-xs transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Safety Hub</span>
            </button>
          )}
          <h1 className="text-2xl font-serif font-black text-gray-800">
            {(() => {
              if (activeTab === 'guide' && foodSafetyOverride?.heroTitle) {
                return foodSafetyOverride.heroTitle;
              }
              if (!isAuthenticated && !isSuperAdmin && activeTab === 'guide') {
                return 'Food & Allergen Safety Guide';
              }
              return 'Feeding Tracker';
            })()}
          </h1>
        </div>
        <div className="w-11 h-11 rounded-full bg-card shadow-sm border border-white flex items-center justify-center">
          <Timer className="w-5 h-5 text-gray-500" />
          
    </div>
      </header>

      {/* Segmented Sub-tabs */}
      <div className="bg-white/50 backdrop-blur-md p-1.5 rounded-[24px] flex w-full border border-white/20 shadow-sm">
        <button 
          type="button"
          onClick={() => handleSelectTab('today')}
          className={`flex-1 py-3 text-[10px] font-black uppercase tracking-widest rounded-2xl transition-all cursor-pointer ${
            activeTab === 'today' ? 'bg-primary text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          Plan
        </button>
        <button 
          type="button"
          onClick={() => handleSelectTab('allergen')}
          className={`flex-1 py-3 text-[10px] font-black uppercase tracking-widest rounded-2xl transition-all cursor-pointer ${
            activeTab === 'allergen' ? 'bg-primary text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          Allergens
        </button>
        <button 
          type="button"
          onClick={() => handleSelectTab('guide')}
          className={`flex-1 py-3 text-[10px] font-black uppercase tracking-widest rounded-2xl transition-all cursor-pointer ${
            activeTab === 'guide' ? 'bg-primary text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          Safety Guide
        </button>
        
    </div>

      <AnimatePresence mode="wait">
        {activeTab === 'today' && (
          <motion.div 
            key="today-tab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-8"
          >
            {/* Breastfeeding & Bottle Feed Tracking Hub */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Exclusive Nursing Timers Card */}
              <div className="bg-card p-6 rounded-[40px] shadow-sm border border-white space-y-6 text-left">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-sky-100 rounded-2xl flex items-center justify-center text-2xl">🤱</div>
                  <div>
                    <h3 className="text-sm font-serif font-black text-gray-800">Breastfeeding Timers</h3>
                    <p className="text-[11px] text-gray-400 font-medium">Exclusive Left & Right session timers</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-3xl">
                  {/* Left Breast Timer */}
                  <div className="flex flex-col items-center p-3 bg-white rounded-2xl border border-solid border-gray-100/50 space-y-2">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none">Left Breast</span>
                    <span className="text-3xl font-mono font-bold text-gray-800 leading-none">{formatTime(leftTimer)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (isLeftActive) {
                          handlePauseTimers();
                        } else {
                          handleStartLeft();
                        }
                      }}
                      className={`w-full py-2 rounded-xl text-[9px] font-black uppercase border-none cursor-pointer tracking-wider text-center transition-all ${isLeftActive ? 'bg-primary text-white' : 'bg-primary/10 text-primary hover:bg-primary/20'}`}
                    >
                      {isLeftActive ? 'Pause' : 'Start'}
                    </button>
                    
                  </div>

                  {/* Right Breast Timer */}
                  <div className="flex flex-col items-center p-3 bg-white rounded-2xl border border-solid border-gray-100/50 space-y-2">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none">Right Breast</span>
                    <span className="text-3xl font-mono font-bold text-gray-800 leading-none">{formatTime(rightTimer)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (isRightActive) {
                          handlePauseTimers();
                        } else {
                          handleStartRight();
                        }
                      }}
                      className={`w-full py-2 rounded-xl text-[9px] font-black uppercase border-none cursor-pointer tracking-wider text-center transition-all ${isRightActive ? 'bg-primary text-white' : 'bg-primary/10 text-primary hover:bg-primary/20'}`}
                    >
                      {isRightActive ? 'Pause' : 'Start'}
                    </button>
                    
                  </div>
                  
                </div>

                {(leftTimer > 0 || rightTimer > 0) && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleSaveNursingSession}
                      className="flex-1 bg-primary text-white py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest cursor-pointer border-none shadow-md shadow-primary/10"
                    >
                      ✓ Save Session
                    </button>
                    <button
                      type="button"
                      onClick={() => updateNursingState({ leftAccum: 0, rightAccum: 0, activeSide: null, startedAtMs: null })}
                      className="bg-gray-100 hover:bg-gray-200 text-gray-500 px-4 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest cursor-pointer border-none"
                    >
                      Reset
                    </button>
                    
                  </div>
                )}
                
              </div>

              {/* Fast Bottle Logger Card */}
              <div className="bg-card p-6 rounded-[40px] shadow-sm border border-white space-y-5 text-left flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center text-2xl">🍼</div>
                    <div>
                      <h3 className="text-sm font-serif font-black text-gray-800">Bottle Logger</h3>
                      <p className="text-[11px] text-gray-400 font-medium">Log formula or pumped breastmilk</p>
                    </div>
                  </div>

                  <div className="space-y-3 bg-gray-50 p-4 rounded-3xl">
                    {/* Bottle Type Selector */}
                    <div className="flex gap-1 bg-white p-1 rounded-xl border border-solid border-gray-100">
                      {(['Pumped', 'Formula'] as const).map(type => (
                        <button
                          type="button"
                          key={type}
                          onClick={() => setBottleType(type)}
                          className={`flex-1 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider border-none cursor-pointer transition-all ${bottleType === type ? 'bg-primary text-white' : 'bg-transparent text-gray-400'}`}
                        >
                          {type === 'Pumped' ? '🥛 Pumped' : '🧪 Formula'}
                        </button>
                      ))}
                    </div>

                    {/* Bottle Amount Input with ml/oz Toggle */}
                    <div className="flex gap-2 items-center">
                      <div className="relative flex-1">
                        <input
                          type="number"
                          step={fluidUnit === 'oz' ? '0.5' : '1'}
                          min="0"
                          placeholder={fluidUnit === 'oz' ? 'e.g. 4' : 'e.g. 120'}
                          value={bottleInput}
                          onChange={e => setBottleInput(e.target.value)}
                          className="w-full bg-white border border-solid border-gray-200 rounded-2xl px-4 py-3 text-xs font-bold text-gray-800 focus:outline-none focus:border-primary pr-12 text-left"
                        />
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-black text-gray-400 uppercase">{fluidUnit}</span>
                      </div>
                      <div className="flex bg-white p-1 rounded-xl border border-solid border-gray-200 shrink-0" role="group" aria-label="Fluid unit">
                        {(['ml', 'oz'] as const).map(unit => (
                          <button
                            type="button"
                            key={unit}
                            onClick={() => handleToggleFluidUnit(unit)}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase border-none cursor-pointer transition-all ${fluidUnit === unit ? 'bg-primary text-white' : 'bg-transparent text-gray-400 hover:text-gray-600'}`}
                          >
                            {unit}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveBottleLog}
                  disabled={!bottleInput || Number.parseFloat(bottleInput) <= 0}
                  className="w-full bg-primary hover:bg-primary/90 disabled:bg-gray-100 disabled:text-gray-400 text-white py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-widest cursor-pointer border-none shadow-md shadow-primary/10 transition-all"
                >
                  Log Feed (+ Fluid intake)
                </button>
              </div>
            </div>

            <div className="space-y-6">

              <div className="flex justify-between items-center px-2">
                <h2 className="text-xl font-serif font-black text-gray-800">Fluid Intake</h2>
                {!isEditingTarget ? (
                  <button 
                    type="button"
                    onClick={() => {
                      setEditTargetValue(fluidTarget.toString());
                      setIsEditingTarget(true);
                    }}
                    className="text-[10px] font-black text-primary uppercase tracking-widest bg-primary/10 px-3 py-1 rounded-full cursor-pointer hover:bg-primary/20"
                  >
                    {fluidTarget} ml Target
                  </button>
                ) : (
                  <div className="flex gap-2 items-center">
                    <input 
                      type="number" 
                      value={editTargetValue} 
                      onChange={e => setEditTargetValue(e.target.value)} 
                      className="w-16 bg-gray-50 rounded-lg px-2 py-1 text-xs font-bold text-center border-none"
                    />
                    <button 
                      type="button"
                      onClick={() => {
                        const val = Number.parseInt(editTargetValue, 10);
                        if (!Number.isNaN(val) && val > 0) onSetTarget(val);
                        setIsEditingTarget(false);
                      }}
                      className="text-[10px] font-black text-gray-800 bg-primary px-2 py-1 rounded-lg uppercase tracking-widest"
                    >
                      Save
                    </button>
                    
    </div>
                )}
                
    </div>
              <div className="bg-card p-10 rounded-[56px] shadow-xl shadow-gray-100/50 border border-gray-50 space-y-10 flex flex-col items-center">
                <div className="relative flex flex-col items-center justify-center space-y-4">
                  <div className="relative flex items-center justify-center">
                    <CircularProgress progress={(fluidMl / fluidTarget) * 100} size={200} strokeWidth={16} color={THEME.primary} />
                    <div className="absolute flex items-center justify-center">
                      <div className="text-5xl">💧</div>
                      
    </div>
                    
    </div>
                  <div className="flex flex-col items-center">
                    <span className="text-3xl font-serif font-black text-gray-800">{Math.round((fluidMl / fluidTarget) * 100)}%</span>
                    <span className="text-[10px] font-black text-muted uppercase tracking-widest">{mlToDisplay(fluidMl, fluidUnit)} / {mlToDisplay(fluidTarget, fluidUnit)}</span>
                    
    </div>
                  
    </div>
                
                <button 
                  type="button"
                  onClick={() => onAddFluid?.(fluidUnit === 'oz' ? 60 : 50)}
                  className="w-full bg-primary text-white py-5 rounded-[32px] font-black uppercase tracking-widest shadow-xl shadow-primary/20 flex items-center justify-center gap-3 active:scale-95 transition-all cursor-pointer"
                >
                  <PlusCircle className="w-5 h-5" />
                  Add {fluidUnit === 'oz' ? '2 oz' : '50ml'} Water
                </button>
                
    </div>
              
    </div>

            {/* Daily Nutrition Estimator Card */}
            <div className="bg-card p-6 rounded-[36px] border border-white shadow-sm space-y-4 text-left">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🥗</span>
                  <div>
                    <h3 className="text-sm font-serif font-black text-gray-800">Daily Nutrition Estimator</h3>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Estimated intake from today's meals & vitamins</p>
                    
    </div>
                  
    </div>
                <span className="text-[10px] font-black text-primary uppercase tracking-widest bg-primary/10 px-2.5 py-1 rounded-full">
                  {todayScheduledMeals.length} Meals
                </span>
                
    </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="bg-primary/5 p-3.5 rounded-2xl border border-primary/10">
                  <div className="flex items-center gap-1.5 text-primary mb-1">
                    <Flame className="w-3.5 h-3.5" />
                    <span className="text-[9px] font-black uppercase tracking-wider">Calories</span>
                  </div>
                  <p className="text-lg font-serif font-black text-gray-800">{estimatedCalories} <span className="text-[10px] font-sans font-bold text-gray-400">kcal</span></p>
                  <p className="text-[9px] text-gray-400 mt-0.5">Est. Energy</p>
                </div>

                <div className="bg-primary/5 p-3.5 rounded-2xl border border-primary/10">
                  <div className="flex items-center gap-1.5 text-primary mb-1">
                    <Dna className="w-3.5 h-3.5" />
                    <span className="text-[9px] font-black uppercase tracking-wider">Protein</span>
                  </div>
                  <p className="text-lg font-serif font-black text-gray-800">{estimatedProtein} <span className="text-[10px] font-sans font-bold text-gray-400">g</span></p>
                  <p className="text-[9px] text-gray-400 mt-0.5">Growth & muscle</p>
                </div>

                <div className="bg-primary/5 p-3.5 rounded-2xl border border-primary/10">
                  <div className="flex items-center gap-1.5 text-primary mb-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span className="text-[9px] font-black uppercase tracking-wider">Vitamins</span>
                  </div>
                  <p className="text-lg font-serif font-black text-gray-800">
                    {estimatedVitamins.length > 0 ? `${estimatedVitamins.length} types` : '0 types'}
                  </p>
                  <p className="text-[9px] text-gray-400 mt-0.5 truncate">
                    {estimatedVitamins.length > 0 ? estimatedVitamins.slice(0, 3).join(', ') : 'Vit A, C, D & Minerals'}
                  </p>
                </div>

                <div className="bg-primary/5 p-3.5 rounded-2xl border border-primary/10">
                  <div className="flex items-center gap-1.5 text-primary mb-1">
                    <Heart className="w-3.5 h-3.5" />
                    <span className="text-[9px] font-black uppercase tracking-wider">Variety</span>
                  </div>
                  <p className="text-lg font-serif font-black text-gray-800">{new Set(todayScheduledMeals.map(m => m.meal?.title || m.title)).size} <span className="text-[10px] font-sans font-bold text-gray-400">foods</span></p>
                  <p className="text-[9px] text-gray-400 mt-0.5">Diverse palate</p>
                </div>
              </div>
              
    </div>

            <div className="space-y-4">
              <div className="flex justify-between items-center px-2">
                <h2 className="text-lg font-bold text-gray-800">Daily Menu</h2>
                <button 
                  type="button"
                  onClick={() => onNavigate('journal', { tab: 'weekly' })}
                  className="text-[10px] font-black text-primary uppercase tracking-widest bg-primary/10 px-3 py-1 rounded-full cursor-pointer hover:bg-primary/20 transition-colors"
                >
                  + Schedule Meal
                </button>
                
    </div>
              <div className="space-y-3">
                {scheduledMeals.filter(m => !m.date || new Date(m.date).toDateString() === new Date().toDateString()).length > 0 ? scheduledMeals.filter(m => !m.date || new Date(m.date).toDateString() === new Date().toDateString()).map(scheduled => (
                  <div key={scheduled.id} className="bg-card p-4 rounded-2xl shadow-sm border border-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-white/50 rounded-2xl flex items-center justify-center text-2xl">
                        {MEAL_ICON_BY_TYPE[scheduled.type] || '🍽️'}
                        
    </div>
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase">{scheduled.type} • {scheduled.time}</p>
                        <p className="text-sm font-bold text-gray-800">{scheduled.meal?.title || scheduled.title}</p>
                        
    </div>
                      
    </div>
                    <button 
                      type="button"
                      onClick={() => {
                        const isCompleting = !scheduled.completed;
                        const updated = scheduledMeals.map(m => m.id === scheduled.id ? { ...m, completed: !m.completed } : m);
                        setScheduledMeals(updated);
                        if (isCompleting) {
                          onNavigate('recipe-detail', scheduled.meal, true);
                        }
                      }}
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer border-none ${scheduled.completed ? 'bg-primary text-white shadow-md shadow-primary/20' : 'bg-gray-100 text-gray-400 hover:bg-gray-200'}`}
                    >
                      <CheckCircle2 className="w-5 h-5" />
                    </button>
                    
    </div>
                )) : (
                  <p className="text-xs text-gray-500 italic px-2">No meals scheduled for today.</p>
                )}
                
              </div>
            </div>

            {/* Combined Recent Feeding & Meal History Section (Below Daily Menu) */}
            <div className="space-y-4 text-left">
              <div className="flex items-center justify-between px-2">
                <div>
                  <h3 className="text-lg font-serif font-black text-gray-800">Recent Feeding History</h3>
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Milk sessions, bottle feeds & logged solid meals</p>
                </div>
                {userRole === 'nanny' && (
                  <span className="text-[9px] font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-full flex items-center gap-1 border border-primary/20">
                    <Lock className="w-2.5 h-2.5" /> Nanny Mode
                  </span>
                )}
              </div>

              {/* Combined feeds list */}
              {(() => {
                const combinedItems: any[] = [];

                // Add feeding logs (breastfeeding / bottle)
                feedingLogs.forEach(f => {
                  if (userRole === 'nanny') {
                    const isToday = f.date === new Date().toLocaleDateString() || f.date === new Date().toISOString().split('T')[0];
                    if (!isToday) return;
                  }
                  combinedItems.push({
                    id: f.id,
                    kind: 'milk',
                    type: f.type,
                    title: f.type === 'Bottle Feed' 
                      ? `${f.bottleType || 'Bottle'} Feed • ${mlToDisplay(Number(f.amount) || 0, fluidUnit)}` 
                      : `Breastfeed • L: ${Math.round((f.leftDuration || 0) / 60)}m, R: ${Math.round((f.rightDuration || 0) / 60)}m`,
                    subtext: f.type === 'Bottle Feed' ? `${mlToDisplay(Number(f.amount) || 0, fluidUnit)} intake` : `Total ${(Math.round(((f.leftDuration || 0) + (f.rightDuration || 0)) / 60))} mins`,
                    timestamp: f.timestamp || 'Recorded',
                    date: f.date || 'Today',
                    icon: f.type === 'Bottle Feed' ? '🍼' : '🤱',
                    iconBg: f.type === 'Bottle Feed' ? 'bg-primary/10 text-primary' : 'bg-sky-50 text-gray-700',
                    isDeletable: true
                  });
                });

                // Add logged solid meals
                (loggedMeals || []).forEach(m => {
                  if (userRole === 'nanny') {
                    const isToday = m.date === new Date().toLocaleDateString() || m.date === new Date().toISOString().split('T')[0];
                    if (!isToday) return;
                  }
                  combinedItems.push({
                    id: m.id || createSecureId('meal-item'),
                    kind: 'solid',
                    type: 'Solid Meal',
                    title: m.mealName || m.title || 'Logged Meal',
                    subtext: `${m.reaction || 'Good appetite'} • ${m.mealType || 'Solid food'}`,
                    timestamp: m.time || m.timestamp || 'Recorded',
                    date: m.date || 'Today',
                    icon: '🥣',
                    iconBg: 'bg-sky-50 text-sky-700',
                    mealData: m,
                    isDeletable: false
                  });
                });

                const sortedItems = [...combinedItems].sort((a, b) => {
                  return (b.date + b.timestamp).localeCompare(a.date + a.timestamp);
                });

                if (sortedItems.length === 0) {
                  return (
                    <div className="p-6 bg-card rounded-3xl border border-dashed border-gray-200 text-center">
                      <p className="text-xs text-gray-400 font-medium">No feeding sessions or meals logged yet today.</p>
                      <p className="text-[10px] text-gray-400 mt-1">Log breastmilk, bottles, or schedule meals above.</p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {sortedItems.map(item => (
                      <div key={item.id} className="bg-card p-4 rounded-2xl border border-solid border-gray-100 shadow-xs flex justify-between items-center hover:border-gray-200 transition-all">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center text-xl shrink-0 ${item.iconBg}`}>
                            {item.icon}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-gray-800">{item.title}</p>
                            <p className="text-[10px] font-medium text-gray-500">{item.subtext}</p>
                            <p className="text-[8px] font-black text-gray-400 uppercase tracking-wider mt-0.5">{item.timestamp} • {item.date}</p>
                          </div>
                        </div>

                        {item.isDeletable && (
                          userRole === 'admin' ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteFeedingLog(item.id)}
                              className="w-7 h-7 rounded-full bg-gray-50 hover:bg-sky-50 text-gray-400 hover:text-gray-700 flex items-center justify-center border-none cursor-pointer transition-colors"
                              title="Delete log"
                              aria-label="Delete feeding log"
                            >
                              ✕
                            </button>
                          ) : (
                            <span
                              className="text-[9px] font-bold text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full border border-gray-200 flex items-center gap-1"
                              title="Only the parent (admin) can delete logged entries"
                            >
                              <Lock className="w-2.5 h-2.5" /> Parent only
                            </span>
                          )
                        )}
                        {item.kind === 'solid' && (
                          <span className="text-[9px] font-black uppercase tracking-wider text-sky-600 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200">
                            Solid
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}

              {userRole === 'nanny' && (
                <div className="p-3 bg-primary/5 rounded-xl border border-primary/20 flex items-center gap-2 text-[10px] text-gray-800">
                  <Lock className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>Previous days' historical feeding archives are shielded in caregiver mode.</span>
                </div>
              )}
            </div>
          </motion.div>
        )}


        {activeTab === 'allergen' && (
          <motion.div 
            key="allergen-tab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-6"
          >
            <div className="bg-card p-6 rounded-[36px] border border-white shadow-xl shadow-card/10 space-y-3">
              <div className="flex items-start gap-3">
                <Shield className="w-8 h-8 text-primary shrink-0" />
                <div>
                  <h3 className="font-serif font-black text-gray-800 text-lg">Allergen Clearance Matrix</h3>
                  <p className="text-xs text-muted leading-relaxed font-medium">
                    Follow safe guidelines to introduce high-risk allergens individually. Log 3 full days of exposure with no symptoms to mark as Cleared.
                  </p>
                  
    </div>
                
    </div>
              
    </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {effectiveAllergenMatrix.map(allergen => {
                const isCompletedLog = allergen.status === 'Cleared' || allergen.status === '3-Day Log Complete';
                const statusColors = {
                  'Not Introduced': 'bg-white text-gray-500 border-gray-100',
                  'In Progress': 'bg-primary/5 text-primary border-primary/20',
                  '3-Day Log Complete': 'bg-primary/10 text-primary border-primary/30',
                  'Cleared': 'bg-primary/10 text-primary border-primary/30',
                  'Suspected Reaction': 'bg-sky-50 text-gray-800 border-sky-200'
                }[allergen.status as string] || 'bg-white';

                let statusLabel = allergen.status;
                if (allergen.status === 'In Progress') {
                  statusLabel = `Day ${allergen.day}/3`;
                } else if (isCompletedLog) {
                  statusLabel = 'Cleared';
                }

                let badgeTone = 'bg-gray-100 text-gray-500';
                if (isCompletedLog) {
                  badgeTone = 'bg-primary/10 text-primary';
                } else if (allergen.status === 'In Progress') {
                  badgeTone = 'bg-primary/15 text-primary';
                } else if (allergen.status === 'Suspected Reaction') {
                  badgeTone = 'bg-sky-100 text-gray-800';
                }

                return (
                  <button 
                    type="button"
                    key={allergen.id}
                    onClick={() => handleOpenAllergenModal(allergen)}
                    className={`p-5 rounded-[32px] border text-left space-y-3 shadow-md shadow-gray-100/30 flex flex-col justify-between min-h-[140px] cursor-pointer hover:scale-[1.02] transition-transform ${statusColors}`}
                  >
                    <div className="flex justify-between items-start w-full">
                      <span className="text-3xl">{getAllergenEmoji(allergen.name)}</span>
                      <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-1 rounded-full ${badgeTone}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-bold text-gray-800 text-sm leading-none">{allergen.name}</h4>
                      <p className="text-[9px] font-medium text-gray-400 line-clamp-1">{allergen.notes || 'No notes yet'}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {activeTab === 'guide' && (
          <motion.div 
            key="guide-tab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-6"
          >
            {selectedFood ? (() => {
              const article = RICH_FOOD_ARTICLES[selectedFood.id] || {
                intro: `Learn how to prepare and feed ${selectedFood.name} safely to your baby.`,
                benefitsOrRisks: `Understanding how ${selectedFood.name} affects your baby's health is important for safe weaning.`,
                howToChooseAndWash: `Always wash fresh foods in clean water before giving them to your baby.`,
                safetyChecklist: [
                  "Always watch your baby while they are eating.",
                  "Make sure your baby is sitting upright in a safe seat."
                ],
                faqs: [
                  {
                    q: `Is ${selectedFood.name} safe for everyday feeding?`,
                    a: "Yes, when prepared correctly and cut to the right size for your baby's age."
                  }
                ]
              };

              return (
                <div className="bg-card p-6 sm:p-8 rounded-[36px] border border-white shadow-sm space-y-8 text-left max-w-4xl mx-auto">
                  {/* Back Navigation Header */}
                  <div className="flex justify-between items-center pb-2 border-b border-gray-100">
                    <button
                      type="button"
                      onClick={() => setSelectedFood(null)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs cursor-pointer border-none transition-all"
                    >
                      <span>←</span>
                      <span>Back to Ingredient Index</span>
                    </button>
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                      Safety Guide Category: {selectedFood.category}
                    </span>
                  </div>

                  {/* Food Article Title Section */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${FOOD_BADGE_CLASS[selectedFood.color] || FOOD_BADGE_CLASS.red}`}>
                        {FOOD_BADGE_LABEL[selectedFood.color] || 'Avoid Under 12m'}
                      </span>
                      <span className="text-2xl">{selectedFood.icon}</span>
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-serif font-black text-gray-900 tracking-tight leading-tight">
                      Is {selectedFood.name} Safe for Babies? Full Feeding Guide
                    </h1>
                    <p className="text-xs text-primary font-black uppercase tracking-[0.2em]">
                      Ama Parenting Companion
                    </p>
                  </div>

                  {/* Warning Callout block */}
                  <div className={`p-5 rounded-2xl text-xs font-semibold leading-relaxed border ${FOOD_ALERT_CLASS[selectedFood.color] || FOOD_ALERT_CLASS.green}`}>
                    {selectedFood.warning}
                  </div>

                  {/* About and Why It Matters section */}
                  <div className="space-y-4">
                    <h2 className="text-lg font-serif font-black text-gray-900 border-l-4 border-primary pl-3">
                      About {selectedFood.name} for Infants
                    </h2>
                    <p className="text-sm text-gray-600 leading-relaxed font-normal">
                      {article.intro}
                    </p>
                    <p className="text-sm text-gray-600 leading-relaxed font-normal">
                      {article.benefitsOrRisks}
                    </p>
                  </div>

                  {/* Age-by-Age Preparation Matrix */}
                  <div className="space-y-4">
                    <h2 className="text-lg font-serif font-black text-gray-900 border-l-4 border-primary pl-3">
                      Age-by-Age Safe Preparation Steps
                    </h2>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="bg-white p-5 rounded-2xl border border-gray-100 space-y-2">
                        <span className="text-xl">👶</span>
                        <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">6 Months Old</h4>
                        <p className="text-xs font-bold text-gray-500 uppercase">Purees and Soft Foods</p>
                        <p className="text-xs text-gray-600 leading-relaxed font-medium">{selectedFood.prep6m}</p>
                      </div>
                      <div className="bg-white p-5 rounded-2xl border border-gray-100 space-y-2">
                        <span className="text-xl">🧎</span>
                        <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">10 Months Old</h4>
                        <p className="text-xs font-bold text-gray-500 uppercase">Bite-Sized Finger Foods</p>
                        <p className="text-xs text-gray-600 leading-relaxed font-medium">{selectedFood.prep10m}</p>
                      </div>
                      <div className="bg-white p-5 rounded-2xl border border-gray-100 space-y-2">
                        <span className="text-xl">🚶</span>
                        <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">12+ Months Old</h4>
                        <p className="text-xs font-bold text-gray-500 uppercase">Normal Table Servings</p>
                        <p className="text-xs text-gray-600 leading-relaxed font-medium">{selectedFood.prep12m}</p>
                      </div>
                    </div>
                  </div>

                  {/* How to Choose and Wash section */}
                  <div className="space-y-4">
                    <h2 className="text-lg font-serif font-black text-gray-900 border-l-4 border-primary pl-3">
                      How to Choose and Wash Safely
                    </h2>
                    <p className="text-sm text-gray-600 leading-relaxed font-normal">
                      {article.howToChooseAndWash}
                    </p>
                  </div>

                  {/* Safety Checklist section */}
                  <div className="bg-white p-6 rounded-3xl border border-gray-100 space-y-4">
                    <h3 className="text-md font-serif font-black text-gray-900 flex items-center gap-2">
                      <Heart className="w-5 h-5 text-sky-500 fill-sky-500" />
                      <span>Important Loving Safety Checklist for Mothers</span>
                    </h3>
                    <ul className="space-y-2.5 text-xs text-gray-600 leading-relaxed">
                      {article.safetyChecklist.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-left">
                          <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Common Questions Mothers Ask (FAQ) section */}
                  <div className="space-y-4">
                    <h2 className="text-lg font-serif font-black text-gray-900 border-l-4 border-primary pl-3">
                      Common Questions Mothers Ask
                    </h2>
                    <div className="space-y-4">
                      {article.faqs.map((faq) => (
                        <div key={faq.q} className="bg-white p-5 rounded-2xl border border-gray-100 space-y-1.5">
                          <h4 className="font-bold text-gray-800 text-sm flex items-start gap-1.5">
                            <span className="text-primary text-xs shrink-0 mt-0.5">Q.</span>
                            <span>{faq.q}</span>
                          </h4>
                          <p className="text-xs text-gray-500 leading-relaxed pl-4 font-medium">
                            {faq.a}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Medical Disclaimer */}
                  <div className="bg-gray-50 p-5 rounded-2xl text-[11px] text-gray-400 leading-relaxed space-y-1">
                    <p className="font-bold uppercase tracking-wider">Medical Notice for Parents</p>
                    <p>
                      This information is built solely for educational purposes. It does not replace professional health guidance. If you think your child is having an allergic reaction or medical issue, call your local doctor or medical emergency line right away.
                    </p>
                  </div>

                  {/* Bottom Back Button */}
                  <button 
                    type="button"
                    onClick={() => {
                      setSelectedFood(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="w-full py-4 rounded-2xl bg-gray-900 hover:bg-gray-800 text-white font-bold text-xs uppercase tracking-widest transition-colors cursor-pointer text-center border-none shadow-sm"
                  >
                    Close Article and Go Back
                  </button>
                </div>
              );
            })()
            : (() => {
              const resolvedFoodSafety = resolveCmsPage('food-safety', foodSafetyOverride);
              const hubBanner = getCmsSection(resolvedFoodSafety, 'safety-hub-banner');
              const alertsHeader = getCmsSection(resolvedFoodSafety, 'alerts-header');
              const foodAlerts = [
                { id: 'alert-choking', badgeColor: 'bg-sky-50 text-sky-700 border-sky-200', sec: getCmsSection(resolvedFoodSafety, 'alert-choking') },
                { id: 'alert-honey', badgeColor: 'bg-sky-50 text-sky-700 border-sky-200', sec: getCmsSection(resolvedFoodSafety, 'alert-honey') },
                { id: 'alert-dairy', badgeColor: 'bg-sky-50 text-sky-800 border-sky-200', sec: getCmsSection(resolvedFoodSafety, 'alert-dairy') },
                { id: 'alert-allergens', badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200', sec: getCmsSection(resolvedFoodSafety, 'alert-allergens') },
                { id: 'alert-storage', badgeColor: 'bg-sky-50 text-sky-800 border-sky-200', sec: getCmsSection(resolvedFoodSafety, 'alert-storage') },
              ].map((item) => {
                const paras = parseCmsParagraphs(item.sec.body);
                const summary = paras[0] || '';
                const inDepth = parseCmsLines(paras.slice(1).join('\n'));
                return {
                  id: item.id,
                  title: item.sec.heading,
                  badge: item.sec.tag || '',
                  badgeColor: item.badgeColor,
                  summary,
                  inDepth,
                };
              });

              return (
              /* Ingredient Index List & Filter View */
              <>
                {/* Safety Hub Banner Link */}
                <div className="bg-gradient-to-r from-sky-600 to-sky-700 text-white rounded-[2rem] p-6 sm:p-7 shadow-lg shadow-sky-900/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-left">
                  <div className="space-y-1 max-w-xl">
                    <div className="flex items-center gap-2">
                      <Shield className="w-5 h-5 text-sky-200" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-sky-200">{hubBanner.tag}</span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-serif font-black">
                      {hubBanner.heading}
                    </h3>
                    <p className="text-xs text-sky-100 opacity-95 leading-relaxed whitespace-pre-line">
                      {hubBanner.body}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('safety-guide')}
                    className="px-5 py-3 bg-white text-sky-700 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-sky-50 transition-all shadow-sm flex items-center gap-2 shrink-0 cursor-pointer border-none"
                  >
                    <span>{resolvedFoodSafety.primaryCtaText}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Summaries of Key Feeding Alerts & In-Depth Advice */}
                <div className="space-y-3.5 text-left">
                  <div className="flex items-center justify-between px-1">
                    <div>
                      <h3 className="text-base font-serif font-black text-gray-900">
                        {alertsHeader.heading}
                      </h3>
                      <p className="text-xs text-gray-500 font-medium whitespace-pre-line">
                        {alertsHeader.body}
                      </p>
                    </div>
                  </div>

                  {/* 5 Alert & Advice Cards */}
                  {foodAlerts.map(alert => {
                    const isExpanded = expandedAlertId === alert.id;
                    return (
                      <div
                        key={alert.id}
                        className="bg-white rounded-3xl border border-gray-100 p-5 shadow-xs space-y-3 transition-all"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${alert.badgeColor}`}>
                              {alert.badge}
                            </span>
                            <h4 className="font-bold text-gray-900 text-sm">{alert.title}</h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedAlertId(isExpanded ? null : alert.id)}
                            className="text-xs font-bold text-primary hover:text-primary-dark cursor-pointer border-none bg-transparent flex items-center gap-1 self-start sm:self-auto py-1"
                          >
                            <span>{isExpanded ? 'Hide Details' : 'Read In-Depth Advice'}</span>
                            <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                          </button>
                        </div>

                        <p className="text-xs text-gray-600 leading-relaxed font-medium whitespace-pre-line">
                          {alert.summary}
                        </p>

                        {isExpanded && alert.inDepth.length > 0 && (
                          <div className="pt-2 border-t border-gray-100 space-y-2 bg-slate-50/70 p-4 rounded-2xl">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                              Detailed Preparation & Care Guidance
                            </span>
                            <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-disc pl-4">
                              {alert.inDepth.map((point) => (
                                <li key={point} className="pl-1">
                                  {point}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Section Header for Single-Ingredient Safety Index */}
                <div className="pt-4 border-t border-gray-100 flex flex-wrap items-start justify-between gap-3 text-left">
                  <div className="space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-primary">
                      {resolvedFoodSafety.badge}
                    </span>
                    <h3 className="text-base font-serif font-black text-gray-900">
                      {resolvedFoodSafety.heroTitle}
                    </h3>
                    <p className="text-xs text-gray-500 font-medium whitespace-pre-line">
                      {resolvedFoodSafety.heroSubtitle}
                    </p>
                  </div>
                  {isSuperAdmin && onEditFoodSafety && (
                    <button
                      type="button"
                      onClick={onEditFoodSafety}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold border-none cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-teal-400" />
                      <span>Edit Guide</span>
                    </button>
                  )}
                </div>

                {(resolvedFoodSafety.extraSections.length > 0 || resolvedFoodSafety.footerNotice) && (
                  <div className="space-y-3 text-left">
                    {resolvedFoodSafety.extraSections.map((sec) => (
                      <div key={`${sec.heading}-${sec.body.slice(0, 24)}`} className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs space-y-1.5">
                        {sec.tag && <span className="text-[10px] font-black uppercase tracking-wider text-primary block">{sec.tag}</span>}
                        <h4 className="font-bold text-gray-900 text-sm">{sec.heading}</h4>
                        <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">{sec.body}</p>
                      </div>
                    ))}
                    {resolvedFoodSafety.footerNotice && (
                      <p className="text-[11px] text-gray-500 font-medium px-1">{resolvedFoodSafety.footerNotice}</p>
                    )}
                  </div>
                )}

                {/* Search and Filters */}
                <div className="space-y-3">
                  <div className="relative bg-white rounded-2xl border border-gray-100 shadow-inner p-1 flex items-center">
                    <Search className="w-5 h-5 text-gray-400 ml-3" />
                    <input 
                      type="text" 
                      placeholder="Search single ingredients..."
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      className="w-full bg-transparent border-none p-2.5 text-sm font-medium outline-none text-gray-700"
                    />
                  </div>

                  {/* Segmented traffic-light filters */}
                  <div className="flex gap-1.5 overflow-x-auto py-1">
                    <button 
                      type="button"
                      onClick={() => setGuideFilter('all')}
                      className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer transition-all ${
                        guideFilter === 'all' ? 'bg-primary text-white' : 'bg-white text-gray-500 border border-gray-100'
                      }`}
                    >
                      All
                    </button>
                    <button 
                      type="button"
                      onClick={() => setGuideFilter('green')}
                      className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer transition-all ${
                        guideFilter === 'green' ? 'bg-primary text-white' : 'bg-primary/5 text-primary border border-primary/20'
                      }`}
                    >
                      Safe
                    </button>
                    <button 
                      type="button"
                      onClick={() => setGuideFilter('caution')}
                      className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer transition-all ${
                        guideFilter === 'caution' ? 'bg-primary text-white shadow-md' : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      Caution
                    </button>
                    <button 
                      type="button"
                      onClick={() => setGuideFilter('avoid')}
                      className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer transition-all ${
                        guideFilter === 'avoid' ? 'bg-sky-600 text-white shadow-md' : 'bg-sky-50 text-sky-700 border border-sky-100'
                      }`}
                    >
                      Avoid &lt; 12m
                    </button>
                  </div>
                </div>

                {/* Ingredients Index List */}
                <div className="space-y-4">
                  {COMMON_INGREDIENTS.filter(food => {
                    const matchesSearch = food.name.toLowerCase().includes(searchQuery.toLowerCase());
                    const matchesFilter = guideFilter === 'all' || food.color === guideFilter;
                    return matchesSearch && matchesFilter;
                  }).map(food => (
                    <div 
                      key={food.id}
                      className="bg-card p-6 rounded-[32px] border border-white shadow-sm space-y-4"
                    >
                      <div className="flex justify-between items-start">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className={`w-3 h-3 rounded-full ${FOOD_DOT_CLASS[food.color] || FOOD_DOT_CLASS.red}`} />
                            <h4 className="font-serif font-black text-gray-900 text-base">{food.name}</h4>
                          </div>
                          <span className="text-[10px] font-black uppercase tracking-widest text-primary bg-primary/5 px-2 py-0.5 rounded-full">
                            Category: {food.category}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedFood(food)}
                          className="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer border-none shadow-sm flex items-center gap-2"
                        >
                          <span>Read Full Safety Guide</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="space-y-3 bg-white/50 p-4 rounded-2xl border border-white/60">
                        <div className="flex items-start gap-2">
                          <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${FOOD_ICON_CLASS[food.color] || FOOD_ICON_CLASS.red}`} />
                          <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Key Safety Alert</p>
                            <p className="text-xs text-gray-700 font-bold leading-relaxed">{food.warning}</p>
                          </div>
                        </div>

                        <div className="flex items-start gap-2">
                          <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                          <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Preparation Summary</p>
                            <p className="text-xs text-gray-600 font-medium leading-relaxed">
                              {food.prep6m.substring(0, 120)}...
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Allergen edit Modal */}
      <AnimatePresence>
        {selectedAllergen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/50 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[40px] p-6 max-w-sm w-full border border-gray-100 shadow-2xl space-y-6 relative max-h-[85vh] overflow-y-auto"
            >
              <header className="text-center space-y-2">
                <span className="text-5xl">{getAllergenEmoji(selectedAllergen.name)}</span>
                <h3 className="text-xl font-serif font-black text-gray-800">Introduce {selectedAllergen.name}</h3>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Allergen Integration</p>
              </header>

              <div className="space-y-4">
                <div>
                  <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest block mb-2">Introduction Status</p>
                  <div className="grid grid-cols-2 gap-2">
                    {['Not Introduced', 'In Progress', 'Cleared', 'Suspected Reaction'].map(status => {
                      const isActive = editStatus === status || (status === 'Cleared' && editStatus === '3-Day Log Complete');
                      return (
                        <button 
                          type="button"
                          key={status}
                          onClick={() => setEditStatus(status)}
                          className={`py-2.5 px-3 rounded-2xl text-[10px] font-bold uppercase tracking-wider border cursor-pointer transition-all ${
                            isActive 
                              ? 'bg-primary text-white border-primary shadow-sm shadow-primary/20' 
                              : 'bg-gray-50 text-gray-600 border-transparent hover:bg-gray-100'
                          }`}
                        >
                          {status}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {editStatus === 'In Progress' && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest block mb-2">Exposure Day Count</p>
                    <div className="flex gap-2">
                      {[1, 2, 3].map(day => (
                        <button 
                          type="button"
                          key={day}
                          onClick={() => setEditDay(day)}
                          className={`flex-1 py-3 rounded-2xl font-bold text-xs cursor-pointer transition-all ${
                            editDay === day ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          Day {day} / 3
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}

                <div>
                  <label htmlFor="allergen-edit-notes" className="text-[9px] font-black text-gray-400 uppercase tracking-widest block mb-1.5">Introduce Observations / Notes</label>
                  <textarea 
                    id="allergen-edit-notes"
                    value={editNotes} 
                    onChange={e => setEditNotes(e.target.value)}
                    placeholder="Log any small details, mild skin rashes, tummy notes, or completed observation days..."
                    className="w-full bg-gray-50 rounded-2xl p-3 text-xs font-medium border-none outline-none h-20 text-gray-700"
                  />
                </div>

                {/* Display linked allergic reaction meals */}
                {loggedMeals.filter(m => m.allergyReaction).length > 0 && (
                  <div className="bg-sky-50 p-3 rounded-2xl border border-sky-100 space-y-2">
                    <p className="text-[9px] font-black text-gray-800 uppercase tracking-widest">Suspected Reaction Log History</p>
                    <div className="space-y-1.5 max-h-20 overflow-y-auto">
                      {loggedMeals.filter(m => m.allergyReaction).map((m, idx) => (
                        <div key={`${m.title}-${m.logTime || m.time}-${idx}`} className="text-[10px] font-bold text-gray-700 bg-white/50 p-1.5 rounded border border-sky-100 flex justify-between">
                          <span>{m.title}</span>
                          <span>{m.logTime || m.time}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button 
                  type="button"
                  onClick={() => setSelectedAllergen(null)} 
                  className="flex-1 py-3.5 rounded-2xl bg-gray-100 text-gray-600 font-bold text-xs uppercase tracking-widest cursor-pointer hover:bg-gray-200"
                >
                  Cancel
                </button>
                <button 
                  type="button"
                  onClick={handleSaveAllergen} 
                  className="flex-1 py-3.5 rounded-2xl bg-primary text-white font-bold text-xs uppercase tracking-widest shadow-lg shadow-primary/20 cursor-pointer"
                >
                  Save Status
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};


