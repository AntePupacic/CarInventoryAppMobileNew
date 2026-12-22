export type DataType = 'text' | 'number' | 'select' | 'bool';
export type RelationType = 'alternative' | 'kit' | 'accessory' | 'replaced_by';
export type MovementType = 'initial' | 'in' | 'out' | 'adjust' | 'count' | 'transfer';

export interface Category {
  id: number;
  parent_id: number | null;
  name: string;
  sort_order: number;
  part_count: number;
  attr_count: number;
}

/** Kategorija u stablu (s podkategorijama i ukupnim brojem dijelova uključujući podkategorije). */
export interface CategoryNode extends Category {
  children: CategoryNode[];
  total: number;
  depth: number;
}

export interface Attribute {
  id: number;
  name: string;
  unit: string | null;
  data_type: DataType;
  options: string[];
}

export interface AttributeListItem extends Attribute {
  category_count: number;
  value_count: number;
  categories: string | null;
}

export interface EffectiveAttribute extends Attribute {
  source_category_id: number;
  source_category: string;
  depth: number;
}

export interface PartAttribute extends Attribute {
  value: string | null;
  orphan?: boolean;
  depth?: number;
  source_category?: string;
}

export interface Manufacturer {
  id: number;
  name: string;
  country: string | null;
  part_count: number;
}

export interface VehicleMake {
  id: number;
  name: string;
  model_count: number;
}

export interface VehicleModel {
  id: number;
  make_id: number;
  name: string;
  year_from: number | null;
  year_to: number | null;
  type_count: number;
}

export interface VehicleType {
  id: number;
  model_id: number;
  name: string;
  engine_code: string | null;
  fuel: string | null;
  power_kw: number | null;
  ccm: number | null;
  year_from: number | null;
  year_to: number | null;
  part_count?: number;
}

export interface PartRow {
  id: number;
  article_no: string | null;
  name: string;
  category_id: number;
  manufacturer_id: number | null;
  description: string | null;
  ean: string | null;
  price: number;
  quantity: number;
  min_quantity: number;
  location: string | null;
  image: string | null;
  created_at: string;
  updated_at: string;
  category_name: string | null;
  manufacturer_name: string | null;
}

/** Lokacija iz šifrarnika s brojem dijelova i komada na njoj */
export interface StockLocation {
  id: number;
  name: string;
  note: string | null;
  parts: number;
  quantity: number;
}

/** Količina dijela na jednoj lokaciji ('' = bez lokacije) */
export interface PartLocation {
  id: number;
  location: string;
  quantity: number;
}

export interface PartListItem extends PartRow {
  attr_summary: string | null;
  vehicle_count: number;
}

export interface PartVehicle extends VehicleType {
  model_name: string;
  make_id: number;
  make_name: string;
}

export interface PartModel {
  id: number;
  name: string;
  year_from: number | null;
  year_to: number | null;
  make_id: number;
  make_name: string;
}

export interface OeNumber {
  id?: number;
  oe_number: string;
  brand: string | null;
}

export interface RelatedPart {
  id: number;
  relation_type: RelationType;
  note: string | null;
  dir: 'in' | 'out';
  part_id: number;
  article_no: string | null;
  name: string;
  quantity: number;
  min_quantity: number;
  price: number;
  image: string | null;
  manufacturer_name: string | null;
}

export interface SameOePart extends Omit<RelatedPart, 'id' | 'relation_type' | 'note' | 'dir'> {
  oe_number: string;
}

export interface Movement {
  id: number;
  part_id: number | null;
  type: MovementType;
  delta: number;
  qty_after: number | null;
  unit_price: number | null;
  note: string | null;
  username: string | null;
  created_at: string;
  article_no: string | null;
  part_name: string | null;
  manufacturer_name: string | null;
  category_id?: number | null;
  current_quantity?: number | null;
  deleted?: number | boolean;
  category_path?: string;
  location?: string | null;
  /** samo premještaj: odredište i broj komada (delta je 0) */
  location_to?: string | null;
  moved_qty?: number | null;
}

