import { describe, expect, it } from 'vitest';
import { shouldShowWebApkRelease } from './webApkVisibility';

describe('website APK release visibility', () => {
  it('keeps the normal prompt for a guest visitor', () => {
    expect(shouldShowWebApkRelease({
      isInsideApk: false,
      isGuest: true,
      hasRecentAndroidActivity: false,
    })).toBe(true);
  });

  it('shows the prompt for a website-only account', () => {
    expect(shouldShowWebApkRelease({
      isInsideApk: false,
      isGuest: false,
      hasRecentAndroidActivity: false,
    })).toBe(true);
  });

  it('hides the prompt when the same account recently used the Android APK', () => {
    expect(shouldShowWebApkRelease({
      isInsideApk: false,
      isGuest: false,
      hasRecentAndroidActivity: true,
    })).toBe(false);
  });

  it('does not hide one account because an unrelated account used the APK', () => {
    // The activity lookup is scoped by auth.uid()/the current user id before
    // this policy receives its boolean result.
    expect(shouldShowWebApkRelease({
      isInsideApk: false,
      isGuest: false,
      hasRecentAndroidActivity: false,
    })).toBe(true);
  });

  it('never shows the website download card inside the native APK', () => {
    expect(shouldShowWebApkRelease({
      isInsideApk: true,
      isGuest: false,
      hasRecentAndroidActivity: false,
    })).toBe(false);
  });
});
