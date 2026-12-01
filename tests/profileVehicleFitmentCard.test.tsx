import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProfileVehicleFitmentCard } from '../src/components/ProfileVehicleFitmentCard';
import { VehicleModelPicker } from '../src/components/VehicleModelPicker';
import type { VehicleCatalogModel } from '../src/lib/supabaseVehicleCatalog';

const catalog: VehicleCatalogModel[] = [
  { id: '1', brand: 'Bajaj Auto', name: 'Bajaj Pulsar N160 4V', type: 'bike', image: '/vehicle-models/bajaj-pulsar-n160-4v.webp' },
  { id: '2', brand: 'Hero MotoCorp', name: 'Hero Splendor Plus', type: 'bike', image: '/vehicle-models/hero-splendor-plus.webp' },
  { id: '3', brand: 'Royal Enfield', name: 'Royal Enfield Classic 350', type: 'bike', image: '/vehicle-models/re-classic-350.webp' },
];

const labels = {
  vehicleCompany: 'Company',
  vehicleModel: 'Model',
  selectedVehicle: 'Selected vehicle',
  changeModel: 'Change',
  exampleVehicle: 'e.g. Honda Activa 6G',
};

describe('ProfileVehicleFitmentCard & searchable VehicleModelPicker', () => {
  it('renders company cards with brand logos and unified search when no company is selected', () => {
    const html = renderToStaticMarkup(
      <ProfileVehicleFitmentCard
        vehicleType="Bike"
        vehicleCompany=""
        vehicleModel=""
        vehicleValue=""
        companies={['Bajaj Auto', 'Hero MotoCorp', 'Royal Enfield']}
        models={[]}
        catalog={catalog}
        labels={labels}
        onTypeChange={() => undefined}
        onSelectCompany={() => undefined}
        onSelectModel={() => undefined}
        onSelectCompanyAndModel={() => undefined}
        onManualVehicleChange={() => undefined}
        onClear={() => undefined}
      />,
    );

    expect(html).toContain('data-testid="profile-fitment-search-input"');
    expect(html).toContain('/brand-logos/bajaj.webp');
    expect(html).toContain('/brand-logos/hero-motocorp.webp');
    expect(html).toContain('/brand-logos/royal-enfield.webp');
    expect(html).not.toContain('id="profile-vehicle-type"');
  });

  it('renders selected company logo and searchable bike model list when company is chosen', () => {
    const html = renderToStaticMarkup(
      <ProfileVehicleFitmentCard
        vehicleType="Bike"
        vehicleCompany="Bajaj Auto"
        vehicleModel=""
        vehicleValue=""
        companies={['Bajaj Auto', 'Hero MotoCorp']}
        models={[{ brand: 'Bajaj Auto', name: 'Bajaj Pulsar N160 4V', image: '/vehicle-models/bajaj-pulsar-n160-4v.webp' }]}
        catalog={catalog}
        labels={labels}
        onTypeChange={() => undefined}
        onSelectCompany={() => undefined}
        onSelectModel={() => undefined}
        onSelectCompanyAndModel={() => undefined}
        onManualVehicleChange={() => undefined}
        onClear={() => undefined}
      />,
    );

    expect(html).toContain('data-testid="profile-selected-company-flow"');
    expect(html).toContain('/brand-logos/bajaj.webp');
    expect(html).toContain('data-testid="vehicle-model-search-input"');
    expect(html).toContain('Bajaj Pulsar N160 4V');
  });

  it('renders VehicleModelPicker search input when searchable is enabled', () => {
    const html = renderToStaticMarkup(
      <VehicleModelPicker
        models={[{ brand: 'Bajaj Auto', name: 'Bajaj Pulsar N160 4V', image: '/vehicle-models/bajaj-pulsar-n160-4v.webp' }]}
        selectedModel=""
        onSelect={() => undefined}
        selectedLabel="Selected vehicle"
        changeLabel="Change"
        ariaLabel="Model"
        searchable
        showBrandLogo
      />,
    );

    expect(html).toContain('data-testid="vehicle-model-search-input"');
    expect(html).toContain('/brand-logos/bajaj.webp');
  });
});
