import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BookOpen, X, Printer, Loader2 } from 'lucide-react';

import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import ReactMarkdown from 'react-markdown';
import { apiFetch } from '../utils/apiClient';
import { safeExternalUrl } from '../utils/helpers';

export interface StorybookMemoryItem {
  id?: string;
  url?: string;
  date?: string;
  note?: string;
}

export interface StorybookGeneratorProps {
  diaryEntries: any[];
  babyName: string;
  babyAge?: string;
  loggedMeals?: any[];
  diaperLogs?: any[];
  growthLogs?: any[];
  teethingMap?: any;
  vaccineSchedule?: any[];
  memories?: StorybookMemoryItem[];
}

export const StorybookGenerator: React.FC<StorybookGeneratorProps> = ({
  diaryEntries = [],
  babyName = 'Baby',
  babyAge = '6 Months',
  loggedMeals = [],
  diaperLogs = [],
  growthLogs = [],
  teethingMap = {},
  vaccineSchedule = [],
  memories = [],
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [story, setStory] = useState('');

  const illustratedMemories = useMemo(() => {
    return (Array.isArray(memories) ? memories : [])
      .map((m) => ({
        ...m,
        safeUrl: safeExternalUrl(m?.url, true),
      }))
      .filter((m) => Boolean(m.safeUrl))
      .slice(0, 12);
  }, [memories]);

  const generateStory = async () => {
    setIsGenerating(true);
    setIsOpen(true);

    try {
      const compactMemoryContext = (Array.isArray(memories) ? memories : []).slice(0, 15).map((m) => ({
        id: m?.id,
        date: m?.date,
        note: m?.note,
      }));

      const response = await apiFetch('/api/ai/storybook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          babyName,
          babyAge,
          diaryEntries,
          loggedMeals,
          diaperLogs,
          growthLogs,
          teethingMap,
          vaccineSchedule,
          memories: compactMemoryContext,
        }),
      });
      const data = await response.json();
      setStory(data.story || '');
    } catch (error) {
      console.error('Story generation error:', error);
      setStory('Failed to generate the storybook. Please try again later.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePrint = async () => {
    const element = document.getElementById('storybook-content');
    if (!element) return;

    const canvas = await html2canvas(element, { scale: 2, useCORS: true });
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgHeight = (canvas.height * pageWidth) / canvas.width;

    let heightLeft = imgHeight;
    let position = 0;

    pdf.addImage(imgData, 'PNG', 0, position, pageWidth, imgHeight);
    heightLeft -= pageHeight;

    while (heightLeft > 0) {
      position -= pageHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, pageWidth, imgHeight);
      heightLeft -= pageHeight;
    }

    pdf.save(`${babyName}_Monthly_Storybook.pdf`);
  };

  return (
    <>
      <button
        type="button"
        onClick={generateStory}
        className="w-full bg-primary hover:bg-primary/90 text-white p-4 rounded-3xl font-black shadow-lg shadow-primary/20 flex items-center justify-between group active:scale-95 transition-all cursor-pointer border-none"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-2xl flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-white" />
          </div>
          <div className="text-left">
            <span className="block text-sm">AI Milestone Biographer</span>
            <span className="block text-[10px] font-bold text-white/80 uppercase tracking-widest">
              Generate Monthly Storybook
            </span>
          </div>
        </div>
        <BookOpen className="w-5 h-5 text-white/70 group-hover:text-white transition-colors" />
      </button>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/40 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white w-full max-w-2xl max-h-[90vh] rounded-[32px] overflow-hidden flex flex-col shadow-2xl border border-gray-100"
            >
              <div className="p-4 sm:p-6 bg-[#D2E9F9]/40 border-b border-primary/10 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-xs text-primary">
                    <BookOpen className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-gray-800">{babyName}&apos;s Monthly Story</h2>
                    <p className="text-[10px] font-black text-primary uppercase tracking-widest">
                      AI Generated Keepsake
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!isGenerating && story && (
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-xs text-gray-600 hover:text-primary transition-colors cursor-pointer border-none"
                      title="Download PDF Storybook"
                    >
                      <Printer className="w-5 h-5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-xs text-gray-400 hover:text-gray-600 transition-colors cursor-pointer border-none"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-6 sm:p-8 overflow-y-auto flex-1 space-y-4">
                {isGenerating ? (
                  <div className="h-64 flex flex-col items-center justify-center gap-4">
                    <Loader2 className="w-10 h-10 text-primary animate-spin" />
                    <p className="text-sm font-bold text-gray-500">Weaving memories into magic...</p>
                  </div>
                ) : (
                  <div id="storybook-content" className="prose max-w-none text-gray-700 bg-white p-4 rounded-xl space-y-6">
                    <ReactMarkdown>{story}</ReactMarkdown>

                    {illustratedMemories.length > 0 && (
                      <div className="not-prose pt-4 border-t border-gray-100 space-y-3">
                        <h3 className="text-base font-serif font-black text-gray-800">
                          Captured Keepsake Moments
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {illustratedMemories.map((mem, idx) => (
                            <figure
                              key={mem.id || idx}
                              className="rounded-2xl overflow-hidden border border-gray-100 bg-slate-50 p-2 m-0 space-y-2"
                            >
                              <img
                                src={mem.safeUrl}
                                alt={mem.note || 'Captured memory'}
                                className="w-full h-44 object-cover rounded-xl bg-white"
                              />
                              <figcaption className="px-1 pb-1">
                                <p className="text-[10px] font-black uppercase tracking-wider text-primary">
                                  {mem.date ? new Date(mem.date).toLocaleDateString() : 'Milestone'}
                                </p>
                                <p className="text-xs font-semibold text-gray-700 mt-0.5">
                                  {mem.note || 'Precious moment'}
                                </p>
                              </figcaption>
                            </figure>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
