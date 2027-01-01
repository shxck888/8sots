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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      annual_leave_adjustments: {
        Row: {
          adjustment_minutes: number
          created_at: string
          created_by: string
          employee_id: string
          grant_id: string
          id: string
          reason: string
          tenant_id: string
        }
        Insert: {
          adjustment_minutes: number
          created_at?: string
          created_by: string
          employee_id: string
          grant_id: string
          id?: string
          reason: string
          tenant_id: string
        }
        Update: {
          adjustment_minutes?: number
          created_at?: string
          created_by?: string
          employee_id?: string
          grant_id?: string
          id?: string
          reason?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "annual_leave_adjustments_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_adjustments_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_adjustments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annual_leave_adjustments_tenant_id_grant_id_fkey"
            columns: ["tenant_id", "grant_id"]
            isOneToOne: false
            referencedRelation: "annual_leave_grants"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_adjustments_tenant_id_grant_id_fkey"
            columns: ["tenant_id", "grant_id"]
            isOneToOne: false
            referencedRelation: "valid_annual_leave_grants"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      annual_leave_grants: {
        Row: {
          created_at: string
          employee_id: string
          granted_days: number
          granted_minutes: number
          id: string
          period_end_exclusive: string
          period_start: string
          policy_version_id: string
          service_milestone_months: number
          settlement_status: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          granted_days: number
          granted_minutes: number
          id?: string
          period_end_exclusive: string
          period_start: string
          policy_version_id: string
          service_milestone_months: number
          settlement_status?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          granted_days?: number
          granted_minutes?: number
          id?: string
          period_end_exclusive?: string
          period_start?: string
          policy_version_id?: string
          service_milestone_months?: number
          settlement_status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "annual_leave_grants_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_grants_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_grants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annual_leave_grants_tenant_id_policy_version_id_fkey"
            columns: ["tenant_id", "policy_version_id"]
            isOneToOne: false
            referencedRelation: "annual_leave_policy_versions"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      annual_leave_policy_versions: {
        Row: {
          allocation_method: string
          created_at: string
          created_by: string
          effective_from: string
          id: string
          source_note: string
          standard_day_minutes: number
          statutory_tiers: Json
          tenant_id: string
          unused_leave_treatment: string
        }
        Insert: {
          allocation_method?: string
          created_at?: string
          created_by: string
          effective_from: string
          id?: string
          source_note: string
          standard_day_minutes: number
          statutory_tiers: Json
          tenant_id: string
          unused_leave_treatment?: string
        }
        Update: {
          allocation_method?: string
          created_at?: string
          created_by?: string
          effective_from?: string
          id?: string
          source_note?: string
          standard_day_minutes?: number
          statutory_tiers?: Json
          tenant_id?: string
          unused_leave_treatment?: string
        }
        Relationships: [
          {
            foreignKeyName: "annual_leave_policy_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      annual_leave_usages: {
        Row: {
          created_at: string
          employee_id: string
          grant_id: string
          id: string
          tenant_id: string
          used_minutes: number
          work_request_id: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          grant_id: string
          id?: string
          tenant_id: string
          used_minutes: number
          work_request_id: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          grant_id?: string
          id?: string
          tenant_id?: string
          used_minutes?: number
          work_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "annual_leave_usages_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_usages_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_usages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annual_leave_usages_tenant_id_grant_id_fkey"
            columns: ["tenant_id", "grant_id"]
            isOneToOne: false
            referencedRelation: "annual_leave_grants"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_usages_tenant_id_grant_id_fkey"
            columns: ["tenant_id", "grant_id"]
            isOneToOne: false
            referencedRelation: "valid_annual_leave_grants"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_usages_tenant_id_work_request_id_fkey"
            columns: ["tenant_id", "work_request_id"]
            isOneToOne: false
            referencedRelation: "work_requests"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      attendance_calculation_runs: {
        Row: {
          calculated_at: string
          calculated_by: string
          date_from: string
          date_to: string
          id: string
          rule_set_id: string
          tenant_id: string
        }
        Insert: {
          calculated_at?: string
          calculated_by: string
          date_from: string
          date_to: string
          id?: string
          rule_set_id: string
          tenant_id: string
        }
        Update: {
          calculated_at?: string
          calculated_by?: string
          date_from?: string
          date_to?: string
          id?: string
          rule_set_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_calculation_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_calculation_runs_tenant_id_rule_set_id_fkey"
            columns: ["tenant_id", "rule_set_id"]
            isOneToOne: false
            referencedRelation: "attendance_rule_sets"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      attendance_days: {
        Row: {
          actual_minutes: number
          approved_leave_minutes: number
          approved_overtime_minutes: number
          calculation_run_id: string
          created_at: string
          disaster_day_version_id: string | null
          disaster_status: string | null
          employee_id: string
          exception_count: number
          id: string
          payroll_regular_minutes: number
          rule_set_id: string
          schedule_assignment_id: string | null
          scheduled_minutes: number
          status: Database["public"]["Enums"]["attendance_day_status"]
          tenant_id: string
          work_date: string
        }
        Insert: {
          actual_minutes?: number
          approved_leave_minutes?: number
          approved_overtime_minutes?: number
          calculation_run_id: string
          created_at?: string
          disaster_day_version_id?: string | null
          disaster_status?: string | null
          employee_id: string
          exception_count?: number
          id?: string
          payroll_regular_minutes?: number
          rule_set_id: string
          schedule_assignment_id?: string | null
          scheduled_minutes?: number
          status: Database["public"]["Enums"]["attendance_day_status"]
          tenant_id: string
          work_date: string
        }
        Update: {
          actual_minutes?: number
          approved_leave_minutes?: number
          approved_overtime_minutes?: number
          calculation_run_id?: string
          created_at?: string
          disaster_day_version_id?: string | null
          disaster_status?: string | null
          employee_id?: string
          exception_count?: number
          id?: string
          payroll_regular_minutes?: number
          rule_set_id?: string
          schedule_assignment_id?: string | null
          scheduled_minutes?: number
          status?: Database["public"]["Enums"]["attendance_day_status"]
          tenant_id?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_days_disaster_day_version_id_fkey"
            columns: ["disaster_day_version_id"]
            isOneToOne: false
            referencedRelation: "natural_disaster_day_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_days_rule_set_fk"
            columns: ["tenant_id", "rule_set_id"]
            isOneToOne: false
            referencedRelation: "attendance_rule_sets"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_days_tenant_id_calculation_run_id_fkey"
            columns: ["tenant_id", "calculation_run_id"]
            isOneToOne: false
            referencedRelation: "attendance_calculation_runs"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_days_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_days_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_days_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_days_tenant_id_schedule_assignment_id_fkey"
            columns: ["tenant_id", "schedule_assignment_id"]
            isOneToOne: false
            referencedRelation: "schedule_assignments"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      attendance_exceptions: {
        Row: {
          attendance_day_id: string
          attendance_segment_id: string | null
          created_at: string
          detail: Json
          exception_type: Database["public"]["Enums"]["attendance_exception_type"]
          id: string
          minutes: number | null
          tenant_id: string
        }
        Insert: {
          attendance_day_id: string
          attendance_segment_id?: string | null
          created_at?: string
          detail?: Json
          exception_type: Database["public"]["Enums"]["attendance_exception_type"]
          id?: string
          minutes?: number | null
          tenant_id: string
        }
        Update: {
          attendance_day_id?: string
          attendance_segment_id?: string | null
          created_at?: string
          detail?: Json
          exception_type?: Database["public"]["Enums"]["attendance_exception_type"]
          id?: string
          minutes?: number | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_exceptions_tenant_id_attendance_day_id_fkey"
            columns: ["tenant_id", "attendance_day_id"]
            isOneToOne: false
            referencedRelation: "attendance_days"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_exceptions_tenant_id_attendance_segment_id_fkey"
            columns: ["tenant_id", "attendance_segment_id"]
            isOneToOne: false
            referencedRelation: "attendance_segments"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_exceptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_rule_sets: {
        Row: {
          created_at: string
          created_by: string | null
          early_leave_grace_minutes: number
          effective_from: string
          id: string
          late_grace_minutes: number
          tenant_id: string
          version: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          early_leave_grace_minutes?: number
          effective_from: string
          id?: string
          late_grace_minutes?: number
          tenant_id: string
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          early_leave_grace_minutes?: number
          effective_from?: string
          id?: string
          late_grace_minutes?: number
          tenant_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "attendance_rule_sets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_segments: {
        Row: {
          actual_minutes: number
          attendance_day_id: string
          clock_in_correction_id: string | null
          clock_in_punch_id: string | null
          clock_out_correction_id: string | null
          clock_out_punch_id: string | null
          created_at: string
          early_leave_minutes: number
          effective_clock_in_at: string | null
          effective_clock_out_at: string | null
          id: string
          late_minutes: number
          scheduled_end_at: string
          scheduled_start_at: string
          segment_order: number
          tenant_id: string
        }
        Insert: {
          actual_minutes?: number
          attendance_day_id: string
          clock_in_correction_id?: string | null
          clock_in_punch_id?: string | null
          clock_out_correction_id?: string | null
          clock_out_punch_id?: string | null
          created_at?: string
          early_leave_minutes?: number
          effective_clock_in_at?: string | null
          effective_clock_out_at?: string | null
          id?: string
          late_minutes?: number
          scheduled_end_at: string
          scheduled_start_at: string
          segment_order: number
          tenant_id: string
        }
        Update: {
          actual_minutes?: number
          attendance_day_id?: string
          clock_in_correction_id?: string | null
          clock_in_punch_id?: string | null
          clock_out_correction_id?: string | null
          clock_out_punch_id?: string | null
          created_at?: string
          early_leave_minutes?: number
          effective_clock_in_at?: string | null
          effective_clock_out_at?: string | null
          id?: string
          late_minutes?: number
          scheduled_end_at?: string
          scheduled_start_at?: string
          segment_order?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_segments_tenant_id_attendance_day_id_fkey"
            columns: ["tenant_id", "attendance_day_id"]
            isOneToOne: false
            referencedRelation: "attendance_days"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_clock_in_correction_id_fkey"
            columns: ["tenant_id", "clock_in_correction_id"]
            isOneToOne: false
            referencedRelation: "attendance_correction_requests"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_clock_in_correction_id_fkey"
            columns: ["tenant_id", "clock_in_correction_id"]
            isOneToOne: false
            referencedRelation: "punch_correction_requests"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_clock_in_punch_id_fkey"
            columns: ["tenant_id", "clock_in_punch_id"]
            isOneToOne: false
            referencedRelation: "active_punch_records"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_clock_in_punch_id_fkey"
            columns: ["tenant_id", "clock_in_punch_id"]
            isOneToOne: false
            referencedRelation: "attendance_punch_records"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_clock_in_punch_id_fkey"
            columns: ["tenant_id", "clock_in_punch_id"]
            isOneToOne: false
            referencedRelation: "punch_records"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_clock_out_correction_id_fkey"
            columns: ["tenant_id", "clock_out_correction_id"]
            isOneToOne: false
            referencedRelation: "attendance_correction_requests"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_clock_out_correction_id_fkey"
            columns: ["tenant_id", "clock_out_correction_id"]
            isOneToOne: false
            referencedRelation: "punch_correction_requests"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_clock_out_punch_id_fkey"
            columns: ["tenant_id", "clock_out_punch_id"]
            isOneToOne: false
            referencedRelation: "active_punch_records"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_clock_out_punch_id_fkey"
            columns: ["tenant_id", "clock_out_punch_id"]
            isOneToOne: false
            referencedRelation: "attendance_punch_records"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_clock_out_punch_id_fkey"
            columns: ["tenant_id", "clock_out_punch_id"]
            isOneToOne: false
            referencedRelation: "punch_records"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "attendance_segments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          after_data: Json | null
          before_data: Json | null
          entity_id: string | null
          entity_type: string
          id: number
          occurred_at: string
          request_id: string | null
          tenant_id: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: never
          occurred_at?: string
          request_id?: string | null
          tenant_id: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: never
          occurred_at?: string
          request_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      automatic_meal_events: {
        Row: {
          created_at: string
          creation_reason: string
          employee_id: string
          id: string
          origin_correction_id: string | null
          origin_punch_id: string | null
          planned_end_at: string
          started_at: string
          tenant_id: string
          work_date: string
        }
        Insert: {
          created_at?: string
          creation_reason: string
          employee_id: string
          id?: string
          origin_correction_id?: string | null
          origin_punch_id?: string | null
          planned_end_at: string
          started_at: string
          tenant_id: string
          work_date: string
        }
        Update: {
          created_at?: string
          creation_reason?: string
          employee_id?: string
          id?: string
          origin_correction_id?: string | null
          origin_punch_id?: string | null
          planned_end_at?: string
          started_at?: string
          tenant_id?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "automatic_meal_events_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "automatic_meal_events_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "automatic_meal_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automatic_meal_events_tenant_id_origin_correction_id_fkey"
            columns: ["tenant_id", "origin_correction_id"]
            isOneToOne: false
            referencedRelation: "attendance_correction_requests"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "automatic_meal_events_tenant_id_origin_correction_id_fkey"
            columns: ["tenant_id", "origin_correction_id"]
            isOneToOne: false
            referencedRelation: "punch_correction_requests"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "automatic_meal_events_tenant_id_origin_punch_id_fkey"
            columns: ["tenant_id", "origin_punch_id"]
            isOneToOne: false
            referencedRelation: "active_punch_records"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "automatic_meal_events_tenant_id_origin_punch_id_fkey"
            columns: ["tenant_id", "origin_punch_id"]
            isOneToOne: false
            referencedRelation: "attendance_punch_records"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "automatic_meal_events_tenant_id_origin_punch_id_fkey"
            columns: ["tenant_id", "origin_punch_id"]
            isOneToOne: false
            referencedRelation: "punch_records"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      companies: {
        Row: {
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["organization_status"]
          tax_id: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["organization_status"]
          tax_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["organization_status"]
          tax_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "companies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["organization_status"]
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["organization_status"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["organization_status"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "departments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_auth_accounts: {
        Row: {
          auth_user_id: string
          employee_id: string
          provisioned_at: string
          provisioned_by: string | null
          status: Database["public"]["Enums"]["employee_auth_status"]
          tenant_id: string
          updated_at: string
          username: string
        }
        Insert: {
          auth_user_id: string
          employee_id: string
          provisioned_at?: string
          provisioned_by?: string | null
          status?: Database["public"]["Enums"]["employee_auth_status"]
          tenant_id: string
          updated_at?: string
          username: string
        }
        Update: {
          auth_user_id?: string
          employee_id?: string
          provisioned_at?: string
          provisioned_by?: string | null
          status?: Database["public"]["Enums"]["employee_auth_status"]
          tenant_id?: string
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_auth_accounts_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_auth_accounts_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_auth_accounts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_compensation_versions: {
        Row: {
          created_at: string
          created_by: string
          effective_from: string
          employee_id: string
          hourly_rate_cents: number
          id: string
          monthly_base_cents: number
          note: string | null
          pay_basis: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          effective_from: string
          employee_id: string
          hourly_rate_cents?: number
          id?: string
          monthly_base_cents: number
          note?: string | null
          pay_basis?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          effective_from?: string
          employee_id?: string
          hourly_rate_cents?: number
          id?: string
          monthly_base_cents?: number
          note?: string | null
          pay_basis?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_compensation_versions_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_compensation_versions_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_compensation_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_contacts: {
        Row: {
          created_at: string
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          employee_id: string
          mobile: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          employee_id: string
          mobile?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          employee_id?: string
          mobile?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_contacts_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_contacts_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_profiles: {
        Row: {
          address: string | null
          birth_date: string | null
          created_at: string
          employee_id: string
          english_name: string | null
          gender: Database["public"]["Enums"]["gender_type"] | null
          national_id_ciphertext: string | null
          national_id_hash: string | null
          national_id_last4: string | null
          photo_path: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          birth_date?: string | null
          created_at?: string
          employee_id: string
          english_name?: string | null
          gender?: Database["public"]["Enums"]["gender_type"] | null
          national_id_ciphertext?: string | null
          national_id_hash?: string | null
          national_id_last4?: string | null
          photo_path?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          birth_date?: string | null
          created_at?: string
          employee_id?: string
          english_name?: string | null
          gender?: Database["public"]["Enums"]["gender_type"] | null
          national_id_ciphertext?: string | null
          national_id_hash?: string | null
          national_id_last4?: string | null
          photo_path?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_profiles_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_profiles_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_push_subscriptions: {
        Row: {
          auth_key: string
          created_at: string
          employee_id: string | null
          endpoint: string
          id: string
          p256dh: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          auth_key: string
          created_at?: string
          employee_id?: string | null
          endpoint: string
          id?: string
          p256dh: string
          tenant_id: string
          user_id: string
        }
        Update: {
          auth_key?: string
          created_at?: string
          employee_id?: string | null
          endpoint?: string
          id?: string
          p256dh?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_push_subscriptions_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_push_subscriptions_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_push_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_statutory_profile_versions: {
        Row: {
          created_at: string
          created_by: string
          effective_from: string
          employee_id: string
          employment_insured_salary_cents: number
          health_dependent_count: number
          health_insured_salary_cents: number
          id: string
          income_tax_withholding_cents: number
          labor_insured_salary_cents: number
          note: string | null
          pension_salary_cents: number
          pension_voluntary_rate_ppm: number
          tenant_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          effective_from: string
          employee_id: string
          employment_insured_salary_cents: number
          health_dependent_count: number
          health_insured_salary_cents: number
          id?: string
          income_tax_withholding_cents: number
          labor_insured_salary_cents: number
          note?: string | null
          pension_salary_cents: number
          pension_voluntary_rate_ppm: number
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          effective_from?: string
          employee_id?: string
          employment_insured_salary_cents?: number
          health_dependent_count?: number
          health_insured_salary_cents?: number
          id?: string
          income_tax_withholding_cents?: number
          labor_insured_salary_cents?: number
          note?: string | null
          pension_salary_cents?: number
          pension_voluntary_rate_ppm?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_statutory_profile_versions_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_statutory_profile_versions_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_statutory_profile_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          archive_reason: string | null
          archived_at: string | null
          archived_by: string | null
          auth_user_id: string | null
          created_at: string
          created_by: string | null
          email: string | null
          employee_no: string
          full_name: string
          hire_date: string
          id: string
          notes: string | null
          payroll_exclusion_reason: string | null
          payroll_included: boolean
          phone: string | null
          preferred_name: string | null
          status: Database["public"]["Enums"]["employee_status"]
          tenant_id: string
          updated_at: string
        }
        Insert: {
          archive_reason?: string | null
          archived_at?: string | null
          archived_by?: string | null
          auth_user_id?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          employee_no: string
          full_name: string
          hire_date: string
          id?: string
          notes?: string | null
          payroll_exclusion_reason?: string | null
          payroll_included?: boolean
          phone?: string | null
          preferred_name?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          archive_reason?: string | null
          archived_at?: string | null
          archived_by?: string | null
          auth_user_id?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          employee_no?: string
          full_name?: string
          hire_date?: string
          id?: string
          notes?: string | null
          payroll_exclusion_reason?: string | null
          payroll_included?: boolean
          phone?: string | null
          preferred_name?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employment_records: {
        Row: {
          created_at: string
          created_by: string | null
          department_id: string | null
          effective_from: string
          effective_to: string | null
          employee_id: string
          employment_type: Database["public"]["Enums"]["employment_type"]
          hire_date: string
          id: string
          position_id: string | null
          probation_end_date: string | null
          status: Database["public"]["Enums"]["employee_status"]
          supervisor_employee_id: string | null
          tenant_id: string
          termination_date: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          effective_from: string
          effective_to?: string | null
          employee_id: string
          employment_type: Database["public"]["Enums"]["employment_type"]
          hire_date: string
          id?: string
          position_id?: string | null
          probation_end_date?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          supervisor_employee_id?: string | null
          tenant_id: string
          termination_date?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          effective_from?: string
          effective_to?: string | null
          employee_id?: string
          employment_type?: Database["public"]["Enums"]["employment_type"]
          hire_date?: string
          id?: string
          position_id?: string | null
          probation_end_date?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          supervisor_employee_id?: string | null
          tenant_id?: string
          termination_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employment_records_tenant_id_department_id_fkey"
            columns: ["tenant_id", "department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employment_records_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employment_records_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employment_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employment_records_tenant_id_position_id_fkey"
            columns: ["tenant_id", "position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employment_records_tenant_id_supervisor_employee_id_fkey"
            columns: ["tenant_id", "supervisor_employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employment_records_tenant_id_supervisor_employee_id_fkey"
            columns: ["tenant_id", "supervisor_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      holiday_calendar_entries: {
        Row: {
          created_at: string
          created_by: string | null
          holiday_date: string
          id: string
          kind: Database["public"]["Enums"]["holiday_kind"]
          name: string
          note: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          holiday_date: string
          id?: string
          kind?: Database["public"]["Enums"]["holiday_kind"]
          name: string
          note?: string | null
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          holiday_date?: string
          id?: string
          kind?: Database["public"]["Enums"]["holiday_kind"]
          name?: string
          note?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "holiday_calendar_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_entitlements: {
        Row: {
          employee_id: string
          entitled_minutes: number
          entitlement_year: number
          id: string
          leave_type_id: string
          note: string | null
          tenant_id: string
          updated_at: string
          updated_by: string
        }
        Insert: {
          employee_id: string
          entitled_minutes: number
          entitlement_year: number
          id?: string
          leave_type_id: string
          note?: string | null
          tenant_id: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          employee_id?: string
          entitled_minutes?: number
          entitlement_year?: number
          id?: string
          leave_type_id?: string
          note?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_entitlements_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "leave_entitlements_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "leave_entitlements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_entitlements_tenant_id_leave_type_id_fkey"
            columns: ["tenant_id", "leave_type_id"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      leave_pay_rule_versions: {
        Row: {
          created_at: string
          created_by: string
          effective_from: string
          id: string
          leave_type_id: string
          note: string
          paid_ratio_ppm: number
          tenant_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          effective_from: string
          id?: string
          leave_type_id: string
          note: string
          paid_ratio_ppm: number
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          effective_from?: string
          id?: string
          leave_type_id?: string
          note?: string
          paid_ratio_ppm?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_pay_rule_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_pay_rule_versions_tenant_id_leave_type_id_fkey"
            columns: ["tenant_id", "leave_type_id"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      leave_types: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          requires_proof: boolean
          tenant_id: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          requires_proof?: boolean
          tenant_id: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          requires_proof?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_types_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          code: string
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["organization_status"]
          tenant_id: string
          timezone: string
          updated_at: string
        }
        Insert: {
          code: string
          company_id: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["organization_status"]
          tenant_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["organization_status"]
          tenant_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_tenant_id_company_id_fkey"
            columns: ["tenant_id", "company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_push_jobs: {
        Row: {
          attempts: number
          completed_at: string | null
          delivered_subscription_ids: string[]
          due_at: string
          employee_id: string
          expires_at: string
          id: string
          kind: string
          lease_id: string | null
          lease_until: string | null
          punch_id: string
          tenant_id: string
        }
        Insert: {
          attempts?: number
          completed_at?: string | null
          delivered_subscription_ids?: string[]
          due_at: string
          employee_id: string
          expires_at: string
          id?: string
          kind: string
          lease_id?: string | null
          lease_until?: string | null
          punch_id: string
          tenant_id: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          delivered_subscription_ids?: string[]
          due_at?: string
          employee_id?: string
          expires_at?: string
          id?: string
          kind?: string
          lease_id?: string | null
          lease_until?: string | null
          punch_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_push_jobs_punch_id_fkey"
            columns: ["punch_id"]
            isOneToOne: false
            referencedRelation: "active_punch_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_push_jobs_punch_id_fkey"
            columns: ["punch_id"]
            isOneToOne: false
            referencedRelation: "attendance_punch_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_push_jobs_punch_id_fkey"
            columns: ["punch_id"]
            isOneToOne: false
            referencedRelation: "punch_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_push_jobs_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "meal_push_jobs_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "meal_push_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_roles: {
        Row: {
          created_at: string
          id: string
          membership_id: string
          role_id: string
          scope_id: string | null
          scope_type: Database["public"]["Enums"]["role_scope_type"]
          tenant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          membership_id: string
          role_id: string
          scope_id?: string | null
          scope_type?: Database["public"]["Enums"]["role_scope_type"]
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          membership_id?: string
          role_id?: string
          scope_id?: string | null
          scope_type?: Database["public"]["Enums"]["role_scope_type"]
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membership_roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_roles_tenant_id_membership_id_fkey"
            columns: ["tenant_id", "membership_id"]
            isOneToOne: false
            referencedRelation: "tenant_memberships"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "membership_roles_tenant_id_role_id_fkey"
            columns: ["tenant_id", "role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      natural_disaster_day_versions: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          note: string
          tenant_id: string
          work_date: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
          note: string
          tenant_id: string
          work_date: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          note?: string
          tenant_id?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "natural_disaster_day_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      natural_disaster_employee_versions: {
        Row: {
          day_version_id: string
          employee_id: string
          id: string
          status: string
          tenant_id: string
          work_request_id: string | null
        }
        Insert: {
          day_version_id: string
          employee_id: string
          id?: string
          status: string
          tenant_id: string
          work_request_id?: string | null
        }
        Update: {
          day_version_id?: string
          employee_id?: string
          id?: string
          status?: string
          tenant_id?: string
          work_request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "natural_disaster_employee_versio_tenant_id_work_request_id_fkey"
            columns: ["tenant_id", "work_request_id"]
            isOneToOne: false
            referencedRelation: "work_requests"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "natural_disaster_employee_version_tenant_id_day_version_id_fkey"
            columns: ["tenant_id", "day_version_id"]
            isOneToOne: false
            referencedRelation: "natural_disaster_day_versions"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "natural_disaster_employee_versions_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "natural_disaster_employee_versions_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          entity_id: string
          entity_type: string
          event_key: string
          href: string
          id: string
          kind: string
          read_at: string | null
          recipient_user_id: string
          tenant_id: string
          title: string
        }
        Insert: {
          body: string
          created_at?: string
          entity_id: string
          entity_type: string
          event_key: string
          href: string
          id?: string
          kind: string
          read_at?: string | null
          recipient_user_id: string
          tenant_id: string
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          event_key?: string
          href?: string
          id?: string
          kind?: string
          read_at?: string | null
          recipient_user_id?: string
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_components: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["payroll_item_kind"]
          name: string
          tenant_id: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          kind: Database["public"]["Enums"]["payroll_item_kind"]
          name: string
          tenant_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["payroll_item_kind"]
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_components_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      four_week_schedule_settings: {
        Row: { tenant_id: string; cycle_start: string; overtime_enabled_at: string | null; overtime_enabled_by: string | null }
        Insert: { tenant_id: string; cycle_start: string; overtime_enabled_at?: string | null; overtime_enabled_by?: string | null }
        Update: { tenant_id?: string; cycle_start?: string; overtime_enabled_at?: string | null; overtime_enabled_by?: string | null }
        Relationships: [{ foreignKeyName: "four_week_schedule_settings_tenant_id_fkey"; columns: ["tenant_id"]; isOneToOne: true; referencedRelation: "tenants"; referencedColumns: ["id"] }]
      }
      rest_day_overtime: {
        Row: {
          id: string
          tenant_id: string
          employee_id: string
          work_date: string
          start_minute: number
          end_minute: number
          break_minutes: number
          prior_consent_note: string | null
          status: string
          created_at: string
          created_by: string
          decided_at: string | null
          decided_by: string | null
        }
        Insert: {
          id?: string
          tenant_id: string
          employee_id: string
          work_date: string
          start_minute: number
          end_minute: number
          break_minutes?: number
          prior_consent_note?: string | null
          status?: string
          created_at?: string
          created_by: string
          decided_at?: string | null
          decided_by?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["rest_day_overtime"]["Insert"]>
        Relationships: [{
          foreignKeyName: "rest_day_overtime_tenant_id_employee_id_fkey"
          columns: ["tenant_id", "employee_id"]
          isOneToOne: false
          referencedRelation: "employees"
          referencedColumns: ["tenant_id", "id"]
        }]
      }
      payroll_advance_archives: {
        Row: { advance_id: string; archived_at: string; archived_by: string; tenant_id: string }
        Insert: { advance_id: string; archived_at?: string; archived_by: string; tenant_id: string }
        Update: { advance_id?: string; archived_at?: string; archived_by?: string; tenant_id?: string }
        Relationships: [{
          foreignKeyName: "payroll_advance_archives_tenant_id_advance_id_fkey"
          columns: ["tenant_id", "advance_id"]
          isOneToOne: false
          referencedRelation: "payroll_advances"
          referencedColumns: ["tenant_id", "id"]
        }]
      }
      payroll_advances: {
        Row: {
          acknowledgement_text: string | null
          amount_cents: number
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          created_by: string
          electronic_consent_at: string | null
          employee_id: string
          employee_name: string
          employee_no: string
          id: string
          paid_at: string | null
          paid_by: string | null
          paper_reference: string | null
          payment_method: string
          payment_reference: string | null
          period_month: string
          prepayment_signature_required: boolean
          reconcile_at: string | null
          reconcile_by: string | null
          reconcile_reference: string | null
          settlement_amount_cents: number | null
          settlement_note: string | null
          settlement_resolved_at: string | null
          settlement_resolved_by: string | null
          signature: Json | null
          signature_method: string | null
          signed_at: string | null
          signed_by: string | null
          tenant_id: string
          tenant_name: string
        }
        Insert: {
          acknowledgement_text?: string | null
          amount_cents: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          created_by: string
          electronic_consent_at?: string | null
          employee_id: string
          employee_name: string
          employee_no: string
          id: string
          paid_at?: string | null
          paid_by?: string | null
          paper_reference?: string | null
          payment_method: string
          payment_reference?: string | null
          period_month: string
          prepayment_signature_required?: boolean
          reconcile_at?: string | null
          reconcile_by?: string | null
          reconcile_reference?: string | null
          settlement_amount_cents?: number | null
          settlement_note?: string | null
          settlement_resolved_at?: string | null
          settlement_resolved_by?: string | null
          signature?: Json | null
          signature_method?: string | null
          signed_at?: string | null
          signed_by?: string | null
          tenant_id: string
          tenant_name: string
        }
        Update: Partial<Database["public"]["Tables"]["payroll_advances"]["Row"]>
        Relationships: [
          {
            foreignKeyName: "payroll_advances_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_advances_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_advances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_entries: {
        Row: {
          compensation_version_id: string | null
          created_at: string
          deduction_cents: number
          employee_id: string
          gross_cents: number
          id: string
          net_cents: number
          payroll_excluded: boolean
          payroll_period_id: string
          source_snapshot: Json
          statutory_profile_version_id: string | null
          tenant_id: string
        }
        Insert: {
          compensation_version_id?: string | null
          created_at?: string
          deduction_cents?: number
          employee_id: string
          gross_cents?: number
          id?: string
          net_cents?: number
          payroll_excluded?: boolean
          payroll_period_id: string
          source_snapshot?: Json
          statutory_profile_version_id?: string | null
          tenant_id: string
        }
        Update: {
          compensation_version_id?: string | null
          created_at?: string
          deduction_cents?: number
          employee_id?: string
          gross_cents?: number
          id?: string
          net_cents?: number
          payroll_excluded?: boolean
          payroll_period_id?: string
          source_snapshot?: Json
          statutory_profile_version_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_entries_tenant_id_compensation_version_id_fkey"
            columns: ["tenant_id", "compensation_version_id"]
            isOneToOne: false
            referencedRelation: "employee_compensation_versions"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_entries_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_entries_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_entries_tenant_id_payroll_period_id_fkey"
            columns: ["tenant_id", "payroll_period_id"]
            isOneToOne: false
            referencedRelation: "payroll_periods"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_entry_statutory_profile_fk"
            columns: ["tenant_id", "statutory_profile_version_id"]
            isOneToOne: false
            referencedRelation: "employee_statutory_profile_versions"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      payroll_items: {
        Row: {
          amount_cents: number
          code: string
          component_id: string | null
          created_at: string
          created_by: string | null
          id: string
          idempotency_key: string | null
          kind: Database["public"]["Enums"]["payroll_item_kind"]
          name: string
          note: string | null
          payroll_entry_id: string
          salary_advance_id: string | null
          source: string
          tenant_id: string
        }
        Insert: {
          amount_cents: number
          code: string
          component_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          idempotency_key?: string | null
          kind: Database["public"]["Enums"]["payroll_item_kind"]
          name: string
          note?: string | null
          payroll_entry_id: string
          salary_advance_id?: string | null
          source: string
          tenant_id: string
        }
        Update: {
          amount_cents?: number
          code?: string
          component_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          idempotency_key?: string | null
          kind?: Database["public"]["Enums"]["payroll_item_kind"]
          name?: string
          note?: string | null
          payroll_entry_id?: string
          salary_advance_id?: string | null
          source?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_items_salary_advance_fk"
            columns: ["tenant_id", "salary_advance_id"]
            isOneToOne: false
            referencedRelation: "payroll_advances"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_items_tenant_id_component_id_fkey"
            columns: ["tenant_id", "component_id"]
            isOneToOne: false
            referencedRelation: "payroll_components"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_items_tenant_id_payroll_entry_id_fkey"
            columns: ["tenant_id", "payroll_entry_id"]
            isOneToOne: false
            referencedRelation: "payroll_entries"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      payroll_periods: {
        Row: {
          attendance_refresh_required: boolean
          calculated_at: string | null
          calculated_by: string | null
          created_at: string
          id: string
          locked_at: string | null
          locked_by: string | null
          pay_date: string | null
          period_end: string
          period_month: string
          period_start: string
          receipt_required: boolean
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          rule_version_id: string | null
          settings_snapshot: Json
          status: Database["public"]["Enums"]["payroll_period_status"]
          statutory_rule_version_id: string | null
          statutory_settings_snapshot: Json
          tenant_id: string
        }
        Insert: {
          attendance_refresh_required?: boolean
          calculated_at?: string | null
          calculated_by?: string | null
          created_at?: string
          id?: string
          locked_at?: string | null
          locked_by?: string | null
          pay_date?: string | null
          period_end: string
          period_month: string
          period_start: string
          receipt_required?: boolean
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          rule_version_id?: string | null
          settings_snapshot?: Json
          status?: Database["public"]["Enums"]["payroll_period_status"]
          statutory_rule_version_id?: string | null
          statutory_settings_snapshot?: Json
          tenant_id: string
        }
        Update: {
          attendance_refresh_required?: boolean
          calculated_at?: string | null
          calculated_by?: string | null
          created_at?: string
          id?: string
          locked_at?: string | null
          locked_by?: string | null
          pay_date?: string | null
          period_end?: string
          period_month?: string
          period_start?: string
          receipt_required?: boolean
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          rule_version_id?: string | null
          settings_snapshot?: Json
          status?: Database["public"]["Enums"]["payroll_period_status"]
          statutory_rule_version_id?: string | null
          statutory_settings_snapshot?: Json
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_period_rule_fk"
            columns: ["tenant_id", "rule_version_id"]
            isOneToOne: false
            referencedRelation: "payroll_rule_versions"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_period_statutory_rule_fk"
            columns: ["tenant_id", "statutory_rule_version_id"]
            isOneToOne: false
            referencedRelation: "payroll_statutory_rule_versions"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_periods_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_receipt_voids: {
        Row: {
          reason: string
          receipt_id: string
          tenant_id: string
          voided_at: string
          voided_by: string
        }
        Insert: {
          reason: string
          receipt_id: string
          tenant_id: string
          voided_at?: string
          voided_by: string
        }
        Update: {
          reason?: string
          receipt_id?: string
          tenant_id?: string
          voided_at?: string
          voided_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_receipt_voids_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_receipt_voids_tenant_id_receipt_id_fkey"
            columns: ["tenant_id", "receipt_id"]
            isOneToOne: false
            referencedRelation: "payroll_receipts"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      payroll_receipts: {
        Row: {
          acknowledgement_text: string
          captured_by: string
          employee_id: string
          id: string
          idempotency_key: string
          payroll_entry_id: string
          payroll_period_id: string
          reviewed_at: string
          signature: Json
          signed_at: string
          snapshot: Json
          snapshot_hash: string
          tenant_id: string
        }
        Insert: {
          acknowledgement_text: string
          captured_by: string
          employee_id: string
          id?: string
          idempotency_key: string
          payroll_entry_id: string
          payroll_period_id: string
          reviewed_at: string
          signature: Json
          signed_at?: string
          snapshot: Json
          snapshot_hash: string
          tenant_id: string
        }
        Update: {
          acknowledgement_text?: string
          captured_by?: string
          employee_id?: string
          id?: string
          idempotency_key?: string
          payroll_entry_id?: string
          payroll_period_id?: string
          reviewed_at?: string
          signature?: Json
          signed_at?: string
          snapshot?: Json
          snapshot_hash?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_receipts_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_receipts_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_receipts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_receipts_tenant_id_payroll_entry_id_fkey"
            columns: ["tenant_id", "payroll_entry_id"]
            isOneToOne: false
            referencedRelation: "payroll_entries"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "payroll_receipts_tenant_id_payroll_period_id_fkey"
            columns: ["tenant_id", "payroll_period_id"]
            isOneToOne: false
            referencedRelation: "payroll_periods"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      payroll_rule_versions: {
        Row: {
          created_at: string
          created_by: string
          effective_from: string
          id: string
          rules: Json
          source_note: string | null
          tenant_id: string
          version: number
        }
        Insert: {
          created_at?: string
          created_by: string
          effective_from: string
          id?: string
          rules?: Json
          source_note?: string | null
          tenant_id: string
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string
          effective_from?: string
          id?: string
          rules?: Json
          source_note?: string | null
          tenant_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_rule_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_statutory_rule_versions: {
        Row: {
          created_at: string
          created_by: string
          effective_from: string
          employment_employee_share_ppm: number
          employment_insurance_rate_ppm: number
          health_employee_share_ppm: number
          health_insurance_rate_ppm: number
          id: string
          labor_employee_share_ppm: number
          labor_insurance_rate_ppm: number
          monthly_hour_divisor: number
          overtime_tier_1_minutes: number
          overtime_tier_1_multiplier_ppm: number
          overtime_tier_2_minutes: number
          overtime_tier_2_multiplier_ppm: number
          overtime_tier_3_minutes: number
          overtime_tier_3_multiplier_ppm: number
          pension_employer_rate_ppm: number
          source_note: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          effective_from: string
          employment_employee_share_ppm: number
          employment_insurance_rate_ppm: number
          health_employee_share_ppm: number
          health_insurance_rate_ppm: number
          id?: string
          labor_employee_share_ppm: number
          labor_insurance_rate_ppm: number
          monthly_hour_divisor: number
          overtime_tier_1_minutes: number
          overtime_tier_1_multiplier_ppm: number
          overtime_tier_2_minutes: number
          overtime_tier_2_multiplier_ppm: number
          overtime_tier_3_minutes: number
          overtime_tier_3_multiplier_ppm: number
          pension_employer_rate_ppm: number
          source_note: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          effective_from?: string
          employment_employee_share_ppm?: number
          employment_insurance_rate_ppm?: number
          health_employee_share_ppm?: number
          health_insurance_rate_ppm?: number
          id?: string
          labor_employee_share_ppm?: number
          labor_insurance_rate_ppm?: number
          monthly_hour_divisor?: number
          overtime_tier_1_minutes?: number
          overtime_tier_1_multiplier_ppm?: number
          overtime_tier_2_minutes?: number
          overtime_tier_2_multiplier_ppm?: number
          overtime_tier_3_minutes?: number
          overtime_tier_3_multiplier_ppm?: number
          pension_employer_rate_ppm?: number
          source_note?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_statutory_rule_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          code: string
          created_at: string
          description: string
          id: string
        }
        Insert: {
          code: string
          created_at?: string
          description: string
          id?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          id?: string
        }
        Relationships: []
      }
      positions: {
        Row: {
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["organization_status"]
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["organization_status"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["organization_status"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "positions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      punch_correction_decisions: {
        Row: {
          correction_request_id: string
          decided_at: string
          decided_by: string
          decision: Database["public"]["Enums"]["punch_correction_decision_type"]
          id: string
          review_note: string | null
          tenant_id: string
        }
        Insert: {
          correction_request_id: string
          decided_at?: string
          decided_by: string
          decision: Database["public"]["Enums"]["punch_correction_decision_type"]
          id?: string
          review_note?: string | null
          tenant_id: string
        }
        Update: {
          correction_request_id?: string
          decided_at?: string
          decided_by?: string
          decision?: Database["public"]["Enums"]["punch_correction_decision_type"]
          id?: string
          review_note?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "punch_correction_decisions_tenant_id_correction_request_id_fkey"
            columns: ["tenant_id", "correction_request_id"]
            isOneToOne: false
            referencedRelation: "attendance_correction_requests"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_correction_decisions_tenant_id_correction_request_id_fkey"
            columns: ["tenant_id", "correction_request_id"]
            isOneToOne: false
            referencedRelation: "punch_correction_requests"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_correction_decisions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      punch_correction_requests: {
        Row: {
          employee_id: string
          id: string
          idempotency_key: string
          proposed_event_type: Database["public"]["Enums"]["punch_event_type"]
          proposed_occurred_at: string
          punch_action: string | null
          reason: string
          requested_at: string
          requested_by: string
          starts_afternoon_meal: boolean
          tenant_id: string
          timezone: string
          work_date: string
        }
        Insert: {
          employee_id: string
          id?: string
          idempotency_key: string
          proposed_event_type: Database["public"]["Enums"]["punch_event_type"]
          proposed_occurred_at: string
          punch_action?: string | null
          reason: string
          requested_at?: string
          requested_by: string
          starts_afternoon_meal?: boolean
          tenant_id: string
          timezone: string
          work_date: string
        }
        Update: {
          employee_id?: string
          id?: string
          idempotency_key?: string
          proposed_event_type?: Database["public"]["Enums"]["punch_event_type"]
          proposed_occurred_at?: string
          punch_action?: string | null
          reason?: string
          requested_at?: string
          requested_by?: string
          starts_afternoon_meal?: boolean
          tenant_id?: string
          timezone?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "punch_correction_requests_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_correction_requests_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_correction_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      punch_qr_devices: {
        Row: {
          created_at: string
          created_by: string
          credential_hash: string | null
          current_qr_expires_at: string | null
          current_qr_hash: string | null
          id: string
          last_seen_at: string | null
          name: string
          paired_at: string | null
          pairing_code_hash: string | null
          pairing_expires_at: string | null
          previous_qr_expires_at: string | null
          previous_qr_hash: string | null
          revoked_at: string | null
          tenant_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          credential_hash?: string | null
          current_qr_expires_at?: string | null
          current_qr_hash?: string | null
          id?: string
          last_seen_at?: string | null
          name: string
          paired_at?: string | null
          pairing_code_hash?: string | null
          pairing_expires_at?: string | null
          previous_qr_expires_at?: string | null
          previous_qr_hash?: string | null
          revoked_at?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          credential_hash?: string | null
          current_qr_expires_at?: string | null
          current_qr_hash?: string | null
          id?: string
          last_seen_at?: string | null
          name?: string
          paired_at?: string | null
          pairing_code_hash?: string | null
          pairing_expires_at?: string | null
          previous_qr_expires_at?: string | null
          previous_qr_hash?: string | null
          revoked_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "punch_qr_devices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      punch_records: {
        Row: {
          accuracy_m: number | null
          client_occurred_at: string
          created_at: string
          created_by: string
          employee_id: string
          event_type: Database["public"]["Enums"]["punch_event_type"]
          id: string
          idempotency_key: string
          latitude: number | null
          location_consent_at: string | null
          location_distance_m: number | null
          location_id: string | null
          location_verification: Database["public"]["Enums"]["punch_location_verification"]
          longitude: number | null
          occurred_at: string
          punch_action: string | null
          qr_device_id: string | null
          qr_token_hash: string | null
          source: Database["public"]["Enums"]["punch_source"]
          starts_afternoon_meal: boolean
          tenant_id: string
          timezone: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
          work_date: string
          workplace_setting_version_id: string | null
        }
        Insert: {
          accuracy_m?: number | null
          client_occurred_at: string
          created_at?: string
          created_by: string
          employee_id: string
          event_type: Database["public"]["Enums"]["punch_event_type"]
          id?: string
          idempotency_key: string
          latitude?: number | null
          location_consent_at?: string | null
          location_distance_m?: number | null
          location_id?: string | null
          location_verification?: Database["public"]["Enums"]["punch_location_verification"]
          longitude?: number | null
          occurred_at?: string
          punch_action?: string | null
          qr_device_id?: string | null
          qr_token_hash?: string | null
          source: Database["public"]["Enums"]["punch_source"]
          starts_afternoon_meal?: boolean
          tenant_id: string
          timezone: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          work_date: string
          workplace_setting_version_id?: string | null
        }
        Update: {
          accuracy_m?: number | null
          client_occurred_at?: string
          created_at?: string
          created_by?: string
          employee_id?: string
          event_type?: Database["public"]["Enums"]["punch_event_type"]
          id?: string
          idempotency_key?: string
          latitude?: number | null
          location_consent_at?: string | null
          location_distance_m?: number | null
          location_id?: string | null
          location_verification?: Database["public"]["Enums"]["punch_location_verification"]
          longitude?: number | null
          occurred_at?: string
          punch_action?: string | null
          qr_device_id?: string | null
          qr_token_hash?: string | null
          source?: Database["public"]["Enums"]["punch_source"]
          starts_afternoon_meal?: boolean
          tenant_id?: string
          timezone?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          work_date?: string
          workplace_setting_version_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "punch_records_qr_device_fk"
            columns: ["tenant_id", "qr_device_id"]
            isOneToOne: false
            referencedRelation: "punch_qr_devices"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_location_id_fkey"
            columns: ["tenant_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_workplace_version_fk"
            columns: ["tenant_id", "workplace_setting_version_id"]
            isOneToOne: false
            referencedRelation: "workplace_setting_versions"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          permission_id: string
          role_id: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          permission_id: string
          role_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          permission_id?: string
          role_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_tenant_id_role_id_fkey"
            columns: ["tenant_id", "role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      roles: {
        Row: {
          code: string
          created_at: string
          id: string
          is_system: boolean
          name: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_system?: boolean
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_system?: boolean
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_assignments: {
        Row: {
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          is_day_off: boolean
          is_store_closed: boolean
          leave_code: string | null
          notes: string | null
          schedule_version_id: string
          shift_id: string | null
          tenant_id: string
          updated_at: string
          work_date: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          is_day_off?: boolean
          is_store_closed?: boolean
          leave_code?: string | null
          notes?: string | null
          schedule_version_id: string
          shift_id?: string | null
          tenant_id: string
          updated_at?: string
          work_date: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          is_day_off?: boolean
          is_store_closed?: boolean
          leave_code?: string | null
          notes?: string | null
          schedule_version_id?: string
          shift_id?: string | null
          tenant_id?: string
          updated_at?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_assignments_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "schedule_assignments_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "schedule_assignments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_assignments_tenant_id_schedule_version_id_fkey"
            columns: ["tenant_id", "schedule_version_id"]
            isOneToOne: false
            referencedRelation: "schedule_versions"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "schedule_assignments_tenant_id_shift_id_fkey"
            columns: ["tenant_id", "shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      schedule_leave_links: {
        Row: {
          created_at: string
          created_by: string
          managed: boolean
          schedule_assignment_id: string
          tenant_id: string
          work_request_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          managed: boolean
          schedule_assignment_id: string
          tenant_id: string
          work_request_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          managed?: boolean
          schedule_assignment_id?: string
          tenant_id?: string
          work_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_leave_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_leave_links_tenant_id_schedule_assignment_id_fkey"
            columns: ["tenant_id", "schedule_assignment_id"]
            isOneToOne: false
            referencedRelation: "schedule_assignments"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "schedule_leave_links_tenant_id_work_request_id_fkey"
            columns: ["tenant_id", "work_request_id"]
            isOneToOne: false
            referencedRelation: "work_requests"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      schedule_versions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          period_end: string
          period_start: string
          published_at: string | null
          published_by: string | null
          status: Database["public"]["Enums"]["schedule_version_status"]
          tenant_id: string
          updated_at: string
          version: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          period_end: string
          period_start: string
          published_at?: string | null
          published_by?: string | null
          status?: Database["public"]["Enums"]["schedule_version_status"]
          tenant_id: string
          updated_at?: string
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          period_end?: string
          period_start?: string
          published_at?: string | null
          published_by?: string | null
          status?: Database["public"]["Enums"]["schedule_version_status"]
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "schedule_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_segments: {
        Row: {
          created_at: string
          end_minute: number
          id: string
          segment_order: number
          shift_id: string
          start_minute: number
          tenant_id: string
        }
        Insert: {
          created_at?: string
          end_minute: number
          id?: string
          segment_order: number
          shift_id: string
          start_minute: number
          tenant_id: string
        }
        Update: {
          created_at?: string
          end_minute?: number
          id?: string
          segment_order?: number
          shift_id?: string
          start_minute?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_segments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_segments_tenant_id_shift_id_fkey"
            columns: ["tenant_id", "shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      shifts: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["organization_status"]
          tenant_id: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["organization_status"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["organization_status"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shifts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_memberships: {
        Row: {
          created_at: string
          id: string
          joined_at: string | null
          status: Database["public"]["Enums"]["membership_status"]
          tenant_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          joined_at?: string | null
          status?: Database["public"]["Enums"]["membership_status"]
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          joined_at?: string | null
          status?: Database["public"]["Enums"]["membership_status"]
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_memberships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
          status: Database["public"]["Enums"]["organization_status"]
          timezone: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
          status?: Database["public"]["Enums"]["organization_status"]
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
          status?: Database["public"]["Enums"]["organization_status"]
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      work_request_attachments: {
        Row: {
          content_type: string
          created_at: string
          file_name: string
          id: string
          object_path: string
          size_bytes: number
          tenant_id: string
          uploaded_by: string | null
          work_request_id: string
        }
        Insert: {
          content_type: string
          created_at?: string
          file_name: string
          id?: string
          object_path: string
          size_bytes: number
          tenant_id: string
          uploaded_by?: string | null
          work_request_id: string
        }
        Update: {
          content_type?: string
          created_at?: string
          file_name?: string
          id?: string
          object_path?: string
          size_bytes?: number
          tenant_id?: string
          uploaded_by?: string | null
          work_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_request_attachments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_request_attachments_tenant_id_work_request_id_fkey"
            columns: ["tenant_id", "work_request_id"]
            isOneToOne: false
            referencedRelation: "work_requests"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      work_request_decisions: {
        Row: {
          decided_at: string
          decided_by: string
          decision: Database["public"]["Enums"]["work_request_decision_type"]
          id: string
          review_note: string | null
          tenant_id: string
          work_request_id: string
        }
        Insert: {
          decided_at?: string
          decided_by: string
          decision: Database["public"]["Enums"]["work_request_decision_type"]
          id?: string
          review_note?: string | null
          tenant_id: string
          work_request_id: string
        }
        Update: {
          decided_at?: string
          decided_by?: string
          decision?: Database["public"]["Enums"]["work_request_decision_type"]
          id?: string
          review_note?: string | null
          tenant_id?: string
          work_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_request_decisions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_request_decisions_tenant_id_work_request_id_fkey"
            columns: ["tenant_id", "work_request_id"]
            isOneToOne: false
            referencedRelation: "work_requests"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      work_request_withdrawals: {
        Row: {
          id: string
          tenant_id: string
          withdrawn_at: string
          withdrawn_by: string
          work_request_id: string
        }
        Insert: {
          id?: string
          tenant_id: string
          withdrawn_at?: string
          withdrawn_by: string
          work_request_id: string
        }
        Update: {
          id?: string
          tenant_id?: string
          withdrawn_at?: string
          withdrawn_by?: string
          work_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_request_withdrawals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_request_withdrawals_tenant_id_work_request_id_fkey"
            columns: ["tenant_id", "work_request_id"]
            isOneToOne: false
            referencedRelation: "work_requests"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      work_requests: {
        Row: {
          employee_id: string
          ends_at: string
          id: string
          idempotency_key: string
          leave_type_id: string | null
          reason: string
          request_type: Database["public"]["Enums"]["work_request_type"]
          requested_at: string
          requested_by: string
          requested_minutes: number
          starts_at: string
          tenant_id: string
          timezone: string
        }
        Insert: {
          employee_id: string
          ends_at: string
          id?: string
          idempotency_key: string
          leave_type_id?: string | null
          reason: string
          request_type: Database["public"]["Enums"]["work_request_type"]
          requested_at?: string
          requested_by: string
          requested_minutes: number
          starts_at: string
          tenant_id: string
          timezone: string
        }
        Update: {
          employee_id?: string
          ends_at?: string
          id?: string
          idempotency_key?: string
          leave_type_id?: string | null
          reason?: string
          request_type?: Database["public"]["Enums"]["work_request_type"]
          requested_at?: string
          requested_by?: string
          requested_minutes?: number
          starts_at?: string
          tenant_id?: string
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_requests_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "work_requests_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "work_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_requests_tenant_id_leave_type_id_fkey"
            columns: ["tenant_id", "leave_type_id"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      workplace_setting_versions: {
        Row: {
          address: string
          created_at: string
          created_by: string
          effective_from: string
          id: string
          latitude: number
          longitude: number
          max_accuracy_m: number
          mode: string
          name: string
          radius_m: number
          tenant_id: string
        }
        Insert: {
          address: string
          created_at?: string
          created_by: string
          effective_from: string
          id?: string
          latitude: number
          longitude: number
          max_accuracy_m: number
          mode: string
          name: string
          radius_m: number
          tenant_id: string
        }
        Update: {
          address?: string
          created_at?: string
          created_by?: string
          effective_from?: string
          id?: string
          latitude?: number
          longitude?: number
          max_accuracy_m?: number
          mode?: string
          name?: string
          radius_m?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workplace_setting_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      active_punch_records: {
        Row: {
          accuracy_m: number | null
          client_occurred_at: string | null
          created_at: string | null
          created_by: string | null
          employee_id: string | null
          event_type: Database["public"]["Enums"]["punch_event_type"] | null
          id: string | null
          idempotency_key: string | null
          latitude: number | null
          location_consent_at: string | null
          location_distance_m: number | null
          location_id: string | null
          location_verification:
            | Database["public"]["Enums"]["punch_location_verification"]
            | null
          longitude: number | null
          occurred_at: string | null
          punch_action: string | null
          qr_device_id: string | null
          qr_token_hash: string | null
          source: Database["public"]["Enums"]["punch_source"] | null
          starts_afternoon_meal: boolean | null
          tenant_id: string | null
          timezone: string | null
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
          work_date: string | null
          workplace_setting_version_id: string | null
        }
        Insert: {
          accuracy_m?: number | null
          client_occurred_at?: string | null
          created_at?: string | null
          created_by?: string | null
          employee_id?: string | null
          event_type?: Database["public"]["Enums"]["punch_event_type"] | null
          id?: string | null
          idempotency_key?: string | null
          latitude?: number | null
          location_consent_at?: string | null
          location_distance_m?: number | null
          location_id?: string | null
          location_verification?:
            | Database["public"]["Enums"]["punch_location_verification"]
            | null
          longitude?: number | null
          occurred_at?: string | null
          punch_action?: string | null
          qr_device_id?: string | null
          qr_token_hash?: string | null
          source?: Database["public"]["Enums"]["punch_source"] | null
          starts_afternoon_meal?: boolean | null
          tenant_id?: string | null
          timezone?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          work_date?: string | null
          workplace_setting_version_id?: string | null
        }
        Update: {
          accuracy_m?: number | null
          client_occurred_at?: string | null
          created_at?: string | null
          created_by?: string | null
          employee_id?: string | null
          event_type?: Database["public"]["Enums"]["punch_event_type"] | null
          id?: string | null
          idempotency_key?: string | null
          latitude?: number | null
          location_consent_at?: string | null
          location_distance_m?: number | null
          location_id?: string | null
          location_verification?:
            | Database["public"]["Enums"]["punch_location_verification"]
            | null
          longitude?: number | null
          occurred_at?: string | null
          punch_action?: string | null
          qr_device_id?: string | null
          qr_token_hash?: string | null
          source?: Database["public"]["Enums"]["punch_source"] | null
          starts_afternoon_meal?: boolean | null
          tenant_id?: string | null
          timezone?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          work_date?: string | null
          workplace_setting_version_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "punch_records_qr_device_fk"
            columns: ["tenant_id", "qr_device_id"]
            isOneToOne: false
            referencedRelation: "punch_qr_devices"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_location_id_fkey"
            columns: ["tenant_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_workplace_version_fk"
            columns: ["tenant_id", "workplace_setting_version_id"]
            isOneToOne: false
            referencedRelation: "workplace_setting_versions"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      attendance_correction_requests: {
        Row: {
          employee_id: string | null
          id: string | null
          idempotency_key: string | null
          proposed_event_type:
            | Database["public"]["Enums"]["punch_event_type"]
            | null
          proposed_occurred_at: string | null
          punch_action: string | null
          reason: string | null
          requested_at: string | null
          requested_by: string | null
          starts_afternoon_meal: boolean | null
          tenant_id: string | null
          timezone: string | null
          work_date: string | null
        }
        Insert: {
          employee_id?: string | null
          id?: string | null
          idempotency_key?: string | null
          proposed_event_type?:
            | Database["public"]["Enums"]["punch_event_type"]
            | null
          proposed_occurred_at?: string | null
          punch_action?: string | null
          reason?: string | null
          requested_at?: string | null
          requested_by?: string | null
          starts_afternoon_meal?: boolean | null
          tenant_id?: string | null
          timezone?: string | null
          work_date?: string | null
        }
        Update: {
          employee_id?: string | null
          id?: string | null
          idempotency_key?: string | null
          proposed_event_type?:
            | Database["public"]["Enums"]["punch_event_type"]
            | null
          proposed_occurred_at?: string | null
          punch_action?: string | null
          reason?: string | null
          requested_at?: string | null
          requested_by?: string | null
          starts_afternoon_meal?: boolean | null
          tenant_id?: string | null
          timezone?: string | null
          work_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "punch_correction_requests_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_correction_requests_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_correction_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_punch_records: {
        Row: {
          accuracy_m: number | null
          client_occurred_at: string | null
          created_at: string | null
          created_by: string | null
          employee_id: string | null
          event_type: Database["public"]["Enums"]["punch_event_type"] | null
          id: string | null
          idempotency_key: string | null
          latitude: number | null
          location_consent_at: string | null
          location_distance_m: number | null
          location_id: string | null
          location_verification:
            | Database["public"]["Enums"]["punch_location_verification"]
            | null
          longitude: number | null
          occurred_at: string | null
          punch_action: string | null
          qr_device_id: string | null
          qr_token_hash: string | null
          source: Database["public"]["Enums"]["punch_source"] | null
          starts_afternoon_meal: boolean | null
          tenant_id: string | null
          timezone: string | null
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
          work_date: string | null
          workplace_setting_version_id: string | null
        }
        Insert: {
          accuracy_m?: number | null
          client_occurred_at?: string | null
          created_at?: string | null
          created_by?: string | null
          employee_id?: string | null
          event_type?: Database["public"]["Enums"]["punch_event_type"] | null
          id?: string | null
          idempotency_key?: string | null
          latitude?: number | null
          location_consent_at?: string | null
          location_distance_m?: number | null
          location_id?: string | null
          location_verification?:
            | Database["public"]["Enums"]["punch_location_verification"]
            | null
          longitude?: number | null
          occurred_at?: string | null
          punch_action?: string | null
          qr_device_id?: string | null
          qr_token_hash?: string | null
          source?: Database["public"]["Enums"]["punch_source"] | null
          starts_afternoon_meal?: boolean | null
          tenant_id?: string | null
          timezone?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          work_date?: string | null
          workplace_setting_version_id?: string | null
        }
        Update: {
          accuracy_m?: number | null
          client_occurred_at?: string | null
          created_at?: string | null
          created_by?: string | null
          employee_id?: string | null
          event_type?: Database["public"]["Enums"]["punch_event_type"] | null
          id?: string | null
          idempotency_key?: string | null
          latitude?: number | null
          location_consent_at?: string | null
          location_distance_m?: number | null
          location_id?: string | null
          location_verification?:
            | Database["public"]["Enums"]["punch_location_verification"]
            | null
          longitude?: number | null
          occurred_at?: string | null
          punch_action?: string | null
          qr_device_id?: string | null
          qr_token_hash?: string | null
          source?: Database["public"]["Enums"]["punch_source"] | null
          starts_afternoon_meal?: boolean | null
          tenant_id?: string | null
          timezone?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          work_date?: string | null
          workplace_setting_version_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "punch_records_qr_device_fk"
            columns: ["tenant_id", "qr_device_id"]
            isOneToOne: false
            referencedRelation: "punch_qr_devices"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "punch_records_tenant_id_location_id_fkey"
            columns: ["tenant_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "punch_workplace_version_fk"
            columns: ["tenant_id", "workplace_setting_version_id"]
            isOneToOne: false
            referencedRelation: "workplace_setting_versions"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      employee_master_current: {
        Row: {
          address: string | null
          archive_reason: string | null
          archived_at: string | null
          archived_by: string | null
          auth_user_id: string | null
          birth_date: string | null
          created_at: string | null
          department_id: string | null
          department_name: string | null
          effective_from: string | null
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          employee_no: string | null
          employment_record_id: string | null
          employment_type: Database["public"]["Enums"]["employment_type"] | null
          english_name: string | null
          full_name: string | null
          gender: Database["public"]["Enums"]["gender_type"] | null
          hire_date: string | null
          id: string | null
          mobile: string | null
          national_id_last4: string | null
          notes: string | null
          photo_path: string | null
          position_id: string | null
          position_name: string | null
          probation_end_date: string | null
          status: Database["public"]["Enums"]["employee_status"] | null
          supervisor_employee_id: string | null
          supervisor_name: string | null
          tenant_id: string | null
          termination_date: string | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      valid_annual_leave_grants: {
        Row: {
          created_at: string | null
          employee_id: string | null
          granted_days: number | null
          granted_minutes: number | null
          id: string | null
          period_end_exclusive: string | null
          period_start: string | null
          policy_version_id: string | null
          service_milestone_months: number | null
          settlement_status: string | null
          tenant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "annual_leave_grants_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_master_current"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_grants_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "annual_leave_grants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annual_leave_grants_tenant_id_policy_version_id_fkey"
            columns: ["tenant_id", "policy_version_id"]
            isOneToOne: false
            referencedRelation: "annual_leave_policy_versions"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
    }
    Functions: {
      add_annual_leave_adjustment: {
        Args: {
          p_adjustment_minutes: number
          p_grant_id: string
          p_reason: string
          p_tenant_id: string
        }
        Returns: string
      }
      add_payroll_adjustment: {
        Args: {
          p_amount_cents: number
          p_entry_id: string
          p_kind: Database["public"]["Enums"]["payroll_item_kind"]
          p_name: string
          p_note: string
          p_tenant_id: string
        }
        Returns: string
      }
      add_payroll_adjustment_once: {
        Args: {
          p_amount_cents: number
          p_entry_id: string
          p_idempotency_key: string
          p_kind: Database["public"]["Enums"]["payroll_item_kind"]
          p_name: string
          p_note: string
          p_tenant_id: string
        }
        Returns: string
      }
      annual_leave_days_for_milestone: {
        Args: { p_service_milestone_months: number }
        Returns: number
      }
      annual_leave_grant_matches_hire_date: {
        Args: {
          p_days: number
          p_end_exclusive: string
          p_hire_date: string
          p_milestone_months: number
          p_start: string
        }
        Returns: boolean
      }
      annual_leave_statutory_tiers: { Args: never; Returns: Json }
      archive_employee: {
        Args: { p_employee_id: string; p_reason: string; p_tenant_id: string }
        Returns: Json
      }
      assert_payroll_advance_draft_period: {
        Args: { p_period_month: string; p_tenant_id: string }
        Returns: undefined
      }
      assert_payroll_advance_settlement: {
        Args: { p_period_id: string; p_period_month: string; p_tenant_id: string }
        Returns: undefined
      }
      assign_schedule_shift: {
        Args: {
          p_employee_id: string
          p_notes: string
          p_schedule_version_id: string
          p_shift_id: string
          p_tenant_id: string
          p_work_date: string
        }
        Returns: string
      }
      attach_work_request_proof: {
        Args: {
          p_content_type: string
          p_file_name: string
          p_object_path: string
          p_request_id: string
          p_size_bytes: number
          p_tenant_id: string
        }
        Returns: string
      }
      calculate_attendance: {
        Args: { p_date_from: string; p_date_to: string; p_tenant_id: string }
        Returns: string
      }
      calculate_attendance_v1: {
        Args: { p_date_from: string; p_date_to: string; p_tenant_id: string }
        Returns: string
      }
      calculate_payroll_draft: {
        Args: { p_period_id: string; p_tenant_id: string }
        Returns: number
      }
      can_read_locked_payroll: {
        Args: {
          p_employee_id?: string
          p_period_id: string
          p_tenant_id: string
        }
        Returns: boolean
      }
      change_employee_account_username: {
        Args: { p_employee_id: string; p_tenant_id: string; p_username: string }
        Returns: undefined
      }
      claim_meal_push_jobs: { Args: never; Returns: Json }
      claim_meal_push_jobs_v2: { Args: never; Returns: Json }
      complete_meal_push_job: {
        Args: { p_job_id: string; p_lease_id: string }
        Returns: undefined
      }
      create_attendance_rule_set: {
        Args: {
          p_early_leave_grace_minutes: number
          p_effective_from: string
          p_late_grace_minutes: number
          p_tenant_id: string
        }
        Returns: string
      }
      create_employee: {
        Args: {
          p_email: string
          p_employee_no: string
          p_full_name: string
          p_hire_date: string
          p_notes: string
          p_phone: string
          p_preferred_name: string
          p_status: Database["public"]["Enums"]["employee_status"]
          p_tenant_id: string
        }
        Returns: string
      }
      create_employee_master: {
        Args: {
          p_address: string
          p_birth_date: string
          p_department_name: string
          p_email: string
          p_emergency_contact_name: string
          p_emergency_contact_phone: string
          p_employee_no: string
          p_employment_type: Database["public"]["Enums"]["employment_type"]
          p_english_name: string
          p_full_name: string
          p_gender: Database["public"]["Enums"]["gender_type"]
          p_hire_date: string
          p_mobile: string
          p_national_id_ciphertext: string
          p_national_id_hash: string
          p_national_id_last4: string
          p_notes: string
          p_position_name: string
          p_probation_end_date: string
          p_status: Database["public"]["Enums"]["employee_status"]
          p_supervisor_employee_id: string
          p_tenant_id: string
          p_termination_date: string
        }
        Returns: string
      }
      create_payroll_advance: {
        Args: {
          p_advance_id: string
          p_amount_cents: number
          p_employee_id: string
          p_payment_method: string
          p_period_month: string
          p_settlement_agreed: boolean
          p_tenant_id: string
        }
        Returns: Json
      }
      create_payroll_period: {
        Args: {
          p_pay_date: string
          p_period_month: string
          p_tenant_id: string
        }
        Returns: string
      }
      create_punch_qr_device: {
        Args: { p_name: string; p_tenant_id: string }
        Returns: {
          device_id: string
          pairing_code: string
          pairing_expires_at: string
        }[]
      }
      create_schedule_draft: {
        Args: {
          p_period_end: string
          p_period_start: string
          p_tenant_id: string
        }
        Returns: string
      }
      create_work_request: {
        Args: {
          p_ends_local: string
          p_idempotency_key: string
          p_leave_type_id: string
          p_reason: string
          p_request_type: Database["public"]["Enums"]["work_request_type"]
          p_starts_local: string
          p_tenant_id: string
        }
        Returns: string
      }
      current_user_has_permission: {
        Args: { p_permission_code: string; p_tenant_id: string }
        Returns: boolean
      }
      current_user_tenant_ids: { Args: never; Returns: string[] }
      decide_punch_correction: {
        Args: {
          p_decision: Database["public"]["Enums"]["punch_correction_decision_type"]
          p_request_id: string
          p_review_note: string
          p_tenant_id: string
        }
        Returns: string
      }
      decide_work_request: {
        Args: {
          p_decision: Database["public"]["Enums"]["work_request_decision_type"]
          p_request_id: string
          p_review_note: string
          p_tenant_id: string
        }
        Returns: string
      }
      delete_holiday_entry: {
        Args: { p_holiday_id: string; p_tenant_id: string }
        Returns: undefined
      }
      delete_unreferenced_employee: {
        Args: { p_employee_id: string; p_tenant_id: string }
        Returns: Json
      }
      employee_deletion_blockers: {
        Args: { p_employee_id: string; p_tenant_id: string }
        Returns: string[]
      }
      enqueue_notification: {
        Args: {
          p_body: string
          p_entity_id: string
          p_entity_type: string
          p_event_key: string
          p_href: string
          p_kind: string
          p_recipient_user_id: string
          p_tenant_id: string
          p_title: string
        }
        Returns: undefined
      }
      get_annual_leave_balance: {
        Args: { p_as_of?: string; p_employee_id: string; p_tenant_id: string }
        Returns: Json
      }
      get_audit_log_page: {
        Args: { p_before?: string; p_limit?: number; p_tenant_id: string }
        Returns: {
          action: string
          actor_email: string
          actor_user_id: string
          after_data: Json
          before_data: Json
          entity_id: string
          entity_type: string
          id: number
          occurred_at: string
          request_id: string
        }[]
      }
      get_automatic_meal_records: {
        Args: {
          p_date_from: string
          p_date_to: string
          p_employee_id?: string
          p_tenant_id: string
        }
        Returns: {
          employee_id: string
          id: string
          origin_correction_id: string
          origin_punch_id: string
          resumes_at: string
          started_at: string
          work_date: string
        }[]
      }
      get_current_workspace_context: {
        Args: never
        Returns: {
          can_manage_access: boolean
          can_manage_attendance: boolean
          can_manage_employee: boolean
          can_manage_payroll: boolean
          can_manage_request: boolean
          can_manage_schedule: boolean
          can_manage_settings: boolean
          can_read_audit: boolean
          can_receive_break_notifications: boolean
          email: string
          employee_id: string
          tenant_id: string
          tenant_name: string
          user_id: string
          user_metadata: Json
        }[]
      }
      assert_four_week_schedule: { Args: { p_tenant_id: string; p_candidate: string }; Returns: undefined }
      assert_rest_day_overtime_schedule: { Args: { p_tenant_id: string; p_employee_id: string; p_date: string }; Returns: undefined }
      decide_rest_day_overtime: { Args: { p_tenant_id: string; p_id: string; p_decision: string }; Returns: undefined }
      enable_rest_day_overtime: { Args: { p_tenant_id: string }; Returns: undefined }
      four_week_schedule_cells: {
        Args: { p_tenant_id: string; p_from: string; p_to: string; p_candidate: string }
        Returns: { employee_id: string; work_date: string; day_kind: string; normal_minutes: number; employment_type: string }[]
      }
      get_four_week_schedule: { Args: { p_tenant_id: string; p_date: string; p_candidate?: string }; Returns: Json }
      invite_rest_day_overtime: { Args: { p_tenant_id: string; p_employee_id: string; p_dates: Json }; Returns: number }
      rest_day_schedule_version: { Args: { p_tenant_id: string; p_date: string; p_candidate: string }; Returns: string }
      rest_day_overtime_minutes: { Args: { p_tenant_id: string; p_employee_id: string; p_date: string }; Returns: number }
      rest_day_overtime_month_minutes: { Args: { p_tenant_id: string; p_employee_id: string; p_date: string }; Returns: number }
      rest_day_overtime_pay_cents: { Args: { p_hourly_cents: number; p_minutes: number }; Returns: number }
      get_employee_admin_permissions: {
        Args: { p_employee_id: string; p_tenant_id: string }
        Returns: Json
      }
      get_employee_attendance_context: {
        Args: {
          p_date_from: string
          p_date_to: string
          p_employee_id: string
          p_tenant_id: string
        }
        Returns: Json
      }
      get_employee_deletion_eligibility: {
        Args: { p_employee_id: string; p_tenant_id: string }
        Returns: Json
      }
      get_my_annual_leave_balance: { Args: { p_as_of?: string }; Returns: Json }
      get_my_payroll_advances: {
        Args: { p_advance_id?: string; p_offset?: number; p_tenant_id: string }
        Returns: Json
      }
      get_my_attendance_overview: {
        Args: {
          p_day_limit?: number
          p_punch_limit?: number
          p_request_limit?: number
        }
        Returns: Json
      }
      get_my_published_days_off: {
        Args: { p_date_from: string; p_date_to: string }
        Returns: {
          work_date: string
        }[]
      }
      get_my_published_schedule: {
        Args: { p_date_from: string; p_date_to: string }
        Returns: {
          employee_id: string
          end_minute: number
          segment_order: number
          shift_code: string
          shift_id: string
          shift_name: string
          start_minute: number
          work_date: string
        }[]
      }
      get_my_published_store_closed: {
        Args: { p_date_from: string; p_date_to: string }
        Returns: {
          work_date: string
        }[]
      }
      get_my_punch_policy: { Args: never; Returns: Json }
      get_natural_disaster_day: {
        Args: { p_tenant_id: string; p_work_date: string }
        Returns: Json
      }
      get_payroll_signing_entry: {
        Args: { p_entry_id: string; p_tenant_id: string }
        Returns: Json
      }
      get_stale_voided_punch_dates: {
        Args: { p_tenant_id: string }
        Returns: {
          work_date: string
        }[]
      }
      invoke_meal_push_scheduler: { Args: never; Returns: undefined }
      is_lunch_shift_code: { Args: { p_code: string }; Returns: boolean }
      issue_punch_qr_token: {
        Args: { p_credential: string; p_device_id: string }
        Returns: {
          device_name: string
          expires_at: string
          qr_value: string
          tenant_name: string
        }[]
      }
      link_employee_auth_account: {
        Args: {
          p_auth_user_id: string
          p_employee_id: string
          p_tenant_id: string
          p_username: string
        }
        Returns: undefined
      }
      mark_all_notifications_read: {
        Args: { p_tenant_id: string }
        Returns: number
      }
      mark_meal_push_delivered: {
        Args: {
          p_job_id: string
          p_lease_id: string
          p_subscription_id: string
        }
        Returns: undefined
      }
      mark_notification_read: {
        Args: { p_notification_id: string }
        Returns: undefined
      }
      meal_break_intervals: {
        Args: {
          p_employee_id: string
          p_tenant_id: string
          p_work_date: string
        }
        Returns: {
          ends_at: string
          starts_at: string
        }[]
      }
      natural_disaster_annual_context: {
        Args: {
          p_employee_id: string
          p_tenant_id: string
          p_work_date: string
        }
        Returns: Json
      }
      natural_disaster_day_basis: {
        Args: {
          p_employee_id: string
          p_tenant_id: string
          p_work_date: string
        }
        Returns: {
          expected_to_work: boolean
          has_attendance: boolean
          has_leave: boolean
          monthly_salary_cents: number
          national_holiday: boolean
          pay_basis: string
          scheduled_minutes: number
        }[]
      }
      natural_disaster_payroll_effects: {
        Args: {
          p_date_from: string
          p_date_to: string
          p_employee_id: string
          p_tenant_id: string
        }
        Returns: {
          conflict: boolean
          day_version_id: string
          employee_version_id: string
          name: string
          status: string
          unissued_cents: number
          work_date: string
        }[]
      }
      notify_permission_holders: {
        Args: {
          p_body: string
          p_entity_id: string
          p_entity_type: string
          p_event_key: string
          p_href: string
          p_kind: string
          p_permission_code: string
          p_tenant_id: string
          p_title: string
        }
        Returns: undefined
      }
      pair_punch_qr_device: {
        Args: { p_pairing_code: string }
        Returns: {
          credential: string
          device_id: string
          device_name: string
          tenant_name: string
        }[]
      }
      has_legacy_payroll_advance: {
        Args: { p_entry_id: string; p_tenant_id: string }
        Returns: boolean
      }
      payroll_advance_period_entries: {
        Args: { p_period_id: string; p_tenant_id: string }
        Returns: { employee_id: string; entry_id: string; period_month: string }[]
      }
      payroll_advance_prepayment_agreement: {
        Args: { p_amount_cents: number; p_payment_method: string; p_period_month: string }
        Returns: string
      }
      payroll_advance_settlement_items: {
        Args: { p_period_id: string; p_tenant_id: string }
        Returns: { advance_id: string; amount_cents: number; entry_id: string; original_amount_cents: number; paid_at: string }[]
      }
      payroll_premium_cents: {
        Args: {
          p_insured_cents: number
          p_rate_ppm: number
          p_share_ppm: number
        }
        Returns: number
      }
      payroll_prorated_cents: {
        Args: {
          p_hourly_cents: number
          p_minutes: number
          p_multiplier_ppm: number
        }
        Returns: number
      }
      payroll_receipt_snapshot: {
        Args: { p_entry_id: string; p_tenant_id: string }
        Returns: Json
      }
      publish_schedule: {
        Args: { p_schedule_version_id: string; p_tenant_id: string }
        Returns: undefined
      }
      publish_schedule_without_leave: {
        Args: { p_schedule_version_id: string; p_tenant_id: string }
        Returns: undefined
      }
      record_employee_password_reset: {
        Args: { p_employee_id: string; p_tenant_id: string }
        Returns: undefined
      }
      record_gps_punch: {
        Args: {
          p_accuracy_m: number
          p_client_occurred_at: string
          p_idempotency_key: string
          p_latitude: number
          p_location_consent: boolean
          p_longitude: number
          p_tenant_id: string
          p_timezone: string
        }
        Returns: string
      }
      record_gps_punch_action: {
        Args: {
          p_accuracy_m: number
          p_action: string
          p_client_occurred_at: string
          p_idempotency_key: string
          p_latitude: number
          p_location_consent: boolean
          p_longitude: number
          p_tenant_id: string
          p_timezone: string
        }
        Returns: string
      }
      record_qr_punch: {
        Args: {
          p_device_id: string
          p_idempotency_key: string
          p_tenant_id: string
          p_token: string
        }
        Returns: string
      }
      record_qr_punch_action: {
        Args: {
          p_action: string
          p_device_id: string
          p_idempotency_key: string
          p_tenant_id: string
          p_token: string
        }
        Returns: string
      }
      record_self_password_change: {
        Args: { p_tenant_id: string }
        Returns: undefined
      }
      remove_my_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      remove_payroll_adjustment: {
        Args: { p_item_id: string; p_tenant_id: string }
        Returns: undefined
      }
      renew_punch_qr_pairing: {
        Args: { p_device_id: string; p_tenant_id: string }
        Returns: {
          pairing_code: string
          pairing_expires_at: string
        }[]
      }
      request_punch_correction: {
        Args: {
          p_event_type: Database["public"]["Enums"]["punch_event_type"]
          p_idempotency_key: string
          p_proposed_occurred_at: string
          p_reason: string
          p_tenant_id: string
          p_timezone: string
          p_work_date: string
        }
        Returns: string
      }
      request_punch_correction_action: {
        Args: {
          p_action: string
          p_event_type: Database["public"]["Enums"]["punch_event_type"]
          p_idempotency_key: string
          p_proposed_occurred_at: string
          p_reason: string
          p_tenant_id: string
          p_timezone: string
          p_work_date: string
        }
        Returns: string
      }
      restore_archived_employee: {
        Args: { p_employee_id: string; p_tenant_id: string }
        Returns: Json
      }
      review_payroll_period: {
        Args: {
          p_period_id: string
          p_review_note: string
          p_tenant_id: string
        }
        Returns: undefined
      }
      revoke_punch_qr_device: {
        Args: { p_device_id: string; p_tenant_id: string }
        Returns: undefined
      }
      save_annual_leave_policy: {
        Args: {
          p_effective_from: string
          p_source_note: string
          p_standard_day_minutes: number
          p_tenant_id: string
        }
        Returns: string
      }
      save_employee_compensation: {
        Args: {
          p_effective_from: string
          p_employee_id: string
          p_note: string
          p_pay_basis: string
          p_rate_cents: number
          p_tenant_id: string
        }
        Returns: string
      }
      save_employee_statutory_profile: {
        Args: {
          p_effective_from: string
          p_employee_id: string
          p_employment_insured_salary_cents: number
          p_health_dependent_count: number
          p_health_insured_salary_cents: number
          p_income_tax_withholding_cents: number
          p_labor_insured_salary_cents: number
          p_note: string
          p_pension_salary_cents: number
          p_pension_voluntary_rate_ppm: number
          p_tenant_id: string
        }
        Returns: string
      }
      save_leave_pay_rule: {
        Args: {
          p_effective_from: string
          p_leave_type_id: string
          p_note: string
          p_paid_ratio_ppm: number
          p_tenant_id: string
        }
        Returns: string
      }
      save_my_push_subscription: {
        Args: {
          p_auth_key: string
          p_endpoint: string
          p_p256dh: string
          p_tenant_id: string
        }
        Returns: string
      }
      save_natural_disaster_day: {
        Args: {
          p_employees: Json
          p_name: string
          p_note: string
          p_tenant_id: string
          p_work_date: string
        }
        Returns: string
      }
      save_payroll_settings: {
        Args: {
          p_closing_day: number
          p_default_basis: string
          p_effective_from: string
          p_note: string
          p_pay_day: number
          p_pay_month_offset: number
          p_tenant_id: string
        }
        Returns: string
      }
      save_payroll_statutory_settings: {
        Args: {
          p_effective_from: string
          p_employment_employee_share_ppm: number
          p_employment_insurance_rate_ppm: number
          p_health_employee_share_ppm: number
          p_health_insurance_rate_ppm: number
          p_labor_employee_share_ppm: number
          p_labor_insurance_rate_ppm: number
          p_monthly_hour_divisor: number
          p_overtime_tier_1_minutes: number
          p_overtime_tier_1_multiplier_ppm: number
          p_overtime_tier_2_minutes: number
          p_overtime_tier_2_multiplier_ppm: number
          p_overtime_tier_3_minutes: number
          p_overtime_tier_3_multiplier_ppm: number
          p_pension_employer_rate_ppm: number
          p_source_note: string
          p_tenant_id: string
        }
        Returns: string
      }
      save_schedule_assignments: {
        Args: {
          p_assignments: Json
          p_schedule_version_id: string
          p_tenant_id: string
        }
        Returns: number
      }
      save_workplace_settings: {
        Args: {
          p_address: string
          p_effective_from: string
          p_latitude: number
          p_longitude: number
          p_max_accuracy_m: number
          p_mode: string
          p_name: string
          p_radius_m: number
          p_tenant_id: string
        }
        Returns: string
      }
      resolve_payroll_advance: {
        Args: {
          p_acknowledged: boolean
          p_advance_id: string
          p_applied_cents: number
          p_note: string
          p_tenant_id: string
        }
        Returns: Json
      }
      set_employee_admin_permissions: {
        Args: {
          p_employee_id: string
          p_permission_codes: string[]
          p_tenant_id: string
        }
        Returns: Json
      }
      set_employee_auth_account_status: {
        Args: {
          p_employee_id: string
          p_status: Database["public"]["Enums"]["employee_auth_status"]
          p_tenant_id: string
        }
        Returns: undefined
      }
      set_employee_payroll_participation: {
        Args: {
          p_employee_id: string
          p_included: boolean
          p_reason: string
          p_tenant_id: string
        }
        Returns: undefined
      }
      set_employee_photo: {
        Args: {
          p_employee_id: string
          p_photo_path: string
          p_tenant_id: string
        }
        Returns: undefined
      }
      set_payroll_advance_archived: {
        Args: { p_advance_id: string; p_archived: boolean; p_tenant_id: string }
        Returns: string
      }
      set_payroll_period_status: {
        Args: {
          p_period_id: string
          p_status: Database["public"]["Enums"]["payroll_period_status"]
          p_tenant_id: string
        }
        Returns: undefined
      }
      transition_payroll_advance: {
        Args: {
          p_acknowledged?: boolean
          p_action: string
          p_advance_id: string
          p_paid_on?: string
          p_reference?: string
          p_signature?: Json
          p_tenant_id: string
        }
        Returns: Json
      }
      sign_payroll_receipt: {
        Args: {
          p_acknowledged: boolean
          p_entry_id: string
          p_idempotency_key: string
          p_signature: Json
          p_snapshot_hash: string
          p_tenant_id: string
        }
        Returns: Json
      }
      sync_annual_leave_grants: {
        Args: { p_as_of?: string; p_tenant_id: string }
        Returns: number
      }
      sync_payroll_advance_items: {
        Args: { p_period_id: string; p_tenant_id: string }
        Returns: undefined
      }
      sync_employee_annual_leave: {
        Args: { p_as_of: string; p_employee_id: string; p_tenant_id: string }
        Returns: string
      }
      update_employee: {
        Args: {
          p_email: string
          p_employee_id: string
          p_employee_no: string
          p_full_name: string
          p_hire_date: string
          p_notes: string
          p_phone: string
          p_preferred_name: string
          p_status: Database["public"]["Enums"]["employee_status"]
          p_tenant_id: string
        }
        Returns: undefined
      }
      update_employee_master: {
        Args: {
          p_address: string
          p_birth_date: string
          p_department_name: string
          p_email: string
          p_emergency_contact_name: string
          p_emergency_contact_phone: string
          p_employee_id: string
          p_employee_no: string
          p_employment_type: Database["public"]["Enums"]["employment_type"]
          p_english_name: string
          p_full_name: string
          p_gender: Database["public"]["Enums"]["gender_type"]
          p_hire_date: string
          p_mobile: string
          p_national_id_ciphertext: string
          p_national_id_hash: string
          p_national_id_last4: string
          p_notes: string
          p_position_name: string
          p_probation_end_date: string
          p_status: Database["public"]["Enums"]["employee_status"]
          p_supervisor_employee_id: string
          p_tenant_id: string
          p_termination_date: string
        }
        Returns: undefined
      }
      upsert_employee_compensation: {
        Args: {
          p_effective_from: string
          p_employee_id: string
          p_monthly_base_cents: number
          p_note: string
          p_tenant_id: string
        }
        Returns: string
      }
      upsert_holiday_entry: {
        Args: {
          p_holiday_date: string
          p_kind: Database["public"]["Enums"]["holiday_kind"]
          p_name: string
          p_note: string
          p_tenant_id: string
        }
        Returns: string
      }
      upsert_leave_entitlement: {
        Args: {
          p_employee_id: string
          p_entitled_minutes: number
          p_entitlement_year: number
          p_leave_type_id: string
          p_note: string
          p_tenant_id: string
        }
        Returns: string
      }
      upsert_shift_template: {
        Args: {
          p_code: string
          p_name: string
          p_segments: Json
          p_tenant_id: string
        }
        Returns: string
      }
      valid_payroll_signature: { Args: { p_signature: Json }; Returns: boolean }
      validate_punch_action: {
        Args: {
          p_action: string
          p_employee_id: string
          p_tenant_id: string
          p_work_date: string
        }
        Returns: Database["public"]["Enums"]["punch_event_type"]
      }
      validate_punch_qr_token: {
        Args: {
          p_credential_hash: string
          p_current_expires_at: string
          p_current_hash: string
          p_device_id: string
          p_previous_expires_at: string
          p_previous_hash: string
          p_token: string
        }
        Returns: boolean
      }
      void_punch_records: {
        Args: { p_punch_ids: string[]; p_reason: string; p_tenant_id: string }
        Returns: number
      }
      weekday_shift_code_for_date: {
        Args: { p_work_date: string }
        Returns: string
      }
      withdraw_work_request: {
        Args: { p_request_id: string; p_tenant_id: string }
        Returns: string
      }
    }
    Enums: {
      attendance_day_status: "complete" | "exception" | "unscheduled" | "leave"
      attendance_exception_type:
        | "missing_clock_in"
        | "missing_clock_out"
        | "late"
        | "early_leave"
        | "unmatched_punch"
        | "unscheduled_punch"
      employee_auth_status: "active" | "suspended"
      employee_status: "active" | "on_leave" | "terminated"
      employment_type:
        | "full_time"
        | "part_time"
        | "hourly"
        | "contract"
        | "temporary"
      gender_type: "male" | "female" | "non_binary" | "undisclosed"
      holiday_kind: "national" | "company" | "makeup_workday"
      membership_status: "invited" | "active" | "suspended" | "revoked"
      organization_status: "active" | "inactive" | "archived"
      payroll_item_kind: "earning" | "deduction"
      payroll_period_status: "draft" | "reviewed" | "locked"
      punch_correction_decision_type: "approved" | "rejected"
      punch_event_type: "clock_in" | "clock_out"
      punch_location_verification:
        | "not_configured"
        | "inside_geofence"
        | "outside_geofence"
        | "unavailable"
      punch_source: "web_gps" | "qr"
      role_scope_type: "tenant" | "company" | "location" | "department" | "self"
      schedule_version_status: "draft" | "published" | "superseded"
      work_request_decision_type: "approved" | "rejected"
      work_request_type: "leave" | "overtime"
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
    Enums: {
      attendance_day_status: ["complete", "exception", "unscheduled", "leave"],
      attendance_exception_type: [
        "missing_clock_in",
        "missing_clock_out",
        "late",
        "early_leave",
        "unmatched_punch",
        "unscheduled_punch",
      ],
      employee_auth_status: ["active", "suspended"],
      employee_status: ["active", "on_leave", "terminated"],
      employment_type: [
        "full_time",
        "part_time",
        "hourly",
        "contract",
        "temporary",
      ],
      gender_type: ["male", "female", "non_binary", "undisclosed"],
      holiday_kind: ["national", "company", "makeup_workday"],
      membership_status: ["invited", "active", "suspended", "revoked"],
      organization_status: ["active", "inactive", "archived"],
      payroll_item_kind: ["earning", "deduction"],
      payroll_period_status: ["draft", "reviewed", "locked"],
      punch_correction_decision_type: ["approved", "rejected"],
      punch_event_type: ["clock_in", "clock_out"],
      punch_location_verification: [
        "not_configured",
        "inside_geofence",
        "outside_geofence",
        "unavailable",
      ],
      punch_source: ["web_gps", "qr"],
      role_scope_type: ["tenant", "company", "location", "department", "self"],
      schedule_version_status: ["draft", "published", "superseded"],
      work_request_decision_type: ["approved", "rejected"],
      work_request_type: ["leave", "overtime"],
    },
  },
} as const
