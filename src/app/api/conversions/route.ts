import { z } from "zod";
import { planFor } from "@/lib/plans";
import {
  conversionsThisMonth,
  dismissConversions,
  enqueueConversion,
  pendingConversions,
} from "@/server/convert/queue";
import { findConverter } from "@/server/convert/registry";
import { capabilities } from "@/server/convert/tools";
import { getFile } from "@/server/files";
import { authenticate, errorResponse, json } from "@/server/http";
import { toConversionItem } from "@/server/overview";

const Body = z.object({
  fileId: z.string().min(1).max(64),
  target: z.string().regex(/^[a-z0-9]{1,10}$/),
});

/** Hoeveel conversies een gebruiker tegelijk in de wachtrij mag hebben. */
const MAX_PENDING = 25;

export async function POST(request: Request) {
  const user = await authenticate(request);
  if (user instanceof Response) return user;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse("Ongeldig verzoek.", 400);
  const { fileId, target } = parsed.data;

  const file = getFile(user.id, fileId);
  if (!file) return errorResponse("Bestand niet gevonden.", 404);
  if (!findConverter(file.ext, target, await capabilities())) {
    return errorResponse("Dit bestand kan niet naar dat formaat worden omgezet.", 422);
  }

  const pending = pendingConversions(user.id);
  const duplicate = pending.find((row) => row.source_file_id === file.id && row.target === target);
  if (duplicate) return json({ conversion: toConversionItem(duplicate) });
  if (pending.length >= MAX_PENDING) {
    return errorResponse("Er staan al veel conversies in de wachtrij. Wacht tot er een paar klaar zijn.", 429);
  }

  const plan = planFor(user.plan);
  if (conversionsThisMonth(user.id) >= plan.conversionsPerMonth) {
    return errorResponse(
      `Je hebt deze maand het maximum van ${plan.conversionsPerMonth} conversies bereikt.`,
      429,
    );
  }

  return json({ conversion: toConversionItem(enqueueConversion(file, target)) }, 201);
}

/** Wist alle afgeronde en mislukte conversies uit het overzicht. */
export async function DELETE(request: Request) {
  const user = await authenticate(request);
  if (user instanceof Response) return user;
  return json({ dismissed: dismissConversions(user.id) });
}
