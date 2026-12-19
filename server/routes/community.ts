import crypto from "crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { type AuthenticatedRequest, createRateLimiter, extractBearerToken, optionalAuth, requireAuth } from "../auth";
import { moderateCommunityContent } from "../moderation";
import {
  deleteDocFromFirestore,
  ensurePublicStoreHydrated,
  liveStore,
  mirrorDocToFirestore,
  redactBanForPublic,
  redactMemberForPublic,
  sanitizeExternalUrl,
  savePersistentStore,
  type CommunityChatMessage,
  type CommunityMember,
  type CommunityPost,
  type CommunityReply,
  type CommunityRoom,
  type IndependentSpecialist,
  type SellerPaymentMethod,
} from "../store";

const chatRateLimiter = createRateLimiter({ maxRequests: 10, windowMs: 60_000, scope: "chat" });
const postRateLimiter = createRateLimiter({ maxRequests: 5, windowMs: 60_000, scope: "forum" });
const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const router = Router();

function sanitizePaymentMethods(methods: unknown): SellerPaymentMethod[] {
  if (!Array.isArray(methods)) return [];
  return methods.slice(0, 5).map((item: any) => ({
    id: String(item?.id || `pm-${Date.now()}`).slice(0, 64),
    type: item?.type === "global_app" ? "global_app" : "local_bank",
    isVerified: Boolean(item?.isVerified),
    bankName: item?.bankName ? String(item.bankName).slice(0, 80) : undefined,
    accountNumber: item?.accountNumber ? String(item.accountNumber).slice(0, 40) : undefined,
    accountName: item?.accountName ? String(item.accountName).slice(0, 80) : undefined,
    appName: item?.appName ? String(item.appName).slice(0, 60) : undefined,
    handleOrEmail: item?.handleOrEmail ? String(item.handleOrEmail).slice(0, 100) : undefined,
    payUrl: sanitizeExternalUrl(item?.payUrl),
    legalName: item?.legalName ? String(item.legalName).slice(0, 80) : undefined,
    country: item?.country ? String(item.country).slice(0, 60) : undefined,
    createdAt: String(item?.createdAt || new Date().toISOString()).slice(0, 40),
  }));
}

