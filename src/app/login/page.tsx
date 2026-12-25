import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getCurrentRoles } from "@/lib/auth/roles";
import { missingConsents, returnPath } from "@/lib/consent";
import { getAcceptedConsents } from "@/lib/consent-store";

import LoginForm from "./login-form";

export const metadata: Metadata = { title: "Вход по телефону" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string }>;
}): Promise<React.ReactElement> {
  const destination = returnPath((await searchParams).to);
  const user = await getCurrentRoles();
  if (user.id) {
    const missing = missingConsents(await getAcceptedConsents(user.id));
    if (missing.length) redirect(`/consent?to=${encodeURIComponent(destination)}`);
    redirect(destination === "/catalog" ? "/account" : destination);
  }
  return <LoginForm destination={destination} />;
}
