# Yachaq — Living Feature Tracker

Single source of truth for **what the app must do** and where each feature stands.
Statuses are evidence-based (verified against code + live agent), audited 2026-12-17.

**Legend:** ✅ live & verified · 🟡 built, needs device verification · 🔨 in-flight · ⏳ queued · ❌ gap (must build) · 🔑 needs user/deploy action

**Governing rule (outranks everything, incl. mock fidelity):** every byte on screen is
real agent data — or an honest loading/empty/error state. Never mock, never fake,
never placeholder. Field names come from handler source, never invented.

---

## A. Auth & security

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| One-time QR pairing (scan → confirm) | ✅ | pairing exchange, TOFU cert fingerprint | `features/auth/{Welcome,Scan,Confirm}Screen.tsx`, `auth/pairing-machine.ts` |
| Fingerprint/biometric unlock (once per open) | ✅ | `expo-local-authentication`, device key | `auth/app-lock.ts`, `auth/security-prefs.ts`, `features/auth/LockScreen.tsx` |
| Session refresh (single-flight, one retry) | ✅ | `POST /api/mobile/refresh` | `api/client.ts` `refreshSession()` |
| Hardware device keys (no stub) | ✅ | device keychain | `auth/device-keys.ts` |

## B. Chat

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Send/receive messages | ✅ | `message_async` multipart, `SnapshotV1` log items | `state/chat-store.ts`, `api/chat.ts` |
| Live updates (socket + 2.5 s poll fallback) | ✅ | `state_push` socket, `/api/poll` | `api/socket.ts`, `ChatScreen.tsx` |
| Conversations list (pin/delete/new, human names) | ✅ | `history_get`, `chat_load`, `chat_remove` | `ConversationsScreen.tsx`, `state/conversations-store.ts` |
| Simple mode vs "trabajo del agente" (steps) + detail levels | ✅ | real tool/thinking log items | `ChatScreen.tsx` `PreferencesSheet`, `ui-preferences-store.ts` |
| Attachments send: file / photo / screenshot / voice | ✅ | hand-built multipart → `message_async` | `attachments/{AttachmentsMenu,attachmentsApi,pickAttachments}.tsx` |
| **Image preview in bubble + full-screen viewer** | ✅ | `downloadWorkDirFile /a0/usr/uploads/<f>` | `features/chat/media/{AttachmentImage,ImageViewer,MessageMedia}.tsx`, `ChatScreen.tsx` |
| **Voice-note player + transcript in bubble** | ✅ | real `expo-audio` playback + `_whisper_stt/transcribe` | `features/chat/media/VoiceNotePlayer.tsx`, `api/chat-media.ts` |
| **Human previews (no `{"thoughts":…}` / raw JSON)** | ✅ | `history_get` transcript (user JSON template + AI JSON envelope → unwrap `user_message`/`text`) | `api/history.ts`, `features/chat/historyPreviews.ts` (18/18 real transcripts, no raw JSON) |
| **Voice-note send flow (transcribe → send → answerable)** | ✅ | `transcribeAudio` + `message_async`; **no dead sends** — un-transcribed notes are held with real retry | `state/chat-store.ts`, `features/chat/media/MessageMedia.tsx` |

## C. Voice

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Mic dictation (record → Whisper → draft) | ✅ | `POST /api/plugins/_whisper_stt/transcribe` | `VoiceDictation.tsx`, `api/voice.ts`, `attachments/useVoiceRecorder.ts` |
| Voice-note recording (real PCM duration/levels) | ✅ | WAV via `useVoiceRecorder` (PCM buffer guard) | `attachments/VoiceNoteRecorder.tsx` |
| TTS playback (Kokoro) | 🟡 | `_kokoro_tts/synthesize` | `features/voice/VoiceScreen.tsx` |
| Honest model states ("Preparando el modelo de voz…") + retry | ✅ | `_whisper_stt/status` (`model.ready/loading`) warm-up + one 5xx retry | `api/chat-media.ts` `transcribeWavUri` |
| Mic-permission "Abrir ajustes" fallback | ✅ | `canAskAgain:false` → `Linking.openSettings()` | `useVoiceRecorder.ts`, `VoiceDictation.tsx`, `VoiceNoteRecorder.tsx`, `VoiceScreen.tsx` |
| **No dead voice sends** (transcript = the message the agent reads; un-transcribed notes held with real "Reintentar") | ✅ | `transcription_required` honest failure, retry re-transcribes then delivers | `state/chat-store.ts`, `MessageMedia.tsx`, `i18n/messages.ts` |
| Server: auto-detect language (was forced `en` → garbled ES) | ✅→🔑 | `_whisper_stt` config seed + migration | `agent-zero/plugins/_whisper_stt/` — **needs manari redeploy** |
| Server: model pre-warm at startup (was 502 on first use) | ✅→🔑 | `status` kicks `DeferredTask(runtime.preload)` | same — **needs manari redeploy** |
| Server: `transcribe_audio` agent tool (agent can now hear any attached audio) | ✅→🔑 | `runtime.transcribe` over real file bytes | `agent-zero/plugins/_whisper_stt/tools/transcribe_audio.py` — **needs manari redeploy** |

