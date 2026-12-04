# Graph Report - Custom Watermark  (2026-12-04)

## Corpus Check
- 159 files · ~145,885 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1264 nodes · 2690 edges · 69 communities (61 shown, 8 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.61)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `cc619c32`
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
- ExceptionInfo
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
- WatermarkSourceControls.tsx
- UTF8ToString
- AGENTS.md - Panduan Agen & Developer
- ADR-001: Arsitektur Hybrid Client-Side, Neon Postgres + Drizzle + Better Auth, Wajib Login & Sakuga VFX
- emscripten_realloc_buffer
- getEnvStrings
- custom-watermark
- getEnvStrings
- manifest.ts
- eslint.config.mjs
- GLOSSARY.md
- next.config.ts
- postcss.config.mjs
- sakuga.test.ts
- vercel.json
- drizzle.config.ts

## God Nodes (most connected - your core abstractions)
1. `handleRouteError()` - 24 edges
2. `apiOk()` - 23 edges
3. `Database` - 20 edges
4. `WatermarkConfig` - 19 edges
5. `useStudioTheme()` - 19 edges
6. `i` - 18 edges
7. `renderWatermarkedImage()` - 17 edges
8. `compilerOptions` - 17 edges
9. `getWasmTableEntry()` - 16 edges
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

## Communities (69 total, 8 thin omitted)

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
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 4 - "button.js"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 5 - "progress.js"
Cohesion: 0.11
Nodes (31): GET(), POST(), POST(), GET(), DELETE(), POST(), GET(), assertResultSaveQuotaAvailable() (+23 more)

### Community 6 - "slider.js"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 7 - "storage-broker.ts"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 8 - "dependencies"
Cohesion: 0.09
Nodes (34): DELETE(), GET(), PATCH(), POST(), PUT(), ImageEditorPage(), ImageEditorPageProps, VideoEditorPage() (+26 more)

### Community 9 - "results-service.ts"
Cohesion: 0.05
Nodes (39): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, @ffmpeg/core, @ffmpeg/ffmpeg, @ffmpeg/util, framer-motion (+31 more)

### Community 10 - "compilerOptions"
Cohesion: 0.10
Nodes (32): defaultExtractFromBitmap(), ForensicScanDeps, ForensicVerifyModal(), ForensicVerifyModalProps, formatCreatedAt(), formatProtectionLabel(), scanImageFileForForensic(), CelModal() (+24 more)

### Community 11 - "auth-handlers.ts"
Cohesion: 0.06
Nodes (31): send_progress(), dom, dom.iterable, esnext, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules (+23 more)

### Community 12 - "route-guard.ts"
Cohesion: 0.14
Nodes (24): POST(), POST(), POST(), GET(), AuthJsonBody, AuthUserPayload, handleGetSession(), handleLogin() (+16 more)

### Community 13 - "VideoEditorWorkspace.tsx"
Cohesion: 0.08
Nodes (16): ApiHttpError, assertPresetQuotaAvailable(), cleanupExpiredResults(), ALLOWED_KEY_EXTENSIONS, buildUserObjectKey(), clampTtl(), InMemoryStorageAdapter, mimeTypeToExtension() (+8 more)

### Community 14 - "watermark-service.ts"
Cohesion: 0.14
Nodes (22): POST(), DELETE(), PATCH(), POST(), GET(), QuotaUsage, getOptionalStorageBroker(), getStorageBroker() (+14 more)

### Community 15 - "auth.test.ts"
Cohesion: 0.18
Nodes (19): EditorPresetSection(), EditorPresetSectionProps, buildOutputFilename(), formatBytesMb(), ImageEditorWorkspace(), StageMediaSource, useWatermarkSourceController(), WatermarkSourceControls() (+11 more)

### Community 16 - "RegisterForm.tsx"
Cohesion: 0.14
Nodes (19): ALLOWED_VIDEO_MIME_TYPES, VideoMotionMode, WatermarkMode, WatermarkProtectionLevel, buildOverlayFilterGraph(), buildVideoWatermarkArgs(), DEFAULT_RUNTIME_DEPS, defaultCreateInstance() (+11 more)

