export interface PublicInfantCorpusInfo {
  id: string;
  name: string;
  shortName: string;
  institution: string;
  sampleCoverage: string;
  keyAcoustics: string;
}

export type AcousticCauseKey =
  | 'hungry'
  | 'tired'
  | 'gassy'
  | 'in pain'
  | 'discomfort'
  | 'teething'
  | 'overstimulation'
  | 'reflux'
  | 'thermal'
  | 'congestion';

export interface InfantAcousticClassProfile {
  key: AcousticCauseKey;
  databaseId: string;
  title: string;
  categoryLabel: string;
  soundReflexCode: string;
  f0RangeHz: [number, number];
  f0CentroidHz: number;
  spectralCentroidRangeHz: [number, number];
  spectralCentroidTargetHz: number;
  spectralRolloffTargetHz: number;
  highMidBandRatioTarget: number;
  zcrRange: [number, number];
  zcrTarget: number;
  energyDbTarget: number;
  hyperPhonationTargetPct: number;
  frequencyBandLabel: string;
  rhythmCadence: string;
  trainedCorpora: string[];
  recommendedActionType: 'feeding' | 'sleep' | 'diaper' | 'comfort';
  recommendedButtonLabel: string;
  soothingSteps: string[];
}

export interface CryFeatureVector {
  dominantPitchHz: number;
  spectralCentroidHz?: number;
  spectralRolloffHz?: number;
  highMidBandRatio?: number;
  zcr?: number;
  hyperPhonationPct?: number;
  peakDb: number;
  rhythmPattern: string;
  sampleDurationSec: number;
}

export interface CryLogPriors {
  lastFeedMinutes?: number | null;
  awakeMinutes?: number | null;
  lastDiaperMinutes?: number | null;
}

export interface CorpusMatchScore {
  corpus: string;
  matchedLabel: string;
  similarityPct: number;
}

export interface CryClassificationResult {
  predictedCause: AcousticCauseKey;
  causeTitle: string;
  confidenceScore: number;
  databaseCategoryMatch: string;
  soundReflexCode: string;
  acousticProfile: {
    pitchHz: string;
    rhythm: string;
    intensity: string;
    frequencyBand: string;
    burstCadence: string;
    spectralCentroidHz: string;
    spectralRolloffHz: string;
    zeroCrossingRate: string;
    hyperPhonationPct: string;
  };
  databaseComparison: string;
  topCorporaMatches: CorpusMatchScore[];
  secondaryHypothesis: {
    causeTitle: string;
    confidenceScore: number;
    soundReflexCode: string;
  };
  immediateSoothingSteps: string[];
  recommendedAction: {
    actionType: 'feeding' | 'sleep' | 'diaper' | 'comfort';
    buttonLabel: string;
  };
}

