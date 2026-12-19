import crypto from "crypto";
import { Router, type Response } from "express";
import { type AuthenticatedRequest, createRateLimiter, extractBearerToken, optionalAuth, requireAuth } from "../auth";
import { moderateCommunityContent } from "../moderation";
import { notifyAdminEmailAsync } from "../notifier";
import {
  deleteDocFromFirestore,
  liveStore,
  mirrorDocToFirestore,
  redactBanForPublic,
  sanitizeExternalUrl,
  savePersistentStore,
  type FamilyCareRequest,
  type MarketplaceBanRecord,
  type MarketplaceGift,
  type MarketplaceOrder,
  type MarketplaceProvider,
} from "../store";

const marketplaceRateLimiter = createRateLimiter({ maxRequests: 8, windowMs: 60_000, scope: "marketplace" });
const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const router = Router();

function toFirestoreProvider(provider: MarketplaceProvider): Record<string, any> {
  return {
    id: provider.id,
    ownerId: provider.ownerId,
    name: provider.name,
    title: provider.title,
    category: provider.category,
    ...(provider.listingKind ? { listingKind: provider.listingKind } : {}),
    ...(provider.offerMode ? { offerMode: provider.offerMode } : {}),
    ...(provider.condition ? { condition: provider.condition } : {}),
    ...(provider.itemStatus ? { itemStatus: provider.itemStatus } : {}),
    ...(provider.claimedById ? { claimedById: provider.claimedById } : {}),
    ...(provider.claimedByName ? { claimedByName: provider.claimedByName } : {}),
    ...(provider.claimedAt ? { claimedAt: provider.claimedAt } : {}),
    experienceYears: Number(provider.experienceYears || 0),
    rateInfo: provider.rateInfo,
    location: provider.location,
    bio: provider.bio,
    availability: provider.availability,
    services: Array.isArray(provider.services) ? provider.services.slice(0, 15) : [],
    isPublic: true,
    registeredAt: provider.registeredAt,
  };
}

function toFirestoreRequest(request: FamilyCareRequest): Record<string, any> {
  return {
    id: request.id,
    ownerId: request.ownerId,
    familyName: request.familyName,
    category: request.category,
    ...(request.needKind ? { needKind: request.needKind } : {}),
    ...(typeof request.acceptsGift === "boolean" ? { acceptsGift: request.acceptsGift } : {}),
    ...(request.fulfillmentStatus ? { fulfillmentStatus: request.fulfillmentStatus } : {}),
    ...(request.giftedById ? { giftedById: request.giftedById } : {}),
    ...(request.giftedByName ? { giftedByName: request.giftedByName } : {}),
    ...(request.giftNote ? { giftNote: request.giftNote } : {}),
    ...(request.giftedAt ? { giftedAt: request.giftedAt } : {}),
    title: request.title,
    description: request.description,
    schedule: request.schedule,
    location: request.location,
    budget: request.budget,
    isPublic: true,
    createdAt: request.createdAt,
  };
}

