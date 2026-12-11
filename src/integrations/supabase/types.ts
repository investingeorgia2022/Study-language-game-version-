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
      exchange_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      exchange_matches: {
        Row: {
          created_at: string
          id: string
          last_interaction_at: string
          session_started_at: string | null
          status: string
          user_1_id: string
          user_2_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_interaction_at?: string
          session_started_at?: string | null
          status?: string
          user_1_id: string
          user_2_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_interaction_at?: string
          session_started_at?: string | null
          status?: string
          user_1_id?: string
          user_2_id?: string
        }
        Relationships: []
      }
      exchange_messages: {
        Row: {
          audio_url: string | null
          content: string
          correction: Json | null
          created_at: string
          id: string
          match_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          audio_url?: string | null
          content?: string
          correction?: Json | null
          created_at?: string
          id?: string
          match_id: string
          sender_id: string
        }
        Update: {
          audio_url?: string | null
          content?: string
          correction?: Json | null
          created_at?: string
          id?: string
          match_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_messages_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "exchange_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_profiles: {
        Row: {
          accepts_unsolicited: boolean
          availability_note: string
          avatar_url: string | null
          bio: string
          created_at: string
          display_name: string
          id: string
          interests: string[]
          is_minor: boolean
          is_online: boolean
          last_active_at: string
          level: string
          native_language: string
          target_language: string
          timezone: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepts_unsolicited?: boolean
          availability_note?: string
          avatar_url?: string | null
          bio?: string
          created_at?: string
          display_name: string
          id?: string
          interests?: string[]
          is_minor?: boolean
          is_online?: boolean
          last_active_at?: string
          level?: string
          native_language: string
          target_language: string
          timezone?: string | null
          user_id: string
        }
        Update: {
          accepts_unsolicited?: boolean
          availability_note?: string
          avatar_url?: string | null
          bio?: string
          created_at?: string
          display_name?: string
          id?: string
          interests?: string[]
          is_minor?: boolean
          is_online?: boolean
          last_active_at?: string
          level?: string
          native_language?: string
          target_language?: string
          timezone?: string | null
          user_id?: string
        }
        Relationships: []
      }
      exchange_reports: {
        Row: {
          created_at: string
          details: string
          id: string
          match_id: string | null
          reason: string
          reported_id: string
          reporter_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string
          id?: string
          match_id?: string | null
          reason: string
          reported_id: string
          reporter_id: string
        }
        Update: {
          created_at?: string
          details?: string
          id?: string
          match_id?: string | null
          reason?: string
          reported_id?: string
          reporter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_reports_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "exchange_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_reviews: {
        Row: {
          badges: string[]
          comment: string
          created_at: string
          id: string
          match_id: string
          rating: number | null
          reviewee_id: string
          reviewer_id: string
        }
        ComputedFields: never
        Insert: {
          badges?: string[]
          comment?: string
          created_at?: string
          id?: string
          match_id: string
          rating?: number | null
          reviewee_id: string
          reviewer_id: string
        }
        Update: {
          badges?: string[]
          comment?: string
          created_at?: string
          id?: string
          match_id?: string
          rating?: number | null
          reviewee_id?: string
          reviewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_reviews_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "exchange_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_sessions: {
        Row: {
          agenda: Json
          ai_provider_label: string
          challenge_prompt: string
          created_at: string
          created_by: string
          creator_timezone: string
          ended_at: string | null
          goal: string
          id: string
          match_id: string
          partner_timezone: string
          retention_policy: string
          scheduled_for: string | null
          started_at: string | null
          starter_questions: Json
          status: string
          topic_key: string
          topic_title: string
          updated_at: string
          vocab_preview: Json
        }
        ComputedFields: never
        Insert: {
          agenda?: Json
          ai_provider_label?: string
          challenge_prompt?: string
          created_at?: string
          created_by: string
          creator_timezone?: string
          ended_at?: string | null
          goal?: string
          id?: string
          match_id: string
          partner_timezone?: string
          retention_policy?: string
          scheduled_for?: string | null
          started_at?: string | null
          starter_questions?: Json
          status?: string
          topic_key?: string
          topic_title?: string
          updated_at?: string
          vocab_preview?: Json
        }
        Update: {
          agenda?: Json
          ai_provider_label?: string
          challenge_prompt?: string
          created_at?: string
          created_by?: string
          creator_timezone?: string
          ended_at?: string | null
          goal?: string
          id?: string
          match_id?: string
          partner_timezone?: string
          retention_policy?: string
          scheduled_for?: string | null
          started_at?: string | null
          starter_questions?: Json
          status?: string
          topic_key?: string
          topic_title?: string
          updated_at?: string
          vocab_preview?: Json
        }
        Relationships: [
          {
            foreignKeyName: "exchange_sessions_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "exchange_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_session_consents: {
        Row: {
          consent_status: string
          disclosed_provider: string
          process_text: boolean
          process_voice: boolean
          responded_at: string | null
          retention_disclosure: string
          session_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_status?: string
          disclosed_provider?: string
          process_text?: boolean
          process_voice?: boolean
          responded_at?: string | null
          retention_disclosure?: string
          session_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          consent_status?: string
          disclosed_provider?: string
          process_text?: boolean
          process_voice?: boolean
          responded_at?: string | null
          retention_disclosure?: string
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_session_consents_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exchange_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_session_notes: {
        Row: {
          prep_notes: string
          reflection_next_goal: string
          reflection_was_hard: string
          reflection_what_went_well: string
          self_rating: number | null
          session_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          prep_notes?: string
          reflection_next_goal?: string
          reflection_was_hard?: string
          reflection_what_went_well?: string
          self_rating?: number | null
          session_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          prep_notes?: string
          reflection_next_goal?: string
          reflection_was_hard?: string
          reflection_what_went_well?: string
          self_rating?: number | null
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_session_notes_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exchange_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_feedback_reports: {
        Row: {
          created_at: string
          id: string
          match_id: string
          mode: string
          owner_id: string
          report_payload: Json
          session_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          match_id: string
          mode: string
          owner_id: string
          report_payload: Json
          session_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          match_id?: string
          mode?: string
          owner_id?: string
          report_payload?: Json
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_feedback_reports_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "exchange_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exchange_feedback_reports_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exchange_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_shared_highlights: {
        Row: {
          author_id: string
          created_at: string
          id: string
          match_id: string
          session_id: string
          shared_phrases: Json
          summary_text: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          id?: string
          match_id: string
          session_id: string
          shared_phrases?: Json
          summary_text: string
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          match_id?: string
          session_id?: string
          shared_phrases?: Json
          summary_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_shared_highlights_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "exchange_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exchange_shared_highlights_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exchange_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_audit_events: {
        Row: {
          actor_id: string
          created_at: string
          event_type: string
          id: string
          match_id: string | null
          metadata: Json
          session_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          event_type: string
          id?: string
          match_id?: string | null
          metadata?: Json
          session_id?: string | null
        }
        Update: {
          actor_id?: string
          created_at?: string
          event_type?: string
          id?: string
          match_id?: string | null
          metadata?: Json
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exchange_audit_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "exchange_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exchange_audit_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exchange_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_circle_members: {
        Row: {
          circle_id: string
          joined_at: string
          name: string
          progress: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          joined_at?: string
          name: string
          progress?: number
          user_id: string
        }
        Update: {
          circle_id?: string
          joined_at?: string
          name?: string
          progress?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reading_circle_members_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "reading_circles"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_circle_notes: {
        Row: {
          body: string
          circle_id: string
          created_at: string
          id: string
          quote: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          circle_id: string
          created_at?: string
          id?: string
          quote?: string
          user_id: string
        }
        Update: {
          body?: string
          circle_id?: string
          created_at?: string
          id?: string
          quote?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reading_circle_notes_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "reading_circles"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_circles: {
        Row: {
          created_at: string
          id: string
          invite_code: string
          owner_id: string
          text: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invite_code?: string
          owner_id: string
          text: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          invite_code?: string
          owner_id?: string
          text?: string
          title?: string
        }
        Relationships: []
      }
      life_sources: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          title: string
          source_type: string
          source_lang: string
          lang_confidence: number
          target_lang: string
          raw_text: string
          corrected_text: string
          uncertain_spans: Json
          extraction_version: number
          extraction_status: string
          storage_path: string | null
          retention_policy: string
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          title: string
          source_type: string
          source_lang: string
          lang_confidence?: number
          target_lang: string
          raw_text: string
          corrected_text: string
          uncertain_spans?: Json
          extraction_version?: number
          extraction_status?: string
          storage_path?: string | null
          retention_policy?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          title?: string
          source_type?: string
          source_lang?: string
          lang_confidence?: number
          target_lang?: string
          raw_text?: string
          corrected_text?: string
          uncertain_spans?: Json
          extraction_version?: number
          extraction_status?: string
          storage_path?: string | null
          retention_policy?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      life_lessons: {
        Row: {
          id: string
          source_id: string
          owner_id: string
          target_lang: string
          level: string
          length_pref: string
          emphasis: string
          idempotency_key: string
          context_summary: string
          lesson_payload: Json
          adapted_text: string | null
          status: string
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          source_id: string
          owner_id: string
          target_lang: string
          level: string
          length_pref?: string
          emphasis?: string
          idempotency_key: string
          context_summary?: string
          lesson_payload: Json
          adapted_text?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          source_id?: string
          owner_id?: string
          target_lang?: string
          level?: string
          length_pref?: string
          emphasis?: string
          idempotency_key?: string
          context_summary?: string
          lesson_payload?: Json
          adapted_text?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "life_lessons_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "life_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      life_lesson_links: {
        Row: {
          id: string
          lesson_id: string
          owner_id: string
          vocab_key: string
          activity_type: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          lesson_id: string
          owner_id: string
          vocab_key: string
          activity_type?: string
          created_at?: string
        }
        Update: {
          id?: string
          lesson_id?: string
          owner_id?: string
          vocab_key?: string
          activity_type?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "life_lesson_links_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "life_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      life_lesson_events: {
        Row: {
          id: string
          lesson_id: string
          owner_id: string
          event_type: string
          section_key: string | null
          payload: Json
          created_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          lesson_id: string
          owner_id: string
          event_type: string
          section_key?: string | null
          payload?: Json
          created_at?: string
        }
        Update: {
          id?: string
          lesson_id?: string
          owner_id?: string
          event_type?: string
          section_key?: string | null
          payload?: Json
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "life_lesson_events_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "life_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_events: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          client_event_id: string
          target_lang: string
          skill: string
          event_kind: string
          source: string
          score: number | null
          passed: boolean | null
          item_id: string | null
          conditions: Json
          summary: string | null
          occurred_at: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          client_event_id: string
          target_lang: string
          skill: string
          event_kind: string
          source: string
          score?: number | null
          passed?: boolean | null
          item_id?: string | null
          conditions?: Json
          summary?: string | null
          occurred_at?: string
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          client_event_id?: string
          target_lang?: string
          skill?: string
          event_kind?: string
          source?: string
          score?: number | null
          passed?: boolean | null
          item_id?: string | null
          conditions?: Json
          summary?: string | null
          occurred_at?: string
          created_at?: string
        }
        Relationships: []
      }
      learner_intelligence_profiles: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          self_reported_level: string
          self_reported_updated_at: string | null
          learning_goal: string
          available_minutes: number
          focus_skills: string[]
          dismissed_recs: string[]
          snoozed_recs: Json
          accessibility_prefs: Json
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          self_reported_level?: string
          self_reported_updated_at?: string | null
          learning_goal?: string
          available_minutes?: number
          focus_skills?: string[]
          dismissed_recs?: string[]
          snoozed_recs?: Json
          accessibility_prefs?: Json
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          self_reported_level?: string
          self_reported_updated_at?: string | null
          learning_goal?: string
          available_minutes?: number
          focus_skills?: string[]
          dismissed_recs?: string[]
          snoozed_recs?: Json
          accessibility_prefs?: Json
          updated_at?: string
        }
        Relationships: []
      }
      tutor_memories: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          client_memory_id: string
          category: string
          origin: string
          content: string
          reason: string
          target_lang: string
          paused: boolean
          expires_at: string | null
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          client_memory_id: string
          category: string
          origin: string
          content: string
          reason: string
          target_lang: string
          paused?: boolean
          expires_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          client_memory_id?: string
          category?: string
          origin?: string
          content?: string
          reason?: string
          target_lang?: string
          paused?: boolean
          expires_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      tutor_sessions: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          client_session_id: string
          target_lang: string
          native_lang: string
          level: string
          mode: string
          topic: string
          goal: string
          correction_pref: string
          status: string
          messages: Json
          summary_payload: Json | null
          summary_idempotency_key: string | null
          started_at: string
          ended_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          client_session_id: string
          target_lang: string
          native_lang: string
          level: string
          mode: string
          topic?: string
          goal?: string
          correction_pref?: string
          status?: string
          messages?: Json
          summary_payload?: Json | null
          summary_idempotency_key?: string | null
          started_at?: string
          ended_at?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          client_session_id?: string
          target_lang?: string
          native_lang?: string
          level?: string
          mode?: string
          topic?: string
          goal?: string
          correction_pref?: string
          status?: string
          messages?: Json
          summary_payload?: Json | null
          summary_idempotency_key?: string | null
          started_at?: string
          ended_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tutor_feedback: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          session_id: string
          message_id: string
          reason: string
          details: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          session_id: string
          message_id: string
          reason: string
          details?: string
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          session_id?: string
          message_id?: string
          reason?: string
          details?: string
          created_at?: string
        }
        Relationships: []
      }
      app_admins: {
        Row: {
          user_id: string
          role: string
          granted_by: string | null
          note: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
          role?: string
          granted_by?: string | null
          note?: string
          created_at?: string
        }
        Update: {
          user_id?: string
          role?: string
          granted_by?: string | null
          note?: string
          created_at?: string
        }
        Relationships: []
      }
      ai_provider_settings: {
        Row: {
          id: string
          provider: string
          encrypted_api_key: string | null
          key_hint: string | null
          key_updated_at: string | null
          generation_model: string
          transcription_model: string
          last_test_status: string | null
          last_test_at: string | null
          last_test_message: string | null
          last_generation_test: Json | null
          last_transcription_test: Json | null
          updated_by: string | null
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          provider?: string
          encrypted_api_key?: string | null
          key_hint?: string | null
          key_updated_at?: string | null
          generation_model?: string
          transcription_model?: string
          last_test_status?: string | null
          last_test_at?: string | null
          last_test_message?: string | null
          last_generation_test?: Json | null
          last_transcription_test?: Json | null
          updated_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          provider?: string
          encrypted_api_key?: string | null
          key_hint?: string | null
          key_updated_at?: string | null
          generation_model?: string
          transcription_model?: string
          last_test_status?: string | null
          last_test_at?: string | null
          last_test_message?: string | null
          last_generation_test?: Json | null
          last_transcription_test?: Json | null
          updated_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      mission_attempts: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          client_attempt_id: string
          mission_id: string
          target_lang: string
          difficulty: string
          evaluation_mode: string
          status: string
          current_step_id: string
          step_states: Json
          transcript: Json
          hints_used: number
          retries_count: number
          score: number | null
          independent_pass: boolean
          simulation_only: boolean
          reflection_note: string
          real_world_self_report: Json | null
          started_at: string
          completed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          client_attempt_id: string
          mission_id: string
          target_lang: string
          difficulty?: string
          evaluation_mode?: string
          status?: string
          current_step_id: string
          step_states?: Json
          transcript?: Json
          hints_used?: number
          retries_count?: number
          score?: number | null
          independent_pass?: boolean
          simulation_only?: boolean
          reflection_note?: string
          real_world_self_report?: Json | null
          started_at?: string
          completed_at?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          client_attempt_id?: string
          mission_id?: string
          target_lang?: string
          difficulty?: string
          evaluation_mode?: string
          status?: string
          current_step_id?: string
          step_states?: Json
          transcript?: Json
          hints_used?: number
          retries_count?: number
          score?: number | null
          independent_pass?: boolean
          simulation_only?: boolean
          reflection_note?: string
          real_world_self_report?: Json | null
          started_at?: string
          completed_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      mission_reward_claims: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          mission_id: string
          attempt_id: string
          claim_period_key: string
          xp_awarded: number
          mastery_tier: string
          claimed_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          mission_id: string
          attempt_id: string
          claim_period_key: string
          xp_awarded: number
          mastery_tier: string
          claimed_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          mission_id?: string
          attempt_id?: string
          claim_period_key?: string
          xp_awarded?: number
          mastery_tier?: string
          claimed_at?: string
        }
        Relationships: []
      }
      mission_preferences: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          dismissed_mission_ids: string[]
          preferred_challenge: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          dismissed_mission_ids?: string[]
          preferred_challenge?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          dismissed_mission_ids?: string[]
          preferred_challenge?: string
          updated_at?: string
        }
        Relationships: []
      }
      language_passports: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          display_name: string
          avatar_url: string | null
          headline: string
          target_languages: string[]
          selected_sample_ids: string[]
          next_goals: string[]
          visibility_defaults: Json
          methodology_version: string
          cefr_mapping_note: string
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          display_name?: string
          avatar_url?: string | null
          headline?: string
          target_languages?: string[]
          selected_sample_ids?: string[]
          next_goals?: string[]
          visibility_defaults?: Json
          methodology_version?: string
          cefr_mapping_note?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          display_name?: string
          avatar_url?: string | null
          headline?: string
          target_languages?: string[]
          selected_sample_ids?: string[]
          next_goals?: string[]
          visibility_defaults?: Json
          methodology_version?: string
          cefr_mapping_note?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      passport_evidence_snapshots: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          source_key: string
          target_lang: string
          skill: string
          category: string
          claim_origin: string
          assistance_level: string
          task_context: string
          assessment_method: string
          result_summary: string
          score: number | null
          passed: boolean | null
          confidence: string
          limitations: string
          rubric_version: string
          model_version: string | null
          source_route: string | null
          sample_excerpt: string | null
          occurred_at: string
          snapshot_version: number
          created_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          source_key: string
          target_lang: string
          skill: string
          category: string
          claim_origin: string
          assistance_level: string
          task_context: string
          assessment_method: string
          result_summary: string
          score?: number | null
          passed?: boolean | null
          confidence: string
          limitations: string
          rubric_version?: string
          model_version?: string | null
          source_route?: string | null
          sample_excerpt?: string | null
          occurred_at: string
          snapshot_version?: number
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          source_key?: string
          target_lang?: string
          skill?: string
          category?: string
          claim_origin?: string
          assistance_level?: string
          task_context?: string
          assessment_method?: string
          result_summary?: string
          score?: number | null
          passed?: boolean | null
          confidence?: string
          limitations?: string
          rubric_version?: string
          model_version?: string | null
          source_route?: string | null
          sample_excerpt?: string | null
          occurred_at?: string
          snapshot_version?: number
          created_at?: string
        }
        Relationships: []
      }
      passport_appeals: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          evidence_source_key: string
          reason: string
          explanation: string
          status: string
          exclude_from_summary: boolean
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          evidence_source_key: string
          reason: string
          explanation: string
          status?: string
          exclude_from_summary?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          evidence_source_key?: string
          reason?: string
          explanation?: string
          status?: string
          exclude_from_summary?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      passport_share_links: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          token_hash: string
          token_prefix: string
          label: string
          scope: Json
          passcode_hash: string | null
          snapshot_payload: Json
          expires_at: string
          revoked_at: string | null
          last_accessed_at: string | null
          access_count: number
          created_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          token_hash: string
          token_prefix: string
          label?: string
          scope: Json
          passcode_hash?: string | null
          snapshot_payload: Json
          expires_at: string
          revoked_at?: string | null
          last_accessed_at?: string | null
          access_count?: number
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          token_hash?: string
          token_prefix?: string
          label?: string
          scope?: Json
          passcode_hash?: string | null
          snapshot_payload?: Json
          expires_at?: string
          revoked_at?: string | null
          last_accessed_at?: string | null
          access_count?: number
          created_at?: string
        }
        Relationships: []
      }
      passport_share_access_logs: {
        Row: {
          id: string
          share_link_id: string
          owner_id: string
          outcome: string
          viewer_hint: string
          accessed_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          share_link_id: string
          owner_id: string
          outcome: string
          viewer_hint?: string
          accessed_at?: string
        }
        Update: {
          id?: string
          share_link_id?: string
          owner_id?: string
          outcome?: string
          viewer_hint?: string
          accessed_at?: string
        }
        Relationships: []
      }
      learning_courses: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          learning_lang: string
          explanation_lang: string
          status: string
          origin: string
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          learning_lang: string
          explanation_lang: string
          status?: string
          origin?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          learning_lang?: string
          explanation_lang?: string
          status?: string
          origin?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          owner_id: string
          interface_lang: string
          default_explanation_lang: string
          active_course_id: string | null
          onboarding_completed: boolean
          migration_version: number
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          owner_id: string
          interface_lang?: string
          default_explanation_lang?: string
          active_course_id?: string | null
          onboarding_completed?: boolean
          migration_version?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          owner_id?: string
          interface_lang?: string
          default_explanation_lang?: string
          active_course_id?: string | null
          onboarding_completed?: boolean
          migration_version?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_progress: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          xp: number
          days: Json
          badges: Json
          roots: Json
          missions: Json
          updated_at_ms: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          xp?: number
          days?: Json
          badges?: Json
          roots?: Json
          missions?: Json
          updated_at_ms?: number
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          xp?: number
          days?: Json
          badges?: Json
          roots?: Json
          missions?: Json
          updated_at_ms?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_vocabulary: {
        Row: {
          id: string
          owner_id: string
          profile_id: string
          item_id: string
          word: string
          lemma: string | null
          meaning: string
          ctx: string | null
          pos: string | null
          note: string | null
          src: string
          target: string
          source: string
          example: string | null
          status: string
          ef: number
          interval_days: number
          reps: number
          due_at: number
          created_at_ms: number
          last_reviewed_at_ms: number | null
          last_review_mode: string | null
          last_confidence: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          profile_id?: string
          item_id: string
          word: string
          lemma?: string | null
          meaning: string
          ctx?: string | null
          pos?: string | null
          note?: string | null
          src: string
          target: string
          source?: string
          example?: string | null
          status?: string
          ef?: number
          interval_days?: number
          reps?: number
          due_at: number
          created_at_ms: number
          last_reviewed_at_ms?: number | null
          last_review_mode?: string | null
          last_confidence?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          profile_id?: string
          item_id?: string
          word?: string
          lemma?: string | null
          meaning?: string
          ctx?: string | null
          pos?: string | null
          note?: string | null
          src?: string
          target?: string
          source?: string
          example?: string | null
          status?: string
          ef?: number
          interval_days?: number
          reps?: number
          due_at?: number
          created_at_ms?: number
          last_reviewed_at_ms?: number | null
          last_review_mode?: string | null
          last_confidence?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      game_profiles: {
        Row: {
          owner_id: string
          display_name: string
          avatar_badge: string
          xp: number
          coins: number
          level: number
          stars: number
          streak: number
          last_played_date: string | null
          daily_missions_completed: number
          total_correct: number
          total_answered: number
          best_combo: number
          bosses_defeated: number
          selected_island: string
          daily_state: Json
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          owner_id: string
          display_name?: string
          avatar_badge?: string
          xp?: number
          coins?: number
          level?: number
          stars?: number
          streak?: number
          last_played_date?: string | null
          daily_missions_completed?: number
          total_correct?: number
          total_answered?: number
          best_combo?: number
          bosses_defeated?: number
          selected_island?: string
          daily_state?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          owner_id?: string
          display_name?: string
          avatar_badge?: string
          xp?: number
          coins?: number
          level?: number
          stars?: number
          streak?: number
          last_played_date?: string | null
          daily_missions_completed?: number
          total_correct?: number
          total_answered?: number
          best_combo?: number
          bosses_defeated?: number
          selected_island?: string
          daily_state?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      game_progress: {
        Row: {
          id: string
          owner_id: string
          course_lang: string
          island_id: string
          mission_id: string
          mode: string
          stars: number
          best_score: number
          attempts: number
          last_played_at: string
          completed_at: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          course_lang: string
          island_id: string
          mission_id: string
          mode: string
          stars?: number
          best_score?: number
          attempts?: number
          last_played_at?: string
          completed_at?: string | null
        }
        Update: {
          id?: string
          owner_id?: string
          course_lang?: string
          island_id?: string
          mission_id?: string
          mode?: string
          stars?: number
          best_score?: number
          attempts?: number
          last_played_at?: string
          completed_at?: string | null
        }
        Relationships: []
      }
      game_achievements: {
        Row: {
          id: string
          owner_id: string
          achievement_id: string
          reward_coins: number
          unlocked_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id: string
          achievement_id: string
          reward_coins?: number
          unlocked_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          achievement_id?: string
          reward_coins?: number
          unlocked_at?: string
        }
        Relationships: []
      }
      game_matches: {
        Row: {
          id: string
          invite_code: string
          host_id: string
          learning_lang: string
          explanation_lang: string
          island_id: string
          status: string
          question_prompts: Json
          question_count: number
          max_players: number
          countdown_started_at: string | null
          started_at: string | null
          finished_at: string | null
          winner_user_id: string | null
          rematch_from_id: string | null
          next_match_id: string | null
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          invite_code: string
          host_id: string
          learning_lang: string
          explanation_lang: string
          island_id?: string
          status?: string
          question_prompts?: Json
          question_count?: number
          max_players?: number
          countdown_started_at?: string | null
          started_at?: string | null
          finished_at?: string | null
          winner_user_id?: string | null
          rematch_from_id?: string | null
          next_match_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          invite_code?: string
          host_id?: string
          learning_lang?: string
          explanation_lang?: string
          island_id?: string
          status?: string
          question_prompts?: Json
          question_count?: number
          max_players?: number
          countdown_started_at?: string | null
          started_at?: string | null
          finished_at?: string | null
          winner_user_id?: string | null
          rematch_from_id?: string | null
          next_match_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      game_match_keys: {
        Row: {
          match_id: string
          answers: Json
          created_at: string
        }
        ComputedFields: never
        Insert: {
          match_id: string
          answers?: Json
          created_at?: string
        }
        Update: {
          match_id?: string
          answers?: Json
          created_at?: string
        }
        Relationships: []
      }
      game_match_players: {
        Row: {
          id: string
          match_id: string
          user_id: string
          display_name: string
          avatar_badge: string
          is_ready: boolean
          score: number
          correct_count: number
          streak: number
          best_streak: number
          answered_count: number
          finished_at: string | null
          reward_claimed: boolean
          joined_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          match_id: string
          user_id: string
          display_name: string
          avatar_badge?: string
          is_ready?: boolean
          score?: number
          correct_count?: number
          streak?: number
          best_streak?: number
          answered_count?: number
          finished_at?: string | null
          reward_claimed?: boolean
          joined_at?: string
        }
        Update: {
          id?: string
          match_id?: string
          user_id?: string
          display_name?: string
          avatar_badge?: string
          is_ready?: boolean
          score?: number
          correct_count?: number
          streak?: number
          best_streak?: number
          answered_count?: number
          finished_at?: string | null
          reward_claimed?: boolean
          joined_at?: string
        }
        Relationships: []
      }
      game_match_answers: {
        Row: {
          id: string
          match_id: string
          user_id: string
          question_index: number
          selected_choice: string
          is_correct: boolean
          response_ms: number
          points_awarded: number
          answered_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          match_id: string
          user_id: string
          question_index: number
          selected_choice: string
          is_correct: boolean
          response_ms: number
          points_awarded?: number
          answered_at?: string
        }
        Update: {
          id?: string
          match_id?: string
          user_id?: string
          question_index?: number
          selected_choice?: string
          is_correct?: boolean
          response_ms?: number
          points_awarded?: number
          answered_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      complete_mission_and_claim_reward: {
        Args: {
          _owner_id: string
          _profile_id: string
          _client_attempt_id: string
          _mission_id: string
          _target_lang: string
          _difficulty: string
          _evaluation_mode: string
          _current_step_id: string
          _completed_step_ids: string[]
          _step_states: Json
          _transcript: Json
          _hints_used: number
          _retries_count: number
          _score: number
          _reflection_note: string
          _real_world_self_report: Json | null
          _started_at: string
          _completed_at: string
          _claim_period_key: string
          _mastery_tier: string
          _required_step_ids: string[]
        }
        Returns: {
          already_claimed: boolean
          xp_awarded: number
          mastery_tier: string
          claim_period_key: string
        }[]
      }
      correct_exchange_message: {
        Args: { _corrected: string; _explanation: string; _message: string }
        Returns: undefined
      }
      exchange_blocked: { Args: { _a: string; _b: string }; Returns: boolean }
      exchange_in_match: {
        Args: { _match: string; _uid: string }
        Returns: boolean
      }
      exchange_in_match_text: {
        Args: { _match: string; _uid: string }
        Returns: boolean
      }
      exchange_in_session: {
        Args: { _session: string; _uid: string }
        Returns: boolean
      }
      exchange_is_minor: { Args: { _uid: string }; Returns: boolean }
      exchange_quick_match: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      exchange_ratings: {
        Args: { _ids: string[] }
        Returns: {
          avg_rating: number
          reviews: number
          user_id: string
        }[]
      }
      create_reading_circle: {
        Args: { _display_name: string; _text: string; _title: string }
        Returns: string
      }
      get_reading_circle_invite: {
        Args: { _circle_id: string }
        Returns: {
          invite_code: string
          invite_expires_at: string | null
          invite_revoked_at: string | null
        }[]
      }
      is_game_match_participant: {
        Args: { p_match_id: string }
        Returns: boolean
      }
      is_reading_circle_owner: {
        Args: { _circle: string; _uid: string }
        Returns: boolean
      }
      join_reading_circle: {
        Args: { code: string; display_name: string }
        Returns: string
      }
      my_reading_circles: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      record_passport_share_access: {
        Args: {
          _accessed_at?: string
          _increment_count: boolean
          _outcome: string
          _owner_id: string
          _share_link_id: string
          _viewer_hint: string
        }
        Returns: {
          access_count: number
          last_accessed_at: string
        }[]
      }
      remove_reading_circle_member: {
        Args: { _circle_id: string; _member_user_id: string }
        Returns: undefined
      }
      revoke_reading_circle_invite: {
        Args: { _circle_id: string }
        Returns: undefined
      }
      rotate_reading_circle_invite: {
        Args: { _circle_id: string; _expires_at?: string | null }
        Returns: {
          invite_code: string
          invite_expires_at: string | null
        }[]
      }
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