function toFirestorePost(post: CommunityPost): Record<string, any> {
  return {
    id: post.id,
    authorId: post.authorId,
    authorName: post.authorName,
    authorRole: post.authorRole,
    ...(post.authorLocation ? { authorLocation: post.authorLocation } : {}),
    ...(post.babyAgeContext ? { babyAgeContext: post.babyAgeContext } : {}),
    ...(post.postIntent ? { postIntent: post.postIntent } : {}),
    category: post.category,
    title: post.title,
    content: post.content,
    tags: Array.isArray(post.tags) ? post.tags.slice(0, 10) : [],
    upvotes: Array.isArray(post.upvotes) ? post.upvotes.slice(0, 500) : [],
    replies: Array.isArray(post.replies) ? post.replies.slice(-100) : [],
    isPublic: true,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}

function toFirestorePublicMember(member: CommunityMember): Record<string, any> {
  return {
    id: member.id,
    userId: member.id,
    name: member.name,
    role: member.role,
    specialty: member.specialty,
    location: member.location,
    bio: member.bio,
    topics: Array.isArray(member.topics) ? member.topics.slice(0, 10) : [],
    isKycVerified: Boolean(member.isKycVerified),
    sellerPaymentMethods: Array.isArray(member.sellerPaymentMethods) ? member.sellerPaymentMethods.slice(0, 5) : [],
    completedInPersonDealsCount: Number(member.completedInPersonDealsCount || 0),
    providerLevel: Number(member.providerLevel || 1),
    disputeStrikes: Number(member.disputeStrikes || 0),
    hasProviderProtectionBadge: Boolean(member.hasProviderProtectionBadge),
    isAccountFrozen: Boolean(member.isAccountFrozen),
    isPublic: true,
    joinedAt: member.joinedAt,
    lastActiveAt: member.lastActiveAt,
  };
}

function toFirestoreRoom(room: CommunityRoom): Record<string, any> {
  return {
    id: room.id,
    name: room.name,
    topic: room.topic,
    description: room.description,
    creatorId: room.creatorId,
    creatorName: room.creatorName,
    creatorRole: room.creatorRole,
    memberIds: Array.isArray(room.memberIds) ? room.memberIds.slice(0, 200) : [room.creatorId],
    isPublic: true,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

function toFirestoreMessage(msg: CommunityChatMessage): Record<string, any> {
  return {
    id: msg.id,
    roomId: msg.roomId,
    senderId: msg.senderId,
    senderName: msg.senderName,
    senderRole: msg.senderRole,
    ...(msg.senderLocation ? { senderLocation: msg.senderLocation } : {}),
    text: msg.text,
    isPublic: true,
    createdAt: msg.createdAt,
  };
}

router.post(
  "/api/community/moderate",
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    const type = String(req.body?.type || "chat");
    return type === "chat" ? chatRateLimiter(req, res, next) : postRateLimiter(req, res, next);
  },
  async (req: Request, res: Response) => {
    try {
      const { text = "", title = "", type = "chat" } = req.body || {};
      const combined = [title, text].filter(Boolean).join("\n\n");
      const allowedType = ["post", "reply", "chat", "profile", "marketplace"].includes(String(type))
        ? (String(type) as "post" | "reply" | "chat" | "profile" | "marketplace")
        : "chat";

      const result = await moderateCommunityContent(combined, allowedType);
      if (!result.allowed) {
        return res.status(422).json({
          allowed: false,
          category: result.category,
          error: result.reason,
          moderatedBy: result.moderatedBy,
        });
      }
      return res.json(result);
    } catch {
      return res.status(500).json({ allowed: false, error: "Moderation check failed." });
    }
  }
);

router.get("/api/community/state", optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  await ensurePublicStoreHydrated(extractBearerToken(req), req.authUid, Boolean(req.isSuperAdmin));
  const viewerUid = req.authUid;
  const visibleOrders = req.isSuperAdmin
    ? liveStore.marketplaceOrders
    : viewerUid
    ? liveStore.marketplaceOrders.filter((o) => o.buyerId === viewerUid || o.sellerId === viewerUid)
    : [];

  res.json({
    posts: liveStore.communityPosts,
    members: liveStore.communityMembers.map((m) => redactMemberForPublic(m, viewerUid)),
    connections: liveStore.communityConnections,
    rooms: liveStore.communityRooms,
    messages: liveStore.communityMessages,
    specialists: liveStore.communitySpecialists,
    marketplaceProviders: liveStore.marketplaceProviders,
    marketplaceRequests: liveStore.marketplaceRequests,
    marketplaceGifts: liveStore.marketplaceGifts,
    marketplaceOrders: visibleOrders,
    marketplaceBans: liveStore.marketplaceBans.map((b) => redactBanForPublic(b, viewerUid)),
  });
});

router.post("/api/community/posts", requireAuth, postRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      id: requestedId,
      authorName,
      authorRole = "Parent",
      authorLocation = "",
      babyAgeContext = "",
      postIntent = "question",
      category = "Feeding & Weaning",
      title,
      content,
      tags = [],
    } = req.body || {};

    if (!title || !String(title).trim() || !content || !String(content).trim()) {
      return res.status(400).json({ error: "Both a question title and details are required." });
    }

    const mod = await moderateCommunityContent(`${title}\n\n${content}`, "post");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const now = new Date().toISOString();
    const safeId =
      typeof requestedId === "string" && VALID_ID_PATTERN.test(requestedId.trim())
        ? requestedId.trim()
        : `post-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
    const safeIntent: CommunityPost["postIntent"] =
      postIntent === "vent_reassurance" || postIntent === "real_talk" ? postIntent : "question";

    const existingIdx = liveStore.communityPosts.findIndex((p) => p.id === safeId);
    if (existingIdx !== -1) {
      return res.json({ post: liveStore.communityPosts[existingIdx] });
    }

    const newPost: CommunityPost = {
      id: safeId,
      authorId: req.authUid!,
      authorName: String(authorName || "Parent").trim().slice(0, 80),
      authorRole: String(authorRole || "Parent").trim().slice(0, 60),
      authorLocation: String(authorLocation || "").trim().slice(0, 100),
      babyAgeContext: String(babyAgeContext || "").trim().slice(0, 60),
      postIntent: safeIntent,
      category: String(category).trim().slice(0, 80),
      title: String(title).trim().slice(0, 240),
      content: String(content).trim().slice(0, 4000),
      tags: Array.isArray(tags) ? tags.slice(0, 8).map((t) => String(t).trim().slice(0, 40)).filter(Boolean) : [],
      upvotes: [],
      replies: [],
      createdAt: now,
      updatedAt: now,
    };

    liveStore.communityPosts.unshift(newPost);
    savePersistentStore(liveStore);
    mirrorDocToFirestore("community_posts", newPost.id, toFirestorePost(newPost), extractBearerToken(req));
    return res.json({ post: newPost });
  } catch {
    return res.status(500).json({ error: "Failed to create community post." });
  }
});

router.post("/api/community/posts/:postId/reply", requireAuth, postRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { postId } = req.params;
    const { id: requestedReplyId, authorName, authorRole = "Parent", authorLocation = "", content, isExpertResponse = false } = req.body || {};

    if (!content || !String(content).trim()) {
      return res.status(400).json({ error: "Reply content cannot be empty." });
    }

    const mod = await moderateCommunityContent(String(content), "reply");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const post = liveStore.communityPosts.find((p) => p.id === postId);
    if (!post) {
      return res.status(404).json({ error: "Discussion thread not found." });
    }

    const safeReplyId =
      typeof requestedReplyId === "string" && VALID_ID_PATTERN.test(requestedReplyId.trim())
        ? requestedReplyId.trim()
        : `reply-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

    const existingReply = post.replies.find((r) => r.id === safeReplyId);
    if (existingReply) {
      return res.json({ post, reply: existingReply });
    }

    const specialistRoles = ["Lactation Specialist", "Care Provider", "Midwife / Doula", "Nutritionist", "Healthcare Provider"];
    const reply: CommunityReply = {
      id: safeReplyId,
      postId: post.id,
      authorId: req.authUid!,
      authorName: String(authorName || "Parent").trim().slice(0, 80),
      authorRole: String(authorRole || "Parent").trim().slice(0, 60),
      authorLocation: String(authorLocation || "").trim().slice(0, 100),
      content: String(content).trim().slice(0, 3000),
      isExpertResponse: Boolean(isExpertResponse || specialistRoles.includes(String(authorRole))),
      upvotes: [],
      createdAt: new Date().toISOString(),
    };

    post.replies.push(reply);
    post.updatedAt = reply.createdAt;
    savePersistentStore(liveStore);
    mirrorDocToFirestore(
      "community_posts",
      post.id,
      { replies: post.replies.slice(-100), updatedAt: post.updatedAt },
      extractBearerToken(req),
      ["replies", "updatedAt"]
    );
    return res.json({ post, reply });
  } catch {
    return res.status(500).json({ error: "Failed to post reply." });
  }
});

