export interface CommunityReply {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  authorLocation?: string;
  content: string;
  isExpertResponse?: boolean;
  upvotes: string[];
  sources?: { title: string; uri: string }[];
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  authorLocation: string;
  babyAgeContext?: string;
  postIntent?: "question" | "vent_reassurance" | "real_talk";
  category: string;
  title: string;
  content: string;
  tags: string[];
  upvotes: string[];
  replies: CommunityReply[];
  createdAt: string;
  updatedAt: string;
}

export interface SellerPaymentMethod {
  id: string;
  type: "local_bank" | "global_app";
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

export interface CommunityMemberKycData {
  idType: string;
  idNumberLast4: string;
  verifiedAt: string;
  legalName: string;
}

export interface CommunityMember {
  id: string;
  userId?: string;
  name: string;
  role: string;
  specialty: string;
  location: string;
  bio: string;
  topics: string[];
  phoneNumber?: string;
  email?: string;
  deviceId?: string;
  clientIp?: string;
  isKycVerified?: boolean;
  kycData?: CommunityMemberKycData;
  sellerPaymentMethods?: SellerPaymentMethod[];
  completedInPersonDealsCount?: number;
  providerLevel?: number;
  disputeStrikes?: number;
  hasProviderProtectionBadge?: boolean;
  isAccountFrozen?: boolean;
  frozenAt?: string;
  freezeReason?: string;
  joinedAt: string;
  lastActiveAt: string;
}

export interface CommunityChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  senderLocation?: string;
  text: string;
  createdAt: string;
}

export interface CommunityRoom {
  id: string;
  name: string;
  topic: string;
  description: string;
  creatorId: string;
  creatorName: string;
  creatorRole: string;
  inviteCode?: string;
  memberIds: string[];
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IndependentSpecialist {
  id: string;
  name: string;
  title: string;
  field: string;
  credentials: string;
  location: string;
  feeInfo: string;
  bio: string;
  contactInfo: string;
  registeredAt: string;
}

export interface MarketplaceProvider {
  id: string;
  ownerId?: string;
  name: string;
  title: string;
  category: string;
  listingKind?: "service" | "goods";
  offerMode?: "paid" | "gift";
  condition?: string;
  itemStatus?: "Available" | "Claimed";
  claimedById?: string;
  claimedByName?: string;
  claimedAt?: string;
  experienceYears: number;
  rateInfo: string;
  location: string;
  bio: string;
  availability: string;
  services: string[];
  registeredAt: string;
}

export interface FamilyCareRequest {
  id: string;
  ownerId?: string;
  familyName: string;
  category: string;
  needKind?: "service" | "goods";
  acceptsGift?: boolean;
  fulfillmentStatus?: "Open" | "Gifted" | "Fulfilled";
  giftedById?: string;
  giftedByName?: string;
  giftNote?: string;
  giftedAt?: string;
  title: string;
  description: string;
  schedule: string;
  location: string;
  budget: string;
  contactInfo: string;
  createdAt: string;
}

export interface MarketplaceGift {
  id: string;
  giftSourceType: "need_fulfillment" | "gift_provision";
  targetListingId: string;
  itemKind: "service" | "goods";
  category: string;
  title: string;
  description: string;
  giverId: string;
  giverName: string;
  recipientId: string;
  recipientName: string;
  status: "Offered" | "Claimed" | "Received";
  isPublic: boolean;
  createdAt: string;
}
