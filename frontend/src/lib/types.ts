export type Kind = "published" | "measured" | "reported" | "calculated" | "estimated" | "simulated";
export type Grade = "A" | "B" | "C" | "D";
export interface Spec {
  id: number; parameter: string; label: string; value: number; unit: string;
  original_value: number | null; original_unit: string | null; condition: string; condition_label: string;
  condition_note: string | null; operating_point: string | null; kind: Kind; bound: string | null;
  uncertainty: string | null; note: string | null; flagged: boolean; source_id: string | null;
  source_type: string | null; confidence: Grade;
}
export interface Headline { value: number; unit: string; condition: string; kind: Kind; bound: string | null }
export interface SystemSummary {
  slug: string; name: string; manufacturer: string | null; country: string | null; family: string; family_label: string;
  category: string; category_label: string; engine_type: string | null; application: string | null; status: string;
  status_label: string; first_operational: string | null; propellants: string | null; origin: string;
  headline: Record<"thrust" | "isp" | "mass" | "power", Headline | null>;
  confidence: { counts: Record<Grade, number>; total: number; overall: Grade | null };
  spec_count: number; source_count: number; created_at: string | null; updated_at: string | null; last_verified: string | null;
  favorite?: boolean;
}
export interface Source {
  id: string; title: string; organization: string; url: string; source_type: string; publication_date: string | null;
  access_date: string; notes: string | null; origin: string; related_systems?: string[];
}
export interface Derived {
  metric: string; label: string; value: number; unit: string; condition: string; condition_label: string;
  formula: string; assumptions: string[]; kind: "calculated";
  inputs: { spec_id: number; parameter: string; value: number; unit: string; kind: Kind; source_id: string | null }[];
}
export interface SystemDetail extends SystemSummary {
  description: string | null; limitations: string | null; cycle: string | null; first_operational_note: string | null;
  first_operational_source: string | null; specs: Spec[]; derived: Derived[]; sources: Source[];
  missing: { parameter: string; label: string }[]; confidence_rules: Record<Grade, string>;
  discrepancies: { parameter: string; label: string; condition: string; condition_label: string; operating_point: string | null; spread_pct: number; spec_ids: number[] }[];
}
export interface Facets {
  families: { key: string; label: string; count: number }[];
  categories: { key: string; label: string; family: string; count: number }[];
  countries: { key: string; count: number }[];
  statuses: { key: string; label: string; count: number }[];
  conditions: Record<string, string>; kinds: Record<Kind, string>;
  sorts: { key: string; label: string; available?: number }[];
  parameters: Record<string, { label: string; quantity: string; si_unit: string; help: string }>;
}
export interface PerfPoint extends Spec { slug: string; name: string; family: string; category: string; category_label: string }
