-- GharSim proposed schema (PostgreSQL 15+). Design reference, not a migration.
-- Rationale: docs/04-data-model.md
-- Money: numeric rupees. Lengths inside design documents: integer millimetres.

-- ---------- Accounts and projects ----------
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  display_name text,
  role text NOT NULL DEFAULT 'homeowner'
    CHECK (role IN ('homeowner','professional','catalogue_admin','admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));

CREATE TABLE markets (            -- pricing locations: Coimbatore, Chennai, ...
  id text PRIMARY KEY,            -- 'IN-TN-CBE'
  name text NOT NULL,
  state_code text NOT NULL,
  parent_id text REFERENCES markets(id)   -- fallback chain: city -> state -> national
);

CREATE TABLE projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id),
  name text NOT NULL,
  building_type text NOT NULL CHECK (building_type IN
    ('independent_house','apartment','villa','duplex','small_residential')),
  work_type text NOT NULL CHECK (work_type IN ('new_construction','renovation')),
  pin_code text CHECK (pin_code ~ '^[1-9][0-9]{5}$'),
  market_id text REFERENCES markets(id),
  declared_builtup_area_m2 numeric(10,2) CHECK (declared_builtup_area_m2 > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
CREATE INDEX projects_owner_idx ON projects (owner_id);

-- ---------- Design: one immutable document per version ----------
-- Buildings, floors, rooms, walls, openings, components, circuits, routes and
-- plumbing networks live inside `document`, validated by a versioned JSON Schema.
CREATE TABLE design_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version_no integer NOT NULL CHECK (version_no > 0),
  parent_id uuid REFERENCES design_versions(id),
  label text,
  schema_version integer NOT NULL,
  document jsonb NOT NULL,
  content_hash text NOT NULL,
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, version_no)
);

-- Autosave target. `revision` gives optimistic concurrency.
CREATE TABLE design_drafts (
  project_id uuid PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  base_version_id uuid REFERENCES design_versions(id),
  revision bigint NOT NULL DEFAULT 0,
  schema_version integer NOT NULL,
  document jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE floorplan_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  storage_key text NOT NULL,
  media_type text NOT NULL,
  page_no integer,
  mm_per_pixel numeric CHECK (mm_per_pixel > 0),  -- NULL until the user calibrates
  calibration jsonb,                              -- the two points and typed length
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Catalogue ----------
CREATE TABLE brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE
);

-- What the engines ask for, brand-neutral: "1.5 mm2 Cu FR house wire, black"
CREATE TABLE material_specs (
  id text PRIMARY KEY,                       -- 'wire.cu.fr.1_5.black'
  system text NOT NULL CHECK (system IN ('electrical','plumbing','common')),
  category text NOT NULL,
  name text NOT NULL,
  base_unit text NOT NULL CHECK (base_unit IN ('m','piece','kg','litre','lot')),
  attributes jsonb NOT NULL DEFAULT '{}',    -- csa_mm2, bore_mm, rating_a, ...
  standard_ref text,
  wastage_category text NOT NULL
);

-- What a shop sells: one brand, one product, one pack
CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  spec_id text NOT NULL REFERENCES material_specs(id),
  brand_id uuid NOT NULL REFERENCES brands(id),
  sku text,
  name text NOT NULL,
  pack_label text NOT NULL,                  -- 'coil', 'length', 'piece'
  pack_size numeric(12,3) NOT NULL CHECK (pack_size > 0),  -- in spec.base_unit
  sold_loose boolean NOT NULL DEFAULT false, -- may be cut to any length
  attributes jsonb NOT NULL DEFAULT '{}',    -- brand-tested values override the spec
  hsn_code text,
  active boolean NOT NULL DEFAULT true,
  UNIQUE NULLS NOT DISTINCT (brand_id, spec_id, sku, pack_size)
);

CREATE TABLE suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  market_id text REFERENCES markets(id)
);

-- Append-only: a price change is a new row.
CREATE TABLE price_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id),
  market_id text NOT NULL REFERENCES markets(id),
  supplier_id uuid REFERENCES suppliers(id),
  price_per_pack numeric(14,2) NOT NULL CHECK (price_per_pack >= 0),
  tax_inclusive boolean NOT NULL,            -- deliberately no default
  gst_rate numeric(5,4) NOT NULL CHECK (gst_rate BETWEEN 0 AND 1),
  source_type text NOT NULL CHECK (source_type IN
    ('manufacturer_list','supplier_quote','shop_survey','marketplace','sample')),
  source_ref text NOT NULL,                  -- document, URL or quote number
  in_stock boolean,
  observed_on date NOT NULL,
  valid_until date,
  recorded_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX price_lookup_idx ON price_records (product_id, market_id, observed_on DESC);