### Community 17 - "watermark-asset.ts"
Cohesion: 0.16
Nodes (21): INITIAL_SNAPSHOT, pushMock, refreshMock, formatBytesMb(), NumericSettingKey, SettingsWorkspace(), SettingsWorkspaceProps, ClientProfilePayload (+13 more)

### Community 18 - "canvas-engine.ts"
Cohesion: 0.13
Nodes (17): DEFAULT_SCENE, HeroMotionGraphCard(), MOTION_SCENES, MotionScene, TILING_COORDS, CAPABILITIES, LandingView(), LandingViewProps (+9 more)

### Community 19 - "rasterizer.ts"
Cohesion: 0.15
Nodes (17): HexStopInput(), HexStopInputProps, WatermarkFillPickerProps, DEFAULT_FILL_SOLID, GRADIENT_ANGLE_OPTIONS, GRADIENT_PRESETS, gradientFillSchema, hexColorSchema (+9 more)

### Community 20 - "font-catalog.ts"
Cohesion: 0.19
Nodes (17): AppAuth, AuthConfigOptions, createAuth(), ensureUserProfileAndSettings(), ProvisionUserInput, Database, getDb(), account (+9 more)

### Community 21 - "ffmpeg-engine.ts"
Cohesion: 0.17
Nodes (15): AuthPageShell(), AuthPageShellProps, formatSocialAuthError(), clientLoginSchema, LoginForm(), LoginFormProps, clientRegisterSchema, RegisterForm() (+7 more)

### Community 22 - "SettingsWorkspace.tsx"
Cohesion: 0.17
Nodes (21): SignatureWatermarkForm(), computeLinearGradientCoords(), parseSignatureWatermarkSpec(), SignaturePoint, SignatureStroke, createCanvasSurface(), buildCanvasFillStyle(), computeStrokesBounds() (+13 more)

### Community 23 - "SignatureWatermarkModal.tsx"
Cohesion: 0.12
Nodes (16): buildSignatureWatermarkName(), getSignatureStyleById(), isSignatureFontStyle(), SIGNATURE_FONT_STYLE_IDS, SIGNATURE_STROKE_STYLE_IDS, SIGNATURE_STYLE_IDS, SIGNATURE_STYLE_OPTIONS, SignatureFontStyleId (+8 more)

### Community 24 - "useStudioTheme"
Cohesion: 0.09
Nodes (45): ImageEditorWorkspaceProps, DragSession, InteractiveWatermarkStage(), InteractiveWatermarkStageProps, StageWatermarkAsset, VideoEditorWorkspaceProps, DEFAULT_WATERMARK_CONFIG, ExportImageFormat (+37 more)

### Community 25 - "i"
Cohesion: 0.14
Nodes (4): r(), t(), i, createResultsHarness()

### Community 26 - "settings-service.ts"
Cohesion: 0.25
Nodes (14): buildReuseHref(), formatBytesMb(), formatDuration(), getConfigModeLabel(), HistoryWorkspace(), MediaTabFilter, watermarkConfigSchema, ClientResultItem (+6 more)

### Community 27 - "HistoryWorkspace.tsx"
Cohesion: 0.23
Nodes (17): SakugaThemeToggle(), SakugaThemeToggleProps, SakugaToggleProps, ThemeProbe(), AUTHENTICATED_PREFIXES, isWorkspacePathname(), syncThemePreferenceToProfile(), ThemeContext (+9 more)

### Community 28 - "intArrayFromString"
Cohesion: 0.23
Nodes (12): CHECKERBOARD_BACKDROP_STYLES, CollapsibleFontStyleGrid(), ModalAlertBanner(), ModalFooterActions(), PreviewBackdropMode, PreviewBackdropToggle(), PreviewBackdropToggleProps, TypographyPreviewBox() (+4 more)

### Community 29 - "LandingView.tsx"
Cohesion: 0.15
Nodes (13): component(), component(), describeProtectionLevel(), POSITION_SHORTCUTS, PROTECTION_OPTIONS, QUICK_ROTATIONS, VIDEO_MOTION_OPTIONS, WatermarkControlsPanel() (+5 more)

