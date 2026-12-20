import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Image as ImageIcon, X, ChevronRight, ChevronLeft, Trash2 } from 'lucide-react';
import { compressImageForDatabase, safeExternalUrl } from '../utils/helpers';

export interface Memory {
  id: string;
  url: string;
  date: string;
  note: string;
  babyId?: string;
  hasImage?: boolean;
}

export const MemorySlideshow = ({
  memories,
  babyName,
  onAddMemory,
  onDeleteMemory,
}: {
  memories: Memory[];
  babyName: string;
  onAddMemory?: (mem: Memory) => void;
  onDeleteMemory?: (mem: Memory) => void;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [pendingImageUrl, setPendingImageUrl] = useState<string | null>(null);
  const [pendingNote, setPendingNote] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (isPlaying && isOpen && memories.length > 0) {
      interval = setInterval(() => {
        setCurrentIndex((prev) => (prev + 1) % memories.length);
      }, 3000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isPlaying, isOpen, memories.length]);

  useEffect(() => {
    if (memories.length === 0) {
      setIsOpen(false);
      setIsPlaying(false);
      setCurrentIndex(0);
    } else if (currentIndex >= memories.length) {
      setCurrentIndex(memories.length - 1);
    }
  }, [memories.length, currentIndex]);

  if (!memories) return null;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onAddMemory) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please choose a valid photo file.');
      return;
    }

    setUploadError('');
    setIsCompressing(true);
    try {
      const compressedUrl = await compressImageForDatabase(file, 360_000);
      setPendingImageUrl(compressedUrl);
      setPendingNote('');
    } catch {
      setUploadError('Could not process that photo. Please try another image.');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleConfirmAddMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingImageUrl || !onAddMemory) return;
    onAddMemory({
      id: `mem-${Date.now()}`,
      url: pendingImageUrl,
      date: new Date().toISOString(),
      note: pendingNote.trim() || 'Precious moment',
      hasImage: true,
    });
    setPendingImageUrl(null);
    setPendingNote('');
  };

  const activeMemory = memories[currentIndex];
  const activeSafeUrl = safeExternalUrl(activeMemory?.url, true);

  return (
    <div className="space-y-3">
      <div className="flex gap-2 mt-4">
        {memories.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setCurrentIndex(0);
              setIsOpen(true);
              setIsPlaying(true);
            }}
            className="flex-1 bg-gradient-to-br from-sky-500 to-sky-600 text-white p-4 rounded-3xl font-black shadow-lg shadow-sky-400/20 flex items-center justify-between group active:scale-95 transition-all cursor-pointer border-none"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/20 rounded-2xl flex items-center justify-center">
                <Play className="w-5 h-5 text-white ml-1" />
              </div>
              <div className="text-left">
                <span className="block text-sm">Year One Doc</span>
                <span className="block text-[10px] font-bold text-white/80 uppercase tracking-widest">
                  Play ({memories.length})
                </span>
              </div>
            </div>
          </button>
        )}

        {onAddMemory && (
          <div className="flex-1">
            <label
              htmlFor="memory-slideshow-upload"
              className="w-full bg-white border-2 border-dashed border-sky-200 text-sky-500 p-4 rounded-3xl font-black flex items-center justify-center gap-2 cursor-pointer hover:bg-sky-50 transition-all text-sm"
            >
              <ImageIcon className="w-5 h-5" />
              {isCompressing ? 'Preparing...' : 'Add Memory'}
            </label>
            <input id="memory-slideshow-upload" type="file" accept="image/*" onChange={handleUpload} disabled={isCompressing} className="hidden" />
          </div>
        )}
      </div>

      {memories.length > 0 && (
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {memories.slice(0, 12).map((mem, idx) => {
            const thumbUrl = safeExternalUrl(mem?.url, true);
            return (
              <button
                key={mem.id || idx}
                type="button"
                onClick={() => {
                  setCurrentIndex(idx);
                  setIsOpen(true);
                  setIsPlaying(false);
                }}
                className="group shrink-0 w-20 rounded-2xl overflow-hidden bg-white border border-sky-100 shadow-xs hover:border-sky-300 transition-all text-left cursor-pointer p-0"
                title={mem.note || 'View memory'}
              >
                <div className="w-20 h-16 bg-slate-100 flex items-center justify-center overflow-hidden">
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={mem.note || 'Baby memory'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-slate-300" />
                  )}
                </div>
                <div className="px-1.5 py-1">
                  <p className="text-[10px] font-bold text-gray-700 truncate">{mem.note || 'Moment'}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {uploadError && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-2xl px-3 py-2">
          {uploadError}
        </p>
      )}

      <AnimatePresence>
        {pendingImageUrl && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <form
              onSubmit={handleConfirmAddMemory}
              className="w-full max-w-md bg-white rounded-3xl p-5 shadow-2xl border border-gray-100 space-y-4 text-left"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-serif font-black text-gray-900">Save Milestone Memory</h3>
                <button
                  type="button"
                  onClick={() => {
                    setPendingImageUrl(null);
                    setPendingNote('');
                  }}
                  className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center border-none cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-2xl overflow-hidden bg-slate-100 max-h-56 flex items-center justify-center">
                <img src={pendingImageUrl} alt="Memory preview" className="w-full max-h-56 object-contain" />
              </div>
              <div>
                <label htmlFor="memory-note-input" className="block text-xs font-bold text-gray-700 mb-1">
                  Short note or milestone
                </label>
                <input
                  id="memory-note-input"
                  type="text"
                  maxLength={200}
                  value={pendingNote}
                  onChange={(e) => setPendingNote(e.target.value)}
                  placeholder="e.g. First big smile after breakfast"
                  className="w-full rounded-2xl border border-gray-200 px-3.5 py-2.5 text-xs font-semibold text-gray-800 outline-none focus:border-primary"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingImageUrl(null);
                    setPendingNote('');
                  }}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold border-none cursor-pointer"
                >
                  Save Memory
                </button>
              </div>
            </form>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && memories.length > 0 && activeMemory && (
          <div className="fixed inset-0 z-[100] flex flex-col bg-black">
            <div className="flex items-center justify-between p-4 sm:p-6 z-10 absolute top-0 left-0 right-0 bg-gradient-to-b from-black/60 to-transparent">
              <div className="text-white">
                <h2 className="text-lg font-black">{babyName}&apos;s Memories</h2>
                <p className="text-[10px] font-black text-white/70 uppercase tracking-widest">
                  {currentIndex + 1} of {memories.length} captures
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onDeleteMemory && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      onDeleteMemory(activeMemory);
                    }}
                    className="w-10 h-10 bg-red-500/70 backdrop-blur rounded-full flex items-center justify-center text-white hover:bg-red-600 transition-colors border-none cursor-pointer"
                    title="Delete memory"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setIsPlaying(false);
                  }}
                  className="w-10 h-10 bg-white/20 backdrop-blur rounded-full flex items-center justify-center text-white hover:bg-white/30 transition-colors border-none cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 relative flex items-center justify-center overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeMemory.id || currentIndex}
                  initial={{ opacity: 0, scale: 1.05 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5 }}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  {activeSafeUrl ? (
                    <img
                      src={activeSafeUrl}
                      alt={activeMemory.note || 'Memory'}
                      className="w-full h-full object-cover sm:object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-white/70 gap-3 px-6 text-center">
                      <ImageIcon className="w-12 h-12 text-white/40" />
                      <p className="text-sm font-semibold">Photo preview syncing from your Care Village record.</p>
                    </div>
                  )}
                  <div className="absolute bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white text-center">
                    <p className="text-sm font-black tracking-widest uppercase mb-2 text-sky-300">
                      {activeMemory.date ? new Date(activeMemory.date).toLocaleDateString() : 'Milestone'}
                    </p>
                    <p className="text-lg font-medium">{activeMemory.note}</p>
                  </div>
                </motion.div>
              </AnimatePresence>

              {memories.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentIndex((prev) => (prev - 1 + memories.length) % memories.length);
                    }}
                    className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 bg-black/40 backdrop-blur rounded-full flex items-center justify-center text-white hover:bg-black/60 transition-colors border-none cursor-pointer"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentIndex((prev) => (prev + 1) % memories.length);
                    }}
                    className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 bg-black/40 backdrop-blur rounded-full flex items-center justify-center text-white hover:bg-black/60 transition-colors border-none cursor-pointer"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
