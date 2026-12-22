import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type {
  AttributeListItem, Category, DonorVehicleDetail, DonorVehicleInput, DonorVehicleListItem, EffectiveAttribute, Facet, HarvestedPartInput,
  Manufacturer, Movement, MovementFilter, MovementSummary, PartDetail, PartFilter, PartInput, PartListItem, RelationType, Stats, StockLocation,
  VehicleMake, VehicleModel, VehicleSearchResult, VehicleType,
} from './types';

/**
 * Klijent za REST API (CarInventoryRestApi, NestJS + PostgreSQL).
 * Zamjenjuje lokalnu SQLite bazu: svi podaci čitaju se i spremaju na poslužitelju.
 *
 * Prijava: POST /auth/login vraća access token (kratko traje, čuva se samo u memoriji)
 * i refresh token (7 dana, čuva se u SecureStore). Kad access token istekne (401),
 * klijent ga jednom pokuša obnoviti preko /auth/refresh i ponavlja zahtjev.
 */

// ---------- trajna pohrana (SecureStore na mobitelu, localStorage na webu) ----------
const storage = {
  get: async (k: string): Promise<string | null> =>
    Platform.OS === 'web' ? globalThis.localStorage?.getItem(k) ?? null : SecureStore.getItemAsync(k),
  set: async (k: string, v: string) => {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(k, v);
    else await SecureStore.setItemAsync(k, v);
  },
  del: async (k: string) => {
    if (Platform.OS === 'web') globalThis.localStorage?.removeItem(k);
    else await SecureStore.deleteItemAsync(k);
  },
};
const K_REFRESH = 'api_refresh';
const K_USER = 'api_user';

