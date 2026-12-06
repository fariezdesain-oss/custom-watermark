# Graph Report - D:\MY PROJECT\Custom Watermark  (2026-12-06)

## Corpus Check
- 156 files · ~149,847 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1263 nodes · 2544 edges · 85 communities (60 shown, 25 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.6)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- auth-handlers.ts
- ffmpeg-core.js
- studio-fonts.ts
- canvas-engine.ts
- package.json
- watermark-service.ts
- button.js
- progress.js
- toast.js
- slider.js
- toggle.js
- package.json
- storage-broker.ts
- forensic-dct.ts
- tsconfig.json
- watermark-config.ts
- SignatureWatermarkModal.tsx
- watermark-asset.ts
- RegisterForm.tsx
- settings-service.ts
- rasterizer.ts
- ffmpeg.js
- theme.ts
- PresetsWorkspace.tsx
- WatermarkControlsPanel.tsx
- ffmpeg-core.js
- VideoEditorWorkspace.tsx
- ffmpeg-core.js
- LandingView.tsx
- ffmpeg-engine.ts
- index.ts
- ffmpeg-core.js
- ffmpeg-core.js
- ffmpeg-core.js
- font-catalog.ts
- ImageEditorWorkspace.tsx
- ffmpeg-core.js
- StudioTopbar.tsx
- sw.js
- ffmpeg-core.js
- watermark-asset.test.ts
- settings-client.ts
- schema.ts
- sakuga.d.ts
- layout.tsx
- WatermarkSourceSelector.tsx
- ffmpeg-core.js
- ScrollWordHeading.tsx
- ffmpeg-engine.ts
- watermark-config.ts
- ffmpeg-core.js
- ffmpeg-core.js
- manifest.ts
- eslint.config.mjs
- next.config.ts
- postcss.config.mjs
- sakuga.test.ts
- AGENTS.md
- AGENTS.md
- AGENTS.md
- AGENTS.md
- AGENTS.md
- ADR-001.md
- ADR-001.md
- ADR-001.md
- ADR-001.md
- ADR-002.md
- ADR-002.md
- ADR-002.md
- ADR-002.md
- GLOSSARY.md
- README.md
- README.md
- README.md
- README.md

## God Nodes (most connected - your core abstractions)
1. `handleRouteError()` - 19 edges
2. `i` - 18 edges
3. `renderWatermarkedImage()` - 18 edges
4. `WatermarkConfig` - 17 edges
5. `useStudioTheme()` - 17 edges
6. `apiOk()` - 17 edges
7. `compilerOptions` - 17 edges
8. `getWasmTableEntry()` - 16 edges
9. `Database` - 16 edges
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

## Communities (85 total, 25 thin omitted)

### Community 0 - "auth-handlers.ts"
Cohesion: 0.06
Nodes (50): DELETE(), GET(), PATCH(), POST(), PUT(), POST(), POST(), POST() (+42 more)

### Community 1 - "ffmpeg-core.js"
Cohesion: 0.04
Nodes (20): bigintToI53Checked(), doCallback(), done(), doReadv(), doWritev(), _emscripten_asm_const_int(), exec(), exitJS() (+12 more)

### Community 2 - "studio-fonts.ts"
Cohesion: 0.04
Nodes (56): abrilFatface, alexBrush, allura, anton, architectsDaughter, archivoBlack, badScript, bebasNeue (+48 more)

### Community 3 - "canvas-engine.ts"
Cohesion: 0.11
Nodes (44): DragSession, InteractiveWatermarkStage(), StageWatermarkAsset, formatToMimeType(), parseWatermarkConfig(), validateWatermarkImageFile(), Canvas2DContextLike, CanvasBlobSurfaceLike (+36 more)

### Community 4 - "package.json"
Cohesion: 0.04
Nodes (45): drizzle-kit, eslint, eslint-config-next, jsdom, devDependencies, drizzle-kit, eslint, eslint-config-next (+37 more)

### Community 5 - "watermark-service.ts"
Cohesion: 0.11
Nodes (37): POST(), GET(), DELETE(), PATCH(), POST(), GET(), POST(), apiError() (+29 more)

