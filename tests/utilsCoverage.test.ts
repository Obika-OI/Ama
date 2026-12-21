import test from "node:test";
import assert from "node:assert/strict";
import {
  createSecureId,
  secureRandomInt,
  secureRandomToken,
  secureRandomUnitFloat,
  secureShuffle,
} from "../src/utils/ids";
import {
  computeNursingDisplaySeconds,
  getStoredFluidUnit,
  inputToMl,
  mlToDisplay,
  readNursingTimerState,
  setStoredFluidUnit,
  writeNursingTimerState,
} from "../src/utils/fluidUnits";
import {
  isAllowedStorageKey,
  resolveSafeApiUrl,
  resolveSafeStorageKey,
  sanitizeJsonValue,
  sanitizeStorageDate,
  sanitizeStorageText,
  sanitizeStorageToken,
  setSafeJsonStorageItem,
  setSafeStorageItem,
} from "../src/utils/safeStorage";
import {
  calculateBabyAge,
  decodeBase64Utf8,
  drawThreeRandomQuests,
  encodeBase64Utf8,
  formatCost,
  getIngredientImage,
  mergeMemoryRecords,
  resolveCaregiverDisplayName,
  safeExternalUrl,
  stripHeavyMemoryImagesForSummary,
} from "../src/utils/helpers";
import {
  apiFetch,
  apiFetchOfflineResilient,
  enqueueOfflineMutation,
  flushOfflineMutationQueue,
  getAdminDeviceId,
  getAuthHeaders,
  getInMemoryAdminToken,
  loadOfflineMutationQueue,
  setInMemoryAdminToken,
} from "../src/utils/apiClient";
import {
  calculateIntervalTimes,
  evaluatePRNSafety,
  formatCountdown,
  getDailyTimesForReminder,
  getDueRemindersNow,
  getNextUpcomingDose,
  minutesTo24h,
  minutesToAmPm,
  parseToMinutes,
} from "../src/utils/scheduleEngine";
import { getEmergencyInfoForLocation } from "../src/utils/emergency";
import { buildCanonicalUrl, resolvePublicOrigin } from "../src/utils/seo";
import {
  clearMemoriesFromIdb,
  loadMemoriesFromIdb,
  saveMemoriesToIdb,
} from "../src/utils/memoryCacheStore";
import type { Reminder } from "../src/types";

function createMemoryStorage() {
  const store = new Map<string, string>();
  const dispatched: string[] = [];
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    get length() {
      return store.size;
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
  };
  return { store, dispatched, storage };
}

function withBrowserGlobals(
  hostname: string,
  fn: (ctx: { store: Map<string, string>; dispatched: string[] }) => void | Promise<void>
): Promise<void> {
  const prevStorage = (globalThis as { localStorage?: unknown }).localStorage;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const { store, dispatched, storage } = createMemoryStorage();
  const mockWindow = {
    location: { origin: `https://${hostname}`, hostname },
    dispatchEvent: (event: Event) => {
      dispatched.push(event.type);
      return true;
    },
  };
  (globalThis as { localStorage?: unknown }).localStorage = storage;
  (globalThis as { window?: unknown }).window = mockWindow;

  const restore = () => {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    } else {
      (globalThis as { localStorage?: unknown }).localStorage = prevStorage;
    }
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  };

  return Promise.resolve()
    .then(() => fn({ store, dispatched }))
    .finally(restore);
}

test("ids utilities generate valid random tokens, IDs, bounded ints, floats, and permutations", () => {
  const token = secureRandomToken(12);
  assert.equal(token.length, 12);
  assert.match(token, /^[0-9a-z]{12}$/);

  const id = createSecureId("mut");
  assert.ok(id.startsWith("mut-"));
  assert.ok(id.length > 8);

  for (let i = 0; i < 15; i++) {
    const n = secureRandomInt(5, 10);
    assert.ok(n >= 5 && n <= 10);
  }

  const f = secureRandomUnitFloat();
  assert.ok(f >= 0 && f < 1);

  const original = [1, 2, 3, 4, 5, 6];
  const shuffled = secureShuffle(original);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), original);
  assert.deepEqual(original, [1, 2, 3, 4, 5, 6]);
});