router.post("/api/community/posts/:postId/upvote", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { postId } = req.params;
    const { replyId } = req.body || {};
    const uid = req.authUid!;

    const post = liveStore.communityPosts.find((p) => p.id === postId);
    if (!post) {
      return res.status(404).json({ error: "Post not found." });
    }

    if (replyId) {
      const reply = post.replies.find((r) => r.id === replyId);
      if (!reply) return res.status(404).json({ error: "Reply not found." });
      reply.upvotes = reply.upvotes.includes(uid) ? reply.upvotes.filter((id) => id !== uid) : [...reply.upvotes, uid];
    } else {
      post.upvotes = post.upvotes.includes(uid) ? post.upvotes.filter((id) => id !== uid) : [...post.upvotes, uid];
    }

    post.updatedAt = new Date().toISOString();
    savePersistentStore(liveStore);
    mirrorDocToFirestore(
      "community_posts",
      post.id,
      { upvotes: post.upvotes.slice(0, 500), updatedAt: post.updatedAt },
      extractBearerToken(req),
      ["upvotes", "updatedAt"]
    );
    return res.json({ post });
  } catch {
    return res.status(500).json({ error: "Failed to update vote." });
  }
});

router.put("/api/community/posts/:postId", requireAuth, postRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { postId } = req.params;
    const idx = liveStore.communityPosts.findIndex((p) => p.id === postId);
    if (idx === -1) return res.status(404).json({ error: "Post not found." });

    const existing = liveStore.communityPosts[idx];
    if (existing.authorId !== req.authUid && !req.isSuperAdmin) {
      return res.status(403).json({ error: "Only the post author or Super Admin can edit this post." });
    }

    const { title, content, category, postIntent, tags } = req.body || {};
    const nextTitle = typeof title === "string" ? title.trim().slice(0, 240) : existing.title;
    const nextContent = typeof content === "string" ? content.trim().slice(0, 4000) : existing.content;
    if (!nextTitle || !nextContent) {
      return res.status(400).json({ error: "Both title and details are required." });
    }

    const mod = await moderateCommunityContent(`${nextTitle}\n\n${nextContent}`, "post");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const safeIntent: CommunityPost["postIntent"] =
      postIntent === "vent_reassurance" || postIntent === "real_talk" || postIntent === "question"
        ? postIntent
        : existing.postIntent;

    const updatedPost: CommunityPost = {
      ...existing,
      title: nextTitle,
      content: nextContent,
      category: typeof category === "string" && category.trim() ? category.trim().slice(0, 80) : existing.category,
      postIntent: safeIntent,
      tags: Array.isArray(tags)
        ? tags.slice(0, 8).map((t) => String(t).trim().slice(0, 40)).filter(Boolean)
        : existing.tags,
      updatedAt: new Date().toISOString(),
    };

    liveStore.communityPosts[idx] = updatedPost;
    savePersistentStore(liveStore);
    mirrorDocToFirestore(
      "community_posts",
      updatedPost.id,
      {
        title: updatedPost.title,
        content: updatedPost.content,
        category: updatedPost.category,
        tags: updatedPost.tags.slice(0, 10),
        updatedAt: updatedPost.updatedAt,
      },
      extractBearerToken(req),
      ["title", "content", "category", "tags", "updatedAt"]
    );
    return res.json({ post: updatedPost });
  } catch {
    return res.status(500).json({ error: "Failed to update post." });
  }
});