function toFirestoreOrder(order: MarketplaceOrder): Record<string, any> {
  return {
    id: order.id,
    orderCode: order.orderCode,
    listingId: order.listingId,
    itemTitle: order.itemTitle,
    category: order.category,
    itemKind: order.itemKind,
    ...(order.handoverType ? { handoverType: order.handoverType } : {}),
    agreedAmount: Number(order.agreedAmount || 0),
    currency: order.currency,
    isInternational: Boolean(order.isInternational),
    status: order.status,
    sellerId: order.sellerId,
    sellerName: order.sellerName,
    ...(order.sellerPhone ? { sellerPhone: order.sellerPhone } : {}),
    ...(order.sellerEmail ? { sellerEmail: order.sellerEmail } : {}),
    ...(order.sellerDeviceId ? { sellerDeviceId: order.sellerDeviceId } : {}),
    sellerKycVerified: Boolean(order.sellerKycVerified),
    ...(typeof order.sellerProviderLevel === "number" ? { sellerProviderLevel: order.sellerProviderLevel } : {}),
    buyerId: order.buyerId,
    buyerName: order.buyerName,
    ...(order.buyerPhone ? { buyerPhone: order.buyerPhone } : {}),
    ...(order.buyerEmail ? { buyerEmail: order.buyerEmail } : {}),
    ...(order.buyerDeviceId ? { buyerDeviceId: order.buyerDeviceId } : {}),
    buyerKycVerified: Boolean(order.buyerKycVerified),
    lockedPaymentMethod: order.lockedPaymentMethod,
    ...(order.paymentProof ? { paymentProof: order.paymentProof } : {}),
    ...(order.reviewDeadline ? { reviewDeadline: order.reviewDeadline } : {}),
    ...(typeof order.sellerSuspended === "boolean" ? { sellerSuspended: order.sellerSuspended } : {}),
    ...(order.confirmedAt ? { confirmedAt: order.confirmedAt } : {}),
    ...(order.deniedAt ? { deniedAt: order.deniedAt } : {}),
    ...(order.denialReason ? { denialReason: order.denialReason } : {}),
    ...(order.denialStatementUrl ? { denialStatementUrl: order.denialStatementUrl } : {}),
    ...(order.shippingProof ? { shippingProof: order.shippingProof } : {}),
    ...(order.dispatchDeadline ? { dispatchDeadline: order.dispatchDeadline } : {}),
    ...(order.shippedAt ? { shippedAt: order.shippedAt } : {}),
    ...(order.deliveryEta ? { deliveryEta: order.deliveryEta } : {}),
    ...(order.deliveryDisputedAt ? { deliveryDisputedAt: order.deliveryDisputedAt } : {}),
    ...(order.deliveryDisputeEvidence ? { deliveryDisputeEvidence: order.deliveryDisputeEvidence } : {}),
    ...(order.providerGraceDeadline ? { providerGraceDeadline: order.providerGraceDeadline } : {}),
    ...(order.providerDeliveryResponse ? { providerDeliveryResponse: order.providerDeliveryResponse } : {}),
    ...(order.courierDeliveredAt ? { courierDeliveredAt: order.courierDeliveredAt } : {}),
    ...(order.autoCompleteDeadline ? { autoCompleteDeadline: order.autoCompleteDeadline } : {}),
    ...(order.completedAt ? { completedAt: order.completedAt } : {}),
    ...(typeof order.isProviderFrozen === "boolean" ? { isProviderFrozen: order.isProviderFrozen } : {}),
    ...(typeof order.isConsumerStrikeApplied === "boolean" ? { isConsumerStrikeApplied: order.isConsumerStrikeApplied } : {}),
    ...(typeof order.providerProtectionAwarded === "boolean" ? { providerProtectionAwarded: order.providerProtectionAwarded } : {}),
    ...(order.disputeNotes ? { disputeNotes: order.disputeNotes } : {}),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

router.post("/api/community/marketplace/providers", requireAuth, marketplaceRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      id,
      name,
      title,
      category,
      listingKind = "service",
      offerMode = "paid",
      condition = "",
      experienceYears = 1,
      rateInfo = "",
      location = "",
      bio = "",
      availability = "Flexible",
      services = [],
    } = req.body || {};

    if (!name || !title || !category) {
      return res.status(400).json({ error: "Name, title, and category are required." });
    }

    const ownerId = req.authUid!;
    const ownerMember = liveStore.communityMembers.find((m) => m.id === ownerId);
    if (ownerMember?.isAccountFrozen) {
      return res.status(403).json({
        error: "Your Provider account is currently frozen due to an unresolved dispute.",
      });
    }

    const mod = await moderateCommunityContent(`${name} - ${title}\n\n${bio}`, "marketplace");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const safeId =
      typeof id === "string" && VALID_ID_PATTERN.test(id.trim())
        ? id.trim()
        : `provider-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
    const existingProvider = liveStore.marketplaceProviders.find((p) => p.id === safeId);
    if (existingProvider) {
      return res.json({ provider: existingProvider, providers: liveStore.marketplaceProviders });
    }

    const newProvider: MarketplaceProvider = {
      id: safeId,
      ownerId,
      name: String(name).trim().slice(0, 80),
      title: String(title).trim().slice(0, 120),
      category: String(category).trim().slice(0, 100),
      listingKind: listingKind === "goods" ? "goods" : "service",
      offerMode: offerMode === "gift" ? "gift" : "paid",
      ...(listingKind === "goods" && condition ? { condition: String(condition).trim().slice(0, 40) } : {}),
      ...(offerMode === "gift" ? { itemStatus: "Available" as const } : {}),
      experienceYears: listingKind === "goods" ? 0 : Math.min(80, Math.max(0, Number(experienceYears) || 1)),
      rateInfo: offerMode === "gift" ? "Free Gift (No Cost)" : String(rateInfo || "Negotiate in chat").trim().slice(0, 100),
      location: String(location).trim().slice(0, 120),
      bio: String(bio).trim().slice(0, 800),
      availability: String(availability).trim().slice(0, 100),
      services: Array.isArray(services) ? services.map((s) => String(s).trim()).slice(0, 20) : [],
      registeredAt: new Date().toISOString(),
    };

    liveStore.marketplaceProviders.unshift(newProvider);
    savePersistentStore(liveStore);
    mirrorDocToFirestore("marketplace_providers", newProvider.id, toFirestoreProvider(newProvider), extractBearerToken(req));
    return res.json({ provider: newProvider, providers: liveStore.marketplaceProviders });
  } catch {
    return res.status(500).json({ error: "Failed to create listing." });
  }
});

router.put("/api/community/marketplace/providers/:id", requireAuth, marketplaceRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id || "").trim();
    const idx = liveStore.marketplaceProviders.findIndex((p) => p.id === id);
    if (idx === -1) return res.status(404).json({ error: "Listing not found." });

    const existing = liveStore.marketplaceProviders[idx];
    if (existing.ownerId !== req.authUid && !req.isSuperAdmin) {
      return res.status(403).json({ error: "Only the owner or Super Admin can edit this listing." });
    }

    const { title, category, condition, experienceYears, rateInfo, location, bio, availability, services } = req.body || {};
    const nextTitle = typeof title === "string" && title.trim() ? title.trim().slice(0, 120) : existing.title;
    const nextBio = typeof bio === "string" ? bio.trim().slice(0, 800) : existing.bio;
    const mod = await moderateCommunityContent(`${existing.name} - ${nextTitle}\n\n${nextBio}`, "marketplace");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const updated: MarketplaceProvider = {
      ...existing,
      title: nextTitle,
      category: typeof category === "string" && category.trim() ? category.trim().slice(0, 100) : existing.category,
      condition:
        existing.listingKind === "goods" && typeof condition === "string"
          ? condition.trim().slice(0, 40)
          : existing.condition,
      experienceYears:
        existing.listingKind === "goods"
          ? 0
          : typeof experienceYears !== "undefined"
          ? Math.min(80, Math.max(0, Number(experienceYears) || 1))
          : existing.experienceYears,
      rateInfo:
        existing.offerMode === "gift"
          ? "Free Gift (No Cost)"
          : typeof rateInfo === "string" && rateInfo.trim()
          ? rateInfo.trim().slice(0, 100)
          : existing.rateInfo,
      location: typeof location === "string" ? location.trim().slice(0, 120) : existing.location,
      bio: nextBio,
      availability: typeof availability === "string" && availability.trim() ? availability.trim().slice(0, 100) : existing.availability,
      services: Array.isArray(services) ? services.map((s) => String(s).trim()).slice(0, 20) : existing.services,
    };

    liveStore.marketplaceProviders[idx] = updated;
    savePersistentStore(liveStore);
    mirrorDocToFirestore(
      "marketplace_providers",
      updated.id,
      toFirestoreProvider(updated),
      extractBearerToken(req),
      ["name", "title", "category", "listingKind", "offerMode", "condition", "itemStatus", "experienceYears", "rateInfo", "location", "bio", "availability", "services"]
    );
    return res.json({ provider: updated, providers: liveStore.marketplaceProviders });
  } catch {
    return res.status(500).json({ error: "Failed to update listing." });
  }
});

router.delete("/api/community/marketplace/providers/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || "").trim();
  const idx = liveStore.marketplaceProviders.findIndex((p) => p.id === id);
  if (idx === -1) return res.json({ success: true, providers: liveStore.marketplaceProviders });
  if (liveStore.marketplaceProviders[idx].ownerId !== req.authUid && !req.isSuperAdmin) {
    return res.status(403).json({ error: "Only the owner or Super Admin can delete this listing." });
  }
  liveStore.marketplaceProviders.splice(idx, 1);
  savePersistentStore(liveStore);
  deleteDocFromFirestore("marketplace_providers", id, extractBearerToken(req));
  return res.json({ success: true, providers: liveStore.marketplaceProviders });
});

router.post("/api/community/marketplace/requests", requireAuth, marketplaceRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      id,
      familyName,
      category,
      needKind = "service",
      acceptsGift = true,
      title,
      description,
      schedule = "Flexible",
      location = "",
      budget = "Negotiable",
      contactInfo = "",
    } = req.body || {};

    if (!familyName || !title || !description) {
      return res.status(400).json({ error: "Name, title, and description are required." });
    }

    const mod = await moderateCommunityContent(`${title}\n\n${description}`, "marketplace");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const safeReqId =
      typeof id === "string" && VALID_ID_PATTERN.test(id.trim())
        ? id.trim()
        : `req-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
    const existingReq = liveStore.marketplaceRequests.find((r) => r.id === safeReqId);
    if (existingReq) {
      return res.json({ request: existingReq, requests: liveStore.marketplaceRequests });
    }

    const newRequest: FamilyCareRequest = {
      id: safeReqId,
      ownerId: req.authUid!,
      familyName: String(familyName).trim().slice(0, 80),
      category: String(category || "General Care").trim().slice(0, 100),
      needKind: needKind === "goods" ? "goods" : "service",
      acceptsGift: Boolean(acceptsGift),
      fulfillmentStatus: "Open",
      title: String(title).trim().slice(0, 150),
      description: String(description).trim().slice(0, 1000),
      schedule: String(schedule).trim().slice(0, 100),
      location: String(location).trim().slice(0, 120),
      budget: String(budget).trim().slice(0, 100),
      contactInfo: String(contactInfo).trim().slice(0, 150),
      createdAt: new Date().toISOString(),
    };

    liveStore.marketplaceRequests.unshift(newRequest);
    savePersistentStore(liveStore);
    mirrorDocToFirestore("marketplace_requests", newRequest.id, toFirestoreRequest(newRequest), extractBearerToken(req));
    return res.json({ request: newRequest, requests: liveStore.marketplaceRequests });
  } catch {
    return res.status(500).json({ error: "Failed to create care request." });
  }
});