test("fluidUnits converts units and manages stored unit and nursing timer state", async () => {
  assert.equal(mlToDisplay(90, "oz"), "3 oz");
  assert.equal(mlToDisplay(120.4, "ml"), "120 ml");
  assert.equal(mlToDisplay(-5, "ml"), "0 ml");
  assert.equal(mlToDisplay(Number.NaN, "oz"), "0 oz");
  assert.equal(inputToMl(4, "oz"), 120);
  assert.equal(inputToMl(150.6, "ml"), 151);
  assert.equal(inputToMl(0, "ml"), 0);

  await withBrowserGlobals("amababy.online", ({ dispatched }) => {
    assert.equal(getStoredFluidUnit(), "ml");
    setStoredFluidUnit("oz");
    assert.equal(getStoredFluidUnit(), "oz");
    assert.ok(dispatched.includes("ama-fluid-unit-change"));

    const empty = readNursingTimerState();
    assert.deepEqual(empty, { leftAccum: 0, rightAccum: 0, activeSide: null, startedAtMs: null });

    const startMs = Date.now() - 10_000;
    writeNursingTimerState({ leftAccum: 20, rightAccum: 5, activeSide: "left", startedAtMs: startMs });
    const loaded = readNursingTimerState();
    assert.equal(loaded.leftAccum, 20);
    assert.equal(loaded.rightAccum, 5);
    assert.equal(loaded.activeSide, "left");
    const displayed = computeNursingDisplaySeconds(loaded, startMs + 15_000);
    assert.equal(displayed.left, 35);
    assert.equal(displayed.right, 5);

    writeNursingTimerState({ leftAccum: 0, rightAccum: 0, activeSide: null, startedAtMs: null });
    assert.equal(readNursingTimerState().leftAccum, 0);
  });
});

test("safeStorage sanitizes nested JSON, strips dangerous keys, and validates storage/API inputs", async () => {
  assert.equal(sanitizeStorageText(123), "");
  assert.equal(sanitizeStorageText("ok\u0007\u007f!"), "ok!");
  assert.equal(sanitizeStorageToken("valid_ID-01"), "valid_ID-01");
  assert.equal(sanitizeStorageToken("bad space"), "");
  assert.equal(sanitizeStorageToken(null), "");
  assert.equal(sanitizeStorageDate("2026-12-21"), "2026-12-21");
  assert.equal(sanitizeStorageDate("2026/12/21"), "");
  assert.equal(resolveSafeStorageKey("ama_custom.key"), "ama_custom.key");
  assert.equal(resolveSafeStorageKey("evil/key"), null);
  assert.equal(resolveSafeStorageKey("a".repeat(130)), null);
  assert.equal(isAllowedStorageKey("babyName"), true);
  assert.equal(isAllowedStorageKey("not_allowed"), false);

  const sanitized = sanitizeJsonValue({
    ok: "hello\u0000",
    num: Number.POSITIVE_INFINITY,
    bool: true,
    arr: [1, "x\n"],
    __proto__: { polluted: true },
    constructor: "skip",
    prototype: "skip",
    nested: { deep: { a: 1 } },
  }) as Record<string, unknown>;
  assert.equal(sanitized.ok, "hello");
  assert.equal(sanitized.num, 0);
  assert.equal(sanitized.bool, true);
  assert.equal(Object.hasOwn(sanitized, "constructor"), false);
  assert.equal(Object.hasOwn(sanitized, "prototype"), false);

  const deepInput = Array.from({ length: 12 }).reduce<unknown>((acc) => ({ child: acc }), "leaf");
  assert.ok(sanitizeJsonValue(deepInput));

  assert.equal(setSafeStorageItem("babyName", "x".repeat(200), 10), false);
  assert.equal(setSafeJsonStorageItem("untrusted", { a: 1 }), false);

  await withBrowserGlobals("amababy.online", () => {
    assert.equal(setSafeStorageItem("babyName", "Ama\u0000Baby", 50), true);
    assert.equal(localStorage.getItem("babyName"), "AmaBaby");
    assert.equal(setSafeJsonStorageItem("ama_test_obj", { count: 2 }), true);
    assert.deepEqual(JSON.parse(localStorage.getItem("ama_test_obj") || "{}"), { count: 2 });
  });

  assert.equal(resolveSafeApiUrl("/api/directories/search?q=lagos&bad$key=1"), "/api/directories/search?q=lagos");
  assert.throws(() => resolveSafeApiUrl(null as unknown as string));
  assert.throws(() => resolveSafeApiUrl("/api/unknown-route"));
  assert.throws(() => resolveSafeApiUrl("/api/directories/%2e%2e/secret"));
});