// ---------- adresa poslužitelja ----------
/** "192.168.1.10:9000" → "http://192.168.1.10:9000"; uklanja završni "/" i "/api". */
export function normalizeServer(url: string): string {
  let s = url.trim().replace(/\/+$/, '').replace(/\/api$/i, '');
  if (s && !/^https?:\/\//i.test(s)) s = `http://${s}`;
  return s;
}

/**
 * Fiksna adresa poslužitelja (CarInventoryRestApi, port 9000): EXPO_PUBLIC_API_URL ili ovo računalo
 * (Android emulator vidi računalo kao 10.0.2.2). U aplikaciji se ne mijenja.
 */
export const BACKEND_PORT = 9000;
const server = normalizeServer(process.env.EXPO_PUBLIC_API_URL
  || (Platform.OS === 'android' ? `http://10.0.2.2:${BACKEND_PORT}` : `http://localhost:${BACKEND_PORT}`));
export const getServer = () => server;
const apiBase = () => `${server}/api`;

// ---------- sesija ----------
/**
 * Uloga korisnika: admin – sve (konfiguracija, uređivanje/brisanje dijelova, korisnici);
 * worker – djelatnik: dodaje nove dijelove i mijenja količine; viewer – samo pregled.
 */
export type Role = 'admin' | 'worker' | 'viewer';
export const ROLE_LABELS: Record<Role, string> = { admin: 'Administrator', worker: 'Djelatnik', viewer: 'Samo pregled' };
const toRole = (r: unknown, isAdmin?: boolean): Role => (r === 'admin' || r === 'worker' || r === 'viewer' ? r : isAdmin ? 'admin' : 'viewer');

export interface SessionUser { id: number; username: string; last_login: string | null; role: Role }
interface Tokens { accessToken: string; refreshToken: string; user: { id: number; username: string; last_login?: string | null; role?: Role; is_admin?: boolean } }

let accessToken: string | null = null;
let refreshToken: string | null = null;
let onSessionLost: (() => void) | null = null;

/** Poziva se kad sesija istekne ili je opozvana (npr. promjena lozinke na drugom uređaju). */
export const setSessionLostHandler = (fn: (() => void) | null) => { onSessionLost = fn; };

async function saveTokens(t: Tokens) {
  accessToken = t.accessToken;
  refreshToken = t.refreshToken;
  await storage.set(K_REFRESH, t.refreshToken);
}

async function clearSession() {
  accessToken = null;
  refreshToken = null;
  await storage.del(K_REFRESH);
  await storage.del(K_USER);
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

async function errorFrom(res: Response): Promise<ApiError> {
  if (res.status === 502 || res.status === 503 || res.status === 504) return new ApiError('Poslužitelj nije dostupan.', res.status);
  let msg = `Greška poslužitelja (${res.status}).`;
  try {
    const body = await res.json();
    if (body?.message) msg = Array.isArray(body.message) ? body.message.join(' ') : String(body.message);
  } catch { /* odgovor nije JSON */ }
  return new ApiError(msg, res.status);
}

async function rawFetch(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', ...(init.headers as Record<string, string>) };
  if (init.auth !== false && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  // bez odgovora u roku REQUEST_TIMEOUT_MS zahtjev se prekida (inače bi aplikacija "visjela")
  const ctrl = new AbortController();
  // slanje slika i izvoz smiju trajati dulje
  const slow = (typeof FormData !== 'undefined' && init.body instanceof FormData) || /^\/export/.test(path);
  const timer = setTimeout(() => ctrl.abort(), slow ? SLOW_REQUEST_TIMEOUT_MS : REQUEST_TIMEOUT_MS);
  try {
    return await fetch(`${apiBase()}${path}`, { ...init, headers, signal: ctrl.signal });
  } catch {
    throw new ApiError(SERVER_UNAVAILABLE, 0);
  } finally {
    clearTimeout(timer);
  }
}

export const SERVER_UNAVAILABLE = 'Poslužitelj nije dostupan.';
const REQUEST_TIMEOUT_MS = 20000;
const SLOW_REQUEST_TIMEOUT_MS = 120000;
/** Greška zbog nedostupnog poslužitelja (nema veze, isteklo vrijeme, poslužitelj ne radi). */
export const isUnavailable = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504);

// istovremeni zahtjevi koji dobiju 401 dijele jedno obnavljanje tokena
let refreshing: Promise<boolean> | null = null;
function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      if (!refreshToken) return false;
      const res = await rawFetch('/auth/refresh', {
        method: 'POST', auth: false, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        if (res.status === 401) await clearSession();
        return false;
      }
      try { await saveTokens(await res.json()); } catch { throw new ApiError('Neispravan odgovor poslužitelja.', res.status); }
      return true;
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}

/** Zahtjev s prijavom; kod isteka access tokena jednom obnavlja sesiju i ponavlja zahtjev. */
async function request(path: string, init: RequestInit = {}): Promise<Response> {
  let res = await rawFetch(path, init);
  if (res.status === 401 && refreshToken) {
    if (await refreshSession()) res = await rawFetch(path, init);
  }
  if (res.status === 401) {
    const err = await errorFrom(res);
    await clearSession();
    onSessionLost?.();
    throw err;
  }
  if (!res.ok) throw await errorFrom(res);
  return res;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await request(path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let text: string;
  try {
    text = await res.text();
  } catch {
    throw new ApiError(SERVER_UNAVAILABLE, 0);
  }
  try {
    return (text ? JSON.parse(text) : undefined) as T;
  } catch {
    throw new ApiError('Neispravan odgovor poslužitelja.', res.status);
  }
}
const GET = <T>(p: string) => call<T>('GET', p);
const POST = <T>(p: string, b: unknown = {}) => call<T>('POST', p, b);
const PUT = <T>(p: string, b: unknown) => call<T>('PUT', p, b);
const PATCH = <T>(p: string, b: unknown) => call<T>('PATCH', p, b);
const DEL = <T>(p: string) => call<T>('DELETE', p);

const qs = (o: Record<string, unknown>) => {
  const s = Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(typeof v === 'object' ? JSON.stringify(v) : String(v))}`)
    .join('&');
  return s ? `?${s}` : '';
};
const idOf = (r: { id: number }) => Number(r.id);
const ok = async (p: Promise<unknown>) => { await p; };

// ================= PRIJAVA =================
/** Pri pokretanju: učitava zapamćenu sesiju (ako postoji i još vrijedi). */
export async function restoreSession(): Promise<SessionUser | null> {
  refreshToken = await storage.get(K_REFRESH);
  if (!refreshToken) return null;
  const saved = await storage.get(K_USER);
  if (!(await refreshSession())) return null;
  const me = await GET<SessionUser & { is_admin?: boolean }>('/auth/me');
  const prev = saved ? (JSON.parse(saved) as SessionUser).last_login : null;
  return { id: me.id, username: me.username, last_login: prev, role: toRole(me.role, me.is_admin) };
}

export async function login(username: string, password: string): Promise<SessionUser> {
  const res = await rawFetch('/auth/login', {
    method: 'POST', auth: false, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw await errorFrom(res);
  let t: Tokens;
  try { t = await res.json(); } catch { throw new ApiError('Neispravan odgovor poslužitelja.', res.status); }
  await saveTokens(t);
  const user: SessionUser = { id: t.user.id, username: t.user.username, last_login: t.user.last_login ?? null, role: toRole(t.user.role, t.user.is_admin) };
  await storage.set(K_USER, JSON.stringify(user));
  return user;
}

/** Odjava ovog uređaja (all = odjava sa svih uređaja). Greška poslužitelja ne sprječava lokalnu odjavu. */
export async function logout(all = false) {
  try {
    if (accessToken || refreshToken) await POST('/auth/logout', { refreshToken, all });
  } catch { /* svejedno odjavi lokalno */ }
  await clearSession();
}

export async function changePassword(currentPassword: string, newPassword: string) {
  const t = await POST<Tokens>('/auth/change-password', { currentPassword, newPassword });
  await saveTokens(t);
}

export interface UserListItem { id: number; username: string; is_active: boolean; role: Role; created_at: string; last_login: string | null }
export const listUsers = () => GET<UserListItem[]>('/users');
export const createUser = (username: string, password: string, role: Role) =>
  POST<{ id: number; username: string; role: Role }>('/users', { username, password, role });
export const setUserActive = (id: number, active: boolean) => ok(PATCH(`/users/${id}/active`, { active }));
/** Mijenja ulogu korisnika (samo administrator). */
export const setUserRole = (id: number, role: Role) => ok(PATCH(`/users/${id}/role`, { role }));

export interface AppInfo { version: string; database: string; imagesUrl: string }
export const getAppInfo = () => GET<AppInfo>('/app/info');

// ================= KATEGORIJE =================
export const listCategories = () => GET<Category[]>('/categories');
export const categoryPath = (id: number) => GET<{ id: number; name: string }[]>(`/categories/${id}/path`);

export async function saveCategory(c: { id?: number | null; name: string; parent_id?: number | null; sort_order?: number | string | null }): Promise<number> {
  const body = {
    name: c.name, parent_id: c.parent_id ? Number(c.parent_id) : null,
    sort_order: c.sort_order === undefined || c.sort_order === null || c.sort_order === '' ? undefined : Number(c.sort_order),
  };
  return idOf(c.id ? await PUT(`/categories/${c.id}`, body) : await POST('/categories', body));
}
export interface CategoryDeletePreview { name: string; subcategories: number; parts: number; quantity: number; value: number; in_stock: number }
export const categoryDeletePreview = (id: number) => GET<CategoryDeletePreview>(`/categories/${id}/delete-preview`);
/** Briše kategoriju, sve njene podkategorije i sve dijelove u njima; vraća broj obrisanih dijelova. */
export const deleteCategory = async (id: number) => (await DEL<{ deletedParts?: number }>(`/categories/${id}`))?.deletedParts ?? 0;

export async function effectiveAttributes(categoryId: number | null | undefined): Promise<EffectiveAttribute[]> {
  return categoryId ? GET(`/categories/${categoryId}/effective-attributes`) : [];
}
export const categoryAttributeIds = (id: number) => GET<number[]>(`/categories/${id}/attributes`);
export const setCategoryAttributes = (id: number, attributeIds: number[]) => ok(PUT(`/categories/${id}/attributes`, { attributeIds }));

// ================= KARAKTERISTIKE =================
export const listAttributes = () => GET<AttributeListItem[]>('/attributes');
export async function saveAttribute(a: { id?: number | null; name: string; unit?: string | null; data_type: string; options?: string[] }): Promise<number> {
  const body = { name: a.name, unit: a.unit, data_type: a.data_type, options: a.options };
  return idOf(a.id ? await PUT(`/attributes/${a.id}`, body) : await POST('/attributes', body));
}
export const deleteAttribute = (id: number) => ok(DEL(`/attributes/${id}`));

// ================= PROIZVOĐAČI =================
export const listManufacturers = () => GET<Manufacturer[]>('/manufacturers');
export async function saveManufacturer(m: { id?: number | null; name: string; country?: string | null }): Promise<number> {
  const body = { name: m.name, country: m.country };
  return idOf(m.id ? await PUT(`/manufacturers/${m.id}`, body) : await POST('/manufacturers', body));
}
export const deleteManufacturer = (id: number) => ok(DEL(`/manufacturers/${id}`));

// ================= VOZILA =================
const intOrNull = (v: unknown) => (v === undefined || v === null || v === '' ? null : Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : null);

export const listMakes = () => GET<VehicleMake[]>('/vehicles/makes');
export async function getMake(id: number): Promise<VehicleMake | undefined> {
  return (await listMakes()).find((m) => m.id === id);
}
export async function saveMake(m: { id?: number | null; name: string }): Promise<number> {
  return idOf(m.id ? await PUT(`/vehicles/makes/${m.id}`, { name: m.name }) : await POST('/vehicles/makes', { name: m.name }));
}
export const deleteMake = (id: number) => ok(DEL(`/vehicles/makes/${id}`));

export const listModels = (makeId: number) => GET<VehicleModel[]>(`/vehicles/makes/${makeId}/models`);
export async function saveModel(m: { id?: number | null; make_id?: number | null; name: string; year_from?: unknown; year_to?: unknown }): Promise<number> {
  const body = { make_id: m.make_id ?? undefined, name: m.name, year_from: intOrNull(m.year_from), year_to: intOrNull(m.year_to) };
  return idOf(m.id ? await PUT(`/vehicles/models/${m.id}`, body) : await POST('/vehicles/models', body));
}
export const deleteModel = (id: number) => ok(DEL(`/vehicles/models/${id}`));

export const listTypes = (modelId: number) => GET<VehicleType[]>(`/vehicles/models/${modelId}/types`);
export async function saveType(t: { id?: number | null; model_id?: number | null; name: string; engine_code?: string | null; fuel?: string | null;
  power_kw?: unknown; ccm?: unknown; year_from?: unknown; year_to?: unknown }): Promise<number> {
  const body = {
    model_id: t.model_id ?? undefined, name: t.name, engine_code: t.engine_code || null, fuel: t.fuel || null,
    power_kw: intOrNull(t.power_kw), ccm: intOrNull(t.ccm), year_from: intOrNull(t.year_from), year_to: intOrNull(t.year_to),
  };
  return idOf(t.id ? await PUT(`/vehicles/types/${t.id}`, body) : await POST('/vehicles/types', body));
}
export const deleteType = (id: number) => ok(DEL(`/vehicles/types/${id}`));

// ================= UVOZ KATALOGA =================
export const importCategoryCatalog = () =>
  POST<{ categoriesAdded: number; attributesAdded: number; assignmentsAdded: number }>('/catalog/categories/import');
export const importVehicleCatalog = () => POST<{ makesAdded: number; modelsAdded: number }>('/catalog/vehicles/import');

// ================= DIJELOVI =================
export const SORTS: { value: string; label: string }[] = [
  { value: 'name', label: 'Naziv' },
  { value: 'manufacturer', label: 'Proizvođač' },
  { value: 'article', label: 'Kataloški broj' },
  { value: 'price_asc', label: 'Cijena ↑' },
  { value: 'price_desc', label: 'Cijena ↓' },
  { value: 'qty_asc', label: 'Količina ↑' },
  { value: 'newest', label: 'Najnovije' },
];
/** Najviše redaka koje API vraća u jednom zahtjevu. */
export const MAX_PAGE_PARTS = 500;
export const MAX_PAGE_MOVEMENTS = 2000;

const cleanFilter = (f: PartFilter) => ({
  ...f, attrFilters: Object.keys(f.attrFilters || {}).length ? f.attrFilters : undefined,
});

export const searchParts = (f: PartFilter = {}) => POST<{ rows: PartListItem[]; total: number }>('/parts/search', cleanFilter(f));
export async function getFacets(f: PartFilter = {}): Promise<Facet[]> {
  return f.categoryId ? POST('/parts/facets', { ...cleanFilter(f), attrFilters: undefined }) : [];
}
export const getStats = () => GET<Stats>('/parts/stats');
export const getPart = (id: number) => GET<PartDetail>(`/parts/${id}`);

export async function savePart(d: PartInput): Promise<number> {
  const num = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : Number(String(v).replace(',', '.')));
  const body = {
    article_no: d.article_no, name: d.name, category_id: d.category_id, manufacturer_id: d.manufacturer_id ?? null,
    description: d.description, ean: d.ean, price: num(d.price), quantity: num(d.quantity), min_quantity: num(d.min_quantity),
    location: d.location, image: d.image ?? null, attributes: d.attributes, vehicles: d.vehicles, models: d.models, oe_numbers: d.oe_numbers, locations: d.locations,
  };
  return idOf(d.id ? await PUT(`/parts/${d.id}`, body) : await POST('/parts', body));
}
export const deletePart = (id: number) => ok(DEL(`/parts/${id}`));

// ================= ZALIHA =================
export async function adjustStock(partId: number, delta: number, note?: string, location?: string): Promise<number> {
  return (await POST<{ quantity: number }>(`/parts/${partId}/stock/adjust`, { delta, note, location })).quantity;
}
export const countStock = (partId: number, counted: number | string, note?: string, location?: string) =>
  POST<{ quantity: number; difference: number }>(`/parts/${partId}/stock/count`, { counted: Number(counted), note, location });
/** Premještaj s lokacije na lokaciju (ukupna količina ostaje ista) */
export const transferStock = (partId: number, d: { from: string; to: string; quantity: number; note?: string }) =>
  POST<{ quantity: number }>(`/parts/${partId}/stock/transfer`, d);

// ---------- šifrarnik lokacija ----------
export const listLocations = () => GET<StockLocation[]>('/locations');
export async function saveLocation(l: { id?: number | null; name: string; note?: string | null }): Promise<number> {
  const body = { name: l.name, note: l.note ?? undefined };
  return idOf(l.id ? await PUT(`/locations/${l.id}`, body) : await POST('/locations', body));
}
export const deleteLocation = (id: number) => ok(DEL(`/locations/${id}`));

export const listStockMovements = (f: MovementFilter = {}) =>
  GET<{ rows: Movement[]; summary: MovementSummary }>(`/stock-movements${qs({ ...f })}`);

// ================= VEZE =================
export async function addRelation(partId: number, relatedPartId: number, type: RelationType, note?: string): Promise<number> {
  return idOf(await POST(`/parts/${partId}/relations`, { relatedPartId, type, note }));
}
export const deleteRelation = (id: number) => ok(DEL(`/relations/${id}`));

// ================= PRETRAGA VOZILA =================
/** Pretraga vozila tekstom ("golf 7 1.6tdi", "clha") – tipovi/motori i cijeli modeli s brojem dijelova. */
export const searchVehicles = (q: string, limit = 30) => GET<VehicleSearchResult>(`/vehicle-parts/vehicles${qs({ q, limit })}`);

// ================= VOZILA ZA DIJELOVE =================
export const listDonorVehicles = (f: { q?: string; inStock?: boolean } = {}) => GET<DonorVehicleListItem[]>(`/donor-vehicles${qs(f)}`);
export const getDonorVehicle = (id: number) => GET<DonorVehicleDetail>(`/donor-vehicles/${id}`);
export const createDonorVehicle = (d: DonorVehicleInput) =>
  POST<{ id: number; name: string; vehicle: { kind: 'type' | 'model'; id: number; label: string } }>('/donor-vehicles', d);
/** Dio skinut s vozila: novi dio ili { partId } postojećeg. */
export const addHarvestedPart = (donorId: number, d: HarvestedPartInput) =>
  POST<{ id: number; relationId: number }>(`/donor-vehicles/${donorId}/parts`, d);
export const removeHarvestedPart = (donorId: number, partId: number) => ok(DEL(`/donor-vehicles/${donorId}/parts/${partId}`));

// ================= DATOTEKE (Excel, slike) =================
async function download(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Uint8Array> {
  const res = await request(path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return new Uint8Array(await res.arrayBuffer());
}
/** Excel (.xlsx) s dijelovima prema filteru – izrađuje ga poslužitelj. */
export const exportPartsExcel = (filter: PartFilter, description: string) =>
  download('POST', '/export/parts', { filter: cleanFilter({ ...filter, limit: undefined, offset: undefined }), description });
export const exportMovementsExcel = (filter: MovementFilter, description: string) =>
  download('POST', '/export/stock-movements', { filter, description });

/** Šalje fotografiju dijela na poslužitelj; vraća naziv datoteke za PartInput.image. */
export async function uploadImage(uri: string, fileName: string, mimeType: string): Promise<string> {
  const form = new FormData();
  if (Platform.OS === 'web') {
    form.append('file', await (await fetch(uri)).blob(), fileName);
  } else {
    form.append('file', { uri, name: fileName, type: mimeType } as unknown as Blob);
  }
  const res = await request('/images', { method: 'POST', body: form });
  return ((await res.json()) as { image: string }).image;
}

/** Izvor slike dijela s poslužitelja (slike su zaštićene, pa se šalje i token). */
export function imageSource(name: string | null | undefined): { uri: string; headers: Record<string, string> } | null {
  if (!name) return null;
  return { uri: `${apiBase()}/images/${encodeURIComponent(name)}`, headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} };
}
