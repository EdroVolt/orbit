import { z } from "zod";
import type { DatabaseSync } from "node:sqlite";
export const maxPostpone = 253402300799999;
const entry = z
  .strictObject({
    revision: z.number().int().nonnegative(),
    completed: z.boolean().optional(),
    postponed: z.number().int().positive().max(maxPostpone).optional(),
    sent: z.boolean().optional(),
    claim: z.uuid().optional(),
  })
  .refine((v) => !v.claim || v.sent);
const schema = z.record(z.iso.date(), entry);
export type Ledger = z.infer<typeof schema>;
export function storedReviews(db: DatabaseSync): Ledger | undefined {
  const row = db
    .prepare("SELECT value FROM preferences WHERE name='weeklyReviews'")
    .get();
  if (!row) return {};
  try {
    const result = schema.safeParse(JSON.parse(String(row.value)));
    return result.success ? result.data : undefined;
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}