router.delete("/api/community/posts/:postId", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { postId } = req.params;
    const idx = liveStore.communityPosts.findIndex((p) => p.id === postId);
    if (idx === -1) return res.status(404).json({ error: "Post not found." });

    if (liveStore.communityPosts[idx].authorId !== req.authUid && !req.isSuperAdmin) {
      return res.status(403).json({ error: "Only the post author or Super Admin can delete this post." });
    }

    const deletedPostId = liveStore.communityPosts[idx].id;
    liveStore.communityPosts.splice(idx, 1);
    savePersistentStore(liveStore);
    deleteDocFromFirestore("community_posts", deletedPostId, extractBearerToken(req));
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: "Failed to delete post." });
  }
});

router.post("/api/community/members", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      name,
      role = "Parent",
      specialty = "",
      location = "",
      bio = "",
      topics = [],
      phoneNumber = "",
      email = "",
      deviceId = "",
      clientIp = "",
      kycData,
      sellerPaymentMethods = [],
    } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: "Member display name is required." });
    }

    const memberId = req.authUid!;
    const now = new Date().toISOString();
    const existingIdx = liveStore.communityMembers.findIndex((m) => m.id === memberId);
    const existingMember = existingIdx >= 0 ? liveStore.communityMembers[existingIdx] : null;

    const isBanned = liveStore.marketplaceBans.some(
      (b) => b.targetUserId === memberId || (deviceId && b.targetDeviceId === deviceId)
    );
    if (isBanned) {
      return res.status(403).json({ error: "This account has been restricted from marketplace orders due to a policy violation." });
    }

    const sanitizedMethods = sanitizePaymentMethods(sellerPaymentMethods);
    const memberRecord: CommunityMember = {
      id: memberId,
      name: String(name).trim().slice(0, 80),
      role: String(role).trim().slice(0, 60),
      specialty: String(specialty).trim().slice(0, 120),
      location: String(location).trim().slice(0, 120),
      bio: String(bio).trim().slice(0, 600),
      topics: Array.isArray(topics) ? topics.slice(0, 8).map((t) => String(t).trim().slice(0, 50)).filter(Boolean) : [],
      phoneNumber: String(phoneNumber || existingMember?.phoneNumber || "").trim().slice(0, 30),
      email: String(email || req.authEmail || existingMember?.email || "").trim().slice(0, 100),
      deviceId: String(deviceId || existingMember?.deviceId || "").trim().slice(0, 128),
      clientIp: String(clientIp || existingMember?.clientIp || "").trim().slice(0, 64),
      isKycVerified: Boolean(existingMember?.isKycVerified ?? false),
      kycData: kycData || existingMember?.kycData,
      sellerPaymentMethods: sanitizedMethods.length > 0 ? sanitizedMethods : existingMember?.sellerPaymentMethods || [],
      completedInPersonDealsCount: existingMember?.completedInPersonDealsCount || 0,
      providerLevel: existingMember?.providerLevel || 1,
      disputeStrikes: existingMember?.disputeStrikes || 0,
      hasProviderProtectionBadge: existingMember?.hasProviderProtectionBadge || false,
      isAccountFrozen: existingMember?.isAccountFrozen || false,
      joinedAt: existingMember ? existingMember.joinedAt : now,
      lastActiveAt: now,
    };

    if (existingIdx >= 0) {
      liveStore.communityMembers[existingIdx] = memberRecord;
    } else {
      liveStore.communityMembers.unshift(memberRecord);
    }

    savePersistentStore(liveStore);
    mirrorDocToFirestore(
      "community_members",
      memberRecord.id,
      toFirestorePublicMember(memberRecord),
      extractBearerToken(req),
      existingMember
        ? ["name", "role", "specialty", "location", "bio", "topics", "sellerPaymentMethods", "lastActiveAt"]
        : undefined
    );
    return res.json({
      member: memberRecord,
      members: liveStore.communityMembers.map((m) => redactMemberForPublic(m, memberId)),
    });
  } catch {
    return res.status(500).json({ error: "Failed to save member profile." });
  }
});

