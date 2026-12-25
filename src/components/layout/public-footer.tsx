"use client";

import { usePathname } from "next/navigation";

export function PublicFooter({ children }: { children: React.ReactNode }): React.ReactElement {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return <></>;
  return <>{children}</>;
}
