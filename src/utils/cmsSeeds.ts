import { BLOG_ARTICLES, type BlogArticle } from '../constants/blogArticles';

export type CmsPageId =
  | 'landing'
  | 'about'
  | 'contact'
  | 'user-guide'
  | 'safety-guide'
  | 'food-safety'
  | 'legal-terms';

export interface CmsPageSection {
  id?: string;
  tag?: string;
  heading: string;
  body: string;
}

export interface CmsPageOverride {
  pageId: CmsPageId;
  badge: string;
  heroTitle: string;
  heroSubtitle: string;
  primaryCtaText: string;
  sections: CmsPageSection[];
  footerNotice: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CmsArticleRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: string;
  readTime: string;
  publishedDate: string;
  authorName: string;
  excerpt: string;
  keyTakeaways: string[];
  content: string[];
  sources: string[];
  status: 'published' | 'draft';
  updatedAt: string;
  updatedBy: string;
}

export const CMS_PAGE_LABELS: Record<CmsPageId, string> = {
  landing: 'Home / Landing Page',
  about: 'About Us',
  contact: 'Contact & Help Desk',
  'user-guide': 'User Manual',
  'safety-guide': 'Infant Safety Guide',
  'food-safety': 'Food & Safety Guide',
  'legal-terms': 'Privacy & Terms',
};

export const MAX_CMS_SECTIONS = 60;