export interface PartDetail extends PartRow {
  category_path: { id: number; name: string }[];
  attributes: PartAttribute[];
  vehicles: PartVehicle[];
  models: PartModel[];
  oe_numbers: OeNumber[];
  relations: RelatedPart[];
  same_oe: SameOePart[];
  movements: Movement[];
  locations?: PartLocation[];
}

export interface PartFilter {
  categoryId?: number | null;
  manufacturerId?: number | null;
  vehicleTypeId?: number | null;
  vehicleModelId?: number | null;
  vehicleMakeId?: number | null;
  lowStock?: boolean;
  inStock?: boolean;
  priceMin?: number;
  priceMax?: number;
  excludeId?: number | null;
  q?: string;
  attrFilters?: Record<string, string[]>;
  sort?: string;
  limit?: number;
  offset?: number;
}

export interface Facet {
  id: number;
  name: string;
  unit: string | null;
  data_type: DataType;
  values: { value: string; count: number }[];
}

export interface Stats {
  parts: number;
  quantity: number;
  value: number;
  low_stock: number;
}

export interface MovementFilter {
  from?: string;
  to?: string;
  type?: MovementType | '';
  partId?: number | null;
  categoryId?: number | null;
  q?: string;
  limit?: number;
  offset?: number;
}

export interface MovementSummary {
  count: number;
  parts: number;
  in_qty: number;
  out_qty: number;
  adjust_qty: number;
  initial_qty: number;
  in_value: number;
  out_value: number;
  adjust_value: number;
}

export interface PartInput {
  id?: number | null;
  article_no?: string;
  name: string;
  category_id: number | null;
  manufacturer_id?: number | null;
  description?: string;
  ean?: string;
  price?: string | number;
  quantity?: string | number;
  min_quantity?: string | number;
  location?: string;
  image?: string | null;
  attributes?: Record<string, string>;
  vehicles?: number[];
  models?: number[];
  oe_numbers?: { oe_number: string; brand: string }[];
  /** količine po lokaciji (cijeli popis); bez toga zaliha ostaje kakva jest */
  locations?: { id?: number; location: string; quantity: number }[];
}

// ================= PRETRAGA VOZILA (/vehicle-parts/vehicles) =================
/** Vozilo pronađeno tekstom (npr. "vw golf 7 1.6 tdi"): tip/motor ili cijeli model. */
export interface FoundVehicleType {
  id: number; name: string; engine_code: string | null; fuel: string | null; power_kw: number | null; ccm: number | null;
  year_from: number | null; year_to: number | null; model_id: number; model_name: string; make_id: number; make_name: string;
  label: string; part_count: number;
}
export interface FoundVehicleModel {
  id: number; name: string; year_from: number | null; year_to: number | null; make_id: number; make_name: string;
  label: string; type_count: number; part_count: number;
}
export interface VehicleSearchResult { types: FoundVehicleType[]; models: FoundVehicleModel[] }

// ================= VOZILA ZA DIJELOVE (/donor-vehicles) =================
export interface DonorVehicleListItem {
  id: number; name: string; price: number; quantity: number; location: string | null; image: string | null; created_at: string;
  vin: string | null; year: string | null; mileage_km: string | null; color: string | null; fuel: string | null;
  transmission: string | null; engine_code: string | null; power_kw: string | null; condition: string | null;
  vehicle: string | null; harvested_parts: number; harvested_in_stock: number; harvested_value: number;
}
export interface HarvestedPart {
  relation_id: number; note: string | null; id: number; article_no: string | null; name: string; quantity: number; price: number;
  location: string | null; image: string | null; category_name: string | null; manufacturer_name: string | null;
}
export interface DonorVehicleDetail extends PartDetail {
  harvested: HarvestedPart[];
  harvested_summary: { parts: number; in_stock: number; value: number };
}
export interface DonorVehicleInput {
  vehicle?: string; vehicleTypeId?: number; vehicleModelId?: number;
  vin?: string; year?: number; mileage_km?: number; color?: string; transmission?: string; condition?: string;
  price?: number; quantity?: number; location?: string; description?: string; image?: string | null;
}
export interface HarvestedPartInput {
  partId?: number;
  name?: string; category_id?: number; article_no?: string; manufacturer_id?: number | null;
  price?: number; quantity?: number; location?: string; description?: string; image?: string | null; note?: string;
}
