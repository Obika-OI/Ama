import directoriesData from "./data/directories.json";

export interface GroundedPlaceChunk {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets?: string[];
}

interface CuratedDirectoryPayload {
  summaryMarkdown: string;
  groundedPlaces: GroundedPlaceChunk[];
}

function mapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function getCuratedDirectoryData(
  category: string,
  locationName: string
): CuratedDirectoryPayload {
  const locLower = (locationName || "").toLowerCase();
  const cat = (category || "hospitals").toLowerCase();
  const curated = directoriesData.curatedDirectories;

  if (locLower.includes("port harcourt") || locLower.includes("rivers")) {
    const ph = curated.portHarcourt as Record<string, CuratedDirectoryPayload>;
    if (cat === "caregivers") return ph.caregivers;
    if (cat === "lactation") return ph.lactation;
    if (cat === "pharmacies") return ph.pharmacies;
    return ph.hospitals;
  }

  if (locLower.includes("lagos") || locLower.includes("ikeja") || locLower.includes("lekki") || locLower.includes("victoria island")) {
    return curated.lagos as CuratedDirectoryPayload;
  }

  if (locLower.includes("abuja") || locLower.includes("fct") || locLower.includes("garki") || locLower.includes("wuse")) {
    return curated.abuja as CuratedDirectoryPayload;
  }

  const cleanCity = locationName || "Your Area";
  const categoryMap: Record<string, string> = {
    lactation: "Lactation Consultants & Breastfeeding Support",
    caregivers: "Postpartum Doulas & Caregivers",
    pharmacies: "Pharmacies & Infant Health Supplies",
    healthcare: "Pediatricians & Healthcare Clinics",
  };
  const catLabel = categoryMap[cat] || "Maternity Hospitals & Pediatric Centers";

  return {
    summaryMarkdown:
      `### Local ${catLabel} in ${cleanCity}\n\n` +
      `• **Regional Tertiary & Pediatric Hospital**\n  *Location:* Central District, ${cleanCity}\n  *Key Services:* 24/7 infant urgent admissions, neonatal intensive care, phototherapy, and maternity labor suites.\n\n` +
      `• **Community Child & Family Health Center**\n  *Location:* Metro Area, ${cleanCity}\n  *Key Services:* Well-child checkups, immunization schedules, milestone checks, and lactation coaching.\n\n` +
      `• **Maternal & Newborn Care Clinic**\n  *Location:* Central Transit Corridor, ${cleanCity}\n  *Key Services:* Post-birth recovery care, newborn umbilical cord guidance, postpartum mood screening, and nutrition support.`,
    groundedPlaces: [
      {
        title: `Pediatric Emergency & Maternity Centers near ${cleanCity}`,
        uri: mapsSearchUrl(`children pediatric emergency hospital in ${cleanCity}`),
        reviewSnippets: ["Search local 24/7 pediatric urgent care and maternity facilities on Google Maps."],
      },
      {
        title: `Pediatricians & Child Health Clinics in ${cleanCity}`,
        uri: mapsSearchUrl(`pediatrician child health clinic in ${cleanCity}`),
        reviewSnippets: ["Explore nearby well-baby clinics, child immunizations, and pediatric practices."],
      },
      {
        title: `Postnatal & Lactation Care Providers near ${cleanCity}`,
        uri: mapsSearchUrl(`lactation consultant postpartum care in ${cleanCity}`),
        reviewSnippets: ["Find lactation counselors, postpartum support nurses, and maternal wellness centers."],
      },
    ],
  };
}

export function resolveCurrencyForCountry(country: string, locationName: string): {
  currencySymbol: string;
  currencyCode: string;
  regionGroup: "africa" | "europe" | "other";
} {
  const c = country.toLowerCase();
  const loc = locationName.toLowerCase();
  if (c.includes("nigeria")) return { currencySymbol: "₦", currencyCode: "NGN", regionGroup: "africa" };
  if (c.includes("kenya")) return { currencySymbol: "KSh", currencyCode: "KES", regionGroup: "africa" };
  if (c.includes("ghana")) return { currencySymbol: "GH₵", currencyCode: "GHS", regionGroup: "africa" };
  if (c.includes("south africa")) return { currencySymbol: "R", currencyCode: "ZAR", regionGroup: "africa" };
  if (c.includes("united kingdom") || loc.includes("uk") || loc.includes("london")) {
    return { currencySymbol: "£", currencyCode: "GBP", regionGroup: "europe" };
  }
  if (c.includes("germany") || c.includes("france") || c.includes("italy") || c.includes("spain")) {
    return { currencySymbol: "€", currencyCode: "EUR", regionGroup: "europe" };
  }
  return { currencySymbol: "$", currencyCode: "USD", regionGroup: "other" };
}

