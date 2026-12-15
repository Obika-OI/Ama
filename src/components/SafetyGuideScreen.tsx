import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  AlertCircle,
  Moon,
  Thermometer,
  ChevronLeft,
  Info,
  Phone,
  Wind,
  Utensils,
  ArrowRight,
  MapPin,
  Home as HomeIcon,
  Check,
  Edit3
} from 'lucide-react';
import { buildCanonicalUrl, useSEO } from '../utils/seo';
import {
  getCmsSection,
  parseCmsLines,
  resolveCmsPage,
  type CmsPageOverride,
} from '../utils/cms';
import { UniversalFooter } from './UniversalFooter';
import { getEmergencyInfoForLocation, EmergencyInfo } from '../utils/emergency';

interface SafetyGuideScreenProps {
  onBack: () => void;
  onNavigateApp: (screen: string) => void;
  onConnectMealSafety?: () => void;
  cmsOverride?: CmsPageOverride;
  isSuperAdmin?: boolean;
  onEditPage?: () => void;
}

function parseChokingHazardsBody(body: string): { foods: string[]; nonFoods: string[] } {
  const lines = String(body || '').split('\n');
  let bucket: 'foods' | 'nonFoods' = 'foods';
  const foods: string[] = [];
  const nonFoods: string[] = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const upper = trimmed.toUpperCase();
    if (upper === 'FOODS' || upper === 'FOODS:') {
      bucket = 'foods';
      continue;
    }
    if (upper === 'NON-FOOD' || upper === 'NON-FOOD:' || upper === 'NONFOOD') {
      bucket = 'nonFoods';
      continue;
    }
    const clean = trimmed.replace(/^[-•*]\s*/, '').trim();
    if (bucket === 'foods') foods.push(clean);
    else nonFoods.push(clean);
  }
  return { foods, nonFoods };
}

