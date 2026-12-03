# Graph Report - Custom Watermark  (2026-12-04)

## Corpus Check
- 152 files · ~136,304 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1198 nodes · 2508 edges · 68 communities (59 shown, 9 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.61)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `947381fd`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ffmpeg-core.js
- studio-fonts.ts
- devDependencies
- toggle.js
- button.js
- progress.js
- slider.js
- storage-broker.ts
- dependencies
- results-service.ts
- compilerOptions
- auth-handlers.ts
- route-guard.ts
- VideoEditorWorkspace.tsx
- watermark-service.ts
- auth.test.ts
- RegisterForm.tsx
- watermark-asset.ts
- canvas-engine.ts
- rasterizer.ts
- font-catalog.ts
- ffmpeg-engine.ts
- SettingsWorkspace.tsx
- SignatureWatermarkModal.tsx
- useStudioTheme
- i
- settings-service.ts
- HistoryWorkspace.tsx
- intArrayFromString
- LandingView.tsx
- getSocketFromFD
- getWasmTableEntry
- InteractiveWatermarkStage.tsx
- ExceptionInfo
- settings-service.test.ts
- constants.ts
- PresetsWorkspace.tsx
- schema.ts
- WatermarkControlsPanel.tsx
- abort
- sw.js
- _strftime
- asyncLoad
- StudioTopbar.tsx
- layout.tsx
- sakuga.d.ts
- callRuntimeCallbacks
- WatermarkSourceSelector.tsx
- ScrollWordHeading.tsx
- UTF8ToString
- AGENTS.md - Panduan Agen & Developer
- ADR-001: Arsitektur Hybrid Client-Side, Neon Postgres + Drizzle + Better Auth, Wajib Login & Sakuga VFX
- emscripten_realloc_buffer
- getEnvStrings
- custom-watermark
- CelModal.tsx
- manifest.ts
- eslint.config.mjs
- GLOSSARY.md
- next.config.ts
- postcss.config.mjs
- sakuga.test.ts
- vercel.json