### Community 30 - "getSocketFromFD"
Cohesion: 0.18
Nodes (17): GET(), PATCH(), SettingsPage(), settingsToWatermarkConfig(), toFiniteNumber(), AuthenticatedSession, requireAuthenticatedUser(), executeAtomicBatch() (+9 more)

### Community 31 - "getWasmTableEntry"
Cohesion: 0.15
Nodes (13): _getnameinfo(), inetNtop4(), inetNtop6(), intArrayFromString(), LazyUint8Array(), lengthBytesUTF8(), readSockaddr(), stringToNewUTF8() (+5 more)

### Community 32 - "InteractiveWatermarkStage.tsx"
Cohesion: 0.18
Nodes (15): alignMemory(), getSocketAddress(), getSocketFromFD(), mmapAlloc(), ___syscall_accept4(), ___syscall_bind(), ___syscall_connect(), ___syscall_getpeername() (+7 more)

### Community 33 - "ExceptionInfo"
Cohesion: 0.13
Nodes (15): getWasmTableEntry(), invoke_i(), invoke_ii(), invoke_iii(), invoke_iiii(), invoke_iiiii(), invoke_iiiiii(), invoke_iiiiiiiii() (+7 more)

### Community 34 - "settings-service.test.ts"
Cohesion: 0.22
Nodes (7): ALLOWED_IMAGE_MIME_TYPES, exportImageFormatSchema, FileValidationResult, videoMotionModeSchema, watermarkModeSchema, watermarkPositionPresetSchema, watermarkProtectionLevelSchema

### Community 36 - "PresetsWorkspace.tsx"
Cohesion: 0.38
Nodes (8): TextWatermarkForm(), TextWatermarkModal(), buildTextWatermarkName(), DEFAULT_TEXT_WATERMARK_SPEC, parseTextWatermarkSpec(), getTextFontById(), TEXT_FONT_OPTIONS, rasterizeTextWatermark()

### Community 37 - "schema.ts"
Cohesion: 0.29
Nodes (9): formatDuration(), formatMb(), readVideoMetadata(), VideoEditorWorkspace(), SakugaProgress, SakugaProgressHandle, SakugaProgressProps, getSharedVideoEngine() (+1 more)

### Community 38 - "WatermarkControlsPanel.tsx"
Cohesion: 0.31
Nodes (7): SignatureWatermarkModal(), DEFAULT_SIGNATURE_WATERMARK_SPEC, createFakeCanvasDeps(), RasterizerSurfaceLike, createFakeRasterizerDeps(), height(), width()

### Community 39 - "abort"
Cohesion: 0.33
Nodes (3): FfmpegVideoEngine, normalizeVideoExtension(), RenderVideoParams

### Community 40 - "sw.js"
Cohesion: 0.20
Nodes (11): abort(), _dlopen(), ___dlsym(), getBinary(), getBinaryPromise(), getValue(), initRandomFill(), instantiateArrayBuffer() (+3 more)

### Community 41 - "_strftime"
Cohesion: 0.22
Nodes (5): isCacheFirstStaticPath(), isLocalhost(), PRECACHE_URLS, PROTECTED_ROUTE_PREFIXES, VALID_CACHES

### Community 42 - "asyncLoad"
Cohesion: 0.20
Nodes (10): addDays(), arraySum(), __gmtime_js(), isLeapYear(), __localtime_js(), __mktime_js(), readI53FromI64(), _strftime() (+2 more)

### Community 43 - "StudioTopbar.tsx"
Cohesion: 0.24
Nodes (10): addRunDependency(), assert(), asyncLoad(), createWasm(), FS_createPreloadedFile(), getUniqueRunDependency(), handleMessage(), instantiateAsync() (+2 more)

### Community 44 - "layout.tsx"
Cohesion: 0.22
Nodes (7): StudioBrandMarkProps, StudioLogo(), StudioLogoProps, NavItem, StudioTopbar(), StudioTopbarProps, WORKSPACE_NAV_ITEMS

### Community 45 - "sakuga.d.ts"
Cohesion: 0.28
Nodes (5): metadata, viewport, STUDIO_FONT_VARIABLE_CLASSES, KumoBackdrop(), PwaRegistrar()

