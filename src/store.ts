import { useCallback, useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import * as api from './api';
import type { Category, CategoryNode, PartFilter } from './types';

interface State {
  user: api.SessionUser | null;
  /** Povećava se nakon svake promjene podataka – ekrani tada ponovno učitavaju podatke s poslužitelja. */
  version: number;
  bump: () => void;

  // filteri kataloga (vrijede za sve kategorije, kao na desktopu)
  q: string;
  manufacturerId: number | null;
  lowStock: boolean;
  inStock: boolean;
  /** null = svi, true = samo na webu, false = samo skriveni */
  showOnWeb: boolean | null;
  /** raspon cijene kako je upisan (prazno = bez ograničenja) */
  priceMin: string;
  priceMax: string;
  /** vozilo: marka → model → tip/motor (filtrira se po najužem odabranom) */
  vehicleMake: NamedRef | null;
  vehicleModel: NamedRef | null;
  vehicleType: NamedRef | null;
  sort: string;
  setQ: (q: string) => void;
  setManufacturer: (id: number | null) => void;
  setLowStock: (v: boolean) => void;
  setInStock: (v: boolean) => void;
  setShowOnWeb: (v: boolean | null) => void;
  setPriceRange: (min: string, max: string) => void;
  setVehicleMake: (v: NamedRef | null) => void;
  setVehicleModel: (v: NamedRef | null) => void;
  setVehicleType: (v: NamedRef | null) => void;
  setSort: (s: string) => void;
  clearFilters: () => void;

  login: (username: string, password: string) => Promise<void>;
  /** Vraća zapamćenu prijavu (poziva se pri pokretanju). */
  restoreSession: () => Promise<void>;
  logout: (all?: boolean) => Promise<void>;
  /** Sesija je istekla ili opozvana na poslužitelju – samo lokalno odjavi. */
  sessionLost: () => void;
  changePassword: (current: string, next: string) => Promise<void>;
}

/**
 * Što prijavljeni korisnik smije (poslužitelj to ionako provjerava – ovo samo skriva nedostupne radnje):
 *  - canEdit: dodavanje novih dijelova i promjena količine (djelatnik i administrator)
 *  - isAdmin: konfiguracija (kategorije, karakteristike, proizvođači, vozila), uređivanje/brisanje dijelova, korisnici
 */
export function usePermissions() {
  const role = useStore((s) => s.user?.role ?? 'viewer');
  return { role, isAdmin: role === 'admin', canEdit: role === 'admin' || role === 'worker' };
}

export interface NamedRef { id: number; name: string }

/** filteri bez pretrage i sortiranja */
const emptyFilters: Pick<State, 'manufacturerId' | 'lowStock' | 'inStock' | 'showOnWeb' | 'priceMin' | 'priceMax' | 'vehicleMake' | 'vehicleModel' | 'vehicleType'> = {
  manufacturerId: null, lowStock: false, inStock: false, showOnWeb: null, priceMin: '', priceMax: '',
  vehicleMake: null, vehicleModel: null, vehicleType: null,
};
const resetFilters = { q: '', ...emptyFilters };

export const useStore = create<State>()((set, get) => ({
  user: null,
  version: 0,
  bump: () => set({ version: get().version + 1 }),

  q: '',
  ...emptyFilters,
  sort: 'name',
  setQ: (q) => set({ q }),
  setManufacturer: (manufacturerId) => set({ manufacturerId }),
  // niska zaliha i "samo na zalihi" međusobno se isključuju
  setLowStock: (lowStock) => set(lowStock ? { lowStock, inStock: false } : { lowStock }),
  setInStock: (inStock) => set(inStock ? { inStock, lowStock: false } : { inStock }),
  setShowOnWeb: (showOnWeb) => set({ showOnWeb }),
  setPriceRange: (priceMin, priceMax) => set({ priceMin, priceMax }),
  setVehicleMake: (vehicleMake) => set({ vehicleMake, vehicleModel: null, vehicleType: null }),
  setVehicleModel: (vehicleModel) => set({ vehicleModel, vehicleType: null }),
  setVehicleType: (vehicleType) => set({ vehicleType }),
  clearFilters: () => set(emptyFilters),
  setSort: (sort) => set({ sort }),

  login: async (username, password) => {
    const user = await api.login(username, password);
    set({ user, version: get().version + 1 });
  },

  restoreSession: async () => {
    const user = await api.restoreSession();
    set({ user });
  },

  logout: async (all = false) => {
    await api.logout(all);
    set({ user: null, ...resetFilters });
  },

  sessionLost: () => {
    if (get().user) set({ user: null, ...resetFilters });
  },

  changePassword: async (current, next) => {
    if (String(next || '').length < 6) throw new Error('Nova lozinka mora imati najmanje 6 znakova.');
    if (next === current) throw new Error('Nova lozinka mora biti različita od trenutne.');
    await api.changePassword(current, next);
  },
}));

api.setSessionLostHandler(() => useStore.getState().sessionLost());

/** Vrijednost koja kasni za zadanom (npr. pretraga dok se tipka). */
export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export interface ApiState<T> {
  data: T | undefined;
  error: Error | null;
  loading: boolean;
  reload: () => void;
}

/** Ključ zahtjeva iz parametara (filteri su obični objekti, pa je JSON dovoljan). */
const keyOf = (v: unknown) => JSON.stringify(v ?? null);

/**
 * Učitava podatke s poslužitelja. Ponovno učitava kad se promijene deps ili nakon promjene
 * podataka (bump). Dok se učitava, ostaju prikazani prethodni podaci (nema treperenja).
 * fn = null znači "ništa ne učitavaj".
 */
export function useApi<T>(fn: (() => Promise<T>) | null, deps: unknown[]): ApiState<T> {
  const version = useStore((s) => s.version);
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: T; error: Error | null }>({ key: '', error: null });
  const key = keyOf([deps, version, tick, !!fn]);

  useEffect(() => {
    if (!fn) return;
    let cancelled = false;
    fn().then(
      (data) => { if (!cancelled) setResult({ key, data, error: null }); },
      (e) => { if (!cancelled) setResult((cur) => ({ key, data: cur.data, error: e instanceof Error ? e : new Error(String(e)) })); },
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data: result.data, error: result.error, loading: !!fn && result.key !== key, reload };
}

interface Page<R, X> { rows: R[]; total: number; extra?: X }

/**
 * Popis s učitavanjem po stranicama (beskonačno pomicanje). Nakon promjene podataka (bump) popis
 * ostaje jednako dugačak; za novi filter kreće od prve stranice.
 */
export function usePaged<R, X>(
  fetchPage: (offset: number, limit: number) => Promise<Page<R, X>>,
  filter: unknown, page: number, maxPage: number,
) {
  const version = useStore((s) => s.version);
  const filterKey = keyOf(filter);
  const key = keyOf([filterKey, version]);
  const [state, setState] = useState<Page<R, X> & { filterKey: string; key: string; error: Error | null }>(
    { filterKey: '', key: '', rows: [], total: 0, error: null });
  const [moreFor, setMoreFor] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // nakon bumpa učitaj onoliko redaka koliko ih je već prikazano
    const shown = state.filterKey === filterKey ? state.rows.length : 0;
    fetchPage(0, Math.min(Math.max(shown, page), maxPage)).then(
      (r) => { if (!cancelled) setState({ ...r, filterKey, key, error: null }); },
      (e) => { if (!cancelled) setState((cur) => ({ ...cur, key, error: e instanceof Error ? e : new Error(String(e)) })); },
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page, maxPage]);

  const fresh = state.key === key;
  const sameFilter = state.filterKey === filterKey;
  const loadMore = useCallback(() => {
    if (!fresh || moreFor === key || state.rows.length >= state.total) return;
    setMoreFor(key);
    fetchPage(state.rows.length, page).then(
      (r) => {
        setState((cur) => (cur.key === key ? { ...cur, rows: [...cur.rows, ...r.rows], total: r.total, extra: r.extra } : cur));
        setMoreFor(null);
      },
      (e) => {
        setState((cur) => (cur.key === key ? { ...cur, error: e instanceof Error ? e : new Error(String(e)) } : cur));
        setMoreFor(null);
      },
    );
  }, [fresh, moreFor, key, state.rows.length, state.total, fetchPage, page]);

  return {
    rows: sameFilter ? state.rows : [],
    total: sameFilter ? state.total : 0,
    extra: sameFilter ? state.extra : undefined,
    loading: !fresh || moreFor === key,
    error: state.error,
    loadMore,
    ready: sameFilter && fresh || (sameFilter && state.rows.length > 0),
  };
}

/** Filter dijelova iz globalnih filtera (+ kategorija i fasetni filteri ekrana). */
export function usePartFilter(categoryId: number | null, attrFilters: Record<string, string[]>): PartFilter {
  const s = useStore(useShallow((s) => ({
    q: s.q, manufacturerId: s.manufacturerId, lowStock: s.lowStock, inStock: s.inStock, showOnWeb: s.showOnWeb, sort: s.sort,
    priceMin: s.priceMin, priceMax: s.priceMax,
    makeId: s.vehicleMake?.id, modelId: s.vehicleModel?.id, typeId: s.vehicleType?.id,
  })));
  const dq = useDebounced(s.q.trim(), 300);
  const priceMin = useDebounced(parsePrice(s.priceMin), 400);
  const priceMax = useDebounced(parsePrice(s.priceMax), 400);
  return useMemo(() => ({
    categoryId, attrFilters, q: dq, manufacturerId: s.manufacturerId, lowStock: s.lowStock, sort: s.sort,
    inStock: s.inStock || undefined,
    showOnWeb: s.showOnWeb ?? undefined,
    priceMin, priceMax,
    vehicleTypeId: s.typeId, vehicleModelId: s.typeId ? undefined : s.modelId,
    vehicleMakeId: s.typeId || s.modelId ? undefined : s.makeId,
  }), [categoryId, attrFilters, dq, s.manufacturerId, s.lowStock, s.sort, s.inStock, s.showOnWeb, priceMin, priceMax, s.typeId, s.modelId, s.makeId]);
}

/** "1.234,50" / "1234.5" → broj; prazno ili neispravno → undefined */
export function parsePrice(v: string): number | undefined {
  let t = v.trim().replace(/\s|€/g, '');
  if (!t) return undefined;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export interface CategoryTree {
  /** false dok se kategorije prvi put ne učitaju s poslužitelja */
  ready: boolean;
  error: Error | null;
  roots: CategoryNode[];
  byId: Map<number, CategoryNode>;
  /** Kategorija i njezine nadređene, od glavne prema njoj. */
  path: (id: number | null | undefined) => CategoryNode[];
  /** Sve kategorije u redoslijedu stabla (za popise s uvlačenjem). */
  flat: CategoryNode[];
}

export function buildCategoryTree(categories: Category[]): Omit<CategoryTree, 'ready' | 'error'> {
  const byId = new Map<number, CategoryNode>(categories.map((c) => [c.id, { ...c, children: [], total: 0, depth: 0 }]));
  const roots: CategoryNode[] = [];
  for (const c of byId.values()) {
    if (c.parent_id && byId.has(c.parent_id)) byId.get(c.parent_id)!.children.push(c);
    else roots.push(c);
  }
  const flat: CategoryNode[] = [];
  const walk = (c: CategoryNode, depth: number): number => {
    c.depth = depth;
    flat.push(c);
    c.total = Number(c.part_count) + c.children.reduce((s, ch) => s + walk(ch, depth + 1), 0);
    return c.total;
  };
  roots.forEach((c) => walk(c, 0));
  const path = (id: number | null | undefined) => {
    const out: CategoryNode[] = [];
    let c = id ? byId.get(id) : undefined;
    while (c) { out.unshift(c); c = c.parent_id ? byId.get(c.parent_id) : undefined; }
    return out;
  };
  return { roots, byId, path, flat };
}

export function useCategoryTree(): CategoryTree {
  const { data, error } = useApi(api.listCategories, []);
  return useMemo(() => ({ ...buildCategoryTree(data || []), ready: !!data, error }), [data, error]);
}
