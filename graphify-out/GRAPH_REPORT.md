# Graph Report - Rofik-Godi  (2026-12-03)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 3084 nodes · 8867 edges · 144 communities (118 shown, 26 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 17 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `32b4f26c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80
- Community 81
- Community 82
- Community 83
- Community 84
- Community 85
- Community 86
- Community 87
- Community 88
- Community 89
- Community 90
- Community 91
- Community 92
- Community 93
- Community 94
- Community 95
- Community 96
- Community 97
- Community 98
- Community 99
- Community 100
- Community 101
- Community 102
- Community 103
- Community 104
- Community 105
- Community 106
- Community 107
- Community 108
- Community 109
- Community 110
- Community 111
- Community 112
- Community 113
- Community 114
- Community 115
- Community 116
- Community 117
- Community 118
- Community 119
- Community 120
- Community 122
- Community 123
- Community 124
- Community 125
- Community 126
- Community 127
- Community 128
- Community 129

## God Nodes (most connected - your core abstractions)
1. `react` - 150 edges
2. `AppContent()` - 131 edges
3. `lucide-react` - 83 edges
4. `writeSwrCache()` - 76 edges
5. `vitest` - 70 edges
6. `readSwrCache()` - 66 edges
7. `AdminPanel()` - 64 edges
8. `Product` - 64 edges
9. `subscribePullToRefresh()` - 56 edges
10. `public.notifications` - 56 edges

## Surprising Connections (you probably didn't know these)
- `renderProfile()` --calls--> `AdminCustomerProfile()`  [EXTRACTED]
  tests/adminCustomerProfile.test.tsx → src/components/AdminCustomerProfile.tsx
- `renderDetails()` --calls--> `AdminOrderDetails()`  [EXTRACTED]
  tests/adminOrderDetails.test.tsx → src/components/AdminOrderDetails.tsx
- `renderOrdersModal()` --calls--> `CustomerOrdersModal()`  [EXTRACTED]
  tests/customerOrderDetails.test.tsx → src/components/CustomerOrdersModal.tsx
- `renderOrderDetails()` --calls--> `OrderDetails()`  [EXTRACTED]
  tests/customerOrderDetails.test.tsx → src/components/CustomerOrdersModal.tsx
- `renderDetails()` --calls--> `OrderNotificationDetails()`  [EXTRACTED]
  tests/orderNotificationDetails.test.tsx → src/components/OrderNotificationDetails.tsx

## Import Cycles
- None detected.

## Communities (144 total, 26 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.05
Nodes (66): FilterSortModal, FilterSortModal(), FilterSortModalProps, DEFAULT_RECENT_SEARCHES, SearchView(), clearAllRecentSearches(), handleProductSelect(), handleSearchSubmit() (+58 more)

### Community 1 - "Community 1"
Cohesion: 0.05
Nodes (56): AccountView, AdminPanel, App(), AppContent(), handleCheckoutQuantity(), handleOpenCart(), handleUpdateQuantity(), CartDrawer (+48 more)

### Community 2 - "Community 2"
Cohesion: 0.06
Nodes (38): motion, react, react-dom, vitest, AvatarCropModalProps, Offset, BottomSheetProps, CartBadge() (+30 more)

### Community 3 - "Community 3"
Cohesion: 0.07
Nodes (50): public.admin_users, public.profiles, public.admin_customer_summary(), public.admin_role_audit_log, public.grant_admin_by_email(), public.grant_admin_by_email(), public.is_admin(), public.grant_admin_by_email() (+42 more)

### Community 4 - "Community 4"
Cohesion: 0.06
Nodes (51): AccountPageSkeleton(), AccountProfileEditorSkeleton(), CheckoutPageSkeleton(), AccountView(), closeProfileModal(), closeRoutedPage(), handleSaveProfile(), requestCloseProfile() (+43 more)

### Community 5 - "Community 5"
Cohesion: 0.05
Nodes (44): public.app_settings, public.notifications, orders_notify_pickup_status, public.notify_pickup_order_status(), auth_user_welcome_notification, notifications_user_expires_at_idx, public.create_welcome_notification_for_new_user(), public.validate_coupon() (+36 more)

### Community 6 - "Community 6"
Cohesion: 0.07
Nodes (48): AdminBannerGridSkeleton(), BannersView(), applySchedulePreset(), confirmRemove(), move(), persist(), saveDraft(), setField() (+40 more)

### Community 7 - "Community 7"
Cohesion: 0.07
Nodes (42): public.audit_logs, public.order_status_history, public.payments, notifications_user_unread_created_at_idx, order_items_order_id_idx, orders_guard_status_transition, orders_notify_new_pickup_order, orders_record_status_history (+34 more)

