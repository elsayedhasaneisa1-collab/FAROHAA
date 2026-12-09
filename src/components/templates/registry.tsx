"use client";

import type { GiftConfig } from "@/lib/templates";
import type { TplProps } from "./shared";
import { BirthdayTemplate } from "./birthday-template";
import { LetterTemplate } from "./letter-template";
import { MemoriesTemplate } from "./memories-template";
import { ChallengeTemplate } from "./challenge-template";
import { GiftboxTemplate } from "./giftbox-template";
import { ChristmasTemplate } from "./christmas-template";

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

  switch (id) {
    case "christmas":
      return <ChristmasTemplate {...props} />;
    case "birthday":
      return <BirthdayTemplate {...props} />;
    case "letter":
    case "love": // legacy gifts
      return <LetterTemplate {...props} />;
    case "memories":
    case "thanks": // legacy gifts
      return <MemoriesTemplate {...props} />;
    case "challenge":
    case "success": // legacy gifts
      return <ChallengeTemplate {...props} />;
    case "surprise":
    default:
      return <GiftboxTemplate {...props} />;
  }
}