## D. Files

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Work-dir tree + breadcrumb + search | ✅ | `get_work_dir_files` | `FilesScreen.tsx`, `api/files.ts` |
| **Working-dir lockdown** (root = project folder / real `workdir_path`; never above; `isUnderRoot` guards on every op) | ✅ | `settings_get` `settings.workdir_path`, `helpers/projects.get_project_folder` | `FilesScreen.tsx`, `api/files.ts`, `state/files-store.ts` |
| Upload / download / rename / delete | ✅ | `upload_work_dir_files`, `download_work_dir_file`, … | `pickUploadFiles.ts`, `FileDetail.tsx`, `RenameDialog.tsx` |

## E. Knowledge & memory

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Knowledge base (subdirs, search, import) | ✅ | `_memory` `memory_dashboard` | `KnowledgeScreen.tsx`, `state/knowledge-store.ts` |
| Memory manager (search/create/update/delete/bulk) | ✅ | `_memory` actions | `MemoryScreen.tsx`, `MemoryRow.tsx`, `api/memory.ts` |

## F. Agenda & notifications

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Tasks CRUD + run now | ✅ | `_scheduler` tasks/notifications | `AgendaScreen.tsx`, `NewTaskForm.tsx`, `api/scheduler.ts` |
| Notifications view (fetch/mark-read/clear) | ✅ | `notifications_history/mark_read/clear`, `banners` | `NotificationsScreen.tsx`, `api/notifications.ts` |
| Banner placement (Notificaciones + Ajustes→Sistema, never Home) | ✅ | classifier | `features/notifications/banner-placement.ts` |
| Notification **settings** (per-type prefs) | ❌ | no surface yet (view only) | gap: `settings.nav.notifications` links to view |

## G. Channels (WhatsApp / Telegram / Email)

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| WhatsApp: QR, connect, bridge | 🟡 | plugin `get_config/save_config/toggle_plugin` | `integrations/WhatsappCard.tsx`, `api/integrations.ts` |
| Telegram: config + test | 🟡 | plugin config actions | `TelegramCard.tsx` |
| Email: config + test | 🟡 | plugin config actions | `EmailCard.tsx` |

## H. Settings & agent config

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Agent config: prompt + tool policy + model | 🟡 | `_agent_editor` (`load/prompts/save`), `_model_config` | `AgentConfigScreen.tsx`, `features/agent-config/*`, `api/agent-config.ts` |
| Models & keys | ✅ | `_model_config` presets | `ModelsScreen.tsx`, `api/model-config.ts` |
| Server status (host, cert SHA-256, version, banners) | ✅ | session + socket | `SettingsScreen.tsx` hero, `AgentScreen.tsx` |
| Backup (real ZIP stream) | 🟡 | `backup_create` | `api/backup.ts` `createBackup`, `ExportScreen.tsx` |
| Chat export | ✅ | `exportChat(ctxid)` → `chat_export` JSON saved to device | `api/backup.ts`, `ExportScreen.tsx` `ChatExportSection` |
| Interface (theme, chat width, detail, visibility) | ✅ | local prefs | `InterfaceScreen.tsx` |
| Language / locale switcher UI | ❌ | `useLocaleStore.setLocale` exists, **no screen calls it** | gap: add selector (e.g. InterfaceScreen) |