### Community 8 - "Community 8"
Cohesion: 0.08
Nodes (49): ALLOWED_ORIGINS, appUrl(), buildEmail(), EmailEvent, escapeHtml(), formatDate(), getEmailConfig(), jsonResponse() (+41 more)

### Community 9 - "Community 9"
Cohesion: 0.07
Nodes (44): CartDrawer(), handleApplyCoupon(), CartDrawerProps, CheckoutCouponValidator(), CheckoutCouponValidatorProps, handleApplyCheckoutCoupon(), renderSummary(), CheckoutModalProps (+36 more)

### Community 10 - "Community 10"
Cohesion: 0.08
Nodes (33): lucide-react, SettingsCouponsSkeleton(), CustomSeatBuilder(), formatTelHref(), formatWhatsAppHref(), LegalClauseItem, LegalClauseSection, LegalCrossLinkItem (+25 more)

### Community 11 - "Community 11"
Cohesion: 0.09
Nodes (34): public.admin_update_customer_support_status(), public.create_customer_support_request(), public.customer_support_requests, customer_support_messages_activity, customer_support_messages_one_initial_idx, customer_support_messages_thread_idx, customer_support_messages_touch_request, customer_support_requests_owner_last_message_idx (+26 more)

### Community 12 - "Community 12"
Cohesion: 0.10
Nodes (33): public.coupons, public.create_store_pickup_order(), public.guard_pickup_order_status_transition(), coupon_usages_customer_idx, coupon_usages_order_idx, coupons_code_case_insensitive_uidx, coupons_enabled_validity_idx, orders_notify_new_pickup_order (+25 more)

### Community 13 - "Community 13"
Cohesion: 0.10
Nodes (46): finishWelcomeOnboarding(), AdminPanel(), exportCustomers(), exportOrders(), exportReport(), goTo(), openActivityCampaign(), openActivityCoupon() (+38 more)

### Community 14 - "Community 14"
Cohesion: 0.09
Nodes (45): asTimestamp(), badgeClass, categories, CouponDetailsModal(), CouponFormModal(), toggle(), toggleCustomer(), update() (+37 more)

### Community 15 - "Community 15"
Cohesion: 0.10
Nodes (37): react-router-dom, AdminVehicleCatalogManager(), addModel(), handleImageUpload(), removeModel(), toggleBrandVisibility(), toggleModel(), Props (+29 more)

### Community 16 - "Community 16"
Cohesion: 0.08
Nodes (36): AdminProductColorEditor(), addUrl(), autoFillDetails(), changeHex(), copyDetails(), getLocal(), saveDetails(), setColorPrimary() (+28 more)

### Community 17 - "Community 17"
Cohesion: 0.10
Nodes (33): AdminCategoriesManager(), addCategory(), removeCategory(), replaceImage(), saveEdit(), toggleCategory(), isMissingTableError(), Props (+25 more)

### Community 18 - "Community 18"
Cohesion: 0.10
Nodes (38): AdminActivityView(), handleMarkAllRead(), handleSupportStatusChange(), handleView(), loadOlder(), markRead(), switchMode(), categoryPresentation (+30 more)

### Community 19 - "Community 19"
Cohesion: 0.08
Nodes (36): completeWithoutQr(), OrderActionMenu(), applyStatus(), closeMenu(), completeWithoutQr(), verifyPayment(), BarcodeDetectorConstructor, BarcodeDetectorLike (+28 more)

### Community 20 - "Community 20"
Cohesion: 0.08
Nodes (36): angularDiff(), ANOMALY_SPEECH, ARRIVAL_SPEECH, CompassOrientationEvent, driverIconFor(), estimateLeg(), formatDuration(), formatKm() (+28 more)

### Community 21 - "Community 21"
Cohesion: 0.10
Nodes (26): profiles_prevent_email_change, public.prevent_profile_email_change(), public.admin_dashboard_metrics(), coupons_expiry_notification_idx, public.notify_expired_coupons(), public.create_store_pickup_order_v3(), price_drop_alerts_product_active_idx, products_notify_price_drop_alerts (+18 more)

### Community 22 - "Community 22"
Cohesion: 0.11
Nodes (29): FALLBACK_SKELETON_ORDER, formatDate(), formatShortOrderDate(), OrderHelpSupportView(), handleInlineSubmit(), handleSelectTopic(), OrderHelpSupportViewProps, renderOrderStepIcon() (+21 more)

### Community 23 - "Community 23"
Cohesion: 0.11
Nodes (29): amountInWords(), three(), two(), AUTHORISED_SIGNATURE_SRC, dateLabel(), DEFAULT_STORE, InvoiceItemThumb(), InvoiceStore (+21 more)

