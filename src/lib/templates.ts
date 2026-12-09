// Template catalog + strongly-typed customization config for FAROHAA gifts.
// The structured config is stored as JSON in gifts.config — no parallel storage.

export type EffectId = "confetti" | "hearts" | "stars";

export type TemplateId = "christmas" | "birthday" | "letter" | "memories" | "challenge" | "surprise";

export type TemplatePhoto = { id: string; url: string; caption?: string };
export type MemoryItem = { id: string; date: string; title: string; description: string; photo?: string };
export type QuizQuestion = { id: string; q: string; options: string[]; answer: number };

/** All template-specific optional data. The core personal message lives in gifts.message. */
export type GiftConfig = {
  // legacy / shared
  age?: number;
  photoUrl?: string;
  headline?: string;
  // Christmas Magic
  christmasMessage?: string;
  newYearWish?: string;
  // birthday
  photos?: TemplatePhoto[];
  greeting?: string;
  finalSurprise?: string;
  // letter
  letterTitle?: string;
  signature?: string;
  // memories
  memories?: MemoryItem[];
  closing?: string;
  // challenge
  questions?: QuizQuestion[];
  // gift box
  extraSurprise?: string;
};

export type GiftTemplate = {
  id: TemplateId;
  name: string;
  tagline: string;
  description: string;
  emoji: string;
  occasion: string;
  effect: EffectId;
  /** Full CSS background used on the gift page. */
  pageBg: string;
  /** Solid accent for closed boxes / strong buttons. */
  primary: string;
  accent: string;
  soft: string;
  features: string[];
  closedCta: string;
  stageHint: string;
};