router.post("/api/community/connect", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const fromId = req.authUid!;
    const toId = String(req.body?.toId || "").trim().slice(0, 128);
    if (!toId || toId === fromId) {
      return res.status(400).json({ error: "Valid recipient member ID is required to connect." });
    }
    const existing = liveStore.communityConnections.find(
      (c) => (c.fromId === fromId && c.toId === toId) || (c.fromId === toId && c.toId === fromId)
    );
    if (!existing) {
      liveStore.communityConnections.push({
        id: `conn-${Date.now()}`,
        fromId,
        toId,
        createdAt: new Date().toISOString(),
      });
      savePersistentStore(liveStore);
    }
    return res.json({ connections: liveStore.communityConnections });
  } catch {
    return res.status(500).json({ error: "Failed to connect community members." });
  }
});

router.get("/api/community/chat", (req: Request, res: Response) => {
  const roomId = req.query.roomId ? String(req.query.roomId) : "";
  const messages = roomId ? liveStore.communityMessages.filter((m) => m.roomId === roomId) : liveStore.communityMessages;
  res.json({ messages });
});

router.post("/api/community/chat", requireAuth, chatRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id: requestedMsgId, roomId = "general-parenting", senderName, senderRole = "Parent", senderLocation = "", text } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Message text is required." });
    }

    const mod = await moderateCommunityContent(String(text), "chat");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const safeMsgId =
      typeof requestedMsgId === "string" && VALID_ID_PATTERN.test(requestedMsgId.trim())
        ? requestedMsgId.trim()
        : `msg-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

    const existingMsg = liveStore.communityMessages.find((m) => m.id === safeMsgId);
    if (existingMsg) {
      const roomMessages = liveStore.communityMessages.filter((m) => m.roomId === existingMsg.roomId);
      return res.json({ message: existingMsg, messages: roomMessages });
    }

    const msg: CommunityChatMessage = {
      id: safeMsgId,
      roomId: String(roomId).slice(0, 128),
      senderId: req.authUid!,
      senderName: String(senderName || "Parent").trim().slice(0, 80),
      senderRole: String(senderRole || "Parent").trim().slice(0, 60),
      senderLocation: String(senderLocation || "").trim().slice(0, 100),
      text: String(text).trim().slice(0, 2000),
      createdAt: new Date().toISOString(),
    };

    liveStore.communityMessages.push(msg);
    if (liveStore.communityMessages.length > 500) {
      liveStore.communityMessages = liveStore.communityMessages.slice(-500);
    }
    savePersistentStore(liveStore);
    mirrorDocToFirestore("community_messages", msg.id, toFirestoreMessage(msg), extractBearerToken(req));

    const roomMessages = liveStore.communityMessages.filter((m) => m.roomId === msg.roomId);
    return res.json({ message: msg, messages: roomMessages });
  } catch {
    return res.status(500).json({ error: "Failed to send chat message." });
  }
});

router.get("/api/community/rooms", (_req: Request, res: Response) => {
  return res.json({ rooms: liveStore.communityRooms });
});

router.post("/api/community/rooms", requireAuth, postRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id, name, topic = "General Parenting", description, creatorName = "Parent", creatorRole = "Parent" } = req.body || {};
    const cleanName = String(name || "").trim().slice(0, 80);
    const cleanDesc = String(description || "").trim().slice(0, 300);
    if (cleanName.length < 2 || !cleanDesc) {
      return res.status(400).json({ error: "Room name (at least 2 characters) and description are required." });
    }

    const mod = await moderateCommunityContent(`${cleanName}\n\n${cleanDesc}`, "chat");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const now = new Date().toISOString();
    const safeCreatorId = req.authUid!;
    const roomId = String(id || `room-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`)
      .replaceAll(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 128);

    const existingRoom = liveStore.communityRooms.find((r) => r.id === roomId);
    if (existingRoom) {
      return res.json({ room: existingRoom, rooms: liveStore.communityRooms });
    }

    const newRoom: CommunityRoom = {
      id: roomId,
      name: cleanName,
      topic: String(topic || "General Parenting").trim().slice(0, 60),
      description: cleanDesc,
      creatorId: safeCreatorId,
      creatorName: String(creatorName || "Parent").trim().slice(0, 80),
      creatorRole: String(creatorRole || "Parent").trim().slice(0, 80),
      memberIds: [safeCreatorId],
      isPublic: true,
      createdAt: now,
      updatedAt: now,
    };

    liveStore.communityRooms.unshift(newRoom);
    savePersistentStore(liveStore);
    mirrorDocToFirestore("community_rooms", newRoom.id, toFirestoreRoom(newRoom), extractBearerToken(req));
    return res.json({ room: newRoom, rooms: liveStore.communityRooms });
  } catch {
    return res.status(500).json({ error: "Failed to create room." });
  }
});

router.post("/api/community/rooms/:roomId/join", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const room = liveStore.communityRooms.find((r) => r.id === req.params.roomId);
    if (!room) {
      return res.status(404).json({ error: "Room not found." });
    }
    const memberId = req.authUid!;
    if (!room.memberIds.includes(memberId) && room.memberIds.length < 200) {
      room.memberIds.push(memberId);
      room.updatedAt = new Date().toISOString();
      savePersistentStore(liveStore);
      mirrorDocToFirestore(
        "community_rooms",
        room.id,
        { memberIds: room.memberIds.slice(0, 200), updatedAt: room.updatedAt },
        extractBearerToken(req),
        ["memberIds", "updatedAt"]
      );
    }
    return res.json({ room, rooms: liveStore.communityRooms });
  } catch {
    return res.status(500).json({ error: "Failed to join room." });
  }
});

router.post("/api/community/rooms/:roomId/leave", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const room = liveStore.communityRooms.find((r) => r.id === req.params.roomId);
    if (!room) {
      return res.status(404).json({ error: "Room not found." });
    }
    const memberId = req.authUid!;
    if (room.creatorId === memberId) {
      return res.status(400).json({ error: "Room creator cannot leave; delete the room instead." });
    }
    room.memberIds = room.memberIds.filter((id) => id !== memberId);
    room.updatedAt = new Date().toISOString();
    savePersistentStore(liveStore);
    mirrorDocToFirestore(
      "community_rooms",
      room.id,
      { memberIds: room.memberIds.slice(0, 200), updatedAt: room.updatedAt },
      extractBearerToken(req),
      ["memberIds", "updatedAt"]
    );
    return res.json({ room, rooms: liveStore.communityRooms });
  } catch {
    return res.status(500).json({ error: "Failed to leave room." });
  }
});

router.put("/api/community/rooms/:roomId", requireAuth, postRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const idx = liveStore.communityRooms.findIndex((r) => r.id === req.params.roomId);
    if (idx === -1) return res.status(404).json({ error: "Room not found." });

    const existing = liveStore.communityRooms[idx];
    if (existing.creatorId !== req.authUid && !req.isSuperAdmin) {
      return res.status(403).json({ error: "Only the room creator or Super Admin can edit this room." });
    }

    const { name, topic, description } = req.body || {};
    const nextName = typeof name === "string" ? name.trim().slice(0, 80) : existing.name;
    const nextDesc = typeof description === "string" ? description.trim().slice(0, 300) : existing.description;
    if (nextName.length < 2 || !nextDesc) {
      return res.status(400).json({ error: "Room name and description are required." });
    }

    const mod = await moderateCommunityContent(`${nextName}\n\n${nextDesc}`, "chat");
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason, category: mod.category });
    }

    const updatedRoom: CommunityRoom = {
      ...existing,
      name: nextName,
      topic: typeof topic === "string" && topic.trim() ? topic.trim().slice(0, 60) : existing.topic,
      description: nextDesc,
      updatedAt: new Date().toISOString(),
    };
    liveStore.communityRooms[idx] = updatedRoom;
    savePersistentStore(liveStore);
    mirrorDocToFirestore(
      "community_rooms",
      updatedRoom.id,
      {
        name: updatedRoom.name,
        topic: updatedRoom.topic,
        description: updatedRoom.description,
        updatedAt: updatedRoom.updatedAt,
      },
      extractBearerToken(req),
      ["name", "topic", "description", "updatedAt"]
    );
    return res.json({ room: updatedRoom, rooms: liveStore.communityRooms });
  } catch {
    return res.status(500).json({ error: "Failed to update room." });
  }
});

router.delete("/api/community/rooms/:roomId", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const idx = liveStore.communityRooms.findIndex((r) => r.id === req.params.roomId);
    if (idx === -1) {
      return res.status(404).json({ error: "Room not found." });
    }
    if (liveStore.communityRooms[idx].creatorId !== req.authUid && !req.isSuperAdmin) {
      return res.status(403).json({ error: "Only the room creator or Super Admin can delete this room." });
    }
    const roomIdToDelete = liveStore.communityRooms[idx].id;
    liveStore.communityRooms.splice(idx, 1);
    savePersistentStore(liveStore);
    deleteDocFromFirestore("community_rooms", roomIdToDelete, extractBearerToken(req));
    return res.json({ rooms: liveStore.communityRooms });
  } catch {
    return res.status(500).json({ error: "Failed to delete room." });
  }
});

router.post("/api/community/specialists/register", requireAuth, postRateLimiter, (req: Request, res: Response) => {
  try {
    const { name, title, field, credentials, location = "", feeInfo = "Independent Consultation", bio = "", contactInfo = "" } =
      req.body || {};
    if (!name || !title || !field) {
      return res.status(400).json({ error: "Name, professional title, and specialty field are required." });
    }

    const newSpecialist: IndependentSpecialist = {
      id: `spec-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      name: String(name).trim().slice(0, 80),
      title: String(title).trim().slice(0, 100),
      field: String(field).trim().slice(0, 80),
      credentials: String(credentials || "Third-Party Professional").trim().slice(0, 150),
      location: String(location).trim().slice(0, 100),
      feeInfo: String(feeInfo).trim().slice(0, 100),
      bio: String(bio).trim().slice(0, 800),
      contactInfo: String(contactInfo).trim().slice(0, 150),
      registeredAt: new Date().toISOString(),
    };

    liveStore.communitySpecialists.unshift(newSpecialist);
    savePersistentStore(liveStore);
    return res.json({ specialist: newSpecialist, specialists: liveStore.communitySpecialists });
  } catch {
    return res.status(500).json({ error: "Failed to register specialist profile." });
  }
});

export default router;