### Community 24 - "Community 24"
Cohesion: 0.11
Nodes (29): AdminCustomerAvatar(), AdminCustomerAvatarProps, AdminSection, AdminWorkspaceCache, csv(), CustomersView(), dateLabel(), MetricCard() (+21 more)

### Community 25 - "Community 25"
Cohesion: 0.06
Nodes (23): args, chrome, file, frame, frames, [frameX, frameY, frameWidth], html, [input, out] (+15 more)

### Community 26 - "Community 26"
Cohesion: 0.12
Nodes (24): NotificationsView, NewProductNotificationDetails(), shortFeatureLabel(), dayKeyFormatter, getNotificationDayGroup(), iconFor(), NotificationFilter, NotificationItem (+16 more)

### Community 27 - "Community 27"
Cohesion: 0.11
Nodes (26): WishlistPageSkeleton(), discountPercent(), loadedImageSrcs, ProductCard(), handleNotifyMe(), handleQuickAddAction(), ProductCardOpenButton(), ProductCardProps (+18 more)

### Community 28 - "Community 28"
Cohesion: 0.11
Nodes (27): categories, CompactSupportAttachments(), CustomerSupportRequestForm(), handleFiles(), handleSubmit(), QUICK_MESSAGE_PROMPTS, SupportImagePreview(), handleFileChange() (+19 more)

### Community 29 - "Community 29"
Cohesion: 0.17
Nodes (27): COVERED_DEFECTS, GuaranteeTerms(), GuaranteeTermsProps, VOID_EXCLUSIONS, fetchProductGuaranteeDateFromDb(), getLocalProductGuaranteeDate(), readLocalProductGuaranteeMap(), saveAdminProductGuaranteePolicy() (+19 more)

### Community 30 - "Community 30"
Cohesion: 0.14
Nodes (24): ApkInstallerState, useApkInstaller(), emitAppUpdateChange(), hasNotificationUpdateParam(), readCurrentUiState(), sharedSnapshot, Snapshot, useAppUpdate() (+16 more)

### Community 31 - "Community 31"
Cohesion: 0.11
Nodes (27): addresses_set_updated_at, app_settings_set_updated_at, audit_logs_created_idx, coupons_set_updated_at, customer_addresses_user_idx, notifications_user_idx, on_auth_user_created, orders_user_created_idx (+19 more)

### Community 32 - "Community 32"
Cohesion: 0.19
Nodes (25): ProductReviewsSkeleton(), CustomerReviews(), CustomerReviewsProps, ProductReviews(), ProductReviewsProps, summaryCounts(), ReviewComposer(), submit() (+17 more)

### Community 33 - "Community 33"
Cohesion: 0.11
Nodes (27): AdminCustomerProfile(), addNote(), removeNote(), saveNotes(), AdminCustomerProfileProps, categoryClasses, CustomerNote, CustomerNoteCategory (+19 more)

### Community 34 - "Community 34"
Cohesion: 0.13
Nodes (23): AdminNotificationComposer(), submit(), uploadImage(), kinds, BannerLinkMode, BannerLinkPicker(), handleColorTap(), handleProductTap() (+15 more)

### Community 35 - "Community 35"
Cohesion: 0.15
Nodes (24): ProfileVehicleFitmentCard(), ProfileVehicleFitmentCardProps, VEHICLE_TYPE_OPTIONS, VehicleModelPicker(), VehicleModelPickerProps, CheckoutFitmentModel, CheckoutVehicleType, filterFitmentCompanies() (+16 more)

### Community 36 - "Community 36"
Cohesion: 0.12
Nodes (24): handleLogout(), readCachedNotificationItems(), isRefreshRoute(), useCatalog(), LocalSignOut, signOutCurrentDevice(), CachedCustomerNotification, CATALOG_CHANGED_EVENT (+16 more)

### Community 37 - "Community 37"
Cohesion: 0.14
Nodes (21): CustomerOrderDetailsSkeleton(), CustomerOrdersListSkeleton(), CustomerOrdersModal(), formatDate(), InfoRow(), MoneyRow(), OrderCard(), OrderDetails() (+13 more)

### Community 38 - "Community 38"
Cohesion: 0.13
Nodes (20): jszip, AdminAppUpdate(), handleApkSelection(), formatUpdatedAt(), UploadStage, extractApkMetadata(), extractManifestBytes(), formatApkBytes() (+12 more)

### Community 39 - "Community 39"
Cohesion: 0.11
Nodes (25): confirmRemove(), duplicate(), moveProduct(), togglePopularPick(), toggleStock(), clearCatalogCache(), notifyCatalogChanged(), applyReviewSummaries() (+17 more)

### Community 40 - "Community 40"
Cohesion: 0.16
Nodes (24): AdminOrderDetails(), renderNotes(), renderOverview(), renderProducts(), renderTimeline(), updateStatus(), verifyPayment(), CustomerInformationCard() (+16 more)

