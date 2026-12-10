// FAROHAA template catalog + strongly-typed customization config.
// The structured config is stored as JSON in gifts.config — no parallel storage.

export type EffectId = "confetti" | "hearts" | "stars";

export type TemplateId = "royal" | "soft" | "editorial" | "cinematic" | "minimal" | "christmas" | "eid" | "graduation";

export type TemplatePhoto = { id: string; url: string; caption?: string };
export type MemoryItem = { id: string; date: string; title: string; text?: string; description?: string; photo?: string };

/** All template-specific optional data. The core personal message lives in gifts.message. */
export type GiftConfig = {
  // Shared rich customization used by the built-in gallery and occasion templates.
  themeAccent?: string;
  themeFont?: "display" | "sans";
  headline?: string;
  subtitle?: string;
  closing?: string;
  gallery?: TemplatePhoto[];
  timeline?: MemoryItem[];

  // Image + letter fields reused across templates.
  photoUrl?: string;
  photos?: TemplatePhoto[];
  letterTitle?: string;
  signature?: string;

  // Christmas-specific.
  giftMessage?: string;
  newYearWish?: string;

  // Tolerant legacy fields from earlier template versions / stored JSON.
  age?: number;
  headlineLegacy?: string;
  greeting?: string;
  finalSurprise?: string;
  memories?: MemoryItem[];
  questions?: unknown[];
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
  /** Full CSS background used on the outer gift gate page (kept light for contrast). */
  pageBg: string;
  /** Solid accent for closed boxes / strong buttons. */
  primary: string;
  accent: string;
  soft: string;
  features: string[];
  closedCta: string;
  stageHint: string;
};

export const TEMPLATES: GiftTemplate[] = [
  {
    id: "royal",
    name: "Royal Elegance",
    tagline: "هوية ملكية عاجية وذهبية بزخارف راقية",
    description: "تجربة هدية ملكية فاخرة: افتتاحية داكنة بلمسات ذهبية، معرض صور بإطارات أنيقة، ورسالة تظهر على مراحل.",
    emoji: "👑",
    occasion: "مناسبة راقية",
    effect: "stars",
    pageBg: "linear-gradient(165deg,#FBF4E2 0%,#F3E2B3 52%,#E7D3A0 130%)",
    primary: "#8A6A1F",
    accent: "#C9A24B",
    soft: "#FBF6E9",
    features: ["Hero ملكي سينمائي", "زخارف ذهبية وأركان كلاسيكية", "معرض صور فاخر", "حركات ظهور ناعمة"],
    closedCta: "افتح هديتك الملكية",
    stageHint: "استعرض المشاهد الملكية",
  },
  {
    id: "soft",
    name: "Soft Memories",
    tagline: "رومانسي هادئ بوردي وبيج وذكريات",
    description: "تصميم رومانسي ناعم بخلفيات زهرية وتفاصيل زهرية، صور كبيرة بإطارات أنيقة، تايم لاين للذكريات، وانتقالات سلسة.",
    emoji: "🌸",
    occasion: "ذكرى سعيدة",
    effect: "hearts",
    pageBg: "linear-gradient(165deg,#FFE9F0 0%,#FBEAD9 55%,#FFFFFF 130%)",
    primary: "#D6336C",
    accent: "#F4A6C0",
    soft: "#FFF5F8",
    features: ["أجواء وردية ناعمة", "تايم لاين للذكريات", "إطارات صور أنيقة", "انتقالات سلسة"],
    closedCta: "افتح ذكرياتنا",
    stageHint: "تنقّل عبر الذكريات",
  },
  {
    id: "editorial",
    name: "Modern Editorial",
    tagline: "مستوحى من المجلات العالمية بتايبوغرافي قوية",
    description: "توزيع غير تقليدي، عناوين ضخمة، مساحات بيضاء مدروسة، صور بأحجام مختلفة، وتكوينات بصرية مميزة بأسلوب المجلات.",
    emoji: "📰",
    occasion: "مفاجأة عصرية",
    effect: "confetti",
    pageBg: "linear-gradient(165deg,#FFFFFF 0%,#F2F1EC 55%,#E7E4DA 130%)",
    primary: "#151311",
    accent: "#FF5A36",
    soft: "#F7F6F2",
    features: ["Typography قوية", "توزيع مجلات غير تقليدي", "صور بأحجام مختلفة", "مساحات بيضاء مدروسة"],
    closedCta: "افتح العدد الخاص",
    stageHint: "اقلب صفحات التجربة التحريرية",
  },
  {
    id: "cinematic",
    name: "Cinematic Experience",
    tagline: "تجربة بصرية سينمائية داكنة بصور Full Screen",
    description: "خلفيات داكنة، صور ملء الشاشة بتأثير Ken Burns، انتقالات تشبه الأفلام، أقسام متداخلة، وافتتاحية سينمائية مميزة.",
    emoji: "🎬",
    occasion: "عرض سينمائي",
    effect: "stars",
    pageBg: "linear-gradient(165deg,#DCE7FF 0%,#C9B8FF 55%,#F6E7C8 130%)",
    primary: "#0B1B33",
    accent: "#7AA2FF",
    soft: "#0E1726",
    features: ["افتتاحية سينمائية", "صور Full Screen متحركة", "انتقالات ومراحل", "أقسام متداخلة داكنة"],
    closedCta: "ابدأ التجربة السينمائية",
    stageHint: "شغّل المشاهد السينمائية",
  },
  {
    id: "minimal",
    name: "Minimal Luxury",
    tagline: "مينيمل راقٍ بألوان محايدة وتفاصيل دقيقة",
    description: "تصميم Minimal احترافي بمساحات واسعة، خطوط راقية، خطوط رفيعة، وتفاصيل ذهبية دقيقة جدًا دون ازدحام.",
    emoji: "🤍",
    occasion: "مناسبة هادئة وراقية",
    effect: "stars",
    pageBg: "linear-gradient(165deg,#FAFAF7 0%,#F1EFE7 60%,#E6E2D4 130%)",
    primary: "#3A362C",
    accent: "#B79B5E",
    soft: "#F7F5EF",
    features: ["مساحات واسعة", "تفاصيل ذهبية دقيقة", "خطوط رفيعة راقية", "تصميم بلا ازدحام"],
    closedCta: "افتح هديتك الهادئة",
    stageHint: "استمتع بالتفاصيل البسيطة",
  },
  {
    id: "christmas",
    name: "Christmas Magic — سحر الكريسماس",
    tagline: "ليلة ثلجية، شجرة مضيئة، رسالة سانتا، وصندوق مفاجأة",
    description:
      "تجربة كريسماس سينمائية متعددة المشاهد: ليلة شتوية مع ثلج وشجرة متلألئة، رسالة سانتا داخل ظرف احتفالي يتفتح تدريجيًا، صندوق هدية يكشف الصورة والرسالة، ومشهد ختامي لأمنية السنة الجديدة.",
    emoji: "🎄",
    occasion: "كريسماس",
    effect: "stars",
    pageBg: "linear-gradient(165deg,#EAF6FF 0%,#DCEBFF 46%,#F8E7C6 125%)",
    primary: "#C81E3A",
    accent: "#F6C453",
    soft: "#F7FBFF",
    features: ["مشهد افتتاحي سينمائي", "رسالة سانتا وظرف تفاعلي", "صندوق مفاجأة ثلاثي الأبعاد", "ثلوج وإضاءة وأمنية سنة جديدة"],
    closedCta: "افتح مفاجأتك",
    stageHint: "اتنقل بين المشاهد: الرسالة، الصندوق، وأمنية السنة",
  },
  {
    id: "eid",
    name: "Eid Moments — فرحة العيد",
    tagline: "هلال مرسوم وحكاية عيد من صورك وكلماتك",
    description: "تجربة معايدة من ثلاثة مشاهد: افتتاحية هلالية مرحة، رسالة شخصية مع صور العيد، وختام بأمنية ورابط مفاجأة اختياري.",
    emoji: "🌙",
    occasion: "العيد",
    effect: "stars",
    pageBg: "linear-gradient(165deg,#F6F1E7 0%,#C9B8FF 58%,#D9FF4F 130%)",
    primary: "#151311",
    accent: "#D9FF4F",
    soft: "#F6F1E7",
    features: ["هلال مرسوم بحركة ناعمة", "تهنئة ومعرض صور", "أمنية ختامية", "رابط مفاجأة اختياري"],
    closedCta: "افتح تهنئة العيد",
    stageHint: "من الهلال إلى حكايتكم",
  },
  {
    id: "graduation",
    name: "The Milestone — مشوار إنجاز",
    tagline: "محطات الرحلة ورسالة فخر للحظة الوصول",
    description: "هدية تخرج وإنجاز تحكي المشوار في محطات قابلة للتعديل، وتختم برسالة فخر وتشجيع للخطوة القادمة.",
    emoji: "🎓",
    occasion: "نجاح وإنجاز",
    effect: "confetti",
    pageBg: "linear-gradient(165deg,#F6F1E7 0%,#9FD8FF 56%,#D9FF4F 130%)",
    primary: "#151311",
    accent: "#FF5A36",
    soft: "#F6F1E7",
    features: ["افتتاحية للحظة الوصول", "خط زمني لمحطات الرحلة", "رسالة فخر شخصية", "ختام يحتفل بالخطوة القادمة"],
    closedCta: "افتح رسالة الفخر",
    stageHint: "كل محطة قرّبتك من لحظتك",
  },
];

