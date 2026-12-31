import type { WorkStatus } from "@/types/database";

export interface BuyerInquiry {
  id: string;
  seller_slug: string;
  seller_display_name: string;
  event_date: string;
  portions: number;
  budget_rub: number | null;
  brief: string;
  stage: WorkStatus;
  price_kopecks: number | null;
  terms: string | null;
  created_at: string;
}

export interface BuyerInquiryEvent {
  id: number;
  stage: WorkStatus;
  price_kopecks: number | null;
  note: string | null;
  created_at: string;
  kind?: string;
  previous_date?: string | null;
  next_date?: string | null;
}

export interface BuyerNotification {
  id: string;
  title: string;
  body: string | null;
  href: string | null;
  read: boolean;
  kind: string;
  created_at: string;
}

export interface BuyerProfile {
  display_name: string | null;
  avatar_url: string | null;
  city_id: string | null;
}

export interface BuyerConsent {
  consent_type: string;
  document_version: string;
  accepted_at: string;
}

export interface CityOption {
  id: string;
  name: string;
}
