export type Customer = {
  customer_id: string;
  phone: string;
  name: string;
  preferences: string;
  requests: number;
  completed: number;
  last_seen: string;
};
export type ProductLabel = {
  product_id: string;
  composition: string;
  allergens: string;
  nutrition: { kcal: number; protein: number; fat: number; carbs: number } | null;
};
export type WorkStatus =
  | "request_submitted"
  | "clarification"
  | "quoted"
  | "confirmed"
  | "in_production"
  | "ready"
  | "completed"
  | "declined"
  | "cancelled";
export type WorkDay = { day: string; slots: number | null; used: number; requests: number };
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type AppRole = "buyer" | "seller" | "support" | "moderator" | "finance" | "admin";
export type SellerStatus = "pending" | "verified" | "rejected" | "suspended";
export type ProductStatus = "draft" | "published" | "archived";
export type DietTag = "sugar_free" | "vegan" | "pp" | "lenten" | "gluten_free" | "diabetic";
export type EmailOutboxStatus =
  | "queued"
  | "sending"
  | "accepted"
  | "delivered"
  | "bounced"
  | "failed"
  | "suppressed";
export type EmailSuppressionReason =
  | "permanent_bounce"
  | "complaint"
  | "unsubscribed"
  | "suppressed"
  | "manual";
export type EmailOutboxRow = {
  id: string;
  user_id: string | null;
  template_id: string;
  recipient_email: string;
  recipient_name: string | null;
  subject: string;
  idempotency_key: string;
  provider_body: string;
  status: EmailOutboxStatus;
  attempts: number;
  next_attempt_at: string;
  provider_email_id: string | null;
  provider_recipient_id: string | null;
  quota_remaining: number | null;
  last_error_code: string | null;
  last_error_at: string | null;
  created_at: string;
  updated_at: string;
  sent_at: string | null;
  delivered_at: string | null;
};
export type EmailSuppressionRow = {
  email: string;
  reason: EmailSuppressionReason;
  provider_event_id: string | null;
  created_at: string;
};
export type EmailWebhookEventRow = {
  event_id: string;
  trigger: string;
  provider_email_id: string | null;
  provider_recipient_id: string | null;
  occurred_at: string;
  received_at: string;
};

interface Relationship {
  foreignKeyName: string;
  columns: string[];
  isOneToOne: boolean;
  referencedRelation: string;
  referencedColumns: string[];
}

type Table<
  Row,
  Insert = Partial<Row>,
  Update = Partial<Insert>,
  Relationships extends Relationship[] = [],
> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: Relationships;
};

