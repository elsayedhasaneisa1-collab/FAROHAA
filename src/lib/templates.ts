export type EffectId = "confetti" | "hearts" | "stars";

/** Template-specific optional data stored in gifts.config (never the secret message). */
export type GiftConfig = {
  age?: number;
  photoUrl?: string;
  headline?: string;
};

export type TemplateFieldKey = "age" | "photoUrl" | "headline";

export type GiftTemplate = {
  id: "birthday" | "love" | "thanks" | "success" | "surprise";
  name: string;
  tagline: string;
  description: string;
  emoji: string;
  occasion: string;
  effect: EffectId;
  /** Full CSS background used on the gift page and builder preview. */
  pageBg: string;
  /** Solid brand-ish color for closed boxes / accents. */
  primary: string;
  accent: string;
  soft: string;
  features: string[];
  field?: { key: TemplateFieldKey; label: string; placeholder: string; type: "number" | "url" | "text" };
  closedCta: string;
  stageHint: string;
};

export const TEMPLATES: GiftTemplate[] = [
  {
    id: "birthday",
    name: "عيد ميلاد",
    tagline: "كعكة وشموع وكونفيتي",
    description: "احتفال عيد الميلاد بطعم الحفلات: كعكة بشموع تنطفئ، وكونفيتي، وعمر صاحب الهدية.",
    emoji: "🎂",
    occasion: "عيد ميلاد",
    effect: "confetti",
    pageBg: "linear-gradient(165deg,#FFD1E3 0%,#FFE9A8 58%,#D9FF4F 135%)",
    primary: "#FF5A36",
    accent: "#FFB8D1",
    soft: "#FFF6FB",
    features: ["كعكة بشموع حقيقية", "طفّي الشموع بلمسة", "كونفيتي واحتفال صوتي", "عدّاد تنازلي للميعاد"],
    field: { key: "age", label: "العمر (اختياري)", placeholder: "مثلاً 25", type: "number" },
    closedCta: "افتح كعكة عيد ميلادك",
    stageHint: "دوس على الشموع واطفِها",
  },
  {
    id: "love",
    name: "حب ورومانسية",
    tagline: "قلب بيدق وصورة جوه الكارت",
    description: "رسالة رومانسية داخل قلب تفاعلي، انفجار قلوب عند اللمس، ومكان لصورة خاصة.",
    emoji: "💌",
    occasion: "حب واهتمام",
    effect: "hearts",
    pageBg: "linear-gradient(165deg,#FFD1BD 0%,#FFB8D1 55%,#C9B8FF 135%)",
    primary: "#E23E6B",
    accent: "#FF5A36",
    soft: "#FFF3F7",
    features: ["قلب أحمر تفاعلي", "انفجار قلوب عند اللمس", "صورة خاصة جوه الكارت", "أجواء رومانسية ناعمة"],
    field: { key: "photoUrl", label: "رابط صورة (اختياري)", placeholder: "https://...", type: "url" },
    closedCta: "افتح رسالتك الرومانسية",
    stageHint: "دوس على القلب",
  },
  {
    id: "thanks",
    name: "شكر وتقدير",
    tagline: "ختم ذهبي وكارت تقدير",
    description: "كارت تقدير أنيق بختم ذهبي يتطبع بلمسة، مناسب للشكر الرسمي والامتنان الكبير.",
    emoji: "🏅",
    occasion: "شكر وتقدير",
    effect: "stars",
    pageBg: "linear-gradient(165deg,#EFE6D2 0%,#F6F1E7 52%,#D9FF4F 135%)",
    primary: "#C9962E",
    accent: "#D9FF4F",
    soft: "#FFFCF2",
    features: ["ختم ذهبي يتطبع", "كارت تقدير فخم", "انفجار نجوم عند الختم", "عنوان سبب الشكر"],
    field: { key: "headline", label: "سبب الشكر (اختياري)", placeholder: "مثلاً على وقفتك جنبي", type: "text" },
    closedCta: "افتح كارت التقدير",
    stageHint: "دوس على الختم الذهبي",
  },
  {
    id: "success",
    name: "نجاح وتخرّج",
    tagline: "كأس ذهبي وبانر إنجاز",
    description: "احتفال بالتخرج أو الترقية أو أي نجاح: كأس ذهبي تفاعلي، نجوم، وبانر لاسم الإنجاز.",
    emoji: "🏆",
    occasion: "نجاح وإنجاز",
    effect: "stars",
    pageBg: "linear-gradient(165deg,#C9B8FF 0%,#9FD8FF 55%,#D9FF4F 135%)",
    primary: "#151311",
    accent: "#FFD45E",
    soft: "#F7F4FF",
    features: ["كأس ذهبي تفاعلي", "انفجار نجوم لامعة", "بانر لاسم الإنجاز", "تصميم يليق بالخريجين"],
    field: { key: "headline", label: "اسم الإنجاز (اختياري)", placeholder: "مثلاً التخرّج بامتياز", type: "text" },
    closedCta: "افتح هدية النجاح",
    stageHint: "دوس على الكأس",
  },
  {
    id: "surprise",
    name: "مفاجأة عامة",
    tagline: "الصندوق الكلاسيكي لأي مناسبة",
    description: "صندوق هدية فرحة ديجيتال الكلاسيكي بكونفيتي وأصوات مرحة، مناسب لأي مناسبة أو من غير مناسبة.",
    emoji: "🎁",
    occasion: "مفاجأة",
    effect: "confetti",
    pageBg: "linear-gradient(165deg,#C9B8FF 0%,#F6F1E7 52%,#FFD1BD 135%)",
    primary: "#FF5A36",
    accent: "#D9FF4F",
    soft: "#FFFFFF",
    features: ["صندوق الهدية الكلاسيكي", "كونفيتي وأصوات مرحة", "مناسب لأي مناسبة", "أسرع قالب جاهز"],
    closedCta: "افتح المفاجأة",
    stageHint: "دوس على الصندوق",
  },
];

export function getTemplate(id: string | null | undefined): GiftTemplate {
  return TEMPLATES.find((template) => template.id === id) ?? TEMPLATES[4];
}

export function isTemplateId(value: unknown): value is GiftTemplate["id"] {
  return typeof value === "string" && TEMPLATES.some((template) => template.id === value);
}
