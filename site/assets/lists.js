/* Reference lists used by therapist profiles and directory filters.
   Edit these in one place — every dropdown on the site reads from here. */

// Specialties a therapist can pick, alphabetized. The dashboard also takes up to
// three written in, which are saved alongside these but never offered as a filter.
export const SPECIALTIES = [
  'Addiction','ADHD','Adoption','Alcohol Use','Anger Management','Antisocial Personality',
  'Anxiety','Autism','Behavioral Issues','Bipolar Disorder','Bisexual','Blended Families',
  'Body Image','Borderline Personality (BPD)','Burnout','Cancer','Career Counseling',
  'Caregivers','Child','Chronic Illness','Chronic Impulsivity','Chronic Pain','Chronic Relapse',
  'Codependency','Coping Skills','Dementia','Depression','Developmental Disorders',
  'Dissociative Disorders (DID)','Divorce','Domestic Abuse','Domestic Violence','Drug Abuse',
  'Dual Diagnosis','Eating Disorders','Education and Learning Disabilities',
  'Emotional Disturbance','Emotional Regulation','Family Conflict','First Responders',
  'Gambling','Gay','Geriatric and Seniors','Grief','Hoarding','Impulse Control Disorders',
  'Infertility','Infidelity','Intellectual Disability','Internet Addiction','Lesbian','LGBTQ+',
  'Life Transitions','Marital and Premarital','Medical Detox',
  'Medication Management',"Men's Issues",'Menopause','Mood Disorders','Narcissistic Abuse',
  'Narcissistic Personality (NPD)','Neurodivergence','Obesity','Obsessive-Compulsive (OCD)',
  'Oppositional Defiance (ODD)','Panic Attacks','Parenting','Peer Relationships',
  'Personality Disorders','Phobias','Polyamory & ENM','Pregnancy, Prenatal, Postpartum',
  'Premenstrual Dysphoric Disorder (PMDD)','Psychosis','PTSD/C-PTSD and Trauma','Racial Identity','Relationship Issues',
  'School Issues','Self Esteem','Self-Harming','Sex Therapy','Sex-Positive & Kink Friendly',
  'Sexual Abuse','Sexual Addiction','Sleep or Insomnia','Social Anxiety','Spirituality',
  'Sports Performance','Stress','Substance Use','Suicidal Ideation','Teen Violence',
  'Testing and Evaluation','Thinking Disorders','Transgender',
  'Traumatic Brain Injury (TBI)','Veterans','Video Game Addiction','Weight Loss',
  "Women's Issues",'Workplace Issues',
];

// Treatment modalities, alphabetized. The dashboard also takes up to three
// written in, saved alongside these.
export const MODALITIES = [
  'Acceptance and Commitment (ACT)','Adlerian','AEDP','Applied Behavioral Analysis (ABA)',
  'Art Therapy','Attachment-based','Biofeedback','Brainspotting','Christian Counseling',
  'Clinical Supervision and Licensed Supervisors','Coaching','Cognitive Behavioral (CBT)',
  'Cognitive Processing (CPT)','Compassion Focused','Culturally Sensitive',
  'Dance Movement Therapy','Dialectical Behavior (DBT)','Eclectic','EMDR','Emotionally Focused',
  'Energy Psychology','Existential','Experiential Therapy','Exposure Response Prevention (ERP)',
  'Expressive Arts','Family / Marital','Family Systems','Feminist','Forensic Psychology',
  'Gestalt','Gottman Method','Humanistic','Hypnotherapy','Imago','Integrative',
  'Internal Family Systems (IFS)','Interpersonal','Intervention','Jungian','Ketamine-Assisted',
  'Mindfulness-Based (MBCT)','Motivational Interviewing','Multicultural','Music Therapy',
  'Narrative','Neuro-Linguistic (NLP)','Neurofeedback','Parent-Child Interaction (PCIT)',
  'Person-Centered','Play Therapy','Positive Psychology','Prolonged Exposure Therapy',
  'Psychoanalytic','Psychobiological Approach Couple Therapy','Psychodynamic',
  'Psychological Testing and Evaluation','Rational Emotive Behavior (REBT)','Reality Therapy',
  'Relational','Sandplay','Schema Therapy','Solution Focused Brief (SFBT)','Somatic',
  'Strength-Based','Structural Family Therapy','The Cortina Method (TCM)','Transpersonal',
  'Trauma Focused',
];