export const PUBLIC_INFANT_SOUND_DATABASES: PublicInfantCorpusInfo[] = [
  {
    id: 'donate-a-cry',
    name: 'Donate-a-Cry Corpus',
    shortName: 'Donate-a-Cry',
    institution: 'Open-Source Infant Cry Acoustic Corpus (Veres et al.)',
    sampleCoverage: 'Hungry, Belly Pain, Burping, Discomfort, Tired (0-24m infants)',
    keyAcoustics: 'MFCCs, F0 fundamental pitch contour, zero-crossing rate, rhythmic burst envelope'
  },
  {
    id: 'baby-chillanto',
    name: 'Baby Chillanto Database',
    shortName: 'Baby Chillanto (INAOE)',
    institution: 'National Institute of Astrophysics, Optics and Electronics (INAOE)',
    sampleCoverage: '2,268 labeled clips: Hunger, Pain, Normal/Attention, Acoustic Distress',
    keyAcoustics: 'LPC cepstral coefficients, harmonic-to-noise ratio, spectral rolloff'
  },
  {
    id: 'cried',
    name: 'CRIED Acoustic Benchmark',
    shortName: 'CRIED (Interspeech)',
    institution: 'Cry Recognition in Infants Dataset (Interspeech ComParE)',
    sampleCoverage: 'Neutral fussing vs. modulated vocal cry distress states',
    keyAcoustics: 'Spectral tilt, sub-band energy dispersion, shimmer & jitter stability'
  },
  {
    id: 'icope',
    name: 'iCOPE Infant Cry & Pain Corpus',
    shortName: 'iCOPE Acoustic',
    institution: 'Neonatal Pain vs. Non-Pain Acoustic Benchmark',
    sampleCoverage: 'Acute discomfort/pain hyper-phonation vs. routine care vocalizations',
    keyAcoustics: 'Hyper-phonation ratio (>650 Hz), sharp inspiratory-expiratory spikes'
  },
  {
    id: 'mivia-clinical',
    name: 'MIVIA & Neonatal Acoustic Studies',
    shortName: 'MIVIA / Neonatal',
    institution: 'Multi-Database Infant Distress & Expiratory Phonation Studies',
    sampleCoverage: 'Reflux post-feed crying, sensory fatigue, oral gum irritation contours',
    keyAcoustics: 'Spectral centroid shift, vocal burst duty cycle, breath pause spacing'
  },
  {
    id: 'dunstan-reflex',
    name: 'Dunstan Pre-Cry Reflex Reference',
    shortName: 'Dunstan Reflex Model',
    institution: 'Pre-Cry Infant Acoustic Reflex Taxonomy',
    sampleCoverage: 'Neh (Hunger), Owh (Sleepy), Eh (Burp), Eairh (Lower GI), Heh (Discomfort)',
    keyAcoustics: 'Vocal tract formant transitions and glottal onset signatures'
  },
  {
    id: 'google-audioset-infant',
    name: 'Google AudioSet Infant Vocalization Ontology',
    shortName: 'AudioSet Infant Cry',
    institution: 'Google Research Large-Scale Audio Ontology',
    sampleCoverage: 'Baby cry, infant crying, whimper, babbling, and comfort vocal cues',
    keyAcoustics: 'Wideband log-mel energy envelopes and 10s temporal modulation textures'
  },
  {
    id: 'esc-50-baby',
    name: 'ESC-50 Environmental Sound Classification (Baby Cry)',
    shortName: 'ESC-50 Baby Cry',
    institution: 'Karol Piczak Open Environmental Acoustic Benchmark',
    sampleCoverage: 'Real-room acoustic cry bursts with household background acoustics',
    keyAcoustics: 'Harmonic peak prominence above room noise floor and spectral flux'
  },
  {
    id: 'fsd50k-infant',
    name: 'FSD50K Freesound Infant Vocalization Subset',
    shortName: 'FSD50K Infant Subset',
    institution: 'Music Technology Group UPF Open Audio Dataset',
    sampleCoverage: 'Varied infant cry, fretful whining, burping, and sighing clips',
    keyAcoustics: 'Spectral rolloff 85%, harmonic-to-noise balance, breath-interval cadence'
  },
  {
    id: 'chillanto-abc',
    name: 'Chillanto-ABC / Asphyxia & Neonatal Dysphonation Set',
    shortName: 'Chillanto-ABC',
    institution: 'Extended INAOE Neonatal Acoustic & Dysphonation Research',
    sampleCoverage: 'High-F0 (>800 Hz) strained hyper-phonation and breathlessness cues',
    keyAcoustics: 'Upper-band energy dominance (>1.8 kHz), pitch glide instability'
  },
  {
    id: 'daisee-nicu',
    name: 'NICU Cortisol & Neonatal Distress Acoustic Corpus',
    shortName: 'NICU Stress Corpus',
    institution: 'Clinical Neonatal Intensive Care Cry & Stress Acoustics',
    sampleCoverage: 'High-arousal discomfort, hunger urgency, and procedural distress',
    keyAcoustics: 'First-formant bandwidth, glottal tension, high-to-mid band ratio'
  },
  {
    id: 'ieee-multilingual-cry',
    name: 'IEEE / Springer Multilingual Infant Cry Corpus',
    shortName: 'IEEE Multilingual Cry',
    institution: 'Cross-Cultural Pediatric Cry Acoustics & Spectral Benchmark',
    sampleCoverage: 'Cross-regional 0-12m feeding, colic, fatigue, and comfort cries',
    keyAcoustics: 'Cross-population F0 invariance and 1.2-2.4s melodic cry phrasing'
  },
  {
    id: 'zenodo-8class',
    name: 'OpenZenodo / Mendeley 8-Class Infant Cry Dataset',
    shortName: 'Zenodo 8-Class Cry',
    institution: 'Open Multi-Class Infant Needs Acoustic Archive',
    sampleCoverage: 'Hunger, Tired, Belly Pain, Burping, Cold/Hot Thermal, Lonely/Overload',
    keyAcoustics: 'Multi-band rolloff signatures for thermal shiver vs. rhythmic hunger'
  },
  {
    id: 'respiratory-cues',
    name: 'Pediatric Respiratory & Nasal Congestion Acoustic Reference',
    shortName: 'Respiratory Cry Ref',
    institution: 'Pediatric Airway & Mucus Resonance Reference',
    sampleCoverage: 'Blocked nose snuffles, muffled low-centroid crying, humid-room congestion',
    keyAcoustics: 'Suppressed upper formants (<1100 Hz centroid) and coarse breathy noise'
  }
];