### Community 46 - "callRuntimeCallbacks"
Cohesion: 0.22
Nodes (8): CustomElementProps, IntrinsicElements, JSX, react, SakugaButtonElement, SakugaProgressElement, SakugaSliderElement, SakugaToggleElement

### Community 47 - "WatermarkSourceSelector.tsx"
Cohesion: 0.25
Nodes (8): addOnPostRun(), addOnPreRun(), callRuntimeCallbacks(), initRuntime(), postRun(), preRun(), run(), setTimeout()

### Community 48 - "WatermarkSourceControls.tsx"
Cohesion: 0.29
Nodes (7): WatermarkFillPicker(), MENU_ITEMS, MenuItemSpec, SOURCE_LABELS, WatermarkSourceSelector(), WatermarkSourceSelectorProps, WatermarkSourceKind

### Community 49 - "UTF8ToString"
Cohesion: 0.29
Nodes (7): ___assert_fail(), _getaddrinfo(), inetPton4(), inetPton6(), jstoi_q(), UTF8ArrayToString(), UTF8ToString()

### Community 50 - "AGENTS.md - Panduan Agen & Developer"
Cohesion: 0.38
Nodes (6): SignatureWatermarkModalProps, TextWatermarkModalProps, UseWatermarkSourceControllerOptions, SignatureWatermarkSpec, TextWatermarkSpec, RasterizedWatermarkAsset

### Community 51 - "ADR-001: Arsitektur Hybrid Client-Side, Neon Postgres + Drizzle + Better Auth, Wajib Login & Sakuga VFX"
Cohesion: 0.33
Nodes (5): 1. Stack Resmi, 2. Aturan Arsitektur & Keamanan, 3. Arah Visual & Kontrol Sakuga VFX (`DESIGN.md`), 4. Verifikasi Proyek, AGENTS.md - Panduan Agen & Developer

### Community 52 - "emscripten_realloc_buffer"
Cohesion: 0.40
Nodes (4): ADR-001: Arsitektur Hybrid Client-Side, Neon Postgres + Drizzle + Better Auth, Wajib Login & Sakuga VFX, Keputusan, Konsekuensi, Konteks

### Community 53 - "getEnvStrings"
Cohesion: 0.40
Nodes (4): ADR-002: Arsitektur Defense-in-Depth Anti-AI & Forensik DCT Client-Side, Keputusan, Konsekuensi, Konteks

### Community 54 - "custom-watermark"
Cohesion: 0.40
Nodes (5): _emscripten_get_heap_max(), emscripten_realloc_buffer(), _emscripten_resize_heap(), getHeapMax(), updateMemoryViews()

### Community 55 - "getEnvStrings"
Cohesion: 0.40
Nodes (5): _environ_get(), _environ_sizes_get(), getEnvStrings(), getExecutableName(), stringToAscii()

### Community 56 - "manifest.ts"
Cohesion: 0.40
Nodes (4): custom-watermark, Menjalankan Secara Lokal, Skrip Verifikasi, Stack Utama

## Knowledge Gaps
- **276 isolated node(s):** `eslintConfig`, `nextConfig`, `name`, `version`, `private` (+271 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createResultsHarness()` connect `i` to `progress.js`?**
  _High betweenness centrality (0.271) - this node is a cross-community bridge._
- **Why does `_strftime()` connect `asyncLoad` to `ffmpeg-core.js`, `UTF8ToString`, `i`, `getWasmTableEntry`?**
  _High betweenness centrality (0.242) - this node is a cross-community bridge._
- **Why does `SmoothScrollProvider()` connect `canvas-engine.ts` to `results-service.ts`, `sakuga.d.ts`?**
  _High betweenness centrality (0.107) - this node is a cross-community bridge._
- **What connects `eslintConfig`, `nextConfig`, `name` to the rest of the system?**
  _276 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ffmpeg-core.js` be split into smaller, more focused modules?**
  _Cohesion score 0.041742286751361164 - nodes in this community are weakly interconnected._
- **Should `studio-fonts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.03508771929824561 - nodes in this community are weakly interconnected._
- **Should `devDependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.044444444444444446 - nodes in this community are weakly interconnected._