/** Retained exclusively for backwards-compatible rendering of published gifts. */
export const LEGACY_TEMPLATES: GiftTemplate[] = [
  {
    id: "birthday",
    name: "مفاجأة عيد الميلاد",
    tagline: "مقدمة سينمائية، معرض صور، وشموع",
    description: "تجربة عيد ميلاد كاملة: مقدمة باسم صاحب الهدية، معرض صور متحرك، تهنئة شخصية، مؤثرات احتفالية، ومفاجأة أخيرة تفاعلية.",
    emoji: "🎂",
    occasion: "عيد ميلاد",
    effect: "confetti",
    pageBg: "linear-gradient(165deg,#FFD1E3 0%,#FFE9A8 58%,#D9FF4F 135%)",
    primary: "#FF5A36",
    accent: "#FFB8D1",
    soft: "#FFF6FB",
    features: ["مقدمة سينمائية بالاسم", "معرض صور متحرك", "شموع بتفاعل حقيقي", "مفاجأة أخيرة"],
    closedCta: "افتح مفاجأة عيد ميلادك",
    stageHint: "اتنقل بين المشاهد ودوس على الشموع",
  },
  {
    id: "letter",
    name: "رسالة إليك",
    tagline: "ظرف أنيق ورسالة بتتفتح تدريجيًا",
    description: "ظرف رقمي بتصميم راقٍ، حركة فتح سلسة، ورسالة تخرج وتنكشف تدريجيًا مع توقيع وصورة اختيارية.",
    emoji: "💌",
    occasion: "حب واهتمام",
    effect: "hearts",
    pageBg: "linear-gradient(165deg,#F1E6FF 0%,#FFE3EE 55%,#FFF3D4 130%)",
    primary: "#D6336C",
    accent: "#C9B8FF",
    soft: "#FFF7FB",
    features: ["ظرف بتصميم أنيق", "فتح تدريجي للرسالة", "توقيع وصورة", "خاتمة بقلوب"],
    closedCta: "افتح رسالتك",
    stageHint: "دوس على الظرف وكمّل فتح الرسالة",
  },
  {
    id: "memories",
    name: "ذكرياتنا",
    tagline: "ألبوم صور وخط زمني للحظاتكم",
    description: "خط زمني تفاعلي للذكريات، كل محطة فيها تاريخ وعنوان ووصف وصورة، ومشهد ختامي برسالة شخصية.",
    emoji: "📸",
    occasion: "مناسبة خاصة",
    effect: "stars",
    pageBg: "linear-gradient(165deg,#DCEFFF 0%,#DDF6E7 55%,#F6F1E7 130%)",
    primary: "#0F766E",
    accent: "#9FD8FF",
    soft: "#F4FBF8",
    features: ["خط زمني للذكريات", "تاريخ وعنوان ووصف لكل صورة", "ألبوم صور", "مشهد ختامي"],
    closedCta: "افتح ألبوم ذكرياتنا",
    stageHint: "تنقّل عبر المحطات الزمنية",
  },
  {
    id: "challenge",
    name: "تحدي أعز صديق",
    tagline: "10 أسئلة ونتيجة متحركة",
    description: "لعبة أسئلة تفاعلية من 10 أسئلة بإجابات قابلة للتخصيص، مؤشر تقدم، وشاشة نتائج متحركة مع رسالة ختامية.",
    emoji: "🧩",
    occasion: "للأصحاب",
    effect: "confetti",
    pageBg: "linear-gradient(165deg,#E7FFB0 0%,#D9C6FF 55%,#FFD1BD 130%)",
    primary: "#6D28D9",
    accent: "#D9FF4F",
    soft: "#FAF7FF",
    features: ["10 أسئلة تفاعلية", "إجابات قابلة للتخصيص", "مؤشر تقدم", "شاشة نتائج متحركة"],
    closedCta: "ابدأ تحدي أعز صديق",
    stageHint: "جاوب على 10 أسئلة وشوف نتيجتك",
  },
  {
    id: "surprise",
    name: "افتح هديتك",
    tagline: "صندوق بيفتح تدريجيًا ومفاجأة إضافية",
    description: "صندوق هدية تفاعلي بحركة فتح على مراحل، ظهور الصورة والرسالة، ومفاجأة إضافية اختيارية في النهاية.",
    emoji: "🎁",
    occasion: "مفاجأة",
    effect: "confetti",
    pageBg: "linear-gradient(165deg,#C9B8FF 0%,#F6F1E7 52%,#FFD1BD 135%)",
    primary: "#FF5A36",
    accent: "#D9FF4F",
    soft: "#FFFFFF",
    features: ["فتح تدريجي للصندوق", "ظهور صورة ورسالة", "مفاجأة إضافية اختيارية", "لحظة احتفال أخيرة"],
    closedCta: "افتح هديتك",
    stageHint: "دوس على الصندوق وافتحه على مراحل",
  },
];

export const CHRISTMAS_TEMPLATE: GiftTemplate = {
  id: "christmas",
  name: "سحر الكريسماس",
  tagline: "Christmas Magic · ليلة مليانة مفاجآت",
  description: "ليلة شتوية سينمائية: شجرة مضيئة، رسالة من سانتا، صندوق ثلاثي الأبعاد، وأمنية للسنة الجديدة.",
  emoji: "🎄",
  occasion: "الكريسماس",
  effect: "stars",
  pageBg: "linear-gradient(155deg,#edf2e7 0%,#f6f1e7 55%,#eadcf6 100%)",
  primary: "#FF5A36",
  accent: "#D9FF4F",
  soft: "#F6F1E7",
  features: ["ليلة ثلجية وشجرة مضيئة", "ظرف سانتا التفاعلي", "صندوق مفاجأة ثلاثي الأبعاد", "أمنية السنة الجديدة"],
  closedCta: "افتح مفاجأتك",
  stageHint: "اكتشف رسالة سانتا، ثم افتح هديتك وأضئ أمنيتك",
};

/** Only this catalog is offered for new gifts. No legacy data or renderer is deleted. */
export const TEMPLATES: GiftTemplate[] = [CHRISTMAS_TEMPLATE];