## I. Home & projects

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Inicio: hero, recent conversations (previews + tokens) | ✅ | `history_get` via conversations-store | `HomeScreen.tsx` |
| **Home action-banner slider** (50% hero → full-width, 5 s auto-rotate + swipe; real states on cards) | ✅ | `projects.list` count, `integrations.get_toggle_status` | `ActionBanner.tsx`, `useActionBannerState.ts`, `HomeScreen.tsx` (brand gradient rendered as solid brand fill — no gradient dep installed) |
| **"Usar voz" → recording sent directly to chat** (voice-note bubble + transcript; honest hold on failure) | ✅ | `chat-store.send` transcribe-then-send | `ChatScreen.tsx` `?voice=1`, `VoiceDictation.tsx` `toggle({sendAsVoiceNote})` |
| Quick tiles (voz, archivos, conocimiento, agenda) | ✅ | real routes | `HomeScreen.tsx` |
| Projects list + empty state | ✅ | `POST /api/projects {action:'list'}` | `ProjectsScreen.tsx`, `api/projects.ts` |
| **Project wizard** (create/edit/duplicate — real `BasicProjectData` fields) | ✅ | `create`/`update`/`load` | `NewProjectScreen.tsx`, `ProjectResultView.tsx`, `api/projects.ts` |
| **Project detail** (real chips, activate/deactivate, delete w/ confirm) | ✅ | `load` (`EditProjectData`, `git_status`), `activate`/`deactivate`/`delete` | `ProjectDetailScreen.tsx` |
| **Git import** (clone → real project) | ✅ | `clone {git_url, git_token}` (token transient) | `GitImportScreen.tsx` |
| Projects → Files rooted at project folder | ✅ | `useFilesRootStore.openProject` | `ProjectsScreen.tsx`, `state/files-store.ts` |

## J. Design & UX invariants (all screens)

| Invariant | Status | Notes |
|---|---|---|
| Nothing cut off / overlapping (incl. Android nav bar) | 🟡 | `flex:1` sweep done — re-verify on S10e at final pass |
| Sheets opaque (`cardDark #141418`), never see-through | ✅ | `theme/tokens.ts` + BRANDING.md synced |
| No non-human text (raw UUIDs, JSON, jargon, English leaks) | 🟡 | conversations + previews done; AgentConfig heading fixed; final sweep at device pass |
| ≥44 px touch targets | 🟡 | verify at final device pass |
| Spanish-first, Playfair · Geist · JetBrains Mono | ✅ | theme tokens |

## K. i18n

| Feature | Status | Notes |
|---|---|---|
| `i18n/messages.ts` (ES + EN twins, ~382 keys) | ✅ | `t()` routed for most copy |
| **Extraction of accumulated hardcoded strings** | ⏳ | ~150 Spanish literals in ~40 files (worst: `WhatsappCard` 18, `NewTaskForm` 9, `MemoryScreen` 8, `ChatScreen` 5+); extract to `messages.ts` ES+EN |

## L. Ship & ops

