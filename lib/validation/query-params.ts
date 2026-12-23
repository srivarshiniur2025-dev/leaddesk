import type { z } from "zod";
import { ValidationError } from "@/lib/errors/app-error";

/**
 * Validates URL search params against `schema`. Throws a ValidationError when
 * a parameter is repeated (`?status=new&status=lost`) and a ZodError for
 * invalid values; both become 400 responses.
 */
export function parseQueryParams<Schema extends z.ZodType>(
  schema: Schema,
  params: URLSearchParams,
): z.output<Schema> {
  const raw: Record<string, string> = {};

  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    if (values.length > 1) {
      throw new ValidationError(`Query parameter "${key}" must only be given once`);
    }
    raw[key] = values[0] ?? "";
  }

  return schema.parse(raw);
}