// Insurance plans a therapist can be in-network with. Shown on the listing and
// offered as the directory's insurance filter, so keep the names exactly as a
// visitor would look for them.
export const INSURANCES = [
  'AARP','Aetna','Aetna EAP','Aetna Medicare','Aetna Student Health','All Savers',
  'Allegiance','Ambetter',"America's Choice Provider Network (ACPN)",'AmeriHealth','Anthem',
  'Anthem EAP','Anthem Medicare','Beech Street','BHS | Behavioral Health Systems','Blue Cross',
  'Blue Shield',
  'BlueCross and BlueShield','Carebridge EAP','Carelon Behavioral Health',
  'Carelon Health IPA of California (CHIPA)','CenCal','Centene','Centivo',
  "Children's Health Insurance Program (CHIP)",'Cigna and Evernorth','Cigna EAP','Cigna Medicare',
  'Claremont EAP','Commonwealth Care Alliance','ComPsych','Concern','Coventry','CuraLinc Healthcare',
  'Curative','Dayforce','Evernorth EAP','First Health','Golden Rule',
  'Government Employees Health Association (GEHA)','Health Net','HMC Healthworks','Holman Group',
  'Humana','Humana Dual Medicare and Medicaid','Humana Medicare','Imperial Health Plan',
  'Independence Administrators','Inland Empire Health Plan','Kaiser (Out-of-Network)',
  'L.A. Care Health Plan','Lyra Health','Magellan','MagnaCare','Managed Health Network (MHN)',
  'Medi-Cal','Medicaid','Medicare','MediNcrease Health Plans (MHP)','Meritain Health',
  'MHNet Behavioral Health','Military OneSource','Modern Health','Molina Healthcare','MultiPlan',
  'MultiPlan Private Healthcare Systems (PHCS)','Mutual of Omaha','New Directions | Lucet',
  'Nippon Life Benefits','Northwell Direct','Optum','Oscar Health','Oxford','Partners Direct Health',
  'Providence','Provider Network of America (PNOA)','Quest Behavioral Health','Reliant','Sagamore',
  'Sana Benefits','Scripps Health Plan','Sharp Health Plan','Sierra Health | SHL','Surest','Sutter',
  'TELUS Health','TRICARE','TriWest','Trustmark Benefits','Ulliance','United Medical Resources (UMR)',
  'UnitedHealthcare / Optum EAP','UnitedHealthcare / Optum Medicaid','UnitedHealthcare / Optum Medicare',
  'UnitedHealthcare Student Resources','UnitedHealthcare UHC | UBH','Uprise Health',
  'Velocity National Provider Network (VNPN)','WellCare','Wellfleet','Wellpoint | Amerigroup',
  'Workplace Options','Zelis Healthcare',
  // Not insurers, but picked and filtered the same way.
  'Self-pay only','Sliding scale available',
];

// Payment methods a therapist uses in their practice and advertises on their listing.
export const PAYMENT_METHODS = [
  'ACH bank transfer','American Express','Apple Cash','Cash','Check','Discover',
  'Health Savings Account','Mastercard','PayPal','Venmo','Visa','Wire','Zelle',
];

// The Ages seen chips. The specific ages a therapist sees go in the two
// optional age-range boxes under them (age_range_1 and age_range_2).
export const AGE_RANGES = ['Children','Teens','Young adults','Adults','Senior adults'];

export const PARTICIPANTS = ['Individuals','Couples','Families','Groups','Children','Teens'];

// Languages a therapist offers sessions in, alphabetized: the owner's reference
// list plus English, Haitian Creole and Tagalog from the earlier list. Also the
// directory's Language filter, so keep the names as a visitor would look for them.
export const LANGUAGES = [
  'American Sign Language (ASL)','Arabic','Armenian','Bosnian','Cantonese','Creole','Croatian',
  'Dutch','English','Farsi','Filipino','French','German','Greek','Gujarati','Haitian Creole',
  'Hebrew','Hindi','Hungarian','Italian','Japanese','Korean','Mandarin','Polish','Portuguese',
  'Punjabi','Romanian','Russian','Serbian','Sinhalese','Spanish','Tagalog','Turkish','Ukrainian',
  'Urdu','Vietnamese','Yiddish',
];