| Item | Status | Owner |
|---|---|---|
| Full `tsc` + `eslint` clean, design-parity sweep | ✅ | full tree `tsc` clean + `eslint` 0 errors + `jest` 29/29 (incl. test files); final on-device visual sweep pending |
| Device E2E: picture preview + voice note + previews (test chats deleted via `api_terminate_chat`) | ⏳ | me + you (phone attached) |
| Commit `app/` only — author `somaplanet`, no AI attribution | ✅ | `a17fa56` + `ee31b09` + `dd406e9` + `45ac4b8` pushed |
| **i18n extraction — every screen** (640 keys ES+EN merged, 0 hardcoded UI literals left in screens) | ✅ | full sweep audited per screen: JSX text, literal props, Alerts, key refs all clean |
| **Honest errors** — raw server/code detail removed from all UI (log-only), calm localized sentences | ✅ | `describeApiFailure` sweep + VoiceDictation/MessageMedia/memory-store |
| **Banner WhatsApp chip truth** — real `test_connection` pairing state, never the plugin toggle | ✅ | `useActionBannerState` |
| **Brand "Yachaq" only** — `Amauta`/`amauta` purged from code, assets, design, docs (component → `YachaqMark`) | ✅ | 0 hits tree-wide |
| **Settings UX mocks** (Instrucciones organizadas · Proveedores y claves · Dispositivos + "Desvincular") | ✅ | built into real screens: `PromptSection`/`PromptSectionCard` (section cards parsed from the real prompt, byte-identical reassembly), `ModelsScreen`/`models-parts` (search + filters + real key status), `DeviceScreen`/`device-parts` (human security cards, tech accordion, real "Desvincular" teardown) — all honest deviations documented in build reports |
| **Locale switcher** (Ajustes → Interfaz → Idioma: Español/English) | ✅ | `InterfaceScreen` + `useLocaleStore.setLocale`, persisted |
| **manari redeploy** — `_whisper_stt` (language `auto` fix, preload, `transcribe_audio` tool) + `_memory` (create fix) | ✅ | deployed via the agent's own code-exec channel (`api_message` → install into `/a0/plugins/`, hashes byte-verified vs source); in-place restart via signed RFC `restart_process` (no Docker restart dependency) |
| **Whisper config fix** — saved `language: "en,es,fr"` (invalid) no longer reaches Whisper | ✅ | `_resolve_language` validates against Whisper's real language table; multi-hints/unknown codes → honest auto-detect. Deployed + verified live (`resolve('en,es,fr') → None`) |
| **Whisper model sized for the container** — `large` OOMs the 4 GiB cgroup | ✅ | `model_size: small` (~466 MB, ~2 GB peak) — verified live: Spanish clip transcribed in 5–7 s. `medium`/`large` need ≥ 8 GB container |
| **Spoken-language hint** — app locale drives the decode language | ✅ | `whisperLanguageHint(locale)` in `api/voice.ts`; wired in `chat-media.ts` + `VoiceScreen.tsx` (forced `es` measurably beats auto-detect on short clips) |
| **One voice journey** (WhatsApp benchmark) | ✅ | composer mic = voice note (tap → record bar with slide-to-cancel → stop **auto-sends**, no second send); long-press = dictation to draft; ＋ "Nota de voz" auto-sends too ("Detener y enviar"); `VoiceRecordBar` in `VoiceDictation.tsx`; design: `design/yachaq-voice-journey.html` |
| **Unit test suite — app** (jest-expo, 29 tests) | ✅ | `api/voice.test.ts` (wire-contract parsers + language hint), `api/errors.test.ts` (§8 "no raw tech in UI" invariant + envelope extraction), `i18n/messages.test.ts` (ES/EN key parity, every referenced key resolves, brand sweep) — `npm test` |
| **Unit tests — `_whisper_stt`** (pytest, 9 tests) | ✅ | `plugins/_whisper_stt/tests/test_language_and_config.py` (language resolution incl. the `en,es,fr` regression + config normalization) — in agent-zero's `testpaths` |
| ~~Rotate exposed keys~~ | ➖ | **not needed** — user confirms they expire soon (2026-12-17) |
| **App lock is opt-in** — default OFF on both platforms; prompts only if the user turns it on | ✅ | `security-prefs.ts` (`stored === 'on'` gate), i18n hints ("Solo si lo activas…"); verified on iOS: cold launch reaches pairing with no prompt |
| **iOS build green** (Xcode 26 / Swift 6 concurrency) | ✅ | `patches/expo-modules-jsi+58.0.24.patch` (`UncheckedSendable` backport at `withEncodedValue`, upstream fix identical) + `postinstall: patch-package`; SDK bumps via `expo install --fix`; clean `pod-install` |
| **iOS simulator audit** (unpaired surfaces + route guards) | ✅ | welcome/scan/no-camera states honest; deep-link probes: `/home`+`/chat` guard correctly; **4 findings fixed**: Tema pill was a dead no-op (now wired to the theme engine), `CameraView` children warning (overlay → absolute sibling), `/lock` claimed a protected session on an unpaired device (now routes by real status), `(tabs)` sent `locked` → pairing instead of `/lock` |
| **iOS paired QA** (QR pairing, voice journey, files, export) | ⏳ | **needs a physical iPhone** — simulator has no camera and no Secure Enclave (hardware fact, not a bug); deploy via `expo run:ios --device` (free Apple ID signing) when the device is available |
| **Code documentation — complete (ISO-style)** | ✅ | `app/docs/code/` — 16 docs: index + architecture + 13 area docs; **complete per-file coverage matrix (184 files, 184 ✅)** in `00-index.md`; written for humans and agents; code is source of truth (doc/code mismatch = doc bug) |
| **Post-pairing landing = Inicio** (not the old chat window) | ✅ | 3 hard-coded routes sent the user to `/chat` the moment pairing succeeded — `app/pair/_layout.tsx`, `ConfirmScreen.tsx`, `LockScreen.tsx` → all now `/home`, matching the approved flow `1 · Onboarding (QR) → 2 · Inicio → 3 · Chat`. **Verified on device** by firing `yachaq://pair/welcome` while paired: lands on Inicio with the action slider |
| **Brand rename restored** (lost when the split wave was reverted) | ✅ | `d0cfd4f`'s rename was not part of the re-applied strings: the exported backup still defaulted to **«agent-zero-backup.zip»** (visible in Exportar) and ~25 comments cited «agent-zero». Now `yachaq-backup` + «agent server»/«Yachaq agent» comments — byte-identical to the approved tree where it exists |
| **Mocks corrected in code and in `design/*.html`** | ✅ | per user rule "correct it in mocks and in the code": out with «compañero», «enclave de hardware», «Prueba de posesión (PoP)», «Claves y tokens» in `yachaq-all-screens.html` + `_preview-light.html` → the approved plain wording from `messages.ts`; typo «rosto»→«rostro»; `yachaq-settings-ux.html` prompt text «compañero»→«asistente», «tokens»→«códigos» |
| **Screen edges respected app-wide** (no content under the system menu bar) | ✅ | `Screen` deliberately skipped the bottom edge (`edges=['top','left','right']`, zero scroll padding) → every pushed screen bled under the Android nav bar (seen on Configuración del agente). `Screen` now pads `insets.bottom` by default; the screens that own their clearance or sit above the tab bar (chat, bienvenida, Inicio, Chats, Archivos, Agente, Ajustes) declare `bottomInset={false}` — no double spacing |
| **Prompt cards read like prose** | ✅ | previews showed raw markdown (`**YACHAQ.AI**`) and an empty section said «Sección sin contenido» next to «3 palabras» (count included the heading). `previewLine()` strips inline markdown and picks the first visible line; empty sections show «Sección N de M» (`settings.agent.prompt.sectionPos`) |
| **One hardcoded string localized** | ✅ | `AgentConfigScreen`'s load-error headline was literal Spanish → `t('settings.agent.loadError')` with ES+EN |
| **Plain-language pass + banned word removed** | ✅ | `compañero/companion` out of all code and UI (political load in Ecuador) → *Asistente / Agente de IA*; jargon → plain: `ECDSA PoP`→*Conexión segura*, `prueba de posesión`→*Conexión segura y privada*, `Token`→*Código*, `enclave*`→*tu teléfono*. New jest guard blocks the banned word returning (caught a stray comment in `pairing-store.ts`). 30 tests green |
| **Welcome fits one screen** | ✅ | no scroll, responsive fit factor, safe-area footer clearance (`HeroText.scale`, `useSafeAreaInsets`) |
| **Release build with JS embedded** | ✅ | `expo run:android --variant release` writes `index.android.bundle` **inside** the APK — the phone runs the exact commit with no Wi-Fi fetch and no Metro/cache fallback. Debug builds load JS over the network (`__expo_url=http://…:808x`), which is why the phone kept showing stale code |
| **Full agent-feature mock set + ISO working doc** | ✅ | `design/index.html` = single source of truth, **27 sections** (01 Bienvenida → 27 Raíz de archivos) covering every agent setting with **real manari data** (presets `Default` = Chat·Utilidad·Visión·Embeddings, 1M ctx, real endpoints/keys masked). `docs/ISO_SRS_YACHAQ_AGENT_FEATURES.md` = the re-readable working doc (§3 coverage matrix · §5 real models · §7 implementation spec · Appendices A–D: full settings schema + API surface + plugin configs + live values). Every gap screen (17–27) mocked with loading/empty/error/populated states |
| **No invented data in mocks** | ✅ | every value traced to the agent (Appendix D live `api_files_get`, or the typed `src/api/*` contracts); unknown fields written `TODO(audit)`, never fabricated |
| **Mocks redesign — interaction + flows + brand pass** (2026-12-18) | ✅ | full design-system fix in `design/styles.css` (kill `nowrap/ellipsis` truncation on `.row .body .s`, `.stat .l`, `.mcard .m-field .v`; responsive `.phone`/`.viewport`; shrunken `.hero`); **real Yachaq logo** (`assets/yachaq-logo-{white,ink}.png`) on Inicio/Conversación/Modelos; **swipe-to-reveal actions** (`.swipe-row`/`.swipe-actions`) across Modelos · Chats · Archivos · Memoria (Editar/Archivar/Eliminar); **action sheets** (`.sheet`) for every destructive confirm using the app's real i18n (`¿Eliminar esta conversación?`, `¿Eliminar «{name}»?`, `Renombrar`); **full project-creation journey restored** (Lista → 3-pasos Identidad/Instrucciones/Archivos → Proyecto creado → detalle con acciones → Importar desde Git) and chat/file action flows. Conversation redesigned (tool cards wrap cleanly, message actions sheet) |
| **Live-agent + source-code re-audit → corrections + gap screens** (2026-12-19) | ✅ | rigorous audit against **live manari** (logged in as `admin`, pulled `model_switcher`/`settings_get`/`skills_list`/`installed_plugins`) + **agent-zero source** (`plugins/_a0_connector/api/v1/*`, `helpers/settings.py`, `plugins/_model_config`). **Corrections (were wrong → real):** providers `4/29` → **33 chat (13 con clave · 20 sin)** + 16 embedding; embedding full name → **`huggingface/sentence-transformers/all-MiniLM-L6-v2`**; invented `Anthropic`-as-configured fixed to real key state; model provider tag `OpenAI` → real `other`/`huggingface`; model cards now show real `api_base` + `ctx_history/ctx_input=70%`. **4 gap screens built (real data, no invention):** `28 Habilidades` (25 real skills · 7 integradas · 18 de plugins), `29 Plugins` (48 real · 47 activos · 1 desactivado Infection Check), `30 Controles de ejecución` (Pausar/Empujar/Compactar + cola de mensajes + real `ctx_length` 1M usage bar), `31 Herramientas remotas` (host A0 CLI · código/ordenador/archivos/navegador/árbol + Pasarela `rfc_*` real values). **Root-cause UI fix:** status-pill-beside-title squeezed titles into mid-word breaks (`Ordenad/or/conecta/do`, `Model Configuratio/n`) → pill moved to its own line / full-width title, `.seg button` nowrap, `.row .body .t` break-word — no truncation, no mid-word breaks anywhere. Live values corrected: profile `yachaq-ai`, knowledge `custom/fragments/solutions/main`, timezone `America/Guayaquil` |
| **Plain-language clarity audit (ES + EN) + real project colours** (2026-12-19) | ✅ | **Jargon → everyday words** across mock `design/index.html` and `src/i18n/messages.ts` (both `es` + `en`), raw config field names hidden (user sees only the clear label): «Pasarela del lanzador»→**Conexión con tu ordenador**, «Compactar chat»→**Resumir la conversación**, «Empujar al agente»→**Animar al agente**, «host A0 CLI»→**tu ordenador conectado**, `rfc_*`/`a0-connector.v1`/`websocket /ws`/`streaming`/`agent.yaml`/`API/WebUI`/`MCP`/`A2A`/`SSE`/`STDIO`/`localhost`/«Token» removed from user-visible text («Token de acceso»→**Código de acceso**, «Espacio de trabajo»→**Proyectos/Tus archivos**, «Preajustes» context kept, «Mensajes de utilidad»→**Mensajes del sistema**, «embeddings, reindexar»→**Fuentes y memoria**). Real identifiers preserved (model names `mimo-v2.6-pro`, `all-MiniLM-L6-v2`, skill/plugin names). **Project colours = reality:** picker now uses the app's real 6 `PROJECT_COLORS` (`#FF4D00 #22B46E #3B82F6 #A855F7 #D9534F #F59E0B`) as round `ColorSwatches` (32px dot, brand ring on select) replacing the wrong memory-area chip dots; **subtle project accent** (`.projbar`: 2px inset top edge + project-coloured name/dot) shown on the project's Chats and Files screens since all chats/files live inside a project. **Root cause fix:** a duplicate `.swatch` legend rule (10px) was overriding the picker → renamed picker to `.pswatch`. `messages.test.ts` 7/7 green, `tsc` + `eslint` clean |
| **RE-AUDIT loop → ZERO gaps (features·screens·API·design)** (2026-12-19) | ✅ | Full re-audit vs **live manari** (`capabilities`=35 features, `settings_get`, `model_switcher`, `skills_list`=25, `installed_plugins`=48) + source contracts + app `src/api`. **Loop until 0 gaps across 5 dimensions:** (1) **Screens** — 25/25 skills now shown, regrouped into a **practical catalog** (Documentos y oficina·6 / Navegación web·3 / Tu ordenador·8 / El agente·7 / Tareas·1) instead of the flat Integradas/Plugins split; **`chat_reset` gap closed** (was missing a screen action) → «Empezar la conversación de nuevo» added to the conversation action sheet (Fijar·Reiniciar·Archivar·Eliminar). (2) **Features** 35/35 mapped to screen+API. (3) **API** — all 27+ app endpoints are real agent endpoints via `session.serverUrl`. (4) **Design/data** — every value matches live: providers `33·13 con clave·20 sin`, plugins `48·47·1`, embedding `16·sin clave`, models, profile `yachaq-ai`, context `1M`, MCP/A2A off. **Data corrections (summary was imprecise):** timezone = **`auto`** (not `America/Guayaquil`), `agent_knowledge_subdir` = **`custom`** (not `custom/fragments/solutions/main`). (5) **Language** — i18n `token`→`código` for credentials (pairing/reuse/secrets/Telegram), `Máx. tokens`→`Máx. respuesta` (design↔code sync); honest `{count} tokens` metric kept. Banned words 0, jerga 0. jest 20/20, tsc, eslint green |