router.put("/api/community/marketplace/requests/:id", requireAuth, marketplaceRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id || "").trim();
    const idx = liveStore.marketplaceRequests.findIndex((r) => r.id === id);
    if (idx === -1) return res.status(404).json({ error: "Request not found." });

    const existing = liveStore.marketplaceRequests[idx];
    if (existing.ownerId !== req.authUid && !req.isSuperAdmin) {
      return res.status(403).json({ error: "Only the owner or Super Admin can edit this request." });
    }

    const { category, title, description, schedule, location, budget, acceptsGift } = req.body || {};
    const nextTitle = typeof title === "string" && title.trim() ? title.trim().slice(0, 150) : existing.title;
    const nextDesc = typeof description === "string" && description.trim() ? description.trim().slice(0, 1000) : existing.description;

    const mod = await moderateCommunityContent(`${nextTitle}\n\n${nextDesc}`, "marketplace");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const updated: FamilyCareRequest = {
      ...existing,
      category: typeof category === "string" && category.trim() ? category.trim().slice(0, 100) : existing.category,
      title: nextTitle,
      description: nextDesc,
      schedule: typeof schedule === "string" && schedule.trim() ? schedule.trim().slice(0, 100) : existing.schedule,
      location: typeof location === "string" ? location.trim().slice(0, 120) : existing.location,
      budget: typeof budget === "string" && budget.trim() ? budget.trim().slice(0, 100) : existing.budget,
      acceptsGift: typeof acceptsGift === "boolean" ? acceptsGift : existing.acceptsGift,
    };

    liveStore.marketplaceRequests[idx] = updated;
    savePersistentStore(liveStore);
    mirrorDocToFirestore(
      "marketplace_requests",
      updated.id,
      toFirestoreRequest(updated),
      extractBearerToken(req),
      ["familyName", "category", "needKind", "acceptsGift", "fulfillmentStatus", "title", "description", "schedule", "location", "budget"]
    );
    return res.json({ request: updated, requests: liveStore.marketplaceRequests });
  } catch {
    return res.status(500).json({ error: "Failed to update care request." });
  }
});

