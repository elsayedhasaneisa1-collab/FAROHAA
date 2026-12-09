import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { gifts } from "@/db/schema";
import { GiftsList } from "@/components/gifts-list";
import { getCurrentUser } from "@/lib/auth";
import { toGiftRow } from "@/lib/gift-rows";
import { getAppOrigin } from "@/lib/queries";

export default async function MyGiftsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [list, origin] = await Promise.all([
    db.select().from(gifts).where(eq(gifts.userId, user.id)).orderBy(desc(gifts.createdAt)),
    getAppOrigin(),
  ]);
  return <GiftsList origin={origin} items={list.map((gift) => toGiftRow(gift))} />;
}