### Community 41 - "Community 41"
Cohesion: 0.09
Nodes (22): BottomNavProps, CategoryCard, CategoryFilter, CategorySection(), CategorySectionProps, FALLBACK_CATEGORIES, getCategoryTileMeta(), getDefaultSubtitleKey() (+14 more)

### Community 42 - "Community 42"
Cohesion: 0.17
Nodes (23): formatDate(), relativeTime(), statusLabel(), SupportNotificationDetails(), isValidSafeId(), validatePostgrestCursor(), allowedTypes, createCustomerSupportRequest() (+15 more)

### Community 43 - "Community 43"
Cohesion: 0.10
Nodes (16): base64UrlEncode(), constantTimeMatch(), FirebaseServiceAccount, getAcceptedProjectSecrets(), getFcmAccessToken(), hasValidProjectSecret(), isSupportNotificationRow(), jsonHeaders (+8 more)

### Community 45 - "Community 45"
Cohesion: 0.12
Nodes (20): BottomSheet(), CustomerOrdersModalProps, CustomSeatBuilderProps, FinderModel, FinderType, POPULAR_BRAND_ORDER, ScooterIcon(), toFinderType() (+12 more)

### Community 46 - "Community 46"
Cohesion: 0.20
Nodes (22): buildPriceDropNotification(), evaluateCatalogPriceDrops(), formatAlertRupee(), getSuggestedThresholds(), isPriceDropTriggered(), isValidPriceDropAlertRecord(), mergePriceDropAlerts(), PRICE_DROP_ALERTS_UPDATED_EVENT (+14 more)

### Community 47 - "Community 47"
Cohesion: 0.08
Nodes (24): dependencies, canvas-confetti@^1.9.4, @capacitor/app@^8.1.2, @capacitor/browser@^8.0.5, @capacitor/core@^8.5.3, @capacitor/push-notifications@^8.1.3, jspdf@^4.2.1, jszip@^3.10.2 (+16 more)

### Community 48 - "Community 48"
Cohesion: 0.12
Nodes (15): buildProductSharePayload(), InternalProductDetailPageProps, localProductImages, ProductDetailModal(), ProductDetailModalProps, ProductDetailPage(), focusEmbroideryInput(), handleSelectColor() (+7 more)

### Community 49 - "Community 49"
Cohesion: 0.12
Nodes (22): classifySwRequest(), pushUrl(), getCatalogRpcCacheUrl(), isCacheableMediaUrlCandidate(), isGoogleFontsRequest(), isNonCacheableApiPath(), isPublicCatalogDataRequest(), isPublicCatalogMediaRequest() (+14 more)

### Community 50 - "Community 50"
Cohesion: 0.21
Nodes (21): amount(), buildOrderConfirmationEmail(), buildOrderStatusEmail(), buildWelcomeEmail(), ConfirmationEmailItem, ConfirmationEmailOrder, emailShell(), escapeHtml() (+13 more)

### Community 51 - "Community 51"
Cohesion: 0.17
Nodes (21): handleAppHapticTap(), NotificationSettingsView(), save(), CUSTOMER_PREFERENCES_CHANGED_EVENT, CustomerAppPreferences, CustomerNotificationPreferences, DEFAULT_CUSTOMER_APP_PREFERENCES, isLanguage() (+13 more)

### Community 52 - "Community 52"
Cohesion: 0.15
Nodes (18): public.reviews, public.admin_delete_review(), public.admin_set_review_published(), public.create_product_review(), public.product_rating_summary, public.update_product_review(), reviews_created_at_idx, reviews_customer_idx (+10 more)

### Community 53 - "Community 53"
Cohesion: 0.22
Nodes (20): handleBuyAgain(), handleDetailAddToCart(), handleDetailBuyNow(), handleMoveWishlistToCart(), handleQuickAddToCart(), handleToggleDefaultCartItem(), addOrMergeCartItem(), buildReorderCartItems() (+12 more)

### Community 54 - "Community 54"
Cohesion: 0.13
Nodes (16): getNavBadge(), openActivityProduct(), AdminProductManager(), openNew(), blankDraft(), money(), ProductOrderList(), Summary() (+8 more)

### Community 56 - "Community 56"
Cohesion: 0.19
Nodes (19): APP_SHELL, classifyRequest(), getCatalogRpcCacheKey(), handleCatalogDataRequest(), handleCatalogMediaRequest(), handleNavigationRequest(), isGoogleFontsRequest(), isNonCacheableApiPath() (+11 more)

### Community 57 - "Community 57"
Cohesion: 0.16
Nodes (14): @capacitor/core, AuthScreen, AuthScreen(), handleForgotPassword(), handleSocial(), handleSubmit(), showToast(), AuthScreenProps (+6 more)

