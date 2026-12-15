export interface Meal {
  id: string;
  title: string;
  description: string;
  time: string;
  type: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  image: string;
  stage: 'First Purees' | 'Second Foods' | 'Soft Solids' | 'Finger Foods' | 'Weaning Prep' | 'Purees' | 'Solids' | 'Snacks';
  category?: 'Purees' | 'Solids' | 'Finger Foods' | 'Snacks' | 'Cereals';
  costPerServe?: string;
  nutrients: { label: string; value: string; icon?: string }[];
  ingredients: { name: string; amount: string }[];
  steps: string[];
}

export interface FeedingSession {
  id: string;
  startTime: number;
  duration: number; // in seconds
  type: 'breast' | 'bottle' | 'solids';
  amount?: string;
}

export type ScheduleType = 'interval' | 'specific_times' | 'weekly' | 'prn';

export interface IntervalSchedule {
  intervalHours: number; // e.g. 2, 4, 6, 8, 12
  anchorTime: string; // e.g. "08:00 AM"
  mode: 'continuous_24h' | 'waking_hours';
  wakingStart?: string; // e.g. "07:00 AM"
  wakingEnd?: string; // e.g. "09:00 PM"
}

export interface SpecificTimesSchedule {
  times: string[]; // e.g. ["08:00 AM", "02:00 PM", "08:00 PM"]
}

export interface WeeklySchedule {
  days: number[]; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  times: string[]; // e.g. ["09:00 AM", "06:00 PM"]
}

export interface PRNDoseLog {
  id: string;
  timestamp: string; // ISO string
  dosage: string;
  notes?: string;
  loggedBy?: string;
}

export interface PRNSchedule {
  minIntervalHours: number; // e.g. 4 or 6 hours minimum between doses
  maxDosesPer24h: number; // e.g. 4 maximum doses in rolling 24-hour window
  dosage: string; // e.g. "2.5 ml" or "2 drops"
  instructions?: string; // e.g. "For fever > 38.5°C or teething pain"
  doseLogs: PRNDoseLog[];
}

export interface Reminder {
  id: string;
  title: string;
  type?: string; // 'Medication' | 'Fluid Intake' | 'Activity' | 'Other' or 'meal' | 'medication' | 'hydration'
  category?: 'medication' | 'feeding' | 'hydration' | 'activity' | 'routine' | 'other';
  time?: string; // Legacy or primary anchor time, e.g. "08:00 AM"
  interval?: number; // Legacy interval in hours
  lastTriggered?: string; // ISO timestamp
  active?: boolean;
  isActive?: boolean;
  scheduleType: ScheduleType;
  intervalConfig?: IntervalSchedule;
  specificTimesConfig?: SpecificTimesSchedule;
  weeklyConfig?: WeeklySchedule;
  prnConfig?: PRNSchedule;
  dosage?: string;
  unit?: string;
  instructions?: string;
  notes?: string;
  color?: string;
  createdAt?: string;
}

export interface Activity {
  id: string;
  title: string;
  description: string;
  points: number;
  category: 'physical' | 'cognitive' | 'social' | 'sensory';
  isCompleted: boolean;
  icon: string;
}

export interface JournalEntry {
  id: string;
  date: string;
  mealId?: string;
  notes: string;
  ratings?: {
    aesthetics: number;
    taste: number;
    satisfaction: number;
    appetising: number;
    acceptance: number;
  };
  reaction?: string;
  hasAllergy: boolean;
}

export interface BabyProfile {
  id: string;
  name: string;
  dob: string;
  age: string;
  gender?: 'boy' | 'girl' | 'unspecified';
  avatarEmoji?: string;
  themeColor?: string;
  allergens?: any[];
  notes?: string;
}

export interface SellerPaymentMethod {
  id: string;
  type: 'local_bank' | 'global_app';
  isVerified?: boolean;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  appName?: string;
  handleOrEmail?: string;
  payUrl?: string;
  legalName?: string;
  country?: string;
  createdAt: string;
}

export interface MarketplacePaymentProof {
  method: string;
  amountPaid: number;
  currency: string;
  paidTimestamp: string;
  transactionId: string;
  receiptProofUrl?: string;
  screenshotUrl?: string;
  notes?: string;
  submittedAt: string;
}

export interface MarketplaceShippingProof {
  courierName: string;
  waybillNumber: string;
  receiptDocUrl?: string;
  packagePhotoUrl?: string;
  notes?: string;
  shippedAt: string;
}

