import babyData from './data/babyData.json';

// Baby Care Data Constants

// 20 Primary Baby Teeth list
export const TEETH_LIST = babyData.TEETH_LIST;

export const LOCAL_REGIONS_DATABASE = babyData.LOCAL_REGIONS_DATABASE;

export const COMMON_INGREDIENTS = babyData.COMMON_INGREDIENTS;

export const DEFAULT_VACCINE_SCHEDULE = babyData.DEFAULT_VACCINE_SCHEDULE;

export const calculateVaccineScheduleFromDOB = (dobStr: string, currentSchedule: any[]) => {
  const birthDate = new Date(dobStr);
  if (Number.isNaN(birthDate.getTime())) return currentSchedule;

  const formatDate = (d: Date) => d.toISOString().split('T')[0];

  const addDays = (days: number) => {
    const d = new Date(birthDate);
    d.setDate(d.getDate() + days);
    return formatDate(d);
  };

  const addMonths = (months: number) => {
    const d = new Date(birthDate);
    d.setMonth(d.getMonth() + months);
    return formatDate(d);
  };

  const ageToDateMap: Record<string, string> = {
    'Birth': addDays(0),
    '6 Weeks': addDays(42),
    '10 Weeks': addDays(70),
    '14 Weeks': addDays(98),
    '6 Months': addMonths(6),
    '9 Months': addMonths(9),
    '12 Months': addMonths(12),
    '15 Months': addMonths(15),
    '18 Months': addMonths(18),
    '24 Months': addMonths(24),
  };

  const base = Array.isArray(currentSchedule) && currentSchedule.length > 0 ? currentSchedule : DEFAULT_VACCINE_SCHEDULE;

  return base.map((item: any) => {
    if (item.status === 'Completed') return item;
    const targetDate = ageToDateMap[item.age] || addDays(0);
    return {
      ...item,
      status: 'Scheduled',
      date: targetDate,
    };
  });
};

export const sanitizeVaccineSchedule = (schedule: any[]) => {
  if (!Array.isArray(schedule) || schedule.length === 0) {
    return DEFAULT_VACCINE_SCHEDULE;
  }

  const legacyMockDates = [
    '2026-01-15', '2026-02-28', '2026-03-28', '2026-07-20', '2026-10-12',
    '2027-01-12', '2027-04-12', '2027-07-12', '2028-01-12'
  ];
  const legacyMockEffects = [
    'Slight redness at site', 'Mild fever', 'Fussiness', 'Mild loose stool', 'Soreness at thigh', 'Slight fever'
  ];

  return schedule.map((v: any) => {
    const updated = { ...v };
    if (legacyMockDates.includes(updated.date)) {
      updated.date = '';
    }
    if (legacyMockEffects.includes(updated.sideEffects)) {
      updated.sideEffects = 'None';
    }

    if (updated.status === 'Scheduled' && !updated.date) {
      updated.status = 'Unscheduled';
    }
    if (!updated.status) {
      updated.status = updated.date ? 'Scheduled' : 'Unscheduled';
    }
    return updated;
  });
};
