import React, { useState } from 'react';
import { BellRing, Check, CheckCheck, ChevronLeft, Clock, Trash2, X } from 'lucide-react';
import { playSynthesizedChime } from '../utils/scheduleEngine';

export const NotificationsScreen = ({
  onBack,
  notifications,
  setNotifications
}: {
  onBack: () => void;
  notifications: any[];
  setNotifications: React.Dispatch<React.SetStateAction<any[]>>;
}) => {
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const unreadCount = notifications.filter((n) => !n?.read).length;

  const markAsRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => (n.read ? n : { ...n, read: true })));
  };

  const removeOne = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const clearAll = () => {
    setNotifications([]);
  };

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setPermissionState(result);
      if (result === 'granted') {
        playSynthesizedChime('gentle');
        try {
          new Notification('Ama Baby Alerts Enabled', {
            body: 'You will now receive care, meal, and reminder alerts.',
            icon: '/pwa-192x192.png'
          });
        } catch {
          // ignore browser-specific constructor restriction
        }
      }
    } catch (err) {
      console.warn('Notification permission request failed:', err);
    }
  };

  const handleSendTestAlert = () => {
    playSynthesizedChime('gentle');
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setNotifications((prev) => [
      {
        id: `test-${Date.now()}`,
        title: 'Test Care Alert: Notifications are active and working.',
        time: nowLabel,
        read: false
      },
      ...prev
    ]);
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('Ama Baby Test Alert', {
          body: 'Care reminders and schedule notifications are working properly.',
          icon: '/pwa-192x192.png'
        });
      } catch {
        // ignore if service worker required
      }
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 lg:p-10 pb-32 space-y-6 bg-background min-h-screen">
      <header className="flex justify-between items-center pt-3 sm:pt-4 pb-2 px-1 gap-2">
        <button
          type="button"
          onClick={onBack}
          className="w-11 h-11 rounded-full bg-white shadow-sm flex items-center justify-center text-gray-800 hover:scale-105 transition-transform cursor-pointer border-none shrink-0"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div className="text-center">
          <h1 className="text-2xl font-serif font-black text-gray-800">Notifications</h1>
          <p className="text-[11px] font-bold text-gray-500">
            {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="text-[10px] font-black text-primary uppercase tracking-wider bg-white hover:bg-primary/5 px-3 py-1.5 rounded-full transition-colors cursor-pointer border border-primary/20 flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark Read</span>
            </button>
          )}
          {notifications.length > 0 ? (
            <button
              type="button"
              onClick={clearAll}
              className="text-[10px] font-black text-gray-500 uppercase tracking-widest bg-white/80 hover:bg-white px-3 py-1.5 rounded-full transition-colors cursor-pointer border border-gray-200 flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          ) : (
            <div className="w-11" />
          )}
        </div>
      </header>

      {permissionState !== 'unsupported' && (
        <div className="bg-card px-5 py-3.5 rounded-[24px] border border-white shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-bold text-gray-700">
            <BellRing className="w-4 h-4 text-primary shrink-0" />
            <span>
              {permissionState === 'granted' && 'Device push alerts are enabled'}
              {permissionState === 'default' && 'Enable device push alerts for scheduled reminders'}
              {permissionState === 'denied' && 'Device push alerts are blocked in browser settings'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {permissionState === 'default' && (
              <button
                type="button"
                onClick={handleEnableBrowserAlerts}
                className="px-3.5 py-1.5 rounded-full bg-primary text-white text-[11px] font-black uppercase tracking-wider border-none cursor-pointer hover:bg-primary/90"
              >
                Enable Alerts
              </button>
            )}
            <button
              type="button"
              onClick={handleSendTestAlert}
              className="px-3.5 py-1.5 rounded-full bg-white text-gray-700 text-[11px] font-bold border border-gray-200 cursor-pointer hover:border-primary/30 hover:text-primary"
            >
              Test Alert
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3.5">
        {notifications.length > 0 ? (
          notifications.map((notif) => {
            const isUnread = !notif?.read;
            return (
              <div
                key={notif.id}
                onClick={() => isUnread && markAsRead(notif.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && isUnread) {
                    e.preventDefault();
                    markAsRead(notif.id);
                  }
                }}
                className={`bg-card p-5 rounded-[28px] shadow-sm border transition-all flex justify-between items-center gap-4 ${
                  isUnread
                    ? 'border-primary/30 ring-1 ring-primary/15 cursor-pointer hover:border-primary/50'
                    : 'border-white opacity-85'
                }`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center text-xl shadow-sm shrink-0">
                    🔔
                  </div>
                  <div className="min-w-0">
                    <p className={`text-sm ${isUnread ? 'font-black text-gray-900' : 'font-semibold text-gray-700'}`}>
                      {notif.title}
                    </p>
                    {notif.desc && (
                      <p className="text-xs text-gray-500 mt-0.5">{notif.desc}</p>
                    )}
                    <div className="flex items-center gap-2 text-muted mt-1">
                      <Clock className="w-3 h-3" />
                      <span className="text-[10px] font-black uppercase tracking-widest">{notif.time}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isUnread && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        markAsRead(notif.id);
                      }}
                      title="Mark as read"
                      className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center border-none cursor-pointer hover:bg-primary/90"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeOne(notif.id);
                    }}
                    title="Dismiss notification"
                    className="w-7 h-7 rounded-full bg-white/80 hover:bg-white text-gray-400 hover:text-gray-700 flex items-center justify-center border border-gray-200/70 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="bg-card p-10 rounded-[32px] border border-white text-center space-y-3 mt-4">
            <p className="text-gray-500 text-sm font-semibold">No notifications yet.</p>
            <button
              type="button"
              onClick={handleSendTestAlert}
              className="px-4 py-2 rounded-full bg-primary text-white text-xs font-black uppercase tracking-wider border-none cursor-pointer hover:bg-primary/90"
            >
              Send Test Notification
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