export const DEFAULT_CMS_PAGE_SEEDS: Record<CmsPageId, Omit<CmsPageOverride, 'updatedAt' | 'updatedBy'>> = {
  landing: {
    pageId: 'landing',
    badge: 'Care Companion Built For Real Household Realities',
    heroTitle: 'Growing Healthy, Robust Babies Using Wholesome Local Resources',
    heroSubtitle:
      "Welcome to a parenting companion built on logic, practical wisdom, and respect for household budgets. While many baby apps assume uninterrupted internet access, continuous electricity to freeze purees, and disposable budgets for premium imported cereals, real families often operate under very different conditions.\n\nAma Baby is a free, lightweight, offline-first all-in-one baby care app designed to run smoothly on any device. Whether tracking breastfeeds, bottle amounts, and first solid meals, understanding infant cry cues, or preparing protein-dense weaning blends without refrigeration, Ama delivers clear and trustworthy guidance. Learn how to combine affordable yellow corn, sorghum, millet, and roasted soybeans into shelf-stable Tom Brown flour, log wake windows, follow standard vaccination milestones, and monitor food sensitivities privately.",
    primaryCtaText: 'Launch Free App Now',
    sections: [
      {
        id: 'hero-secondary-cta',
        tag: 'Header Navigation | Open App',
        heading: 'Read the Parenting Blog',
        body: 'Blog | Manual',
      },
      {
        id: 'trust-points',
        tag: 'Trust Highlights',
        heading: 'Core Promises',
        body: 'Private Local-First Workspace\nCheap Local Food Guide (No Power Required)\nStandardized Immunization Checklists',
      },
      {
        id: 'philosophy-main',
        tag: 'Ama Philosophy',
        heading: 'Why Ama Baby is the Logical Choice for Modern Families',
        body: "In a digital world crowded with applications designed to harvest user data and promote consumerism, Ama Baby prioritizes privacy and practical resourcefulness. We believe that parenting is a fundamental human experience that shouldn't be gated by expensive subscriptions or exploited by advertising networks. Our philosophy is rooted in three core pillars: Ownership, Simplicity, and Safety.",
      },
      {
        id: 'philosophy-pillar-1',
        tag: 'Philosophy Pillar 1',
        heading: 'Data Ownership',
        body: 'Most "free" apps are actually selling your baby\'s digital identity. Ama is different. By using a local-first storage model, your baby\'s weight, feeding times, and health logs stay on your device unless you explicitly choose to sync them. This helps keep your family\'s daily notes right where they belong: in your hands.',
      },
      {
        id: 'philosophy-pillar-2',
        tag: 'Philosophy Pillar 2',
        heading: 'Local Resourcefulness',
        body: 'We celebrate the wisdom of local communities. Our guides focus on using available resources, like roasted grains for Tom Brown cereal or traditional cloth for safe swaddling, rather than pushing imported products. This makes high-quality baby care accessible to everyone, regardless of their budget.',
      },
      {
        id: 'philosophy-quote',
        tag: 'Founder Quote',
        heading: 'Editorial Promise Quote',
        body: '"Ama was built because every mother deserves a smart companion that understands her reality. Whether you have the latest smartphone or a shared family device, Ama is here to ensure your baby thrives through logic and love."',
      },
      {
        id: 'features-header',
        tag: '',
        heading: 'Innovative Features For Real-World Parenting',
        body: 'Offline-ready feeding, cry cues, vaccination schedules, and private local care logs for families.',
      },
      {
        id: 'feature-1',
        tag: 'Feature Card 1',
        heading: 'Acoustic Cry Assessment & Voice logging',
        body: "Infant crying can be incredibly stressful, particularly when mothers are physically exhausted and managing daily economic survival. Ama provides a highly intuitive and logical cry assessment helper. Using the microphone on your shared phone, you can record a quick five-second sound wave of your baby crying. Our system analyzes the acoustic frequency and patterns to help you understand if your child is crying due to basic hunger, stomach gas, excessive fatigue, or a wet diaper.\n\nWe match this acoustic observation with polite, gentle, and highly practical soothing tips. You will learn how to massage your baby's tummy safely to release painful gas, or how to wrap them securely using simple local cloths. This helps to eliminate frantic guessing games, bringing instant peace of mind to sleep-deprived households.\n\nAdditionally, our innovative voice helper lets you log care events hands-free. Simply speak to your device to record breastfeeding start times, formula ounces, or diaper updates without needing to touch the screen. This is an incredible, logical life-saver when your hands are fully occupied holding, rocking, or cleaning your baby, enabling continuous care logging with maximum physical ease and zero software complexity.",
      },
      {
        id: 'feature-2',
        tag: 'Feature Card 2',
        heading: 'Resourceful Nutrition & Weaning Recipes',
        body: "We believe that raising a healthy child shouldn’t require expensive imported commercial cereals. Plain cornstarch pap is cheap but lacks the vital proteins and minerals required for strong muscles and healthy brain development. Ama provides extensive, resource-focused feeding guides designed for mothers on tight budgets who need to stop breastfeeding but feel trapped by the high cost of store-bought foods.\n\nOur recipe repository shows you how to roast, peel, and mill yellow corn, sorghum, millet, and soybeans to create a balanced, high-protein weaning cereal blend known as Tom Brown. Since this blend is roasted dry, it requires absolutely no refrigeration to stay fresh for weeks. We encourage mothers to explore their local natural surroundings and utilize cheap, mineral-rich ingredients like wild pumpkin leaves, Moringa extracts, or a drop of red palm oil to enrich local weaning bowls.\n\nAt the same time, we help you cautiously track food exposures and manage infant allergy rashes and dairy intolerances. Mothers can record what local ingredients are introduced alongside subsequent physical reactions. By identifying these dietary patterns logically over a few days, families can isolate sensitive triggers, replacing problematic crops with safe, highly nutritious local alternatives without requiring expensive clinic evaluations.",
      },
      {
        id: 'feature-3',
        tag: 'Feature Card 3',
        heading: 'Immunization Calendars & Offline Alarms',
        body: "Managing a rural or suburban household is a mentally taxing process where clinic cards easily get misplaced and doctor instructions are forgotten. Ama supports your family by placing structured immunization checklists and medication time logs directly in your hands. We provide vaccine timelines aligned with standard public health schedules, helping you keep track of visits from birth up to twelve months.\n\nMothers can set custom, gentle offline alarms that do not consume mobile data or require active cellular networks. These reminders help you remember clinic visits on time. When recording routine vitamins or doctor-prescribed medicine, our medication & vitamin time log helps parents record when an item was given and set reminders based on their doctor's or product label instructions.\n\nThis clear logging utility helps sleep-deprived parents remember when the last item was logged so caregivers stay coordinated. Ama also provides a dedicated offline diary to write down the exact healthcare advice and recommendations received from community midwives, creating an organized personal health history right inside your mobile browser.",
      },
      {
        id: 'feature-4',
        tag: 'Feature Card 4',
        heading: 'Private Local-First Storage',
        body: "Your family's privacy and data ownership are a top priority. Unlike commercial tracking applications that exploit your child's milestones, weight charts, and diaper logs for behavioral ad targeting, Ama is engineered around a local-first architecture. Public feeding guides, recipes, and health education pages work immediately without an account, while personalized care trackers save in your browser storage and sync securely when you sign in.\n\nIf you choose to coordinate care with your partner, relative, or nanny, our Care Village invite feature lets you share logs across family devices. Caregiver profiles use role-based permissions, protecting your private family reflections and parent settings.\n\nWe also provide direct data portability tools, allowing mothers to export their tracking journals as structured files or print them as clean, simple progress reports. These summaries can be shown to local nurses during routine infant health checks. Our settings screen features a clear-data button, allowing you to clear saved local and synced records at any time.",
      },
      {
        id: 'presence-header',
        tag: '',
        heading: 'Calm Support Day and Night',
        body: 'Practical baby care tools designed for 2 AM feeds and quiet family days.',
      },
      {
        id: 'presence-1',
        tag: '',
        heading: 'Flexible Care Logging',
        body: 'Log feeds, naps, and growth measurements whenever you choose, with offline access built in.',
      },
      {
        id: 'presence-2',
        tag: '',
        heading: 'Warm Parent Circle',
        body: 'Connect with parents and specialists in topic rooms focused on practical support.',
      },
      {
        id: 'presence-3',
        tag: '',
        heading: 'Play Ideas & Milestones',
        body: 'Everyday play activities using simple household items alongside clinic-ready growth curves.',
      },
      {
        id: 'presence-4',
        tag: '',
        heading: 'Granny Mode & Shared Village',
        body: 'Coordinate feeds, meds, and wet diapers smoothly across parents, partners, grandparents, and caregivers.',
      },
      {
        id: 'presence-4-buttons',
        tag: 'Card 4 Button Labels',
        heading: 'Read Granny Mode Story',
        body: 'Read Blog',
      },
      {
        id: 'blog-strip-header',
        tag: 'Explore All Articles',
        heading: 'Stories, Science & Real-Life Parenting Reads',
        body: 'Practical guides on sleep rhythms, local weaning recipes, and family care.',
      },
      {
        id: 'blog-strip-1',
        tag: 'Parenting Essay',
        heading: 'Why Calm Baby Trackers Beat Rigid Scorecards',
        body: 'guilt-free-baby-care-without-tracking-anxiety',
      },
      {
        id: 'blog-strip-2',
        tag: 'Kitchen Feature',
        heading: 'No Fridge, No Problem: How Roasted Local Grains Became Gold-Standard Baby Food',
        body: 'zero-fridge-local-tom-brown-weaning-guide',
      },
      {
        id: 'blog-strip-3',
        tag: 'Deep Dive',
        heading: 'Why Calm Structure Beats Surveillance in Modern Baby Apps',
        body: 'ama-baby-vs-surveillance-baby-trackers',
      },
    ],
    footerNotice: '',
  },

  about: {
    pageId: 'about',
    badge: 'Our Core Mission',
    heroTitle: 'Empowering Every Family with Practical, Private Baby Care',
    heroSubtitle:
      'We build simple, offline-first digital tools that honor local cultures, dietary wisdom, and household budgets.',
    primaryCtaText: 'Back',
    sections: [
      {
        id: 'story',
        tag: 'Foundational Story',
        heading: 'Why We Built Ama Baby',
        body: "Parenting is one of the most rewarding journeys in life, but modern digital tools often overlook the daily realities of real families. Most baby tracking apps are built with assumptions that every parent has high-speed fiber internet, an expensive flagship phone, and unlimited funds for store-bought imported baby formulas or pre-packaged purees. In many suburban, urban, and rural communities across Africa and worldwide, families manage tight budgets, face frequent power cuts that make refrigerating wet baby foods impractical, and share household phones.\n\nWhen babies transition from breast milk to solid foods around six months, parents frequently face anxiety. Commercial baby food cereals can be prohibitively expensive, yet plain refined starches like white corn pap lack the proteins, iron, and minerals needed for robust physical and cognitive growth. At the same time, parents must navigate sudden food reactions, sleep deprivation, immunization dates, and fever worries with limited access to immediate guidance.\n\nAma Baby was created to bridge this gap. We designed a fast, lightweight, and offline-ready all-in-one baby care app that loads smoothly on any smartphone or browser. Instead of promoting expensive canned purees, Ama highlights the power of dry, shelf-stable whole grains. We teach parents how to prepare balanced, nutrient-dense weaning flours like Tom Brown using accessible yellow corn, sorghum, millet, and roasted soybeans that safely store in airtight glass jars for weeks without refrigeration.\n\nWe believe in meeting families where they are: respecting cultural heritage, promoting affordable wholesome nutrition, protecting family privacy, and supporting mothers through maternal recovery and mental well-being.",
      },
      {
        id: 'pillars-header',
        tag: 'Core Architectural Pillars',
        heading: 'Our Pillars of Everyday Support',
        body: 'How our platform delivers practical, dignified value to families every single day.',
      },
      {
        id: 'pillar-1',
        tag: 'Nutrient-dense • Shelf-stable • Low cost',
        heading: '1. Accessible Weaning & Traditional Nutrition',
        body: 'Healthy infant growth does not require costly imported boxes. Ama provides clear, step-by-step guides on roasting and combining regional grains like sorghum, millet, and soybeans to create protein-rich weaning flour blends. Roasting halts moisture and natural enzymes, allowing dry storage in clean glass jars for weeks without electricity.',
      },
      {
        id: 'pillar-2',
        tag: 'Symptom logging • 3-day rule • Calm tracking',
        heading: '2. Allergen Observation & Food Tracking',
        body: 'When introducing new solid foods, parents need clarity rather than guesswork. Ama includes a 3-day food introduction matrix that lets you log each single ingredient alongside digestive observations and skin changes. Isolating triggers like eggs, soy, or dairy becomes straightforward and calm.',
      },
      {
        id: 'pillar-3',
        tag: 'Offline reminders • Milestone timelines • Clean records',
        heading: '3. Routine Immunizations & Health Milestones',
        body: 'Keeping up with essential infant immunizations should never depend on mobile reception. Ama provides pre-configured public health vaccination checklists and gentle offline reminders, helping parents stay on schedule with health checkups, vitamin schedules, and developmental milestones.',
      },
      {
        id: 'pillar-4',
        tag: 'Local-first • Zero ad telemetry • Private journal',
        heading: '4. Respectful Approach to Data Privacy',
        body: 'We believe personal baby journals must never be monetized. Free commercial tracking apps routinely sell infant milestones, weight trends, and feeding histories to advertising brokers. Ama operates with a local-first storage model: your records stay on your device unless you choose to sync with your trusted village, and are never sold to third-party marketers.',
      },
      {
        id: 'team-software',
        tag: 'Software Engineering Team',
        heading: 'Software Engineering & Privacy Architecture Team',
        body: "Lead Software & Offline-First Systems Architect — B.Eng. / M.Sc. Computer & Software Engineering: Designs Ama Baby's local-first browser storage engine, IndexedDB memory persistence, AES/token-isolated family sync, and low-bandwidth Progressive Web App delivery.\n\nFull-Stack Web & Cloud Security Engineer — B.Sc. Computer Science: Leads Firebase Authentication isolation, Firestore role-based family circle permissions, server-side semantic rendering (SSR), and accessible cross-device interfaces for shared household phones.",
      },
      {
        id: 'team-clinical',
        tag: 'Professional & Clinical Advisory Team',
        heading: 'Maternal, Pediatric & Nutrition Advisory Qualifications',
        body: "Maternal & Pediatric Clinical Advisor — MBBS, FWACP (Paediatrics) / Community Child Health: Reviews infant immunization schedule alignment (WHO/NPHCDA), newborn red-flag fever guidance, choking airway relief references, and Top-9 allergen observation timelines.\n\nPostpartum Recovery & Infant Nutrition Specialist — B.Sc. Human Nutrition & Dietetics / Registered Nurse-Midwife (RM, RN): Curates dry-roasted Tom Brown whole-grain weaning formulations, safe dry-pantry storage protocols, and traditional Omugwo maternal broth & hydration plans.",
      },
      {
        id: 'collaborator-details',
        tag: 'Verifiable Clinical Collaborator & Physical Address',
        heading: "St Paul's Catholic Hospital, Oyigbo, Rivers State, Nigeria",
        body: "Clinical & Community Collaborator: St Paul's Catholic Hospital, Oyigbo, Rivers State, Nigeria — a licensed faith-based community medical facility registered with the Rivers State Ministry of Health and the Health Facilities Monitoring & Accreditation framework, supporting maternal-child health education, community immunization awareness, and accessible infant nutrition guidance.\n\nPhysical Correspondence Address: Ama Baby Care Initiative, c/o St Paul's Catholic Hospital Road Corridor, Oyigbo, Rivers State, Nigeria.\nOfficial Support & Editorial Desk: support@amababy.care",
      },
      {
        id: 'commitment-header',
        tag: 'Integrity Standards',
        heading: 'Our Commitment to Families',
        body: 'We build responsible, community-driven software designed to uplift parents everywhere.',
      },
      {
        id: 'commitment-1',
        tag: 'Commitment Point 1',
        heading: 'Culturally Attuned:',
        body: 'Nutrition suggestions reflect local staple foods, seasonal crops, and regional preparation practices.',
      },
      {
        id: 'commitment-2',
        tag: 'Commitment Point 2',
        heading: 'Safety-First Principles:',
        body: 'Clear safety guidance for high-risk choking foods, age-specific honey & food precautions, and safe sleep habits.',
      },
      {
        id: 'commitment-3',
        tag: 'Commitment Point 3',
        heading: 'Maternal Wellness:',
        body: 'Dedicated postpartum tools including a postpartum mood self-reflection check-in and restorative self-care.',
      },
      {
        id: 'commitment-4',
        tag: 'Commitment Point 4',
        heading: 'Village Collaboration:',
        body: 'Secure caregiver invite links and QR syncing so partners, grandparents, and caregivers stay coordinated effortlessly.',
      },
    ],
    footerNotice: '',
  },

  contact: {
    pageId: 'contact',
    badge: 'Help & Inquiries',
    heroTitle: 'Support Desk & User Assistance',
    heroSubtitle:
      'Welcome to the Ama support desk. We are here to help parents, caregivers, and health advocates make the most of our infant tracking tools and cultural weaning guides. Whether you want to share a local recipe enhancement, report an issue with offline syncing, or suggest updates to our immunization checklists, our team is eager to assist.',
    primaryCtaText: 'Submit Message',
    sections: [
      {
        id: 'channels-overview',
        tag: 'Channels Intro',
        heading: 'Direct Support Channels',
        body: 'We handle inquiries through our digital help desk to ensure each question receives thoughtful and documented attention from our care coordinators in Oyigbo, Rivers State, Nigeria.',
      },
      {
        id: 'channel-email',
        tag: 'Official Support',
        heading: 'support@amababy.care',
        body: 'mailto:support@amababy.care',
      },
      {
        id: 'channel-response',
        tag: 'Response Time',
        heading: 'Within 24 to 48 hours',
        body: 'Daily coordinator review window',
      },
      {
        id: 'channel-address',
        tag: 'Physical Address & Collaborator',
        heading: "c/o St Paul's Catholic Hospital Road Corridor, Oyigbo, Rivers State, Nigeria",
        body: "Operating in community health education collaboration with St Paul's Catholic Hospital, Oyigbo, Rivers State, Nigeria.",
      },
      {
        id: 'privacy-promise',
        tag: 'Our Privacy Commitment',
        heading: 'Privacy Promise',
        body: 'Your contact details are used strictly to reply to your inquiry. We never share, sell, or rent your email address or family notes.',
      },
      {
        id: 'form-header',
        tag: 'Contact Form Header',
        heading: 'Send Us a Note',
        body: 'Fill out the form below and we will follow up with you directly.',
      },
      {
        id: 'form-consent',
        tag: 'Consent Text',
        heading: 'Message Received | Thank you for reaching out. We have logged your request and our support coordinators will get back to you within 24 to 48 hours.',
        body: 'I agree to the privacy policy and consent to receiving a reply regarding this inquiry.',
      },
      {
        id: 'faq-header',
        tag: 'Frequently Asked Questions',
        heading: 'Common Questions & Guidance',
        body: '',
      },
      {
        id: 'faq-1',
        tag: 'FAQ 1',
        heading: 'How does Ama support mothers and families on tight budgets?',
        body: 'We recognize that commercial baby food cereals and imported formulas can be very expensive. Ama offers clear, practical instructions on roasting and grinding affordable regional grains like yellow corn, sorghum, millet, and roasted soybeans into a high-protein weaning flour (Tom Brown). These dry grains can be stored in clean glass jars for weeks without refrigeration, and enriched with accessible local additions like ground sesame or crayfish.',
      },
      {
        id: 'faq-2',
        tag: 'FAQ 2',
        heading: 'Does this application sell my baby’s growth charts or health logs to advertisers?',
        body: 'Never. Ama uses a strict local-first privacy sandbox. Your baby’s weight records, sleep logs, feeding timestamps, and diaper observations are stored securely in your browser storage. We do not sell or broker user records with third-party advertising companies.',
      },
      {
        id: 'faq-3',
        tag: 'FAQ 3',
        heading: 'How can I safely track food sensitivities and allergies when weaning?',
        body: 'When introducing new solid foods, Ama provides a structured 3-day introduction timeline. You can log each single ingredient alongside observed reactions like skin flushing, itchy spots, stool changes, or fussiness. This helps you identify sensitivities early without unnecessary confusion.',
      },
      {
        id: 'faq-4',
        tag: 'FAQ 4',
        heading: 'Can I track immunization schedules and daily records offline?',
        body: 'Yes. Ama is designed to function smoothly even when cellular data is intermittent or unavailable. All core tracking features, standard childhood immunization timelines, and care routines run directly in your browser without requiring constant internet access.',
      },
    ],
    footerNotice: '',
  },

  'user-guide': {
    pageId: 'user-guide',
    badge: 'Maternal Help & Guide Desk',
    heroTitle: 'Step-by-Step Instructions',
    heroSubtitle:
      'Read comprehensive, highly logical guidelines on setting up profiles, balancing local weaning meals, tracking food sensitivity rashes, and managing immunization schedules fully offline.',
    primaryCtaText: 'Back to Dashboard',
    sections: [
      {
        id: 'guide-meta',
        tag: 'Ama Baby User Manual',
        heading: 'Search user guides, local ingredients, vaccine dates...',
        body: 'Detailed Usage & Context\nStep-By-Step Workflow\nResourceful & Cautious Tips\nFrequently Asked Questions',
      },
      {
        id: 'guide-getting-started',
        tag: 'BASICS | 👶',
        heading: '1. Getting Started & Baby Profile Setup',
        body: "SUMMARY\nSetting up your baby profile takes under a minute. Enter your baby’s name and birth date, along with an adult caregiver confirmation date, and choose preferred measurement units (ml or oz, kg or lbs). Your dashboard brings together scheduled meals, soothing reminders, quick care actions, and private daily growth quests with XP and milestones.\n\nSTEPS\n- Complete initial onboarding by providing the baby’s name, birth date, and an adult caregiver birth date.\n- Choose your preferred measurement units in settings (ml or oz for fluids, kg or lbs for weight).\n- Use the dashboard for meal tracking, feeding timers, and daily growth quests.\n\nTIPS\n- Update your baby’s age anytime in Settings or Growth Tracker so feeding and activity tips stay relevant.\n- All XP, levels, and streaks stay private to your family with no leaderboards or public rankings.\n\nFAQS\nQ: Why do I need to enter my parent birthdate?\nA: Parent or adult caregiver confirmation helps ensure child care workspaces are managed by an adult.",
      },
      {
        id: 'guide-feeding-nutrition',
        tag: 'FEEDING | 🍼',
        heading: '2. Breastfeeding & Local Nutrition Log',
        body: "SUMMARY\nMonitoring feeding schedules shouldn’t require subscription fees or heavy data usage. Ama’s feeding and hydration tracker is engineered to help sleep-deprived mothers log every meal with absolute clarity and resourcefulness. For breastfeeds, we provide simple Left and Right breast timers that run fully offline, helping you coordinate feedings and keep your body comfortable. If you feed with a bottle or cup, you can log exact amounts of water, breast milk, or affordable weaning fluids in seconds. We place a supreme focus on introducing solids safely when your baby reaches six months. Instead of buying expensive commercial jars, our manual guides you on preparing cheap, protein-dense local weaning cereals like Tom Brown using sorghum, millet, and soybeans. You can log each meal, write down how well your baby accepted the food, note their digestive appetite, and immediately flag any itchy skin rashes or digestive changes, which helps you isolate food sensitivities cautiously.\n\nSTEPS\n- Tap \"Meal Log\" on the navigation bar to access fluid intake and solid food logs.\n- Use the Left/Right Nursing Timer for breastfeeding, or quickly tap the +50ml button to log hydration.\n- When introducing a new solid food, record acceptance, taste, appetite, and any suspected reactions.\n\nTIPS\n- Set daily fluid goals to ensure baby stays adequately hydrated throughout weather changes.\n- Flag suspected food reactions immediately to cross-reference them with the Allergen Matrix.",
      },
      {
        id: 'guide-allergens-health',
        tag: 'HEALTH | 🛡️',
        heading: '3. Allergen Matrix & Skin Rash Tracker',
        body: "SUMMARY\nIdentifying infant food sensitivities is a vital process that should be calm and methodical. Under our solid foods portal, you will find an Allergen Matrix covering major common foods such as soy, peanuts, dairy, wheat, and eggs. We explain how to employ a cautious three-day exposure protocol, introducing tiny amounts of new local ingredients during daylight hours when you can easily observe your child’s response. If your baby develops skin flushing, loose stools, or fussiness, you can immediately record these observations in your on-device diary. This systematic, offline logging system helps you pinpoint specific triggers, allowing you to substitute foods with gentle, nutritious local grains to keep your baby’s digestion and skin comfortable.\n\nSTEPS\n- Open the Allergen Matrix under the Feeding tab to view common infant allergens.\n- Introduce new ingredients individually over 3 consecutive days in tiny quantities.\n- Record any physical symptoms such as rashes, bloating, or fussiness directly in the log.\n\nTIPS\n- Always introduce new allergens in the morning so you can monitor your baby’s reactions throughout the day.\n- Once an ingredient has been logged for three days without noted reactions, mark it as 3-Day Log Complete.",
      },
      {
        id: 'guide-immunization-alerts',
        tag: 'HEALTH | 📅',
        heading: '4. Protecting Immunization Calendars',
        body: "SUMMARY\nKeeping track of immunization dates is essential for your baby’s health. Our immunization tracker provides pre-configured checklists aligned with standard childhood health calendars, helping you maintain a permanent record from birth up to twelve months. You can set gentle offline reminders that do not consume mobile data, ensuring you attend health checkups on time. If your baby experiences post-vaccination fussiness or warmth, you can log temperature readings and hydration observations to share with your healthcare provider.\n\nSTEPS\n- Open the Immunization Scheduler to view pre-loaded vaccination cards and timelines.\n- Log completion dates and healthcare notes as your baby receives their childhood immunizations.\n- Set gentle offline reminders for upcoming vaccine appointments to stay organized.\n\nTIPS\n- Save nurse or doctor recommendations in the offline notes area to reference during later visits.\n- Monitor temperature observations and keep baby cool and hydrated after immunizations.",
      },
      {
        id: 'guide-village-rbac',
        tag: 'SECURITY | 👥',
        heading: '5. Sibling Logging, Caregiver Shifts & Household Syncing',
        body: "SUMMARY\nChildcare is a collaborative effort. Ama is built to support smooth, secure household coordination across shared family devices. You can manage multiple child profiles (such as twins, siblings, or newborns) and share logs with family helpers or nannies. By navigating to the Village panel in settings, you can generate secure, encrypted sync tokens or QR codes to mirror baby diaries onto another phone. Caregivers and nannies log their start/end shift times and who they handed baby care over to on their Caregiver Dashboard, while Parents and Family can review the complete Caregiver Shift & Handover History under Activity Tracker → Care & Moments and Baby Journal → Daily.\n\nSTEPS\n- Add multiple child profiles in Settings to log records for siblings or twins separately.\n- Generate secure, encrypted sync tokens to mirror tracking logs on your partner’s or caregiver’s device.\n- Review Nanny/Caregiver Shift & Handover History anytime in Activity Tracker (Care & Moments) or Baby Journal (Daily).\n\nTIPS\n- Review active shared connections regularly in the Village panel to manage household access.\n- Wipe old sync codes easily from settings if a caregiver is no longer assisting your family.",
      },
      {
        id: 'guide-private-sandbox',
        tag: 'SECURITY | 🔒',
        heading: '6. Local-First Browser Storage',
        body: "SUMMARY\nAma is designed around a local-first storage model so your baby names, feeding patterns, sleep durations, and care records are saved locally in your browser storage unless you choose to sync with your family village.\n\nSTEPS\n- Review how your baby logs are stored locally in your browser storage.\n- Use the data export tool in Settings to download your care history as a structured file.\n- Tap the clear-data button in Settings to clear stored local and synced records.\n\nTIPS\n- Export your care ledger as a printable summary to share with your healthcare provider during visits.\n- Manage local privacy preferences anytime in Settings.",
      },
      {
        id: 'guide-cry-analyzer-guide',
        tag: 'HEALTH | 🎙️',
        heading: '7. Acoustic Cry Analyzer & Core Safety Principles',
        body: "SUMMARY\nInfant cries are a natural biological communication, but figuring out soothing steps during exhausting nights can be challenging. Ama includes an acoustic pattern helper for educational parenting support: Frequency Matching (measuring pitch, rhythm, and intensity) and Comfort Pattern Match (suggesting soothing ideas for hunger, tiredness, burping, or discomfort). This tool is informational only and does not replace professional medical evaluations.\n\nSTEPS\n- Open the Cry Analyzer and hold your microphone near the baby in a quiet room for 6 seconds.\n- Review Frequency Matching metrics including pitch (Hz), rhythm tempo, and intensity (dB).\n- Check the Comfort Pattern Match and cross-reference with your baby’s recent feeding and diaper logs.\n- Follow the gentle soothing steps suggested for hunger, tiredness, burping, or tummy comfort.\n\nTIPS\n- Frequency Matching: The software measures the pitch, rhythm, and intensity of the sound.\n- Comfort Pattern Match: It compares audio features with general soothing categories (such as hunger or burping cues).\n- Important Notice: Educational Support Only: This tool is not a medical device and provides supportive parenting guidance.\n- Intuition First: Environmental noise may affect acoustic readings; always prioritize parental instincts and consult healthcare providers for illness.\n\nFAQS\nQ: Is the Cry Analyzer a substitute for a doctor or pediatrician?\nA: No. The cry analyzer is not a medical device. It provides supportive acoustic pattern suggestions for everyday soothing routines. If your baby exhibits signs of fever, illness, severe crying, or distress, seek immediate medical care.\nQ: How do I get the most accurate cry reading?\nA: Minimize background noise such as televisions, loud fans, or street traffic, and ensure your microphone is held within 1 to 2 feet of your baby.",
      },
    ],
    footerNotice: '',
  },

  'safety-guide': {
    pageId: 'safety-guide',
    badge: 'Emergency Assistance',
    heroTitle: 'Safety First, Always.',
    heroSubtitle:
      'This hub provides practical first aid steps and home safety precautions. In an urgent medical emergency, call your local emergency service or visit your nearest pediatric emergency center immediately.',
    primaryCtaText: 'Open Meal Log Safety Guide',
    sections: [
      {
        id: 'header-title',
        tag: 'Top Bar Title',
        heading: 'Infant Safety Hub',
        body: 'Back',
      },
      {
        id: 'meal-safety-banner',
        tag: 'Connected Meal Safety',
        heading: 'Meal Log Food & Allergen Safety Guide',
        body: 'Browse our complete ingredient index with color-coded safety ratings (Safe, Caution, and Avoid under 12 months), safe preparation advice for high-risk foods, and allergen tracking in your daily feeding log.',
      },
      {
        id: 'choking-header',
        tag: 'Critical Response (For Babies Under 1 Year) | Essential Action Guide',
        heading: 'Infant Choking & Airway Relief',
        body: 'Check the response first: If your baby is coughing loudly, crying, or making sounds, their airway is not fully blocked. Stay calm and allow them to cough up the food on their own. Only perform the steps below if your baby is silent, cannot cry or breathe, or turns blue.',
      },
      {
        id: 'choking-step-1',
        tag: 'Choking Step 1',
        heading: 'Face-Down Forearm Support',
        body: "Sit or kneel for stability. Lay the baby face-down along your forearm, resting your arm on your thigh. Hold the baby's jaw gently between your thumb and fingers to support the head. Avoid putting pressure on the neck or soft tissue under the jaw. Ensure the baby's head is kept lower than their chest to allow gravity to assist in dislodging the object.",
      },
      {
        id: 'choking-step-2',
        tag: 'Choking Step 2',
        heading: '5 Firm Back Blows',
        body: "Using the heel of your free hand, deliver up to 5 distinct, firm blows between the baby's shoulder blades. Each blow should be a separate, forceful attempt to create enough vibration and pressure to dislodge the obstruction. Stop if the object is expelled or the baby starts to cry or breathe.",
      },
      {
        id: 'choking-step-3',
        tag: 'Choking Step 3',
        heading: '5 Chest Thrusts',
        body: "If the object remains, turn the baby face-up on your other forearm, supporting the back of their head with your hand. Keep the head lower than the chest. Place two fingers in the center of the baby's chest, just below the nipple line. Deliver up to 5 quick downward thrusts, compressing the chest about 1.5 inches. Each thrust is a separate attempt to clear the airway.",
      },
      {
        id: 'choking-step-4',
        tag: 'Choking Step 4',
        heading: 'Call & Repeat',
        body: 'Repeat the cycle of 5 back blows and 5 chest thrusts until the object is coughed up or the baby begins to breathe or cry. If the baby becomes unresponsive (limp/unconscious), call your local emergency number immediately and begin infant CPR. Continue rescue efforts until professional help arrives.',
      },
      {
        id: 'choking-hazards',
        tag: 'Dangerous Food Textures: | Non-Food Household Risks:',
        heading: 'High-Risk Choking Hazards for Infants',
        body: "FOODS\n- Whole grapes, cherry tomatoes, or large berries (always slice lengthwise)\n- Hard chunks of raw vegetables (carrots, celery)\n- Popcorn, whole nuts, and seeds\n- Sticky globs of nut butter (always thin with water or milk)\n- Chunks of meat, cheese, or hot dogs\n\nNON-FOOD\n- Small toy parts, beads, and game pieces\n- Coins, buttons, and \"button\" batteries (extremely toxic)\n- Balloons and fragments of plastic wrap\n- Pen caps and small office supplies\n- Cigarette butts and small floor debris",
      },
      {
        id: 'fever-header',
        tag: 'Illness Management & Hygiene | Prevention & Monitoring',
        heading: 'Infection Control & Fever Care',
        body: "Comprehensive Infection Control Protocol\nAn infant's immune system is still developing its library of defenses. Proactive infection control is the most effective way to prevent the spread of respiratory viruses (like RSV, Flu, and Colds) and gastrointestinal bacteria. High-fidelity hygiene standards should be maintained by all caregivers and visitors.",
      },
      {
        id: 'fever-card-1',
        tag: 'Hygiene Card 1',
        heading: 'Advanced Hand Hygiene',
        body: "Wash hands with soap and warm water for 20+ seconds: before preparing any feed (breast, bottle, or solids), after every diaper change, and immediately after entering the home. If soap isn't available, use a 60%+ alcohol-based sanitizer, but prioritize washing to remove physical contaminants. Encourage siblings to wash hands frequently as they are often primary carriers of school-based germs.",
      },
      {
        id: 'fever-card-2',
        tag: 'Hygiene Card 2',
        heading: 'Sterilization & Surface Safety',
        body: 'Sterilize all bottle parts, pacifiers, and pump components daily for the first 3 months and regularly thereafter. High-touch surfaces like crib rails, play mats, and changing tables should be wiped down with infant-safe disinfectants daily. Toys that are frequently mouthed should be washed in hot soapy water or a dishwasher if permitted by the manufacturer.',
      },
      {
        id: 'fever-card-3',
        tag: 'Hygiene Card 3',
        heading: 'Social Distancing for Infants',
        body: "During peak illness seasons, limit the baby's exposure to crowded indoor spaces. Request that visitors do not kiss the baby's face or hands, as this is a direct route for virus transmission. Politely ask anyone with even minor symptoms (a 'tickle' in the throat or 'slight' sniffle) to postpone their visit until they are fully recovered.",
      },
      {
        id: 'fever-card-4',
        tag: 'Hygiene Card 4',
        heading: 'Biohazard Waste Management',
        body: 'Treat soiled diapers as biohazard waste. Use a sealed diaper pail and wash your hands immediately after disposal. Never reuse a cloth or sponge that was used to clean a diaper area on surfaces where food is prepared. If using cloth diapers, store them in a wet bag and launder separately from other household linens using a sanitizing cycle.',
      },
      {
        id: 'fever-newborn',
        tag: 'Newborn Fever Box',
        heading: 'The Newborn Fever Protocol (Birth to 3 Months)',
        body: 'In infants under 90 days old, a rectal temperature of 38.0°C (100.4°F) or higher is considered a medical priority. Because newborns have limited ability to fight serious infections, a fever may be the only sign of a significant underlying illness. Do not give fever-reducing medication before calling your care provider, as it can hide symptoms that the provider needs to see.',
      },
      {
        id: 'fever-temp',
        tag: 'Temperature Box',
        heading: 'Temperature Observation',
        body: "Consistency is key when tracking an illness. Use a dedicated digital thermometer and choose one method (rectal is most accurate for infants) to get comparable readings. Record the time and the exact temperature each time you check. Avoid 'forehead strips' or 'pacifier thermometers' which can give misleadingly low readings during a high fever.",
      },
      {
        id: 'fever-supportive',
        tag: 'Supportive Care Box',
        heading: 'Supportive Illness Care',
        body: "A feverish baby's body uses up fluids more quickly. Offer the breast or bottle more frequently than usual. If your baby is already eating solids, offer water-rich foods like pureed pear or cucumber if they are over 6 months. Maintain a comfortable room temperature (20-22°C) and avoid 'bundling' the baby in heavy blankets, which can trap heat and worsen the fever.",
      },
      {
        id: 'fever-myths',
        tag: 'Myths Box',
        heading: 'Dangerous Myths & Practices',
        body: "Never use cold water, ice baths, or rubbing alcohol to cool a baby's skin. These cause the blood vessels to shrink and cause shivering, which actually raises the internal body temperature and can cause metabolic shock. Never give Aspirin to a child under 16, as it is linked to a rare but fatal condition called Reye's Syndrome.",
      },
      {
        id: 'fever-warnings',
        tag: 'Seek Immediate Emergency Care If:',
        heading: 'Critical Warning Signs',
        body: "The baby is difficult to wake or is unusually lethargic/limp\nBreathing is labored (ribs sucking in, rapid panting, or grunting)\nSigns of dehydration: No wet diaper in 8+ hours, or dry mouth/no tears\nA purple or red rash that does not fade when you press on it\nThe baby is inconsolable and cries for hours despite comfort measures\nYour 'parental instinct' tells you something is deeply wrong",
      },
      {
        id: 'sleep-header',
        tag: 'Every Sleep Session, Day & Night | Safe Sleep Checklist',
        heading: 'Safe Sleep Standards',
        body: "Sleep-related infant distress and accidents are significantly reduced by following consistent evidence-based safe sleep practices. For every nap and every night, ensure your baby's sleep environment meets these safety criteria.",
      },
      {
        id: 'sleep-1',
        tag: 'Sleep Checklist 1',
        heading: 'Always on Back',
        body: 'Place your baby on their back for every sleep period (both naps and nighttime). Healthy babies who sleep on their backs are not at increased risk of choking. Once your baby can roll from back to stomach and stomach to back on their own, you can leave them in the position they choose.',
      },
      {
        id: 'sleep-2',
        tag: 'Sleep Checklist 2',
        heading: 'Separate Sleep Space',
        body: 'The baby should sleep in their own crib, bassinet, or portable play yard in the same room as the parents for at least the first 6 months. Adult beds, couches, and armchairs are extremely dangerous for infant sleep due to the risk of entrapment or suffocation by bedding or another person.',
      },
      {
        id: 'sleep-3',
        tag: 'Sleep Checklist 3',
        heading: 'Flat & Firm Surface',
        body: 'Use a firm, flat sleep surface (one that does not indent when the baby is lying on it) covered only by a fitted sheet. Products that incline or lean (like rockers or car seats) are unsafe for routine sleep because the baby’s heavy head can slump forward, blocking their airway.',
      },
      {
        id: 'sleep-4',
        tag: 'Sleep Checklist 4',
        heading: 'Completely Bare Crib',
        body: "Keep the sleep area free of soft objects, including pillows, blankets, quilts, comforters, sheepskins, bumper pads, or stuffed toys. These items can accidentally cover a baby's nose and mouth, leading to suffocation or overheating. No positioners or weighted products should be used.",
      },
      {
        id: 'sleep-5',
        tag: 'Sleep Checklist 5',
        heading: 'Thermal Regulation',
        body: 'Dress your baby in no more than one layer more than an adult would wear to be comfortable. A wearable blanket (sleep sack) is preferred over loose blankets. Check for signs of overheating like sweating, damp hair, or a hot chest. Keep the room at a comfortable temperature (18-21°C).',
      },
      {
        id: 'sleep-6',
        tag: 'Sleep Checklist 6',
        heading: 'Smoke-Free Environment',
        body: 'Keep your home and car smoke-free. Exposure to secondhand smoke can harm developing lungs and sleep safety. Ensure that no one smokes anywhere near the baby, and wash hands or change outer layers after smoking.',
      },
      {
        id: 'home-header',
        tag: 'Comprehensive Childproofing Audit | Room-by-Room Protection',
        heading: 'Household Safety Hub',
        body: 'As your baby reaches new milestones like rolling, sitting up, and crawling, the home environment needs to evolve immediately. Perform a "crawl-level" audit of your home periodically: get down on your hands and knees to spot hazards you might miss from a standing height.',
      },
      {
        id: 'home-1',
        tag: 'Home Checklist 1',
        heading: 'Small Object Prevention',
        body: 'If an item can fit through a toilet paper roll, it is a significant choking hazard. Regularly scan floors and low surfaces for coins, beads, pen caps, or small toy parts. Be especially vigilant with "button" batteries which can cause fatal internal burns if swallowed.',
      },
      {
        id: 'home-2',
        tag: 'Home Checklist 2',
        heading: 'Furniture & Cord Security',
        body: 'Heavy furniture (dressers, bookshelves) and televisions must be anchored to the wall using anti-tip straps. Keep all window blind cords, electrical wires, and baby monitor cables at least 3 feet away from the crib and out of reach to prevent entanglement.',
      },
      {
        id: 'home-3',
        tag: 'Home Checklist 3',
        heading: 'Kitchen Hazard Control',
        body: 'Always turn pot handles toward the back of the stove. Keep hot liquids, sharp knives, and heavy pans away from counter edges. Never hold a baby while cooking or carrying hot food/drinks. Install stove knob covers and latch cupboards containing cleaning agents.',
      },
      {
        id: 'home-4',
        tag: 'Home Checklist 4',
        heading: 'Water & Bath Vigilance',
        body: 'Infants can drown in as little as 2 inches of water. Never leave a baby unattended in a bath, near buckets of water, toilets, or pools, even for a few seconds. Always keep "touch supervision," meaning you are within arm\'s reach with a hand on the baby during bath time.',
      },
      {
        id: 'home-5',
        tag: 'Home Checklist 5',
        heading: 'Secure Storage for Toxins',
        body: 'Store all medications, vitamins, cleaning products, laundry pods, and pesticides in high cabinets secured with child-safe latches. Never refer to medicine as "candy" to encourage a child to take it; always use accurate names and follow healthcare provider or product label instructions.',
      },
      {
        id: 'home-6',
        tag: 'Home Checklist 6',
        heading: 'Electrical & Fall Safety',
        body: 'Cover all unused electrical outlets with safety plugs or sliding covers. Install hardware-mounted safety gates at both the top and bottom of stairs. Ensure window screens are secure and consider window guards for upper floors. Keep furniture away from windows.',
      },
      {
        id: 'health-notice-title',
        tag: 'Notice Card Title',
        heading: 'Important Health Information Notice',
        body: '',
      },
    ],
    footerNotice:
      "This guide is created for educational parenting reference and daily household care. It does not replace individualized guidance from your pediatrician, general practitioner, or local health authority. If you have concerns about your child's breathing, hydration, or illness, always seek direct evaluation from a licensed healthcare provider.",
  },

  'food-safety': {
    pageId: 'food-safety',
    badge: 'Safety-Aware Ingredient Index',
    heroTitle: 'Food Safety & Preparation Directory',
    heroSubtitle:
      'Filter by safety rating or search any ingredient for step-by-step preparation, texture rules, and nutrition facts.',
    primaryCtaText: 'Open Safety Hub',
    sections: [
      {
        id: 'safety-hub-banner',
        tag: 'Emergency & Prevention',
        heading: 'Infant Safety Hub: First Aid & Emergency Guidelines',
        body: 'Instant location-aware emergency numbers, pediatric care navigation, 4-step infant choking airway support guide, safe sleep checklist, and home babyproofing.',
      },
      {
        id: 'alerts-header',
        tag: 'Safety Alerts Section',
        heading: 'Infant Feeding Safety Alerts & Practical Advice',
        body: 'Essential nutritional precautions and safe food preparation practices for infants 0 to 12+ months.',
      },
      {
        id: 'alert-choking',
        tag: 'High Importance',
        heading: 'Choking Prevention & Food Texture Rules',
        body: "Whole round foods, hard vegetables, and slippery solids can block infant airways. Proper cutting and softening prevent choking.\n\n- Always slice round foods (grapes, cherry tomatoes, large berries) lengthwise into quarters before offering.\n- Steam or boil hard vegetables (carrots, squash, sweet potatoes) until they yield effortlessly when pressed between thumb and forefinger.\n- Never offer whole nuts, seeds, raw carrot coins, popcorn, or thick spoonfuls of nut butter to children under four.\n- Thin out thick seed pastes and nut butters with warm water, breast milk, or formula to create a smooth, runny puree.\n- Always supervise feedings closely while the infant is seated upright in a supported chair; never feed while crawling, reclining, or running.",
      },
      {
        id: 'alert-honey',
        tag: 'Strict Avoidance',
        heading: 'Honey Precaution (Avoid Under 12 Months)',
        body: "Raw honey, baked honey, and unpasteurized syrups can contain naturally occurring spores that immature infant digestion is not ready for before 12 months.\n\n- Honey may contain dormant bacterial spores that older digestive tracts handle easily, whereas an infant’s developing gut cannot safely process them.\n- Watch for constipation, unusual drowsiness, weak feeding, or reduced muscle tone after accidental exposure and seek prompt pediatric evaluation.\n- Baking or boiling honey in porridges or baked goods does NOT reliably remove these heat-resistant spores.\n- Wait until after baby’s first birthday before introducing any honey or foods prepared with honey.",
      },
      {
        id: 'alert-dairy',
        tag: 'Age-Appropriate Caution',
        heading: 'Whole Cow’s Milk & Kidney Solute Load',
        body: "Whole cow’s milk should not replace breast milk or formula before age one because its mineral concentration strains infant kidneys.\n\n- Whole cow’s milk contains high concentrations of protein and minerals that place an unnecessary filtering load on developing infant kidneys.\n- It lacks sufficient iron, and excessive consumption can cause microscopic intestinal bleeding and iron-deficiency anemia.\n- Small amounts of whole cow’s milk or plain whole-milk yogurt used in cooking or mashing foods after 6 months are acceptable, but breast milk or iron-fortified formula must remain the primary milk drink until 12 months.\n- After 12 months, pasteurized whole cow’s milk may be introduced gradually as part of a varied solid diet.",
      },
      {
        id: 'alert-allergens',
        tag: 'Safe Weaning Routine',
        heading: 'Top Allergen Introduction Protocol',
        body: "Introduce potential allergens (peanut, egg, fish, sesame, soy, dairy, wheat) early starting around 6 months, one food at a time.\n\n- Evidence shows that early, routine allergen introduction between 6 and 12 months helps build immune tolerance and lowers lifetime allergy risk.\n- Introduce one allergen at a time in small quantities (e.g., 1/4 teaspoon of smooth peanut powder mixed into cereal or well-cooked mashed egg).\n- Offer allergen tastings in the morning when baby is well-rested, alert, and healthy. Avoid first tastings at night or when the infant has a fever.\n- Wait 2 to 3 days before introducing another new high-priority food, observing for hives, swelling around lips or eyes, persistent vomiting, or breathing changes.\n- Once an allergen is tolerated, keep it regularly in baby’s weekly diet to maintain tolerance.",
      },
      {
        id: 'alert-storage',
        tag: 'Resourceful Kitchen Safety',
        heading: 'Safe Storage of Local Dry Grains & Tom Brown Weaning Flours',
        body: "Dry roasting grains halts spoilage and eliminates moisture, allowing dry weaning flour to be safely stored without refrigeration.\n\n- Roasting local grains (millet, sorghum, yellow corn, and soybeans) prior to milling drives off residual moisture and naturally deters weevils and molds.\n- Store milled weaning flours in clean, completely dry, airtight glass or food-grade containers in a cool pantry away from floor moisture.\n- Always scoop flour with a clean, dry spoon to avoid introducing moisture that could cause mold growth.\n- Prepare fresh porridge portions per meal. Do not leave warm, cooked porridge standing at room temperature for more than 2 hours. Discard unconsumed porridge left in the feeding bowl.",
      },
    ],
    footerNotice:
      'This information is built solely for educational purposes. It does not replace professional health guidance. If you think your child is having an allergic reaction or medical issue, call your local doctor or medical emergency line right away.',
  },

  'legal-terms': {
    pageId: 'legal-terms',
    badge: 'Legal & Privacy Standards',
    heroTitle: 'Privacy Policy, Compliance & Terms of Service',
    heroSubtitle:
      'Watertight NDPA 2023 / NDPR & GDPR data governance, AES-256-GCM encryption standards, cookie disclosures, and strict non-medical safety boundaries.',
    primaryCtaText: 'Back',
    sections: [
      {
        id: 'tab-labels',
        tag: 'Section Tab Labels',
        heading: 'Privacy Policy | Terms of Use | Medical Disclaimer | NDPR / GDPR & Data Rights',
        body: 'Last Updated: December 2026',
      },
      {
        id: 'safe-promise',
        tag: 'Promise Banner',
        heading: "Ama's Binding Privacy & Safety Commitment",
        body: "Your child's developmental notes, feeds, diaper records, and live monitor streams belong solely to your household. We combine client-side AES-256-GCM encryption with strict NDPA 2023 (Nigeria) and EU/UK GDPR safeguards, never train external AI models on your child's recordings or photos, and enforce clear non-medical boundaries on every informational tool.",
      },
      {
        id: 'privacy-1',
        tag: 'Privacy Tab — Controller & Lawful Basis',
        heading: '1. Data Controller, NDPA 2023 / NDPR & GDPR Lawful Bases',
        body: "Data Controller: Ama Baby Care Initiative, Oyigbo, Rivers State, Nigeria (operating alongside community education outreach near St Paul's Catholic Hospital, Oyigbo, Rivers State, Nigeria; Data Protection Contact / DPO Desk: support@amababy.care).\n\nApplicable Frameworks: Processing is governed by the Nigeria Data Protection Act 2023 (NDPA 2023) & Nigeria Data Protection Regulation (NDPR), the EU General Data Protection Regulation (EU GDPR 2016/679), UK GDPR / Data Protection Act 2018, and US COPPA (adult-guardian operation only).\n\nLawful Bases (GDPR Art. 6 & Art. 9; NDPA s.25 & s.30): Household feeding, diaper/stool notes, cry audio, diaper photo inputs, and growth logs are treated as sensitive / special-category health-related child data processed exclusively on the basis of explicit, freely given, and revocable parental/guardian consent (GDPR Art. 6(1)(a) & Art. 9(2)(a)) and contractual service delivery (GDPR Art. 6(1)(b)) for user-initiated Care Village sync and live monitoring. You may withdraw consent at any time inside Settings without affecting prior lawful processing.",
      },
      {
        id: 'privacy-2',
        tag: 'Privacy Tab — Zero AI Training & Security',
        heading: '2. Categories Processed, AES-256-GCM Security & Zero AI Model Training',
        body: "Local-First Storage & Encryption: Public educational reading works without registration. Inside the logged-in workspace, logs are saved locally in browser storage and IndexedDB, and optionally backed up to authenticated Firebase Firestore and redundant encrypted server snapshots using client-side AES-256-GCM encryption with HKDF-SHA256 derived keys.\n\nZero AI Model Training & Ephemeral Processing: Cry audio samples, stool/diaper photographs, meal prompts, and live Baby Monitor video/audio streams are NEVER used to train, fine-tune, or evaluate public or third-party AI foundation models. Inputs sent to Ogoo AI features (cry analysis, diaper photo reference check, meal suggestions) are transmitted over TLS, processed ephemerally to generate your immediate response, and are not archived for secondary profiling or sold to advertisers or data brokers.\n\nCross-Border Transfers & Retention: Cloud synchronization uses encrypted payloads and recognized international transfer safeguards (GDPR Chapter V Standard Contractual Clauses / NDPA s.41–43). Local device records persist until you clear them; synced backups are deleted within 30 calendar days of verified erasure.",
      },
      {
        id: 'privacy-3',
        tag: 'Privacy Tab — Cookies & Google AdSense Advertising',
        heading: '3. Cookies, Google AdSense & Ad Opt-Out Controls',
        body: "Public Content Pages Only: Google AdSense verification and contextual advertisements run strictly on Ama Baby's public informational content pages (Home landing page, Blog & Articles, User Manual, Safety Guides, About Us, Contact, Privacy Policy, and Terms of Service). AdSense scripts, behavioral tracking, and advertising cookies are NEVER loaded inside logged-in family workspaces, baby logs, cry/diaper tools, baby monitors, onboarding, or admin pages.\n\nThird-Party & DoubleClick Cookies: Third-party vendors, including Google, use cookies (such as Google DoubleClick cookies) to serve ads based on a visitor's prior visits to public pages on this website or other websites on the Internet. Google's use of advertising cookies enables it and its partners to serve ads to visitors based on their public browsing activity—never from your child's care logs.\n\nYour Ad Opt-Out Choices: You may opt out of personalized advertising by visiting Google Ads Settings at https://www.google.com/settings/ads, and you can also opt out of third-party vendor cookies for personalized advertising by visiting https://www.aboutads.info/choices/ or disabling non-essential cookies in your browser.",
      },
      {
        id: 'privacy-4',
        tag: 'Privacy Tab — Live Monitor & Biometric Boundaries',
        heading: '4. Live Baby Monitor Video, Audio & Cross-Carrier Relay Privacy',
        body: "Direct Peer-to-Peer & Authenticated Relay: Live Baby Monitor video and audio streams travel directly between authorized family devices using encrypted WebRTC media channels (DTLS-SRTP) wherever network conditions allow, or over authenticated, short-lived TLS WebSocket relays strictly for active village members when mobile carriers or firewalls block peer-to-peer paths.\n\nNo Server Recording: Ama Baby does not record, store, transcribe, perform facial recognition on, or retain Baby Monitor video or audio feeds on any server. Any manual video clips saved by a parent are recorded exclusively inside the parent's own browser memory and downloaded directly to their personal device.",
      },
      {
        id: 'terms-1',
        tag: 'Terms Tab — Overview & Eligibility',
        heading: '1. Terms of Use, Adult Guardian Eligibility & Jurisdiction',
        body: "By accessing or using Ama Baby, you enter into a binding agreement with Ama Baby Care Initiative (Oyigbo, Rivers State, Nigeria). Child profiles may only be created and managed by parents, legal guardians, or explicitly authorized adult caregivers aged 18+ (or age of majority in your jurisdiction). Persons under 18 may not independently create accounts or submit child care logs. Non-waivable statutory consumer protection and data-privacy rights under your local mandatory law (including NDPA 2023 and EU/UK GDPR) always remain intact.",
      },
      {
        id: 'terms-2',
        tag: 'Terms Tab — Roles & Accountability',
        heading: '2. Role-Based Caregiver Access & Shared Responsibility',
        body: "Workspace administrators (parents/guardians) control invitations and roles (Admin, Family Circle, Caregiver/Nanny). Inviting a caregiver grants them access strictly to the scopes you authorize; primary guardians remain responsible for verifying caregiver suitability, safeguarding invite links/encryption keys, and revoking access promptly when caregiving arrangements change.",
      },
      {
        id: 'terms-3',
        tag: 'Terms Tab — Pricing & Acceptable Use',
        heading: '3. Open Access Utilities, Permitted Use & Limitation of Liability',
        body: "All core parenting utilities—feeding timers, vaccine checklists, local weaning recipes, AI meal planning, acoustic cry analysis, diaper appearance guides, growth charts, live monitoring, and Care Village sync—are provided on an \"AS IS\" and \"AS AVAILABLE\" basis without hidden billing traps.\n\nLimitation of Liability: To the fullest extent permitted by applicable law worldwide, Ama Baby Care Initiative, its developers, contributors, and community health collaborators (including St Paul's Catholic Hospital, Oyigbo) shall not be liable for any indirect, incidental, special, consequential, or clinical damages arising out of reliance on automated outputs, network/carrier interruptions during live baby monitoring, missed alerts, or nutritional/growth estimates. Nothing in these Terms excludes liability for death or personal injury caused by gross negligence, fraud, or any liability that cannot lawfully be excluded under applicable statutory law.",
      },
      {
        id: 'disclaimer-1',
        tag: 'Disclaimer Tab — No Medical Device Worldwide',
        heading: '1. Strict Non-Medical & Non-Diagnostic Disclaimer (Worldwide)',
        body: "NO MEDICAL ADVICE & NO CLINICIAN RELATIONSHIP: Ama Baby is an educational, organizational, and wellness record-keeping utility ONLY. Using this application or reading its informational guides does NOT create a doctor-patient, nurse-patient, or hospital-patient relationship with Ama Baby Care Initiative, its engineering team, or St Paul's Catholic Hospital, Oyigbo.\n\nNOT A REGULATED MEDICAL DEVICE: Neither Ama Baby nor any feature within it is designed, validated, cleared, approved, or registered as Software as a Medical Device (SaMD) or a clinical diagnostic product by NAFDAC (Nigeria), the US FDA, EU MDR (2017/745), UK MHRA, Health Canada, TGA, or any international health regulator. Outputs must never be used to diagnose, screen, prevent, treat, cure, or rule out any disease, infection, allergy, developmental disorder, or emergency condition.",
      },
      {
        id: 'disclaimer-features',
        tag: 'Disclaimer Tab — Feature-Specific Boundaries',
        heading: '2. Explicit Boundaries Across Every Specialized Tool',
        body: "• Acoustic Cry Analysis (Ogoo AI): Provides general probabilistic comfort patterns (e.g., routine hunger vs. sleep cues) strictly for caregiver brainstorming. It CANNOT detect sepsis, ear infections, pain syndromes, respiratory distress, apnea, or neurological illness.\n\n• Stool & Diaper Photo Checks: Compares general visual characteristics against broad public wellness descriptions for educational awareness only. It is NOT clinical microscopy, bilirubin screening, fecal occult blood testing, or gastrointestinal diagnosis. Pale/chalky white, black tarry (melena), or visibly bloody stools require immediate in-person pediatric evaluation.\n\n• Meal Plans & Allergen Tracking: Offers culinary ideas and parent-entered checklist logs only. It is NOT personalized medical nutrition therapy or allergy clearance. Caregivers assume full responsibility for checking every ingredient, preparation texture, choking safety, hygiene, and prior clinical allergy guidance before feeding any infant.\n\n• Pediatric Growth Projections: Renders mathematical curves derived from public WHO reference tables for visual reference only. Charts do NOT assess bone age, endocrine health, malabsorption, or failure-to-thrive. All weight, length, and head circumference trajectories must be interpreted by a licensed pediatrician or qualified clinician.\n\n• Live Baby Monitor Video & Audio: Intended strictly as a convenience aid over variable consumer internet/cellular networks. It is NOT a clinical telemetry system, pulse oximeter, respiratory/apnea monitor, or SIDS prevention device, and must never replace direct adult supervision.\n\n• Omugwo Care & Medication Logs: Informational self-care tips and user-entered reminders only—never an authorization for medication dosing without a qualified prescriber's written instructions.",
      },
      {
        id: 'disclaimer-urgent',
        tag: 'Disclaimer Tab — Urgent Care',
        heading: '3. Emergency Red-Flag Safety Protocol',
        body: "If an infant or postpartum mother exhibits urgent symptoms—including labored or rapid breathing, persistent high fever, unresponsiveness/lethargy, bluish lips or skin, repeated vomiting, signs of dehydration, convulsions, chalky/bloody stools, or suspected anaphylaxis/hives/swelling—DO NOT wait for AI analysis or digital logging. Call local emergency services (e.g., 112, 999, or 911) or go immediately to the nearest emergency hospital or pediatric clinic.\n\nAlways conduct new allergen tastings only in tiny quantities during daytime hours when pediatric emergency care is accessible, and rely on qualified clinicians—not software summaries—for clinical allergy or illness evaluations.",
      },
      {
        id: 'compliance-1',
        tag: 'Compliance Tab — Child Privacy & Guardianship',
        heading: '1. Child Data Protection (COPPA, NDPA 2023 & GDPR Art. 8)',
        body: "Ama Baby does not knowingly permit direct registration by minors or target behavioral advertising to children. Infant feeding, diaper, cry, and growth records exist solely under the verified control of an adult parent or legal guardian. No child data is ever monetized, profiled for commercial ad targeting, or exposed publicly.",
      },
      {
        id: 'compliance-rights',
        tag: 'Compliance Tab — NDPA & GDPR Data Subject Rights',
        heading: '2. Statutory Rights Under NDPA 2023 (Nigeria) & EU/UK GDPR',
        body: "Depending on your jurisdiction, you hold enforceable legal rights including: (a) Right of Access & Confirmation (GDPR Art. 15 / NDPA s.34); (b) Right to Rectification of inaccurate records (Art. 16); (c) Right to Erasure / Deletion (Art. 17); (d) Right to Restriction & Objection to processing (Arts. 18 & 21); (e) Right to Data Portability in structured JSON or printable form (Art. 20); (f) Right to Withdraw Consent at any time without penalty (Art. 7(3)); and (g) Right not to be subject to legally binding solely automated decision-making (Art. 22).\n\nResponse SLA & Supervisory Authorities: Privacy and data-rights requests emailed to support@amababy.care are actioned within 30 calendar days. You also retain the statutory right to lodge a formal complaint with the Nigeria Data Protection Commission (NDPC), your EU Lead Supervisory Authority, the UK Information Commissioner's Office (ICO), or your local regulator.",
      },
      {
        id: 'compliance-2',
        tag: 'Compliance Tab — Deletion',
        heading: '3. Self-Service Erasure & Account Deletion',
        body: "Parents maintain direct, self-service deletion controls. Inside Settings, you can permanently wipe locally cached logs, clear encrypted backups, or email support@amababy.care for complete server and Care Village erasure confirmation within 30 days.",
      },
      {
        id: 'compliance-3',
        tag: 'Compliance Tab — Portability',
        heading: '4. Portable JSON & Clinical Checkup Exports',
        body: "In alignment with GDPR Art. 20 and NDPA portability standards, Ama provides direct tools inside Settings to export your complete feeding, sleep, diaper, and growth history as structured JSON or clean printable summaries so you can share accurate timelines with licensed pediatricians or community nurses in person.",
      },
    ],
    footerNotice: '',
  },
};

