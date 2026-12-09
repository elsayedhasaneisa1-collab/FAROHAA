import { redirect } from "next/navigation";
import { GiftBuilder } from "@/components/gift-builder";
import { getCurrentUser } from "@/lib/auth";
import { getAppOrigin } from "@/lib/queries";

export default async function NewGiftPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signup?next=/dashboard/new");
  const origin = await getAppOrigin();
  return <GiftBuilder sender={user.name} origin={origin} />;
}
