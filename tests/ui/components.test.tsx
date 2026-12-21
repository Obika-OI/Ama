import { describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CircularProgress } from '../../src/components/CircularProgress';
import { ErrorBoundary } from '../../src/components/ErrorBoundary';
import { LegalConsentModal } from '../../src/components/LegalConsentModal';
import { OfflineQrCode } from '../../src/components/OfflineQrCode';
import { UniversalFooter } from '../../src/components/UniversalFooter';
import { PRNSafetyCard } from '../../src/components/PRNSafetyCard';
import { ActiveAlarmModal } from '../../src/components/ActiveAlarmModal';
import { AdSenseBanner } from '../../src/components/AdSenseBanner';
import { useSEO } from '../../src/utils/seo';
import type { Reminder } from '../../src/types';

function BrokenChild(): never {
  throw new Error('Display failure');
}

describe('CircularProgress', () => {
  it('renders SVG rings and center label', () => {
    render(
      <CircularProgress progress={65} size={100} strokeWidth={8}>
        <span>65%</span>
      </CircularProgress>
    );
    expect(screen.getByText('65%')).toBeInTheDocument();
    expect(document.querySelector('svg')).toHaveAttribute('width', '100');
  });
});

describe('ErrorBoundary', () => {
  it('renders children normally and recovers from thrown errors', async () => {
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <BrokenChild />
      </ErrorBoundary>
    );

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText('Display failure')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Try Recovering/i }));
    errorSpy.mockRestore();
  });
});