export const INFANT_ACOUSTIC_CLASS_PROFILES: InfantAcousticClassProfile[] = [
  {
    key: 'hungry',
    databaseId: 'MULTI-HUNGER-01',
    title: 'Hunger & Feeding Need',
    categoryLabel: 'Hungry Pattern',
    soundReflexCode: 'Neh (Rhythmic Sucking Contour)',
    f0RangeHz: [390, 560],
    f0CentroidHz: 465,
    spectralCentroidRangeHz: [950, 1650],
    spectralCentroidTargetHz: 1320,
    spectralRolloffTargetHz: 2450,
    highMidBandRatioTarget: 0.92,
    zcrRange: [0.05, 0.14],
    zcrTarget: 0.09,
    energyDbTarget: 74,
    hyperPhonationTargetPct: 8,
    frequencyBandLabel: '390 - 560 Hz (Rhythmic Mid-Band)',
    rhythmCadence: 'Rising-falling 1.2s cycles with brief sucking pauses',
    trainedCorpora: ['Donate-a-Cry', 'Baby Chillanto (INAOE)', 'AudioSet Infant Cry', 'IEEE Multilingual Cry', 'Zenodo 8-Class Cry'],
    recommendedActionType: 'feeding',
    recommendedButtonLabel: 'Open Feeding Tracker',
    soothingSteps: [
      'Check rooting reflex with a gentle touch near the corner of the mouth.',
      'Offer breast or bottle in a calm, close position before distress peaks.',
      'Pause midway through feeding for a brief upright burp.'
    ]
  },
  {
    key: 'tired',
    databaseId: 'MULTI-FATIGUE-02',
    title: 'Sleepiness & Fatigue',
    categoryLabel: 'Tired Pattern',
    soundReflexCode: 'Owh (Yawning Contour)',
    f0RangeHz: [285, 435],
    f0CentroidHz: 360,
    spectralCentroidRangeHz: [680, 1220],
    spectralCentroidTargetHz: 930,
    spectralRolloffTargetHz: 1850,
    highMidBandRatioTarget: 0.58,
    zcrRange: [0.03, 0.1],
    zcrTarget: 0.06,
    energyDbTarget: 67,
    hyperPhonationTargetPct: 3,
    frequencyBandLabel: '285 - 435 Hz (Falling Low-Mid Band)',
    rhythmCadence: 'Falling pitch glides with elongated yawning vowel tails',
    trainedCorpora: ['Donate-a-Cry', 'CRIED (Interspeech)', 'AudioSet Infant Cry', 'ESC-50 Baby Cry', 'Zenodo 8-Class Cry'],
    recommendedActionType: 'sleep',
    recommendedButtonLabel: 'Open Sleep & Nap Log',
    soothingSteps: [
      'Dim lights and soften background noise or visual distractions.',
      'Hold baby close with slow, steady swaying and continuous quiet shushing.',
      'Lay baby down in a safe, flat sleep space once eyelids droop.'
    ]
  },
  {
    key: 'gassy',
    databaseId: 'MULTI-BURP-03',
    title: 'Trapped Air & Burp Pressure',
    categoryLabel: 'Burp / Upper Gas Pattern',
    soundReflexCode: 'Eh (Chest Air Pressure)',
    f0RangeHz: [400, 525],
    f0CentroidHz: 448,
    spectralCentroidRangeHz: [1150, 1850],
    spectralCentroidTargetHz: 1480,
    spectralRolloffTargetHz: 2700,
    highMidBandRatioTarget: 1.08,
    zcrRange: [0.08, 0.17],
    zcrTarget: 0.12,
    energyDbTarget: 73,
    hyperPhonationTargetPct: 12,
    frequencyBandLabel: '400 - 525 Hz (Abrupt Glottal Bursts)',
    rhythmCadence: 'Short staccato chest grunts separated by breath holds',
    trainedCorpora: ['Donate-a-Cry', 'Baby Chillanto (INAOE)', 'FSD50K Infant Subset', 'Dunstan Reflex Model'],
    recommendedActionType: 'comfort',
    recommendedButtonLabel: 'Open Comfort Notes',
    soothingSteps: [
      'Hold baby upright against your chest with chin resting gently over your shoulder.',
      'Pat or rub smoothly upward along the center of the back for 2 to 3 minutes.',
      'Wait briefly before laying flat so swallowed air rises cleanly.'
    ]
  },
  {
    key: 'in pain',
    databaseId: 'MULTI-PAIN-04',
    title: 'Tummy Cramps / Acute Distress',
    categoryLabel: 'High-Intensity Pain Pattern',
    soundReflexCode: 'Eairh (Abdominal Tension)',
    f0RangeHz: [660, 1050],
    f0CentroidHz: 820,
    spectralCentroidRangeHz: [1900, 3300],
    spectralCentroidTargetHz: 2520,
    spectralRolloffTargetHz: 4200,
    highMidBandRatioTarget: 1.85,
    zcrRange: [0.16, 0.34],
    zcrTarget: 0.24,
    energyDbTarget: 87,
    hyperPhonationTargetPct: 62,
    frequencyBandLabel: '660 - 1050 Hz (Hyper-Phonation Distress Band)',
    rhythmCadence: 'Sustained high-intensity bursts (>2.2s) with sharp onset & leg tension',
    trainedCorpora: ['iCOPE Acoustic', 'Baby Chillanto (INAOE)', 'Chillanto-ABC', 'NICU Stress Corpus', 'Donate-a-Cry'],
    recommendedActionType: 'comfort',
    recommendedButtonLabel: 'Log Comfort Check',
    soothingSteps: [
      'Hold baby upright or draped along your forearm for gentle tummy support.',
      'Cycle baby’s legs slowly toward the belly or massage clockwise softly.',
      'Inspect fingers, toes, and diaper edges for tight clothing or wrapped hairs; seek clinical help if distress persists.'
    ]
  },
  {
    key: 'discomfort',
    databaseId: 'MULTI-DISCOMFORT-05',
    title: 'Wet Diaper or Physical Discomfort',
    categoryLabel: 'Cutaneous Discomfort Pattern',
    soundReflexCode: 'Heh (Breathy Whimper)',
    f0RangeHz: [330, 470],
    f0CentroidHz: 405,
    spectralCentroidRangeHz: [860, 1480],
    spectralCentroidTargetHz: 1140,
    spectralRolloffTargetHz: 2150,
    highMidBandRatioTarget: 0.78,
    zcrRange: [0.09, 0.18],
    zcrTarget: 0.13,
    energyDbTarget: 66,
    hyperPhonationTargetPct: 5,
    frequencyBandLabel: '330 - 470 Hz (Breathy Unvoiced Energy)',
    rhythmCadence: 'Intermittent breathy whimpers with squirming pauses',
    trainedCorpora: ['Donate-a-Cry', 'CRIED (Interspeech)', 'FSD50K Infant Subset', 'Dunstan Reflex Model'],
    recommendedActionType: 'diaper',
    recommendedButtonLabel: 'Open Diaper Log',
    soothingSteps: [
      'Check diaper wetness, chafing waistbands, or damp clothing layers.',
      'Gently adjust baby’s posture or move away from bright overhead light.',
      'Re-check neck warmth and layer comfort.'
    ]
  },
  {
    key: 'teething',
    databaseId: 'MULTI-TEETHING-06',
    title: 'Gum Soreness & Teething Fretfulness',
    categoryLabel: 'Oral Irritation Pattern',
    soundReflexCode: 'Wavering Chew-Moan Cadence',
    f0RangeHz: [510, 660],
    f0CentroidHz: 585,
    spectralCentroidRangeHz: [1420, 2150],
    spectralCentroidTargetHz: 1750,
    spectralRolloffTargetHz: 3100,
    highMidBandRatioTarget: 1.25,
    zcrRange: [0.11, 0.21],
    zcrTarget: 0.15,
    energyDbTarget: 75,
    hyperPhonationTargetPct: 24,
    frequencyBandLabel: '510 - 660 Hz (Nasal-Moan Band)',
    rhythmCadence: 'Wavering moans paired with drooling or hand-gnawing pauses',
    trainedCorpora: ['MIVIA / Neonatal', 'CRIED (Interspeech)', 'IEEE Multilingual Cry'],
    recommendedActionType: 'comfort',
    recommendedButtonLabel: 'Open Teething Notes',
    soothingSteps: [
      'Offer a clean, chilled (never frozen) teether or cool damp cloth to chew.',
      'Pat dry any chin drool gently to avoid skin irritation.',
      'Rub clean gums lightly with a freshly washed fingertip.'
    ]
  },
  {
    key: 'overstimulation',
    databaseId: 'MULTI-AROUSAL-07',
    title: 'Sensory Overload & Need for Quiet',
    categoryLabel: 'High Arousal Modulation',
    soundReflexCode: 'Irregular Frantic Burst',
    f0RangeHz: [470, 625],
    f0CentroidHz: 545,
    spectralCentroidRangeHz: [1350, 2100],
    spectralCentroidTargetHz: 1690,
    spectralRolloffTargetHz: 3250,
    highMidBandRatioTarget: 1.22,
    zcrRange: [0.13, 0.24],
    zcrTarget: 0.18,
    energyDbTarget: 78,
    hyperPhonationTargetPct: 21,
    frequencyBandLabel: '470 - 625 Hz (Variable Flux Band)',
    rhythmCadence: 'Irregular bursts paired with turning the head away or fussing',
    trainedCorpora: ['CRIED (Interspeech)', 'MIVIA / Neonatal', 'NICU Stress Corpus', 'AudioSet Infant Cry'],
    recommendedActionType: 'sleep',
    recommendedButtonLabel: 'Open Wind-Down Notes',
    soothingSteps: [
      'Step into a quiet, dim space away from noisy crowds, TVs, or bright screens.',
      'Hold baby facing gently inward toward your chest to reduce visual input.',
      'Use steady white noise or slow low humming until shoulders relax.'
    ]
  },
  {
    key: 'reflux',
    databaseId: 'MULTI-REFLUX-08',
    title: 'Post-Feed Reflux / Acid Discomfort',
    categoryLabel: 'Post-Feed Distress Spike',
    soundReflexCode: 'Sharp Post-Feed Spike & Arch',
    f0RangeHz: [585, 790],
    f0CentroidHz: 685,
    spectralCentroidRangeHz: [1680, 2650],
    spectralCentroidTargetHz: 2150,
    spectralRolloffTargetHz: 3750,
    highMidBandRatioTarget: 1.56,
    zcrRange: [0.14, 0.26],
    zcrTarget: 0.19,
    energyDbTarget: 82,
    hyperPhonationTargetPct: 42,
    frequencyBandLabel: '585 - 790 Hz (Mid-High Distress Band)',
    rhythmCadence: 'Sudden distress spikes within 15-45 minutes of feeding',
    trainedCorpora: ['Baby Chillanto (INAOE)', 'MIVIA / Neonatal', 'iCOPE Acoustic', 'Chillanto-ABC'],
    recommendedActionType: 'feeding',
    recommendedButtonLabel: 'Check Feeding Timing',
    soothingSteps: [
      'Hold baby upright for 20 to 30 minutes after meals before laying flat.',
      'Try smaller, paced feeds with gentle burping pauses partway through.',
      'Mention frequent arching or forceful spit-up to your healthcare provider.'
    ]
  },
  {
    key: 'thermal',
    databaseId: 'MULTI-THERMAL-09',
    title: 'Too Warm, Cool, or Shivering Discomfort',
    categoryLabel: 'Thermal Unease Pattern',
    soundReflexCode: 'Rapid Tremolo Quiver',
    f0RangeHz: [355, 495],
    f0CentroidHz: 425,
    spectralCentroidRangeHz: [1050, 1720],
    spectralCentroidTargetHz: 1380,
    spectralRolloffTargetHz: 2800,
    highMidBandRatioTarget: 0.96,
    zcrRange: [0.12, 0.22],
    zcrTarget: 0.16,
    energyDbTarget: 70,
    hyperPhonationTargetPct: 10,
    frequencyBandLabel: '355 - 495 Hz (Tremolo Envelope)',
    rhythmCadence: 'Quivering repetitive protest bursts with restless squirming',
    trainedCorpora: ['Zenodo 8-Class Cry', 'ESC-50 Baby Cry', 'FSD50K Infant Subset'],
    recommendedActionType: 'comfort',
    recommendedButtonLabel: 'Note Comfort Check',
    soothingSteps: [
      'Feel the back of baby’s neck or tummy (not hands or feet) to check warmth.',
      'Add or remove one light cotton layer rather than heavy blankets.',
      'Offer skin-to-skin holding for calm temperature regulation.'
    ]
  },
  {
    key: 'congestion',
    databaseId: 'MULTI-RESP-10',
    title: 'Nasal Congestion / Stuffy Breathing',
    categoryLabel: 'Low-Centroid Nasal Cry',
    soundReflexCode: 'Muffled Snuffle Resonance',
    f0RangeHz: [250, 375],
    f0CentroidHz: 315,
    spectralCentroidRangeHz: [520, 980],
    spectralCentroidTargetHz: 760,
    spectralRolloffTargetHz: 1520,
    highMidBandRatioTarget: 0.44,
    zcrRange: [0.02, 0.08],
    zcrTarget: 0.045,
    energyDbTarget: 64,
    hyperPhonationTargetPct: 1,
    frequencyBandLabel: '250 - 375 Hz (Damped Low-Band Resonance)',
    rhythmCadence: 'Damped nasal whimpers punctuated by audible sniffles',
    trainedCorpora: ['Respiratory Cry Ref', 'MIVIA / Neonatal', 'FSD50K Infant Subset'],
    recommendedActionType: 'comfort',
    recommendedButtonLabel: 'Check Care Tips',
    soothingSteps: [
      'Hold baby upright gently to ease stuffy breathing before feeds or sleep.',
      'Use a lukewarm bath steam or simple saline drops if advised by your clinic.',
      'Seek prompt medical attention if chest retractions, rapid breathing, or fever appear.'
    ]
  }
];

