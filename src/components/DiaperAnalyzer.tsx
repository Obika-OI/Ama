import React, { useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { apiFetch } from '../utils/apiClient';
import { compressImageFileToDataUrl } from '../utils/helpers';

interface DiaperAnalyzerProps {
  onAnalyze: (data: { stoolType: number; poopColor: string; symptoms: string }) => void;
}

export const DiaperAnalyzer: React.FC<DiaperAnalyzerProps> = ({ onAnalyze }) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState('');

  const handleImageCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file.');
      return;
    }

    setIsAnalyzing(true);
    setError('');

    try {
      const dataUrl = await compressImageFileToDataUrl(file, 960, 0.75);
      const commaIndex = dataUrl.indexOf(',');
      const header = commaIndex > 0 ? dataUrl.slice(0, commaIndex) : '';
      const base64data = commaIndex > 0 ? dataUrl.slice(commaIndex + 1) : '';
      const mimeMatch = header.match(/^data:([^;]+);base64$/i);
      const mimeType = mimeMatch?.[1] || file.type || 'image/jpeg';

      if (!base64data) {
        setError('Could not read the selected photo. Please try another image.');
        return;
      }

      const response = await apiFetch('/api/ai/diaper-analyzer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base64data, mimeType }),
      });

      const parsed = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(
          parsed?.error ||
            'Diaper analysis is currently unavailable. Please log the stool details manually.'
        );
        return;
      }

      if (typeof parsed.stoolType !== 'number' && !parsed.color) {
        setError('Analysis returned incomplete results. Please log the stool details manually.');
        return;
      }

      onAnalyze({
        stoolType: parsed.stoolType || 4,
        poopColor: parsed.color || 'Yellow',
        symptoms: parsed.concerns || '',
      });
    } catch (err) {
      console.error(err);
      setError('Failed to analyze image. Please check your connection and try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="bg-primary/5 border border-primary/15 rounded-2xl p-4 flex flex-col items-center justify-center text-center gap-3">
      <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center relative overflow-hidden text-primary">
        {isAnalyzing ? <Loader2 className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleImageCapture}
          disabled={isAnalyzing}
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
      </div>
      <div>
        <p className="text-sm font-bold text-gray-800">Smart Diaper Analyzer</p>
        <p className="text-[10px] font-black uppercase tracking-widest text-primary mt-1">
          {isAnalyzing ? 'Analyzing photo...' : 'Snap a photo to auto-fill'}
        </p>
      </div>
      {error && (
        <p className="text-xs text-red-700 font-bold bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl">
          {error}
        </p>
      )}
    </div>
  );
};