// The license types a therapist picks from on the practice dashboard. A
// psychiatrist picks from PSYCHIATRIST_LICENSES below instead.
export const CREDENTIALS = [
  'LPC','LPCC','LMHC','LCPC','LMFT','LCSW','LICSW','LCSW-C','PsyD','PhD','EdD',
  'PMHNP','LPAT','LCAT','LADC','Other',
];

/* Who a listing belongs to (therapist_profiles.provider_type): a therapist
   (talk therapy) or a psychiatrist (a medical doctor who can prescribe
   medication). The database accepts only these keys, and a member's Match Mode
   answer (profiles.match_provider in match.js) names one of them or both. */
export const PROVIDER_TYPES = [
  ['therapist',    'Therapist',    'Talk therapy: counselors, social workers, marriage and family therapists, psychologists.'],
  ['psychiatrist', 'Psychiatrist', 'A medical doctor (MD or DO) who can prescribe medication.'],
];
export const providerLabel = (k) => PROVIDER_TYPES.find(([key]) => key === k)?.[1] || 'Therapist';

/* The degrees a psychiatrist holds; the one chosen is shown after the name on
   the listing, like "Maria Delgado, MD". */
export const PSYCHIATRIST_DEGREES = ['MD', 'DO'];

/* Each state's psychiatrist license. A psychiatrist is licensed to practice
   medicine by the state medical board (MD), and in fourteen states a separate
   osteopathic board licenses DOs; everywhere else one board licenses both. The
   license type saved on a listing is built by psychiatristLicenseType() below,
   "MD · Physician's and Surgeon's License · California", and the Edge Function
   that verifies it (supabase/functions/_shared/license.ts) sends it to the
   state's `medical` board row (20261208180000_psychiatrists.sql). Keep the
   license names as the boards print them.
     md     what the board calls the license an MD holds
     do     what the board calls the license a DO holds (the same license when
            one board licenses both)
     board  the board that issues the MD license
     doBoard the separate osteopathic board, when there is one */