### Community 58 - "Community 58"
Cohesion: 0.13
Nodes (14): CartArcOverlayProps, GHOST_ECHOES, ArcTrajectory, CART_ARC_DURATION_SEC, CART_ARC_EASING, CART_ARC_LANDED_EVENT, CART_CATCH_KEYFRAMES, CART_STAGING_FOCUS_MS (+6 more)

### Community 59 - "Community 59"
Cohesion: 0.21
Nodes (15): PullToRefresh(), PullToRefreshProps, classifyTouchDirection(), computeDampedPullDistance(), computePullProgress(), dispatchPullToRefresh(), getWindowScrollTop(), isPullAllowedForTarget() (+7 more)

### Community 61 - "Community 61"
Cohesion: 0.18
Nodes (12): BrandLogo(), BrandLogoBadge(), BrandLogoBadgeProps, SIZE_CLASSES, BrandMark(), CompatibilityVehiclePicker(), ModelThumb(), Props (+4 more)

### Community 62 - "Community 62"
Cohesion: 0.22
Nodes (18): EmptyOrders(), filters, formatDate(), formatMoney(), InfoCard(), LoadingOrders(), MyOrdersView(), MyOrdersViewProps (+10 more)

### Community 63 - "Community 63"
Cohesion: 0.15
Nodes (14): ALLOWED_IMAGE_TYPES, buildCorsHeaders(), cleanString(), cleanStringList(), DEFAULT_ALLOWED_ORIGINS, GEMINI_MODELS, GeminiDetails, getAllowedOrigins() (+6 more)

### Community 65 - "Community 65"
Cohesion: 0.11
Nodes (18): devDependencies, eslint@^10.11.0, prettier@^3.9.9, tailwindcss@^4.3.3, @types/canvas-confetti@^1.9.0, @types/node@^22.14.0, @types/react@^19.3.0, @types/react-dom@^19.3.0 (+10 more)

### Community 66 - "Community 66"
Cohesion: 0.13
Nodes (11): RofikOnboarding, Arrow(), Props, RofikOnboarding(), go(), next(), onUp(), Slide (+3 more)

### Community 67 - "Community 67"
Cohesion: 0.20
Nodes (15): APP_ROUTE_PATHS, clearServiceWorkerCatalogCache(), collectRuntimeAssetUrls(), flushQueuedMedia(), getActiveServiceWorker(), initServiceWorkerCatalogSync(), warmWithWorker(), postToWorker() (+7 more)

### Community 68 - "Community 68"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, allowJs, experimentalDecorators, isolatedModules, jsx, lib, module (+9 more)

### Community 69 - "Community 69"
Cohesion: 0.15
Nodes (16): AvatarColor, AvatarGazeStep, AvatarProps, AvatarShape, AvatarSize, AvatarUserPersonality, Eye(), EyeProps (+8 more)

### Community 70 - "Community 70"
Cohesion: 0.21
Nodes (12): DeferredInstallPromptEvent, isIOSSafari(), isStandaloneMode(), usePwaInstallPrompt(), PWA_INSTALL_DISMISSAL_KEY, PWA_INSTALL_DISMISSAL_MS, readPwaInstallDismissalUntil(), ReadStorage (+4 more)

### Community 71 - "Community 71"
Cohesion: 0.20
Nodes (14): MAX_ORDER_LINE_ITEMS, normalizeCouponFailureMessage(), cancelMyOrder(), createSupabaseOrder(), getMyOrderByOwnerReference(), getMyOrderBySlug(), imageForOrderColor(), listMyOrders() (+6 more)

### Community 72 - "Community 72"
Cohesion: 0.22
Nodes (15): BaseGreetingLabel, buildRiderTimeGreeting(), gcd(), detectVehicleKind(), getDailyRiderQuote(), gcd(), getGreetingTimePeriod(), getLocalDayKey() (+7 more)

### Community 73 - "Community 73"
Cohesion: 0.23
Nodes (14): clearSwrCache(), getStorage(), invalidateSwrCache(), invalidateSwrCachePrefix(), isImageLoaded(), loadedImageUrls, markImageLoaded(), memoryCache (+6 more)

### Community 74 - "Community 74"
Cohesion: 0.12
Nodes (9): args, chrome, positionals, @tailwindcss/vite@^4.3.3, vite@^8.3.0, @vitejs/plugin-react@^6.1.1, @tailwindcss/vite, vite (+1 more)

### Community 75 - "Community 75"
Cohesion: 0.12
Nodes (15): @capacitor/android@^8.5.3, @capacitor/local-notifications@^8.3.1, @supabase/supabase-js@^2.117.2, engines, node, name, overrides, @navigatr/core (+7 more)

