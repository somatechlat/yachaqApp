# Yachaq — Code Documentation Index (ISO-style)

**Standard:** every area of `src/` is documented in a numbered, self-contained
document in this directory. Docs are written for **two readers at once**: a
human engineer and an AI agent picking up the codebase cold. Where the two
needs conflict, the doc gives the human the *why* and the agent the *exact
symbol names and file paths*.

**Authority:** code is the source of truth. If a doc and the code disagree,
the code wins and the doc is a bug — fix it in the same change.

**Tracking:** the table at the end of this file is the complete per-file
coverage matrix. Status `✅` means the file's responsibility and key exports
are documented in its area doc — verified against each file's header comment
and export surface (mechanical extraction, 2026-12-17). `⏳` means pending.
This file updates with every documentation change.

## 1. Scope

Covers everything under `app/src/` (203 source files, ~35k lines) plus the
native modules under `app/modules/` and the SDK patch under `app/patches/`.
Out of scope: `node_modules`, build output, the Yachaq server side
(see `docs/agent-zero-feature-inventory.md` at the workspace root).

## 2. Reading order

1. `01-architecture.md` — cross-cutting rules, data flow, session lifecycle.
   Read this first; every other doc assumes it.
2. The area doc for the code you are touching (below).
3. The tracker `../yachaq-feature-tracker.md` for feature status and history.

## 3. Documents

| Doc | Area | Contents |
|---|---|---|
| `01-architecture.md` | cross-cutting | Rules (NEVER MOCK, honest errors, brand, i18n), data flow, session/pairing lifecycle, navigation guards |
| `api.md` | `src/api/` | Wire protocol to the Yachaq agent: message stream, files, voice, integrations, RFC, errors |
| `auth.md` | `src/auth/` + `src/features/auth/` + `src/state/pairing-*.ts` | Pairing, device keys, tokens, app lock, security prefs, pairing screens |
| `state.md` | `src/state/` | Zustand stores: session, chat, projects, UI preferences, theme, locale |
| `i18n.md` | `src/i18n/` | Message catalogue ES/EN, key conventions, brand sweep |
| `theme.md` | `src/theme/` | Tokens, ThemeProvider, theme engine |
| `ui.md` | `src/ui/` | Design-system components, icons, tab bar |
| `app-routes.md` | `src/app/` | Expo Router map, route guards, deep links |
| `features-chat.md` | `src/features/chat/`, `src/features/media/` | Chat screen, composer, voice journey UI, media |
| `features-voice.md` | `src/features/voice/` | Voice recording, dictation, record bar |
| `features-files.md` | `src/features/files/` | Files screen, previews |
| `features-settings.md` | `src/features/settings/` | Settings, interface, models, device, agent screens |
| `features-home-projects.md` | `src/features/home/`, `src/features/projects/` | Home banner, project wizard, chat list |
| `features-misc.md` | remaining `src/features/` | Notifications, agenda, memory, knowledge, integrations, export |
| `native-modules.md` | `app/modules/`, `app/patches/` | `yachaq-device-keys` (Secure Enclave), `expo-modules-jsi` Swift 6 patch |

## 4. Conventions used in the docs

- **§ numbers** are stable: reference them (e.g. "auth.md §4.2") in reviews.
- **Every doc** has: 1 Scope · 2 Module inventory · Flows · Contracts ·
  Invariants · Tests · Known gaps (a doc may add a dedicated numbered section
  for a signature flow, e.g. `features-chat.md` §3 "The one voice journey").
- Symbol names are exact (`ensureAppUnlocked`, not "the unlock helper").
- "Known gaps" lists real, current defects or pending work only — never
  aspirational text. The tracker holds feature-level status.

## 5. Coverage matrix (complete tracking)

Generated from the tree; updated by hand as each file is documented.