## God Nodes (most connected - your core abstractions)
1. `handleRouteError()` - 24 edges
2. `apiOk()` - 23 edges
3. `Database` - 20 edges
4. `useStudioTheme()` - 19 edges
5. `i` - 18 edges
6. `WatermarkConfig` - 18 edges
7. `compilerOptions` - 17 edges
8. `getWasmTableEntry()` - 16 edges
9. `renderWatermarkedImage()` - 16 edges
10. `rasterizeSignatureWatermark()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `SignatureWatermarkForm()` --indirect_call--> `t()`  [INFERRED]
  src/components/editor/SignatureWatermarkModal.tsx → public/vendor/ffmpeg/814.ffmpeg.js
- `SmoothScrollProvider()` --references--> `lenis`  [EXTRACTED]
  src/components/motion/SmoothScrollProvider.tsx → package.json
- `component()` --indirect_call--> `SakugaSlider()`  [INFERRED]
  public/slider.js → src/components/sakuga/SakugaSlider.tsx
- `component()` --indirect_call--> `SakugaToggle()`  [INFERRED]
  public/toggle.js → src/components/sakuga/SakugaToggle.tsx
- `send_progress()` --references--> `module`  [EXTRACTED]
  public/vendor/ffmpeg/ffmpeg-core.js → tsconfig.json

## Import Cycles
- None detected.

## Communities (68 total, 9 thin omitted)

### Community 0 - "ffmpeg-core.js"
Cohesion: 0.04
Nodes (20): bigintToI53Checked(), doCallback(), done(), doReadv(), doWritev(), _emscripten_asm_const_int(), exec(), exitJS() (+12 more)

### Community 1 - "studio-fonts.ts"
Cohesion: 0.04
Nodes (56): abrilFatface, alexBrush, allura, anton, architectsDaughter, archivoBlack, badScript, bebasNeue (+48 more)

### Community 2 - "devDependencies"
Cohesion: 0.04
Nodes (45): drizzle-kit, eslint, eslint-config-next, jsdom, devDependencies, drizzle-kit, eslint, eslint-config-next (+37 more)

### Community 3 - "toggle.js"
Cohesion: 0.07
Nodes (19): advance(), bake(), Base, blob(), burst(), component(), ensureFront(), loop() (+11 more)

### Community 4 - "button.js"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 5 - "progress.js"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 6 - "slider.js"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 7 - "storage-broker.ts"
Cohesion: 0.08
Nodes (17): AuthenticatedSession, ResultServiceDeps, ALLOWED_KEY_EXTENSIONS, buildUserObjectKey(), clampTtl(), getOptionalStorageBroker(), getStorageBroker(), InMemoryStorageAdapter (+9 more)

### Community 8 - "dependencies"
Cohesion: 0.05
Nodes (39): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, @ffmpeg/core, @ffmpeg/ffmpeg, @ffmpeg/util, framer-motion (+31 more)

### Community 9 - "results-service.ts"
Cohesion: 0.12
Nodes (27): GET(), POST(), POST(), GET(), DELETE(), POST(), GET(), confirmResultSchema (+19 more)

### Community 10 - "compilerOptions"
Cohesion: 0.06
Nodes (31): send_progress(), dom, dom.iterable, esnext, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules (+23 more)

### Community 11 - "auth-handlers.ts"
Cohesion: 0.14
Nodes (24): POST(), POST(), POST(), GET(), AuthJsonBody, AuthUserPayload, handleGetSession(), handleLogin() (+16 more)

### Community 12 - "route-guard.ts"
Cohesion: 0.12
Nodes (23): ImageEditorPage(), ImageEditorPageProps, VideoEditorPage(), VideoEditorPageProps, HistoryPage(), MOCK_SESSION, { redirectMock, getAuthenticatedSessionMock }, LoginPage() (+15 more)

### Community 13 - "VideoEditorWorkspace.tsx"
Cohesion: 0.14
Nodes (21): buildOutputFilename(), formatBytesMb(), ImageEditorWorkspace(), ImageEditorWorkspaceProps, StageMediaSource, useWatermarkSourceController(), UseWatermarkSourceControllerOptions, formatDuration() (+13 more)

### Community 14 - "watermark-service.ts"
Cohesion: 0.15
Nodes (23): POST(), DELETE(), PATCH(), POST(), GET(), ALLOWED_IMAGE_MIME_TYPES, executeAtomicBatch(), assertPresetQuotaAvailable() (+15 more)

### Community 15 - "auth.test.ts"
Cohesion: 0.17
Nodes (18): DELETE(), GET(), PATCH(), POST(), PUT(), HomePage(), AppAuth, AuthConfigOptions (+10 more)

### Community 16 - "RegisterForm.tsx"
Cohesion: 0.15
Nodes (17): LoginPageProps, AuthPageShell(), AuthPageShellProps, formatSocialAuthError(), clientLoginSchema, LoginForm(), LoginFormProps, clientRegisterSchema (+9 more)

### Community 17 - "watermark-asset.ts"
Cohesion: 0.10
Nodes (23): SignatureWatermarkModal(), TextWatermarkModal(), HexStopInput(), HexStopInputProps, WatermarkFillPickerProps, DEFAULT_FILL_SOLID, DEFAULT_SIGNATURE_WATERMARK_SPEC, DEFAULT_TEXT_WATERMARK_SPEC (+15 more)

### Community 18 - "canvas-engine.ts"
Cohesion: 0.19
Nodes (22): ExportImageFormat, formatToMimeType(), validateSourceImageFile(), Canvas2DContextLike, CanvasBitmapLike, CanvasBlobSurfaceLike, CanvasEngineDeps, CanvasSurfaceLike (+14 more)

### Community 19 - "rasterizer.ts"
Cohesion: 0.16
Nodes (21): r(), t(), SignatureWatermarkForm(), parseSignatureWatermarkSpec(), createCanvasSurface(), buildCanvasFillStyle(), computeStrokesBounds(), DEFAULT_RASTERIZER_DEPS (+13 more)

### Community 20 - "font-catalog.ts"
Cohesion: 0.12
Nodes (23): TextWatermarkForm(), buildSignatureWatermarkName(), buildTextWatermarkName(), computeLinearGradientCoords(), parseTextWatermarkSpec(), getSignatureStyleById(), getTextFontById(), isSignatureFontStyle() (+15 more)

### Community 21 - "ffmpeg-engine.ts"
Cohesion: 0.13
Nodes (15): ALLOWED_VIDEO_MIME_TYPES, buildVideoWatermarkArgs(), DEFAULT_RUNTIME_DEPS, defaultCreateInstance(), evaluateVideoAdvisory(), FfmpegInstanceLike, FfmpegProgressEvent, FfmpegRuntimeDeps (+7 more)

### Community 22 - "SettingsWorkspace.tsx"
Cohesion: 0.16
Nodes (18): INITIAL_SNAPSHOT, pushMock, refreshMock, formatBytesMb(), NumericSettingKey, SettingsWorkspace(), SettingsWorkspaceProps, ClientProfilePayload (+10 more)

### Community 23 - "SignatureWatermarkModal.tsx"
Cohesion: 0.19
Nodes (18): CHECKERBOARD_BACKDROP_STYLES, CollapsibleFontStyleGrid(), ModalAlertBanner(), ModalFooterActions(), PreviewBackdropMode, PreviewBackdropToggle(), PreviewBackdropToggleProps, TypographyPreviewBox() (+10 more)

### Community 24 - "useStudioTheme"
Cohesion: 0.25
Nodes (16): SakugaThemeToggleProps, SakugaToggleProps, ThemeProbe(), AUTHENTICATED_PREFIXES, isWorkspacePathname(), syncThemePreferenceToProfile(), ThemeContext, ThemeContextValue (+8 more)

### Community 26 - "settings-service.ts"
Cohesion: 0.20
Nodes (15): InteractiveWatermarkStageProps, WatermarkControlsPanelProps, ClientSettingsPayload, DEFAULT_CLIENT_SETTINGS, DEFAULT_CLIENT_USAGE, settingsToWatermarkConfig(), ThemePreference, toFiniteNumber() (+7 more)

### Community 27 - "HistoryWorkspace.tsx"
Cohesion: 0.24
Nodes (15): buildReuseHref(), formatBytesMb(), formatDuration(), getConfigModeLabel(), HistoryWorkspace(), MediaTabFilter, watermarkConfigSchema, ClientResultItem (+7 more)

### Community 28 - "intArrayFromString"
Cohesion: 0.15
Nodes (13): _getnameinfo(), inetNtop4(), inetNtop6(), intArrayFromString(), LazyUint8Array(), lengthBytesUTF8(), readSockaddr(), stringToNewUTF8() (+5 more)

### Community 29 - "LandingView.tsx"
Cohesion: 0.17
Nodes (12): DEFAULT_SCENE, HeroMotionGraphCard(), MOTION_SCENES, MotionScene, TILING_COORDS, CAPABILITIES, LandingView(), LandingViewProps (+4 more)

### Community 30 - "getSocketFromFD"
Cohesion: 0.18
Nodes (15): alignMemory(), getSocketAddress(), getSocketFromFD(), mmapAlloc(), ___syscall_accept4(), ___syscall_bind(), ___syscall_connect(), ___syscall_getpeername() (+7 more)

### Community 31 - "getWasmTableEntry"
Cohesion: 0.13
Nodes (15): getWasmTableEntry(), invoke_i(), invoke_ii(), invoke_iii(), invoke_iiii(), invoke_iiiii(), invoke_iiiiii(), invoke_iiiiiiiii() (+7 more)

### Community 32 - "InteractiveWatermarkStage.tsx"
Cohesion: 0.30
Nodes (12): DragSession, InteractiveWatermarkStage(), StageWatermarkAsset, clamp(), computePlacements(), computeResizeScalePercent(), computeWatermarkDrawSize(), Dimensions (+4 more)

### Community 34 - "settings-service.test.ts"
Cohesion: 0.22
Nodes (10): GET(), PATCH(), SettingsPage(), handleGetSettings(), handlePatchSettings(), loadAccountSettingsSnapshot(), readJsonBody(), serializeQuota() (+2 more)

### Community 35 - "constants.ts"
Cohesion: 0.20
Nodes (6): DEFAULT_WATERMARK_CONFIG, ApiHttpError, assertResultSaveQuotaAvailable(), cleanupExpiredResults(), QuotaUsage, MockResultRow

### Community 36 - "PresetsWorkspace.tsx"
Cohesion: 0.41
Nodes (9): EditorPresetSection(), EditorPresetSectionProps, formatFileSize(), PresetsWorkspace(), validateWatermarkImageFile(), ClientPresetItem, ClientQuotaUsage, fetchUserPresetsClient() (+1 more)

### Community 37 - "schema.ts"
Cohesion: 0.30
Nodes (10): account, profiles, results, schema, session, user, userSettings, verification (+2 more)

### Community 38 - "WatermarkControlsPanel.tsx"
Cohesion: 0.22
Nodes (7): component(), POSITION_SHORTCUTS, QUICK_ROTATIONS, WatermarkControlsPanel(), SakugaSlider(), SakugaSliderProps, WatermarkPositionPreset

### Community 39 - "abort"
Cohesion: 0.20
Nodes (11): abort(), _dlopen(), ___dlsym(), getBinary(), getBinaryPromise(), getValue(), initRandomFill(), instantiateArrayBuffer() (+3 more)

### Community 40 - "sw.js"
Cohesion: 0.22
Nodes (5): isCacheFirstStaticPath(), isLocalhost(), PRECACHE_URLS, PROTECTED_ROUTE_PREFIXES, VALID_CACHES

### Community 41 - "_strftime"
Cohesion: 0.20
Nodes (10): addDays(), arraySum(), __gmtime_js(), isLeapYear(), __localtime_js(), __mktime_js(), readI53FromI64(), _strftime() (+2 more)

### Community 42 - "asyncLoad"
Cohesion: 0.24
Nodes (10): addRunDependency(), assert(), asyncLoad(), createWasm(), FS_createPreloadedFile(), getUniqueRunDependency(), handleMessage(), instantiateAsync() (+2 more)

### Community 43 - "StudioTopbar.tsx"
Cohesion: 0.22
Nodes (7): StudioBrandMarkProps, StudioLogo(), StudioLogoProps, NavItem, StudioTopbar(), StudioTopbarProps, WORKSPACE_NAV_ITEMS

### Community 44 - "layout.tsx"
Cohesion: 0.28
Nodes (5): metadata, viewport, STUDIO_FONT_VARIABLE_CLASSES, KumoBackdrop(), PwaRegistrar()

### Community 45 - "sakuga.d.ts"
Cohesion: 0.22
Nodes (8): CustomElementProps, IntrinsicElements, JSX, react, SakugaButtonElement, SakugaProgressElement, SakugaSliderElement, SakugaToggleElement

### Community 46 - "callRuntimeCallbacks"
Cohesion: 0.25
Nodes (8): addOnPostRun(), addOnPreRun(), callRuntimeCallbacks(), initRuntime(), postRun(), preRun(), run(), setTimeout()

### Community 47 - "WatermarkSourceSelector.tsx"
Cohesion: 0.36
Nodes (6): MENU_ITEMS, MenuItemSpec, SOURCE_LABELS, WatermarkSourceSelector(), WatermarkSourceSelectorProps, WatermarkSourceKind

### Community 48 - "ScrollWordHeading.tsx"
Cohesion: 0.46
Nodes (5): ScrollWordHeading(), ScrollWordHeadingProps, ensureGsapPluginsRegistered(), SmoothScrollProvider(), SmoothScrollProviderProps

### Community 49 - "UTF8ToString"
Cohesion: 0.29
Nodes (7): ___assert_fail(), _getaddrinfo(), inetPton4(), inetPton6(), jstoi_q(), UTF8ArrayToString(), UTF8ToString()

### Community 50 - "AGENTS.md - Panduan Agen & Developer"
Cohesion: 0.33
Nodes (5): 1. Stack Resmi, 2. Aturan Arsitektur & Keamanan, 3. Arah Visual & Kontrol Sakuga VFX (`DESIGN.md`), 4. Verifikasi Proyek, AGENTS.md - Panduan Agen & Developer

### Community 51 - "ADR-001: Arsitektur Hybrid Client-Side, Neon Postgres + Drizzle + Better Auth, Wajib Login & Sakuga VFX"
Cohesion: 0.40
Nodes (4): ADR-001: Arsitektur Hybrid Client-Side, Neon Postgres + Drizzle + Better Auth, Wajib Login & Sakuga VFX, Keputusan, Konsekuensi, Konteks

### Community 52 - "emscripten_realloc_buffer"
Cohesion: 0.40
Nodes (5): _emscripten_get_heap_max(), emscripten_realloc_buffer(), _emscripten_resize_heap(), getHeapMax(), updateMemoryViews()

### Community 53 - "getEnvStrings"
Cohesion: 0.40
Nodes (5): _environ_get(), _environ_sizes_get(), getEnvStrings(), getExecutableName(), stringToAscii()

### Community 54 - "custom-watermark"
Cohesion: 0.40
Nodes (4): custom-watermark, Menjalankan Secara Lokal, Skrip Verifikasi, Stack Utama

### Community 55 - "CelModal.tsx"
Cohesion: 0.60
Nodes (3): CelModal(), CelModalProps, emptySubscribe()

## Knowledge Gaps
- **261 isolated node(s):** `eslintConfig`, `nextConfig`, `name`, `version`, `private` (+256 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createResultsHarness()` connect `i` to `constants.ts`?**
  _High betweenness centrality (0.270) - this node is a cross-community bridge._
- **Why does `_strftime()` connect `_strftime` to `ffmpeg-core.js`, `UTF8ToString`, `intArrayFromString`, `i`?**
  _High betweenness centrality (0.242) - this node is a cross-community bridge._
- **Why does `dependencies` connect `dependencies` to `devDependencies`?**
  _High betweenness centrality (0.107) - this node is a cross-community bridge._
- **What connects `eslintConfig`, `nextConfig`, `name` to the rest of the system?**
  _261 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ffmpeg-core.js` be split into smaller, more focused modules?**
  _Cohesion score 0.041742286751361164 - nodes in this community are weakly interconnected._
- **Should `studio-fonts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.03508771929824561 - nodes in this community are weakly interconnected._
- **Should `devDependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.043478260869565216 - nodes in this community are weakly interconnected._