export interface ResolvedCmsPage {
  pageId: CmsPageId;
  badge: string;
  heroTitle: string;
  heroSubtitle: string;
  primaryCtaText: string;
  footerNotice: string;
  sections: CmsPageSection[];
  sectionMap: Record<string, CmsPageSection>;
  extraSections: CmsPageSection[];
}

export function resolveCmsPage(pageId: CmsPageId, override?: CmsPageOverride): ResolvedCmsPage {
  const seed = DEFAULT_CMS_PAGE_SEEDS[pageId];
  const seedIds = new Set(seed.sections.map((s) => s.id).filter(Boolean) as string[]);
  const overrideSections = override?.sections || [];

  const overrideById = new Map<string, CmsPageSection>();
  const extraSections: CmsPageSection[] = [];

  for (const sec of overrideSections) {
    if (sec.id && seedIds.has(sec.id)) {
      overrideById.set(sec.id, sec);
    } else {
      extraSections.push(sec);
    }
  }

  const mergedSeedSections = seed.sections.map((seedSec) => {
    const matched = seedSec.id ? overrideById.get(seedSec.id) : undefined;
    return matched
      ? {
          id: seedSec.id,
          tag: matched.tag !== undefined ? matched.tag : seedSec.tag,
          heading: matched.heading,
          body: matched.body,
        }
      : { ...seedSec };
  });

  const sections = [...mergedSeedSections, ...extraSections];
  const sectionMap: Record<string, CmsPageSection> = {};
  for (const sec of mergedSeedSections) {
    if (sec.id) sectionMap[sec.id] = sec;
  }

  return {
    pageId,
    badge: override?.badge || seed.badge,
    heroTitle: override?.heroTitle || seed.heroTitle,
    heroSubtitle: override?.heroSubtitle || seed.heroSubtitle,
    primaryCtaText: override?.primaryCtaText || seed.primaryCtaText,
    footerNotice: override?.footerNotice !== undefined ? override.footerNotice : seed.footerNotice,
    sections,
    sectionMap,
    extraSections,
  };
}

