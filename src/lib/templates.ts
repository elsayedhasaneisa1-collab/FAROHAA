// FAROHAA template catalog + strongly-typed customization config.
// The structured config is stored as JSON in gifts.config — no parallel storage.

export type EffectId = "confetti" | "hearts" | "stars";

export type TemplateId = "christmas";

export type TemplatePhoto = { id: string; url: string; caption?: string };

/** All Christmas Magic customization data. The core Santa message lives in gifts.message. */
export type GiftConfig = {
  // Christmas Magic
  letterTitle?: string;
  signature?: string;
  photoUrl?: string;
  photos?: TemplatePhoto[];
  giftMessage?: string;
  newYearWish?: string;

  // Tolerant legacy fields so previously created gifts/config JSON keep validating.
  age?: number;
  headline?: string;
  greeting?: string;
  finalSurprise?: string;
  closing?: string;
  extraSurprise?: string;
  memories?: Array<{ photo?: string }>;
  questions?: unknown[];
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

export const TEMPLATES: GiftTemplate[] = [
  {
    id: "christmas",
    name: "Christmas Magic — سحر الكريسماس",
    tagline: "ليلة ثلجية، شجرة مضيئة، رسالة سانتا، وصندوق مفاجأة",
    description:
      "تجربة كريسماس سينمائية متعددة المشاهد: ليلة شتوية مع ثلج وشجرة متلألئة، رسالة سانتا داخل ظرف احتفالي يتفتح تدريجيًا، صندوق هدية ثلاثي الأبعاد يكشف الصورة والرسالة، ومشهد ختامي لأمنية السنة الجديدة.",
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
];

export function defaultConfig(_id: TemplateId = "christmas"): GiftConfig {
  return {
    letterTitle: "رسالة سانتا 🎅",
    signature: "",
    photoUrl: "",
    photos: [],
    giftMessage: "",
    newYearWish: "",
  };
}

/** Every gift in this build resolves to Christmas Magic; old ids are safely aliased to it. */
export function getTemplate(id: string | null | undefined): GiftTemplate {
  const direct = TEMPLATES.find((template) => template.id === id);
  return direct ?? TEMPLATES[0];
}

export function isTemplateId(value: unknown): value is TemplateId {
  return typeof value === "string" && TEMPLATES.some((template) => template.id === value);
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}
