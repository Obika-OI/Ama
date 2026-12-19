import React from 'react';
import { X, CheckCircle2, AlertCircle, Save, Loader2 } from 'lucide-react';

export interface InlineEditorStatusMessage {
  type: 'success' | 'error';
  text: string;
}

interface InlineEditorDrawerProps {
  icon: React.ReactNode;
  badgeText: string;
  title: string;
  statusMessage: InlineEditorStatusMessage | null;
  formId: string;
  isSaving: boolean;
  savingLabel: string;
  submitLabel: string;
  secondaryAction?: {
    icon: React.ReactNode;
    label: string;
    confirmLabel: string;
    confirmPending: boolean;
    confirmClassName: string;
    idleClassName: string;
    onClick: () => void;
    onCancelConfirm: () => void;
  };
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  children: React.ReactNode;
}

export const InlineEditorDrawer: React.FC<InlineEditorDrawerProps> = ({
  icon,
  badgeText,
  title,
  statusMessage,
  formId,
  isSaving,
  savingLabel,
  submitLabel,
  secondaryAction,
  onClose,
  onSubmit,
  children,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200">
      <div className="w-full max-w-2xl h-full bg-white shadow-2xl flex flex-col border-l border-gray-200 text-left overflow-hidden">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gray-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
              {icon}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                  {badgeText}
                </span>
              </div>
              <h3 className="text-base font-black text-gray-900 mt-0.5">{title}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="w-8 h-8 rounded-full bg-gray-200/80 hover:bg-gray-300 flex items-center justify-center text-gray-600 border-none cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {statusMessage && (
          <div
            className={`px-5 py-2.5 text-xs font-bold flex items-center gap-2 border-b ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-800 border-red-200'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <form id={formId} onSubmit={onSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {children}
        </form>

        <div className="p-4 sm:p-5 border-t border-gray-100 bg-gray-50 flex items-center justify-between gap-3">
          {secondaryAction ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isSaving}
                onClick={secondaryAction.onClick}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-bold border cursor-pointer disabled:opacity-50 transition-colors ${
                  secondaryAction.confirmPending ? secondaryAction.confirmClassName : secondaryAction.idleClassName
                }`}
              >
                {secondaryAction.icon}
                <span>{secondaryAction.confirmPending ? secondaryAction.confirmLabel : secondaryAction.label}</span>
              </button>
              {secondaryAction.confirmPending && (
                <button
                  type="button"
                  onClick={secondaryAction.onCancelConfirm}
                  className="px-2.5 py-2 rounded-xl text-xs font-semibold text-gray-600 bg-white border border-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-2xl text-xs font-bold text-gray-600 bg-transparent hover:bg-gray-200/50 border-none cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form={formId}
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider text-white bg-primary hover:bg-primary/90 shadow-md border-none cursor-pointer disabled:opacity-50 transition-all"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{isSaving ? savingLabel : submitLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
