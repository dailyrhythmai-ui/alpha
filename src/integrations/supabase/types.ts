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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      agent_daily_metrics: {
        Row: {
          agent_key: string
          computed_at: string
          created_at: string
          formula_version: string
          id: string
          log_date: string
          metrics: Json
          organisation_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          agent_key: string
          computed_at?: string
          created_at?: string
          formula_version?: string
          id?: string
          log_date: string
          metrics?: Json
          organisation_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_key?: string
          computed_at?: string
          created_at?: string
          formula_version?: string
          id?: string
          log_date?: string
          metrics?: Json
          organisation_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agent_knowledge_sources: {
        Row: {
          agent_key: string
          config: Json
          created_at: string
          id: string
          kind: string
          organisation_id: string
          refreshed_at: string | null
          source_key: string
          status: string
          updated_at: string
        }
        Insert: {
          agent_key: string
          config?: Json
          created_at?: string
          id?: string
          kind: string
          organisation_id: string
          refreshed_at?: string | null
          source_key: string
          status?: string
          updated_at?: string
        }
        Update: {
          agent_key?: string
          config?: Json
          created_at?: string
          id?: string
          kind?: string
          organisation_id?: string
          refreshed_at?: string | null
          source_key?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      agent_provider_links: {
        Row: {
          agent_id: string
          agent_key: string
          created_at: string
          external_agent_id: string | null
          external_phone_number_id: string | null
          external_project_id: string | null
          external_voice_id: string | null
          id: string
          metadata: Json
          organisation_id: string | null
          provider: string
          status: string
          text_external_agent_id: string | null
          updated_at: string
        }
        Insert: {
          agent_id: string
          agent_key: string
          created_at?: string
          external_agent_id?: string | null
          external_phone_number_id?: string | null
          external_project_id?: string | null
          external_voice_id?: string | null
          id?: string
          metadata?: Json
          organisation_id?: string | null
          provider: string
          status?: string
          text_external_agent_id?: string | null
          updated_at?: string
        }
        Update: {
          agent_id?: string
          agent_key?: string
          created_at?: string
          external_agent_id?: string | null
          external_phone_number_id?: string | null
          external_project_id?: string | null
          external_voice_id?: string | null
          id?: string
          metadata?: Json
          organisation_id?: string | null
          provider?: string
          status?: string
          text_external_agent_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      agent_routine_runs: {
        Row: {
          channel: string
          created_at: string
          dispatched_at: string | null
          error: string | null
          id: string
          metadata: Json
          organisation_id: string
          provider: string | null
          provider_message_id: string | null
          routine_id: string | null
          scheduled_for: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          channel: string
          created_at?: string
          dispatched_at?: string | null
          error?: string | null
          id?: string
          metadata?: Json
          organisation_id: string
          provider?: string | null
          provider_message_id?: string | null
          routine_id?: string | null
          scheduled_for?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          dispatched_at?: string | null
          error?: string | null
          id?: string
          metadata?: Json
          organisation_id?: string
          provider?: string | null
          provider_message_id?: string | null
          routine_id?: string | null
          scheduled_for?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_reminder_runs_support_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "agent_routines"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_routines: {
        Row: {
          agent_key: string
          channel: string
          context: string
          context_key: string | null
          created_at: string
          custom_text: string | null
          id: string
          metadata: Json
          next_run_at: string | null
          organisation_id: string
          phone_number: string | null
          routine_key: string
          scheduled_time: string | null
          status: string
          timezone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          agent_key?: string
          channel?: string
          context?: string
          context_key?: string | null
          created_at?: string
          custom_text?: string | null
          id?: string
          metadata?: Json
          next_run_at?: string | null
          organisation_id: string
          phone_number?: string | null
          routine_key: string
          scheduled_time?: string | null
          status?: string
          timezone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_key?: string
          channel?: string
          context?: string
          context_key?: string | null
          created_at?: string
          custom_text?: string | null
          id?: string
          metadata?: Json
          next_run_at?: string | null
          organisation_id?: string
          phone_number?: string | null
          routine_key?: string
          scheduled_time?: string | null
          status?: string
          timezone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agent_runtime_configs: {
        Row: {
          agent_id: string
          agent_key: string
          config_json: Json
          created_at: string
          id: string
          is_active: boolean
          llm_model: string | null
          llm_provider: string | null
          organisation_id: string | null
          primary_provider: string
          realtime_provider: string | null
          runtime_key: string
          runtime_mode: string
          stt_provider: string | null
          system_prompt: string | null
          tool_provider: string | null
          tts_provider: string | null
          tts_voice_id: string | null
          updated_at: string
        }
        Insert: {
          agent_id: string
          agent_key: string
          config_json?: Json
          created_at?: string
          id?: string
          is_active?: boolean
          llm_model?: string | null
          llm_provider?: string | null
          organisation_id?: string | null
          primary_provider: string
          realtime_provider?: string | null
          runtime_key: string
          runtime_mode: string
          stt_provider?: string | null
          system_prompt?: string | null
          tool_provider?: string | null
          tts_provider?: string | null
          tts_voice_id?: string | null
          updated_at?: string
        }
        Update: {
          agent_id?: string
          agent_key?: string
          config_json?: Json
          created_at?: string
          id?: string
          is_active?: boolean
          llm_model?: string | null
          llm_provider?: string | null
          organisation_id?: string | null
          primary_provider?: string
          realtime_provider?: string | null
          runtime_key?: string
          runtime_mode?: string
          stt_provider?: string | null
          system_prompt?: string | null
          tool_provider?: string | null
          tts_provider?: string | null
          tts_voice_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      agent_sessions: {
        Row: {
          agent_key: string
          channel: string
          context: string
          created_at: string
          ended_at: string | null
          id: string
          metadata: Json
          organisation_id: string
          provider: string | null
          provider_session_id: string | null
          routine_id: string | null
          routine_key: string | null
          routine_run_id: string | null
          session_key: string | null
          started_at: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          agent_key?: string
          channel?: string
          context?: string
          created_at?: string
          ended_at?: string | null
          id?: string
          metadata?: Json
          organisation_id: string
          provider?: string | null
          provider_session_id?: string | null
          routine_id?: string | null
          routine_key?: string | null
          routine_run_id?: string | null
          session_key?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_key?: string
          channel?: string
          context?: string
          created_at?: string
          ended_at?: string | null
          id?: string
          metadata?: Json
          organisation_id?: string
          provider?: string | null
          provider_session_id?: string | null
          routine_id?: string | null
          routine_key?: string | null
          routine_run_id?: string | null
          session_key?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agent_tool_calls: {
        Row: {
          agent_id: string | null
          agent_key: string
          completed_at: string | null
          created_at: string
          error_message: string | null
          handler_key: string | null
          id: string
          input_json: Json
          log_id: string | null
          organisation_id: string
          output_json: Json
          provider: string
          provider_session_id: string | null
          session_id: string | null
          started_at: string | null
          status: string
          tool_key: string
          user_id: string
        }
        Insert: {
          agent_id?: string | null
          agent_key: string
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          handler_key?: string | null
          id?: string
          input_json?: Json
          log_id?: string | null
          organisation_id: string
          output_json?: Json
          provider: string
          provider_session_id?: string | null
          session_id?: string | null
          started_at?: string | null
          status: string
          tool_key: string
          user_id: string
        }
        Update: {
          agent_id?: string | null
          agent_key?: string
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          handler_key?: string | null
          id?: string
          input_json?: Json
          log_id?: string | null
          organisation_id?: string
          output_json?: Json
          provider?: string
          provider_session_id?: string | null
          session_id?: string | null
          started_at?: string | null
          status?: string
          tool_key?: string
          user_id?: string
        }
        Relationships: []
      }
      agents: {
        Row: {
          agent_type: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          key: string
          name: string
          orb_variant: string | null
          persona_summary: string | null
          role: string
          status: string
          tagline: string | null
          tier: string | null
          updated_at: string
        }
        Insert: {
          agent_type: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          key: string
          name: string
          orb_variant?: string | null
          persona_summary?: string | null
          role: string
          status?: string
          tagline?: string | null
          tier?: string | null
          updated_at?: string
        }
        Update: {
          agent_type?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          key?: string
          name?: string
          orb_variant?: string | null
          persona_summary?: string | null
          role?: string
          status?: string
          tagline?: string | null
          tier?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      analytics_agent_versions: {
        Row: {
          agent_id: string
          created_at: string
          guidance: Json
          id: string
          max_tokens: number | null
          model: string
          organisation_id: string
          output_schema: Json
          status: string
          system_prompt: string
          temperature: number | null
          updated_at: string
          version: number
        }
        Insert: {
          agent_id: string
          created_at?: string
          guidance?: Json
          id?: string
          max_tokens?: number | null
          model: string
          organisation_id: string
          output_schema?: Json
          status?: string
          system_prompt: string
          temperature?: number | null
          updated_at?: string
          version: number
        }
        Update: {
          agent_id?: string
          created_at?: string
          guidance?: Json
          id?: string
          max_tokens?: number | null
          model?: string
          organisation_id?: string
          output_schema?: Json
          status?: string
          system_prompt?: string
          temperature?: number | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "analytics_agent_versions_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "analytics_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_agents: {
        Row: {
          agent_key: string
          created_at: string
          id: string
          name: string
          organisation_id: string
          purpose: string | null
          scope: string
          status: string
          updated_at: string
        }
        Insert: {
          agent_key: string
          created_at?: string
          id?: string
          name: string
          organisation_id: string
          purpose?: string | null
          scope: string
          status?: string
          updated_at?: string
        }
        Update: {
          agent_key?: string
          created_at?: string
          id?: string
          name?: string
          organisation_id?: string
          purpose?: string | null
          scope?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      analytics_insights: {
        Row: {
          agent_key: string | null
          body: string | null
          created_at: string
          day_part: string | null
          dedupe_key: string | null
          dismissed_at: string | null
          evidence_json: Json
          generated_by: string
          id: string
          insight_type: string
          metadata: Json
          model_metadata: Json
          organisation_id: string
          priority_score: number | null
          prompt_version_id: string | null
          read_at: string | null
          related_source_domain: string | null
          relationship_scope: string
          severity: string
          source_domain: string
          source_observation_ids: string[]
          source_result_ids: string[]
          status: string
          summary: string | null
          title: string
          updated_at: string
          user_id: string
          window_end: string | null
          window_start: string | null
        }
        Insert: {
          agent_key?: string | null
          body?: string | null
          created_at?: string
          day_part?: string | null
          dedupe_key?: string | null
          dismissed_at?: string | null
          evidence_json?: Json
          generated_by?: string
          id?: string
          insight_type: string
          metadata?: Json
          model_metadata?: Json
          organisation_id: string
          priority_score?: number | null
          prompt_version_id?: string | null
          read_at?: string | null
          related_source_domain?: string | null
          relationship_scope?: string
          severity?: string
          source_domain?: string
          source_observation_ids?: string[]
          source_result_ids?: string[]
          status?: string
          summary?: string | null
          title: string
          updated_at?: string
          user_id: string
          window_end?: string | null
          window_start?: string | null
        }
        Update: {
          agent_key?: string | null
          body?: string | null
          created_at?: string
          day_part?: string | null
          dedupe_key?: string | null
          dismissed_at?: string | null
          evidence_json?: Json
          generated_by?: string
          id?: string
          insight_type?: string
          metadata?: Json
          model_metadata?: Json
          organisation_id?: string
          priority_score?: number | null
          prompt_version_id?: string | null
          read_at?: string | null
          related_source_domain?: string | null
          relationship_scope?: string
          severity?: string
          source_domain?: string
          source_observation_ids?: string[]
          source_result_ids?: string[]
          status?: string
          summary?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          window_end?: string | null
          window_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_insights_org_fk"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_insights_prompt_version_fk"
            columns: ["prompt_version_id"]
            isOneToOne: false
            referencedRelation: "analytics_agent_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_mappings: {
        Row: {
          agent_key: string | null
          analytics_key: string
          analytics_label: string
          canonical_key: string
          created_at: string
          field: string | null
          id: string
          include_in_insights: boolean
          include_in_relationships: boolean
          include_in_trends: boolean
          mapping_version: number
          organisation_id: string
          question_key: string
          question_set_key: string
          scoring_config: Json
          scoring_method: string
          signal_type: string
          source_domain: string
          source_table: string | null
          source_type: string
          status: string
          updated_at: string
          value_direction: string | null
          value_type: string
        }
        Insert: {
          agent_key?: string | null
          analytics_key: string
          analytics_label: string
          canonical_key: string
          created_at?: string
          field?: string | null
          id?: string
          include_in_insights?: boolean
          include_in_relationships?: boolean
          include_in_trends?: boolean
          mapping_version?: number
          organisation_id: string
          question_key: string
          question_set_key: string
          scoring_config?: Json
          scoring_method: string
          signal_type: string
          source_domain?: string
          source_table?: string | null
          source_type?: string
          status?: string
          updated_at?: string
          value_direction?: string | null
          value_type: string
        }
        Update: {
          agent_key?: string | null
          analytics_key?: string
          analytics_label?: string
          canonical_key?: string
          created_at?: string
          field?: string | null
          id?: string
          include_in_insights?: boolean
          include_in_relationships?: boolean
          include_in_trends?: boolean
          mapping_version?: number
          organisation_id?: string
          question_key?: string
          question_set_key?: string
          scoring_config?: Json
          scoring_method?: string
          signal_type?: string
          source_domain?: string
          source_table?: string | null
          source_type?: string
          status?: string
          updated_at?: string
          value_direction?: string | null
          value_type?: string
        }
        Relationships: []
      }
      analytics_observations: {
        Row: {
          agent_key: string | null
          analytics_key: string
          analytics_label: string
          analytics_mapping_id: string | null
          boolean_value: boolean | null
          canonical_key: string
          category_value: string | null
          classification_key: string | null
          classification_label: string | null
          classification_rank: number | null
          created_at: string
          date_value: string | null
          day_part: string | null
          duration_seconds: number | null
          evidence_json: Json
          field: string | null
          id: string
          log_date: string
          normalized_value: number | null
          numeric_value: number | null
          observed_at: string
          organisation_id: string
          progress_log_id: string | null
          question_key: string
          question_set_key: string
          raw_value: Json | null
          signal_type: string
          source_domain: string
          source_record_id: string | null
          source_table: string | null
          status: string
          tag_values: string[] | null
          text_value: string | null
          time_value: string | null
          user_id: string
          value_type: string
        }
        Insert: {
          agent_key?: string | null
          analytics_key: string
          analytics_label: string
          analytics_mapping_id?: string | null
          boolean_value?: boolean | null
          canonical_key: string
          category_value?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          created_at?: string
          date_value?: string | null
          day_part?: string | null
          duration_seconds?: number | null
          evidence_json?: Json
          field?: string | null
          id?: string
          log_date: string
          normalized_value?: number | null
          numeric_value?: number | null
          observed_at?: string
          organisation_id: string
          progress_log_id?: string | null
          question_key: string
          question_set_key: string
          raw_value?: Json | null
          signal_type: string
          source_domain?: string
          source_record_id?: string | null
          source_table?: string | null
          status?: string
          tag_values?: string[] | null
          text_value?: string | null
          time_value?: string | null
          user_id: string
          value_type: string
        }
        Update: {
          agent_key?: string | null
          analytics_key?: string
          analytics_label?: string
          analytics_mapping_id?: string | null
          boolean_value?: boolean | null
          canonical_key?: string
          category_value?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          created_at?: string
          date_value?: string | null
          day_part?: string | null
          duration_seconds?: number | null
          evidence_json?: Json
          field?: string | null
          id?: string
          log_date?: string
          normalized_value?: number | null
          numeric_value?: number | null
          observed_at?: string
          organisation_id?: string
          progress_log_id?: string | null
          question_key?: string
          question_set_key?: string
          raw_value?: Json | null
          signal_type?: string
          source_domain?: string
          source_record_id?: string | null
          source_table?: string | null
          status?: string
          tag_values?: string[] | null
          text_value?: string | null
          time_value?: string | null
          user_id?: string
          value_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_observations_org_fk"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_observations_progress_log_fk"
            columns: ["progress_log_id"]
            isOneToOne: false
            referencedRelation: "agent_facts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_observations_progress_log_fk"
            columns: ["progress_log_id"]
            isOneToOne: false
            referencedRelation: "progress_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_results: {
        Row: {
          agent_key: string | null
          analytics_key: string
          canonical_key: string
          classification_key: string | null
          classification_label: string | null
          classification_rank: number | null
          computed_at: string
          confidence: number | null
          created_at: string
          day_part: string | null
          direction: string | null
          evidence_json: Json
          id: string
          organisation_id: string
          related_analytics_key: string | null
          related_canonical_key: string | null
          related_signal_type: string | null
          related_source_domain: string | null
          relationship_scope: string
          result_key: string
          result_label: string | null
          result_type: string
          sample_count: number
          severity: string | null
          signal_type: string
          source_domain: string
          source_observation_ids: string[]
          status: string
          strength: number | null
          user_id: string
          value_json: Json
          value_numeric: number | null
          value_text: string | null
          window_end: string
          window_start: string
          window_type: string
        }
        Insert: {
          agent_key?: string | null
          analytics_key: string
          canonical_key: string
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string
          confidence?: number | null
          created_at?: string
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json
          id?: string
          organisation_id: string
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          related_source_domain?: string | null
          relationship_scope?: string
          result_key: string
          result_label?: string | null
          result_type: string
          sample_count?: number
          severity?: string | null
          signal_type: string
          source_domain?: string
          source_observation_ids?: string[]
          status?: string
          strength?: number | null
          user_id: string
          value_json?: Json
          value_numeric?: number | null
          value_text?: string | null
          window_end: string
          window_start: string
          window_type: string
        }
        Update: {
          agent_key?: string | null
          analytics_key?: string
          canonical_key?: string
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string
          confidence?: number | null
          created_at?: string
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json
          id?: string
          organisation_id?: string
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          related_source_domain?: string | null
          relationship_scope?: string
          result_key?: string
          result_label?: string | null
          result_type?: string
          sample_count?: number
          severity?: string | null
          signal_type?: string
          source_domain?: string
          source_observation_ids?: string[]
          status?: string
          strength?: number | null
          user_id?: string
          value_json?: Json
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string
          window_start?: string
          window_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_results_org_fk"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          created_at: string
          event_type: string
          id: string
          payload: Json
          user_id: string
        }
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          payload?: Json
          user_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          payload?: Json
          user_id?: string
        }
        Relationships: []
      }
      device_tokens: {
        Row: {
          app_version: string | null
          created_at: string
          id: string
          last_seen_at: string
          organisation_id: string | null
          platform: string
          provider: string
          status: string
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          app_version?: string | null
          created_at?: string
          id?: string
          last_seen_at?: string
          organisation_id?: string | null
          platform: string
          provider: string
          status?: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          app_version?: string | null
          created_at?: string
          id?: string
          last_seen_at?: string
          organisation_id?: string | null
          platform?: string
          provider?: string
          status?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notification_deliveries: {
        Row: {
          attempt: number
          channel: string
          created_at: string
          dispatched_at: string | null
          error: string | null
          id: string
          next_retry_at: string | null
          notification_id: string
          organisation_id: string
          provider: string | null
          provider_message_id: string | null
          scheduled_for: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          attempt?: number
          channel: string
          created_at?: string
          dispatched_at?: string | null
          error?: string | null
          id?: string
          next_retry_at?: string | null
          notification_id: string
          organisation_id: string
          provider?: string | null
          provider_message_id?: string | null
          scheduled_for?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempt?: number
          channel?: string
          created_at?: string
          dispatched_at?: string | null
          error?: string | null
          id?: string
          next_retry_at?: string | null
          notification_id?: string
          organisation_id?: string
          provider?: string | null
          provider_message_id?: string | null
          scheduled_for?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_log: {
        Row: {
          agent_key: string
          body: string | null
          context_snapshot: Json
          created_at: string
          id: string
          local_date: string
          notification_id: string | null
          organisation_id: string
          rule_key: string
          skip_reason: string | null
          status: string
          title: string | null
          user_id: string
        }
        Insert: {
          agent_key: string
          body?: string | null
          context_snapshot?: Json
          created_at?: string
          id?: string
          local_date: string
          notification_id?: string | null
          organisation_id: string
          rule_key: string
          skip_reason?: string | null
          status: string
          title?: string | null
          user_id: string
        }
        Update: {
          agent_key?: string
          body?: string | null
          context_snapshot?: Json
          created_at?: string
          id?: string
          local_date?: string
          notification_id?: string | null
          organisation_id?: string
          rule_key?: string
          skip_reason?: string | null
          status?: string
          title?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          channel: string
          created_at: string
          enabled: boolean
          id: string
          organisation_id: string | null
          quiet_hours_end: string | null
          quiet_hours_start: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          channel: string
          created_at?: string
          enabled?: boolean
          id?: string
          organisation_id?: string | null
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          enabled?: boolean
          id?: string
          organisation_id?: string | null
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notification_rules: {
        Row: {
          agent_key: string
          created_at: string
          default_body: string
          default_title: string
          enabled: boolean
          id: string
          max_per_day: number
          rule_key: string
          trigger_doc: string | null
          updated_at: string
          window_end: string
          window_start: string
        }
        Insert: {
          agent_key: string
          created_at?: string
          default_body: string
          default_title: string
          enabled?: boolean
          id?: string
          max_per_day?: number
          rule_key: string
          trigger_doc?: string | null
          updated_at?: string
          window_end: string
          window_start: string
        }
        Update: {
          agent_key?: string
          created_at?: string
          default_body?: string
          default_title?: string
          enabled?: boolean
          id?: string
          max_per_day?: number
          rule_key?: string
          trigger_doc?: string | null
          updated_at?: string
          window_end?: string
          window_start?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          data: Json
          id: string
          kind: string
          organisation_id: string
          read_at: string | null
          source_routine_id: string | null
          source_run_id: string | null
          title: string | null
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          data?: Json
          id?: string
          kind: string
          organisation_id: string
          read_at?: string | null
          source_routine_id?: string | null
          source_run_id?: string | null
          title?: string | null
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          data?: Json
          id?: string
          kind?: string
          organisation_id?: string
          read_at?: string | null
          source_routine_id?: string | null
          source_run_id?: string | null
          title?: string | null
          user_id?: string
        }
        Relationships: []
      }
      organisations: {
        Row: {
          created_at: string
          id: string
          metadata: Json
          name: string
          slug: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          metadata?: Json
          name: string
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          metadata?: Json
          name?: string
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      progress_logs: {
        Row: {
          answer: Json
          created_at: string
          field: string | null
          id: string
          log_date: string
          metadata: Json
          organisation_id: string
          question_definition_id: string
          question_key: string
          question_prompt_snapshot: string
          question_set_id: string
          question_set_key: string
          question_set_version: number
          question_version: number
          response_type: string
          section: string | null
          source: string
          surface_key: string
          updated_at: string
          user_id: string
        }
        Insert: {
          answer: Json
          created_at?: string
          field?: string | null
          id?: string
          log_date: string
          metadata?: Json
          organisation_id: string
          question_definition_id: string
          question_key: string
          question_prompt_snapshot: string
          question_set_id: string
          question_set_key: string
          question_set_version: number
          question_version: number
          response_type: string
          section?: string | null
          source?: string
          surface_key?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answer?: Json
          created_at?: string
          field?: string | null
          id?: string
          log_date?: string
          metadata?: Json
          organisation_id?: string
          question_definition_id?: string
          question_key?: string
          question_prompt_snapshot?: string
          question_set_id?: string
          question_set_key?: string
          question_set_version?: number
          question_version?: number
          response_type?: string
          section?: string | null
          source?: string
          surface_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "progress_logs_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      question_definitions: {
        Row: {
          created_at: string
          id: string
          key: string
          metadata: Json
          organisation_id: string
          output_mapping: Json
          prompt: string
          response_type: string
          root_id: string
          source_type: string
          status: string
          supersedes_id: string | null
          updated_at: string
          version: number
        }
        Insert: {
          created_at?: string
          id?: string
          key: string
          metadata?: Json
          organisation_id: string
          output_mapping?: Json
          prompt: string
          response_type: string
          root_id: string
          source_type?: string
          status?: string
          supersedes_id?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          metadata?: Json
          organisation_id?: string
          output_mapping?: Json
          prompt?: string
          response_type?: string
          root_id?: string
          source_type?: string
          status?: string
          supersedes_id?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "question_definitions_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      question_options: {
        Row: {
          id: string
          label: string
          metadata: Json
          order_index: number
          organisation_id: string
          question_id: string
          root_id: string
          source_type: string
          status: string
          supersedes_id: string | null
          updated_at: string
          value: string
        }
        Insert: {
          id?: string
          label: string
          metadata?: Json
          order_index: number
          organisation_id: string
          question_id: string
          root_id: string
          source_type?: string
          status?: string
          supersedes_id?: string | null
          updated_at?: string
          value: string
        }
        Update: {
          id?: string
          label?: string
          metadata?: Json
          order_index?: number
          organisation_id?: string
          question_id?: string
          root_id?: string
          source_type?: string
          status?: string
          supersedes_id?: string | null
          updated_at?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_options_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "question_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_set_items: {
        Row: {
          conditional_logic: Json | null
          id: string
          order_index: number
          organisation_id: string
          question_id: string
          question_set_id: string
          required: boolean
          root_id: string
          source_type: string
          status: string
          supersedes_id: string | null
          updated_at: string
        }
        Insert: {
          conditional_logic?: Json | null
          id?: string
          order_index: number
          organisation_id: string
          question_id: string
          question_set_id: string
          required?: boolean
          root_id: string
          source_type?: string
          status?: string
          supersedes_id?: string | null
          updated_at?: string
        }
        Update: {
          conditional_logic?: Json | null
          id?: string
          order_index?: number
          organisation_id?: string
          question_id?: string
          question_set_id?: string
          required?: boolean
          root_id?: string
          source_type?: string
          status?: string
          supersedes_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_set_items_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_set_items_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "question_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_set_items_question_set_id_fkey"
            columns: ["question_set_id"]
            isOneToOne: false
            referencedRelation: "question_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      question_sets: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          metadata: Json
          name: string
          organisation_id: string
          owner_agent_key: string | null
          root_id: string
          source_type: string
          status: string
          supersedes_id: string | null
          surface_key: string
          updated_at: string
          version: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          metadata?: Json
          name: string
          organisation_id: string
          owner_agent_key?: string | null
          root_id: string
          source_type?: string
          status?: string
          supersedes_id?: string | null
          surface_key: string
          updated_at?: string
          version: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          metadata?: Json
          name?: string
          organisation_id?: string
          owner_agent_key?: string | null
          root_id?: string
          source_type?: string
          status?: string
          supersedes_id?: string | null
          surface_key?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "question_sets_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_feedback: {
        Row: {
          body: string
          category: string | null
          created_at: string
          id: string
          metadata: Json
          organisation_id: string
          sentiment: string
          source: string
          user_id: string
        }
        Insert: {
          body: string
          category?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          organisation_id: string
          sentiment?: string
          source?: string
          user_id: string
        }
        Update: {
          body?: string
          category?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          organisation_id?: string
          sentiment?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      user_organisation_members: {
        Row: {
          created_at: string
          id: string
          organisation_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organisation_id: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organisation_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_organisation_members_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          answer: Json
          category: string | null
          created_at: string
          id: string
          organisation_id: string
          output_field: string | null
          output_target: string | null
          question_key: string
          question_order: number
          question_text: string
          response_type: string
          routine_key: string | null
          section: string
          source: string
          updated_at: string
          user_id: string
        }
        Insert: {
          answer?: Json
          category?: string | null
          created_at?: string
          id?: string
          organisation_id: string
          output_field?: string | null
          output_target?: string | null
          question_key: string
          question_order: number
          question_text: string
          response_type: string
          routine_key?: string | null
          section: string
          source: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answer?: Json
          category?: string | null
          created_at?: string
          id?: string
          organisation_id?: string
          output_field?: string | null
          output_target?: string | null
          question_key?: string
          question_order?: number
          question_text?: string
          response_type?: string
          routine_key?: string | null
          section?: string
          source?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          created_at: string
          date_of_birth: string | null
          email: string | null
          first_name: string | null
          gender: string | null
          height_cm: number | null
          home_location: string | null
          home_postcode: string | null
          id: string
          locale: string | null
          memory_enabled: boolean
          onboarding_completed: boolean
          onboarding_completed_at: string | null
          phone_number: string | null
          timezone: string | null
          updated_at: string
          user_id: string
          weight_kg: number | null
          work_location: string | null
          work_postcode: string | null
        }
        Insert: {
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          first_name?: string | null
          gender?: string | null
          height_cm?: number | null
          home_location?: string | null
          home_postcode?: string | null
          id?: string
          locale?: string | null
          memory_enabled?: boolean
          onboarding_completed?: boolean
          onboarding_completed_at?: string | null
          phone_number?: string | null
          timezone?: string | null
          updated_at?: string
          user_id: string
          weight_kg?: number | null
          work_location?: string | null
          work_postcode?: string | null
        }
        Update: {
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          first_name?: string | null
          gender?: string | null
          height_cm?: number | null
          home_location?: string | null
          home_postcode?: string | null
          id?: string
          locale?: string | null
          memory_enabled?: boolean
          onboarding_completed?: boolean
          onboarding_completed_at?: string | null
          phone_number?: string | null
          timezone?: string | null
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
          work_location?: string | null
          work_postcode?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_subscriptions: {
        Row: {
          created_at: string
          current_period_end: string | null
          id: string
          metadata: Json
          organisation_id: string | null
          provider: string | null
          provider_customer_id: string | null
          provider_subscription_id: string | null
          status: string
          tier: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          current_period_end?: string | null
          id?: string
          metadata?: Json
          organisation_id?: string | null
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          status?: string
          tier?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_period_end?: string | null
          id?: string
          metadata?: Json
          organisation_id?: string | null
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          status?: string
          tier?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      agent_facts: {
        Row: {
          answer: Json | null
          created_at: string | null
          field: string | null
          id: string | null
          log_date: string | null
          metadata: Json | null
          organisation_id: string | null
          question_definition_id: string | null
          question_key: string | null
          question_prompt_snapshot: string | null
          question_set_id: string | null
          question_set_key: string | null
          question_set_version: number | null
          question_version: number | null
          response_type: string | null
          section: string | null
          source: string | null
          surface_key: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          answer?: Json | null
          created_at?: string | null
          field?: string | null
          id?: string | null
          log_date?: string | null
          metadata?: Json | null
          organisation_id?: string | null
          question_definition_id?: string | null
          question_key?: string | null
          question_prompt_snapshot?: string | null
          question_set_id?: string | null
          question_set_key?: string | null
          question_set_version?: number | null
          question_version?: number | null
          response_type?: string | null
          section?: string | null
          source?: string | null
          surface_key?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          answer?: Json | null
          created_at?: string | null
          field?: string | null
          id?: string | null
          log_date?: string | null
          metadata?: Json | null
          organisation_id?: string | null
          question_definition_id?: string | null
          question_key?: string | null
          question_prompt_snapshot?: string | null
          question_set_id?: string | null
          question_set_key?: string | null
          question_set_version?: number | null
          question_version?: number | null
          response_type?: string | null
          section?: string | null
          source?: string | null
          surface_key?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "progress_logs_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_classifications: {
        Row: {
          analytics_key: string | null
          canonical_key: string | null
          classification_key: string | null
          classification_label: string | null
          classification_rank: number | null
          computed_at: string | null
          confidence: number | null
          created_at: string | null
          day_part: string | null
          direction: string | null
          evidence_json: Json | null
          id: string | null
          organisation_id: string | null
          related_analytics_key: string | null
          related_canonical_key: string | null
          related_signal_type: string | null
          result_key: string | null
          result_label: string | null
          result_type: string | null
          sample_count: number | null
          severity: string | null
          signal_type: string | null
          source_observation_ids: string[] | null
          status: string | null
          strength: number | null
          user_id: string | null
          value_json: Json | null
          value_numeric: number | null
          value_text: string | null
          window_end: string | null
          window_start: string | null
          window_type: string | null
        }
        Insert: {
          analytics_key?: string | null
          canonical_key?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string | null
          confidence?: number | null
          created_at?: string | null
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json | null
          id?: string | null
          organisation_id?: string | null
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          result_key?: string | null
          result_label?: string | null
          result_type?: string | null
          sample_count?: number | null
          severity?: string | null
          signal_type?: string | null
          source_observation_ids?: string[] | null
          status?: string | null
          strength?: number | null
          user_id?: string | null
          value_json?: Json | null
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string | null
          window_start?: string | null
          window_type?: string | null
        }
        Update: {
          analytics_key?: string | null
          canonical_key?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string | null
          confidence?: number | null
          created_at?: string | null
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json | null
          id?: string | null
          organisation_id?: string | null
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          result_key?: string | null
          result_label?: string | null
          result_type?: string | null
          sample_count?: number | null
          severity?: string | null
          signal_type?: string | null
          source_observation_ids?: string[] | null
          status?: string | null
          strength?: number | null
          user_id?: string | null
          value_json?: Json | null
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string | null
          window_start?: string | null
          window_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_results_org_fk"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_cross_domain_relationships: {
        Row: {
          analytics_key: string | null
          canonical_key: string | null
          classification_key: string | null
          classification_label: string | null
          classification_rank: number | null
          computed_at: string | null
          confidence: number | null
          created_at: string | null
          day_part: string | null
          direction: string | null
          evidence_json: Json | null
          id: string | null
          organisation_id: string | null
          related_analytics_key: string | null
          related_canonical_key: string | null
          related_signal_type: string | null
          related_source_domain: string | null
          relationship_scope: string | null
          result_key: string | null
          result_label: string | null
          result_type: string | null
          sample_count: number | null
          severity: string | null
          signal_type: string | null
          source_domain: string | null
          source_observation_ids: string[] | null
          status: string | null
          strength: number | null
          user_id: string | null
          value_json: Json | null
          value_numeric: number | null
          value_text: string | null
          window_end: string | null
          window_start: string | null
          window_type: string | null
        }
        Insert: {
          analytics_key?: string | null
          canonical_key?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string | null
          confidence?: number | null
          created_at?: string | null
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json | null
          id?: string | null
          organisation_id?: string | null
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          related_source_domain?: string | null
          relationship_scope?: string | null
          result_key?: string | null
          result_label?: string | null
          result_type?: string | null
          sample_count?: number | null
          severity?: string | null
          signal_type?: string | null
          source_domain?: string | null
          source_observation_ids?: string[] | null
          status?: string | null
          strength?: number | null
          user_id?: string | null
          value_json?: Json | null
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string | null
          window_start?: string | null
          window_type?: string | null
        }
        Update: {
          analytics_key?: string | null
          canonical_key?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string | null
          confidence?: number | null
          created_at?: string | null
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json | null
          id?: string | null
          organisation_id?: string | null
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          related_source_domain?: string | null
          relationship_scope?: string | null
          result_key?: string | null
          result_label?: string | null
          result_type?: string | null
          sample_count?: number | null
          severity?: string | null
          signal_type?: string | null
          source_domain?: string | null
          source_observation_ids?: string[] | null
          status?: string | null
          strength?: number | null
          user_id?: string | null
          value_json?: Json | null
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string | null
          window_start?: string | null
          window_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_results_org_fk"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_frequencies: {
        Row: {
          analytics_key: string | null
          canonical_key: string | null
          classification_key: string | null
          classification_label: string | null
          classification_rank: number | null
          computed_at: string | null
          confidence: number | null
          created_at: string | null
          day_part: string | null
          direction: string | null
          evidence_json: Json | null
          id: string | null
          organisation_id: string | null
          related_analytics_key: string | null
          related_canonical_key: string | null
          related_signal_type: string | null
          result_key: string | null
          result_label: string | null
          result_type: string | null
          sample_count: number | null
          severity: string | null
          signal_type: string | null
          source_observation_ids: string[] | null
          status: string | null
          strength: number | null
          user_id: string | null
          value_json: Json | null
          value_numeric: number | null
          value_text: string | null
          window_end: string | null
          window_start: string | null
          window_type: string | null
        }
        Insert: {
          analytics_key?: string | null
          canonical_key?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string | null
          confidence?: number | null
          created_at?: string | null
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json | null
          id?: string | null
          organisation_id?: string | null
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          result_key?: string | null
          result_label?: string | null
          result_type?: string | null
          sample_count?: number | null
          severity?: string | null
          signal_type?: string | null
          source_observation_ids?: string[] | null
          status?: string | null
          strength?: number | null
          user_id?: string | null
          value_json?: Json | null
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string | null
          window_start?: string | null
          window_type?: string | null
        }
        Update: {
          analytics_key?: string | null
          canonical_key?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string | null
          confidence?: number | null
          created_at?: string | null
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json | null
          id?: string | null
          organisation_id?: string | null
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          result_key?: string | null
          result_label?: string | null
          result_type?: string | null
          sample_count?: number | null
          severity?: string | null
          signal_type?: string | null
          source_observation_ids?: string[] | null
          status?: string | null
          strength?: number | null
          user_id?: string | null
          value_json?: Json | null
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string | null
          window_start?: string | null
          window_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_results_org_fk"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_relationships: {
        Row: {
          analytics_key: string | null
          canonical_key: string | null
          classification_key: string | null
          classification_label: string | null
          classification_rank: number | null
          computed_at: string | null
          confidence: number | null
          created_at: string | null
          day_part: string | null
          direction: string | null
          evidence_json: Json | null
          id: string | null
          organisation_id: string | null
          related_analytics_key: string | null
          related_canonical_key: string | null
          related_signal_type: string | null
          result_key: string | null
          result_label: string | null
          result_type: string | null
          sample_count: number | null
          severity: string | null
          signal_type: string | null
          source_observation_ids: string[] | null
          status: string | null
          strength: number | null
          user_id: string | null
          value_json: Json | null
          value_numeric: number | null
          value_text: string | null
          window_end: string | null
          window_start: string | null
          window_type: string | null
        }
        Insert: {
          analytics_key?: string | null
          canonical_key?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string | null
          confidence?: number | null
          created_at?: string | null
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json | null
          id?: string | null
          organisation_id?: string | null
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          result_key?: string | null
          result_label?: string | null
          result_type?: string | null
          sample_count?: number | null
          severity?: string | null
          signal_type?: string | null
          source_observation_ids?: string[] | null
          status?: string | null
          strength?: number | null
          user_id?: string | null
          value_json?: Json | null
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string | null
          window_start?: string | null
          window_type?: string | null
        }
        Update: {
          analytics_key?: string | null
          canonical_key?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string | null
          confidence?: number | null
          created_at?: string | null
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json | null
          id?: string | null
          organisation_id?: string | null
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          result_key?: string | null
          result_label?: string | null
          result_type?: string | null
          sample_count?: number | null
          severity?: string | null
          signal_type?: string | null
          source_observation_ids?: string[] | null
          status?: string | null
          strength?: number | null
          user_id?: string | null
          value_json?: Json | null
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string | null
          window_start?: string | null
          window_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_results_org_fk"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_trends: {
        Row: {
          analytics_key: string | null
          canonical_key: string | null
          classification_key: string | null
          classification_label: string | null
          classification_rank: number | null
          computed_at: string | null
          confidence: number | null
          created_at: string | null
          day_part: string | null
          direction: string | null
          evidence_json: Json | null
          id: string | null
          organisation_id: string | null
          related_analytics_key: string | null
          related_canonical_key: string | null
          related_signal_type: string | null
          result_key: string | null
          result_label: string | null
          result_type: string | null
          sample_count: number | null
          severity: string | null
          signal_type: string | null
          source_observation_ids: string[] | null
          status: string | null
          strength: number | null
          user_id: string | null
          value_json: Json | null
          value_numeric: number | null
          value_text: string | null
          window_end: string | null
          window_start: string | null
          window_type: string | null
        }
        Insert: {
          analytics_key?: string | null
          canonical_key?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string | null
          confidence?: number | null
          created_at?: string | null
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json | null
          id?: string | null
          organisation_id?: string | null
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          result_key?: string | null
          result_label?: string | null
          result_type?: string | null
          sample_count?: number | null
          severity?: string | null
          signal_type?: string | null
          source_observation_ids?: string[] | null
          status?: string | null
          strength?: number | null
          user_id?: string | null
          value_json?: Json | null
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string | null
          window_start?: string | null
          window_type?: string | null
        }
        Update: {
          analytics_key?: string | null
          canonical_key?: string | null
          classification_key?: string | null
          classification_label?: string | null
          classification_rank?: number | null
          computed_at?: string | null
          confidence?: number | null
          created_at?: string | null
          day_part?: string | null
          direction?: string | null
          evidence_json?: Json | null
          id?: string | null
          organisation_id?: string | null
          related_analytics_key?: string | null
          related_canonical_key?: string | null
          related_signal_type?: string | null
          result_key?: string | null
          result_label?: string | null
          result_type?: string | null
          sample_count?: number | null
          severity?: string | null
          signal_type?: string | null
          source_observation_ids?: string[] | null
          status?: string | null
          strength?: number | null
          user_id?: string | null
          value_json?: Json | null
          value_numeric?: number | null
          value_text?: string | null
          window_end?: string | null
          window_start?: string | null
          window_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_results_org_fk"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      current_organisation_id: { Args: never; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      purge_agent_for_org: {
        Args: { _agent_key: string; _org_id: string }
        Returns: undefined
      }
      purge_analytics_for_mapping: {
        Args: { _mapping_id: string }
        Returns: undefined
      }
      purge_analytics_for_org: { Args: { _org_id: string }; Returns: undefined }
      purge_analytics_for_question: {
        Args: {
          _org_id: string
          _question_key: string
          _question_set_key: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "org_admin" | "user"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["org_admin", "user"],
    },
  },
} as const