export function getCmsSection(resolved: ResolvedCmsPage, id: string): CmsPageSection {
  return resolved.sectionMap[id] || { id, tag: '', heading: '', body: '' };
}

export function parseCmsParagraphs(text: string): string[] {
  return String(text || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function parseCmsLines(text: string): string[] {
  return String(text || '')
    .split('\n')
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);
}

export interface ParsedUserGuideBody {
  summary: string;
  steps: string[];
  tips: string[];
  faqs: { question: string; answer: string }[];
}

export function parseUserGuideSectionBody(body: string): ParsedUserGuideBody {
  const lines = String(body || '').split('\n');
  let mode: 'SUMMARY' | 'STEPS' | 'TIPS' | 'FAQS' = 'SUMMARY';
  const summaryParts: string[] = [];
  const steps: string[] = [];
  const tips: string[] = [];
  const faqs: { question: string; answer: string }[] = [];
  let pendingQuestion = '';

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const upper = trimmed.toUpperCase();
    if (upper === 'SUMMARY' || upper === 'SUMMARY:') {
      mode = 'SUMMARY';
      continue;
    }
    if (upper === 'STEPS' || upper === 'STEPS:') {
      mode = 'STEPS';
      continue;
    }
    if (upper === 'TIPS' || upper === 'TIPS:') {
      mode = 'TIPS';
      continue;
    }
    if (upper === 'FAQS' || upper === 'FAQS:') {
      mode = 'FAQS';
      continue;
    }

    const cleanBullet = trimmed.replace(/^[-•*]\s*/, '').trim();
    if (mode === 'SUMMARY') {
      summaryParts.push(trimmed);
    } else if (mode === 'STEPS') {
      steps.push(cleanBullet);
    } else if (mode === 'TIPS') {
      tips.push(cleanBullet);
    } else if (mode === 'FAQS') {
      if (/^Q:\s*/i.test(cleanBullet)) {
        pendingQuestion = cleanBullet.replace(/^Q:\s*/i, '').trim();
      } else if (/^A:\s*/i.test(cleanBullet)) {
        const answer = cleanBullet.replace(/^A:\s*/i, '').trim();
        if (pendingQuestion || answer) {
          faqs.push({ question: pendingQuestion || 'Question', answer });
          pendingQuestion = '';
        }
      } else if (faqs.length > 0) {
        faqs[faqs.length - 1].answer = `${faqs[faqs.length - 1].answer} ${cleanBullet}`.trim();
      }
    }
  }

  return {
    summary: summaryParts.join('\n\n'),
    steps,
    tips,
    faqs,
  };
}