router.delete("/api/community/marketplace/requests/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || "").trim();
  const idx = liveStore.marketplaceRequests.findIndex((r) => r.id === id);
  if (idx === -1) return res.json({ success: true, requests: liveStore.marketplaceRequests });
  if (liveStore.marketplaceRequests[idx].ownerId !== req.authUid && !req.isSuperAdmin) {
    return res.status(403).json({ error: "Only the owner or Super Admin can delete this request." });
  }
  liveStore.marketplaceRequests.splice(idx, 1);
  savePersistentStore(liveStore);
  deleteDocFromFirestore("marketplace_requests", id, extractBearerToken(req));
  return res.json({ success: true, requests: liveStore.marketplaceRequests });
});

router.post("/api/community/marketplace/gifts", requireAuth, marketplaceRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      id,
      giftSourceType = "gift_provision",
      targetListingId = "",
      itemKind = "goods",
      category = "General",
      title,
      description,
      giverId = "",
      giverName = "Member",
      recipientId = "",
      recipientName = "Family",
      status = "Offered",
    } = req.body || {};

    if (!title || !description) {
      return res.status(400).json({ error: "Gift title and description are required." });
    }

    const mod = await moderateCommunityContent(`${title}\n\n${description}`, "marketplace");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const callerId = req.authUid!;
    const resolvedGiverId = giftSourceType === "need_fulfillment" ? callerId : String(giverId || callerId).slice(0, 128);
    const resolvedRecipientId = giftSourceType === "gift_provision" ? callerId : String(recipientId || callerId).slice(0, 128);

    const now = new Date().toISOString();
    let resolvedGiftStatus: MarketplaceGift["status"] = "Offered";
    if (status === "Claimed") resolvedGiftStatus = "Claimed";
    else if (status === "Received") resolvedGiftStatus = "Received";

    const newGift: MarketplaceGift = {
      id: String(id || `gift-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`).slice(0, 128),
      giftSourceType: giftSourceType === "need_fulfillment" ? "need_fulfillment" : "gift_provision",
      targetListingId: String(targetListingId).slice(0, 128),
      itemKind: itemKind === "service" ? "service" : "goods",
      category: String(category).slice(0, 100),
      title: String(title).trim().slice(0, 150),
      description: String(description).trim().slice(0, 600),
      giverId: resolvedGiverId,
      giverName: String(giverName).trim().slice(0, 80),
      recipientId: resolvedRecipientId,
      recipientName: String(recipientName).trim().slice(0, 80),
      status: resolvedGiftStatus,
      isPublic: true,
      createdAt: now,
    };

    liveStore.marketplaceGifts.unshift(newGift);

    const token = extractBearerToken(req);
    if (newGift.giftSourceType === "need_fulfillment" && newGift.targetListingId) {
      const targetReq = liveStore.marketplaceRequests.find((r) => r.id === newGift.targetListingId);
      if (targetReq) {
        targetReq.fulfillmentStatus = "Gifted";
        targetReq.giftedById = newGift.giverId;
        targetReq.giftedByName = newGift.giverName;
        targetReq.giftNote = newGift.description;
        targetReq.giftedAt = now;
        mirrorDocToFirestore(
          "marketplace_requests",
          targetReq.id,
          {
            fulfillmentStatus: targetReq.fulfillmentStatus,
            giftedById: targetReq.giftedById,
            giftedByName: targetReq.giftedByName,
            giftNote: targetReq.giftNote,
            giftedAt: targetReq.giftedAt,
          },
          token,
          ["fulfillmentStatus", "giftedById", "giftedByName", "giftNote", "giftedAt"]
        );
      }
    } else if (newGift.giftSourceType === "gift_provision" && newGift.targetListingId) {
      const targetProv = liveStore.marketplaceProviders.find((p) => p.id === newGift.targetListingId);
      if (targetProv) {
        targetProv.itemStatus = "Claimed";
        targetProv.claimedById = newGift.recipientId;
        targetProv.claimedByName = newGift.recipientName;
        targetProv.claimedAt = now;
        mirrorDocToFirestore(
          "marketplace_providers",
          targetProv.id,
          {
            itemStatus: targetProv.itemStatus,
            claimedById: targetProv.claimedById,
            claimedByName: targetProv.claimedByName,
            claimedAt: targetProv.claimedAt,
          },
          token,
          ["itemStatus", "claimedById", "claimedByName", "claimedAt"]
        );
      }
    }

    savePersistentStore(liveStore);
    mirrorDocToFirestore("marketplace_gifts", newGift.id, newGift, token);
    return res.json({ gift: newGift, gifts: liveStore.marketplaceGifts });
  } catch {
    return res.status(500).json({ error: "Failed to record marketplace gift." });
  }
});

