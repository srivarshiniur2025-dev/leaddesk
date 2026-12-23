import "server-only";
import type { z } from "zod";
import { ValidationError } from "@/lib/errors/app-error";

/** Reads a JSON request body without validating its shape. Throws a ValidationError for malformed JSON. */
export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ValidationError("Request body must be valid JSON");
  }
}

/**
 * Reads a JSON request body and validates it against a Zod schema.
 * Throws a ValidationError for malformed JSON and a ZodError for invalid data;
 * both are turned into 400 responses by `handleApiError`.
 */
export async function parseJsonBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.infer<T>> {
  return schema.parse(await readJsonBody(request));
}
