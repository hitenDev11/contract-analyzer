import type { FieldError, FieldErrors, FieldValues, Resolver } from "react-hook-form"
import type { z } from "zod"

/**
 * Lightweight React Hook Form resolver backed by Zod v4 `safeParse`,
 * avoiding any extra `@hookform/resolvers` package dependency.
 */
export const createZodResolver = <TFieldValues extends FieldValues>(
  schema: z.ZodType<TFieldValues>
): Resolver<TFieldValues> => {
  return async (values) => {
    const parsed = schema.safeParse(values)

    if (parsed.success) {
      return {
        values: parsed.data,
        errors: {},
      }
    }

    const fieldErrors: Record<string, FieldError> = {}
    for (const issue of parsed.error.issues) {
      const pathKey = issue.path[0]
      if (typeof pathKey === "string" && !fieldErrors[pathKey]) {
        fieldErrors[pathKey] = {
          type: issue.code,
          message: issue.message,
        }
      }
    }

    return {
      values: {},
      errors: fieldErrors as FieldErrors<TFieldValues>,
    }
  }
}