### Community 76 - "Community 76"
Cohesion: 0.20
Nodes (8): AppUpdatePrompt(), AppUpdateSheetMotion, getAppUpdateSheetMotion(), getSettingsUpdateCardMotion(), SettingsUpdateCardMotion, clearUpdateIntent(), hasUpdateIntent(), UPDATE_INTENT_EVENT

### Community 77 - "Community 77"
Cohesion: 0.25
Nodes (11): buildSampledDots(), SrishtiLabsLogo(), SrishtiLabsLogoProps, clamp01(), computeDotLuminance(), computeMicroGlitchOffset(), computeWaveDotPoint(), DotLuminance (+3 more)

### Community 78 - "Community 78"
Cohesion: 0.21
Nodes (12): AuthStatus, buildUserFromSession(), CachedAuthProfile, clearCachedAdminVerification(), guestUser(), hasPendingOAuthCallbackInUrl(), readCachedAdminVerification(), useAuth() (+4 more)

### Community 79 - "Community 79"
Cohesion: 0.14
Nodes (11): CreateOrderResponse, edgeErrorMessage(), loadCheckoutScript(), NativeRazorpay, NativeRazorpayPlugin, openRazorpayCheckout(), RazorpayInstance, RazorpayOptions (+3 more)

### Community 80 - "Community 80"
Cohesion: 0.18
Nodes (10): ALLOWED_EXACT_ORIGINS, getSafeStorage(), isAllowedWelcomeEmailOrigin(), isValidEmailAddress(), isWelcomeEmailEligibleUser(), requestWelcomeEmailIfEligible(), StorageLike, createMemoryStorage() (+2 more)

### Community 81 - "Community 81"
Cohesion: 0.16
Nodes (8): Arrow(), Onboarding(), go(), next(), onUp(), Props, Slide, SLIDES

### Community 82 - "Community 82"
Cohesion: 0.16
Nodes (13): Field(), Input(), ProductEditor(), autoFillDetailsFromImage(), submit(), uploadColorFiles(), uploadEditorImage(), slugify() (+5 more)

### Community 83 - "Community 83"
Cohesion: 0.20
Nodes (11): PickupQrCard(), PickupQrCardProps, canCancelCustomerOrder(), canShowPickupQr(), CustomerOrderStatusEvent, CustomerOrderTimelineStep, getCustomerOrderTimeline(), getNotificationOrderNumber() (+3 more)

### Community 84 - "Community 84"
Cohesion: 0.22
Nodes (13): formatDate(), mergeRequests(), STATUS_TABS, statusDotClass(), StatusFilter, statusLabel(), statusTextClass(), SupportCenter() (+5 more)

### Community 85 - "Community 85"
Cohesion: 0.20
Nodes (8): accountSource, cropSource, source, computeSplashSchedule(), SPLASH_DEFAULT_DURATION_MS, SPLASH_DONE_EVENT, SPLASH_FADE_DURATION_MS, SplashSchedule

### Community 86 - "Community 86"
Cohesion: 0.26
Nodes (11): benefitText(), CouponDetailsView(), CouponDetailsViewProps, DetailRow(), eligibilityText(), formatExpiry(), moneyText(), numberText() (+3 more)

### Community 87 - "Community 87"
Cohesion: 0.32
Nodes (11): getDefaultToneIcon(), IosToast(), IosToastProps, getIosToastMotionProps(), getIosToastStyleTokens(), inferIosToastTone(), IosToastMotionConfig, IosToastPlacement (+3 more)

### Community 88 - "Community 88"
Cohesion: 0.25
Nodes (11): OwnedCart, useCart(), canReconcileCartFromCatalog(), DANGEROUS_KEYS, escapeSqlLikePattern(), generateSecureToken(), isValidIsoTimestamp(), safeJsonParse() (+3 more)

### Community 89 - "Community 89"
Cohesion: 0.20
Nodes (4): createMockCacheStorage(), keyOf(), openBucket(), loadServiceWorker()

### Community 90 - "Community 90"
Cohesion: 0.29
Nodes (11): AccountDeletionView(), handleCancel(), handleRequest(), AccountDeletionViewProps, DELETION_REASONS, formatDate(), AccountDeletionRequest, cancelAccountDeletion() (+3 more)

### Community 91 - "Community 91"
Cohesion: 0.23
Nodes (7): AppErrorBoundary, AppErrorBoundaryProps, AppErrorBoundaryState, CHUNK_ERROR_PATTERNS, isChunkLoadError(), lazyWithRetry(), retryDynamicImport()

### Community 92 - "Community 92"
Cohesion: 0.23
Nodes (10): orderDate(), OrderHeader(), OrderNotificationDetails(), stageFor(), stages, statusDescriptionKeys, statusKeys, getMyOrderByNumber() (+2 more)