### Community 6 - "button.js"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 7 - "progress.js"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 8 - "toast.js"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 9 - "slider.js"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 10 - "toggle.js"
Cohesion: 0.07
Nodes (17): advance(), bake(), Base, blob(), burst(), ensureFront(), loop(), now() (+9 more)

### Community 11 - "package.json"
Cohesion: 0.05
Nodes (39): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, @ffmpeg/core, @ffmpeg/ffmpeg, @ffmpeg/util, framer-motion (+31 more)

### Community 12 - "storage-broker.ts"
Cohesion: 0.09
Nodes (16): ALLOWED_KEY_EXTENSIONS, assertUserOwnedStorageKey(), buildUserObjectKey(), clampTtl(), getOptionalStorageBroker(), getStorageBroker(), InMemoryStorageAdapter, mimeTypeToExtension() (+8 more)

### Community 13 - "forensic-dct.ts"
Cohesion: 0.11
Nodes (32): defaultExtractFromBitmap(), ForensicScanDeps, ForensicVerifyModal(), ForensicVerifyModalProps, formatCreatedAt(), formatProtectionLabel(), scanImageFileForForensic(), validateSourceImageFile() (+24 more)

### Community 14 - "tsconfig.json"
Cohesion: 0.06
Nodes (31): send_progress(), dom, dom.iterable, esnext, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules (+23 more)

### Community 15 - "watermark-config.ts"
Cohesion: 0.12
Nodes (22): INITIAL_SNAPSHOT, pushMock, refreshMock, NumericSettingKey, SettingsWorkspaceProps, ALLOWED_IMAGE_MIME_TYPES, ALLOWED_VIDEO_MIME_TYPES, ClientProfilePayload (+14 more)

### Community 16 - "SignatureWatermarkModal.tsx"
Cohesion: 0.13
Nodes (23): CHECKERBOARD_BACKDROP_STYLES, CollapsibleFontStyleGrid(), ModalAlertBanner(), ModalFooterActions(), PreviewBackdropMode, PreviewBackdropToggle(), PreviewBackdropToggleProps, TypographyPreviewBox() (+15 more)

### Community 17 - "watermark-asset.ts"
Cohesion: 0.11
Nodes (21): SignatureWatermarkModal(), TextWatermarkModal(), HexStopInput(), HexStopInputProps, WatermarkFillPickerProps, DEFAULT_FILL_SOLID, DEFAULT_SIGNATURE_WATERMARK_SPEC, DEFAULT_TEXT_WATERMARK_SPEC (+13 more)

### Community 18 - "RegisterForm.tsx"
Cohesion: 0.17
Nodes (15): AuthPageShell(), AuthPageShellProps, formatSocialAuthError(), clientLoginSchema, LoginForm(), LoginFormProps, clientRegisterSchema, RegisterForm() (+7 more)

### Community 19 - "settings-service.ts"
Cohesion: 0.18
Nodes (17): GET(), PATCH(), SettingsPage(), settingsToWatermarkConfig(), parseWatermarkConfigParam(), executeAtomicBatch(), ApiHttpError, deriveDefaultOwnerTag() (+9 more)

### Community 20 - "rasterizer.ts"
Cohesion: 0.20
Nodes (19): SignatureWatermarkForm(), computeLinearGradientCoords(), parseSignatureWatermarkSpec(), createCanvasSurface(), buildCanvasFillStyle(), computeStrokesBounds(), DEFAULT_RASTERIZER_DEPS, defaultCreateCanvas() (+11 more)

### Community 21 - "ffmpeg.js"
Cohesion: 0.16
Nodes (3): r(), t(), i

### Community 22 - "theme.ts"
Cohesion: 0.25
Nodes (16): SakugaThemeToggleProps, SakugaToggleProps, ThemeProbe(), AUTHENTICATED_PREFIXES, isWorkspacePathname(), syncThemePreferenceToProfile(), ThemeContext, ThemeContextValue (+8 more)

### Community 23 - "PresetsWorkspace.tsx"
Cohesion: 0.21
Nodes (14): EditorPresetSection(), EditorPresetSectionProps, formatFileSize(), PresetsWorkspace(), PREVIEW_CHECKERBOARD_STYLE, SakugaToast, SakugaToastHandle, SakugaToastProps (+6 more)

