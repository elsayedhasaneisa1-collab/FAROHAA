"use client";

import type { GiftConfig } from "@/lib/templates";
import { ChristmasTemplate } from "./christmas-template";
import type { TplProps } from "./shared";

export function TemplateRuntime({
  id: _id,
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

  // FAROHAA currently ships one premium template: Christmas Magic.
  // The id is accepted to preserve the existing publishing/loading contract.
  return <ChristmasTemplate {...props} />;
}