test("helpers handle base64 UTF-8, URLs, currency costs, ingredients, ages, caregiver names, memories, and quests", () => {
  const sample = "Ama ₦500 Baby";
  assert.equal(decodeBase64Utf8(encodeBase64Utf8(sample)), sample);

  assert.equal(safeExternalUrl("https://amababy.online/guide"), "https://amababy.online/guide");
  assert.equal(safeExternalUrl("javascript:alert(1)"), undefined);
  assert.equal(safeExternalUrl("data:image/png;base64,AA==", true), "data:image/png;base64,AA==");
  assert.equal(safeExternalUrl("data:image/png;base64,AA==", false), undefined);
  assert.equal(safeExternalUrl("not a url"), undefined);
  assert.equal(safeExternalUrl(""), undefined);

  assert.equal(formatCost("", "$"), "");
  assert.equal(formatCost("Free", "$"), "Free");
  assert.equal(formatCost("₦1500", "$"), "$1.00");
  assert.equal(formatCost("$2", "₦"), "₦3000");
  assert.equal(formatCost("¥150", "€"), "€0.92");
  assert.equal(formatCost("£0.78", "¥"), "¥150");
  assert.equal(formatCost("€0.92", "£"), "£0.78");

  for (const name of [
    "plantain",
    "carrot",
    "breastmilk",
    "oat cereal",
    "water",
    "beans",
    "onion",
    "palm oil",
    "salmon",
    "crayfish",
    "sweet potato",
    "ugu leaves",
    "egg yolk",
    "corn",
    "avocado",
    "apple",
    "pear",
    "blueberry",
    "green pea",
    "mystery item",
  ]) {
    assert.ok(getIngredientImage(name).startsWith("https://images.unsplash.com/"));
  }

  assert.equal(calculateBabyAge(""), "");
  assert.equal(calculateBabyAge("invalid-date"), "");
  const future = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  assert.equal(calculateBabyAge(future), "Newborn");
  const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString();
  assert.match(calculateBabyAge(threeDaysAgo), /Days?$/);
  const twoWeeksAgo = new Date(Date.now() - 14 * 86_400_000).toISOString();
  assert.equal(calculateBabyAge(twoWeeksAgo), "2 Weeks");
  const threeMonthsAgo = new Date();
  threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
  assert.match(calculateBabyAge(threeMonthsAgo.toISOString()), /Months?$/);
  const twoYearsAgo = new Date();
  twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);
  assert.match(calculateBabyAge(twoYearsAgo.toISOString()), /^2 Years/);

  assert.equal(resolveCaregiverDisplayName({ isAnonymous: false, displayName: "Ada" }, "parent"), "Ada");
  assert.equal(resolveCaregiverDisplayName({ isAnonymous: false, email: "nurse@example.com" }, "parent"), "Nurse");
  assert.equal(resolveCaregiverDisplayName(null, "nanny"), "Nanny / Caregiver");
  assert.equal(resolveCaregiverDisplayName(null, "family"), "Family Member");
  assert.equal(resolveCaregiverDisplayName(null, "parent", "Chidinma"), "Chidinma (Primary)");
  assert.equal(resolveCaregiverDisplayName(null, "parent"), "Mom (Primary)");

  const stripped = stripHeavyMemoryImagesForSummary([
    { id: "m1", url: "data:image/jpeg;base64,ABC", image: "data:image/jpeg;base64,ABC", note: "Smile" },
    { id: "m2", url: "https://example.com/photo.jpg", note: "Steps" },
  ]);
  assert.equal(stripped[0].url, "");
  assert.equal(stripped[0].hasImage, true);
  assert.equal(stripped[1].hasImage, true);

  const merged = mergeMemoryRecords(
    [{ id: "m1", url: "data:image/jpeg;base64,KEEP", date: "2026-01-01", note: "Old" }],
    [{ id: "m1", url: "", date: "2026-01-02", note: "Updated" }]
  );
  assert.equal(merged[0].url, "data:image/jpeg;base64,KEEP");
  assert.equal(merged[0].note, "Updated");

  const quests = drawThreeRandomQuests();
  assert.equal(quests.length, 3);
  assert.ok(quests.every((q) => q.isCompleted === false));
});

