import { describe, expect, it } from "vitest";
import { createDownloadTicket, verifyDownloadTicket } from "@/lib/download-link";
import { extractMediaUrlsFromConfig } from "@/lib/media-urls";
import { safeDashboardDestination } from "@/lib/safe-navigation";
import { moneyFromInput, moneySchema } from "@/lib/schemas";
import { extractStorageKey, parseSafeStorageKey } from "@/lib/storage";
import { walletErrorMessage } from "@/lib/wallet";

describe("download tickets", () => {
  const now = 1_750_000_000_000;

  it("accepts a live ticket only for its owner and order", () => {
    const ticket = createDownloadTicket("user-1", "order-1", 60, now);

    expect(verifyDownloadTicket(ticket, "user-1", "order-1", now + 30_000)).toBe(true);
    expect(verifyDownloadTicket(ticket, "user-2", "order-1", now + 30_000)).toBe(false);
    expect(verifyDownloadTicket(ticket, "user-1", "order-2", now + 30_000)).toBe(false);
  });

  it("rejects expired or malformed tickets", () => {
    const ticket = createDownloadTicket("user-1", "order-1", 60, now);

    expect(verifyDownloadTicket(ticket, "user-1", "order-1", now + 60_000)).toBe(false);
    expect(verifyDownloadTicket("not-a-ticket", "user-1", "order-1", now)).toBe(false);
    expect(verifyDownloadTicket(`${ticket}.extra`, "user-1", "order-1", now)).toBe(false);
  });
});

describe("post-auth destinations", () => {
  it("allows known application routes including /wallet", () => {
    expect(safeDashboardDestination("/seller/orders?status=open")).toBe("/seller/orders?status=open");
    expect(safeDashboardDestination("/marketplace")).toBe("/marketplace");
    expect(safeDashboardDestination("/wallet")).toBe("/wallet");
  });

  it("falls back for external, malformed, or prefix-confusion URLs", () => {
    expect(safeDashboardDestination("//example.com")).toBe("/dashboard");
    expect(safeDashboardDestination("https://example.com")).toBe("/dashboard");
    expect(safeDashboardDestination("/dashboard-evil")).toBe("/dashboard");
    expect(safeDashboardDestination("/seller\\evil")).toBe("/dashboard");
  });
});

describe("money validation and wallet errors", () => {
  it("accepts valid 2-decimal floating-point amounts without precision false negatives", () => {
    expect(moneySchema.safeParse(100.14).success).toBe(true);
    expect(moneySchema.safeParse(19.15).success).toBe(true);
    expect(moneySchema.safeParse(moneyFromInput("١٥٠٫٥٠".replace("٫", "."))).success).toBe(true);
    expect(moneySchema.safeParse(10.123).success).toBe(false);
    expect(moneySchema.safeParse(0).success).toBe(false);
  });

  it("extracts SQL error codes wrapped in DrizzleQueryError.cause", () => {
    const wrapped = new Error("Failed query: select public.buy_product($1, $2)", {
      cause: new Error("INSUFFICIENT_FUNDS"),
    });
    expect(walletErrorMessage(wrapped)).toContain("رصيد المحفظة غير كافٍ");
  });
});

describe("storage keys and media extraction", () => {
  it("extracts storage keys from proxy URLs and rejects traversal", () => {
    expect(extractStorageKey("/api/media/file?key=farha-media%2Fprivate%2Fu1%2F2026%2F01%2Ffile.webp")).toBe(
      "farha-media/private/u1/2026/01/file.webp",
    );
    expect(extractStorageKey("farha-media/private/demo/a.webp")).toBe("farha-media/private/demo/a.webp");
    expect(parseSafeStorageKey("farha-media/../secret.webp")).toBeNull();
    expect(parseSafeStorageKey("unknown-bucket/public/a.webp")).toBeNull();
  });

  it("collects gallery and timeline media URLs", () => {
    const urls = extractMediaUrlsFromConfig({
      photoUrl: "/api/media/a.webp",
      gallery: [{ id: "1", url: "/api/media/b.webp" }],
      timeline: [{ id: "t1", date: "2026", title: "x", photo: "/api/media/c.webp" }],
    });
    expect(urls).toEqual(["/api/media/a.webp", "/api/media/b.webp", "/api/media/c.webp"]);
  });
});
