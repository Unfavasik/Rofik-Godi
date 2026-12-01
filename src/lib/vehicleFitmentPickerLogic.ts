export type FitmentVehicleType = 'Bike' | 'Scooter' | 'Car' | 'Toto / E-rickshaw' | 'Other';

export interface FitmentModelItem {
  brand: string;
  name: string;
  image: string;
}

export interface FitmentCatalogRecord extends FitmentModelItem {
  type: 'bike' | 'scooter';
}

export interface TotoBrandGroup {
  brand: string;
  models: string[];
}

function normalizeTokens(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

function matchesAllTokens(haystack: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const target = haystack.toLowerCase();
  return tokens.every((token) => target.includes(token));
}

export function filterFitmentCompanies(companies: string[], query: string): string[] {
  const tokens = normalizeTokens(query);
  if (tokens.length === 0) return companies;
  return companies.filter((company) => matchesAllTokens(company, tokens));
}

export function filterFitmentModels<T extends FitmentModelItem>(
  models: T[],
  query: string,
): T[] {
  const tokens = normalizeTokens(query);
  if (tokens.length === 0) return models;
  return models.filter((model) =>
    matchesAllTokens(`${model.brand} ${model.name}`, tokens),
  );
}

export function getModelsForTypeAndCompany(
  type: FitmentVehicleType,
  company: string,
  catalog: FitmentCatalogRecord[],
  totoBrands: TotoBrandGroup[] = [],
): FitmentModelItem[] {
  const cleanCompany = company.trim().toLowerCase();
  if (!cleanCompany) return [];
  if (type === 'Bike' || type === 'Scooter') {
    const targetType = type === 'Bike' ? 'bike' : 'scooter';
    return catalog
      .filter(
        (item) =>
          item.type === targetType &&
          item.brand.trim().toLowerCase() === cleanCompany,
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  if (type === 'Toto / E-rickshaw') {
    const group = totoBrands.find(
      (item) => item.brand.trim().toLowerCase() === cleanCompany,
    );
    return (group?.models || []).map((name) => ({
      brand: group?.brand || company.trim(),
      name,
      image: '',
    }));
  }
  return [];
}

export function getCompanyModelCounts(
  type: FitmentVehicleType,
  companies: string[],
  catalog: FitmentCatalogRecord[],
  totoBrands: TotoBrandGroup[] = [],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const company of companies) {
    counts[company] = getModelsForTypeAndCompany(type, company, catalog, totoBrands).length;
  }
  return counts;
}

export function searchFitmentModelsAcrossCompanies(
  type: FitmentVehicleType,
  query: string,
  catalog: FitmentCatalogRecord[],
  totoBrands: TotoBrandGroup[] = [],
  limit = 16,
): FitmentModelItem[] {
  const tokens = normalizeTokens(query);
  if (tokens.length === 0) return [];

  let pool: FitmentModelItem[] = [];
  if (type === 'Bike' || type === 'Scooter') {
    const targetType = type === 'Bike' ? 'bike' : 'scooter';
    pool = catalog.filter((item) => item.type === targetType);
  } else if (type === 'Toto / E-rickshaw') {
    pool = totoBrands.flatMap((group) =>
      group.models.map((name) => ({ brand: group.brand, name, image: '' })),
    );
  }

  const normalizedQuery = tokens.join(' ');
  const matches = pool.filter((model) =>
    matchesAllTokens(`${model.brand} ${model.name}`, tokens),
  );

  matches.sort((a, b) => {
    const aName = a.name.toLowerCase();
    const bName = b.name.toLowerCase();
    const aStarts = aName.startsWith(normalizedQuery) ? 0 : 1;
    const bStarts = bName.startsWith(normalizedQuery) ? 0 : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;
    return a.name.localeCompare(b.name);
  });

  return matches.slice(0, Math.max(1, limit));
}

export function formatFitmentVehicleString(
  type: FitmentVehicleType,
  company: string,
  model: string,
): string {
  const cleanModel = model.trim();
  if (!cleanModel) return '';
  const cleanCompany = company.trim();
  return cleanCompany ? `${type} · ${cleanCompany} · ${cleanModel}` : `${type} · ${cleanModel}`;
}