function mapCategory(raw: string): BlogArticle['category'] {
  const allowed: BlogArticle['category'][] = ['Sleep', 'Nutrition', 'Development', 'Health & Safety', 'Parenting'];
  const match = allowed.find((c) => c.toLowerCase() === raw.trim().toLowerCase());
  return match || 'Parenting';
}

export function cmsArticleToBlogArticle(record: CmsArticleRecord): BlogArticle {
  const sourcesBlock =
    record.sources.length > 0
      ? `\n\n### Editorial References\n\n${record.sources.map((src) => `- ${src}`).join('\n')}`
      : '';

  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    seoTitle: record.title,
    metaDescription: record.excerpt || record.subtitle,
    category: mapCategory(record.category),
    readTime: record.readTime || '5 min read',
    publishedDate: record.publishedDate || record.updatedAt.slice(0, 10),
    updatedDate: record.updatedAt.slice(0, 10),
    excerpt: record.excerpt || record.subtitle,
    tags: [record.category, 'Ama Baby Editorial'],
    keyTakeaways:
      record.keyTakeaways.length > 0
        ? record.keyTakeaways
        : ['Written by Ama Baby editorial team for practical everyday parenting.'],
    content: `${record.content.join('\n\n')}${sourcesBlock}`,
    faq: [],
    relatedSlugs: [],
  };
}

