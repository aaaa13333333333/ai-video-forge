export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      assets: {
        Row: {
          content: string | null
          created_at: string
          id: string
          kind: string
          meta: NonNullable<Json>
          name: string
          path: string | null
          project_id: string | null
          tags: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          kind: string
          meta?: NonNullable<Json>
          name: string
          path?: string | null
          project_id?: string | null
          tags?: string[]
          user_id: string
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          kind?: string
          meta?: NonNullable<Json>
          name?: string
          path?: string | null
          project_id?: string | null
          tags?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_kits: {
        Row: {
          brand_name: string | null
          caption_font: string | null
          caption_style: string | null
          created_at: string
          default_platform: string | null
          default_style: string | null
          default_voice: string | null
          display_font: string | null
          id: string
          intro_text: string | null
          logo_path: string | null
          meta: NonNullable<Json>
          outro_text: string | null
          primary_color: string | null
          secondary_color: string | null
          updated_at: string
          user_id: string
          watermark_opacity: number | null
          watermark_position: string | null
        }
        ComputedFields: never
        Insert: {
          brand_name?: string | null
          caption_font?: string | null
          caption_style?: string | null
          created_at?: string
          default_platform?: string | null
          default_style?: string | null
          default_voice?: string | null
          display_font?: string | null
          id?: string
          intro_text?: string | null
          logo_path?: string | null
          meta?: NonNullable<Json>
          outro_text?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          updated_at?: string
          user_id: string
          watermark_opacity?: number | null
          watermark_position?: string | null
        }
        Update: {
          brand_name?: string | null
          caption_font?: string | null
          caption_style?: string | null
          created_at?: string
          default_platform?: string | null
          default_style?: string | null
          default_voice?: string | null
          display_font?: string | null
          id?: string
          intro_text?: string | null
          logo_path?: string | null
          meta?: NonNullable<Json>
          outro_text?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          updated_at?: string
          user_id?: string
          watermark_opacity?: number | null
          watermark_position?: string | null
        }
        Relationships: []
      }
      clip_candidates: {
        Row: {
          created_at: string
          end_s: number
          hook: string | null
          id: string
          project_id: string
          reject_reason: string | null
          scores: NonNullable<Json>
          start_s: number
          title: string | null
          user_id: string
          viral_score: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_s?: number
          hook?: string | null
          id?: string
          project_id: string
          reject_reason?: string | null
          scores?: NonNullable<Json>
          start_s?: number
          title?: string | null
          user_id: string
          viral_score?: number | null
        }
        Update: {
          created_at?: string
          end_s?: number
          hook?: string | null
          id?: string
          project_id?: string
          reject_reason?: string | null
          scores?: NonNullable<Json>
          start_s?: number
          title?: string | null
          user_id?: string
          viral_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "clip_candidates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      clipping_settings: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          is_preset: boolean
          name: string
          project_id: string | null
          settings: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          is_preset?: boolean
          name?: string
          project_id?: string | null
          settings?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          is_preset?: boolean
          name?: string
          project_id?: string | null
          settings?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clipping_settings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      clips: {
        Row: {
          captions: NonNullable<Json>
          created_at: string
          description: string | null
          end_s: number
          hashtags: string[]
          hook: string | null
          hooks: NonNullable<Json>
          id: string
          idx: number
          platform_meta: NonNullable<Json>
          project_id: string
          reason: string | null
          score: number | null
          scores: NonNullable<Json>
          speaker: string | null
          start_s: number
          status: string
          structure: string | null
          thumbnail_path: string | null
          title: string | null
          user_id: string
          video_path: string | null
          viral_score: number | null
        }
        ComputedFields: never
        Insert: {
          captions?: NonNullable<Json>
          created_at?: string
          description?: string | null
          end_s?: number
          hashtags?: string[]
          hook?: string | null
          hooks?: NonNullable<Json>
          id?: string
          idx?: number
          platform_meta?: NonNullable<Json>
          project_id: string
          reason?: string | null
          score?: number | null
          scores?: NonNullable<Json>
          speaker?: string | null
          start_s?: number
          status?: string
          structure?: string | null
          thumbnail_path?: string | null
          title?: string | null
          user_id: string
          video_path?: string | null
          viral_score?: number | null
        }
        Update: {
          captions?: NonNullable<Json>
          created_at?: string
          description?: string | null
          end_s?: number
          hashtags?: string[]
          hook?: string | null
          hooks?: NonNullable<Json>
          id?: string
          idx?: number
          platform_meta?: NonNullable<Json>
          project_id?: string
          reason?: string | null
          score?: number | null
          scores?: NonNullable<Json>
          speaker?: string | null
          start_s?: number
          status?: string
          structure?: string | null
          thumbnail_path?: string | null
          title?: string | null
          user_id?: string
          video_path?: string | null
          viral_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "clips_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          created_at: string
          error: string | null
          id: string
          progress: number
          project_id: string | null
          provider: string | null
          result: NonNullable<Json>
          status: string
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          progress?: number
          project_id?: string | null
          provider?: string | null
          result?: NonNullable<Json>
          status?: string
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          progress?: number
          project_id?: string | null
          provider?: string | null
          result?: NonNullable<Json>
          status?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_states: {
        Row: {
          created_at: string
          project_id: string | null
          provider: string
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          project_id?: string | null
          provider: string
          state: string
          user_id: string
        }
        Update: {
          created_at?: string
          project_id?: string | null
          provider?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          niche: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
          niche?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          niche?: string | null
        }
        Relationships: []
      }
      projects: {
        Row: {
          caption_style: string | null
          created_at: string
          format: string
          hook: string | null
          id: string
          kind: string
          language: string
          length: string | null
          meta: NonNullable<Json>
          mode: string | null
          music: string | null
          platform: string | null
          prompt: string | null
          script: string | null
          source_path: string | null
          source_url: string | null
          status: string
          style: string | null
          title: string
          tone: string | null
          updated_at: string
          user_id: string
          video_path: string | null
          voice: string | null
        }
        ComputedFields: never
        Insert: {
          caption_style?: string | null
          created_at?: string
          format?: string
          hook?: string | null
          id?: string
          kind?: string
          language?: string
          length?: string | null
          meta?: NonNullable<Json>
          mode?: string | null
          music?: string | null
          platform?: string | null
          prompt?: string | null
          script?: string | null
          source_path?: string | null
          source_url?: string | null
          status?: string
          style?: string | null
          title?: string
          tone?: string | null
          updated_at?: string
          user_id: string
          video_path?: string | null
          voice?: string | null
        }
        Update: {
          caption_style?: string | null
          created_at?: string
          format?: string
          hook?: string | null
          id?: string
          kind?: string
          language?: string
          length?: string | null
          meta?: NonNullable<Json>
          mode?: string | null
          music?: string | null
          platform?: string | null
          prompt?: string | null
          script?: string | null
          source_path?: string | null
          source_url?: string | null
          status?: string
          style?: string | null
          title?: string
          tone?: string | null
          updated_at?: string
          user_id?: string
          video_path?: string | null
          voice?: string | null
        }
        Relationships: []
      }
      publish_posts: {
        Row: {
          caption: string | null
          clip_id: string | null
          created_at: string
          error: string | null
          external_id: string | null
          id: string
          platform: string
          project_id: string | null
          status: string
          updated_at: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          clip_id?: string | null
          created_at?: string
          error?: string | null
          external_id?: string | null
          id?: string
          platform: string
          project_id?: string | null
          status?: string
          updated_at?: string
          url?: string | null
          user_id: string
        }
        Update: {
          caption?: string | null
          clip_id?: string | null
          created_at?: string
          error?: string | null
          external_id?: string | null
          id?: string
          platform?: string
          project_id?: string | null
          status?: string
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "publish_posts_clip_id_fkey"
            columns: ["clip_id"]
            isOneToOne: false
            referencedRelation: "clips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "publish_posts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      scenes: {
        Row: {
          audio_path: string | null
          camera: string | null
          created_at: string
          end_s: number
          id: string
          idx: number
          image_path: string | null
          media_source: string | null
          narration: string | null
          overlay: string | null
          project_id: string
          start_s: number
          transition: string | null
          user_id: string
          video_path: string | null
          visual: string | null
        }
        ComputedFields: never
        Insert: {
          audio_path?: string | null
          camera?: string | null
          created_at?: string
          end_s?: number
          id?: string
          idx?: number
          image_path?: string | null
          media_source?: string | null
          narration?: string | null
          overlay?: string | null
          project_id: string
          start_s?: number
          transition?: string | null
          user_id: string
          video_path?: string | null
          visual?: string | null
        }
        Update: {
          audio_path?: string | null
          camera?: string | null
          created_at?: string
          end_s?: number
          id?: string
          idx?: number
          image_path?: string | null
          media_source?: string | null
          narration?: string | null
          overlay?: string | null
          project_id?: string
          start_s?: number
          transition?: string | null
          user_id?: string
          video_path?: string | null
          visual?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scenes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_posts: {
        Row: {
          campaign: string | null
          clip_id: string | null
          created_at: string
          id: string
          notes: string | null
          platform: string
          project_id: string | null
          scheduled_for: string
          scheduled_time: string | null
          series: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign?: string | null
          clip_id?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          platform?: string
          project_id?: string | null
          scheduled_for: string
          scheduled_time?: string | null
          series?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          campaign?: string | null
          clip_id?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          platform?: string
          project_id?: string | null
          scheduled_for?: string
          scheduled_time?: string | null
          series?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_posts_clip_id_fkey"
            columns: ["clip_id"]
            isOneToOne: false
            referencedRelation: "clips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_posts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      social_accounts: {
        Row: {
          access_token: string
          created_at: string
          expires_at: string | null
          id: string
          open_id: string | null
          provider: string
          refresh_token: string | null
          scopes: string | null
          updated_at: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          expires_at?: string | null
          id?: string
          open_id?: string | null
          provider: string
          refresh_token?: string | null
          scopes?: string | null
          updated_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          access_token?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          open_id?: string | null
          provider?: string
          refresh_token?: string | null
          scopes?: string | null
          updated_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
