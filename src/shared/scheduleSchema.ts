import { z } from "zod";
import { scheduleIssue } from "./schedule.ts";
const clock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a start and end time.");
const period = z.strictObject({ start: clock, end: clock });
const workday = z.strictObject({
  working: z.boolean(),
  periods: z.array(period).max(12),
});
const template = z.strictObject({
  name: z.string().trim().min(1, "Name each schedule.").max(48),
  days: z.array(workday).length(7),
});
const shape = z.strictObject({
  revision: z.number().int().nonnegative(),
  active: z.number().int().nonnegative(),
  templates: z.array(template).min(1).max(16),
  review: z.strictObject({
    day: z.number().int().min(0).max(6),
    enabled: z.boolean().optional(),
    time: clock.nullable(),
    off: z.enum(["previous", "next", "skip", "keep"]),
    vacation: z.enum(["skip", "return"]),
  }),
});
export type ScheduleData = z.infer<typeof shape>;
export const scheduleSchema = shape.superRefine((value, ctx) => {
  const message = scheduleIssue(value);
  if (message) ctx.addIssue({ code: "custom", message });
});
const common = {
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  start: z.iso.date(),
  end: z.iso.date(),
};
export const entry = z.discriminatedUnion("kind", [
  z.strictObject({
    ...common,
    kind: z.enum(["holiday", "personal", "vacation"]),
  }),
  z.strictObject({ ...common, kind: z.literal("override"), day: workday }),
  z.strictObject({ ...common, kind: z.literal("temporary"), template }),
]);
export type ExceptionData = z.infer<typeof entry>;
