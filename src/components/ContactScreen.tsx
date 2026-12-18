import React, { useState } from 'react';
import { ArrowLeft, Mail, MessageSquare, CheckCircle, ChevronDown, ChevronUp, Clock, Edit3, MapPin } from 'lucide-react';
import { buildCanonicalUrl, useSEO } from '../utils/seo';
import {
  getCmsSection,
  resolveCmsPage,
  type CmsPageOverride,
} from '../utils/cms';
import { UniversalFooter } from './UniversalFooter';
import { apiFetch } from '../utils/apiClient';
import { auth, db, doc, setDoc } from '../firebase';

interface ContactScreenProps {
  onBack: () => void;
  onNavigateApp: (screen: string) => void;
  cmsOverride?: CmsPageOverride;
  isSuperAdmin?: boolean;
  onEditPage?: () => void;
}

export const ContactScreen: React.FC<ContactScreenProps> = ({
  onBack,
  onNavigateApp,
  cmsOverride,
  isSuperAdmin = false,
  onEditPage,
}) => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: 'support',
    message: '',
    agreeToTerms: false
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  useSEO({
    title: 'Contact Us & Help Desk | Ama Baby',
    description: 'Get in touch with the Ama Baby team through our secure digital support desk. Browse our offline parenting FAQs, recipe feedback, and help portal.',
    robots: 'index, follow',
    ogType: 'website',
    ogTitle: 'Contact Us & Help Desk | Ama Baby',
    ogDescription: 'Have a question about tracking local recipes, managing allergies, or using our secure offline sandbox? Send our support team a message.',
    canonicalUrl: buildCanonicalUrl('/contact')
  });

  const resolved = resolveCmsPage('contact', cmsOverride);
  const channelsOverview = getCmsSection(resolved, 'channels-overview');
  const channelEmail = getCmsSection(resolved, 'channel-email');
  const channelResponse = getCmsSection(resolved, 'channel-response');
  const channelAddress = getCmsSection(resolved, 'channel-address');
  const privacyPromise = getCmsSection(resolved, 'privacy-promise');
  const formHeader = getCmsSection(resolved, 'form-header');
  const formConsent = getCmsSection(resolved, 'form-consent');
  const faqHeader = getCmsSection(resolved, 'faq-header');
  const faqs = [
    getCmsSection(resolved, 'faq-1'),
    getCmsSection(resolved, 'faq-2'),
    getCmsSection(resolved, 'faq-3'),
    getCmsSection(resolved, 'faq-4'),
  ].map((s) => ({ q: s.heading, a: s.body })).filter((f) => f.q || f.a);

  const consentTitleParts = (formConsent.heading || '').split('|').map((s) => s.trim());
  const receivedTitle = consentTitleParts[0] || 'Message Received';
  const receivedBody = consentTitleParts[1] || 'Thank you for reaching out. We have logged your request and our support coordinators will get back to you within 24 to 48 hours.';

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData(prev => ({ ...prev, [name]: checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
    if (errors[name]) {
      setErrors(prev => {
        const copy = { ...prev };
        delete copy[name];
        return copy;
      });
    }
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = 'Please provide your name.';
    if (!formData.email.trim()) {
      newErrors.email = 'Please provide an email address so we can reply.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address.';
    }
    if (!formData.message.trim()) {
      newErrors.message = 'Please write a message.';
    } else if (formData.message.trim().length < 15) {
      newErrors.message = 'Please provide at least 15 characters so we can understand your inquiry.';
    }
    if (!formData.agreeToTerms) {
      newErrors.agreeToTerms = 'Please confirm that you agree to our data privacy guidelines.';
    }
    return newErrors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const trimmedName = formData.name.trim().slice(0, 80);
    const trimmedEmail = formData.email.trim().slice(0, 120);
    const trimmedSubject = formData.subject.trim().slice(0, 160) || 'support';
    const trimmedMessage = formData.message.trim().slice(0, 4000);

    setIsSubmitting(true);
    try {
      const response = await apiFetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          subject: trimmedSubject,
          message: trimmedMessage,
        }),
      });
      const result = await response.json().catch(() => ({}));
      let saved = response.ok;

      // Mirror inquiry to Firestore for signed-in non-admin users when available
      const user = auth.currentUser;
      if (user && !user.isAnonymous && !isSuperAdmin) {
        const now = new Date().toISOString();
        const rawId = typeof result?.messageRecord?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(result.messageRecord.id)
          ? result.messageRecord.id
          : `msg_${Date.now()}_${user.uid.slice(0, 8)}`;
        try {
          await setDoc(doc(db, 'contact_messages', rawId), {
            id: rawId,
            userId: user.uid,
            name: trimmedName,
            email: trimmedEmail,
            subject: trimmedSubject,
            message: trimmedMessage,
            status: 'open',
            createdAt: result?.messageRecord?.createdAt || now,
            updatedAt: result?.messageRecord?.updatedAt || now,
          });
          saved = true;
        } catch (fsErr) {
          console.warn('Contact Firestore mirror skipped:', fsErr);
        }
      }

      if (!saved) {
        setSubmitError(result?.error || 'Could not send your message right now. Please try again shortly.');
        return;
      }

      setIsSubmitted(true);
      setFormData({
        name: '',
        email: '',
        subject: 'support',
        message: '',
        agreeToTerms: false
      });
    } catch {
      setSubmitError('Network error while sending your message. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleFaq = (index: number) => {
    setOpenFaq(prev => (prev === index ? null : index));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-gray-800 flex flex-col font-sans text-left">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-gray-100 px-4 py-2 sm:px-8">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 text-slate-600 hover:text-slate-900 font-bold text-xs uppercase tracking-wider bg-transparent border-none cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <div className="flex items-center gap-0">
            <img
              src="/assets/aistudio/Untitled_design_20261103_062723_0000_e46b1476.png"
              alt="Ama Baby Logo"
              className="w-24 h-auto object-contain shrink-0 bg-transparent shadow-none"
            />
            <span className="font-serif font-black text-gray-900 text-base tracking-tight">Ama Baby</span>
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
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-8 py-12 w-full space-y-12">
        {/* Support Overview */}
        <section className="space-y-4 bg-white rounded-[2.5rem] border border-gray-100 p-6 sm:p-10 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-primary">
                {resolved.badge}
              </span>
              <h1 className="text-xl sm:text-2xl font-serif font-black text-slate-900">
                {resolved.heroTitle}
              </h1>
            </div>
          </div>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed whitespace-pre-line">
            {resolved.heroSubtitle}
          </p>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Direct Access & Contact Information */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-[2rem] border border-gray-100 p-6 sm:p-8 shadow-xs space-y-5">
              <h2 className="text-lg font-serif font-black text-slate-900">{channelsOverview.heading}</h2>
              <p className="text-slate-600 text-xs sm:text-sm leading-relaxed whitespace-pre-line">
                {channelsOverview.body}
              </p>

              <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-2xl border border-gray-200">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">{channelEmail.tag}</span>
                  <a href={channelEmail.body || `mailto:${channelEmail.heading}`} className="text-primary hover:underline font-bold text-xs sm:text-sm block">
                    {channelEmail.heading}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-2xl border border-gray-200">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">{channelResponse.tag}</span>
                  <span className="font-bold text-slate-800 text-xs sm:text-sm block">{channelResponse.heading}</span>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-2xl border border-gray-200">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">{channelAddress.tag}</span>
                  <span className="font-bold text-slate-800 text-xs sm:text-sm block">{channelAddress.heading}</span>
                  <span className="text-[11px] text-slate-600 block">{channelAddress.body}</span>
                </div>
              </div>
            </div>

            {/* Privacy Promise Card */}
            <div className="p-6 bg-slate-900 rounded-[2rem] text-white text-xs leading-relaxed space-y-2">
              <span className="text-emerald-400 font-bold block uppercase tracking-wider text-[10px]">
                {privacyPromise.tag}
              </span>
              <p className="text-slate-300 whitespace-pre-line">
                {privacyPromise.body}
              </p>
            </div>
          </div>

          {/* Right Column: Contact Form */}
          <div className="lg:col-span-7 bg-white rounded-[2rem] border border-gray-100 p-6 sm:p-8 shadow-xs">
            {isSubmitted ? (
              <div className="py-12 px-4 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-500 flex items-center justify-center mx-auto text-3xl">
                  <CheckCircle className="w-10 h-10" />
                </div>
                <h3 className="text-2xl font-serif font-black text-slate-900">{receivedTitle}</h3>
                <p className="text-slate-600 text-sm max-w-md mx-auto leading-relaxed">
                  {receivedBody}
                </p>
                <button
                  type="button"
                  onClick={() => setIsSubmitted(false)}
                  className="mt-6 px-6 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all border-none cursor-pointer"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div>
                  <h2 className="text-lg font-serif font-black text-slate-900">{formHeader.heading}</h2>
                  <p className="text-slate-500 text-xs mt-0.5">{formHeader.body}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="font-bold text-slate-700 block mb-1">Your Name *</label>
                    <input
                      id="contact-name"
                      type="text"
                      name="name"
                      value={formData.name}
                      onChange={handleInputChange}
                      placeholder="e.g. Amara Obi"
                      className={`w-full bg-slate-50 border rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none transition-colors ${
                        errors.name ? 'border-sky-400 focus:border-sky-500' : 'border-gray-200 focus:border-primary'
                      }`}
                    />
                    {errors.name && <p className="text-sky-500 text-[10px] mt-1 font-bold">{errors.name}</p>}
                  </div>

                  <div>
                    <label htmlFor="contact-email" className="font-bold text-slate-700 block mb-1">Email Address *</label>
                    <input
                      id="contact-email"
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleInputChange}
                      placeholder="e.g. amara@example.com"
                      className={`w-full bg-slate-50 border rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none transition-colors ${
                        errors.email ? 'border-sky-400 focus:border-sky-500' : 'border-gray-200 focus:border-primary'
                      }`}
                    />
                    {errors.email && <p className="text-sky-500 text-[10px] mt-1 font-bold">{errors.email}</p>}
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-subject" className="font-bold text-slate-700 block mb-1">Topic / Subject</label>
                  <select
                    id="contact-subject"
                    name="subject"
                    value={formData.subject}
                    onChange={handleInputChange}
                    className="w-full bg-slate-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-primary"
                  >
                    <option value="support">Technical Help & Offline Sync</option>
                    <option value="recipes">Weaning Recipes & Nutrition Questions</option>
                    <option value="community">Community & Peer Network Inquiries</option>
                    <option value="feedback">Suggestions & App Improvements</option>
                    <option value="other">Other Inquiry</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="contact-message" className="font-bold text-slate-700 block mb-1">Your Message *</label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    name="message"
                    value={formData.message}
                    onChange={handleInputChange}
                    placeholder="Tell us what you need assistance with..."
                    className={`w-full bg-slate-50 border rounded-xl p-3.5 text-xs font-medium text-slate-800 outline-none transition-colors resize-none ${
                      errors.message ? 'border-sky-400 focus:border-sky-500' : 'border-gray-200 focus:border-primary'
                    }`}
                  />
                  {errors.message && <p className="text-sky-500 text-[10px] mt-1 font-bold">{errors.message}</p>}
                </div>

                <div className="space-y-1">
                  <label htmlFor="contact-agree" className="flex items-start gap-2 cursor-pointer select-none">
                    <input
                      id="contact-agree"
                      type="checkbox"
                      name="agreeToTerms"
                      checked={formData.agreeToTerms}
                      onChange={handleInputChange}
                      className="mt-0.5 rounded text-primary focus:ring-primary"
                    />
                    <span className="text-[11px] text-slate-600 leading-snug">
                      {formConsent.body}
                    </span>
                  </label>
                  {errors.agreeToTerms && (
                    <p className="text-sky-500 text-[10px] font-bold">{errors.agreeToTerms}</p>
                  )}
                </div>

                {submitError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 rounded-2xl bg-primary hover:bg-primary/95 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer border-none shadow-md disabled:opacity-50"
                >
                  {isSubmitting ? 'Sending Message...' : resolved.primaryCtaText}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* FAQ Section */}
        <section className="bg-white rounded-[2.5rem] border border-gray-100 p-6 sm:p-10 shadow-xs space-y-6">
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-primary">{faqHeader.tag}</span>
            <h2 className="text-xl sm:text-2xl font-serif font-black text-slate-900">{faqHeader.heading}</h2>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-2xl border border-gray-200 bg-slate-50/60 overflow-hidden transition-all"
                >
                  <button
                    type="button"
                    onClick={() => toggleFaq(idx)}
                    className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left bg-transparent border-none cursor-pointer"
                  >
                    <span className="font-bold text-xs sm:text-sm text-slate-800">{faq.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 sm:px-5 sm:pb-5 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-gray-200 pt-3 whitespace-pre-line">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {(resolved.extraSections.length > 0 || resolved.footerNotice) && (
          <section className="space-y-4">
            {resolved.extraSections.map((sec) => (
              <div key={`${sec.heading}-${sec.body.slice(0, 24)}`} className="bg-white rounded-3xl border border-gray-100 p-6 sm:p-8 shadow-xs space-y-2">
                {sec.tag && <span className="text-[10px] font-black uppercase tracking-wider text-primary block">{sec.tag}</span>}
                <h2 className="font-serif font-black text-lg text-slate-900">{sec.heading}</h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">{sec.body}</p>
              </div>
            ))}
            {resolved.footerNotice && (
              <div className="rounded-2xl bg-slate-100 border border-slate-200 px-5 py-3 text-xs text-slate-600 font-medium text-center">
                {resolved.footerNotice}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Universal Footer */}
      <UniversalFooter onNavigate={onNavigateApp} activeScreen="contact" />
    </div>
  );
};