export function buildFallbackLocationRealities(locationName: string, lat: number, lng: number, country: string) {
  const { currencySymbol, currencyCode, regionGroup } = resolveCurrencyForCountry(country, locationName);
  const shortCity = locationName.split(",")[0];

  const recipesByRegion = {
    africa: [
      {
        id: "recipe-ng-1",
        title: "Roasted Tom Brown Multi-Grain Energy Porridge",
        stage: "Purees (6m+)",
        prepTime: "10 mins",
        ingredients: ["2 tbsp Tom Brown flour (roasted millet, sorghum & soya blend)", "1 cup clean water", "1 tsp breastmilk or formula"],
        instructions: [
          "Mix Tom Brown flour in cold water to form a smooth paste.",
          "Bring remaining water to a boil and whisk in the paste.",
          "Stir over low heat for 5 minutes, cool to body temperature, and stir in milk.",
        ],
        whyHealthy: "High-protein blend supporting steady infant growth with no refrigeration required.",
        estCost: `${currencySymbol}250 per serving`,
      },
      {
        id: "recipe-ng-2",
        title: "Creamy Sweet Potato & Crayfish Puree",
        stage: "Purees (6m+)",
        prepTime: "15 mins",
        ingredients: ["1 small orange sweet potato", "1 tsp finely ground crayfish", "Warm water or breastmilk"],
        instructions: [
          "Peel and boil sweet potato until soft.",
          "Mash smoothly with a fork or sieve.",
          "Stir in 1 tsp ground crayfish for natural iron and savory flavor.",
        ],
        whyHealthy: "Packed with Vitamin A and bioavailable heme iron from local dried crayfish.",
        estCost: `${currencySymbol}300 per serving`,
      },
      {
        id: "recipe-ng-3",
        title: "Steamed Yellow Plantain & Egg Yolk Mash",
        stage: "Soft Solids (8m+)",
        prepTime: "15 mins",
        ingredients: ["Half ripe yellow plantain", "1 hard-boiled egg yolk", "1 tsp warm water"],
        instructions: [
          "Steam sliced plantain until soft and golden.",
          "Mash together with the boiled egg yolk and warm water.",
        ],
        whyHealthy: "Rich in potassium, sustained natural energy, and choline for brain development.",
        estCost: `${currencySymbol}400 per serving`,
      },
      {
        id: "recipe-ng-4",
        title: "Soft Steamed Fish & Vegetable Moi Moi",
        stage: "Soft Solids (8m+)",
        prepTime: "25 mins",
        ingredients: ["1 cup peeled brown bean paste", "2 tbsp flaked steamed white fish", "1 drop palm oil"],
        instructions: [
          "Blend soaked peeled beans into a fine paste with water.",
          "Fold in flaked steamed fish and a drop of red palm oil, then steam 20 minutes.",
        ],
        whyHealthy: "Iron-rich plant protein paired with omega fats for cognitive growth.",
        estCost: `${currencySymbol}450 per serving`,
      },
    ],
    europe: [
      {
        id: "recipe-uk-1",
        title: "Organic Porridge Oats with Stewed Pear",
        stage: "Purees (6m+)",
        prepTime: "10 mins",
        ingredients: ["3 tbsp baby rolled oats", "Half ripe pear (peeled & chopped)", "100ml warm water or milk"],
        instructions: [
          "Simmer chopped pear in water until soft, then mash.",
          "Cook rolled oats for 4 minutes until creamy and swirl in the pear puree.",
        ],
        whyHealthy: "Gentle soluble fiber for smooth digestion and natural prebiotic pectin.",
        estCost: `${currencySymbol}0.65 per serving`,
      },
      {
        id: "recipe-uk-2",
        title: "Steamed Broccoli, Pea & Sweet Potato Mash",
        stage: "Soft Solids (8m+)",
        prepTime: "15 mins",
        ingredients: ["1 small sweet potato", "2 broccoli florets", "2 tbsp sweet garden peas"],
        instructions: [
          "Steam vegetables for 10-12 minutes until tender.",
          "Mash with a fork leaving soft textures and a drop of olive oil.",
        ],
        whyHealthy: "Loaded with Vitamin C, folate, and gentle plant protein.",
        estCost: `${currencySymbol}0.85 per serving`,
      },
    ],
    other: [
      {
        id: "recipe-us-1",
        title: "Silky Avocado & Banana Brain-Fuel Puree",
        stage: "Purees (6m+)",
        prepTime: "5 mins",
        ingredients: ["Half ripe avocado", "Half ripe banana", "2 tbsp breastmilk or formula"],
        instructions: [
          "Scoop avocado and ripe banana into a clean bowl.",
          "Mash until silky smooth and thin with milk.",
        ],
        whyHealthy: "Rich in monounsaturated fats and potassium for early development.",
        estCost: `${currencySymbol}0.95 per serving`,
      },
      {
        id: "recipe-us-2",
        title: "Baked Sweet Potato & Spinach Iron Mash",
        stage: "Purees (6m+)",
        prepTime: "20 mins",
        ingredients: ["1 small sweet potato", "Handful of baby spinach", "1 tsp olive oil"],
        instructions: [
          "Bake or steam sweet potato until tender.",
          "Wilt spinach briefly and mash together with olive oil.",
        ],
        whyHealthy: "High in Vitamin A and non-heme iron.",
        estCost: `${currencySymbol}1.10 per serving`,
      },
    ],
  };

  return {
    locationName,
    currencySymbol,
    currencyCode,
    marketOverview: `Shopping in ${locationName} combines local fresh food markets, neighborhood shops, and retail supermarkets.`,
    moqSalesTypes:
      regionGroup === "africa"
        ? "Open-air wholesale bags, standard volume mudus and bucket measures alongside retail packs."
        : "Standard supermarket retail packaging with bulk multi-packs at wholesale clubs.",
    popularWeaningStaples: [
      { name: "Sweet Potatoes / Yams", localContext: "Nutrient-dense staple rich in beta-carotene and gentle fiber." },
      { name: "Rolled Oats / Local Grains", localContext: "Whole-grain porridge staple for steady energy." },
      { name: "Fresh Seasonal Fruits (Papaya/Banana/Pear)", localContext: "Vitamin C and natural sweetness for smooth mashes." },
      { name: "Local Legumes & Lentils", localContext: "Plant-based iron and protein." },
      { name: "Steamed Fish / Poultry", localContext: "Essential amino acids and DHA for brain growth." },
    ],
    suggestedLocalRecipes: recipesByRegion[regionGroup],
    priceGuide: [
      { item: "Staple Tubers & Carbs (Standard Unit)", estPrice: `${currencySymbol}1,200 - ${currencySymbol}2,500` },
      { item: "Fresh Vegetables & Greens (Bunch)", estPrice: `${currencySymbol}300 - ${currencySymbol}800` },
      { item: "Infant Fortified Cereal (Box)", estPrice: `${currencySymbol}2,000 - ${currencySymbol}4,500` },
    ],
    outlets: [
      {
        id: "loc-1",
        name: `Central Fresh Produce Market (${shortCity})`,
        category: "market",
        address: `Market Square, ${locationName}`,
        lat: Number(lat) + 0.004,
        lng: Number(lng) + 0.004,
        rating: 4.7,
        priceLevel: `${currencySymbol} - Wholesale & Retail`,
        moqSalesType: regionGroup === "africa" ? "Wholesale Bags & Basket Measures" : "Fresh Farm Baskets & Loose kg",
        popularStaples: ["Fresh Seasonal Produce", "Tubers", "Leafy Greens", "Legumes"],
        hours: "06:00 AM - 06:30 PM Daily",
        notes: "Primary fresh market with direct farmer supplies and good value per volume.",
      },
      {
        id: "loc-2",
        name: `City Supermarket & Grocery (${shortCity})`,
        category: "supermarket",
        address: `Commercial Avenue, ${locationName}`,
        lat: Number(lat) - 0.005,
        lng: Number(lng) - 0.003,
        rating: 4.6,
        priceLevel: `${currencySymbol}${currencySymbol} - Supermarket Retail`,
        moqSalesType: "Single Retail Units & Packaged Cans",
        popularStaples: ["Infant Cereal", "Baby Formula", "Rolled Oats", "Dairy"],
        hours: "08:00 AM - 09:00 PM Daily",
        notes: "Retail grocery store with packaged baby foods and pantry staples.",
      },
      {
        id: "loc-3",
        name: "Community Care Pharmacy & Infant Health",
        category: "pharmacy",
        address: `Healthcare Road, ${locationName}`,
        lat: Number(lat) + 0.002,
        lng: Number(lng) - 0.006,
        rating: 4.8,
        priceLevel: `${currencySymbol}${currencySymbol} - Fixed Healthcare Price`,
        moqSalesType: "Sterile Single Packs & Medical Bottles",
        popularStaples: ["Infant ORS", "Vitamin D3", "Teething Gels", "Hypoallergenic Diapers"],
        hours: "08:00 AM - 10:00 PM Daily",
        notes: "Certified pharmacy for pediatric supplements and infant care supplies.",
      },
    ],
  };
}