export const PSYCHIATRIST_LICENSES = {
  AL: { md: 'License to Practice Medicine', do: 'License to Practice Osteopathy', board: 'Alabama Board of Medical Examiners' },
  AK: { md: 'Physician License', do: 'Physician License', board: 'Alaska State Medical Board' },
  AZ: { md: 'Allopathic Physician License', do: 'Osteopathic Physician License', board: 'Arizona Medical Board', doBoard: 'Arizona Board of Osteopathic Examiners in Medicine and Surgery' },
  AR: { md: 'Physician License', do: 'Physician License', board: 'Arkansas State Medical Board' },
  CA: { md: "Physician's and Surgeon's License", do: "Osteopathic Physician's and Surgeon's License", board: 'Medical Board of California', doBoard: 'Osteopathic Medical Board of California' },
  CO: { md: 'Physician License', do: 'Physician License', board: 'Colorado Medical Board' },
  CT: { md: 'Physician/Surgeon License', do: 'Physician/Surgeon License', board: 'Connecticut Medical Examining Board' },
  DE: { md: 'Physician License', do: 'Physician License', board: 'Delaware Board of Medical Licensure and Discipline' },
  DC: { md: 'Medicine and Surgery License', do: 'Medicine and Surgery License', board: 'District of Columbia Board of Medicine' },
  FL: { md: 'Medical Doctor License', do: 'Osteopathic Physician License', board: 'Florida Board of Medicine', doBoard: 'Florida Board of Osteopathic Medicine' },
  GA: { md: 'Physician License', do: 'Physician License', board: 'Georgia Composite Medical Board' },
  HI: { md: 'Physician and Surgeon License', do: 'Osteopathic Physician and Surgeon License', board: 'Hawaii Medical Board' },
  ID: { md: 'Physician and Surgeon License', do: 'Physician and Surgeon License', board: 'Idaho Board of Medicine' },
  IL: { md: 'Physician and Surgeon License', do: 'Physician and Surgeon License', board: 'Illinois Department of Financial and Professional Regulation' },
  IN: { md: 'Physician License', do: 'Physician License', board: 'Indiana Medical Licensing Board' },
  IA: { md: 'Physician and Surgeon License', do: 'Physician and Surgeon License', board: 'Iowa Board of Medicine' },
  KS: { md: 'Physician License', do: 'Physician License', board: 'Kansas State Board of Healing Arts' },
  KY: { md: 'Physician License', do: 'Physician License', board: 'Kentucky Board of Medical Licensure' },
  LA: { md: 'Physician License', do: 'Physician License', board: 'Louisiana State Board of Medical Examiners' },
  ME: { md: 'Physician License', do: 'Osteopathic Physician License', board: 'Maine Board of Licensure in Medicine', doBoard: 'Maine Board of Osteopathic Licensure' },
  MD: { md: 'Physician License', do: 'Physician License', board: 'Maryland Board of Physicians' },
  MA: { md: 'Full License', do: 'Full License', board: 'Massachusetts Board of Registration in Medicine' },
  MI: { md: 'Medical Doctor License', do: 'Osteopathic Physician License', board: 'Michigan Board of Medicine', doBoard: 'Michigan Board of Osteopathic Medicine and Surgery' },
  MN: { md: 'Physician and Surgeon License', do: 'Physician and Surgeon License', board: 'Minnesota Board of Medical Practice' },
  MS: { md: 'Physician License', do: 'Physician License', board: 'Mississippi State Board of Medical Licensure' },
  MO: { md: 'Physician and Surgeon License', do: 'Physician and Surgeon License', board: 'Missouri State Board of Registration for the Healing Arts' },
  MT: { md: 'Physician License', do: 'Physician License', board: 'Montana Board of Medical Examiners' },
  NE: { md: 'Physician License', do: 'Physician License', board: 'Nebraska Board of Medicine and Surgery' },
  NV: { md: 'Physician License', do: 'Osteopathic Physician License', board: 'Nevada State Board of Medical Examiners', doBoard: 'Nevada State Board of Osteopathic Medicine' },
  NH: { md: 'Physician License', do: 'Physician License', board: 'New Hampshire Board of Medicine' },
  NJ: { md: 'Physician and Surgeon License', do: 'Physician and Surgeon License', board: 'New Jersey State Board of Medical Examiners' },
  NM: { md: 'Physician License', do: 'Osteopathic Physician License', board: 'New Mexico Medical Board', doBoard: 'New Mexico Board of Osteopathic Medicine' },
  NY: { md: 'Physician License', do: 'Physician License', board: 'New York State Education Department, Office of the Professions' },
  NC: { md: 'Physician License', do: 'Physician License', board: 'North Carolina Medical Board' },
  ND: { md: 'Physician License', do: 'Physician License', board: 'North Dakota Board of Medicine' },
  OH: { md: 'Physician License', do: 'Physician License', board: 'State Medical Board of Ohio' },
  OK: { md: 'Medical Doctor License', do: 'Osteopathic Physician License', board: 'Oklahoma State Board of Medical Licensure and Supervision', doBoard: 'Oklahoma State Board of Osteopathic Examiners' },
  OR: { md: 'Physician License', do: 'Physician License', board: 'Oregon Medical Board' },
  PA: { md: 'Medical Physician and Surgeon License', do: 'Osteopathic Physician and Surgeon License', board: 'Pennsylvania State Board of Medicine', doBoard: 'Pennsylvania State Board of Osteopathic Medicine' },
  RI: { md: 'Physician License', do: 'Physician License', board: 'Rhode Island Board of Medical Licensure and Discipline' },
  SC: { md: 'Physician License', do: 'Physician License', board: 'South Carolina Board of Medical Examiners' },
  SD: { md: 'Physician License', do: 'Physician License', board: 'South Dakota Board of Medical and Osteopathic Examiners' },
  TN: { md: 'Medical Doctor License', do: 'Osteopathic Physician License', board: 'Tennessee Board of Medical Examiners', doBoard: 'Tennessee Board of Osteopathic Examination' },
  TX: { md: 'Physician License', do: 'Physician License', board: 'Texas Medical Board' },
  UT: { md: 'Physician and Surgeon License', do: 'Osteopathic Physician and Surgeon License', board: 'Utah Physicians Licensing Board', doBoard: "Utah Osteopathic Physician and Surgeon's Licensing Board" },
  VT: { md: 'Physician License', do: 'Osteopathic Physician License', board: 'Vermont Board of Medical Practice', doBoard: 'Vermont Board of Osteopathic Physicians and Surgeons' },
  VA: { md: 'Physician License', do: 'Physician License', board: 'Virginia Board of Medicine' },
  WA: { md: 'Physician and Surgeon License', do: 'Osteopathic Physician and Surgeon License', board: 'Washington Medical Commission', doBoard: 'Washington Board of Osteopathic Medicine and Surgery' },
  WV: { md: 'Physician License', do: 'Osteopathic Physician License', board: 'West Virginia Board of Medicine', doBoard: 'West Virginia Board of Osteopathic Medicine' },
  WI: { md: 'Physician License', do: 'Physician License', board: 'Wisconsin Medical Examining Board' },
  WY: { md: 'Physician License', do: 'Physician License', board: 'Wyoming Board of Medicine' },
};

