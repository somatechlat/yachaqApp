# Yachaq — Web Agent → App Parity Plan

**Goal:** bring the self-hosted Yachaq agent (web) capability into the Yachaq mobile
app with **feature parity**, presented mobile-first. Parity = the same *real*
capability, not a pixel-port of desktop power panels.

**Ground rules (outrank mock fidelity):**
1. **Never mock / no fake data.** Every value is live from the agent's real handler
   (contracts read from `agent-zero/**/api/*.py`). No invented fields, counts, names.
   Otherwise an honest loading / error / empty state.
2. **Design source = `design/yachaq-all-screens.html`** (approved mock). **Runtime = real data.**
3. **Simple-mode default + progressive disclosure** (Gemini/ChatGPT/Claude-like):
   clean Q→A is default; agent steps / tool args / message formats are **opt-in**.
4. **Mobile curation over porting:** keep the web's important controls; hide desktop-scale ones.

## Parity tiers
- **Tier 1 — Everyday loop (full parity, phone-primary).**
- **Tier 2 — Agent configuration (curated parity).**
- **Tier 3 — Advanced / desktop-first (deferred on request).**

## Parity map

| Area | Web feature | App plan | Tier | Status |
|---|---|---|---|---|
| Chat | chat, composer, attachments, work/steps | live chat + **simple-mode default**, opt-in work detail | 1 | done + tuning |
| Conversations | chat tree, pin, rename, delete | Conversations list (real `poll`) | 1 | done |
| Voice | Whisper mic + Kokoro read-aloud (**turn-based**) | mic in composer → text + turn-based voice screen | 1 | building |
| Files | file browser (tree, upload, download, edit, rename, delete) | real **tree + upload + download** (+ rename/delete) | 1 | building |
| Memory | memory panel (browse/search/delete/edit/add) | **Memory** in Agente | 1 | building |
| Knowledge | knowledge base (import, reindex, collections) | Knowledge (`_memory`) | 1 | done |
| Projects | projects (name, color, instructions, LLM, skills, MCP, file-structure) | list + **simple wizard** (name, color, purpose) | 1 | building |
| Notifications | notification center | Notifications + **banner inbox** | 1 | done + moving banners |
| Agent profile | prompt/master-prompt, tool policy, skills, model preset | Settings ▸ **prompt + tool policy + model** (curated) | 2 | building |
| Models / LLM | model config, providers, API keys, presets | Models (`_model_config`) | 2 | done |
| Scheduler | scheduled tasks (cron, run, create) | Agenda (`_scheduler`) | 2 | done |
| Backup/Export | backup/restore, export, chat export | Export (real ZIP) + chat export; **restore deferred** | 2 | done |
| Tool policy | per-tool allow/block catalog | coarse **strict/scoped/open** now; per-tool later | 2 | partial |
| MCP | MCP server/client config | **deferred** | 3 | paused |
| Skills | skills editor/policy | **deferred** | 3 | paused |
| Browser | Playwright browser panel/canvas | **deferred** | 3 | paused |
| Subagents | subagent list/config | **deferred** | 3 | paused |
| A2A | agent-to-agent links | **deferred** | 3 | paused |
| Auth/Pairing | QR pairing, mobile auth, biometric | QR + fingerprint | 1 | done |
| Incognito chat | *(removed from agent; seen months ago)* | **not applicable** | — | dropped |

## Method — how each feature reaches parity
1. Real contracts from handler source; never invent fields.
2. Design parity to the approved gallery; runtime is real data.
3. Simple-mode default; advanced tucked into Settings.
4. Mobile curation (keep prompt/tool-policy/model; hide MCP/skills/browser).
5. Parallel builders (strict file ownership) + coordinator integration
   (`tsc --noEmit`, `eslint`, gradle install to the device).

## Roadmap
- **Phase A — everyday loop:** Files tree+upload, Memory, Projects wizard, Voice mic +
  voice screen, Home→banner inbox, simple-mode chat.
- **Phase B — agent config:** Agente screen (useful items + Memory button) ▸ Settings
  agent config (prompt + tool policy + model).
- **Phase C — fit & finish:** layout audit (fix "Conversaciones recientes" cut),
  chat-settings = web subset, polish.
- **Phase D — advanced (on request):** MCP, skills, browser, subagents, A2A, restore.

## Open items
- Incognito: **dropped** (removed from agent — nothing to port).
- Voice is **turn-based**, not OpenAI-Realtime (confirmed in agent source: batch
  `transcribe` + batch `synthesize`, no WebRTC/streaming). Voice screen is built honestly
  as a turn-based conversation.