export interface MarketplaceDisputeEvidence {
  reason: string;
  evidenceUrl?: string;
  notes?: string;
  filedAt: string;
}

export interface MarketplaceProviderDeliveryResponse {
  responseType: string;
  proofUrl: string;
  notes?: string;
  respondedAt: string;
}

export interface MarketplaceOrder {
  id: string;
  orderCode: string;
  listingId: string;
  itemTitle: string;
  category: string;
  itemKind: 'service' | 'goods';
  handoverType?: 'in_person' | 'shipping';
  sellerProviderLevel?: number;
  agreedAmount: number;
  currency: string;
  isInternational: boolean;
  status:
    | 'locked'
    | 'proof_submitted'
    | 'confirmed'
    | 'awaiting_dispatch'
    | 'shipped'
    | 'delivery_disputed'
    | 'courier_delivered_pending_consumer_review'
    | 'completed'
    | 'denied'
    | 'disputed'
    | 'cancelled';
  sellerId: string;
  sellerName: string;
  sellerPhone?: string;
  sellerEmail?: string;
  sellerDeviceId?: string;
  sellerKycVerified: boolean;
  buyerId: string;
  buyerName: string;
  buyerPhone?: string;
  buyerEmail?: string;
  buyerDeviceId?: string;
  buyerKycVerified: boolean;
  lockedPaymentMethod: SellerPaymentMethod;
  paymentProof?: MarketplacePaymentProof;
  reviewDeadline?: string;
  sellerSuspended?: boolean;
  confirmedAt?: string;
  deniedAt?: string;
  denialReason?: string;
  denialStatementUrl?: string;
  disputeNotes?: string;
  shippingProof?: MarketplaceShippingProof;
  dispatchDeadline?: string;
  shippedAt?: string;
  deliveryEta?: string;
  deliveryDisputedAt?: string;
  deliveryDisputeEvidence?: MarketplaceDisputeEvidence;
  providerGraceDeadline?: string;
  providerDeliveryResponse?: MarketplaceProviderDeliveryResponse;
  courierDeliveredAt?: string;
  autoCompleteDeadline?: string;
  completedAt?: string;
  isProviderFrozen?: boolean;
  isConsumerStrikeApplied?: boolean;
  providerProtectionAwarded?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceBanRecord {
  id: string;
  targetUserId: string;
  targetUserName?: string;
  targetDeviceId: string;
  targetIp?: string;
  reason: string;
  evidenceOrderId?: string;
  bannedAt: string;
  bannedBy: string;
}

export interface DisputePdfData {
  orderCode: string;
  orderId: string;
  itemTitle: string;
  category: string;
  itemKind: 'service' | 'goods';
  handoverType?: 'in_person' | 'shipping';
  agreedAmount: number;
  currency: string;
  isInternational: boolean;
  orderCreatedAt: string;
  status: string;
  sellerName: string;
  sellerPhone: string;
  sellerEmail: string;
  sellerDeviceId: string;
  sellerKycVerified: boolean;
  sellerProviderLevel?: number;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  buyerDeviceId: string;
  buyerKycVerified: boolean;
  lockedPaymentMethod: Omit<SellerPaymentMethod, 'id' | 'isVerified' | 'createdAt'>;
  paymentProof?: Partial<MarketplacePaymentProof>;
  reviewDeadline?: string;
  confirmedAt?: string;
  deniedAt?: string;
  denialReason?: string;
  denialStatementUrl?: string;
  shippingProof?: MarketplaceShippingProof;
  dispatchDeadline?: string;
  shippedAt?: string;
  deliveryEta?: string;
  deliveryDisputedAt?: string;
  deliveryDisputeEvidence?: MarketplaceDisputeEvidence;
  providerGraceDeadline?: string;
  providerDeliveryResponse?: Partial<MarketplaceProviderDeliveryResponse> & {
    responseType: string;
    respondedAt: string;
  };
  courierDeliveredAt?: string;
  autoCompleteDeadline?: string;
  completedAt?: string;
  isProviderFrozen?: boolean;
  isConsumerStrikeApplied?: boolean;
  providerProtectionAwarded?: boolean;
  chatTranscript?: Array<{
    senderName: string;
    senderRole: string;
    text: string;
    timestamp: string;
  }>;
}

