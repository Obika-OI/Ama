import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, FileText, Lock, CheckCircle2, ChevronRight, X } from 'lucide-react';

interface LegalConsentModalProps {
  isOpen: boolean;
  onAccept: () => void;
  onOpenPrivacyDoc?: () => void;
  onOpenTermsDoc?: () => void;
}

export const LegalConsentModal: React.FC<LegalConsentModalProps> = ({
  isOpen,
  onAccept,
}) => {
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [agreedPrivacy, setAgreedPrivacy] = useState(false);
  const [activeDocView, setActiveDocView] = useState<'none' | 'privacy' | 'terms'>('none');

  if (!isOpen && activeDocView === 'none') return null;

  const canProceed = agreedTerms && agreedPrivacy;

  const handleConfirm = () => {
    if (!canProceed) return;
    localStorage.setItem('ama_terms_agreed_v1', new Date().toISOString());
    onAccept();
  };

  return (
    <>
      {/* First-Time User Consent Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 sm:p-6 bg-slate-900/75 backdrop-blur-md">
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 15 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className="bg-white rounded-[36px] sm:rounded-[44px] p-6 sm:p-8 max-w-md w-full border border-gray-100 shadow-2xl space-y-6 relative max-h-[90vh] overflow-y-auto text-left"
          >
            {/* Header Icon & Title */}
            <div className="flex items-center gap-4">
              <div className="w-13 h-13 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shrink-0 text-2xl">
                🛡️
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-serif font-black text-gray-800">
                  Welcome to Ama Baby
                </h2>
                <p className="text-xs text-gray-500 font-medium mt-0.5">
                  Your private baby weaning & care journal
                </p>
              </div>
            </div>

            {/* Reassuring Trust Highlights */}
            <div className="bg-slate-50 border border-slate-100 rounded-3xl p-4 space-y-3">
              <div className="flex items-start gap-3">
                <Lock className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <p className="text-xs text-gray-600 leading-relaxed">
                  <strong className="text-gray-800 font-bold">NDPR & GDPR Protected:</strong> Client-side AES-256-GCM encryption protects synced records. Child audio, photos, and care logs are never sold or used to train AI models.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <p className="text-xs text-gray-600 leading-relaxed">
                  <strong className="text-gray-800 font-bold">Strictly Non-Medical Tools:</strong> Cry analysis, diaper photo checks, meal plans, growth projections, and monitor alerts are educational aids only—never medical advice or diagnosis.
                </p>
              </div>
            </div>

            {/* Quick Links to Terms & Privacy */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setActiveDocView('terms')}
                className="flex items-center justify-between p-3 rounded-2xl bg-gray-50 hover:bg-gray-100 border border-gray-200/60 transition-all text-left cursor-pointer group"
              >
                <div className="flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-gray-500 group-hover:text-primary transition-colors" />
                  <span className="text-xs font-bold text-gray-800">Terms of Use</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-gray-400 group-hover:text-primary transition-colors" />
              </button>

              <button
                type="button"
                onClick={() => setActiveDocView('privacy')}
                className="flex items-center justify-between p-3 rounded-2xl bg-gray-50 hover:bg-gray-100 border border-gray-200/60 transition-all text-left cursor-pointer group"
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-gray-500 group-hover:text-primary transition-colors" />
                  <span className="text-xs font-bold text-gray-800">Privacy Policy</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-gray-400 group-hover:text-primary transition-colors" />
              </button>
            </div>

            {/* Interactive Consent Checkboxes */}
            <div className="space-y-3 pt-1 border-t border-gray-100">
              <label
                htmlFor="consent-terms-checkbox"
                className="flex items-start gap-3 p-3 rounded-2xl bg-gray-50/80 hover:bg-gray-100/80 cursor-pointer transition-colors select-none"
              >
                <input
                  id="consent-terms-checkbox"
                  type="checkbox"
                  checked={agreedTerms}
                  onChange={(e) => setAgreedTerms(e.target.checked)}
                  className="w-4 h-4 rounded mt-0.5 text-primary accent-primary cursor-pointer"
                />
                <span className="text-xs text-gray-700 leading-snug">
                  I am 18+ and agree to the{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveDocView('terms');
                    }}
                    className="text-primary font-bold underline cursor-pointer bg-transparent border-none p-0 inline"
                  >
                    Terms of Use
                  </button>{' '}
                  &amp; Non-Medical Disclaimers (cry analysis, diaper checks, meal plans, growth charts, and monitor alerts).
                </span>
              </label>

              <label
                htmlFor="consent-privacy-checkbox"
                className="flex items-start gap-3 p-3 rounded-2xl bg-gray-50/80 hover:bg-gray-100/80 cursor-pointer transition-colors select-none"
              >
                <input
                  id="consent-privacy-checkbox"
                  type="checkbox"
                  checked={agreedPrivacy}
                  onChange={(e) => setAgreedPrivacy(e.target.checked)}
                  className="w-4 h-4 rounded mt-0.5 text-primary accent-primary cursor-pointer"
                />
                <span className="text-xs text-gray-700 leading-snug">
                  I give explicit parental/guardian consent under the{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveDocView('privacy');
                    }}
                    className="text-primary font-bold underline cursor-pointer bg-transparent border-none p-0 inline"
                  >
                    Privacy Policy
                  </button>{' '}
                  (NDPA 2023 / NDPR &amp; GDPR) to process household child logs.
                </span>
              </label>
            </div>

            {/* Continue Button */}
            <div className="pt-2">
              <button
                type="button"
                disabled={!canProceed}
                onClick={handleConfirm}
                className={`w-full py-4 rounded-2xl font-black uppercase tracking-widest text-xs transition-all shadow-lg cursor-pointer border-none flex items-center justify-center gap-2 ${
                  canProceed
                    ? 'bg-primary text-white shadow-primary/25 hover:bg-primary/95 hover:scale-[1.01] active:scale-[0.99]'
                    : 'bg-gray-200 text-gray-400 cursor-not-allowed shadow-none'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Agree & Get Started</span>
              </button>
              {!canProceed && (
                <p className="text-[10px] text-gray-400 text-center mt-2 font-medium">
                  Please check both boxes to continue.
                </p>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {/* Full Document Viewer Modal */}
      <AnimatePresence>
        {activeDocView !== 'none' && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 sm:p-6 bg-slate-900/80 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-[36px] sm:rounded-[44px] p-6 sm:p-8 max-w-2xl w-full border border-gray-100 shadow-2xl space-y-6 relative max-h-[85vh] flex flex-col text-left"
            >
              <div className="flex justify-between items-start shrink-0 pb-3 border-b border-gray-100">
                <div>
                  <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary">
                    Legal Documentation • Version 1.0
                  </span>
                  <h3 className="text-xl sm:text-2xl font-serif font-black text-gray-800 mt-0.5">
                    {activeDocView === 'privacy' ? 'Ama Baby Privacy Policy' : 'Ama Baby Terms of Use'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDocView('none')}
                  className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center cursor-pointer border-none transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="overflow-y-auto pr-2 space-y-5 text-gray-700 text-xs leading-relaxed">
                {activeDocView === 'privacy' ? (
                  <>
                    <section className="space-y-2">
                      <h4 className="font-bold text-gray-900 text-sm">1. Controller, NDPA 2023 / NDPR &amp; GDPR Governance</h4>
                      <p>
                        Data Controller: Ama Baby Care Initiative, Oyigbo, Rivers State, Nigeria (contact: support@amababy.care). Processing follows the Nigeria Data Protection Act 2023 (NDPA), NDPR, EU/UK GDPR (Articles 5, 6, 7, 8, 9, and 15–22), and US COPPA.
                      </p>
                    </section>

                    <section className="space-y-2">
                      <h4 className="font-bold text-gray-900 text-sm">2. Google AdSense Boundary (Public Pages Only)</h4>
                      <p>
                        Google AdSense runs strictly on public informational pages and NEVER inside logged-in family workspaces or baby monitors. Your baby's feeds, diaper observations, sleep logs, audio samples, and photos are never sold or shared with advertisers. Manage preferences at https://www.google.com/settings/ads or https://www.aboutads.info/choices/.
                      </p>
                    </section>

                    <section className="space-y-2">
                      <h4 className="font-bold text-gray-900 text-sm">3. AES-256-GCM Security &amp; Zero AI Model Training</h4>
                      <ul className="list-disc pl-5 space-y-1 text-gray-600">
                        <li><strong>Client-Side Cryptography:</strong> Synced workspace snapshots and Care Village backups use AES-256-GCM encryption with HKDF-SHA256 derived keys.</li>
                        <li><strong>Zero AI Model Training:</strong> Cry audio samples, stool/diaper photos, meal queries, and live monitor streams are processed ephemerally over TLS and are NEVER used to train external AI models.</li>
                        <li><strong>No Server Video Archival:</strong> Live Baby Monitor video/audio uses DTLS-SRTP WebRTC or short-lived TLS relay without server recording.</li>
                      </ul>
                    </section>

                    <section className="space-y-2">
                      <h4 className="font-bold text-gray-900 text-sm">4. Rights Under NDPA 2023 &amp; GDPR (30-Day SLA)</h4>
                      <p>
                        You retain rights of access, rectification, erasure, restriction, structured JSON portability, and consent withdrawal at any time inside Settings or via support@amababy.care, plus the right to complain to NDPC, your EU Supervisory Authority, or the UK ICO.
                      </p>
                    </section>
                  </>
                ) : (
                  <>
                    <section className="space-y-2">
                      <h4 className="font-bold text-gray-900 text-sm">1. Adult Guardian Eligibility</h4>
                      <p>
                        Child tracking profiles may only be operated by an adult parent, legal guardian, or explicitly authorized caregiver aged 18+. Non-waivable statutory consumer rights remain preserved worldwide.
                      </p>
                    </section>

                    <section className="space-y-2">
                      <h4 className="font-bold text-gray-900 text-sm">2. Strict Non-Medical Disclaimer Across Every Feature</h4>
                      <div className="p-3 bg-primary/5 rounded-xl border border-primary/20 text-gray-800 space-y-1.5">
                        <p>
                          <strong>NOT A MEDICAL DEVICE:</strong> Ama Baby is NOT approved or cleared by NAFDAC, FDA, EU MDR, or UK MHRA and creates no doctor-patient or hospital-patient relationship.
                        </p>
                        <p>
                          Covers <strong>Acoustic Cry Analysis</strong>, <strong>Stool/Diaper Photo Checks</strong>, <strong>Meal Plans &amp; Allergen Tracking</strong>, <strong>Pediatric Growth Projections</strong>, and <strong>Live Baby Monitor Video/Audio</strong>: none diagnose disease, test stools microscopically, clear allergens, assess bone age, or replace clinical pulse oximetry or direct adult supervision. Call emergency services immediately for urgent symptoms.
                        </p>
                      </div>
                    </section>

                    <section className="space-y-2">
                      <h4 className="font-bold text-gray-900 text-sm">3. Role Access &amp; Limitation of Liability</h4>
                      <p>
                        Parents control Admin, Family, and Caregiver/Nanny permissions. To the maximum extent permitted by applicable law, all informational utilities and live network streams are provided &quot;AS IS&quot; and &quot;AS AVAILABLE&quot;.
                      </p>
                    </section>
                  </>
                )}
              </div>

              <div className="pt-3 border-t border-gray-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveDocView('none')}
                  className="w-full py-3.5 rounded-2xl bg-primary text-white font-bold text-xs uppercase tracking-widest hover:bg-primary/95 transition-colors cursor-pointer border-none"
                >
                  Close Document
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
