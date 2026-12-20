import React, { useState, useEffect, useRef } from 'react';
import { BabyGrowthCurve } from './BabyGrowthCurve';
import { ChevronLeft, Trophy, PlusCircle, X, RefreshCw } from 'lucide-react';
import { QUEST_POOL } from '../constants';
import { motion, AnimatePresence } from 'motion/react';
import { Activity } from '../types';
import { secureShuffle } from '../utils/ids';
import { Trash2 } from 'lucide-react';
import { apiFetch } from '../utils/apiClient';
import { sanitizeStorageText, setSafeJsonStorageItem, setSafeStorageItem } from '../utils/safeStorage';

export const ActivitiesScreen = ({ 
  onBack,
  growthLogs,
  setGrowthLogs,
  activities,
  setActivities,
  dailyStreak = 0,
  allTimePoints = 0,
  setAllTimePoints,
  onToggleActivity,
  checkedMilestones: propCheckedMilestones,
  setCheckedMilestones: propSetCheckedMilestones,
  questTimeToday: propQuestTimeToday,
  setQuestTimeToday: propSetQuestTimeToday,
  questLogs: propQuestLogs,
  setQuestLogs: propSetQuestLogs,
  readingLogs: propReadingLogs,
  setReadingLogs: propSetReadingLogs,
  babyName = 'Baby',
  babyAge = '6 Months',
  parentName = 'Parent',
  currentUser,
  userRole = 'admin',
  initialSection
}: { 
  onBack: () => void;
  growthLogs: any[];
  setGrowthLogs: (logs: any[]) => void;
  activities: Activity[];
  setActivities: (acts: Activity[]) => void;
  dailyStreak: number;
  lastStreakDate: string;
  allTimePoints: number;
  setAllTimePoints?: React.Dispatch<React.SetStateAction<number>>;
  onToggleActivity: (id: string) => void;
  checkedMilestones?: string[];
  setCheckedMilestones?: React.Dispatch<React.SetStateAction<string[]>>;
  questTimeToday?: number;
  setQuestTimeToday?: React.Dispatch<React.SetStateAction<number>>;
  questLogs?: any[];
  setQuestLogs?: React.Dispatch<React.SetStateAction<any[]>>;
  readingLogs?: any[];
  setReadingLogs?: React.Dispatch<React.SetStateAction<any[]>>;
  babyName?: string;
  babyAge?: string;
  parentName?: string;
  currentUser?: any;
  userRole?: 'admin' | 'family' | 'nanny';
  initialSection?: string;
}) => {
  const [isRerolling, setIsRerolling] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const growthCurveSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialSection === 'growth-curve' && growthCurveSectionRef.current) {
      const timer = setTimeout(() => {
        growthCurveSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [initialSection]);

  const showActivityToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const getNowDateTimeLocal = () => {
    const d = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const [isPredictingGrowth, setIsPredictingGrowth] = useState(false);
  const [predictedLogs, setPredictedLogs] = useState<any[]>([]);

  const predictGrowth = async () => {
    if (growthLogs.length === 0) return;
    setIsPredictingGrowth(true);
    try {
      const response = await apiFetch("/api/ai/growth-prediction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ babyName: babyName || "Baby", growthLogs })
      });
      const data = await response.json();
      if (data?.predictions) {
        setPredictedLogs(data.predictions.map((p: any) => ({ ...p, isPrediction: true })));
      }
    } catch (e) {
      console.error("Growth prediction client error:", e);
    } finally {
      setIsPredictingGrowth(false);
    }
  };

  // Child Milestone Standard Database
  const CHILD_MILESTONES = {
    '2 Months': [
      { id: 'm2_1', text: 'Calms down when spoken to or picked up', category: 'Social/Emotional' },
      { id: 'm2_2', text: 'Looks at your face', category: 'Social/Emotional' },
      { id: 'm2_3', text: 'Coos and makes other vocal sounds', category: 'Language' },
      { id: 'm2_4', text: 'Follows things with eyes', category: 'Cognitive' },
      { id: 'm2_5', text: 'Holds head up when on tummy', category: 'Motor' },
    ],
    '4 Months': [
      { id: 'm4_1', text: 'Smiles on their own to get your attention', category: 'Social/Emotional' },
      { id: 'm4_2', text: 'Chuckles / giggles', category: 'Language' },
      { id: 'm4_3', text: 'Holds head steady without support', category: 'Motor' },
      { id: 'm4_4', text: 'Holds a toy when you put it in their hand', category: 'Motor' },
    ],
    '6 Months': [
      { id: 'm6_1', text: 'Knows familiar people', category: 'Social/Emotional' },
      { id: 'm6_2', text: 'Makes squealing/laughing sounds', category: 'Language' },
      { id: 'm6_3', text: 'Rolls from tummy to back', category: 'Motor' },
      { id: 'm6_4', text: 'Pushes up with straight arms on tummy', category: 'Motor' },
    ],
    '9 Months': [
      { id: 'm9_1', text: 'Shy or clingy around strangers', category: 'Social/Emotional' },
      { id: 'm9_2', text: 'Makes lots of different sounds (babbling)', category: 'Language' },
      { id: 'm9_3', text: 'Sits without support', category: 'Motor' },
      { id: 'm9_4', text: 'Looks for things that you hide', category: 'Cognitive' },
    ],
    '12 Months': [
      { id: 'm12_1', text: 'Plays games like peek-a-boo or pat-a-cake', category: 'Social/Emotional' },
      { id: 'm12_2', text: 'Calls parent "mama" or "papa"', category: 'Language' },
      { id: 'm12_3', text: 'Pulls up to stand', category: 'Motor' },
      { id: 'm12_4', text: 'Walks holding onto furniture', category: 'Motor' },
    ]
  };

  const LANGUAGE_QUESTS = [
    { id: 'lq1', name: 'Vocal Echo Challenge', description: 'Imitate baby\'s babbles and wait for them to mimic back to build conversational turn-taking.', points: 25, icon: '🗣️', suggestedMin: 5 },
    { id: 'lq2', name: 'Interactive Storyteller', description: 'Point at characters and name them with dramatic pitch changes to boost auditory engagement.', points: 30, icon: '🎭', suggestedMin: 10 },
    { id: 'lq3', name: 'Vocabulary Touch & Find', description: 'Read a page and ask baby to look at/touch the picture (e.g., "Where is the dog?").', points: 30, icon: '👉', suggestedMin: 10 },
    { id: 'lq4', name: 'Nursery Rhyme Sing-Along', description: 'Sing classic rhymes with physical gestures (e.g., Pat-a-Cake) to foster phonetic awareness.', points: 25, icon: '🎶', suggestedMin: 5 },
    { id: 'lq5', name: 'Object Labeling Quest', description: 'Point to 5 daily items, pronounce names slowly, and encourage baby to look at them.', points: 20, icon: '🔍', suggestedMin: 5 }
  ];

  // Developmental Milestones State
  const [milestoneAge, setMilestoneAge] = useState<'2 Months' | '4 Months' | '6 Months' | '9 Months' | '12 Months'>('2 Months');
  const [localCheckedMilestones, setLocalCheckedMilestones] = useState<string[]>(() => {
    const saved = localStorage.getItem('child_milestones') || localStorage.getItem('cdc_milestones');
    return saved ? JSON.parse(saved) : [];
  });
  const checkedMilestones = propCheckedMilestones !== undefined ? propCheckedMilestones : localCheckedMilestones;
  const setCheckedMilestones = propSetCheckedMilestones || setLocalCheckedMilestones;

  useEffect(() => {
    if (propCheckedMilestones === undefined) {
      setSafeJsonStorageItem('child_milestones', checkedMilestones);
    }
  }, [checkedMilestones, propCheckedMilestones]);

  const handleToggleMilestone = (id: string) => {
    if (userRole === 'nanny') {
      showActivityToast('View-Only: Only Parents and Family can update developmental milestones.');
      return;
    }
    const isChecking = !checkedMilestones.includes(id);
    if (isChecking) {
      setCheckedMilestones([...checkedMilestones, id]);
      if (setAllTimePoints) {
        setAllTimePoints((prev: any) => prev + 15);
      }
      showActivityToast('Milestone completed! +15 XP awarded! 🎉');
    } else {
      setCheckedMilestones(checkedMilestones.filter(mId => mId !== id));
      if (setAllTimePoints) {
        setAllTimePoints((prev: any) => Math.max(0, prev - 15));
      }
    }
  };

  // Daily quest tracker state
  const [localQuestTimeToday, setLocalQuestTimeToday] = useState<number>(() => Number.parseFloat(localStorage.getItem('quest_today') || '0'));
  const questTimeToday = propQuestTimeToday !== undefined ? propQuestTimeToday : localQuestTimeToday;
  const setQuestTimeToday = propSetQuestTimeToday || setLocalQuestTimeToday;
  const [qtTimerActive, setQtTimerActive] = useState(false);
  const [qtSeconds, setQtSeconds] = useState(0);
  const [questName, setQuestName] = useState<string>('Sensory Play');
  const [localQuestLogs, setLocalQuestLogs] = useState<any[]>(() => JSON.parse(localStorage.getItem('quest_logs') || '[]'));
  const questLogs = propQuestLogs !== undefined ? propQuestLogs : localQuestLogs;
  const setQuestLogs = propSetQuestLogs || setLocalQuestLogs;

  // 2. Reading & Language Exposure
  const [localReadingLogs, setLocalReadingLogs] = useState<any[]>(() => JSON.parse(localStorage.getItem('reading_logs') || '[]'));
  const readingLogs = propReadingLogs !== undefined ? propReadingLogs : localReadingLogs;
  const setReadingLogs = propSetReadingLogs || setLocalReadingLogs;
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookMin, setNewBookMin] = useState('10');
  const [newBookReaction, setNewBookReaction] = useState('🤩 Attentive');

  // 3. Growth tracker (saved by Journal date & time)
  const [growthDateTime, setGrowthDateTime] = useState<string>(() => getNowDateTimeLocal());
  const [newMonth, setNewMonth] = useState('');
  const [newWeight, setNewWeight] = useState('');
  const [newHeight, setNewHeight] = useState('');
  const [newHead, setNewHead] = useState('');
  const [growthNotes, setGrowthNotes] = useState('');

  // Local Sync Effects (when using standalone fallback states)
  useEffect(() => { if (propQuestTimeToday === undefined) setSafeStorageItem('quest_today', sanitizeStorageText(questTimeToday.toString(), 512)); }, [questTimeToday, propQuestTimeToday]);
  useEffect(() => { if (propQuestLogs === undefined) setSafeJsonStorageItem('quest_logs', questLogs); }, [questLogs, propQuestLogs]);
  useEffect(() => { if (propReadingLogs === undefined) setSafeJsonStorageItem('reading_logs', readingLogs); }, [readingLogs, propReadingLogs]);

  // Daily Quest Stopwatch logic
  useEffect(() => {
    let interval: any = null;
    if (qtTimerActive) {
      interval = setInterval(() => {
        setQtSeconds(s => s + 1);
      }, 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [qtTimerActive]);

  const handleReroll = () => {
    setIsRerolling(true);
    setTimeout(() => {
      const shuffled = secureShuffle(QUEST_POOL);
      const newQuests = shuffled.slice(0, 3).map(q => ({
        ...q,
        isCompleted: false
      }));
      setActivities(newQuests);
      setIsRerolling(false);
    }, 600);
  };

  const handleActivityClick = (activity: Activity) => {
    setSelectedActivity(activity);
  };

  const completeSelectedActivity = () => {
    if (selectedActivity && !selectedActivity.isCompleted) {
      onToggleActivity(selectedActivity.id);
      setSelectedActivity({ ...selectedActivity, isCompleted: true });
    }
  };

  // Save Daily Quest stopwatch run
  const saveDailyQuest = (minutes: number) => {
    setQuestTimeToday(prev => Math.min(120, prev + minutes));
    setQtSeconds(0);
    setQtTimerActive(false);
    
    if (setAllTimePoints) setAllTimePoints((prev: any) => prev + Math.max(10, Math.floor(minutes * 2)));

    const log = {
      name: questName,
      minutes: Math.round(minutes),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      date: new Date().toLocaleDateString()
    };
    setQuestLogs([log, ...questLogs].slice(0, 5));
  };

  const handleAddReadingLog = () => {
    if (!newBookTitle) {
      showActivityToast("Please enter a book title to log your Reading & Language Session.");
      return;
    }
    if (setAllTimePoints) {
      setAllTimePoints((prev: any) => prev + 25);
    }
    const log = {
      id: `read-${Date.now()}`,
      title: newBookTitle,
      minutes: Number.parseInt(newBookMin, 10) || 10,
      reaction: newBookReaction,
      date: new Date().toISOString()
    };
    setReadingLogs([log, ...readingLogs].slice(0, 20));
    setNewBookTitle('');
    showActivityToast('Reading session logged! +25 XP awarded 📚✨');
  };

  const sortedGrowthLogs = [...(growthLogs || [])]
    .map((g: any, idx: number) => ({
      ...g,
      _sortIdx: idx,
      head: g.head ?? g.headCircumference,
      headCircumference: g.headCircumference ?? g.head
    }))
    .sort((a: any, b: any) => {
      const ta = a.date ? new Date(a.date).getTime() : 0;
      const tb = b.date ? new Date(b.date).getTime() : 0;
      if (ta && tb && ta !== tb) return ta - tb;
      return a._sortIdx - b._sortIdx;
    });

  const handleLogGrowth = () => {
    if (userRole === 'nanny') {
      showActivityToast('View-Only: Only Parents and Family can log growth measurements.');
      return;
    }
    if (!newWeight || !newHeight) {
      showActivityToast('Please enter both Weight (kg) and Height (cm) to log growth.');
      return;
    }
    const parsedDt = growthDateTime ? new Date(growthDateTime) : new Date();
    const validDt = Number.isNaN(parsedDt.getTime()) ? new Date() : parsedDt;
    const timeStr = validDt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (setAllTimePoints) setAllTimePoints((prev: any) => prev + 30);
    const log = {
      id: `growth-${Date.now()}`,
      date: validDt.toISOString(),
      timestamp: timeStr,
      time: timeStr,
      month: newMonth.trim() || babyAge || validDt.toLocaleDateString([], { month: 'short', day: 'numeric' }),
      weight: Number.parseFloat(newWeight) || 0,
      height: Number.parseFloat(newHeight) || 0,
      ...(newHead ? { head: Number.parseFloat(newHead), headCircumference: Number.parseFloat(newHead) } : {}),
      ...(growthNotes.trim() ? { notes: growthNotes.trim() } : {}),
      ...(currentUser?.uid ? { authorId: currentUser.uid } : {}),
      authorName: (currentUser?.displayName || parentName || 'Parent').slice(0, 80)
    };
    setGrowthLogs([...(growthLogs || []), log]);
    setNewMonth('');
    setNewWeight('');
    setNewHeight('');
    setNewHead('');
    setGrowthNotes('');
    setGrowthDateTime(getNowDateTimeLocal());
    showActivityToast(`Growth entry logged for ${validDt.toLocaleDateString()} at ${timeStr} & synced to Journal! (+30 pts)`);
  };

  const handleDeleteGrowthLog = (targetLog: any) => {
    if (userRole !== 'admin') return;
    setGrowthLogs((growthLogs || []).filter((g: any) => g !== targetLog && (targetLog.id ? g.id !== targetLog.id : true)));
    showActivityToast('Growth entry removed.');
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="p-4 sm:p-6 md:p-8 lg:p-10 pb-32 space-y-8 bg-background min-h-screen"
    >
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="flex justify-between items-center bg-white/60 backdrop-blur-md p-4 rounded-3xl border border-solid border-white/50">
          <button type="button" onClick={onBack} className="w-11 h-11 rounded-full bg-white shadow-xs flex items-center justify-center border border-solid border-white cursor-pointer hover:scale-105 transition-transform">
            <ChevronLeft className="w-6 h-6 text-gray-800" />
          </button>
          <div className="text-center">
            <h1 className="font-serif text-xl font-black text-gray-800 tracking-wide">Growth Activities</h1>
          </div>
          <div className="px-3 py-1.5 rounded-full bg-primary/10 flex items-center gap-1.5 text-primary shadow-xs font-black text-xs">
            <Trophy className="w-4 h-4" />
            <span>{allTimePoints} XP</span>
          </div>
        </header>

        {/* Personal Progress Summary (Private to family — zero leaderboards or comparisons) */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white/85 backdrop-blur p-4 rounded-3xl border border-white shadow-xs text-left space-y-1">
            <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">Level {Math.floor(allTimePoints / 100) + 1}</span>
            <p className="text-lg sm:text-xl font-serif font-black text-gray-900">{allTimePoints} XP</p>
            <div className="w-full h-1.5 rounded-full bg-gray-100 overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${allTimePoints % 100}%` }} />
            </div>
          </div>
          <div className="bg-white/85 backdrop-blur p-4 rounded-3xl border border-white shadow-xs text-left space-y-1">
            <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">Daily Streak</span>
            <p className="text-lg sm:text-xl font-serif font-black text-gray-900">🔥 {dailyStreak} {dailyStreak === 1 ? 'Day' : 'Days'}</p>
            <p className="text-[10px] text-gray-500 font-semibold">Personal progress</p>
          </div>
          <div className="bg-white/85 backdrop-blur p-4 rounded-3xl border border-white shadow-xs text-left space-y-1">
            <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">Milestones</span>
            <p className="text-lg sm:text-xl font-serif font-black text-gray-900">🌟 {checkedMilestones.length}</p>
            <p className="text-[10px] text-gray-500 font-semibold">+15 XP each</p>
          </div>
        </div>

        {toastMsg && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl text-xs font-bold shadow-xs flex items-center justify-between gap-2">
            <span>{toastMsg}</span>
            <button type="button" onClick={() => setToastMsg('')} className="text-emerald-700 bg-transparent border-none cursor-pointer font-black">✕</button>
          </div>
        )}

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
          {/* Activities List */}
          <div className="space-y-4">
            <div className="flex justify-between items-center px-2">
              <div>
                <h2 className="text-lg font-serif font-black text-gray-800 text-left">
                  Daily Quests
                </h2>
                <p className="text-[11px] text-[#37b1f5] font-bold">
                  Complete daily activities to earn XP and build your streak
                </p>
              </div>
              <button 
                type="button"
                onClick={handleReroll} 
                disabled={isRerolling} 
                className="flex items-center gap-1.5 bg-white text-[#37b1f5] hover:bg-gray-50 shadow-xs disabled:opacity-50 px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer border border-solid border-white/50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3 h-3 ${isRerolling ? 'animate-spin' : ''}`} />
                <span>Reroll Quests</span>
              </button>
              
    </div>

            <div className="space-y-3">
              {activities.length > 0 ? (
                activities.map(activity => (
                  <motion.button
                    type="button"
                    key={activity.id} 
                    whileTap={{ scale: 0.98 }} 
                    onClick={() => handleActivityClick(activity)} 
                    className={`w-full p-5 rounded-[32px] border border-solid transition-all flex flex-col gap-3 cursor-pointer text-left shadow-sm ${
                      activity.isCompleted 
                        ? 'bg-primary/10 border-primary/20 opacity-85' 
                        : 'bg-white border-white hover:border-[#37b1f5]/30'
                    }`}
                  >
                    <div className="flex items-center gap-4 w-full">
                      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shadow-xs shrink-0 ${activity.isCompleted ? 'bg-primary/20 text-primary' : 'bg-[#D2E9F9]'}`}>
                        {activity.isCompleted ? '✓' : activity.icon}
                      </div>
                      <div className="flex-1 space-y-1">
                        <div className="flex justify-between items-center gap-2">
                          <h3 className="font-bold text-gray-800 text-xs leading-tight">{activity.title}</h3>
                          <span className="text-[10px] font-black text-primary shrink-0">
                            {activity.isCompleted ? '✓ Completed' : `+${activity.points} XP`}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-400 leading-relaxed font-medium line-clamp-1">{activity.description}</p>
                      </div>
                    </div>
                  </motion.button>
                ))
              ) : (
                <div className="bg-white/50 backdrop-blur border border-solid border-white p-8 rounded-[36px] text-center shadow-sm">
                  <p className="text-xs font-bold text-[#37b1f5] mb-3">No quests loaded for today yet.</p>
                  <button type="button" onClick={handleReroll} className="px-5 py-3 bg-[#37b1f5] text-white rounded-2xl text-[10px] font-black uppercase tracking-widest border-none cursor-pointer shadow-md whitespace-nowrap">Generate Daily Quests</button>
                </div>
              )}
            </div>
            
    </div>

          {/* Play & Connection Timer */}
          <div className="bg-white rounded-[40px] border border-solid border-white p-6 space-y-6 shadow-sm text-left">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-2xl shadow-inner">🧸</div>
              <div>
                <h3 className="text-sm font-bold text-gray-800">Daily Quest Timer</h3>
                <p className="text-[10px] text-gray-400">Track tummy time, sensory play, and bonding (+2 XP/min)</p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 bg-[#FDFBF7] p-4 rounded-3xl border border-solid border-gray-100">
              <div className="flex flex-col">
                <span className="text-[10px] font-black text-primary uppercase tracking-widest">Tracked Today</span>
                <span className="text-xl font-serif font-black text-gray-800">{Math.round(questTimeToday)} min</span>
              </div>
              <div className="font-mono text-sm bg-white border border-solid border-gray-100 shadow-xs text-primary px-3 py-1.5 rounded-xl font-bold">
                {Math.floor(qtSeconds / 60)}m {(qtSeconds % 60).toString().padStart(2, '0')}s
              </div>
            </div>

            <div className="space-y-3">
              <label htmlFor="activitiesscreen-field-1" className="text-[8px] font-black text-gray-400 block uppercase tracking-widest">Activity Type</label>
              <select id="activitiesscreen-field-1"
                value={questName}
                onChange={(e) => setQuestName(e.target.value)}
                className="w-full bg-white border border-solid border-gray-100 rounded-xl px-4 py-3 text-xs font-bold text-gray-800 focus:outline-none shadow-xs"
              >
                <option>Sensory Play</option>
                <option>Tummy Time</option>
                <option>Nature Walk</option>
                <option>Motor Skills</option>
                <option>Reading</option>
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setQtTimerActive(!qtTimerActive)}
                className="flex-1 py-3 rounded-2xl font-black text-[9px] uppercase tracking-widest cursor-pointer border-none transition-all bg-primary hover:bg-primary/90 text-white shadow-md whitespace-nowrap"
              >
                {qtTimerActive ? 'Pause' : 'Start Stopwatch'}
              </button>
              {qtSeconds > 0 && (
                <button
                  type="button"
                  onClick={() => saveDailyQuest(qtSeconds / 60)}
                  className="px-4 bg-primary hover:bg-primary/90 text-white rounded-2xl font-black text-[9px] uppercase tracking-widest cursor-pointer border-none transition-all shadow-md whitespace-nowrap"
                >
                  Save
                </button>
              )}
            </div>

            {questLogs.length > 0 && (
              <div className="space-y-3 pt-2">
                <p className="text-[9px] font-black text-primary uppercase tracking-widest pl-2">Recent Quest Logs</p>
                <div className="space-y-2">
                  {questLogs.map((log, i) => (
                    <div key={`${log.name}-${log.date}-${log.time}-${i}`} className="bg-white p-4 rounded-2xl border border-solid border-primary/20 shadow-xs flex justify-between items-center text-xs font-medium">
                      <div>
                        <p className="font-bold text-gray-800">✅ {log.name}</p>
                        <p className="text-[9px] text-gray-400 mt-1">{log.time} • {log.date}</p>
                      </div>
                      <span className="bg-primary/10 text-primary px-3 py-1.5 rounded-xl text-[10px] font-black">{log.minutes}m</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
          </div>

          {/* Developmental Milestones Checklist Card */}
          <div className="bg-white rounded-[40px] border border-solid border-white p-6 space-y-6 shadow-sm text-left">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-2xl shadow-inner">🌱</div>
                <div>
                  <h3 className="text-sm font-bold text-gray-800">Developmental Milestones</h3>
                  <p className="text-[10px] text-gray-500">Check off milestones and earn +15 XP each</p>
                </div>
              </div>
              {userRole === 'nanny' && (
                <span className="text-[9px] font-black uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-full shrink-0">
                  👁️ View-Only
                </span>
              )}
            </div>

            {/* Age selectors */}
            <div className="flex gap-1 bg-gray-50 p-1 rounded-2xl overflow-x-auto">
              {(['2 Months', '4 Months', '6 Months', '9 Months', '12 Months'] as const).map(age => (
                <button
                  type="button"
                  key={age}
                  onClick={() => setMilestoneAge(age)}
                  className={`px-3.5 py-2.5 rounded-xl text-[9px] whitespace-nowrap font-black uppercase tracking-wider border-none cursor-pointer transition-all ${milestoneAge === age ? 'bg-primary text-white' : 'bg-transparent text-gray-500 hover:text-gray-800'}`}
                >
                  {age}
                </button>
              ))}
            </div>

            {/* Child milestone items */}
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {(CHILD_MILESTONES[milestoneAge] || []).map(m => {
                const isChecked = checkedMilestones.includes(m.id);
                return (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => handleToggleMilestone(m.id)}
                    className={`w-full text-left p-3 rounded-2xl border border-solid cursor-pointer transition-all flex items-start gap-3 ${isChecked ? 'bg-primary/5 border-primary/20' : 'bg-white border-gray-100 hover:bg-gray-50/50'}`}
                  >
                    <div className={`w-5 h-5 rounded-full border-2 border-solid flex items-center justify-center transition-colors shrink-0 ${isChecked ? 'bg-primary border-primary text-white text-[9px] font-black' : 'border-gray-200'}`}>
                      {isChecked && '✓'}
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-gray-800 leading-tight">{m.text}</p>
                      <span className="text-[8px] font-black uppercase text-primary tracking-wider bg-primary/10 px-1.5 py-0.5 rounded-md">{m.category}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Book Reading Logger Section */}
          <div className="bg-white rounded-[40px] border border-solid border-white p-6 space-y-6 shadow-sm text-left">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-[#37b1f5]/10 rounded-2xl flex items-center justify-center text-2xl shadow-inner">📚</div>
              <div>
                <h3 className="text-sm font-bold text-gray-800">Reading & Language Session</h3>
                <p className="text-[10px] text-gray-400">Build your child's core vocabulary early</p>
                
    </div>
              
    </div>

            {/* Language & Reading Prompts */}
            <div className="space-y-3">
              <span className="text-[10px] font-black text-[#37b1f5] uppercase tracking-widest pl-1 block">Language &amp; Storytelling Quests</span>
              <div className="grid grid-cols-1 gap-3">
                {LANGUAGE_QUESTS.map(quest => (
                  <div 
                    key={quest.id} 
                    className="p-4 bg-sky-50/40 hover:bg-sky-50 rounded-3xl border border-solid border-sky-100/30 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 text-left shadow-2xs"
                  >
                    <div className="flex gap-3 items-start">
                      <span className="text-2xl shrink-0 bg-white w-10 h-10 rounded-xl flex items-center justify-center shadow-3xs">{quest.icon}</span>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-black text-gray-800 leading-tight">{quest.name}</p>
                          <span className="text-[9px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded-full">+{quest.points} XP</span>
                        </div>
                        <p className="text-[10px] text-gray-500 leading-relaxed font-medium">{quest.description}</p>
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0 justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setNewBookTitle(`${quest.icon} ${quest.name}`);
                          setNewBookMin(quest.suggestedMin.toString());
                          setNewBookReaction('🤩 Attentive');
                        }}
                        className="px-3 py-2 rounded-xl bg-white hover:bg-gray-100 border border-solid border-gray-200 text-[8px] font-black uppercase text-gray-600 cursor-pointer transition-all whitespace-nowrap"
                      >
                        Fill Form
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (setAllTimePoints) {
                            setAllTimePoints((prev: any) => prev + quest.points);
                          }
                          const log = {
                            id: `read-${Date.now()}`,
                            title: `${quest.icon} ${quest.name}`,
                            minutes: quest.suggestedMin,
                            reaction: '🤩 Attentive',
                            date: new Date().toISOString()
                          };
                          setReadingLogs([log, ...readingLogs].slice(0, 20));
                          showActivityToast(`Quest completed! +${quest.points} XP awarded 📚✨`);
                        }}
                        className="px-3 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white border-none text-[8px] font-black uppercase tracking-widest cursor-pointer shadow-xs transition-all whitespace-nowrap"
                      >
                        Complete (+{quest.points} XP)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#D2E9F9]/30 p-5 rounded-3xl space-y-4 border border-solid border-[#D2E9F9]">
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Book Title (e.g. Goodnight Moon)"
                  value={newBookTitle}
                  onChange={e => setNewBookTitle(e.target.value)}
                  className="w-full bg-white border border-solid border-white rounded-xl px-4 py-3 text-xs font-bold text-gray-800 focus:outline-none shadow-xs"
                />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="activitiesscreen-field-2" className="text-[8px] font-black text-[#37b1f5] block mb-1.5 uppercase tracking-wider">Minutes</label>
                    <input id="activitiesscreen-field-2"
                      type="number"
                      value={newBookMin}
                      onChange={e => setNewBookMin(e.target.value)}
                      className="w-full bg-white border border-solid border-white rounded-xl px-4 py-2.5 text-xs font-bold text-gray-800 focus:outline-none shadow-xs"
                    />
                    
    </div>
                  <div>
                    <label htmlFor="activitiesscreen-field-3" className="text-[8px] font-black text-[#37b1f5] block mb-1.5 uppercase tracking-wider">Reaction</label>
                    <select id="activitiesscreen-field-3"
                      value={newBookReaction}
                      onChange={e => setNewBookReaction(e.target.value)}
                      className="w-full bg-white border border-solid border-white rounded-xl px-2 py-2.5 text-xs font-bold text-gray-800 focus:outline-none shadow-xs"
                    >
                      <option>🤩 Attentive</option>
                      <option>😄 Happy</option>
                      <option>👶 Grabby</option>
                      <option>🥱 Sleepy</option>
                    </select>
                    
    </div>
                  
    </div>
                <button
                  type="button"
                  onClick={handleAddReadingLog}
                  className="w-full bg-primary text-white py-3.5 rounded-2xl font-black text-[9px] uppercase tracking-widest cursor-pointer border-none hover:bg-primary-dark transition-all shadow-md mt-2"
                >
                  Log Reading Session
                </button>
                
    </div>
              
    </div>

            {readingLogs.length > 0 && (
              <div className="space-y-3">
                <p className="text-[9px] font-black text-[#37b1f5] uppercase tracking-widest pl-2">Recent Sessions</p>
                <div className="space-y-2">
                  {readingLogs.map((log, i) => (
                    <div key={log.id || `${log.title}-${log.date}-${i}`} className="bg-white p-4 rounded-2xl border border-solid border-[#D2E9F9] shadow-xs flex justify-between items-center text-xs font-medium">
                      <div>
                        <p className="font-bold text-gray-800">📖 {log.title}</p>
                        <p className="text-[9px] text-gray-400 mt-1">Reaction: {log.reaction} • {log.date}</p>
                        
    </div>
                      <span className="bg-[#D2E9F9] text-[#37b1f5] px-3 py-1.5 rounded-xl text-[10px] font-black">{log.minutes}m</span>
                      
    </div>
                  ))}
                  
    </div>
                
    </div>
            )}
            
    </div>

          {/* Baby Growth Curve & Journal-Synced Logger */}
          <div
            ref={growthCurveSectionRef}
            id="growth-curve-section"
            className="bg-white p-6 rounded-[40px] border border-solid border-white shadow-sm space-y-6 text-left"
          >
            <div className="flex justify-between items-center gap-3">
              <div>
                <h2 className="text-sm font-bold text-gray-800">Baby Growth Curve</h2>
                <p className="text-[10px] text-gray-400">Weight, Height &amp; Head Circumference</p>
              </div>
              <button
                type="button"
                onClick={predictGrowth}
                disabled={isPredictingGrowth || sortedGrowthLogs.length === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 text-primary rounded-full text-[9px] font-black uppercase tracking-widest cursor-pointer hover:bg-primary/20 transition-colors disabled:opacity-50 border border-solid border-primary/20"
              >
                <span>✨</span> {isPredictingGrowth ? 'Predicting...' : 'AI Forecast'}
              </button>
            </div>

            <BabyGrowthCurve
              growthLogs={sortedGrowthLogs}
              predictedLogs={predictedLogs}
              babyName={babyName}
              babyAge={babyAge}
              heightClass="h-56"
            />

            {/* Growth Logger inputs (Parents & Family only; Nanny is view-only) */}
            {userRole === 'nanny' ? (
              <div className="bg-amber-50/70 p-4 rounded-3xl border border-amber-200 text-xs text-amber-900 font-bold flex items-center gap-2">
                <span>👁️</span>
                <span>Caregiver View-Only: Growth measurements logged by parents or family appear above and in Daily Journal reports.</span>
              </div>
            ) : (
              <div className="bg-gray-50/50 p-4 rounded-3xl border border-solid border-gray-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Log Growth to Curve &amp; Journal</span>
                  <button
                    type="button"
                    onClick={() => setGrowthDateTime(getNowDateTimeLocal())}
                    className="text-[9px] font-black uppercase tracking-wider text-primary bg-primary/10 px-2.5 py-1 rounded-full border-none cursor-pointer hover:bg-primary/20"
                  >
                    Use Current Time
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="activitiesscreen-field-4" className="text-[8px] font-black text-gray-400 uppercase block mb-1">Journal Date &amp; Time *</label>
                    <input id="activitiesscreen-field-4"
                      type="datetime-local"
                      value={growthDateTime}
                      onChange={e => setGrowthDateTime(e.target.value)}
                      className="w-full bg-white border border-solid border-gray-100 rounded-xl px-2.5 py-2 text-xs font-bold text-gray-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="activitiesscreen-field-5" className="text-[8px] font-black text-gray-400 uppercase block mb-1">Age / Stage Label</label>
                    <input id="activitiesscreen-field-5"
                      type="text"
                      value={newMonth}
                      onChange={e => setNewMonth(e.target.value)}
                      placeholder={babyAge || 'e.g. 7m'}
                      className="w-full bg-white border border-solid border-gray-100 rounded-xl px-2.5 py-2 text-xs font-bold text-gray-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="activitiesscreen-field-6" className="text-[8px] font-black text-gray-400 uppercase block mb-1">Wt (kg) *</label>
                    <input id="activitiesscreen-field-6" type="number" step="0.1" value={newWeight} onChange={e => setNewWeight(e.target.value)} placeholder="e.g. 8.2" className="w-full bg-white border border-solid border-gray-100 rounded-xl px-2.5 py-2 text-xs font-bold text-gray-800 focus:outline-none" />
                  </div>
                  <div>
                    <label htmlFor="activitiesscreen-field-7" className="text-[8px] font-black text-gray-400 uppercase block mb-1">Ht (cm) *</label>
                    <input id="activitiesscreen-field-7" type="number" step="0.5" value={newHeight} onChange={e => setNewHeight(e.target.value)} placeholder="e.g. 68" className="w-full bg-white border border-solid border-gray-100 rounded-xl px-2.5 py-2 text-xs font-bold text-gray-800 focus:outline-none" />
                  </div>
                  <div>
                    <label htmlFor="activitiesscreen-field-8" className="text-[8px] font-black text-gray-400 uppercase block mb-1">Head (cm)</label>
                    <input id="activitiesscreen-field-8" type="number" step="0.5" value={newHead} onChange={e => setNewHead(e.target.value)} placeholder="e.g. 43" className="w-full bg-white border border-solid border-gray-100 rounded-xl px-2.5 py-2 text-xs font-bold text-gray-800 focus:outline-none" />
                  </div>
                </div>

                <div>
                  <label htmlFor="activitiesscreen-field-9" className="text-[8px] font-black text-gray-400 uppercase block mb-1">Clinical / Home Checkup Notes (Optional)</label>
                  <input id="activitiesscreen-field-9"
                    type="text"
                    value={growthNotes}
                    onChange={e => setGrowthNotes(e.target.value)}
                    placeholder="e.g. Pediatric checkup before morning nap"
                    className="w-full bg-white border border-solid border-gray-100 rounded-xl px-3 py-2 text-xs font-medium text-gray-800 focus:outline-none"
                  />
                </div>

                <button type="button" onClick={handleLogGrowth} className="w-full bg-primary text-white py-3 rounded-2xl font-black text-[9px] uppercase tracking-widest hover:bg-primary-dark shadow-sm transition-all flex items-center justify-center gap-1 border-none cursor-pointer">
                  <PlusCircle className="w-4 h-4" /> Save to Growth Curve &amp; Journal (+30 pts)
                </button>
              </div>
            )}

            {sortedGrowthLogs.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <p className="text-[9px] font-black text-primary uppercase tracking-widest pl-1">
                  Growth Curve History ({sortedGrowthLogs.length})
                </p>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {[...sortedGrowthLogs].reverse().map((g: any, i: number) => {
                    const formattedDate = g.date ? new Date(g.date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'Saved Entry';
                    const formattedTime = g.time || g.timestamp || (g.date ? new Date(g.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
                    const headVal = g.head ?? g.headCircumference;
                    return (
                      <div key={g.id || `${g.date}-${g.weight}-${i}`} className="bg-slate-50/80 p-3.5 rounded-2xl border border-gray-100 flex items-start justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-black text-gray-800">{g.month || 'Growth Entry'}</span>
                            <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                              {formattedDate}{formattedTime ? ` · ${formattedTime}` : ''}
                            </span>
                          </div>
                          <p className="text-[11px] font-bold text-gray-700">
                            ⚖️ {g.weight} kg · 📏 {g.height} cm{headVal ? ` · 🔵 Head ${headVal} cm` : ''}
                          </p>
                          {g.notes && <p className="text-[10px] text-gray-500 italic">{g.notes}</p>}
                        </div>
                        {userRole === 'admin' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteGrowthLog(g)}
                            title="Delete growth measurement"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </motion.div>

      {/* Play Idea Detail Modal */}
      <AnimatePresence>
        {selectedActivity && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6"
          >
            <button
              type="button"
              aria-label="Close activity details"
              onClick={() => setSelectedActivity(null)}
              className="fixed inset-0 bg-transparent border-none cursor-default"
            />
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white rounded-[40px] p-6 w-full max-w-sm shadow-2xl relative z-10 text-left"
            >
              <button 
                type="button"
                onClick={() => setSelectedActivity(null)} 
                className="absolute top-4 right-4 w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center border-none cursor-pointer"
              >
                <X className="w-4 h-4 text-gray-500" />
              </button>
              
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shadow-sm mb-4 bg-[#D2E9F9]">
                {selectedActivity.icon}
              </div>
              
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#37b1f5]">
                      {selectedActivity.category}
                    </span>
                    <span className="text-[10px] font-black text-primary bg-primary/10 px-2.5 py-0.5 rounded-full">
                      +{selectedActivity.points} XP
                    </span>
                  </div>
                  <h2 className="text-xl font-serif font-black text-gray-800 leading-tight">{selectedActivity.title}</h2>
                </div>
                
                <div className="bg-gray-50 p-4 rounded-3xl border border-solid border-gray-100 space-y-2">
                  <h3 className="text-xs font-bold text-gray-800">Why it helps</h3>
                  <p className="text-[11px] text-gray-500 leading-relaxed font-medium">
                    {selectedActivity.description}
                  </p>
                </div>
                
                <div className="bg-sky-50 p-4 rounded-3xl border border-solid border-sky-100 space-y-2">
                  <h3 className="text-xs font-bold text-gray-800">How to play</h3>
                  <p className="text-[11px] text-gray-600 leading-relaxed font-medium">
                    Engage for 5–10 minutes while baby is alert and comfortable.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={completeSelectedActivity}
                disabled={selectedActivity.isCompleted}
                className={`w-full mt-6 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-md transition-all border-none ${
                  selectedActivity.isCompleted
                    ? 'bg-primary/20 text-primary'
                    : 'bg-[#37b1f5] text-white hover:bg-sky-500 cursor-pointer'
                }`}
              >
                {selectedActivity.isCompleted ? '✓ Quest Completed' : `Complete Quest (+${selectedActivity.points} XP)`}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
        
    </div>
    </motion.div>
  );
};



