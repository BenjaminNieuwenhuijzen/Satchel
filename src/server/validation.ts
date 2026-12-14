import "server-only";
import { z } from "zod";

/** Foutmelding per veld uit een mislukte zod-validatie (eerste melding per veld). */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "");
    if (field && !(field in result)) result[field] = issue.message;
  }
  return result;
}

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Dit e-mailadres is te lang.")
  .pipe(z.email("Vul een geldig e-mailadres in."));

export const nameSchema = z
  .string()
  .trim()
  .min(1, "Vul je naam in.")
  .max(80, "Gebruik maximaal 80 tekens.")
  .regex(/^[^\u0000-\u001f\u007f<>]*$/, "Deze naam bevat tekens die niet zijn toegestaan.");

export const newPasswordSchema = z
  .string()
  .min(8, "Gebruik minimaal 8 tekens.")
  .max(200, "Gebruik maximaal 200 tekens.");

export function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
