"use client";

import type { GiftConfig, TemplateId } from "@/lib/templates";
import { ChristmasTemplate } from "./christmas-template";
import { EidGiftTemplate, GraduationGiftTemplate } from "./local-occasions";
import {
  CinematicExperienceTemplate,
  ModernEditorialTemplate,
  MinimalLuxuryTemplate,
  RoyalEleganceTemplate,
  SoftMemoriesTemplate,
} from "./premium-themes";
import type { TplProps } from "./shared";

/**
 * Single rendering entry used by the public gift page and the builder preview.
 * Every catalog id maps to a distinct, fully interactive template experience.
 */
export function TemplateRuntime({
  id,
  config,
  recipient,
  sender,
  message,
  extraUrl,
}: {
  id: string;
  config?: GiftConfig | null;
  recipient: string;
  sender: string;
  message: string;
  extraUrl?: string;
}) {
  const props: TplProps = {
    recipient,
    sender,
    message,
    config: config ?? {},
    extraUrl,
  };

  const templateId = id as TemplateId;

  switch (templateId) {
    case "royal":
      return <RoyalEleganceTemplate {...props} />;
    case "soft":
      return <SoftMemoriesTemplate {...props} />;
    case "editorial":
      return <ModernEditorialTemplate {...props} />;
    case "cinematic":
      return <CinematicExperienceTemplate {...props} />;
    case "minimal":
      return <MinimalLuxuryTemplate {...props} />;
    case "eid":
      return <EidGiftTemplate {...props} />;
    case "graduation":
      return <GraduationGiftTemplate {...props} />;
    case "christmas":
    default:
      // Unknown/legacy ids safely render the current flagship Christmas experience.
      return <ChristmasTemplate {...props} />;
  }
}