---

## Remaining work, in order

0. 🔶 **Mock approval → code (the locked workflow).** All screens are **mocked** in `design/index.html` with real agent data and tracked in `docs/ISO_SRS_YACHAQ_AGENT_FEATURES.md`. Current mock set = **32 sections** (01–27 + `s-editdoc` journey + 28 Habilidades · 29 Plugins · 30 Controles de ejecución · 31 Herramientas remotas). Next: user approves the mocks → code each screen from its mock (§7 impl spec) → `tsc` + `eslint` + `jest` green → commit. **No screen is coded before its mock is approved.** Gap screens to code first: 17 Knowledge, 18 Notificaciones, 19 Tareas, 20 Integraciones, 21 Exportar, 22 Seguridad, 23 MCP, 24 Voz, 25 Interfaz, 26 Perfiles, 27 Raíz de archivos, then the new 28–31 (Habilidades · Plugins · Controles de ejecución · Herramientas remotas).
1. ✅ **Code documentation** — complete: `app/docs/code/` (16 docs, 184/184 files tracked).
2. ⏳ **Split every file >650 lines** (hard rule) — ⚠️ **rolled back on user decision (2026-12-18)**: the 7 mechanical splits were reverted (`reset` to `7eb1124`) because they carried risk with no feature value and coincided with a bad build. **Only the functional changes were re-applied** on top (plain-language + banned word, welcome one-screen, routing fix). Splits preserved in `backup/pre-restore-2026-12-18`. **Re-open only if the user asks** — do not re-split unilaterally.
3. ⏳ **Optimization pass** (app + code) — after the split ("we will run this after we finish"). Includes restoring the pairing/token unit suites and pure-helper tests noted in the code docs.
4. ⏳ **iOS paired QA** — physical iPhone when available (QR pairing → voice journey → files → export).
5. ⏳ **Device E2E** (voice note transcript + answer, picture preview, projects → Files rooted, banner rotation, the 3 rebuilt settings screens + language switcher), then any fixes.
6. 🔑 **Generic connector packaging** (`_yachaq_connector` plugin + QR panel) — audit of stock-endpoint parity pending.
7. ❌ **Notification settings** surface (per-type prefs) — or consciously descope.
8. ❌ **Knowledge Base** decision: quick cleanup vs full "aprendizaje" redesign (user to pick).
9. ❌ **Document editor** Phase 1+2 (docx preview + edit-by-conversation) — user to confirm.