test("apiClient manages admin headers, validates URLs, and queues/flushes offline mutations", async () => {
  const prevFetch = globalThis.fetch;
  await withBrowserGlobals("amababy.online", async () => {
    setInMemoryAdminToken("invalid");
    assert.equal(getInMemoryAdminToken(), null);
    setInMemoryAdminToken("adm.test-token");
    assert.equal(getInMemoryAdminToken(), "adm.test-token");

    const deviceId = getAdminDeviceId();
    assert.ok(deviceId.length >= 8);
    assert.equal(getAdminDeviceId(), deviceId);

    const headers = await getAuthHeaders({ "X-Custom": "value\u0000" }, "/api/admin/status");
    assert.equal(headers.Authorization, "Bearer adm.test-token");
    assert.equal(headers["X-Admin-Device-Id"], deviceId);
    assert.equal(headers["X-Custom"], "value");

    const prevRequest = globalThis.Request;
    const calledUrls: string[] = [];
    globalThis.Request = class TestRequest extends prevRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        const resolved = typeof input === "string" && input.startsWith("/")
          ? `https://amababy.online${input}`
          : input;
        super(resolved, init);
      }
    };
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input);
      calledUrls.push(url);
      if (url.includes("/api/sync/backup")) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response("Server Error", { status: 503 });
    }) as typeof fetch;

    try {
      const res = await apiFetch("/api/health", { method: "GET" });
      assert.equal(res.status, 503);

      enqueueOfflineMutation("https://evil.example/api/steal", "POST", { x: 1 });
      assert.equal(loadOfflineMutationQueue().length, 0);

      enqueueOfflineMutation("/api/sync/backup", "POST", { version: 1 });
      enqueueOfflineMutation("/api/sync/backup", "POST", { version: 2 });
      assert.equal(loadOfflineMutationQueue().length, 1);

      const flushed = await flushOfflineMutationQueue();
      assert.equal(flushed, 1);
      assert.equal(loadOfflineMutationQueue().length, 0);

      const resilient = await apiFetchOfflineResilient("/api/contact", "POST", { msg: "hi" });
      assert.equal(resilient?.status, 503);
      assert.equal(loadOfflineMutationQueue().length, 1);

      assert.ok(calledUrls.some((u) => u.includes("/api/sync/backup")));
    } finally {
      globalThis.Request = prevRequest;
      globalThis.fetch = prevFetch;
      setInMemoryAdminToken(null);
    }
  });
});

