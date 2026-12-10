import { describe, expect, it } from "vitest";
import { createDownloadTicket, verifyDownloadTicket } from "@/lib/download-link";
import { safeDashboardDestination } from "@/lib/safe-navigation";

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
  });
});

describe("post-auth destinations", () => {
  it("allows known application routes", () => {
    expect(safeDashboardDestination("/seller/orders?status=open")).toBe("/seller/orders?status=open");
    expect(safeDashboardDestination("/marketplace")).toBe("/marketplace");
  });

  it("falls back for external, malformed, or prefix-confusion URLs", () => {
    expect(safeDashboardDestination("//example.com")).toBe("/dashboard");
    expect(safeDashboardDestination("https://example.com")).toBe("/dashboard");
    expect(safeDashboardDestination("/dashboard-evil")).toBe("/dashboard");
    expect(safeDashboardDestination("/seller\\evil")).toBe("/dashboard");
  });
});