import { z } from "zod";
import { READINESS_STATES } from "@/types/operations";

/** Path parameter of `PUT /api/operations/readiness/[item]`. */
export const readinessItemIdSchema = z.string().regex(/^[a-z0-9-]{1,40}$/, "Invalid readiness item");

/** Body of a manual readiness update. A note is required to mark an item verified or blocked. */
export const readinessUpdateSchema = z
  .strictObject({
    state: z.enum(READINESS_STATES, { error: `state must be one of: ${READINESS_STATES.join(", ")}` }),
    note: z
      .string({ error: "note must be text" })
      .trim()
      .max(300, "note must be at most 300 characters")
      .optional(),
  })
  .refine((value) => !["verified", "blocked"].includes(value.state) || Boolean(value.note), {
    path: ["note"],
    error: "Describe what you checked, or why it is blocked",
  });
