import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  Brain, ShieldCheck, AlertTriangle, PhoneCall, RefreshCw, Download
} from 'lucide-react';
import epdsQuestionsData from '../constants/data/epdsQuestions.json';

export interface EPDSQuestion {
  id: number;
  prompt: string;
  options: { label: string; score: number }[];
}

export const EPDS_QUESTIONS: EPDSQuestion[] = epdsQuestionsData as EPDSQuestion[];

export const EPDSTool: React.FC<{ parentName?: string }> = () => {
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const handleSelectOption = (questionId: number, score: number) => {
    setAnswers(prev => ({ ...prev, [questionId]: score }));
  };

  const answeredCount = Object.keys(answers).length;
  const isAllAnswered = answeredCount === EPDS_QUESTIONS.length;

  const totalScore = Object.values(answers).reduce((sum, val) => sum + val, 0);
  const question10Score = answers[10] || 0;
  const hasSelfHarmFlag = question10Score > 0;

  const handleReset = () => {
    setAnswers({});
  };

  // Reflection summary tier
  const getInterpretation = () => {
    if (totalScore <= 9) {
      return {
        level: 'Lower Score / Everyday Postpartum Fluctuations',
        color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
        badge: 'Score 0-9',
        summary: 'Your responses reflect mild or everyday emotional changes common in the fourth trimester. Sleep loss, shifting schedules, and fatigue can affect daily mood.',
        recommendation: 'Continue prioritizing rest blocks, warm nourishing meals, and open sharing with your partner and family circle.'
      };
    } else if (totalScore <= 12) {
      return {
        level: 'Moderate Emotional Strain Reported',
        color: 'text-sky-800 bg-sky-50 border-sky-200',
        badge: 'Score 10-12',
        summary: 'Your responses reflect noticeable emotional strain, worry, or low mood. These feelings are common after welcoming a baby, and support makes a real difference.',
        recommendation: 'Consider sharing these feelings with your obstetrician, midwife, or healthcare provider, and checking in again in 1 to 2 weeks.'
      };
    } else {
      return {
        level: 'Higher Emotional Distress Reported',
        color: 'text-sky-800 bg-sky-50 border-sky-200',
        badge: 'Score 13-30',
        summary: 'Your responses suggest you may be carrying significant emotional heaviness or strain right now. You are not alone, and talking openly with a supportive healthcare provider can help.',
        recommendation: 'Please consider sharing these notes with your doctor, obstetrician, midwife, or a maternal mental health specialist.'
      };
    }
  };

  const interpretation = getInterpretation();

  return (
    <div className="bg-white/95 backdrop-blur-xs p-6 sm:p-8 rounded-[36px] border border-white shadow-xl shadow-card/10 space-y-6 text-left">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-5">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0 shadow-inner">
            <Brain className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-primary/10 text-primary">
                Personal Self-Reflection
              </span>
              <span className="text-[10px] font-bold text-gray-400">
                7-Day Check-In
              </span>
            </div>
            <h3 className="text-xl font-serif font-black text-gray-900 mt-0.5">
              Postpartum Mood Self-Reflection Check-In
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isAllAnswered && (
            <button
              type="button"
              onClick={() => document.getElementById('epds-summary')?.scrollIntoView({ behavior: 'smooth' })}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-xs uppercase tracking-wider cursor-pointer border-none shadow-md"
            >
              View Summary
            </button>
          )}
          <button
            type="button"
            onClick={handleReset}
            className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors cursor-pointer border-none"
            title="Reset Check-In"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Description & Privacy Notice */}
      <div className="space-y-2 text-xs text-gray-600 leading-relaxed font-medium">
        <p>
          This 10-question self-reflection tool helps you notice how you have felt over the past 7 days and organize notes to share with a healthcare provider if you wish. It is for personal reflection only and is not a medical diagnosis.
        </p>
        <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-100 text-emerald-800 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            <strong>Stored Locally on Your Device:</strong> Your answers are calculated directly in your browser and are not uploaded for advertising.
          </span>
        </div>
      </div>

      {/* Immediate Critical Safety Alert if Question 10 is Flagged */}
      {hasSelfHarmFlag && (
        <div className="p-5 bg-sky-600 text-white rounded-3xl shadow-lg shadow-sky-600/20 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-6 h-6 text-white shrink-0" />
            <h4 className="text-sm font-black uppercase tracking-wider">
              Immediate Compassionate Support is Available
            </h4>
          </div>
          <p className="text-xs text-sky-100 leading-relaxed">
            You indicated experiencing thoughts of harming yourself. You are not alone, and there is immediate, confidential, and judgment-free support available right now. Please reach out to someone who can help:
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <a 
              href="tel:988" 
              className="px-4 py-2 bg-white text-sky-700 font-black rounded-xl text-xs uppercase tracking-wider no-underline shadow-sm flex items-center gap-1.5 hover:scale-105 transition-transform"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call / Text 988 (USA & Canada)</span>
            </a>
            <a 
              href="tel:18338526262" 
              className="px-4 py-2 bg-sky-700 text-white border border-sky-400 font-black rounded-xl text-xs uppercase tracking-wider no-underline flex items-center gap-1.5 hover:bg-sky-800 transition-colors"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Maternal Mental Health (1-833-852-6262)</span>
            </a>
            <a 
              href="tel:18009444773" 
              className="px-4 py-2 bg-sky-700 text-white border border-sky-400 font-black rounded-xl text-xs uppercase tracking-wider no-underline flex items-center gap-1.5 hover:bg-sky-800 transition-colors"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Maternal Warmline (1-800-944-4773)</span>
            </a>
            <a 
              href="tel:111" 
              className="px-4 py-2 bg-sky-700 text-white border border-sky-400 font-black rounded-xl text-xs uppercase tracking-wider no-underline flex items-center gap-1.5 hover:bg-sky-800 transition-colors"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>UK Advice 111 / 999 Emergency</span>
            </a>
          </div>
        </div>
      )}

      {/* Live Progress Bar & Score Counter */}
      <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-gray-100">
        <div className="space-y-1">
          <span className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
            Questions Answered: {answeredCount} / {EPDS_QUESTIONS.length}
          </span>
          <div className="w-48 sm:w-64 h-2 bg-gray-200 rounded-full overflow-hidden">
            <div 
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${(answeredCount / EPDS_QUESTIONS.length) * 100}%` }}
            />
          </div>
        </div>
        <div className="text-right">
          <span className="text-[10px] font-black uppercase text-gray-400 tracking-wider block">
            Current Score
          </span>
          <span className="text-xl font-serif font-black text-gray-900">
            {totalScore} <span className="text-xs text-gray-400 font-sans font-bold">/ 30</span>
          </span>
        </div>
      </div>

      {/* 10 Standardized EPDS Questions */}
      <div className="space-y-5">
        {EPDS_QUESTIONS.map((q) => {
          const selectedScore = answers[q.id];
          const isAnswered = selectedScore !== undefined;

          return (
            <div 
              key={q.id}
              className={`p-5 rounded-2xl border transition-all ${
                isAnswered 
                  ? 'bg-white border-primary/30 shadow-xs' 
                  : 'bg-white/80 border-gray-100 hover:border-gray-200'
              }`}
            >
              <div className="flex items-start gap-3 mb-3">
                <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {q.id}
                </span>
                <h4 className="text-sm font-bold text-gray-800 leading-snug">
                  {q.prompt}
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-9">
                {q.options.map((opt) => {
                  const isOptSelected = selectedScore === opt.score;
                  return (
                    <button
                      key={`${q.id}-${opt.score}-${opt.label}`}
                      type="button"
                      onClick={() => handleSelectOption(q.id, opt.score)}
                      className={`p-3 rounded-xl text-xs text-left font-medium transition-all cursor-pointer border flex items-center justify-between gap-2 ${
                        isOptSelected
                          ? 'bg-primary text-white border-primary shadow-sm font-bold'
                          : 'bg-slate-50 hover:bg-slate-100 text-gray-700 border-gray-100'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-md ${
                        isOptSelected ? 'bg-white/20 text-white' : 'bg-gray-200/60 text-gray-500'
                      }`}>
                        {opt.score} pt{opt.score !== 1 ? 's' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Results & Clinical Interpretation Card */}
      {isAllAnswered && (
        <motion.div
          id="epds-summary"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className={`p-6 sm:p-8 rounded-[32px] border ${interpretation.color} space-y-4 shadow-sm`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/80 border border-current shadow-2xs">
                {interpretation.badge}
              </span>
              <h4 className="text-xl font-serif font-black mt-1">
                {interpretation.level}
              </h4>
            </div>
            <div className="text-3xl font-serif font-black">
              {totalScore} <span className="text-sm font-sans font-medium opacity-70">/ 30</span>
            </div>
          </div>

          <p className="text-xs sm:text-sm leading-relaxed opacity-95">
            {interpretation.summary}
          </p>

          <div className="p-4 bg-white/80 rounded-2xl border border-current/20 text-xs leading-relaxed space-y-2">
            <strong className="block text-gray-900 font-bold uppercase tracking-wider text-[10px]">
              Suggested Supportive Next Steps:
            </strong>
            <p className="text-gray-700">
              {interpretation.recommendation}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-current/20">
            <span className="text-[10px] text-gray-500 font-semibold">
              Check-In Date: {new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  window.print();
                }}
                className="px-4 py-2 bg-white text-gray-800 text-xs font-bold rounded-xl border border-gray-200 hover:bg-gray-50 shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Print / Save Notes</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {/* Global Support Helplines Directory */}
      <div className="p-6 bg-slate-900 text-white rounded-[32px] space-y-4">
        <div className="flex items-center gap-2 text-teal-300">
          <PhoneCall className="w-5 h-5 shrink-0" />
          <h4 className="text-xs font-black uppercase tracking-widest">
            Maternal Support & Crisis Helplines (Free & Confidential)
          </h4>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          If you or someone you know is feeling overwhelmed, anxious, or down, compassionate professional counselors are available 24 hours a day:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 bg-slate-800 rounded-2xl space-y-1">
            <strong className="text-white block font-bold">24/7 Maternal Support Line (USA)</strong>
            <span className="text-teal-400 font-mono font-bold block text-sm">Call/Text 1-833-852-6262</span>
            <p className="text-[11px] text-slate-400">24/7, free, confidential perinatal emotional support in English and Spanish.</p>
          </div>
          <div className="p-3.5 bg-slate-800 rounded-2xl space-y-1">
            <strong className="text-white block font-bold">Perinatal Peer Support Warmline</strong>
            <span className="text-teal-400 font-mono font-bold block text-sm">Call/Text 1-800-944-4773</span>
            <p className="text-[11px] text-slate-400">Peer support, counselor connections, and specialized perinatal groups.</p>
          </div>
          <div className="p-3.5 bg-slate-800 rounded-2xl space-y-1">
            <strong className="text-white block font-bold">24/7 Crisis Support Line (US &amp; Canada)</strong>
            <span className="text-teal-400 font-mono font-bold block text-sm">Dial 988</span>
            <p className="text-[11px] text-slate-400">24/7 free emotional crisis response and emergency counseling.</p>
          </div>
          <div className="p-3.5 bg-slate-800 rounded-2xl space-y-1">
            <strong className="text-white block font-bold">United Kingdom &amp; Europe Resources</strong>
            <span className="text-teal-400 font-mono font-bold block text-sm">Medical Advice 111 / Emergency 999 or 112</span>
            <p className="text-[11px] text-slate-400">Contact your community midwife, local clinic, or 111 urgent advice service.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