### Community 93 - "Community 93"
Cohesion: 0.23
Nodes (8): products_notify_stock_alerts, public.create_my_stock_alert(), public.notify_customers_stock_back_in_stock(), public.stock_alerts, stock_alerts_product_idx, products_notify_stock_alerts, public.notify_customers_stock_back_in_stock(), public.create_my_stock_alert()

### Community 94 - "Community 94"
Cohesion: 0.23
Nodes (3): accountSource, getPopularPickProducts(), SEED_PATH

### Community 96 - "Community 96"
Cohesion: 0.24
Nodes (11): clearSelectedFile(), publish(), announceRelease(), ApkUploadProgress, fetchLatestRelease(), fromRow(), publishRelease(), removeOldApks() (+3 more)

### Community 97 - "Community 97"
Cohesion: 0.24
Nodes (9): AdminReviewsView(), removeReview(), togglePublished(), AdminReviewsViewProps, Metric(), subscribePullToRefresh(), deleteProductReview(), listAdminProductReviews() (+1 more)

### Community 98 - "Community 98"
Cohesion: 0.35
Nodes (9): catalogFor(), checkoutVehicleTypes, getCheckoutVehicleCompanies(), getCheckoutVehicleModels(), ParsedVehicleFitment, parseVehicleFitmentValue(), ResolvedVehicleFitment, resolveVehicleFitment() (+1 more)

### Community 99 - "Community 99"
Cohesion: 0.20
Nodes (7): ActivityEvent, AdminPushToken, base64Url(), FirebaseServiceAccount, getFcmAccessToken(), PayloadTooLargeError, readBoundedJson()

### Community 100 - "Community 100"
Cohesion: 0.18
Nodes (5): handleToggleWishlist(), listMyWishlist(), markNotificationRead(), SupportRequestCategory, toggleWishlist()

### Community 101 - "Community 101"
Cohesion: 0.33
Nodes (8): isVersionAtLeast(), openNotificationTarget(), usePushNotifications(), notifyCustomerNotificationsUpdated(), notifyCustomerOrdersUpdated(), getNotificationTargetPath(), getSafeExternalNotificationUrl(), markUpdateIntent()

### Community 102 - "Community 102"
Cohesion: 0.27
Nodes (9): applyRouteSeoMeta(), buildCanonicalUrl(), DEFAULT_OG_IMAGE, resolveRouteSeoMeta(), RouteSeoMeta, SITE_BRAND_NAME, SITE_CANONICAL_ORIGIN, upsertCanonicalLink() (+1 more)

### Community 104 - "Community 104"
Cohesion: 0.24
Nodes (8): product_images_product_sort_idx, products_active_category_idx, products_set_updated_at, products_updated_at_idx, public.is_admin(), public.product_images, public.set_products_updated_at(), public.sync_product_gallery()

### Community 105 - "Community 105"
Cohesion: 0.22
Nodes (9): scripts, build, clean, dev, format, lint, preview, test (+1 more)

### Community 106 - "Community 106"
Cohesion: 0.25
Nodes (3): allowedOrigins, PayloadTooLargeError, readBoundedJson()

### Community 107 - "Community 107"
Cohesion: 0.25
Nodes (6): coupons_set_updated_at, public.set_coupon_updated_at(), products_default_low_stock_threshold, public.default_product_low_stock_threshold(), products_normalize_fields_before_check, public.normalize_product_fields_before_check()

### Community 109 - "Community 109"
Cohesion: 0.32
Nodes (4): hexToBytes(), PayloadTooLargeError, readBoundedBytes(), verifyWebhookSignature()

### Community 110 - "Community 110"
Cohesion: 0.43
Nodes (6): autofillProductDetailsFromImage(), cleanList(), cleanText(), getInvocationErrorMessage(), ProductImageAutofill, { supabaseMock }

### Community 111 - "Community 111"
Cohesion: 0.39
Nodes (5): DerivedProductImages, deriveProductImages(), ProductColor, seedLegacyColorImages(), uniqueImages()

### Community 112 - "Community 112"
Cohesion: 0.43
Nodes (6): clamp(), hexToRgb(), hslToRgb(), loadImage(), recolorImage(), rgbToHsl()

### Community 113 - "Community 113"
Cohesion: 0.29
Nodes (6): @eslint/js@^10.0.1, eslint-plugin-react-hooks@^7.1.1, typescript-eslint@^8.71.0, @eslint/js, eslint-plugin-react-hooks, typescript-eslint

### Community 114 - "Community 114"
Cohesion: 0.43
Nodes (4): EmptyCartState(), EmptyCartStateProps, EmptyCartMotionConfig, getEmptyCartMotionConfig()

