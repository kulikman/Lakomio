import { returnPath } from "@/lib/consent";
import LoginForm from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string }>;
}) {
  return <LoginForm destination={returnPath((await searchParams).to)} />;
}