### Community 24 - "WatermarkControlsPanel.tsx"
Cohesion: 0.12
Nodes (12): component(), component(), describeProtectionLevel(), POSITION_SHORTCUTS, PROTECTION_OPTIONS, QUICK_ROTATIONS, VIDEO_MOTION_OPTIONS, WatermarkControlsPanel() (+4 more)

### Community 25 - "ffmpeg-core.js"
Cohesion: 0.14
Nodes (19): alignMemory(), _getaddrinfo(), getSocketAddress(), getSocketFromFD(), inetPton4(), inetPton6(), jstoi_q(), mmapAlloc() (+11 more)

### Community 26 - "VideoEditorWorkspace.tsx"
Cohesion: 0.20
Nodes (13): pushMock, StageMediaSource, formatDuration(), formatMb(), readVideoMetadata(), VideoEditorWorkspace(), SakugaProgress, SakugaProgressHandle (+5 more)

### Community 27 - "ffmpeg-core.js"
Cohesion: 0.15
Nodes (13): _getnameinfo(), inetNtop4(), inetNtop6(), intArrayFromString(), LazyUint8Array(), lengthBytesUTF8(), readSockaddr(), stringToNewUTF8() (+5 more)

### Community 28 - "LandingView.tsx"
Cohesion: 0.17
Nodes (12): DEFAULT_SCENE, HeroMotionGraphCard(), MOTION_SCENES, MotionScene, TILING_COORDS, CAPABILITIES, LandingView(), LandingViewProps (+4 more)

### Community 29 - "ffmpeg-engine.ts"
Cohesion: 0.17
Nodes (14): VideoMotionMode, WatermarkMode, buildOverlayFilterGraph(), buildVideoWatermarkArgs(), DEFAULT_RUNTIME_DEPS, defaultCreateInstance(), FfmpegInstanceLike, FfmpegProgressEvent (+6 more)

### Community 30 - "index.ts"
Cohesion: 0.28
Nodes (10): AuthConfigOptions, createAuth(), ensureUserProfileAndSettings(), ProvisionUserInput, Database, getDb(), assertPresetQuotaAvailable(), getUserQuotaUsage() (+2 more)

### Community 31 - "ffmpeg-core.js"
Cohesion: 0.13
Nodes (15): getWasmTableEntry(), invoke_i(), invoke_ii(), invoke_iii(), invoke_iiii(), invoke_iiiii(), invoke_iiiiii(), invoke_iiiiiiiii() (+7 more)

### Community 32 - "ffmpeg-core.js"
Cohesion: 0.14
Nodes (13): addDays(), arraySum(), ___assert_fail(), __gmtime_js(), isLeapYear(), __localtime_js(), __mktime_js(), readI53FromI64() (+5 more)

### Community 34 - "font-catalog.ts"
Cohesion: 0.14
Nodes (13): isSignatureFontStyle(), SIGNATURE_FONT_STYLE_IDS, SIGNATURE_STROKE_STYLE_IDS, SIGNATURE_STYLE_IDS, SignatureFontStyleId, SignatureFontStyleOption, SignatureStrokeStyleId, SignatureStrokeStyleOption (+5 more)

### Community 35 - "ImageEditorWorkspace.tsx"
Cohesion: 0.33
Nodes (8): buildOutputFilename(), formatBytesMb(), ImageEditorWorkspace(), useWatermarkSourceController(), UseWatermarkSourceControllerOptions, WatermarkSourceControls(), WatermarkSourceControlsProps, readImageBlobDimensions()

### Community 36 - "ffmpeg-core.js"
Cohesion: 0.20
Nodes (11): abort(), _dlopen(), ___dlsym(), getBinary(), getBinaryPromise(), getValue(), initRandomFill(), instantiateArrayBuffer() (+3 more)

### Community 37 - "StudioTopbar.tsx"
Cohesion: 0.20
Nodes (8): StudioBrandMarkProps, StudioLogo(), StudioLogoProps, NavItem, StudioTopbar(), StudioTopbarProps, WORKSPACE_NAV_ITEMS, SakugaThemeToggle()

### Community 38 - "sw.js"
Cohesion: 0.22
Nodes (5): isCacheFirstStaticPath(), isLocalhost(), PRECACHE_URLS, PROTECTED_ROUTE_PREFIXES, VALID_CACHES