/* The license type saved for a psychiatrist: the degree, the state's name for
   the license, and the state, like "MD · Physician's and Surgeon's License ·
   California". Null for a state not on the list. */
export function psychiatristLicenseType(degree, state) {
  const row = PSYCHIATRIST_LICENSES[state];
  const name = STATES.find(([abbr]) => abbr === state)?.[1];
  if (!row || !name || !PSYCHIATRIST_DEGREES.includes(degree)) return null;
  return `${degree} · ${degree === 'DO' ? row.do : row.md} · ${name}`;
}

/* The board that issues it, for the help text under the drop-down. */
export const psychiatristBoard = (degree, state) => {
  const row = PSYCHIATRIST_LICENSES[state];
  return row ? (degree === 'DO' && row.doBoard) || row.board : '';
};

/* True for a license type a psychiatrist saved: "MD · …" or "DO · …", or the
   two entries the therapist list used to offer, "MD (Psychiatrist)" and
   "DO (Psychiatrist)". The same test as isMedicalLicense() in
   supabase/functions/_shared/license.ts. */
export const isPsychiatristLicense = (t) => /^(MD|DO)(\s·\s|\s\(Psychiatrist\))/.test(t || '');

export const STATES = [
  ['AL','Alabama'],['AK','Alaska'],['AZ','Arizona'],['AR','Arkansas'],['CA','California'],
  ['CO','Colorado'],['CT','Connecticut'],['DE','Delaware'],['DC','District of Columbia'],
  ['FL','Florida'],['GA','Georgia'],['HI','Hawaii'],['ID','Idaho'],['IL','Illinois'],
  ['IN','Indiana'],['IA','Iowa'],['KS','Kansas'],['KY','Kentucky'],['LA','Louisiana'],
  ['ME','Maine'],['MD','Maryland'],['MA','Massachusetts'],['MI','Michigan'],['MN','Minnesota'],
  ['MS','Mississippi'],['MO','Missouri'],['MT','Montana'],['NE','Nebraska'],['NV','Nevada'],
  ['NH','New Hampshire'],['NJ','New Jersey'],['NM','New Mexico'],['NY','New York'],
  ['NC','North Carolina'],['ND','North Dakota'],['OH','Ohio'],['OK','Oklahoma'],['OR','Oregon'],
  ['PA','Pennsylvania'],['RI','Rhode Island'],['SC','South Carolina'],['SD','South Dakota'],
  ['TN','Tennessee'],['TX','Texas'],['UT','Utah'],['VT','Vermont'],['VA','Virginia'],
  ['WA','Washington'],['WV','West Virginia'],['WI','Wisconsin'],['WY','Wyoming'],
];

/* What a member says they are working on, on the account page. The same
   specialties list therapists pick from and Match Mode offers (MATCH_TOPICS in
   match.js), so the chips a member sees there and the topics Match Mode asks for
   are one list. It shapes the daily content the member sees; therapists never
   see it. */
export const MEMBER_ISSUES = SPECIALTIES;
