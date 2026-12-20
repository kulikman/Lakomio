"use server";

import { redirect } from "next/navigation";

import { writeAuditLog } from "@/lib/audit";
import { requireUser } from "@/lib/auth/roles";
import { returnPath, CONSENT_TYPES, CURRENT_LEGAL_VERSION } from "@/lib/consent";
import { recordConsents } from "@/lib/consent-store";

/**
 * Records acceptance of every current legal document.
 *
 * Plain server action driven by a `<form action>`: the consent screen stays a
 * server component, and a failed submit returns to the same page with a reason
 * in the query string instead of shipping client state for a checkbox.
 */
export async function acceptConsents(formData: FormData): Promise<void> {
  const user = await requireUser();

  const to = returnPath(formData.get("to"));
  const acceptedAll = CONSENT_TYPES.every((type) => formData.get(`consent:${type}`) === "on");
  if (!acceptedAll) redirect(`/consent?error=missing&to=${encodeURIComponent(to)}`);

  const error = await recordConsents(user.id);
  if (error) redirect(`/consent?error=write&to=${encodeURIComponent(to)}`);

  await writeAuditLog({
    userId: user.id,
    action: "consent.accepted",
    metadata: { version: CURRENT_LEGAL_VERSION },
  });

  redirect(to);
}