export type Database = {
  public: {
    Tables: {
      seller_tax_guides: Table<
        { owner_id: string; tax_status: string; step: string },
        never,
        never
      >;
      customer_notes: Table<
        { seller_id: string; customer_id: string; name: string; preferences: string },
        never,
        never
      >;
      private_recipes: Table<{ product_id: string; data: Json; confirmed: boolean }, never, never>;
      product_labels: Table<ProductLabel, never, never>;
      day_limits: Table<{ seller_id: string; day: string; slots: number }, never, never>;
      order_events: Table<
        {
          id: number;
          inquiry_id: string;
          actor: string | null;
          before_stage: WorkStatus;
          stage: WorkStatus;
          price_kopecks: number | null;
          note: string | null;
          created_at: string;
        },
        never,
        never
      >;
      inquiries: Table<
        {
          id: string;
          seller_id: string;
          customer_id: string;
          submission_id: string;
          stage: WorkStatus;
          price_kopecks: number | null;
          terms: string | null;
          phone: string;
          event_date: string;
          portions: number;
          budget_rub: number | null;
          brief: string;
          created_at: string;
        },
        never,
        never
      >;
      cities: Table<{
        id: string;
        name: string;
        region: string;
        country_code: string;
        timezone: string;
        active: boolean;
        created_at: string;
      }>;
      profiles: Table<
        {
          id: string;
          display_name: string | null;
          avatar_url: string | null;
          city_id: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          display_name?: string | null;
          avatar_url?: string | null;
          city_id?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      user_roles: Table<
        { user_id: string; role: AppRole; granted_at: string },
        { user_id: string; role: AppRole; granted_at?: string }
      >;
      user_consents: Table<
        {
          id: string;
          user_id: string;
          consent_type: string;
          document_version: string;
          accepted_at: string;
        },
        {
          id?: string;
          user_id: string;
          consent_type: string;
          document_version: string;
          accepted_at?: string;
        }
      >;
      devices: Table<
        {
          id: string;
          user_id: string;
          platform: "web" | "ios" | "android";
          push_token: string | null;
          last_seen_at: string;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          platform: "web" | "ios" | "android";
          push_token?: string | null;
          last_seen_at?: string;
          created_at?: string;
        }
      >;
      audit_logs: Table<
        {
          id: number;
          user_id: string | null;
          action: string;
          resource: string | null;
          metadata: Json;
          created_at: string;
        },
        { user_id?: string | null; action: string; resource?: string | null; metadata?: Json }
      >;
      notifications: Table<
        {
          id: string;
          user_id: string;
          title: string;
          body: string | null;
          href: string | null;
          read: boolean;
          kind: string;
          created_at: string;
        },
        {
          user_id: string;
          title: string;
          body?: string | null;
          href?: string | null;
          read?: boolean;
          kind?: string;
        }
      >;
      sellers: Table<
        {
          id: string;
          profile_id: string;
          city_id: string;
          slug: string;
          display_name: string;
          about: string | null;
          status: SellerStatus;
          verified_at: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          moderator_comment: string | null;
          applied_at: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          profile_id: string;
          city_id: string;
          slug: string;
          display_name: string;
          about?: string | null;
          status?: SellerStatus;
          verified_at?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          moderator_comment?: string | null;
          applied_at?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      products: Table<
        {
          id: string;
          seller_id: string;
          slug: string;
          title: string;
          description: string;
          price_kopecks: number;
          currency: string;
          weight_grams: number | null;
          portions: number | null;
          lead_time_hours: number;
          diet_tags: DietTag[];
          status: ProductStatus;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          seller_id: string;
          slug: string;
          title: string;
          description: string;
          price_kopecks: number;
          currency?: string;
          weight_grams?: number | null;
          portions?: number | null;
          lead_time_hours?: number;
          diet_tags?: DietTag[];
          status?: ProductStatus;
          published_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        Partial<{
          id: string;
          seller_id: string;
          slug: string;
          title: string;
          description: string;
          price_kopecks: number;
          currency: string;
          weight_grams: number | null;
          portions: number | null;
          lead_time_hours: number;
          diet_tags: DietTag[];
          status: ProductStatus;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        }>,
        [
          {
            foreignKeyName: "products_seller_id_fkey";
            columns: ["seller_id"];
            isOneToOne: false;
            referencedRelation: "sellers";
            referencedColumns: ["id"];
          },
        ]
      >;
      email_outbox: Table<
        EmailOutboxRow,
        {
          id?: string;
          user_id?: string | null;
          template_id: string;
          recipient_email: string;
          recipient_name?: string | null;
          subject: string;
          idempotency_key: string;
          provider_body: string;
          status?: EmailOutboxStatus;
          attempts?: number;
          next_attempt_at?: string;
          provider_email_id?: string | null;
          provider_recipient_id?: string | null;
          quota_remaining?: number | null;
          last_error_code?: string | null;
          last_error_at?: string | null;
          created_at?: string;
          updated_at?: string;
          sent_at?: string | null;
          delivered_at?: string | null;
        },
        Partial<EmailOutboxRow>
      >;
      email_suppressions: Table<
        EmailSuppressionRow,
        {
          email: string;
          reason: EmailSuppressionReason;
          provider_event_id?: string | null;
          created_at?: string;
        },
        Partial<EmailSuppressionRow>
      >;
      email_webhook_events: Table<
        EmailWebhookEventRow,
        {
          event_id: string;
          trigger: string;
          provider_email_id?: string | null;
          provider_recipient_id?: string | null;
          occurred_at: string;
          received_at?: string;
        },
        Partial<EmailWebhookEventRow>
      >;
      product_photos: Table<
        {
          id: string;
          product_id: string;
          managed: boolean;
          storage_path: string;
          alt: string;
          position: number;
          created_at: string;
        },
        {
          id?: string;
          product_id: string;
          storage_path: string;
          alt: string;
          position?: number;
          created_at?: string;
        },
        Partial<{
          id: string;
          product_id: string;
          storage_path: string;
          alt: string;
          position: number;
          created_at: string;
        }>,
        [
          {
            foreignKeyName: "product_photos_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ]
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      claim_email_outbox: {
        Args: { p_limit?: number };
        Returns: EmailOutboxRow[];
      };
      apply_email_webhook_event: {
        Args: {
          p_event_id: string;
          p_trigger: string;
          p_provider_email_id: string;
          p_provider_recipient_id: string;
          p_recipient_email: string;
          p_occurred_at: string;
          p_bounce_type?: string | null;
          p_reason_code?: string | null;
        };
        Returns: boolean;
      };
      my_inquiries: {
        Args: Record<never, never>;
        Returns: {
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
        }[];
      };
      my_inquiry_events: {
        Args: { p_id: string };
        Returns: {
          id: number;
          stage: WorkStatus;
          price_kopecks: number | null;
          note: string | null;
          created_at: string;
        }[];
      };
      my_customers: { Args: Record<never, never>; Returns: Customer[] };
      save_customer: {
        Args: { p_customer: string; p_name: string; p_preferences: string };
        Returns: boolean;
      };
      my_recipe: { Args: { p_item: string }; Returns: Json };
      save_recipe: {
        Args: {
          p_actor: string;
          p_item: string;
          p_data: Json;
          p_composition: string;
          p_allergens: string;
          p_nutrition: Json;
          p_confirm: boolean;
        };
        Returns: boolean;
      };
      my_items: {
        Args: Record<never, never>;
        Returns: Database["public"]["Tables"]["products"]["Row"][];
      };
      my_photos: {
        Args: Record<never, never>;
        Returns: Database["public"]["Tables"]["product_photos"]["Row"][];
      };
      save_item: {
        Args: {
          p_id: string | null;
          p_token: string | null;
          p_title: string;
          p_description: string;
          p_price: number;
          p_hours: number;
          p_weight: number | null;
          p_portions: number | null;
        };
        Returns: string | null;
      };
      change_item: {
        Args: { p_item: string; p_action: string; p_photo: string | null };
        Returns: string;
      };
      attach_photo: { Args: { p_actor: string; p_item: string; p_photo: string }; Returns: string };
      workshop_month: { Args: { p_day: string }; Returns: WorkDay[] };
      move_order: {
        Args: {
          p_id: string;
          p_from: WorkStatus;
          p_to: WorkStatus;
          p_price: number | null;
          p_note: string | null;
        };
        Returns: string;
      };
      set_day_limit: { Args: { p_day: string; p_slots: number | null }; Returns: string };
      submit_inquiry: {
        Args: {
          p_slug: string;
          p_user: string;
          p_token: string;
          p_phone: string;
          p_date: string;
          p_portions: number;
          p_budget: number | null;
          p_brief: string;
        };
        Returns: boolean;
      };
      my_application: {
        Args: Record<never, never>;
        Returns: Pick<
          Database["public"]["Tables"]["sellers"]["Row"],
          | "id"
          | "city_id"
          | "slug"
          | "display_name"
          | "about"
          | "status"
          | "verified_at"
          | "applied_at"
          | "moderator_comment"
        >[];
      };
      apply_seller: {
        Args: {
          p_city: string;
          p_slug: string;
          p_name: string;
          p_about: string | null;
          p_terms_version: string;
        };
        Returns: string | null;
      };
      apply_seller_with_status: {
        Args: Database["public"]["Functions"]["apply_seller"]["Args"] & { p_tax_status: string };
        Returns: string | null;
      };
      save_seller_tax_guide: {
        Args: {
          p_old_status: string | null;
          p_old_step: string | null;
          p_status: string;
          p_step: string;
        };
        Returns: boolean;
      };
      review_seller: {
        Args: { p_id: string; p_decision: string; p_comment: string | null };
        Returns: string;
      };
      update_seller_profile: {
        Args: { p_city: string; p_slug: string; p_name: string; p_about: string | null };
        Returns: string;
      };
      admin_find_users: {
        Args: { p_query: string };
        Returns: {
          id: string;
          display_name: string | null;
          masked_phone: string | null;
          created_at: string;
        }[];
      };
      admin_user_card: {
        Args: { p_user: string };
        Returns: {
          id: string;
          display_name: string | null;
          masked_phone: string | null;
          avatar_url: string | null;
          city_name: string | null;
          created_at: string;
          seller_id: string | null;
          seller_status: SellerStatus | null;
          seller_slug: string | null;
        }[];
      };
      admin_reveal_phone: { Args: { p_user: string; p_reason: string }; Returns: string | null };
      admin_reveal_inquiry_phone: {
        Args: { p_inquiry: string; p_reason: string };
        Returns: string | null;
      };
      admin_inquiry: {
        Args: { p_id: string };
        Returns: {
          id: string;
          customer_id: string;
          seller_id: string;
          seller_profile_id: string;
          seller_display_name: string;
          seller_slug: string;
          brief: string;
          event_date: string;
          portions: number;
          budget_rub: number | null;
          stage: WorkStatus;
          price_kopecks: number | null;
          terms: string | null;
          masked_phone: string | null;
          created_at: string;
        }[];
      };
      admin_set_seller_status: {
        Args: { p_id: string; p_status: SellerStatus; p_reason: string };
        Returns: string;
      };
      admin_set_role: {
        Args: { p_user: string; p_role: AppRole; p_action: string; p_reason: string };
        Returns: string;
      };
      admin_moderate_product: {
        Args: { p_id: string; p_action: string; p_reason: string };
        Returns: string;
      };
    };
    Enums: {
      work_status: WorkStatus;
      app_role: AppRole;
      seller_status: SellerStatus;
      product_status: ProductStatus;
      diet_tag: DietTag;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];

export const Constants = {
  public: {
    Enums: {
      app_role: ["buyer", "seller", "support", "moderator", "finance", "admin"],
      seller_status: ["pending", "verified", "rejected", "suspended"],
      product_status: ["draft", "published", "archived"],
      diet_tag: ["sugar_free", "vegan", "pp", "lenten", "gluten_free", "diabetic"],
    },
  },
} as const;
