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
      inquiries: Table<
        {
          id: string;
          seller_id: string;
          customer_id: string;
          submission_id: string;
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
      product_photos: Table<
        {
          id: string;
          product_id: string;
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
        Args: { p_city: string; p_slug: string; p_name: string; p_about: string | null };
        Returns: string | null;
      };
      review_seller: {
        Args: { p_id: string; p_decision: string; p_comment: string | null };
        Returns: string;
      };
    };
    Enums: {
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