router.get("/api/community/marketplace/orders", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const callerId = req.authUid!;
  const userOrders = req.isSuperAdmin
    ? liveStore.marketplaceOrders
    : liveStore.marketplaceOrders.filter((o) => o.buyerId === callerId || o.sellerId === callerId);
  res.json({ orders: userOrders });
});

router.post("/api/community/marketplace/orders", requireAuth, marketplaceRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      id: requestedOrderId,
      orderCode: requestedOrderCode,
      listingId,
      itemTitle,
      category = "General",
      itemKind = "goods",
      handoverType = "in_person",
      agreedAmount,
      currency = "GBP",
      isInternational = false,
      sellerId,
      sellerName,
      sellerPhone = "",
      sellerEmail = "",
      sellerDeviceId = "",
      sellerKycVerified = false,
      sellerProviderLevel = 1,
      buyerName,
      buyerPhone = "",
      buyerEmail = "",
      buyerDeviceId = "",
      buyerKycVerified = false,
      lockedPaymentMethod,
    } = req.body || {};

    const buyerId = req.authUid!;
    if (!listingId || !itemTitle || !agreedAmount || !sellerId || !lockedPaymentMethod) {
      return res.status(400).json({ error: "Missing required order creation terms or payment method." });
    }

    const isBanned = liveStore.marketplaceBans.some(
      (b) =>
        b.targetUserId === buyerId ||
        b.targetUserId === sellerId ||
        (buyerDeviceId && b.targetDeviceId === buyerDeviceId) ||
        (sellerDeviceId && b.targetDeviceId === sellerDeviceId)
    );
    if (isBanned) {
      return res.status(403).json({ error: "One of the participating accounts has been restricted from marketplace orders." });
    }

    const sellerMember = liveStore.communityMembers.find((m) => m.id === sellerId);
    if (sellerMember?.isAccountFrozen) {
      return res.status(403).json({ error: "This Provider account is temporarily paused pending resolution of an open dispute." });
    }

    const buyerMember = liveStore.communityMembers.find((m) => m.id === buyerId);
    const verifiedBuyerKyc = Boolean(buyerMember?.isKycVerified);
    const verifiedSellerKyc = Boolean(sellerMember?.isKycVerified);

    const isLevel2Provider = Boolean(
      verifiedSellerKyc &&
        ((sellerMember?.completedInPersonDealsCount || 0) >= 5 || (sellerMember?.providerLevel || 1) >= 2)
    );

    if (handoverType === "shipping" && !isLevel2Provider) {
      return res.status(403).json({
        error: "Level 2 Provider Required: Level 1 providers are limited to in-person handovers.",
      });
    }

    if (!verifiedBuyerKyc) {
      const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
      const recentBuyerOrders = liveStore.marketplaceOrders.filter(
        (o) => o.buyerId === buyerId && new Date(o.createdAt).getTime() > oneDayAgo
      );
      if (recentBuyerOrders.length >= 3) {
        return res.status(400).json({
          error: "Standard Tier limit exceeded: You may initiate up to 3 orders per day.",
        });
      }

      const numericAmount = Number(agreedAmount) || 0;
      const upperCurrency = String(currency).toUpperCase();
      const isOverLimit =
        (upperCurrency === "GBP" && numericAmount > 50) ||
        (upperCurrency === "USD" && numericAmount > 65) ||
        (upperCurrency === "EUR" && numericAmount > 60) ||
        (upperCurrency === "NGN" && numericAmount > 95000);

      if (isOverLimit) {
        return res.status(400).json({
          error: `Standard Tier limit exceeded: Single order amount (${upperCurrency} ${numericAmount}) exceeds the £50 equivalent limit.`,
        });
      }
    }

    const now = new Date().toISOString();
    const safeOrderId =
      typeof requestedOrderId === "string" && VALID_ID_PATTERN.test(requestedOrderId.trim())
        ? requestedOrderId.trim()
        : `order-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
    const safeOrderCode =
      typeof requestedOrderCode === "string" && /^ORD-[A-Z0-9-]{2,20}$/i.test(requestedOrderCode.trim())
        ? requestedOrderCode.trim().toUpperCase()
        : `ORD-${crypto.randomInt(1000, 10000)}`;

    const existingOrder = liveStore.marketplaceOrders.find((o) => o.id === safeOrderId);
    if (existingOrder) {
      const callerOrders = liveStore.marketplaceOrders.filter((o) => o.buyerId === buyerId || o.sellerId === buyerId);
      return res.json({ order: existingOrder, orders: callerOrders });
    }

    const newOrder: MarketplaceOrder = {
      id: safeOrderId,
      orderCode: safeOrderCode,
      listingId: String(listingId).slice(0, 128),
      itemTitle: String(itemTitle).slice(0, 150),
      category: String(category).slice(0, 100),
      itemKind: itemKind === "service" ? "service" : "goods",
      handoverType: handoverType === "shipping" ? "shipping" : "in_person",
      agreedAmount: Number(agreedAmount),
      currency: String(currency).slice(0, 10).toUpperCase(),
      isInternational: Boolean(isInternational),
      status: "locked",
      sellerId: String(sellerId).slice(0, 128),
      sellerName: String(sellerName || "Provider").slice(0, 80),
      sellerPhone: String(sellerPhone).slice(0, 30),
      sellerEmail: String(sellerEmail).slice(0, 100),
      sellerDeviceId: String(sellerDeviceId).slice(0, 128),
      sellerKycVerified: verifiedSellerKyc,
      sellerProviderLevel: isLevel2Provider ? 2 : 1,
      buyerId,
      buyerName: String(buyerName || "Member").slice(0, 80),
      buyerPhone: String(buyerPhone).slice(0, 30),
      buyerEmail: String(buyerEmail || req.authEmail || "").slice(0, 100),
      buyerDeviceId: String(buyerDeviceId).slice(0, 128),
      buyerKycVerified: verifiedBuyerKyc,
      lockedPaymentMethod: {
        ...lockedPaymentMethod,
        payUrl: sanitizeExternalUrl(lockedPaymentMethod?.payUrl),
      },
      createdAt: now,
      updatedAt: now,
    };

    liveStore.marketplaceOrders.unshift(newOrder);
    savePersistentStore(liveStore);
    mirrorDocToFirestore("marketplace_orders", newOrder.id, toFirestoreOrder(newOrder), extractBearerToken(req));

    const callerOrders = liveStore.marketplaceOrders.filter((o) => o.buyerId === buyerId || o.sellerId === buyerId);
    return res.json({ order: newOrder, orders: callerOrders });
  } catch {
    return res.status(500).json({ error: "Failed to create marketplace order." });
  }
});

function creditCompletedOrderSeller(sellerId: string) {
  const sellerMem = liveStore.communityMembers.find((m) => m.id === sellerId);
  if (!sellerMem) return;
  sellerMem.completedInPersonDealsCount = (sellerMem.completedInPersonDealsCount || 0) + 1;
  if (sellerMem.completedInPersonDealsCount >= 5 && sellerMem.isKycVerified) {
    sellerMem.providerLevel = 2;
  }
}

router.patch("/api/community/marketplace/orders/:orderId", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { orderId } = req.params;
    const callerId = req.authUid!;
    const order = liveStore.marketplaceOrders.find((o) => o.id === orderId);
    if (!order) {
      return res.status(404).json({ error: "Order not found." });
    }

    const isBuyer = order.buyerId === callerId;
    const isSeller = order.sellerId === callerId;
    if (!isBuyer && !isSeller && !req.isSuperAdmin) {
      return res.status(403).json({ error: "Only the buyer, provider, or Super Admin can update this order." });
    }

    const {
      action,
      paymentProof,
      denialReason,
      denialStatementUrl,
      shippingProof,
      deliveryEta,
      deliveryDisputeEvidence,
      providerDeliveryResponse,
      resolution,
      disputeNotes,
    } = req.body || {};

    const now = new Date().toISOString();

    if (action === "submit_proof") {
      if (!isBuyer) return res.status(403).json({ error: "Only the buyer can submit payment proof." });
      if (!paymentProof?.transactionId) {
        return res.status(400).json({ error: "Payment proof with official transaction ID is required." });
      }
      order.status = "proof_submitted";
      order.paymentProof = {
        method: String(paymentProof.method || "Bank Transfer").slice(0, 50),
        amountPaid: Number(paymentProof.amountPaid || order.agreedAmount),
        currency: String(paymentProof.currency || order.currency).slice(0, 10),
        paidTimestamp: String(paymentProof.paidTimestamp || now).slice(0, 64),
        transactionId: String(paymentProof.transactionId).trim().slice(0, 128),
        receiptProofUrl: sanitizeExternalUrl(paymentProof.receiptProofUrl, true),
        screenshotUrl: sanitizeExternalUrl(paymentProof.screenshotUrl, true),
        notes: paymentProof.notes ? String(paymentProof.notes).slice(0, 500) : undefined,
        submittedAt: now,
      };
      const windowHours = order.isInternational ? 48 : 24;
      order.reviewDeadline = new Date(Date.now() + windowHours * 3600_000).toISOString();
    } else if (action === "confirm_receipt") {
      if (!isSeller) return res.status(403).json({ error: "Only the provider can confirm payment receipt." });
      order.confirmedAt = now;
      if (order.handoverType === "shipping") {
        order.status = "awaiting_dispatch";
        order.dispatchDeadline = new Date(Date.now() + 48 * 3600_000).toISOString();
      } else {
        order.status = "completed";
        order.completedAt = now;
        creditCompletedOrderSeller(order.sellerId);
      }
    } else if (action === "upload_shipping_proof") {
      if (!isSeller) return res.status(403).json({ error: "Only the provider can upload dispatch proof." });
      if (!shippingProof?.courierName || !shippingProof?.waybillNumber) {
        return res.status(400).json({ error: "Courier company name and waybill number are required." });
      }
      order.status = "shipped";
      order.shippedAt = now;
      order.deliveryEta = String(deliveryEta || new Date(Date.now() + 72 * 3600_000).toISOString());
      order.shippingProof = {
        courierName: String(shippingProof.courierName).slice(0, 80),
        waybillNumber: String(shippingProof.waybillNumber).trim().slice(0, 100),
        receiptDocUrl: sanitizeExternalUrl(shippingProof.receiptDocUrl, true),
        packagePhotoUrl: sanitizeExternalUrl(shippingProof.packagePhotoUrl, true),
        notes: shippingProof.notes ? String(shippingProof.notes).slice(0, 500) : undefined,
        shippedAt: now,
      };
    } else if (action === "report_non_delivery") {
      if (!isBuyer) return res.status(403).json({ error: "Only the buyer can report non-delivery." });
      if (!deliveryDisputeEvidence?.reason) {
        return res.status(400).json({ error: "Reason and evidence are required to report non-delivery." });
      }
      order.status = "delivery_disputed";
      order.deliveryDisputedAt = now;
      order.deliveryDisputeEvidence = {
        reason: String(deliveryDisputeEvidence.reason).slice(0, 500),
        evidenceUrl: sanitizeExternalUrl(deliveryDisputeEvidence.evidenceUrl, true),
        notes: deliveryDisputeEvidence.notes ? String(deliveryDisputeEvidence.notes).slice(0, 500) : undefined,
        filedAt: now,
      };
      order.providerGraceDeadline = new Date(Date.now() + 24 * 3600_000).toISOString();
    } else if (action === "provider_grace_response") {
      if (!isSeller) return res.status(403).json({ error: "Only the provider can submit delivery proof." });
      if (!providerDeliveryResponse?.proofUrl) {
        return res.status(400).json({ error: "Official courier delivery proof URL is required." });
      }
      order.status = "courier_delivered_pending_consumer_review";
      order.courierDeliveredAt = now;
      order.providerDeliveryResponse = {
        responseType: String(providerDeliveryResponse.responseType || "Courier Delivered Tracking").slice(0, 100),
        proofUrl: sanitizeExternalUrl(providerDeliveryResponse.proofUrl, true) || "",
        notes: providerDeliveryResponse.notes ? String(providerDeliveryResponse.notes).slice(0, 500) : undefined,
        respondedAt: now,
      };
      order.autoCompleteDeadline = new Date(Date.now() + 48 * 3600_000).toISOString();
    } else if (action === "auto_complete_delivery" || action === "confirm_delivery_received") {
      if (!isBuyer && action === "confirm_delivery_received") {
        return res.status(403).json({ error: "Only the buyer can confirm receipt." });
      }
      order.status = "completed";
      order.completedAt = now;
      creditCompletedOrderSeller(order.sellerId);
    } else if (action === "resolve_dispute") {
      if (!req.isSuperAdmin) {
        return res.status(403).json({ error: "Super Admin authorization is required to resolve disputes or apply strikes." });
      }
      if (resolution === "consumer_false_claim") {
        const buyerMem = liveStore.communityMembers.find((m) => m.id === order.buyerId);
        const currentStrikes = (buyerMem?.disputeStrikes || 0) + 1;
        if (buyerMem) buyerMem.disputeStrikes = currentStrikes;

        if (currentStrikes >= 2 && buyerMem) {
          liveStore.marketplaceBans.unshift({
            id: `ban-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
            targetUserId: buyerMem.id,
            targetUserName: buyerMem.name,
            targetDeviceId: buyerMem.deviceId || order.buyerDeviceId || "",
            reason: "2nd Unsubstantiated Non-Delivery Dispute (Marketplace Restriction)",
            evidenceOrderId: order.id,
            bannedAt: now,
            bannedBy: callerId,
          });
        }

        const providerMem = liveStore.communityMembers.find((m) => m.id === order.sellerId);
        if (providerMem) {
          providerMem.isAccountFrozen = false;
          providerMem.hasProviderProtectionBadge = true;
          providerMem.completedInPersonDealsCount = (providerMem.completedInPersonDealsCount || 0) + 1;
        }

        order.status = "completed";
        order.completedAt = now;
        order.isConsumerStrikeApplied = true;
        order.providerProtectionAwarded = true;
        order.isProviderFrozen = false;
        order.disputeNotes = "Dispute resolved: Delivery record confirmed.";
      } else if (resolution === "provider_default") {
        const providerMem = liveStore.communityMembers.find((m) => m.id === order.sellerId);
        if (providerMem) providerMem.isAccountFrozen = true;
        order.status = "cancelled";
        order.isProviderFrozen = true;
        order.disputeNotes = "Dispute resolved: Provider did not supply delivery details within grace period.";
      }
    } else if (action === "deny_receipt") {
      if (!isSeller) return res.status(403).json({ error: "Only the provider can deny payment receipt." });
      if (!denialStatementUrl) {
        return res.status(400).json({ error: "A supporting statement document is required to deny receipt." });
      }
      order.status = "denied";
      order.deniedAt = now;
      order.denialReason = String(denialReason || "Statement attached showing no matching credit.").slice(0, 500);
      order.denialStatementUrl = sanitizeExternalUrl(denialStatementUrl, true);
    } else if (action === "report_fraud" || action === "report_dispute") {
      order.status = "delivery_disputed";
      order.disputeNotes = String(disputeNotes || "Reported for community dispute review.").slice(0, 1000);
    } else {
      return res.status(400).json({ error: "Invalid order action." });
    }

    order.updatedAt = now;
    savePersistentStore(liveStore);
    mirrorDocToFirestore("marketplace_orders", order.id, toFirestoreOrder(order), extractBearerToken(req));
    if (action === "report_non_delivery" || action === "report_fraud" || action === "report_dispute" || action === "deny_receipt") {
      notifyAdminEmailAsync(
        `[Ama Baby Dispute Alert] ${order.orderCode} (${order.status})`,
        `Order ${order.orderCode} ("${order.itemTitle}") moved to status "${order.status}".\nNotes: ${order.disputeNotes || order.denialReason || "Review in Super Admin Studio."}`,
        { category: "dispute", severity: "warning" }
      );
    }

    const callerOrders = req.isSuperAdmin
      ? liveStore.marketplaceOrders
      : liveStore.marketplaceOrders.filter((o) => o.buyerId === callerId || o.sellerId === callerId);
    return res.json({ order, orders: callerOrders });
  } catch {
    return res.status(500).json({ error: "Failed to update marketplace order." });
  }
});

