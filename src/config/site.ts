import { routes } from "@/config/routes";

export interface NavItem {
  title: string;
  href: string;
}

export interface SiteConfig {
  name: string;
  description: string;
  nav: readonly NavItem[];
}

export const siteConfig = {
  name: "Lakomio",
  description: "Витрины кондитеров и индивидуальные запросы на десерты.",
  nav: [
    { title: routes.catalog.label, href: routes.catalog.href },
    { title: routes.seller.label, href: routes.seller.href },
  ],
} as const satisfies SiteConfig;
