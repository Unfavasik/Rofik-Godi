import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Header } from '../src/components/Header';
import {
  buildRiderTimeGreeting,
  getDailyRiderQuote,
  getGreetingTimePeriod,
  RIDER_PERSONA_WORDS,
  RIDER_SIX_WORD_NOTES,
  type GreetingTimePeriod,
} from '../src/lib/riderGreeting';

describe('Rider time-based greeting, 100-word persona titles & daily session 6-word quote generator', () => {
  it('maps hours accurately across morning, afternoon, evening, and night periods', () => {
    expect(getGreetingTimePeriod(new Date(2026, 10, 29, 8, 30))).toBe('morning');
    expect(getGreetingTimePeriod(new Date(2026, 10, 29, 14, 15))).toBe('afternoon');
    expect(getGreetingTimePeriod(new Date(2026, 10, 29, 18, 45))).toBe('evening');
    expect(getGreetingTimePeriod(new Date(2026, 10, 29, 22, 10))).toBe('night_owl');
    expect(getGreetingTimePeriod(new Date(2026, 10, 29, 2, 0))).toBe('night_owl');
  });

  it('maintains a 100-word rider persona dictionary (25 words per time period) and strictly 6-word daily rider quotes', () => {
    const periods: GreetingTimePeriod[] = ['morning', 'afternoon', 'evening', 'night_owl'];
    let totalPersonaWords = 0;

    for (const period of periods) {
      expect(RIDER_PERSONA_WORDS[period].length).toBe(25);
      totalPersonaWords += RIDER_PERSONA_WORDS[period].length;

      for (const note of RIDER_SIX_WORD_NOTES[period]) {
        const wordCount = note.trim().split(/\s+/).length;
        expect(wordCount, `"${note}" in ${period} must have 6 words`).toBe(6);
      }
    }

    expect(totalPersonaWords).toBe(100);
    expect(RIDER_PERSONA_WORDS.morning).toContain('Rider');
    expect(RIDER_PERSONA_WORDS.night_owl).toContain('Night Owl');
  });

  it('generates daily session-unique 6-word rider quotes based on time of day and user session', () => {
    const userAsik = {
      id: 'user-asik-01',
      name: 'Dev asik',
      email: 'ayatulsekh3037@gmail.com',
      vehicle: 'Bike · BSA Scrambler 650',
    };

    const morningDate = new Date(2026, 10, 29, 9, 15);
    const nightDate = new Date(2026, 10, 29, 23, 30);

    const quoteSessionA = getDailyRiderQuote({
      user: userAsik,
      date: morningDate,
      sessionSeed: 'session-alpha-101',
    });
    const quoteSessionB = getDailyRiderQuote({
      user: userAsik,
      date: morningDate,
      sessionSeed: 'session-beta-999',
    });
    const quoteNight = getDailyRiderQuote({
      user: userAsik,
      date: nightDate,
      sessionSeed: 'session-alpha-101',
    });

    expect(quoteSessionA.period).toBe('morning');
    expect(quoteSessionA.quote.trim().split(/\s+/).length).toBe(6);
    expect(quoteSessionB.quote.trim().split(/\s+/).length).toBe(6);
    expect(quoteNight.period).toBe('night_owl');
    expect(quoteNight.quote.trim().split(/\s+/).length).toBe(6);
    expect(quoteSessionA.quote).not.toBe(quoteNight.quote);
    expect(quoteSessionA.dayKey).toBe('2026-11-29');
  });

  it('produces distinct personalized time-of-day persona greetings for different users', () => {
    const userAsik = {
      id: 'user-asik-01',
      name: 'Dev asik',
      email: 'ayatulsekh3037@gmail.com',
      vehicle: 'Bike · BSA Scrambler 650',
    };
    const userRofik = {
      id: 'user-rofik-02',
      name: 'Rofik Sekh',
      email: 'rofik@seatcovers.in',
      vehicle: 'Scooter · Honda Activa',
    };

    const morningDate = new Date(2026, 10, 29, 9, 15);
    const asikMorning = buildRiderTimeGreeting(userAsik, morningDate);
    const rofikMorning = buildRiderTimeGreeting(userRofik, morningDate);

    expect(asikMorning.baseGreetingLabel).toBe('Good Morning');
    expect(rofikMorning.baseGreetingLabel).toBe('Good Morning');
    expect(asikMorning.greetingLabel).toBe(`Good Morning, ${asikMorning.personaWord}`);
    expect(rofikMorning.greetingLabel).toBe(`Good Morning, ${rofikMorning.personaWord}`);
    expect(asikMorning.personaWord).not.toBe(rofikMorning.personaWord);
    expect(asikMorning.dailyQuote.trim().split(/\s+/).length).toBe(6);
  });

  it('renders the Header with the 2-line greeting and session-unique daily 6-word rider quote metadata', () => {
    const html = renderToStaticMarkup(
      <Header
        cartCount={2}
        notificationCount={1}
        onOpenCart={() => undefined}
        onOpenAccount={() => undefined}
        currentUser={{
          id: 'user-asik',
          name: 'Dev asik',
          email: 'ayatulsekh3037@gmail.com',
          phone: '+919434851618',
          vehicle: 'Bike · BSA Scrambler 650',
          avatar: '',
          isGuest: false,
        }}
      />,
    );

    expect(html).not.toContain('Rofik Godi Centre');
    expect(html).toContain('Dev asik');
    expect(html).toContain('data-testid="header-rider-greeting"');
    expect(html).toContain('data-testid="header-greeting-period-label"');
    expect(html).toContain('data-daily-quote="');
    expect(html).toContain('data-session-seed="');
  });
});