export function blogArticleToCmsRecord(art: BlogArticle): CmsArticleRecord {
  return {
    id: art.id,
    slug: art.slug,
    title: art.title,
    subtitle: art.excerpt,
    category: art.category,
    readTime: art.readTime,
    publishedDate: art.publishedDate,
    authorName: 'Ama Baby Editorial',
    excerpt: art.excerpt,
    keyTakeaways: art.keyTakeaways || [],
    content: art.content ? art.content.split(/\n{2,}/) : [],
    sources: [],
    status: 'published',
    updatedAt: new Date().toISOString(),
    updatedBy: 'super-admin',
  };
}

export function mergeBlogArticles(
  baseArticles: BlogArticle[] = BLOG_ARTICLES,
  cmsArticles: CmsArticleRecord[] = []
): BlogArticle[] {
  const publishedCms = cmsArticles.filter((a) => a.status === 'published').map(cmsArticleToBlogArticle);
  const overrideBySlug = new Map<string, BlogArticle>();
  const overrideById = new Map<string, BlogArticle>();
  for (const item of publishedCms) {
    overrideBySlug.set(item.slug, item);
    overrideById.set(item.id, item);
  }

  const remainingBase = baseArticles.filter(
    (base) => !overrideBySlug.has(base.slug) && !overrideById.has(base.id)
  );
  return [...publishedCms, ...remainingBase];
}