router.get("/api/community/marketplace/bans", optionalAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ bans: liveStore.marketplaceBans.map((b) => redactBanForPublic(b, req.authUid)) });
});

router.post("/api/community/marketplace/bans", requireAuth, marketplaceRateLimiter, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.isSuperAdmin) {
      return res.status(403).json({ error: "Only Super Admin can issue platform-wide restrictions. Please escalate the order dispute for review." });
    }
    const { targetUserId, targetUserName = "User", targetDeviceId, targetIp = "", reason, evidenceOrderId } = req.body || {};
    if (!targetUserId || !targetDeviceId || !reason || !evidenceOrderId) {
      return res.status(400).json({ error: "Target user, session ID, reason, and order reference are required." });
    }

    const order = liveStore.marketplaceOrders.find((o) => o.id === evidenceOrderId);
    if (!order) {
      return res.status(404).json({ error: "Referenced marketplace order was not found." });
    }

    const newBan: MarketplaceBanRecord = {
      id: `ban-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      targetUserId: String(targetUserId).slice(0, 128),
      targetUserName: String(targetUserName).slice(0, 80),
      targetDeviceId: String(targetDeviceId).slice(0, 128),
      targetIp: String(targetIp).slice(0, 64),
      reason: String(reason).slice(0, 500),
      evidenceOrderId: String(evidenceOrderId).slice(0, 128),
      bannedAt: new Date().toISOString(),
      bannedBy: req.authUid!,
    };

    liveStore.marketplaceBans.unshift(newBan);
    savePersistentStore(liveStore);
    mirrorDocToFirestore("marketplace_bans", newBan.id, newBan, extractBearerToken(req));

    return res.json({
      ban: redactBanForPublic(newBan, req.authUid),
      bans: liveStore.marketplaceBans.map((b) => redactBanForPublic(b, req.authUid)),
    });
  } catch {
    return res.status(500).json({ error: "Failed to record marketplace restriction." });
  }
});

export default router;
