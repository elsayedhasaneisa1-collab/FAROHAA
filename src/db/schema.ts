import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { GiftConfig } from "@/lib/templates";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("sessions_user_idx").on(table.userId)]);

export const gifts = pgTable("gifts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  template: text("template").notNull().default("surprise"),
  config: jsonb("config").$type<GiftConfig>(),
  recipientName: text("recipient_name").notNull(),
  senderName: text("sender_name").notNull(),
  occasion: text("occasion").notNull(),
  message: text("message").notNull(),
  surpriseUrl: text("surprise_url").notNull().default(""),
  effect: text("effect").notNull().default("confetti"),
  unlockAt: timestamp("unlock_at", { withTimezone: true }),
  reaction: text("reaction").notNull().default(""),
  reply: text("reply").notNull().default(""),
  repliedAt: timestamp("replied_at", { withTimezone: true }),
  openedAt: timestamp("opened_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("gifts_user_idx").on(table.userId, table.createdAt)]);

export type User = typeof users.$inferSelect;
export type Gift = typeof gifts.$inferSelect;
