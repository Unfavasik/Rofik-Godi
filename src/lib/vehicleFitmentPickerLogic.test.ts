import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterFitmentCompanies,
  filterFitmentModels,
  formatFitmentVehicleString,
  getCompanyModelCounts,
  searchFitmentModelsAcrossCompanies,
  type FitmentCatalogRecord,
} from './vehicleFitmentPickerLogic';

const sampleCatalog: FitmentCatalogRecord[] = [
  { brand: 'Bajaj Auto', name: 'Bajaj Pulsar N160 4V', type: 'bike', image: '/vehicle-models/bajaj-pulsar-n160-4v.webp' },
  { brand: 'Bajaj Auto', name: 'Bajaj Pulsar 150', type: 'bike', image: '/vehicle-models/bajaj-pulsar-150.webp' },
  { brand: 'Hero MotoCorp', name: 'Hero Splendor Plus', type: 'bike', image: '/vehicle-models/hero-splendor-plus.webp' },
  { brand: 'Royal Enfield', name: 'Royal Enfield Classic 350', type: 'bike', image: '/vehicle-models/re-classic-350.webp' },
  { brand: 'Honda', name: 'Honda Activa 6G', type: 'scooter', image: '/vehicle-models/honda-activa-6g.webp' },
];

test('filterFitmentCompanies matches case-insensitively and handles multi-word tokens', () => {
  const companies = ['Bajaj Auto', 'Hero MotoCorp', 'Royal Enfield'];
  assert.deepEqual(filterFitmentCompanies(companies, ''), companies);
  assert.deepEqual(filterFitmentCompanies(companies, 'royal'), ['Royal Enfield']);
  assert.deepEqual(filterFitmentCompanies(companies, 'hero moto'), ['Hero MotoCorp']);
  assert.deepEqual(filterFitmentCompanies(companies, 'yamaha'), []);
});

test('filterFitmentModels supports multi-token bike model search', () => {
  const bajajModels = sampleCatalog.filter((m) => m.brand === 'Bajaj Auto');
  assert.equal(filterFitmentModels(bajajModels, 'pulsar').length, 2);
  assert.deepEqual(
    filterFitmentModels(bajajModels, 'n160 4v').map((m) => m.name),
    ['Bajaj Pulsar N160 4V'],
  );
  assert.equal(filterFitmentModels(bajajModels, 'duke').length, 0);
});

test('searchFitmentModelsAcrossCompanies finds bike models across brands for the active type', () => {
  const bikeMatches = searchFitmentModelsAcrossCompanies('Bike', 'classic 350', sampleCatalog);
  assert.deepEqual(bikeMatches.map((m) => `${m.brand}:${m.name}`), ['Royal Enfield:Royal Enfield Classic 350']);

  // Should not leak Scooter models when searching Bike type
  assert.equal(searchFitmentModelsAcrossCompanies('Bike', 'activa', sampleCatalog).length, 0);
  assert.deepEqual(
    searchFitmentModelsAcrossCompanies('Scooter', 'activa', sampleCatalog).map((m) => m.name),
    ['Honda Activa 6G'],
  );
});

test('getCompanyModelCounts returns accurate per-brand counts', () => {
  const counts = getCompanyModelCounts('Bike', ['Bajaj Auto', 'Hero MotoCorp', 'Royal Enfield'], sampleCatalog);
  assert.deepEqual(counts, {
    'Bajaj Auto': 2,
    'Hero MotoCorp': 1,
    'Royal Enfield': 1,
  });
});

test('formatFitmentVehicleString builds canonical fitment label or empty string', () => {
  assert.equal(
    formatFitmentVehicleString('Bike', 'Bajaj Auto', 'Bajaj Pulsar N160 4V'),
    'Bike · Bajaj Auto · Bajaj Pulsar N160 4V',
  );
  assert.equal(formatFitmentVehicleString('Bike', 'Bajaj Auto', ''), '');
});