| File | Lines | Doc | Status |
|---|---|---|---|
| `src/api/agent-config.ts` | 620 | api.md | ✅ |
| `src/api/agent.ts` | 114 | api.md | ✅ |
| `src/api/backup.ts` | 366 | api.md | ✅ |
| `src/api/banners.ts` | 124 | api.md | ✅ |
| `src/api/chat-media.ts` | 342 | api.md | ✅ |
| `src/api/chat.ts` | 321 | api.md | ✅ |
| `src/api/client.ts` | 272 | api.md | ✅ |
| `src/api/device-info.ts` | 32 | api.md | ✅ |
| `src/api/errors.ts` | 83 | api.md | ✅ |
| `src/api/files.ts` | 263 | api.md | ✅ |\n| `src/api/files-core.ts` | 370 | api.md | ✅ |\n| `src/api/files-transport.ts` | 370 | api.md | ✅ |
| `src/api/history.ts` | 231 | api.md | ✅ |
| `src/api/index.ts` | 4 | api.md | ✅ |
| `src/api/integrations.ts` | 330 | api.md | ✅ |\n| `src/api/integrations-channels.ts` | 395 | api.md | ✅ |\n| `src/api/integrations-parse.ts` | 43 | api.md | ✅ |
| `src/api/knowledge.ts` | 484 | api.md | ✅ |
| `src/api/memory.ts` | 367 | api.md | ✅ |
| `src/api/model-config.ts` | 300 | api.md | ✅ |
| `src/api/notifications.ts` | 122 | api.md | ✅ |
| `src/api/projects.ts` | 425 | api.md | ✅ |
| `src/api/scheduler.ts` | 390 | api.md | ✅ |
| `src/api/socket.ts` | 149 | api.md | ✅ |
| `src/api/types.ts` | 210 | api.md | ✅ |
| `src/api/voice.ts` | 239 | api.md | ✅ |
| `src/auth/app-lock.ts` | 89 | auth.md | ✅ |
| `src/auth/der.ts` | 82 | auth.md | ✅ |
| `src/auth/device-keys.ts` | 172 | auth.md | ✅ |
| `src/auth/encoding.ts` | 104 | auth.md | ✅ |
| `src/auth/hash.ts` | 22 | auth.md | ✅ |
| `src/auth/index.ts` | 7 | auth.md | ✅ |
| `src/auth/key-binding.ts` | 38 | auth.md | ✅ |
| `src/auth/pairing-machine.ts` | 209 | auth.md | ✅ |
| `src/auth/pop.ts` | 78 | auth.md | ✅ |
| `src/auth/secure-storage.ts` | 67 | auth.md | ✅ |
| `src/auth/secure-storage.web.ts` | 60 | auth.md | ✅ |
| `src/auth/security-prefs.ts` | 48 | auth.md | ✅ |
| `src/auth/token-store.ts` | 117 | auth.md | ✅ |
| `src/auth/trust.ts` | 121 | auth.md | ✅ |
| `src/auth/web-device-keys.ts` | 128 | auth.md | ✅ |
| `src/state/agent-config-store.ts` | 242 | state.md | ✅ |
| `src/state/chat-store.ts` | 462 | state.md | ✅ |
| `src/state/connection-store.ts` | 35 | state.md | ✅ |
| `src/state/conversations-store.ts` | 320 | state.md | ✅ |
| `src/state/files-store.ts` | 31 | state.md | ✅ |
| `src/state/knowledge-store.ts` | 334 | state.md | ✅ |
| `src/state/memory-store.ts` | 345 | state.md | ✅ |
| `src/state/models-store.ts` | 121 | state.md | ✅ |
| `src/state/pairing-store.ts` | 262 | state.md | ✅ |
| `src/state/scheduler-store.ts` | 125 | state.md | ✅ |
| `src/state/session-store.ts` | 110 | state.md | ✅ |
| `src/state/theme-store.ts` | 35 | state.md | ✅ |
| `src/state/ui-preferences-store.ts` | 132 | state.md | ✅ |
| `src/i18n/index.ts` | 38 | i18n.md | ✅ |
| `src/i18n/messages.ts` | 102 | i18n.md | ✅ |
| `src/i18n/catalog/shell.ts` | 283 | i18n.md | ✅ |
| `src/i18n/catalog/auth.ts` | 317 | i18n.md | ✅ |
| `src/i18n/catalog/chat.ts` | 291 | i18n.md | ✅ |
| `src/i18n/catalog/agent.ts` | 408 | i18n.md | ✅ |
| `src/i18n/catalog/settings.ts` | 519 | i18n.md | ✅ |
| `src/i18n/catalog/projects.ts` | 232 | i18n.md | ✅ |
| `src/i18n/catalog/integrations.ts` | 220 | i18n.md | ✅ |
| `src/theme/fonts.ts` | 96 | theme.md | ✅ |
| `src/theme/index.ts` | 5 | theme.md | ✅ |
| `src/theme/palette.ts` | 146 | theme.md | ✅ |
| `src/theme/ThemeProvider.tsx` | 82 | theme.md | ✅ |
| `src/theme/tokens.ts` | 150 | theme.md | ✅ |
| `src/theme/typography.ts` | 162 | theme.md | ✅ |
| `src/ui/AppBar.tsx` | 95 | ui.md | ✅ |
| `src/ui/Button.tsx` | 100 | ui.md | ✅ |
| `src/ui/Card.tsx` | 37 | ui.md | ✅ |
| `src/ui/CardBrand.tsx` | 90 | ui.md | ✅ |
| `src/ui/CardBrandContext.ts` | 15 | ui.md | ✅ |
| `src/ui/Controls.tsx` | 177 | ui.md | ✅ |
| `src/ui/EmptyState.tsx` | 169 | ui.md | ✅ |
| `src/ui/Eyebrow.tsx` | 50 | ui.md | ✅ |
| `src/ui/FeatureCard.tsx` | 41 | ui.md | ✅ |
| `src/ui/Field.tsx` | 45 | ui.md | ✅ |
| `src/ui/HeroBlock.tsx` | 35 | ui.md | ✅ |
| `src/ui/HeroText.tsx` | 34 | ui.md | ✅ |
| `src/ui/Icon.tsx` | 101 | ui.md | ✅ |
| `src/ui/IconTile.tsx` | 43 | ui.md | ✅ |
| `src/ui/IndentBlock.tsx` | 35 | ui.md | ✅ |
| `src/ui/index.ts` | 23 | ui.md | ✅ |
| `src/ui/ListRow.tsx` | 74 | ui.md | ✅ |
| `src/ui/Markdown.tsx` | 314 | ui.md | ✅ |
| `src/ui/NavHeader.tsx` | 48 | ui.md | ✅ |
| `src/ui/Pill.tsx` | 51 | ui.md | ✅ |
| `src/ui/Screen.tsx` | 59 | ui.md | ✅ |
| `src/ui/Settings.tsx` | 224 | ui.md | ✅ |
| `src/ui/Text.tsx` | 184 | ui.md | ✅ |
| `src/ui/YachaqMark.tsx` | 51 | ui.md | ✅ |
| `src/ui/YachaqTabBar.tsx` | 76 | ui.md | ✅ |
| `src/features/agent-config/ModelSection.tsx` | 172 | features-settings.md | ✅ |
| `src/features/agent-config/parts.tsx` | 80 | features-settings.md | ✅ |
| `src/features/agent-config/prompt-sections.ts` | 130 | features-settings.md | ✅ |
| `src/features/agent-config/PromptSection.tsx` | 419 | features-settings.md | ✅ |
| `src/features/agent-config/PromptSectionCard.tsx` | 185 | features-settings.md | ✅ |
| `src/features/agent-config/ToolPolicySection.tsx` | 420 | features-settings.md | ✅ |
| `src/features/auth/ConfirmScreen.tsx` | 246 | auth.md | ✅ |
| `src/features/auth/LockScreen.tsx` | 90 | auth.md | ✅ |
| `src/features/auth/ScanScreen.tsx` | 167 | auth.md | ✅ |
| `src/features/auth/WelcomeScreen.tsx` | 154 | auth.md | ✅ |
| `src/features/chat/attachments/AttachmentPreview.tsx` | 141 | features-chat.md | ✅ |
| `src/features/chat/attachments/attachmentsApi.ts` | 296 | features-chat.md | ✅ |
| `src/features/chat/attachments/AttachmentsMenu.tsx` | 220 | features-chat.md | ✅ |
| `src/features/chat/attachments/index.ts` | 41 | features-chat.md | ✅ |
| `src/features/chat/attachments/pickAttachments.ts` | 97 | features-chat.md | ✅ |
| `src/features/chat/attachments/types.ts` | 47 | features-chat.md | ✅ |
| `src/features/chat/attachments/useVoiceRecorder.ts` | 281 | features-chat.md | ✅ |
| `src/features/chat/attachments/VoiceNoteRecorder.tsx` | 153 | features-chat.md | ✅ |
| `src/features/chat/ChatScreen.tsx` | 458 | features-chat.md | ✅ |
| `src/features/chat/chat-bubbles.tsx` | 331 | features-chat.md | ✅ |
| `src/features/chat/chat-sheets.tsx` | 219 | features-chat.md | ✅ |
| `src/features/chat/chat-blocks.ts` | 99 | features-chat.md | ✅ |
| `src/features/chat/ConversationsScreen.tsx` | 626 | features-chat.md | ✅ |
| `src/features/chat/historyPreviews.ts` | 48 | features-chat.md | ✅ |
| `src/features/chat/media/AttachmentImage.tsx` | 113 | features-chat.md | ✅ |
| `src/features/chat/media/ImageViewer.tsx` | 120 | features-chat.md | ✅ |
| `src/features/chat/media/index.ts` | 22 | features-chat.md | ✅ |
| `src/features/chat/media/media-model.ts` | 90 | features-chat.md | ✅ |
| `src/features/chat/media/MessageMedia.tsx` | 308 | features-chat.md | ✅ |
| `src/features/chat/media/useCachedAttachment.ts` | 75 | features-chat.md | ✅ |
| `src/features/chat/media/VoiceNotePlayer.tsx` | 216 | features-chat.md | ✅ |
| `src/features/chat/VoiceDictation.tsx` | 381 | features-chat.md | ✅ |
| `src/features/export/ExportScreen.tsx` | 561 | features-misc.md | ✅ |
| `src/features/files/FileDetail.tsx` | 129 | features-files.md | ✅ |
| `src/features/files/FilesScreen.tsx` | 588 | features-files.md | ✅ |
| `src/features/files/files-parts.tsx` | 430 | features-files.md | ✅ |
| `src/features/files/files-model.ts` | 84 | features-files.md | ✅ |
| `src/features/files/format.ts` | 90 | features-files.md | ✅ |
| `src/features/files/pickUploadFiles.ts` | 33 | features-files.md | ✅ |
| `src/features/files/RenameDialog.tsx` | 95 | features-files.md | ✅ |
| `src/features/home/ActionBanner.tsx` | 500 | features-home-projects.md | ✅ |
| `src/features/home/HomeScreen.tsx` | 394 | features-home-projects.md | ✅ |
| `src/features/home/useActionBannerState.ts` | 72 | features-home-projects.md | ✅ |
| `src/features/integrations/ChannelsScreen.tsx` | 172 | features-misc.md | ✅ |
| `src/features/integrations/EmailCard.tsx` | 382 | features-misc.md | ✅ |
| `src/features/integrations/parts.tsx` | 219 | features-misc.md | ✅ |
| `src/features/integrations/TelegramCard.tsx` | 323 | features-misc.md | ✅ |
| `src/features/integrations/WhatsappCard.tsx` | 468 | features-misc.md | ✅ |
| `src/features/knowledge/KnowledgeScreen.tsx` | 467 | features-misc.md | ✅ |
| `src/features/knowledge/pick-import-files.ts` | 35 | features-misc.md | ✅ |
| `src/features/memory/MemoryRow.tsx` | 242 | features-misc.md | ✅ |
| `src/features/memory/MemoryScreen.tsx` | 499 | features-misc.md | ✅ |
| `src/features/notifications/banner-placement.ts` | 24 | features-misc.md | ✅ |
| `src/features/notifications/NotificationsScreen.tsx` | 283 | features-misc.md | ✅ |\n| `src/features/notifications/notifications-parts.tsx` | 385 | features-misc.md | ✅ |
| `src/features/notifications/store.ts` | 50 | features-misc.md | ✅ |
| `src/features/projects/GitImportScreen.tsx` | 162 | features-home-projects.md | ✅ |
| `src/features/projects/NewProjectScreen.tsx` | 566 | features-home-projects.md | ✅ |
| `src/features/projects/project-atoms.tsx` | 521 | features-home-projects.md | ✅ |
| `src/features/projects/ProjectDetailScreen.tsx` | 254 | features-home-projects.md | ✅ |
| `src/features/projects/ProjectResultView.tsx` | 177 | features-home-projects.md | ✅ |
| `src/features/projects/ProjectsScreen.tsx` | 259 | features-home-projects.md | ✅ |
| `src/features/scheduler/AgendaScreen.tsx` | 320 | features-misc.md | ✅ |
| `src/features/scheduler/NewTaskForm.tsx` | 218 | features-misc.md | ✅ |
| `src/features/scheduler/schedule-text.ts` | 165 | features-misc.md | ✅ |
| `src/features/scheduler/TaskRow.tsx` | 163 | features-misc.md | ✅ |
| `src/features/settings/AgentConfigScreen.tsx` | 111 | features-settings.md | ✅ |
| `src/features/settings/AgentScreen.tsx` | 244 | features-settings.md | ✅ |
| `src/features/settings/device-parts.tsx` | 432 | features-settings.md | ✅ |
| `src/features/settings/device-scopes.ts` | 79 | features-settings.md | ✅ |
| `src/features/settings/device-support.ts` | 65 | features-settings.md | ✅ |
| `src/features/settings/DeviceScreen.tsx` | 440 | features-settings.md | ✅ |
| `src/features/settings/InterfaceScreen.tsx` | 335 | features-settings.md | ✅ |
| `src/features/settings/models-parts.tsx` | 457 | features-settings.md | ✅ |\n| `src/features/settings/models-cards.tsx` | 250 | features-settings.md | ✅ |\n| `src/features/settings/models-shared.tsx` | 164 | features-settings.md | ✅ |
| `src/features/settings/ModelsScreen.tsx` | 77 | features-settings.md | ✅ |
| `src/features/settings/SettingsScreen.tsx` | 350 | features-settings.md | ✅ |
| `src/features/voice/audio.ts` | 84 | features-voice.md | ✅ |
| `src/features/voice/VoiceScreen.tsx` | 401 | features-voice.md | ✅ |
| `src/app/_layout.tsx` | 78 | app-routes.md | ✅ |
| `src/app/(tabs)/_layout.tsx` | 47 | app-routes.md | ✅ |
| `src/app/(tabs)/agent.tsx` | 1 | app-routes.md | ✅ |
| `src/app/(tabs)/chats.tsx` | 1 | app-routes.md | ✅ |
| `src/app/(tabs)/files.tsx` | 1 | app-routes.md | ✅ |
| `src/app/(tabs)/home.tsx` | 1 | app-routes.md | ✅ |
| `src/app/(tabs)/settings.tsx` | 1 | app-routes.md | ✅ |
| `src/app/agenda.tsx` | 1 | app-routes.md | ✅ |
| `src/app/chat.tsx` | 1 | app-routes.md | ✅ |
| `src/app/device.tsx` | 1 | app-routes.md | ✅ |
| `src/app/export.tsx` | 1 | app-routes.md | ✅ |
| `src/app/index.tsx` | 21 | app-routes.md | ✅ |
| `src/app/integrations.tsx` | 1 | app-routes.md | ✅ |
| `src/app/knowledge.tsx` | 1 | app-routes.md | ✅ |
| `src/app/lock.tsx` | 1 | app-routes.md | ✅ |
| `src/app/memory.tsx` | 1 | app-routes.md | ✅ |
| `src/app/notifications.tsx` | 1 | app-routes.md | ✅ |
| `src/app/pair/_layout.tsx` | 27 | app-routes.md | ✅ |
| `src/app/pair/confirm.tsx` | 1 | app-routes.md | ✅ |
| `src/app/pair/scan.tsx` | 1 | app-routes.md | ✅ |
| `src/app/pair/welcome.tsx` | 1 | app-routes.md | ✅ |
| `src/app/projects.tsx` | 1 | app-routes.md | ✅ |
| `src/app/projects/[name].tsx` | 1 | app-routes.md | ✅ |
| `src/app/projects/import.tsx` | 1 | app-routes.md | ✅ |
| `src/app/projects/new.tsx` | 1 | app-routes.md | ✅ |
| `src/app/settings/agent.tsx` | 1 | app-routes.md | ✅ |
| `src/app/settings/interface.tsx` | 1 | app-routes.md | ✅ |
| `src/app/settings/models.tsx` | 1 | app-routes.md | ✅ |
| `src/app/voice.tsx` | 1 | app-routes.md | ✅ |