export const DEFAULT_QUIZ: QuizQuestion[] = [
  { id: "q1", q: "أول حاجة بتعملها لما نتقابل؟", options: ["أحضنك وأسلم عليك", "أضحك على حاجة قديمة", "أطلب أكل على طول", "أسألك عن أخبارك"], answer: 0 },
  { id: "q2", q: "المكان المفضل لخروجتنا؟", options: ["كافيه هادي", "مطعم جديد", "مول وتسوق", "مغامرة في مكان جديد"], answer: 3 },
  { id: "q3", q: "أكتر كلمة بقولها لك؟", options: ["يلا بينا", "خلاص تمام", "هضحكك", "متقلقش أنا موجود"], answer: 0 },
  { id: "q4", q: "عيد ميلادي في أنهي فترة؟", options: ["يناير - مارس", "أبريل - يونيو", "يوليو - سبتمبر", "أكتوبر - ديسمبر"], answer: 2 },
  { id: "q5", q: "نوع الأفلام المفضل عندي؟", options: ["كوميدي", "أكشن", "رومانسي", "خيال علمي"], answer: 0 },
  { id: "q6", q: "لو هنسافر دلوقتي أختار؟", options: ["البحر", "الجبل", "مدينة جديدة", "سهرة في البيت"], answer: 0 },
  { id: "q7", q: "أكتر أكل بفرح بيه؟", options: ["بيتزا", "كشري", "حلويات", "مشاوي"], answer: 2 },
  { id: "q8", q: "سر صداقتنا في إيه؟", options: ["الثقة", "الضحك", "الذكريات", "كل اللي فات"], answer: 3 },
  { id: "q9", q: "وقت فراغي المثالي؟", options: ["ألعاب", "قراءة", "خروجة معاك", "نوم وراحة"], answer: 2 },
  { id: "q10", q: "الجملة اللي بتسمعها مني كتير؟", options: ["أنا موجود", "يلا نعملها", "هنجح أكيد", "ضحكتك حلوة"], answer: 0 },
];

export const DEFAULT_MEMORIES: MemoryItem[] = [
  { id: "m1", date: "أول لقاء", title: "يوم ما اتعرفنا", description: "أول مرة اتقابلنا وضحكنا من قلبنا، وحسّيت إن الصداقة دي هتكمل العمر كله.", photo: "" },
  { id: "m2", date: "أحلى مغامرة", title: "رحلتنا اللي ما تنستاش", description: "يومها عملنا حاجات مجنونة وضحكنا لحد ما بطننا وجعتنا، وصورتنا مع بعض ما بتفارقنيش.", photo: "" },
  { id: "m3", date: "لحظة فخر", title: "لما حققنا حلمنا", description: "وقفنا جنب بعض في لحظة نجاح كبيرة، وفخور بيك يا أغلى صاحب.", photo: "" },
];

export function defaultConfig(id: TemplateId): GiftConfig {
  switch (id) {
    case "christmas":
      return { christmasMessage: "", newYearWish: "", closing: "", photoUrl: "", photos: [] };
    case "birthday":
      return { age: 25, photos: [], greeting: "", finalSurprise: "" };
    case "letter":
      return { letterTitle: "رسالة إليك", signature: "", photoUrl: "" };
    case "memories":
      return { memories: DEFAULT_MEMORIES.map((m) => ({ ...m })), closing: "" };
    case "challenge":
      return { questions: DEFAULT_QUIZ.map((q) => ({ ...q, options: [...q.options] })), closing: "" };
    case "surprise":
      return { photoUrl: "", extraSurprise: "" };
  }
}

const LEGACY_ALIAS: Record<string, TemplateId> = {
  love: "letter",
  thanks: "memories",
  success: "challenge",
};

export function getTemplate(id: string | null | undefined): GiftTemplate {
  const catalog = [...TEMPLATES, ...LEGACY_TEMPLATES];
  const key = LEGACY_ALIAS[id ?? ""] ?? id;
  return catalog.find((template) => template.id === key) ?? CHRISTMAS_TEMPLATE;
}

export function isTemplateId(value: unknown): value is TemplateId {
  return typeof value === "string" && [...TEMPLATES, ...LEGACY_TEMPLATES].some((template) => template.id === value);
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}