export function buildFallbackMealPlan(
  babyName: string,
  babyAge: string,
  region: string,
  currency: string,
  allergenExclusions: string[]
) {
  let currencySymbol = "€";
  if (currency.includes("NGN")) currencySymbol = "₦";
  else if (currency.includes("USD")) currencySymbol = "$";
  else if (currency.includes("GBP")) currencySymbol = "£";

  let estimatedWeeklyCost = "€32 - €44";
  if (currency.includes("NGN")) estimatedWeeklyCost = "₦18,500 - ₦24,000";
  else if (currency.includes("USD")) estimatedWeeklyCost = "$35 - $48";
  else if (currency.includes("GBP")) estimatedWeeklyCost = "£28 - £38";

  return {
    planTitle: `7-Day Nutrient Solid Meal Plan for ${babyName} (${babyAge})`,
    summary: `Customized for ${babyAge} in ${region}. Emphasizes iron, zinc, healthy fats, and age-ready textures while omitting allergens (${allergenExclusions.join(", ") || "None"}).`,
    currencySymbol,
    days: directoriesData.fallbackDays,
    groceryList: directoriesData.fallbackGroceryList,
    estimatedWeeklyCost,
  };
}

export function buildHeuristicAssistantReply(
  message: string,
  babyName: string,
  babyAge: string,
  weaningStage: string,
  appContext?: {
    activeScreen?: string;
    pageTitle?: string;
    isOnboarded?: boolean;
    authStatus?: string;
  }
) {
  const lowerMsg = (message || "").toLowerCase();
  const activeScreen = appContext?.activeScreen || "home";
  const pageTitle = appContext?.pageTitle || "Dashboard";
  const authStatus = appContext?.authStatus || "guest";
  const isOnboarded = appContext?.isOnboarded !== false;
  let replyText = "";
  let actionToTrigger: Record<string, unknown> | null = null;
  let suggestedFollowUps: string[] = [];

  const isLoggingIntent =
    lowerMsg.includes("log") ||
    lowerMsg.includes("save") ||
    lowerMsg.includes("record") ||
    lowerMsg.includes("add ") ||
    lowerMsg.includes("track") ||
    lowerMsg.includes("start") ||
    lowerMsg.includes("timer") ||
    lowerMsg.includes("changed") ||
    lowerMsg.includes("just ") ||
    lowerMsg.includes("woke") ||
    lowerMsg.includes("put to") ||
    lowerMsg.includes("fell asleep");

  if (
    lowerMsg.includes("register") ||
    lowerMsg.includes("sign up") ||
    lowerMsg.includes("signup") ||
    lowerMsg.includes("sign in") ||
    lowerMsg.includes("login") ||
    lowerMsg.includes("create account")
  ) {
    actionToTrigger = { type: "open_auth" };
    if (!isOnboarded) {
      replyText = `To register on Ama Baby: 1. Tap Get Started to enter your name, confirm age 18+, and add ${babyName}'s profile. 2. Create your free account with Email and Password or Google Sign-In so logs and Village Mode stay backed up.`;
    } else if (authStatus !== "signed_in") {
      replyText = `You are not signed in yet. Tap below to register or sign in with Email and Password or Google so ${babyName}'s logs stay saved securely.`;
    } else {
      replyText = "Your personal Ama Baby account is already signed in and syncing to the cloud. You can manage your profiles and Village Mode settings anytime in Settings.";
      actionToTrigger = { type: "navigate", targetScreen: "settings" };
    }
    suggestedFollowUps = ["What can I do on this page?", "How does Village Mode sync work?"];
  } else if (lowerMsg.includes("baby name") || lowerMsg.includes("name database") || lowerMsg.includes("suggest a name")) {
    actionToTrigger = { type: "navigate", targetScreen: "baby-names" };
    replyText = "In the Global Baby Name Directory, you can search names by origin, meaning, and gender, or contribute a name when signed in.";
    suggestedFollowUps = ["How do I register to add a name?", "Take me to Care Directories"];
  } else if (lowerMsg.includes("community") || lowerMsg.includes("forum") || lowerMsg.includes("doula") || lowerMsg.includes("nanny") || lowerMsg.includes("caregiver") || lowerMsg.includes("marketplace")) {
    actionToTrigger = { type: "navigate", targetScreen: "community" };
    replyText = "Our Community hub connects families through forums, live chat rooms, care services, baby goods listings, and free gift exchanges.";
    suggestedFollowUps = ["How do I give or receive a Free Gift?", "Find hospitals near me"];
  } else if (lowerMsg.includes("hospital") || lowerMsg.includes("clinic") || lowerMsg.includes("doctor") || lowerMsg.includes("pediatrician") || lowerMsg.includes("directory")) {
    actionToTrigger = { type: "navigate", targetScreen: "local-directories" };
    replyText = "In Local Care Directories, you can discover pediatric clinics, maternity hospitals, pharmacies, and switch to the Baby Name Directory.";
    suggestedFollowUps = ["Open Baby Names Directory", "What are signs of a fever?"];
  } else if (lowerMsg.includes("mother") || lowerMsg.includes("postpartum") || lowerMsg.includes("omugwo") || lowerMsg.includes("mom care")) {
    actionToTrigger = { type: "navigate", targetScreen: "mother-care" };
    replyText = "The Mother Care space tracks postpartum hydration, warm nourishment meals, and gentle recovery support.";
    suggestedFollowUps = ["Good warm foods for postpartum?", "Take me to Dashboard"];
  } else if (lowerMsg.includes("monitor") || lowerMsg.includes("camera") || lowerMsg.includes("baby cam")) {
    actionToTrigger = { type: "navigate", targetScreen: "monitor" };
    replyText = "The Baby Monitor connects a crib station device with a parent viewer device using your Village room token.";
    suggestedFollowUps = ["Check Baby Sleep & Cry Analyzer", "How do I invite my partner?"];
  } else if (lowerMsg.includes("journal") || lowerMsg.includes("growth") || lowerMsg.includes("storybook") || lowerMsg.includes("diary") || lowerMsg.includes("vaccine")) {
    actionToTrigger = { type: "navigate", targetScreen: "journal" };
    replyText = `Your Journal keeps ${babyName}'s daily meals, diaper logs, growth curves, vaccine checklist, and bedtime storybooks in one timeline.`;
    suggestedFollowUps = ["Log a 4 oz bottle feed", "Check Sleep & Cry Analyzer"];
  } else if (lowerMsg.includes("meal plan") || lowerMsg.includes("weekly plan") || lowerMsg.includes("grocery")) {
    actionToTrigger = { type: "navigate", targetScreen: "ai-meal-planner" };
    replyText = `The Weekly Meal Planner generates a 7-day menu and grocery list matched to ${babyName}'s age and allergens.`;
    suggestedFollowUps = ["Browse Baby Recipes", `Safe foods for ${babyAge}`];
  } else if (lowerMsg.includes("this page") || lowerMsg.includes("where am i") || lowerMsg.includes("use the app") || lowerMsg.includes("guide")) {
    replyText = `You are viewing ${pageTitle} (${activeScreen}). Use the bottom bar to move between Dashboard, Meal Log, Activity, Recipes, and Journal.`;
    suggestedFollowUps = ["How do I register?", "Take me to Baby Names", "Take me to Meal Log"];
  } else if (isLoggingIntent && (lowerMsg.includes("feed") || lowerMsg.includes("bottle") || lowerMsg.includes("milk") || lowerMsg.includes("formula"))) {
    const matchOz = /(\d{1,4})\s{0,6}(oz|ounce|ml)/.exec(lowerMsg);
    const amount = matchOz ? Number.parseInt(matchOz[1], 10) : 4;
    const unit = matchOz?.[2].includes("ml") ? "ml" : "oz";
    actionToTrigger = { type: "log_meal", amount, unit, mealType: "bottle" };
    replyText = `Logged a ${amount} ${unit} bottle feed for ${babyName}.`;
    suggestedFollowUps = [`Yummy recipe for ${babyName}?`, `How is ${babyName} doing?`];
  } else if (isLoggingIntent && (lowerMsg.includes("sleep") || lowerMsg.includes("nap"))) {
    actionToTrigger = { type: "log_sleep", durationMinutes: 60 };
    replyText = `Logged a nap for ${babyName}. At ${babyAge}, wake windows typically span 2 to 3 hours.`;
    suggestedFollowUps = [`How long should ${babyName} sleep?`, "When should the next nap be?"];
  } else if (isLoggingIntent && (lowerMsg.includes("diaper") || lowerMsg.includes("nappy"))) {
    const isPoop = lowerMsg.includes("poop") || lowerMsg.includes("dirty") || lowerMsg.includes("bowel");
    actionToTrigger = { type: "log_diaper", diaperType: isPoop ? "dirty" : "wet" };
    replyText = `Recorded a ${isPoop ? "dirty" : "wet"} diaper change for ${babyName}.`;
    suggestedFollowUps = ["Diaper rash tips", "Log a feeding"];
  } else if (lowerMsg.includes("timer") || lowerMsg.includes("nursing") || lowerMsg.includes("breast")) {
    const side = lowerMsg.includes("right") ? "right" : "left";
    actionToTrigger = { type: "start_timer", side };
    replyText = `Started the feeding timer on the ${side} side for ${babyName}.`;
    suggestedFollowUps = ["Log bottle feed", "Safe breastfeeding snacks for mom"];
  } else if (lowerMsg.includes("sleep") || lowerMsg.includes("nap") || lowerMsg.includes("wake") || lowerMsg.includes("bed")) {
    replyText = `At ${babyAge}, ${babyName} typically rests 12 to 15 hours total per day across naps and nighttime sleep. Say "log a nap" whenever you want to save one.`;
    suggestedFollowUps = [`Log a nap for ${babyName}`, "Open Activity & Sleep Tracker"];
  } else if (lowerMsg.includes("recipe") || lowerMsg.includes("eat") || lowerMsg.includes("food") || lowerMsg.includes("wean") || lowerMsg.includes("feed")) {
    replyText = `For ${babyName} at ${babyAge} (${weaningStage}), single-ingredient soft foods like mashed plantains, soft carrots, or warm cereals work well when introduced one at a time.`;
    suggestedFollowUps = ["Open Recipe Library", "Log a bottle feed"];
  } else if (lowerMsg.includes("diaper") || lowerMsg.includes("nappy") || lowerMsg.includes("poop") || lowerMsg.includes("pee")) {
    replyText = `Most babies ${babyName}'s age need roughly 6 to 8 diaper changes daily. Say "record wet diaper" to log one quickly.`;
    suggestedFollowUps = ["Record wet diaper", "Diaper rash tips"];
  } else {
    replyText = `Hi, I am Ogoo on ${pageTitle}. I can explain screens in Ama Baby, log ${babyName}'s feeds, naps, or diapers, and answer everyday parenting questions.`;
    suggestedFollowUps = ["How do I register?", "What can I do on this page?", `Yummy recipe for ${babyName}?`];
  }

  return { replyText, actionToTrigger, suggestedFollowUps };
}
