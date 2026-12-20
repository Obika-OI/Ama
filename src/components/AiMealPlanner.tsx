import React, { useState } from 'react';
import { 
  Utensils, 
  ShoppingCart, 
  Calendar, 
  Loader2, 
  Copy, 
  Check, 
  AlertCircle, 
  Zap, 
  MapPin
} from 'lucide-react';
import { LocalMarketMap } from './LocalMarketMap';

import { GlobalLocation, GlobalLocationPickerModal, POPULAR_GLOBAL_LOCATIONS } from './GlobalLocationPickerModal';
import { apiFetch } from '../utils/apiClient';
import { setSafeJsonStorageItem } from '../utils/safeStorage';

interface AiMealPlannerProps {
  babyAge: string;
  babyName: string;
  allergenMatrix?: any[];
  isPremium?: boolean;
  onOpenSubscriptionModal?: () => void;
  onApplyToWeeklyPlan?: (plan: any) => void;
  onSyncGroceries?: (groceries: any[]) => void;
  onClose?: () => void;
}

export const AiMealPlanner: React.FC<AiMealPlannerProps> = ({
  babyAge,
  babyName,
  allergenMatrix = [],
  onApplyToWeeklyPlan,
  onClose
}) => {
  const [selectedRegion, setSelectedRegion] = useState<GlobalLocation>(() => {
    try {
      const saved = localStorage.getItem('ama_global_location');
      return saved ? JSON.parse(saved) : POPULAR_GLOBAL_LOCATIONS[0];
    } catch {
      return POPULAR_GLOBAL_LOCATIONS[0];
    }
  });
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const [targetAge, setTargetAge] = useState(babyAge || '6 Months');
  const [dietaryPreference, setDietaryPreference] = useState<'all' | 'vegetarian' | 'dairy_free' | 'egg_free'>('all');
  const [isGenerating, setIsGenerating] = useState(false);
  const [planData, setPlanData] = useState<any>(() => {
    try {
      const saved = localStorage.getItem('ama_ai_weekly_meal_plan');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<'meals' | 'groceries' | 'markets' | 'nutrition'>('meals');
  const [checkedGroceries, setCheckedGroceries] = useState<string[]>([]);
  const [copySuccess, setCopySuccess] = useState(false);
  const [applySuccess, setApplySuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [safetyFilterNotice, setSafetyFilterNotice] = useState('');

  const suspectedAllergens = allergenMatrix
    .filter((a) => {
      const status = String(a?.status || '').toLowerCase();
      return (
        status.includes('suspect') ||
        status.includes('avoid') ||
        status.includes('allerg') ||
        status.includes('reaction')
      );
    })
    .map((a) => String(a?.name || '').trim())
    .filter(Boolean);

  const buildExclusionTerms = (): string[] => {
    const terms = new Set<string>();
    const addExpanded = (raw: string) => {
      const cleaned = raw.toLowerCase().trim();
      if (!cleaned) return;
      terms.add(cleaned);
      cleaned.split(/[\s/,()-]+/).forEach((part) => {
        if (part.length >= 3) terms.add(part);
      });
    };
    suspectedAllergens.forEach(addExpanded);
    if (dietaryPreference === 'dairy_free') {
      ['milk', 'dairy', 'yogurt', 'yoghurt', 'cheese', 'butter', 'ghee', 'cream', 'whey', 'casein'].forEach((t) =>
        terms.add(t)
      );
    } else if (dietaryPreference === 'egg_free') {
      ['egg', 'eggs', 'omelette', 'omelet', 'yolk', 'mayonnaise'].forEach((t) => terms.add(t));
    } else if (dietaryPreference === 'vegetarian') {
      ['beef', 'chicken', 'turkey', 'pork', 'lamb', 'goat', 'liver', 'meat', 'fish', 'salmon', 'tilapia', 'mackerel', 'crayfish', 'shrimp', 'prawn'].forEach((t) =>
        terms.add(t)
      );
    }
    return Array.from(terms);
  };

  const findMatchedExclusions = (text: string, terms: string[]): string[] => {
    if (!text || terms.length === 0) return [];
    const lower = text.toLowerCase();
    return terms.filter((term) => {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${escaped}s?\\b`, 'i').test(lower);
    });
  };

  const handleGeneratePlan = async () => {
    setIsGenerating(true);
    setErrorMsg('');
    setSafetyFilterNotice('');
    try {
      const response = await apiFetch("/api/ai/meal-planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          babyName: babyName || 'Baby',
          babyAge: targetAge,
          region: selectedRegion.name,
          currency: `${selectedRegion.currency} (${selectedRegion.currencyCode || 'Local Currency'})`,
          dietType: dietaryPreference,
          targetNutrients: ['Iron', 'DHA', 'Zinc', 'Vitamin C'],
          allergenExclusions: suspectedAllergens
        })
      });

      if (!response.ok) {
        throw new Error(`Server status ${response.status}`);
      }

      const rawData = await response.json();

      // Normalize server response to match UI component structure
      const normalizedDays = (rawData.days || []).map((d: any) => {
        if (d.breakfast || d.lunch || d.dinner) {
          return d;
        }
        // Map meals array format if present
        const mealsArr = d.meals || [];
        const b = mealsArr.find((m: any) => m.mealType === 'Breakfast' || m.type === 'Breakfast') || mealsArr[0];
        const l = mealsArr.find((m: any) => m.mealType === 'Lunch' || m.type === 'Lunch') || mealsArr[1];
        const dn = mealsArr.find((m: any) => m.mealType === 'Dinner' || m.type === 'Dinner') || mealsArr[2];
        const sn = mealsArr.find((m: any) => m.mealType === 'Snack' || m.type === 'Snack');

        return {
          dayName: d.dayName || 'Day',
          breakfast: b ? { title: b.name || b.title, description: b.notes || b.description || 'Nutrient rich breakfast', keyNutrient: b.ironRich ? 'Iron & Energy' : 'Essential Vitamins', texture: b.texture || 'Smooth Puree' } : null,
          lunch: l ? { title: l.name || l.title, description: l.notes || l.description || 'Balanced lunch', keyNutrient: 'Protein & Zinc', texture: l.texture || 'Soft Mash' } : null,
          dinner: dn ? { title: dn.name || dn.title, description: dn.notes || dn.description || 'Calming evening meal', keyNutrient: 'Healthy Fats & Fiber', texture: dn.texture || 'Smooth Puree' } : null,
          snack: sn ? { title: sn.name || sn.title, description: sn.notes || sn.description || 'Snack', keyNutrient: 'Vitamin C', texture: sn.texture || 'Soft Baton' } : null
        };
      });

      // Normalize grocery Aisles
      let normalizedGroceries = rawData.groceryAisles;
      if (!normalizedGroceries && rawData.groceryList) {
        normalizedGroceries = rawData.groceryList.map((cat: any) => ({
          category: cat.category || 'Grocery Items',
          items: (cat.items || []).map((it: any) => typeof it === 'string' ? { name: it, quantity: '1 pack', estCost: 'Local Market Rate', currency: selectedRegion.currency } : it)
        }));
      }

      const exclusionTerms = buildExclusionTerms();
      let filteredItemsCount = 0;

      const sanitizeMealSlot = (slot: any) => {
        if (!slot) return null;
        const combined = `${slot.title || slot.name || ''} ${slot.description || slot.notes || ''}`;
        const matches = findMatchedExclusions(combined, exclusionTerms);
        if (matches.length === 0) return slot;
        filteredItemsCount += 1;
        const uniqueMatches = Array.from(new Set(matches)).slice(0, 3).join(', ');
        return {
          ...slot,
          title: 'Safe Substitute Needed (Filtered)',
          description: `Automatically removed a suggestion mentioning excluded ingredient(s): ${uniqueMatches}. Swap with a tolerated local staple from your baby's allergy tracker.`,
          keyNutrient: slot.keyNutrient || 'Check Safe Alternatives',
          allergenFiltered: true,
        };
      };

      const safeDays = normalizedDays.map((day: any) => ({
        ...day,
        breakfast: sanitizeMealSlot(day.breakfast),
        lunch: sanitizeMealSlot(day.lunch),
        dinner: sanitizeMealSlot(day.dinner),
        snack: sanitizeMealSlot(day.snack),
      }));

      const safeGroceries = (normalizedGroceries || [])
        .map((aisle: any) => ({
          ...aisle,
          items: (aisle.items || []).filter((item: any) => {
            const matches = findMatchedExclusions(String(item?.name || ''), exclusionTerms);
            if (matches.length > 0) {
              filteredItemsCount += 1;
              return false;
            }
            return true;
          }),
        }))
        .filter((aisle: any) => aisle.items.length > 0);

      if (filteredItemsCount > 0) {
        setSafetyFilterNotice(
          `Safety check filtered ${filteredItemsCount} meal/grocery item(s) matching your baby's avoided allergens or dietary preference. Always verify ingredients before serving.`
        );
      }

      const normalizedParsed = {
        summary: rawData.summary || `7-Day solid food plan for ${babyName || 'Baby'} in ${selectedRegion.name}.`,
        nutritionalGapsFilled: rawData.nutritionalGapsFilled || [
          "High Iron: Bioavailable pairings for brain and blood health.",
          "Brain Fats: Localized healthy fats for motor and cognitive development.",
          "Digestive Comfort: Gentle fibers for easy transition to solids."
        ],
        days: safeDays,
        groceryAisles: safeGroceries,
        totalEstBudget: rawData.totalEstBudget || rawData.estimatedWeeklyCost || "Market Rate",
        currencySymbol: rawData.currencySymbol || selectedRegion.currency
      };

      setPlanData(normalizedParsed);
      try {
        setSafeJsonStorageItem('ama_ai_weekly_meal_plan', normalizedParsed);
      } catch {
        // Ignore storage quota errors
      }
      setCheckedGroceries([]);
    } catch (err: any) {
      console.error("AI Meal Planning Error:", err);
      setErrorMsg("Failed to generate meal plan. Please check your network and try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyToGrid = () => {
    if (!planData || !planData.days) return;
    
    // Transform AI days to standard Weekly Plan format
    const transformedPlan: any = {};
    const weekDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    
    planData.days.forEach((d: any, idx: number) => {
      const dayName = weekDays[idx] || d.dayName;
      transformedPlan[dayName] = {
        Breakfast: d.breakfast?.title || null,
        Lunch: d.lunch?.title || null,
        Dinner: d.dinner?.title || null,
        Snack: d.snack?.title || null
      };
    });

    if (onApplyToWeeklyPlan) {
      onApplyToWeeklyPlan(transformedPlan);
    }

    setApplySuccess(true);
    setTimeout(() => setApplySuccess(false), 3500);
  };

  const handleCopyGroceries = () => {
    if (!planData?.groceryAisles) return;
    let text = `🛒 ${babyName || 'Baby'}'s Localized Grocery List (${selectedRegion.name})\n`;
    text += `Estimated Total: ${planData.currencySymbol}${planData.totalEstBudget}\n\n`;

    planData.groceryAisles.forEach((aisle: any) => {
      text += `📍 ${aisle.category.toUpperCase()}:\n`;
      aisle.items.forEach((item: any) => {
        text += `  • ${item.name} (${item.quantity}) - ~${item.currency}${item.estCost}\n`;
      });
      text += '\n';
    });

    void navigator.clipboard.writeText(text).catch(() => {});
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 3000);
  };

  const toggleGroceryItem = (itemName: string) => {
    setCheckedGroceries(prev => 
      prev.includes(itemName) ? prev.filter(i => i !== itemName) : [...prev, itemName]
    );
  };

  const currentDay = planData?.days?.[activeDayIndex];

  return (
    <div className="bg-white rounded-[40px] p-5 sm:p-7 border border-gray-100 shadow-xl space-y-6 text-left relative overflow-hidden">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-2 border-b border-gray-100">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-2xl shadow-2xs shrink-0">
            🥗
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                AI Baby Nutrition
              </span>
              <span className="text-[9px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                Age: {targetAge}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-serif font-black text-gray-800 mt-1">
              AI Weekly Meal Planner & Grocery
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center border-none cursor-pointer self-end sm:self-auto"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {safetyFilterNotice && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{safetyFilterNotice}</span>
        </div>
      )}

      {/* Generator Controls Bar */}
      <div className="bg-slate-50 border border-slate-100 rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Region / Currency Global Picker */}
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-gray-500 block mb-1.5 flex items-center gap-1.5">
              <span>🗺️</span>
              <span>Global Location &amp; Realities</span>
            </p>
            <button
              type="button"
              onClick={() => setIsLocationPickerOpen(true)}
              className="w-full bg-white hover:bg-sky-50/50 border border-gray-200 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-gray-800 flex items-center justify-between shadow-2xs cursor-pointer transition-all text-left"
            >
              <div className="truncate pr-2">
                <span className="block truncate">{selectedRegion.name}</span>
                <span className="text-[10px] text-sky-700 font-bold block">{selectedRegion.currency} {selectedRegion.currencyCode || ''}</span>
              </div>
              <span className="text-[10px] bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full font-black uppercase shrink-0">
                Change 🗺️
              </span>
            </button>
          </div>

          {/* Baby Age Milestone */}
          <div>
            <label htmlFor="ai-meal-stage-select" className="text-[9px] font-black uppercase tracking-widest text-gray-500 block mb-1.5 flex items-center gap-1">
              <Utensils className="w-3.5 h-3.5 text-primary" />
              <span>Developmental Stage</span>
            </label>
            <select
              id="ai-meal-stage-select"
              value={targetAge}
              onChange={(e) => setTargetAge(e.target.value)}
              className="w-full bg-white border border-gray-200 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-gray-800 focus:outline-none focus:border-primary shadow-2xs"
            >
              <option value="6 Months">6 Months (First Purees & Mashes)</option>
              <option value="7-8 Months">7-8 Months (Thick Puree & Soft BLW)</option>
              <option value="9-11 Months">9-11 Months (Finger Foods & Chunks)</option>
              <option value="12+ Months">12+ Months (Table Solids & Family Food)</option>
            </select>
          </div>

          {/* Dietary Focus */}
          <div>
            <label htmlFor="ai-meal-diet-select" className="text-[9px] font-black uppercase tracking-widest text-gray-500 block mb-1.5 flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-primary" />
              <span>Dietary Filter</span>
            </label>
            <select
              id="ai-meal-diet-select"
              value={dietaryPreference}
              onChange={(e: any) => setDietaryPreference(e.target.value)}
              className="w-full bg-white border border-gray-200 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-gray-800 focus:outline-none focus:border-primary shadow-2xs"
            >
              <option value="all">Balanced All-Round Diet</option>
              <option value="vegetarian">Plant-Based / Vegetarian</option>
              <option value="dairy_free">Dairy-Free Friendly</option>
              <option value="egg_free">Egg-Free Friendly</option>
            </select>
          </div>
        </div>

        {/* Generate Button */}
        <button
          type="button"
          disabled={isGenerating}
          onClick={handleGeneratePlan}
          className={`w-full py-4 rounded-2xl font-black uppercase tracking-widest text-xs transition-all shadow-lg cursor-pointer border-none flex items-center justify-center gap-2 ${
            isGenerating
              ? 'bg-primary/60 text-white cursor-wait'
              : 'bg-primary hover:bg-primary/95 text-white shadow-primary/25 hover:scale-[1.01] active:scale-[0.99]'
          }`}
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Optimizing Nutrition & Localizing Ingredients...</span>
            </>
          ) : (
            <>
              <Utensils className="w-4 h-4 text-white" />
              <span>{planData ? 'Regenerate Age-Optimized Weekly Plan' : 'Generate Full Weekly Plan with AI'}</span>
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-primary/10 text-gray-800 text-xs font-bold flex items-center gap-2 border border-primary/20">
          <AlertCircle className="w-4 h-4 text-primary shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Plan Data Visualization */}
      {planData && (
        <div className="space-y-6">
          {/* Summary Strategy Callout */}
          <div className="bg-primary/5 border border-primary/15 rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xl">✨</span>
              <h4 className="font-serif font-black text-gray-800 text-sm">
                Nutrition Strategy for {selectedRegion.name}
              </h4>
            </div>
            <p className="text-xs text-gray-600 leading-relaxed font-medium">
              {planData.summary}
            </p>

            {planData.nutritionalGapsFilled && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-primary/10">
                {planData.nutritionalGapsFilled.map((gap: string) => (
                  <div key={gap} className="bg-white/80 p-2.5 rounded-xl border border-primary/10 text-[11px] font-medium text-gray-700">
                    {gap}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tab Selector: Meals Schedule / Grocery Shopping List / Local Markets & Map */}
          <div className="flex bg-gray-100 p-1 rounded-2xl gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('meals')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border-none cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'meals' ? 'bg-white text-primary shadow-xs font-black' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>7-Day Meals</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('groceries')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border-none cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'groceries' ? 'bg-white text-primary shadow-xs font-black' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Grocery List</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('markets')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border-none cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'markets' ? 'bg-sky-600 text-white shadow-xs font-black' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>📍 Local Markets & Map</span>
            </button>
          </div>

          {/* Tab 3: Local Markets & Map View */}
          {activeTab === 'markets' && (
            <LocalMarketMap location={selectedRegion} onLocationChange={setSelectedRegion} />
          )}

          {/* Tab 1: 7-Day Meals View */}
          {activeTab === 'meals' && (
            <div className="space-y-4">
              {/* Day Pills Selector */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {planData.days?.map((d: any, idx: number) => (
                  <button
                    key={d.dayName || `day-${idx}`}
                    type="button"
                    onClick={() => setActiveDayIndex(idx)}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider shrink-0 transition-all border-none cursor-pointer ${
                      activeDayIndex === idx
                        ? 'bg-primary text-white shadow-xs scale-105'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {d.dayName}
                  </button>
                ))}
              </div>

              {/* Active Day Meal Cards Grid */}
              {currentDay && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Breakfast */}
                  <div className="bg-primary/5 border border-primary/20 rounded-3xl p-4 sm:p-5 space-y-2">
                    <div className="flex justify-between items-start">
                      <span className="text-[9px] font-black uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                        🌅 Breakfast
                      </span>
                      <span className="text-[9px] font-bold text-gray-500">
                        {currentDay.breakfast?.texture}
                      </span>
                    </div>
                    <h4 className="text-sm font-serif font-black text-gray-800">
                      {currentDay.breakfast?.title}
                    </h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      {currentDay.breakfast?.description}
                    </p>
                    <div className="text-[10px] font-bold text-primary pt-1">
                      ⭐ Target: {currentDay.breakfast?.keyNutrient}
                    </div>
                  </div>

                  {/* Lunch */}
                  <div className="bg-primary/5 border border-primary/20 rounded-3xl p-4 sm:p-5 space-y-2">
                    <div className="flex justify-between items-start">
                      <span className="text-[9px] font-black uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                        ☀️ Lunch
                      </span>
                      <span className="text-[9px] font-bold text-gray-500">
                        {currentDay.lunch?.texture}
                      </span>
                    </div>
                    <h4 className="text-sm font-serif font-black text-gray-800">
                      {currentDay.lunch?.title}
                    </h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      {currentDay.lunch?.description}
                    </p>
                    <div className="text-[10px] font-bold text-primary pt-1">
                      ⭐ Target: {currentDay.lunch?.keyNutrient}
                    </div>
                  </div>

                  {/* Dinner */}
                  <div className="bg-primary/5 border border-primary/20 rounded-3xl p-4 sm:p-5 space-y-2">
                    <div className="flex justify-between items-start">
                      <span className="text-[9px] font-black uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                        🌙 Dinner
                      </span>
                      <span className="text-[9px] font-bold text-gray-500">
                        {currentDay.dinner?.texture}
                      </span>
                    </div>
                    <h4 className="text-sm font-serif font-black text-gray-800">
                      {currentDay.dinner?.title}
                    </h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      {currentDay.dinner?.description}
                    </p>
                    <div className="text-[10px] font-bold text-primary pt-1">
                      ⭐ Target: {currentDay.dinner?.keyNutrient}
                    </div>
                  </div>

                  {/* Snack */}
                  <div className="bg-primary/5 border border-primary/20 rounded-3xl p-4 sm:p-5 space-y-2">
                    <div className="flex justify-between items-start">
                      <span className="text-[9px] font-black uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                        🍎 Healthy Snack
                      </span>
                      <span className="text-[9px] font-bold text-gray-500">
                        {currentDay.snack?.texture}
                      </span>
                    </div>
                    <h4 className="text-sm font-serif font-black text-gray-800">
                      {currentDay.snack?.title}
                    </h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      {currentDay.snack?.description}
                    </p>
                    <div className="text-[10px] font-bold text-primary pt-1">
                      ⭐ Target: {currentDay.snack?.keyNutrient}
                    </div>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-3 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleApplyToGrid}
                  className="flex-1 py-3.5 rounded-2xl bg-primary text-white text-xs font-black uppercase tracking-widest shadow-md shadow-primary/20 hover:bg-primary/95 transition-all cursor-pointer border-none flex items-center justify-center gap-2"
                >
                  <Calendar className="w-4 h-4" />
                  <span>{applySuccess ? 'Applied to Weekly Planner!' : 'Apply 7-Day Plan to Journal Grid'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Tab 2: Localized Grocery List */}
          {activeTab === 'groceries' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Estimated Weekly Budget</p>
                  <p className="text-xl font-serif font-black text-primary mt-0.5">
                    {planData.currencySymbol}{planData.totalEstBudget} <span className="text-xs font-sans text-gray-400 font-medium">({selectedRegion.currencyCode || selectedRegion.currency})</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyGroceries}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-gray-200 text-gray-700 text-xs font-bold hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  {copySuccess ? <Check className="w-3.5 h-3.5 text-primary" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copySuccess ? 'Copied!' : 'Copy List'}</span>
                </button>
              </div>

              <div className="space-y-3">
                {planData.groceryAisles?.map((aisle: any, idx: number) => (
                  <div key={aisle.category || `aisle-${idx}`} className="bg-white border border-gray-100 rounded-3xl p-4 sm:p-5 shadow-xs space-y-3">
                    <h4 className="text-xs font-black uppercase tracking-wider text-gray-700 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-primary" />
                      <span>{aisle.category}</span>
                    </h4>

                    <div className="space-y-2">
                      {aisle.items?.map((item: any, itemIdx: number) => {
                        const isChecked = checkedGroceries.includes(item.name);
                        const inputId = `grocery-${aisle.category}-${itemIdx}`.replaceAll(/\s+/g, '-').toLowerCase();
                        return (
                          <div
                            key={`${aisle.category}-${item.name}-${itemIdx}`}
                            className={`flex items-center justify-between p-3 rounded-2xl border transition-all select-none ${
                              isChecked
                                ? 'bg-primary/5 border-primary/20 line-through text-gray-400'
                                : 'bg-gray-50/80 border-gray-100 text-gray-800 hover:bg-gray-100'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                id={inputId}
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleGroceryItem(item.name)}
                                className="w-4 h-4 rounded text-primary accent-primary cursor-pointer"
                              />
                              <div>
                                <label htmlFor={inputId} className="text-xs font-bold block cursor-pointer">{item.name}</label>
                                <p className="text-[10px] text-gray-500 font-medium">Quantity: {item.quantity}</p>
                              </div>
                            </div>
                            <span className="text-xs font-black text-primary">
                              ~{item.currency}{item.estCost}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}
      {/* Global Location Picker Modal */}
      <GlobalLocationPickerModal
        isOpen={isLocationPickerOpen}
        onClose={() => setIsLocationPickerOpen(false)}
        currentLocation={selectedRegion}
        onSelectLocation={(loc) => {
          setSelectedRegion(loc);
        }}
      />
    </div>
  );
};