export function defaultConfig(id: TemplateId | string = "royal"): GiftConfig {
  switch (id) {
    case "soft":
      return { themeAccent: "#D6336C", themeFont: "display", gallery: [], timeline: [] };
    case "editorial":
      return { themeAccent: "#FF5A36", themeFont: "sans", headline: "", subtitle: "", closing: "", gallery: [] };
    case "cinematic":
      return { themeAccent: "#7AA2FF", gallery: [], closing: "" };
    case "minimal":
      return { themeAccent: "#B79B5E", themeFont: "sans", headline: "", closing: "", gallery: [] };
    case "christmas":
      return {
        letterTitle: "رسالة سانتا 🎅",
        signature: "",
        photoUrl: "",
        photos: [],
        giftMessage: "",
        newYearWish: "",
      };
    case "eid":
      return { themeAccent: "#D9FF4F", headline: "العيد أحلى بيك", subtitle: "", closing: "", gallery: [] };
    case "graduation":
      return { themeAccent: "#FF5A36", headline: "من أول خطوة للحظة الوصول", subtitle: "", closing: "", gallery: [], timeline: [] };
    case "royal":
    default:
      return { themeAccent: "#C9A24B", themeFont: "display", headline: "", subtitle: "", closing: "", gallery: [] };
  }
}

/** Every gift resolves to a known template; unknown/legacy ids fall back to Royal Elegance. */
export function getTemplate(id: string | null | undefined): GiftTemplate {
  return TEMPLATES.find((template) => template.id === id) ?? TEMPLATES[0];
}

export function isTemplateId(value: unknown): value is TemplateId {
  return typeof value === "string" && TEMPLATES.some((template) => template.id === value);
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}
