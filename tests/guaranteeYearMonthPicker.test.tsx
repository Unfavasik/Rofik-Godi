import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { GuaranteeYearMonthPicker } from '../src/components/GuaranteeYearMonthPicker';

describe('GuaranteeYearMonthPicker', () => {
  it('renders year chips starting from the current year and a 12-month grid', () => {
    const html = renderToStaticMarkup(
      <GuaranteeYearMonthPicker value={null} onChange={() => undefined} />,
    );
    const currentYear = new Date().getFullYear();
    expect(html).toContain(`>${currentYear}<`);
    expect(html).toContain(`>${currentYear + 6}<`);
    for (const month of ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']) {
      expect(html).toContain(`>${month}<`);
    }
  });

  it('marks the year and month of the set guarantee date as selected', () => {
    const html = renderToStaticMarkup(
      <GuaranteeYearMonthPicker value="2028-06-30" onChange={() => undefined} />,
    );
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('>2028<');
    expect(html).toContain('>Jun<');
  });

  it('disables already-past months of the current year', () => {
    const html = renderToStaticMarkup(
      <GuaranteeYearMonthPicker value={null} onChange={() => undefined} />,
    );
    const now = new Date();
    if (now.getMonth() > 0) {
      expect(html).toContain('disabled=""');
    }
  });
});
