export type WorkshopTask = {
  id: string;
  seller_id: string;
  title: string;
  due_at: string;
  inquiry_id: string | null;
  customer_id: string | null;
  external_customer_id: string | null;
  completed_at: string | null;
  version: number;
};
export type Customer = {
  customer_id: string;
  phone: string | null;
  customer_kind: "account" | "external";
  contact: string | null;
  version: number | null;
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
export type WorkDay = {
  day: string;
  slots: number | null;
  used: number;
  requests: number;
  week_used: number;
  week_slots: number | null;
  availability: string;
  override_slots: number | null;
  override_version: number;
};
export type MaterialMovement = {
  id: number;
  seller_id: string;
  inquiry_id: string | null;
  submission_id: string;
  actor: string | null;
  recorded_at: string;
  kind: "ingredient" | "packaging";
  name: string;
  material_key: string;
  base_unit: "g" | "ml" | "pc";
  before100: string;
  after100: string;
  used100: string;
  loss100: string;
  reason: string;
};
export type PurchaseRevision = {
  seller_id: string;
  receipt_id: string;
  version: number;
  submission_id: string;
  actor: string | null;
  recorded_at: string;
  bought_on: string;
  kind: "ingredient" | "packaging";
  name: string;
  supplier: string;
  packs: number;
  pack_unit: "g" | "kg" | "ml" | "l" | "pc";
  stock_sequence: number | null;
  pack_size100: number;
  amount_kopecks: number;
  reason: string;
  quantity100: number;
};
export type ShoppingPlan = {
  orders: {
    id: string;
    label: string;
    day: string;
    missing: boolean;
    packaging_unknown: boolean;
  }[];
  materials: {
    kind: PurchaseRevision["kind"];
    name: string;
    unit: "g" | "pc";
    stock100: string | null;
    pack: Pick<
      PurchaseRevision,
      | "bought_on"
      | "pack_unit"
      | "pack_size100"
      | "packs"
      | "amount_kopecks"
      | "supplier"
      | "receipt_id"
    > | null;
    days: {
      day: string;
      need100: string;
      held100: string;
      short100: string;
      other100: string;
      orders: string[];
    }[];
  }[];
};
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type AppRole = "buyer" | "seller" | "support" | "moderator" | "finance" | "admin";
export type SellerStatus = "pending" | "verified" | "rejected" | "suspended";
export type ProductStatus = "draft" | "published" | "archived";
export type DietTag = "sugar_free" | "vegan" | "pp" | "lenten" | "gluten_free" | "diabetic";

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
      shop_options: Table<
        { id: string; product_id: string; details: Json; active: boolean; version: number },
        never,
        never
      >;
      shop_fulfillment: Table<
        {
          seller_id: string;
          pickup: boolean;
          pickup_note: string;
          delivery: boolean;
          delivery_area: string;
          delivery_fee: number;
          delivery_carrier: "seller" | "yandex_go";
          version: number;
        },
        never,
        never
      >;
      storefront_orders: Table<
        {
          inquiry_id: string;
          seller_id: string;
          buyer_id: string;
          product_id: string | null;
          option_id: string | null;
          request: Json;
          snapshot: Json;
        },
        never,
        never
      >;
      shop_reviews: Table<
        {
          id: string;
          inquiry_id: string;
          buyer_id: string;
          product_id: string | null;
          seller_id: string;
          stars: number | null;
          body: string;
          status: string;
          created_at: string;
          moderation_reason: string | null;
        },
        never,
        never
      >;

      material_movements: Table<MaterialMovement, never, never>;
      purchase_revisions: Table<PurchaseRevision, never, never>;
      order_calculations: Table<
        {
          id: string;
          seller_id: string;
          inquiry_id: string;
          product_id: string | null;
          actor: string | null;
          submission_id: string;
          work_version: number;
          recipe: Json;
          input: Json;
          snapshot: Json;
          note: string;
          minimum_kopecks: number;
          price_kopecks: number;
          created_at: string;
        },
        never,
        never
      >;
      workshop_calendar: Table<
        {
          seller_id: string;
          working_days: number[];
          daily_slots: number | null;
          weekly_slots: number | null;
          notice_days: number;
          version: number;
        },
        never,
        never
      >;
      workshop_vacations: Table<
        {
          id: string;
          seller_id: string;
          submission_id: string;
          from_day: string;
          to_day: string;
          cancelled_at: string | null;
        },
        never,
        never
      >;
      workshop_tasks: Table<
        WorkshopTask & {
          submission_id: string;
          creation_input: Json;
          created_at: string;
          updated_at: string;
        },
        never,
        never
      >;
      external_customers: Table<
        {
          id: string;
          seller_id: string;
          submission_id: string;
          name: string;
          phone: string | null;
          contact: string | null;
          preferences: string;
          creation_input: Json;
          version: number;
          created_at: string;
          updated_at: string;
        },
        never,
        never
      >;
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
      day_limits: Table<
        { seller_id: string; day: string; slots: number; version: number },
        never,
        never
      >;
      order_events: Table<
        {
          calculation_id: string | null;
          id: number;
          inquiry_id: string;
          actor: string | null;
          before_stage: WorkStatus;
          stage: WorkStatus;
          kind: string;
          previous_date: string | null;
          next_date: string | null;
          submission_id: string | null;
          reschedule_input: Json | null;
          price_kopecks: number | null;
          note: string | null;
          created_at: string;
        },
        never,
        never
      >;
      inquiries: Table<
        {
          calculation_id: string | null;
          id: string;
          seller_id: string;
          customer_id: string | null;
          external_customer_id: string | null;
          repeat_of: string | null;
          repeat_customer_id: string | null;
          work_version: number;
          source: "lakomio" | "phone" | "telegram" | "vk" | "in_person" | "other";
          event_time: string | null;
          manual_input: Json | null;
          submission_id: string;
          stage: WorkStatus;
          price_kopecks: number | null;
          terms: string | null;
          phone: string | null;
          event_date: string;
          portions: number | null;
          budget_rub: number | null;
          brief: string;
          created_at: string;
        },
        never,
        never,
        [
          {
            foreignKeyName: "inquiries_external_customer_fk";
            columns: ["seller_id", "external_customer_id"];
            isOneToOne: false;
            referencedRelation: "external_customers";
            referencedColumns: ["seller_id", "id"];
          },
        ]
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
      seller_max_simulation: {
        Args: { p_action?: string; p_attempt?: string };
        Returns: {
          state: "off" | "pending" | "expired" | "claimed" | "active";
          attempt: string | null;
          dialog_label: string | null;
        } | null;
      };
      claim_max_sim_dialog: { Args: { p_attempt: string; p_mailbox: string }; Returns: boolean };
      max_sim_messages: {
        Args: { p_mailbox: string };
        Returns: { order_id: string; event_date: string }[];
      };
      catalog_shop_options: {
        Args: { p_products: string[] };
        Returns: (ProductLabel & { price_kopecks: number })[];
      };
      remove_shop_review_media: { Args: { p_id: string }; Returns: Json };
      my_shop_options: {
        Args: { p_product: string };
        Returns: Database["public"]["Tables"]["shop_options"]["Row"][];
      };
      save_shop_option: {
        Args: {
          p_id: string;
          p_product: string;
          p_version: number;
          p_details: Json;
          p_active: boolean;
        };
        Returns: string;
      };
      save_shop_fulfillment: {
        Args: {
          p_version: number;
          p_pickup: boolean;
          p_pickup_note: string;
          p_delivery: boolean;
          p_delivery_area: string;
          p_delivery_fee: number;
        };
        Returns: string;
      };
      save_cart_fulfillment: {
        Args: {
          p_version: number;
          p_pickup: boolean;
          p_pickup_note: string;
          p_delivery: boolean;
          p_delivery_area: string;
          p_delivery_fee: number;
          p_carrier: string;
        };
        Returns: string;
      };
      submit_shop_cart: {
        Args: {
          p_user: string;
          p_phone: string;
          p_token: string;
          p_seller: string;
          p_items: Json;
          p_settings_version: number;
          p_day: string;
          p_method: string;
          p_address: string;
        };
        Returns: Json;
      };
      submit_shop_order: {
        Args: {
          p_user: string;
          p_phone: string;
          p_token: string;
          p_option: string;
          p_option_version: number;
          p_settings_version: number;
          p_day: string;
          p_method: string;
          p_address: string;
        };
        Returns: Json;
      };
      start_shop_review: { Args: { p_order: string }; Returns: string | null };
      publish_shop_review: {
        Args: { p_review: string; p_stars: number; p_body: string };
        Returns: string;
      };
      attach_review_media: {
        Args: {
          p_actor: string;
          p_review: string;
          p_id: string;
          p_kind: string;
          p_duration: number | null;
        };
        Returns: string;
      };
      review_media_access: { Args: { p_id: string }; Returns: Json };
      own_review_media: { Args: { p_review: string }; Returns: Json };
      public_shop_reviews: {
        Args: { p_seller: string; p_page?: number; p_kind?: string };
        Returns: Json;
      };
      admin_shop_reviews: { Args: { p_page?: number }; Returns: Json };
      admin_moderate_review: {
        Args: { p_id: string; p_from: string; p_to: string; p_reason: string };
        Returns: string;
      };

      count_material: {
        Args: {
          p_token: string;
          p_kind: string;
          p_name: string;
          p_unit: string;
          p_before: string | null;
          p_actual: string;
          p_reason: string;
        };
        Returns: string;
      };
      use_order_materials: {
        Args: { p_token: string; p_order: string; p_lines: Json };
        Returns: string;
      };
      shopping_plan: { Args: { p_from: string; p_to: string }; Returns: ShoppingPlan };
      order_material_needs: {
        Args: { p_order: string };
        Returns: {
          name: string;
          kind: "ingredient" | "packaging";
          base_unit: "g" | "pc";
          need100: string;
          free100: string;
          held100: string;
          buy100: string;
          stock_known: boolean;
          frozen_known: boolean;
        }[];
      };
      purchase_receipts: { Args: Record<never, never>; Returns: PurchaseRevision[] };
      purchase_stock: {
        Args: Record<never, never>;
        Returns: {
          name: string;
          kind: "ingredient" | "packaging";
          base_unit: "g" | "ml" | "pc";
          quantity100: string;
          unit_kopecks: number | null;
        }[];
      };
      record_purchase: {
        Args: {
          p_token: string;
          p_receipt: string | null;
          p_version: number;
          p_day: string;
          p_kind: string;
          p_name: string;
          p_supplier: string;
          p_packs: number;
          p_unit: string;
          p_size: number;
          p_amount: number;
          p_free: boolean;
          p_reason: string;
        };
        Returns: string;
      };

      reschedule_day: { Args: { p_id: string; p_day: string }; Returns: string };
      reschedule_order: {
        Args: {
          p_id: string;
          p_token: string;
          p_version: number;
          p_day: string;
          p_note: string;
          p_agreed: boolean;
        };
        Returns: string;
      };
      set_day_override: {
        Args: { p_day: string; p_slots: number | null; p_version: number };
        Returns: string;
      };
      booking_day: { Args: { p_slug: string; p_day: string }; Returns: string };
      save_workshop_calendar: {
        Args: {
          p_days: number[];
          p_daily: number | null;
          p_weekly: number | null;
          p_notice: number;
          p_version: number;
        };
        Returns: string;
      };
      add_workshop_vacation: {
        Args: { p_token: string; p_from: string; p_to: string };
        Returns: string;
      };
      cancel_workshop_vacation: { Args: { p_id: string }; Returns: string };
      repeat_order: {
        Args: {
          p_source: string;
          p_token: string;
          p_date: string;
          p_time: string | null;
          p_portions: number | null;
          p_brief: string;
          p_price: number;
          p_terms: string;
        };
        Returns: { code: string; id?: string };
      };
      create_workshop_task: {
        Args: {
          p_token: string;
          p_title: string;
          p_due: string;
          p_kind: string;
          p_link: string | null;
        };
        Returns: string | null;
      };
      change_workshop_task: {
        Args: { p_id: string; p_version: number; p_complete: boolean; p_due: string | null };
        Returns: string;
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
          kind: string;
          previous_date: string | null;
          next_date: string | null;
          price_kopecks: number | null;
          note: string | null;
          created_at: string;
        }[];
      };
      my_customers: { Args: Record<never, never>; Returns: Customer[] };
      save_external_customer: {
        Args: {
          p_id: string | null;
          p_token: string | null;
          p_name: string;
          p_phone: string | null;
          p_contact: string | null;
          p_preferences: string;
          p_version: number | null;
        };
        Returns: string | null;
      };
      create_manual_order: {
        Args: {
          p_token: string;
          p_customer: string | null;
          p_name: string;
          p_phone: string | null;
          p_contact: string | null;
          p_preferences: string;
          p_source: string;
          p_date: string;
          p_time: string | null;
          p_portions: number | null;
          p_brief: string;
          p_price: number | null;
        };
        Returns: string | null;
      };
      save_customer: {
        Args: { p_customer: string; p_name: string; p_preferences: string };
        Returns: boolean;
      };
      my_recipe: { Args: { p_item: string }; Returns: Json };
      costing_recipes: {
        Args: Record<never, never>;
        Returns: {
          id: string;
          title: string;
          weight_grams: number | null;
          price_kopecks: number;
        }[];
      };
      save_order_calculation: {
        Args: {
          p_actor: string;
          p_id: string;
          p_item: string;
          p_version: number;
          p_token: string;
          p_recipe: Json;
          p_input: Json;
          p_snapshot: Json;
          p_note: string;
          p_minimum: number;
          p_price: number;
        };
        Returns: string;
      };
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
          p_version?: number | null;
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