export const SafetyGuideScreen: React.FC<SafetyGuideScreenProps> = ({
  onBack,
  onNavigateApp,
  onConnectMealSafety,
  cmsOverride,
  isSuperAdmin = false,
  onEditPage,
}) => {
  useSEO({
    title: 'Infant Safety Hub & Emergency Guide | Ama Baby',
    description: 'Practical first aid guidelines for infant choking airway support, fever observations, safe sleep, and household babyproofing.',
    canonicalUrl: buildCanonicalUrl('/safety-guide')
  });

  const [emergencyInfo, setEmergencyInfo] = useState<EmergencyInfo>(() => getEmergencyInfoForLocation());

  useEffect(() => {
    setEmergencyInfo(getEmergencyInfoForLocation());
  }, []);

  const [sleepChecks, setSleepChecks] = useState<Record<string, boolean>>({
    back: true,
    alone: true,
    firm: true,
    bare: true,
    room: true,
    temp: true,
    smoke: true
  });

  const [homeChecks, setHomeChecks] = useState<Record<string, boolean>>({
    chokingTube: true,
    cordsAnchored: true,
    potHandles: true,
    waterSupervised: true,
    medsLocked: true,
    outletCovers: true
  });

  const toggleSleepCheck = (key: string) => {
    setSleepChecks(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleHomeCheck = (key: string) => {
    setHomeChecks(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleGoToMealSafety = () => {
    if (onConnectMealSafety) {
      onConnectMealSafety();
    } else {
      onNavigateApp('safety-guide-meal');
    }
  };

  const resolved = resolveCmsPage('safety-guide', cmsOverride);
  const headerTitleSec = getCmsSection(resolved, 'header-title');
  const mealBannerSec = getCmsSection(resolved, 'meal-safety-banner');
  const chokingHeader = getCmsSection(resolved, 'choking-header');
  const chokingHeaderTags = (chokingHeader.tag || '').split('|').map((s) => s.trim());
  const chokingSteps = [
    getCmsSection(resolved, 'choking-step-1'),
    getCmsSection(resolved, 'choking-step-2'),
    getCmsSection(resolved, 'choking-step-3'),
    getCmsSection(resolved, 'choking-step-4'),
  ];
  const chokingHazardsSec = getCmsSection(resolved, 'choking-hazards');
  const hazardsTagParts = (chokingHazardsSec.tag || '').split('|').map((s) => s.trim());
  const hazardsList = parseChokingHazardsBody(chokingHazardsSec.body);

  const feverHeader = getCmsSection(resolved, 'fever-header');
  const feverHeaderTags = (feverHeader.tag || '').split('|').map((s) => s.trim());
  const feverHeaderLines = String(feverHeader.body || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const feverSubHeading = feverHeaderLines[0] || 'Comprehensive Infection Control Protocol';
  const feverSubDesc = feverHeaderLines.slice(1).join('\n\n');

  const hygieneCards = [
    { icon: '🧼', sec: getCmsSection(resolved, 'fever-card-1') },
    { icon: '✨', sec: getCmsSection(resolved, 'fever-card-2') },
    { icon: '🧤', sec: getCmsSection(resolved, 'fever-card-3') },
    { icon: '♻️', sec: getCmsSection(resolved, 'fever-card-4') },
  ];

  const feverNewborn = getCmsSection(resolved, 'fever-newborn');
  const feverTemp = getCmsSection(resolved, 'fever-temp');
  const feverSupportive = getCmsSection(resolved, 'fever-supportive');
  const feverMyths = getCmsSection(resolved, 'fever-myths');
  const feverWarnings = getCmsSection(resolved, 'fever-warnings');
  const warningBullets = parseCmsLines(feverWarnings.body);

  const sleepHeader = getCmsSection(resolved, 'sleep-header');
  const sleepHeaderTags = (sleepHeader.tag || '').split('|').map((s) => s.trim());
  const sleepKeys = ['back', 'alone', 'firm', 'bare', 'temp', 'smoke'] as const;
  const sleepItems = sleepKeys.map((key, i) => ({
    key,
    sec: getCmsSection(resolved, `sleep-${i + 1}`),
  }));

  const homeHeader = getCmsSection(resolved, 'home-header');
  const homeHeaderTags = (homeHeader.tag || '').split('|').map((s) => s.trim());
  const homeKeys = ['chokingTube', 'cordsAnchored', 'potHandles', 'waterSupervised', 'medsLocked', 'outletCovers'] as const;
  const homeItems = homeKeys.map((key, i) => ({
    key,
    sec: getCmsSection(resolved, `home-${i + 1}`),
  }));

  const noticeTitleSec = getCmsSection(resolved, 'health-notice-title');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-left">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-gray-100 px-4 py-4 sm:px-8">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 text-slate-600 hover:text-slate-900 font-bold text-xs uppercase tracking-wider bg-transparent border-none cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{headerTitleSec.body || 'Back'}</span>
          </button>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-sky-600" />
            <h1 className="font-serif font-black text-gray-900 text-lg sm:text-xl tracking-tight">
              {headerTitleSec.heading || 'Infant Safety Hub'}
            </h1>
          </div>
          <div className="min-w-[48px] flex justify-end">
            {isSuperAdmin && onEditPage && (
              <button
                type="button"
                onClick={onEditPage}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold border-none cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-teal-400" />
                <span>Edit Page</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-10 w-full text-left">

        {/* Emergency Alert Banner with Real-Time Location Awareness */}
        <section className="bg-sky-600 text-white rounded-[2.5rem] p-6 sm:p-8 shadow-xl shadow-sky-900/10 relative overflow-hidden">
          <div className="relative z-10 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em]">
                  {resolved.badge}
                </span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-[11px] font-bold">
                <MapPin className="w-3.5 h-3.5" />
                <span>Location: {emergencyInfo.city}, {emergencyInfo.country}</span>
              </div>
            </div>

            <h2 className="text-2xl sm:text-3xl font-serif font-black">
              {resolved.heroTitle}
            </h2>
            <p className="text-sm opacity-95 leading-relaxed max-w-2xl font-medium whitespace-pre-line">
              {resolved.heroSubtitle}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <a
                href={`tel:${emergencyInfo.number}`}
                className="bg-white text-sky-700 px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 no-underline shadow-md hover:bg-sky-50 transition-colors"
              >
                <Phone className="w-4 h-4 text-sky-600" />
                <span>Call Emergency ({emergencyInfo.number})</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigateApp('local-directories')}
                className="bg-sky-700 hover:bg-sky-800 text-white border border-sky-400 px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2 shadow-xs"
              >
                <MapPin className="w-4 h-4" />
                <span>Find Pediatric Care in {emergencyInfo.city}</span>
              </button>
            </div>

            {emergencyInfo.notes && (
              <p className="text-[11px] text-sky-100 opacity-90">
                Local dispatch service: {emergencyInfo.notes}
              </p>
            )}
          </div>
          <div className="absolute top-0 right-0 w-60 h-60 bg-white/10 rounded-full -mr-20 -mt-20 blur-3xl pointer-events-none" />
        </section>

        {/* Dedicated Connection to Meal Log Safety Guide Tab */}
        <section className="bg-gradient-to-r from-teal-700 to-emerald-700 text-white rounded-[2.5rem] p-6 sm:p-8 shadow-lg shadow-teal-900/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="flex items-center gap-2 text-teal-200">
              <Utensils className="w-5 h-5" />
              <span className="text-[10px] font-black uppercase tracking-widest">{mealBannerSec.tag}</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-serif font-black">
              {mealBannerSec.heading}
            </h3>
            <p className="text-xs sm:text-sm text-teal-50 leading-relaxed font-medium whitespace-pre-line">
              {mealBannerSec.body}
            </p>
          </div>
          <button
            type="button"
            onClick={handleGoToMealSafety}
            className="px-6 py-3.5 bg-white text-teal-900 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-teal-50 transition-all shadow-md flex items-center gap-2 shrink-0 cursor-pointer border-none"
          >
            <span>{resolved.primaryCtaText}</span>
            <ArrowRight className="w-4 h-4 text-teal-800" />
          </button>
        </section>

        {/* SECTION 1: Infant Choking & Airway Support */}
        <section id="choking-guide" className="bg-white rounded-[2.5rem] border border-sky-100 p-6 sm:p-10 space-y-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shadow-xs shrink-0">
                <Wind className="w-7 h-7" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-sky-600">
                  {chokingHeaderTags[0] || 'Critical Response (For Babies Under 1 Year)'}
                </span>
                <h3 className="text-2xl sm:text-3xl font-serif font-black text-gray-900">
                  {chokingHeader.heading}
                </h3>
              </div>
            </div>
            <span className="px-4 py-1.5 rounded-full bg-sky-50 text-sky-700 text-[11px] font-bold border border-sky-100 w-fit">
              {chokingHeaderTags[1] || 'Essential Action Guide'}
            </span>
          </div>

          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 text-slate-950 text-sm leading-relaxed font-medium whitespace-pre-line">
            {chokingHeader.body}
          </div>

          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {chokingSteps.map((step, idx) => (
                <div key={step.id || idx} className="p-6 bg-slate-50 rounded-3xl border border-gray-100 space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-xl bg-sky-600 text-white font-black text-xs flex items-center justify-center shrink-0">{idx + 1}</span>
                    <h4 className="font-black text-gray-900 text-base">{step.heading}</h4>
                  </div>
                  <p className="text-sm text-gray-600 leading-relaxed pl-11 whitespace-pre-line">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-sky-50 rounded-3xl p-6 border border-sky-100 space-y-4">
            <h4 className="font-black text-sky-900 text-base flex items-center gap-2">
              <AlertCircle className="w-5 h-5" />
              {chokingHazardsSec.heading}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm text-sky-800">
              <div className="space-y-2">
                <p className="font-bold">{hazardsTagParts[0] || 'Dangerous Food Textures:'}</p>
                <ul className="list-disc pl-5 space-y-1">
                  {hazardsList.foods.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <p className="font-bold">{hazardsTagParts[1] || 'Non-Food Household Risks:'}</p>
                <ul className="list-disc pl-5 space-y-1">
                  {hazardsList.nonFoods.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: Infection Control & Illness Monitoring */}
        <section id="fever-guide" className="bg-white rounded-[2.5rem] border border-sky-100 p-6 sm:p-10 space-y-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shadow-xs shrink-0">
                <Thermometer className="w-7 h-7" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-sky-600">
                  {feverHeaderTags[0] || 'Illness Management & Hygiene'}
                </span>
                <h3 className="text-2xl sm:text-3xl font-serif font-black text-gray-900">
                  {feverHeader.heading}
                </h3>
              </div>
            </div>
            <span className="px-4 py-1.5 rounded-full bg-sky-50 text-sky-800 text-[11px] font-bold border border-sky-200 w-fit">
              {feverHeaderTags[1] || 'Prevention & Monitoring'}
            </span>
          </div>

          <div className="space-y-8">
            <div className="space-y-6">
              <div className="space-y-2">
                <h4 className="text-xl font-black text-gray-900">{feverSubHeading}</h4>
                <p className="text-sm text-gray-600 leading-relaxed font-medium whitespace-pre-line">
                  {feverSubDesc}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {hygieneCards.map((card) => (
                  <div key={card.sec.id || card.sec.heading} className="p-6 bg-emerald-50 rounded-[2rem] border border-emerald-100 space-y-4 shadow-xs">
                    <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-xl shadow-sm">{card.icon}</div>
                    <h5 className="font-black text-emerald-900 text-base">{card.sec.heading}</h5>
                    <p className="text-xs text-emerald-800 leading-relaxed font-medium whitespace-pre-line">
                      {card.sec.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-8 bg-sky-50 border border-sky-200 rounded-[2.5rem] space-y-4 shadow-sm">
              <h4 className="font-black text-sky-950 text-lg flex items-center gap-2">
                <AlertCircle className="w-6 h-6" />
                {feverNewborn.heading}
              </h4>
              <p className="text-sm text-sky-900 leading-relaxed font-medium whitespace-pre-line">
                {feverNewborn.body}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-sm">
              <div className="space-y-6">
                <div className="p-8 bg-slate-50 rounded-[2.5rem] border border-gray-100 space-y-4 shadow-xs">
                  <h4 className="font-black text-gray-900 flex items-center gap-3 text-lg">
                    <span className="text-2xl">🌡️</span>
                    {feverTemp.heading}
                  </h4>
                  <p className="text-xs text-gray-600 leading-relaxed font-medium whitespace-pre-line">
                    {feverTemp.body}
                  </p>
                </div>

                <div className="p-8 bg-slate-50 rounded-[2.5rem] border border-gray-100 space-y-4 shadow-xs">
                  <h4 className="font-black text-gray-900 flex items-center gap-3 text-lg">
                    <span className="text-2xl">💧</span>
                    {feverSupportive.heading}
                  </h4>
                  <p className="text-xs text-gray-600 leading-relaxed font-medium whitespace-pre-line">
                    {feverSupportive.body}
                  </p>
                </div>
              </div>

              <div className="space-y-6">
                <div className="p-8 bg-slate-50 rounded-[2.5rem] border border-gray-100 space-y-4 shadow-xs">
                  <h4 className="font-black text-gray-900 flex items-center gap-3 text-lg">
                    <span className="text-2xl">🚫</span>
                    {feverMyths.heading}
                  </h4>
                  <p className="text-xs text-gray-600 leading-relaxed font-medium whitespace-pre-line">
                    {feverMyths.body}
                  </p>
                </div>

                <div className="p-8 bg-sky-50 rounded-[2.5rem] border border-sky-100 space-y-4 shadow-md">
                  <h4 className="font-black text-sky-950 flex items-center gap-3 text-lg">
                    <span className="text-2xl">🚨</span>
                    {feverWarnings.heading}
                  </h4>
                  <p className="text-[11px] text-sky-900 font-black uppercase tracking-[0.15em]">{feverWarnings.tag || 'Seek Immediate Emergency Care If:'}</p>
                  <ul className="text-xs text-sky-800 list-disc pl-5 space-y-2 font-medium">
                    {warningBullets.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: Safe Sleep Standards */}
        <section id="sleep-checklist" className="bg-white rounded-[2.5rem] border border-sky-100 p-6 sm:p-10 space-y-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shadow-xs shrink-0">
                <Moon className="w-7 h-7" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-sky-600">
                  {sleepHeaderTags[0] || 'Every Sleep Session, Day & Night'}
                </span>
                <h3 className="text-2xl sm:text-3xl font-serif font-black text-gray-900">
                  {sleepHeader.heading}
                </h3>
              </div>
            </div>
            <span className="px-4 py-1.5 rounded-full bg-sky-50 text-sky-700 text-[11px] font-bold border border-sky-100 w-fit">
              {sleepHeaderTags[1] || 'Safe Sleep Checklist'}
            </span>
          </div>

          <div className="space-y-4">
            <p className="text-sm text-gray-600 leading-relaxed font-medium whitespace-pre-line">
              {sleepHeader.body}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {sleepItems.map(item => (
              <button
                type="button"
                key={item.key}
                onClick={() => toggleSleepCheck(item.key)}
                className={`p-6 rounded-[2rem] border transition-all cursor-pointer flex items-start gap-4 select-none text-left w-full ${
                  sleepChecks[item.key]
                    ? 'bg-sky-50/70 border-sky-200 shadow-sm'
                    : 'bg-white border-gray-200 opacity-60'
                }`}
              >
                <div className={`w-6 h-6 rounded-lg flex items-center justify-center mt-0.5 shrink-0 ${
                  sleepChecks[item.key] ? 'bg-sky-600 text-white shadow-sm' : 'border border-gray-300 bg-white'
                }`}>
                  {sleepChecks[item.key] && <Check className="w-4 h-4 stroke-[3]" />}
                </div>
                <div className="space-y-1.5">
                  <h4 className="text-sm font-black text-gray-900">{item.sec.heading}</h4>
                  <p className="text-xs text-gray-500 leading-relaxed font-medium whitespace-pre-line">{item.sec.body}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* SECTION 4: Household Safety & Childproofing */}
        <section id="home-checklist" className="bg-white rounded-[2.5rem] border border-emerald-100 p-6 sm:p-10 space-y-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-xs shrink-0">
                <HomeIcon className="w-7 h-7" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600">
                  {homeHeaderTags[0] || 'Comprehensive Childproofing Audit'}
                </span>
                <h3 className="text-2xl sm:text-3xl font-serif font-black text-gray-900">
                  {homeHeader.heading}
                </h3>
              </div>
            </div>
            <span className="px-4 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-100 w-fit">
              {homeHeaderTags[1] || 'Room-by-Room Protection'}
            </span>
          </div>

          <div className="space-y-4 text-sm text-gray-600 leading-relaxed font-medium">
            <p className="whitespace-pre-line">{homeHeader.body}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {homeItems.map(item => (
              <button
                type="button"
                key={item.key}
                onClick={() => toggleHomeCheck(item.key)}
                className={`p-6 rounded-[2rem] border transition-all cursor-pointer flex items-start gap-4 select-none text-left w-full ${
                  homeChecks[item.key]
                    ? 'bg-emerald-50/70 border-emerald-200 shadow-sm'
                    : 'bg-white border-gray-200 opacity-60'
                }`}
              >
                <div className={`w-6 h-6 rounded-lg flex items-center justify-center mt-0.5 shrink-0 ${
                  homeChecks[item.key] ? 'bg-emerald-600 text-white shadow-sm' : 'border border-gray-300 bg-white'
                }`}>
                  {homeChecks[item.key] && <Check className="w-4 h-4 stroke-[3]" />}
                </div>
                <div className="space-y-1.5">
                  <h4 className="text-sm font-black text-gray-900">{item.sec.heading}</h4>
                  <p className="text-xs text-gray-500 leading-relaxed font-medium whitespace-pre-line">{item.sec.body}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Health Information Notice */}
        <section className="bg-white rounded-[2rem] border border-slate-100 p-6 sm:p-8 space-y-3 text-left">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-sky-50 text-sky-600 rounded-xl flex items-center justify-center">
              <Info className="w-5 h-5" />
            </div>
            <h3 className="text-base font-serif font-black text-slate-900">{noticeTitleSec.heading || 'Important Health Information Notice'}</h3>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed font-medium whitespace-pre-line">
            {resolved.footerNotice}
          </p>
        </section>

        {resolved.extraSections.length > 0 && (
          <section className="space-y-4">
            {resolved.extraSections.map((sec) => (
              <div key={`${sec.heading}-${sec.body.slice(0, 24)}`} className="bg-white rounded-3xl border border-slate-100 p-6 sm:p-8 shadow-xs space-y-2">
                {sec.tag && <span className="text-[10px] font-black uppercase tracking-wider text-primary block">{sec.tag}</span>}
                <h3 className="font-serif font-black text-lg text-slate-900">{sec.heading}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">{sec.body}</p>
              </div>
            ))}
          </section>
        )}
      </main>

      {/* Universal Footer */}
      <UniversalFooter onNavigate={onNavigateApp} activeScreen="safety-guide" />
    </div>
  );
};
