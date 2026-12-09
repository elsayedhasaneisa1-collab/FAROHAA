import { getCurrentUser } from "@/lib/auth";
import type { User } from "@/db/schema";

export type OwnerAccess =
  | { allowed: true; user: User }
  | { allowed: false; user: User | null; reason: "anonymous" | "forbidden" };

/** Server-side owner guard. UI hiding is never treated as protection. */
export async function getOwnerAccess(): Promise<OwnerAccess> {
  const user = await getCurrentUser();
  if (!user) return { allowed: false, user: null, reason: "anonymous" };
  if (user.role !== "owner" && user.role !== "admin") {
    return { allowed: false, user, reason: "forbidden" };
  }
  if (!user.isActive) return { allowed: false, user, reason: "forbidden" };
  return { allowed: true, user };
}

export async function requireOwnerUser(): Promise<User> {
  const access = await getOwnerAccess();
  if (!access.allowed || !access.user) {
    throw new Error("FORBIDDEN_OWNER");
  }
  return access.user;
}
