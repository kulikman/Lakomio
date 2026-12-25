import type { Metadata } from "next";

import { AccountNav, countUnreadNotifications } from "@/features/buyer";
import { getCurrentRoles } from "@/lib/auth/roles";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AccountLayout({
  children,
}: Readonly<{ children: React.ReactNode }>): Promise<React.ReactElement> {
  const user = await getCurrentRoles();
  let unread = 0;
  if (user.id) {
    unread = await countUnreadNotifications(user.id).catch(() => 0);
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      {user.id ? <AccountNav unreadCount={unread} /> : null}
      {children}
    </div>
  );
}