### Community 39 - "ffmpeg-core.js"
Cohesion: 0.24
Nodes (10): addRunDependency(), assert(), asyncLoad(), createWasm(), FS_createPreloadedFile(), getUniqueRunDependency(), handleMessage(), instantiateAsync() (+2 more)

### Community 40 - "watermark-asset.test.ts"
Cohesion: 0.36
Nodes (9): TextWatermarkForm(), buildSignatureWatermarkName(), buildTextWatermarkName(), parseTextWatermarkSpec(), getSignatureStyleById(), getTextFontById(), SIGNATURE_STYLE_OPTIONS, TEXT_FONT_OPTIONS (+1 more)

### Community 41 - "settings-client.ts"
Cohesion: 0.31
Nodes (8): SettingsWorkspace(), BeforeInstallPromptEvent, usePwaInstallPrompt(), fetchSettingsClient(), logoutClient(), parseErrorMessage(), patchSettingsClient(), PatchSettingsInput

### Community 42 - "schema.ts"
Cohesion: 0.38
Nodes (8): account, profiles, schema, session, user, userSettings, verification, watermarks

### Community 43 - "sakuga.d.ts"
Cohesion: 0.20
Nodes (9): CustomElementProps, IntrinsicElements, JSX, react, SakugaButtonElement, SakugaProgressElement, SakugaSliderElement, SakugaToastElement (+1 more)

### Community 44 - "layout.tsx"
Cohesion: 0.28
Nodes (5): metadata, viewport, STUDIO_FONT_VARIABLE_CLASSES, KumoBackdrop(), PwaRegistrar()

### Community 45 - "WatermarkSourceSelector.tsx"
Cohesion: 0.31
Nodes (7): WatermarkFillPicker(), MENU_ITEMS, MenuItemSpec, SOURCE_LABELS, WatermarkSourceSelector(), WatermarkSourceSelectorProps, WatermarkSourceKind

### Community 46 - "ffmpeg-core.js"
Cohesion: 0.25
Nodes (8): addOnPostRun(), addOnPreRun(), callRuntimeCallbacks(), initRuntime(), postRun(), preRun(), run(), setTimeout()

### Community 47 - "ScrollWordHeading.tsx"
Cohesion: 0.46
Nodes (5): ScrollWordHeading(), ScrollWordHeadingProps, ensureGsapPluginsRegistered(), SmoothScrollProvider(), SmoothScrollProviderProps

### Community 49 - "watermark-config.ts"
Cohesion: 0.29
Nodes (7): ImageEditorWorkspaceProps, InteractiveWatermarkStageProps, VideoEditorWorkspaceProps, WatermarkControlsPanelProps, ClientSettingsPayload, WatermarkConfig, RenderVideoParams

### Community 50 - "ffmpeg-core.js"
Cohesion: 0.40
Nodes (5): _emscripten_get_heap_max(), emscripten_realloc_buffer(), _emscripten_resize_heap(), getHeapMax(), updateMemoryViews()

### Community 51 - "ffmpeg-core.js"
Cohesion: 0.40
Nodes (5): _environ_get(), _environ_sizes_get(), getEnvStrings(), getExecutableName(), stringToAscii()

## Knowledge Gaps
- **281 isolated node(s):** `eslintConfig`, `nextConfig`, `name`, `version`, `private` (+276 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `i` connect `ffmpeg.js` to `ffmpeg-core.js`?**
  _High betweenness centrality (0.275) - this node is a cross-community bridge._
- **Why does `SignatureWatermarkForm()` connect `rasterizer.ts` to `SignatureWatermarkModal.tsx`, `watermark-asset.test.ts`, `ffmpeg.js`?**
  _High betweenness centrality (0.271) - this node is a cross-community bridge._
- **Why does `t()` connect `ffmpeg.js` to `rasterizer.ts`?**
  _High betweenness centrality (0.271) - this node is a cross-community bridge._
- **What connects `eslintConfig`, `nextConfig`, `name` to the rest of the system?**
  _281 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `auth-handlers.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06025039123630673 - nodes in this community are weakly interconnected._
- **Should `ffmpeg-core.js` be split into smaller, more focused modules?**
  _Cohesion score 0.041742286751361164 - nodes in this community are weakly interconnected._
- **Should `studio-fonts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.03508771929824561 - nodes in this community are weakly interconnected._