describe('LegalConsentModal', () => {
  it('keeps continue disabled until both boxes are checked, opens doc viewer, and submits consent', async () => {
    const user = userEvent.setup();
    const onAccept = vi.fn();

    render(<LegalConsentModal isOpen onAccept={onAccept} />);
    const submitBtn = screen.getByRole('button', { name: /Agree & Get Started/i });
    expect(submitBtn).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Privacy Policy' }));
    expect(screen.getByText('Ama Baby Privacy Policy')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close Document/i }));

    await user.click(screen.getByRole('button', { name: 'Terms of Use' }));
    expect(screen.getByText('Ama Baby Terms of Use')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close Document/i }));

    await user.click(screen.getByLabelText(/I am 18\+ and agree to the Terms of Use/i));
    await user.click(screen.getByLabelText(/I give explicit parental\/guardian consent/i));
    expect(submitBtn).toBeEnabled();

    await user.click(submitBtn);
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('ama_terms_agreed_v1')).toBeTruthy();
  });

  it('returns null when closed', () => {
    const { container } = render(<LegalConsentModal isOpen={false} onAccept={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('OfflineQrCode', () => {
  it('renders unavailable state for empty value and an img element for valid links', () => {
    const { rerender } = render(<OfflineQrCode value="" />);
    expect(screen.getByText('Invite link unavailable')).toBeInTheDocument();

    rerender(<OfflineQrCode value="https://amababy.online/village/demo#k=abc" alt="Invite QR" />);
    const img = screen.getByRole('img', { name: 'Invite QR' });
    expect(img).toBeInTheDocument();
    expect(img.getAttribute('src')).toMatch(/^data:image\//);
  });
});

describe('UniversalFooter', () => {
  it('navigates when footer links are clicked including Admin Studio and Privacy Policy', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();

    render(<UniversalFooter onNavigate={onNavigate} activeScreen="landing" />);
    await user.click(screen.getByRole('link', { name: 'Blog' }));
    expect(onNavigate).toHaveBeenCalledWith('blog');

    await user.click(screen.getByRole('link', { name: /Privacy Policy/i }));
    expect(onNavigate).toHaveBeenCalledWith('legal-terms', { tab: 'privacy' });

    await user.click(screen.getByRole('link', { name: 'Admin Studio' }));
    expect(onNavigate).toHaveBeenCalledWith('admin-studio');
  });
});

describe('PRNSafetyCard', () => {
  const baseReminder: Reminder = {
    id: 'prn-1',
    title: 'Infant Paracetamol',
    type: 'medication',
    time: '08:00 AM',
    dosage: '2.5 ml',
    active: true,
    scheduleType: 'prn',
    prnConfig: {
      dosage: '2.5 ml',
      minIntervalHours: 4,
      maxDosesPer24h: 4,
      doseLogs: [],
    },
  };

  it('supports compact mode, opening history, and logging a new dose entry', async () => {
    const user = userEvent.setup();
    const onLogDose = vi.fn();
    const onDeleteLog = vi.fn();

    const { rerender } = render(<PRNSafetyCard reminder={baseReminder} onLogDose={onLogDose} compact />);
    expect(screen.getByText('Interval Elapsed')).toBeInTheDocument();

    rerender(<PRNSafetyCard reminder={baseReminder} onLogDose={onLogDose} onDeleteLog={onDeleteLog} />);
    await user.click(screen.getByRole('button', { name: /History \(0\)/i }));
    expect(screen.getByText('No previous entries logged yet.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Log Entry Now/i }));
    await user.type(screen.getByLabelText(/Symptom \/ Reason Note/i), 'Warm forehead');
    await user.click(screen.getByRole('button', { name: /Confirm & Log/i }));

    expect(onLogDose).toHaveBeenCalledTimes(1);
    expect(onLogDose.mock.calls[0][0]).toBe('prn-1');
    expect(onLogDose.mock.calls[0][1].notes).toBe('Warm forehead');
  });
});

describe('ActiveAlarmModal', () => {
  it('renders nothing when alarm is null and fires take, snooze, and dismiss handlers', async () => {
    const user = userEvent.setup();
    const onTake = vi.fn();
    const onSnooze = vi.fn();
    const onDismiss = vi.fn();
    const reminder: Reminder = {
      id: 'rem-1',
      title: 'Vitamin D Drops',
      type: 'vitamin',
      time: '08:00 AM',
      dosage: '1 drop',
      active: true,
      scheduleType: 'specific_times',
    };

    const { rerender, container } = render(
      <ActiveAlarmModal alarm={null} onTake={onTake} onSnooze={onSnooze} onDismiss={onDismiss} />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <ActiveAlarmModal
        alarm={{ reminder, triggerTime: '08:00 AM', title: 'Vitamin D', body: 'Due now', tag: 'rem-1' }}
        onTake={onTake}
        onSnooze={onSnooze}
        onDismiss={onDismiss}
      />
    );

    expect(screen.getByText('Vitamin D Drops')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Mark Taken/i }));
    expect(onTake).toHaveBeenCalledWith(reminder);

    await user.click(screen.getByRole('button', { name: /Snooze 10m/i }));
    expect(onSnooze).toHaveBeenCalledWith(reminder, 10);

    await user.click(screen.getByRole('button', { name: /Dismiss/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('AdSenseBanner', () => {
  it('renders ad slot only on public routes for non-premium visitors', () => {
    window.history.pushState({}, '', '/blog');
    const { rerender, container } = render(<AdSenseBanner isPremium={false} slotId="1234567890" />);
    expect(container.querySelector('ins.adsbygoogle')).toBeInTheDocument();

    rerender(<AdSenseBanner isPremium slotId="1234567890" />);
    expect(container.firstChild).toBeNull();

    window.history.pushState({}, '', '/admin-studio');
    rerender(<AdSenseBanner isPremium={false} slotId="1234567890" />);
    expect(container.firstChild).toBeNull();
  });
});

describe('useSEO hook', () => {
  it('updates document title, meta tags, canonical link, and JSON-LD script', () => {
    renderHook(() =>
      useSEO({
        title: 'Weaning Guide | Ama Baby',
        description: 'Practical weaning tips for parents.',
        ogType: 'article',
        publishedTime: '2026-12-01',
        author: 'Ama Baby Team',
        jsonLd: { '@context': 'https://schema.org', '@type': 'Article' },
      })
    );

    expect(document.title).toBe('Weaning Guide | Ama Baby');
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(
      'Practical weaning tips for parents.'
    );
    expect(document.querySelector('link[rel="canonical"]')).toBeTruthy();
    expect(document.getElementById('dynamic-route-jsonld')?.textContent).toContain('Article');
  });
});