test("scheduleEngine covers interval, specific, weekly, PRN, upcoming doses, and due reminders", () => {
  assert.equal(parseToMinutes(""), 0);
  assert.equal(parseToMinutes("12:00 AM"), 0);
  assert.equal(parseToMinutes("12:30 PM"), 750);
  assert.equal(minutesToAmPm(0), "12:00 AM");
  assert.equal(minutesTo24h(750), "12:30");
  assert.equal(formatCountdown(-10), "00h 00m 00s");
  assert.equal(formatCountdown(3_661_000), "01h 01m 01s");

  const waking = calculateIntervalTimes("09:00 AM", 4, "waking_hours", "07:00 AM", "09:00 PM");
  assert.ok(waking.includes("09:00 AM"));
  assert.ok(waking.length >= 3);

  const monday = new Date("2026-12-21T08:00:00");
  const weeklyReminder: Reminder = {
    id: "rem-weekly",
    title: "Vitamin D",
    type: "vitamin",
    time: "08:00 AM",
    active: true,
    scheduleType: "weekly",
    weeklyConfig: { days: [1, 3, 5], times: ["08:00 AM", "06:00 PM"] },
  };
  assert.deepEqual(getDailyTimesForReminder(weeklyReminder, monday), ["08:00 AM", "06:00 PM"]);
  assert.deepEqual(getDailyTimesForReminder(weeklyReminder, new Date("2026-12-22T08:00:00")), []);

  const dueNow = getDueRemindersNow([weeklyReminder], monday);
  assert.equal(dueNow.length, 1);
  assert.ok(dueNow[0].title.includes("Vitamin D"));

  const upcomingToday = getNextUpcomingDose(weeklyReminder, monday);
  assert.equal(upcomingToday?.label, "Due right now");
  const upcomingLater = getNextUpcomingDose(weeklyReminder, new Date("2026-12-21T20:00:00"));
  assert.equal(upcomingLater?.isToday, false);

  const prnLocked: Reminder = {
    id: "rem-prn",
    title: "Paracetamol",
    type: "medication",
    time: "08:00 AM",
    active: true,
    scheduleType: "prn",
    prnConfig: {
      dosage: "2.5 ml",
      minIntervalHours: 4,
      maxDosesPer24h: 4,
      doseLogs: [{ id: "d1", timestamp: new Date(monday.getTime() - 60 * 60 * 1000).toISOString(), dosage: "2.5 ml" }],
    },
  };
  const safety = evaluatePRNSafety(prnLocked.prnConfig, monday);
  assert.equal(safety.isSafe, false);
  assert.equal(safety.lockReason, "min_interval");
  assert.equal(getNextUpcomingDose(prnLocked, monday)?.isToday, true);
  assert.equal(getNextUpcomingDose({ ...prnLocked, active: false }, monday), null);
});

test("emergency, seo, and memoryCacheStore handle browser and fallback environments cleanly", async () => {
  await withBrowserGlobals("localhost", () => {
    assert.equal(resolvePublicOrigin(), "https://amababycare.com");
    assert.equal(buildCanonicalUrl("blog"), "https://amababycare.com/blog");
    localStorage.setItem(
      "ama_global_location",
      JSON.stringify({ name: "London, UK", lat: 51.5, lng: -0.1, country: "United Kingdom", currency: "£" })
    );
    const savedInfo = getEmergencyInfoForLocation();
    assert.equal(savedInfo.number, "999");
    assert.equal(savedInfo.city, "London");
  });

  await withBrowserGlobals("amababy.online", () => {
    assert.equal(resolvePublicOrigin(), "https://amababy.online");
    assert.equal(buildCanonicalUrl("/about"), "https://amababy.online/about");
  });

  const unknownInfo = getEmergencyInfoForLocation({
    name: "Reykjavik, Iceland",
    lat: 64.1,
    lng: -21.9,
    country: "Iceland",
    currency: "kr",
  });
  assert.equal(unknownInfo.number, "112");

  // Gracefully handles missing IndexedDB in Node environment
  await saveMemoriesToIdb([{ id: "m1", url: "", date: "2026-12-21", note: "Note" }]);
  assert.deepEqual(await loadMemoriesFromIdb(), []);
  await clearMemoriesFromIdb();
});