### Community 115 - "Community 115"
Cohesion: 0.38
Nodes (5): allowedOrigins, hexToBytes(), PayloadTooLargeError, readBoundedJson(), verifyCheckoutSignature()

### Community 116 - "Community 116"
Cohesion: 0.43
Nodes (5): public.set_vehicle_models_updated_at(), public.vehicle_models, vehicle_models_active_type_brand_idx, vehicle_models_set_updated_at, vehicle_models_slug_idx

### Community 117 - "Community 117"
Cohesion: 0.33
Nodes (4): maplibre-gl@^6.20.0, maplibre-gl, maplibre-gl/dist/maplibre-gl.mjs, maplibre-gl/dist/maplibre-gl-worker.mjs?url

### Community 119 - "Community 119"
Cohesion: 0.40
Nodes (4): interface, default_prompt, display_name, short_description

### Community 120 - "Community 120"
Cohesion: 0.40
Nodes (4): printWidth, semi, singleQuote, trailingComma

### Community 122 - "Community 122"
Cohesion: 0.50
Nodes (3): config, @capacitor/cli@^8.5.3, @capacitor/cli

### Community 124 - "Community 124"
Cohesion: 0.50
Nodes (3): compilerOptions, strict, nodeModulesDir

### Community 125 - "Community 125"
Cohesion: 0.50
Nodes (3): compilerOptions, strict, nodeModulesDir

### Community 126 - "Community 126"
Cohesion: 0.67
Nodes (3): orders_notify_admin_new_order, public.admin_dashboard_metrics(), public.notify_admin_new_order()

### Community 127 - "Community 127"
Cohesion: 0.83
Nodes (3): public.set_storefront_categories_updated_at(), public.storefront_categories, storefront_categories_set_updated_at

## Knowledge Gaps
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Community 2` to `Community 0`, `Community 1`, `Community 4`, `Community 6`, `Community 9`, `Community 10`, `Community 14`, `Community 15`, `Community 16`, `Community 17`, `Community 18`, `Community 19`, `Community 20`, `Community 22`, `Community 23`, `Community 24`, `Community 26`, `Community 27`, `Community 28`, `Community 29`, `Community 30`, `Community 32`, `Community 33`, `Community 34`, `Community 35`, `Community 36`, `Community 37`, `Community 38`, `Community 40`, `Community 41`, `Community 42`, `Community 45`, `Community 47`, `Community 48`, `Community 54`, `Community 57`, `Community 58`, `Community 59`, `Community 61`, `Community 62`, `Community 66`, `Community 67`, `Community 69`, `Community 70`, `Community 72`, `Community 73`, `Community 75`, `Community 76`, `Community 77`, `Community 78`, `Community 81`, `Community 83`, `Community 84`, `Community 86`, `Community 87`, `Community 88`, `Community 90`, `Community 91`, `Community 92`, `Community 94`, `Community 97`, `Community 101`, `Community 114`?**
  _High betweenness centrality (0.114) - this node is a cross-community bridge._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.05056179775280899 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `Community 2` to `Community 0`, `Community 1`, `Community 4`, `Community 6`, `Community 9`, `Community 10`, `Community 13`, `Community 16`, `Community 17`, `Community 18`, `Community 19`, `Community 22`, `Community 23`, `Community 26`, `Community 27`, `Community 33`, `Community 34`, `Community 35`, `Community 36`, `Community 37`, `Community 41`, `Community 42`, `Community 48`, `Community 50`, `Community 51`, `Community 53`, `Community 54`, `Community 57`, `Community 59`, `Community 65`, `Community 70`, `Community 71`, `Community 72`, `Community 73`, `Community 75`, `Community 83`, `Community 86`, `Community 91`, `Community 92`, `Community 94`, `Community 98`, `Community 101`, `Community 108`, `Community 110`, `Community 111`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.05263157894736842 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `Community 10` to `Community 0`, `Community 1`, `Community 2`, `Community 4`, `Community 6`, `Community 9`, `Community 14`, `Community 15`, `Community 16`, `Community 17`, `Community 18`, `Community 19`, `Community 20`, `Community 22`, `Community 23`, `Community 24`, `Community 26`, `Community 27`, `Community 28`, `Community 29`, `Community 32`, `Community 33`, `Community 34`, `Community 35`, `Community 37`, `Community 38`, `Community 40`, `Community 41`, `Community 42`, `Community 45`, `Community 47`, `Community 48`, `Community 54`, `Community 57`, `Community 58`, `Community 59`, `Community 61`, `Community 62`, `Community 75`, `Community 76`, `Community 83`, `Community 84`, `Community 86`, `Community 87`, `Community 90`, `Community 91`, `Community 92`, `Community 97`, `Community 114`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.062111801242236024 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.06919945725915876 - nodes in this community are weakly interconnected._