CREATE TABLE labour_rate_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id text NOT NULL REFERENCES markets(id),
  system text NOT NULL CHECK (system IN ('electrical','plumbing')),
  method text NOT NULL CHECK (method IN ('per_point','per_metre','daily','percentage')),
  activity text NOT NULL,                    -- 'light_point', 'conduit_run', 'electrician_day'
  rate numeric(14,4) NOT NULL CHECK (rate >= 0),
  scope_note text NOT NULL,                  -- what the rate includes, e.g. chasing
  source_type text NOT NULL,
  source_ref text NOT NULL,
  observed_on date NOT NULL
);

-- ---------- Engineering reference data ----------
CREATE TABLE standards (
  id text PRIMARY KEY,                       -- 'IS-732-2019'
  title text NOT NULL,
  edition text NOT NULL,
  status text NOT NULL CHECK (status IN ('current','superseded','withdrawn','unconfirmed')),
  status_checked_on date
);

-- Every threshold, factor and default used by an engine.
CREATE TABLE engineering_parameters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL,                         -- 'electrical.vdrop.max_pct.lighting'
  value jsonb NOT NULL,
  unit text,
  standard_id text REFERENCES standards(id),
  clause text,
  verification text NOT NULL CHECK (verification IN
    ('verified','text_read','secondary_source','planning_default')),
  verified_by text,
  dataset_version text NOT NULL,
  UNIQUE (key, dataset_version),
  CHECK (verification <> 'verified'
         OR (standard_id IS NOT NULL AND clause IS NOT NULL AND verified_by IS NOT NULL))
);

-- ---------- Estimates: frozen results ----------
CREATE TABLE estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  design_version_id uuid NOT NULL REFERENCES design_versions(id),
  estimate_no integer NOT NULL,
  engine_version text NOT NULL,
  parameter_dataset text NOT NULL,
  market_id text NOT NULL REFERENCES markets(id),
  price_as_of date NOT NULL,
  settings jsonb NOT NULL,                   -- wastage, labour method, contingency base...
  totals jsonb NOT NULL,
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, estimate_no)
);

CREATE TABLE estimate_line_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estimate_id uuid NOT NULL REFERENCES estimates(id) ON DELETE CASCADE,
  line_no integer NOT NULL,
  kind text NOT NULL CHECK (kind IN
    ('material','labour','equipment','transport','other')),
  system text NOT NULL CHECK (system IN ('electrical','plumbing','common')),
  spec_id text REFERENCES material_specs(id),
  product_id uuid REFERENCES products(id),
  price_record_id uuid REFERENCES price_records(id),
  labour_rate_id uuid REFERENCES labour_rate_records(id),
  description text NOT NULL,
  unit text NOT NULL,
  qty_theoretical numeric(14,3),
  qty_installation numeric(14,3),
  wastage_rate numeric(6,4),
  qty_required numeric(14,3),
  packs integer,
  qty_purchased numeric(14,3),
  unit_price_ex_tax numeric(14,4),           -- NULL = no price known, never zero
  override_reason text,                      -- set when a user typed the price
  gst_rate numeric(5,4),
  amount_ex_tax numeric(14,2),
  gst_amount numeric(14,2),
  UNIQUE (estimate_id, line_no),
  CHECK (kind <> 'material' OR spec_id IS NOT NULL),
  CHECK (qty_purchased IS NULL OR qty_purchased >= qty_required),
  CHECK (unit_price_ex_tax IS NULL OR kind <> 'material'
         OR price_record_id IS NOT NULL OR override_reason IS NOT NULL)
);

-- Traceability: which design elements produced this line, and how much each.
CREATE TABLE estimate_line_sources (
  line_item_id uuid NOT NULL REFERENCES estimate_line_items(id) ON DELETE CASCADE,
  element_id text NOT NULL,                  -- id inside design_versions.document
  quantity numeric(14,3) NOT NULL,
  formula_id text NOT NULL,                  -- 'ELEC-QTY-01'
  detail jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (line_item_id, element_id, formula_id)
);

CREATE TABLE engineering_warnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estimate_id uuid NOT NULL REFERENCES estimates(id) ON DELETE CASCADE,
  rule_id text NOT NULL,                     -- 'E-CAB-01'
  severity text NOT NULL CHECK (severity IN ('information','warning','critical')),
  element_ids text[] NOT NULL,
  what text NOT NULL,
  why text NOT NULL,
  review text NOT NULL,
  inputs jsonb NOT NULL
);