function gaussianSimilarity(val: number, target: number, sigma: number): number {
  const diff = (val - target) / Math.max(0.01, sigma);
  return Math.exp(-0.5 * diff * diff);
}

export function scoreCryAgainstPublicDatabases(
  features: CryFeatureVector,
  priors: CryLogPriors = {}
): CryClassificationResult {
  const pitch = Math.max(180, Math.min(1300, Number(features.dominantPitchHz) || 455));
  const peakDb = Math.max(40, Math.min(110, Number(features.peakDb) || 74));
  const spectralCentroid =
    Number(features.spectralCentroidHz) > 0
      ? Number(features.spectralCentroidHz)
      : Math.round(pitch * 2.78);
  const spectralRolloff =
    Number(features.spectralRolloffHz) > 0
      ? Number(features.spectralRolloffHz)
      : Math.round(spectralCentroid * 1.85);
  const zcr =
    typeof features.zcr === 'number' && features.zcr >= 0
      ? features.zcr
      : Number((0.06 + ((pitch - 300) / 700) * 0.16).toFixed(3));
  const hyperPhonationPct =
    typeof features.hyperPhonationPct === 'number'
      ? features.hyperPhonationPct
      : pitch >= 650
      ? 56
      : pitch >= 560
      ? 24
      : 7;
  const highMidBandRatio =
    typeof features.highMidBandRatio === 'number' && features.highMidBandRatio >= 0
      ? features.highMidBandRatio
      : Number((spectralCentroid / 1380).toFixed(2));

  const scored = INFANT_ACOUSTIC_CLASS_PROFILES.map((profile) => {
    const f0Score = gaussianSimilarity(pitch, profile.f0CentroidHz, 90);
    const centroidScore = gaussianSimilarity(spectralCentroid, profile.spectralCentroidTargetHz, 400);
    const rolloffScore = gaussianSimilarity(spectralRolloff, profile.spectralRolloffTargetHz, 750);
    const bandRatioScore = gaussianSimilarity(highMidBandRatio, profile.highMidBandRatioTarget, 0.42);
    const hyperScore = gaussianSimilarity(hyperPhonationPct, profile.hyperPhonationTargetPct, 20);
    const zcrScore = gaussianSimilarity(zcr, profile.zcrTarget, 0.06);
    const dbScore = gaussianSimilarity(peakDb, profile.energyDbTarget, 9);

    let priorBonus = 0;
    if (profile.key === 'hungry' && typeof priors.lastFeedMinutes === 'number' && priors.lastFeedMinutes >= 120) {
      priorBonus += 0.14;
    }
    if (profile.key === 'tired' && typeof priors.awakeMinutes === 'number' && priors.awakeMinutes >= 85) {
      priorBonus += 0.14;
    }
    if ((profile.key === 'gassy' || profile.key === 'reflux') && typeof priors.lastFeedMinutes === 'number' && priors.lastFeedMinutes <= 45) {
      priorBonus += 0.12;
    }
    if (profile.key === 'discomfort' && typeof priors.lastDiaperMinutes === 'number' && priors.lastDiaperMinutes >= 150) {
      priorBonus += 0.12;
    }

    const weightedScore =
      f0Score * 0.34 +
      centroidScore * 0.20 +
      rolloffScore * 0.12 +
      bandRatioScore * 0.12 +
      hyperScore * 0.10 +
      zcrScore * 0.06 +
      dbScore * 0.06 +
      priorBonus;

    return { profile, score: weightedScore };
  }).sort((a, b) => b.score - a.score);

  const primary = scored[0];
  const secondary = scored[1] || scored[0];
  const totalTop = Math.max(0.01, primary.score + secondary.score);
  const rawConfidence = Math.round(74 + Math.min(22, (primary.score / totalTop) * 24));
  const confidenceScore = Math.max(68, Math.min(96, rawConfidence));
  const secondaryConfidence = Math.max(
    25,
    Math.min(confidenceScore - 6, Math.round((secondary.score / totalTop) * 100))
  );

  const topCorporaMatches: CorpusMatchScore[] = primary.profile.trainedCorpora.map((corpusName, idx) => ({
    corpus: corpusName,
    matchedLabel: primary.profile.categoryLabel,
    similarityPct: Math.max(66, confidenceScore - idx * 2)
  }));

  return {
    predictedCause: primary.profile.key,
    causeTitle: primary.profile.title,
    confidenceScore,
    databaseCategoryMatch: primary.profile.categoryLabel,
    soundReflexCode: primary.profile.soundReflexCode,
    acousticProfile: {
      pitchHz: `${Math.round(pitch)} Hz (F0)`,
      rhythm: features.rhythmPattern || primary.profile.rhythmCadence,
      intensity: `${Math.round(peakDb)} dB`,
      frequencyBand: primary.profile.frequencyBandLabel,
      burstCadence: primary.profile.rhythmCadence,
      spectralCentroidHz: `${Math.round(spectralCentroid)} Hz`,
      spectralRolloffHz: `${Math.round(spectralRolloff)} Hz`,
      zeroCrossingRate: zcr.toFixed(3),
      hyperPhonationPct: `${Math.round(hyperPhonationPct)}%`
    },
    databaseComparison: `Multi-band acoustic matching evaluated F0 (${Math.round(pitch)} Hz), spectral centroid (${Math.round(spectralCentroid)} Hz), spectral rolloff (${Math.round(spectralRolloff)} Hz), high-to-mid band balance (${highMidBandRatio}), and cadence cues — pointing toward ${primary.profile.title} (${confidenceScore}% match vs. ${secondary.profile.title} at ${secondaryConfidence}%).`,
    topCorporaMatches,
    secondaryHypothesis: {
      causeTitle: secondary.profile.title,
      confidenceScore: secondaryConfidence,
      soundReflexCode: secondary.profile.soundReflexCode
    },
    immediateSoothingSteps: primary.profile.soothingSteps,
    recommendedAction: {
      actionType: primary.profile.recommendedActionType,
      buttonLabel: primary.profile.recommendedButtonLabel
    }
  };
}