## G. Desktop + Web UI (nueva interfaz — audit 2026-12-19)

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Technology audit document (ISO 29148) | ✅ | code `agent-zero-main/` + live `manari.yachaq.ai` + user Mac | `ISO_SRS_YACHAQ_UI_AUDIT.md` v1.0 |
| Live UI verification (manari) | ✅ | extracted live login/app shell/components | doc §5.0 (branded Yachaq.ai, ES, 1 defect found) |
| Agent feature inventory (150+ actions) | ✅ | webui components + plugin surfaces | doc §5.1–5.4 |
| Machine-control chain (A0 CLI → WS → Mac) | ✅ | `_a0_connector` + `host-*` skills | doc §4.1–4.3 |
| R5 login + desktop↔web sync architecture | ✅ | `POST /login`, session cookie, shared WS | doc §5.6 |
| Deep-read 100% of Web UI code (canvas/surfaces + core + 41 plugins) | ✅ | `agent-zero-main/webui/` + `plugins/*/webui/` | doc §5.7–5.10 |
| Desktop mocks D1–D15 (collapsible modern panels + Canales + dock v5 + recorrido de la barra) | ✅ | design system `styles.css` + real screens §5.7–5.10 | `design/desktop.html` |
| Web UI mocks W1–W13 (same UI, browser framing + Canales/Memoria/Modelos/Habilidades/Tareas/Ajustes/⌘K/dock + recorrido) | ✅ | idem | `design/web.html` |
| **Bottom slide-up dock (Memoria · Modelos · Ajustes)** | ✅ | somaAgent01 `.dock` (grid-rows 0fr→1fr, 300 ms) merged into Yachaq `#FF4D00`; **full-width, pinned to the bottom of the whole agent window on every authenticated screen — never on login**; panel **rises as an overlay over the whole agent** (absolute dock, window height stays fixed) with a dim/blur scrim and subtle orange "smoke" drift so the user knows the bottom panel is active; click the scrim, the × or Esc closes; whole-bar click + handle; status vitals (Cerebro·Sinc·Memoria·CTX%·modelo); real panel content (Memoria 1.284/umbral 0.70 · Modelos 4 slots 1M · Ajustes 7 grupos) | `design/desktop.html` + `design/web.html` |
| **Visual memory — brain map + coloured area cards** | ✅ | dedicated Memoria screens (D6/W6) and every dock memory panel now show a CSS/SVG **brain-style graph**: a pulsing Yachaq core with `1.284 recuerdos` and four connected area nodes plus **coloured card list**. The four colours come from the agent's own dashboard (`plugins/_memory/webui/memory-dashboard-store.js` → `getAreaColor`): **main `#3b82f6`, fragments `#10b981`, solutions `#8b5cf6`, skills `#f59e0b`** — no invented colours or per-area counts. Card text is explicitly marked illustrative behavioural description (no invented personal data). Real stats kept: 1.284 total · umbral 0.70 · 4 áreas · contexto 1M | `design/desktop.html` + `design/web.html` |
| **Whole bottom-bar journey / storyboard** | ✅ | new interactive frame **D15/W13** walks the five real states of the same agent window: **1 reposo** (bar full-width at the bottom with real vitals) → **2 Memoria** (panel rises over the agent, scrim + subtle orange smoke, brain map) → **3 Modelos** (content swaps in place, 4 slots, 1M) → **4 Ajustes** (7 grupos · 27 secciones) → **5 cerrar** (handle, ×, scrim or Esc returns to reposo). Window height never changes; every panel is clickable, not a static picture | `design/desktop.html` + `design/web.html` |
| **Bar placed only where valid (audit pass)** | ✅ | bar lives on the **authenticated app shell only** (D2–D10, W2–W4) + behind the ⌘K palette (D11). **Removed from login (D1/W1)** — not authenticated, nothing to act on. Every logged-in screen shows **closed bar in-window + open-version below** | idem |
| Desktop app code (Expo + react-native-macos) | ⏳ | after mock approval | — |

*Update this file whenever a status changes. It commits with the app.*
