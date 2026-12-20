# Software Requirements Specification (SRS) — Technology Audit

## Yachaq — Auditoría de Tecnología del Agente: Web UI · Escritorio · Control de la máquina del usuario

**Documento base para la NUEVA interfaz de escritorio de Yachaq, que también será la versión web del nuevo agente.**
Se audita la tecnología real (código Agent Zero + agente vivo en `manari.yachaq.ai` + máquina del usuario) para
que todos los paneles de la nueva UI sean **realmente útiles** — cada panel mapea a una función real del agente.
Este documento se completa y se aprueba **antes** de crear cualquier mock.

> **Workflow rule (normative):** AUDITAR → DOCUMENTAR (este archivo) → aprobar → MOCK + SYNC (datos reales) →
> aprobar → **ENTONCES** código. Ningún panel se diseña sin una función real que lo respalde.

---

## Document Control

| Field | Value |
|---|---|
| Document ID | ISO-SRS-YACH-UI-AUDIT |
| Title | Agent Technology Audit: Web UI · Desktop · User-Machine Control |
| Companion to | `ISO_SRS_YACHAQ_APP.md` (master SRS) · `ISO_SRS_YACHAQ_AGENT_FEATURES.md` |
| Status | **Audit Complete — awaiting user approval before mocks** |
| Version | 1.0 |
| Last updated | 2026-12-19 |
| Author | somaplanet |
| Format | ISO/IEC/IEEE 29148 (SRS) + ISO/IEC/IEEE 42010 (Architecture) |
| Agent runtime | `https://manari.yachaq.ai` — Agent Zero v2.16, commit `2b0b3a416d80` |
| Code audited | `/Users/macbookpro201916i964gb1tb/Downloads/agent-zero-main/` |
| User machine | macOS (Intel Mac), OpenCode v2.4.4, Chrome + Safari, Docker, A0 CLI pendiente |
| Target | **Una sola UI nueva: Escritorio (macOS/Windows/Linux) + Web — mismo código, layout por plataforma** |

---

## 1. Objeto y alcance

1.1 **Objeto.** Auditar toda la tecnología del agente actual — pantallas de su Web UI, funciones de escritorio,
y capacidades de control de la máquina del usuario — para construir la nueva interfaz Yachaq (escritorio + web)
sobre **funciones reales**, sin inventar nada.

1.2 **Requisito de producto (del usuario).**
- **R1.** Una interfaz UI completamente nueva para **escritorio**, que será **la misma** que use la **versión web** del nuevo agente.
- **R2.** Todos los paneles deben ser **colapsables** (modernos: cards modernas, comportamiento UI/UX moderno, tecnología de vanguardia).
- **R3.** Todos los paneles deben ser **realmente útiles** — derivados de lo que el agente puede hacer de verdad.
- **R4.** La UI debe exponer cómo darle al agente **control de mi máquina** (Mac con OpenCode) basándose en esta tecnología.
- **R5.** La versión de escritorio incluye **inicio de sesión (usuario + contraseña)** para conectar y **sincronizar con el agente web real** (`manari.yachaq.ai`): todas las acciones, chats y ajustes se sincronizan escritorio ↔ web — un solo agente, una sola cuenta, una sola fuente de verdad.

1.3 **Fuentes auditadas.**
- **F1.** Código Agent Zero (`agent-zero-main/`): plugins, skills, herramientas, Web UI.
- **F2.** Agente vivo `manari.yachaq.ai`: API `capabilities`, `settings_get`, `model_switcher`, `skills_list`, `installed_plugins`.
- **F3.** Máquina del usuario (macOS): software instalado disponible para la cadena de control.

---

## 2. Datos vivos del agente (manari.yachaq.ai — 2026-12-19)

### 2.1 Capacidades operativas — 35 features (protocolo `a0-connector.v1`)

| Grupo | Features |
|---|---|
| Chats | `chat_create` · `chats_list` · `chat_get` · `chat_reset` · `chat_delete` · `compact_chat` |
| Control de ejecución | `pause` · `nudge` · `message_queue` · `composer_controls` · `log_tail` |
| Mensajes | `message_send` |
| Proyectos/archivos | `projects` · `text_editor_remote` · `remote_file_tree` · `launcher_gateway_file_write` |
| **Control de máquina** | **`code_execution_remote` · `input_remote` · `computer_use_remote` · `browser_host_remote` · `connector_browser_op` · `launcher_gateway`** |
| Configuración | `settings_get` · `settings_set` · `agent_editor` · `agent_profile_set` · `agents_list` |
| Habilidades/plugins | `skills_list` · `skills_activate` · `skills_delete` · `installed_plugins` |
| Modelos/seguridad | `model_presets` · `model_switcher` · `token_status` |
| Navegador | `browser_runtime_config` |

Transportes: HTTP + WebSocket (`/ws`), streaming. Adjuntos: máx. 20 archivos, 50 MB.

### 2.2 Skills — 25 reales (7 Built-in · 18 Built-in plugin)

- **Escritorio/máquina:** `host-computer-use` · `host-computer-use-macos` · `host-computer-use-windows` · `host-computer-use-linux` · `host-code-execution` · `host-file-editing` · `linux-desktop` · `setup-a0-cli`
- **Navegador:** `browser-automation` · `browser-form-workflows` · `browser-extension-control`
- **Oficina:** `writer-documents` · `calc-spreadsheets` · `impress-presentations` · `markdown-documents` · `office-artifacts` · `document-query`
- **El agente:** `a0-create-agent` · `a0-development` · `a0-create-plugin` · `a0-manage-plugin` · `build-skill` · `commands-create-slash-command` · `orchestrator`
- **Tareas:** `scheduled-tasks`

### 2.3 Plugins — 48 instalados (47 activos · 1 inactivo: `_infection_check`)

Incl. `_desktop` · `_browser` · `_code_execution` · `_plugin_installer` · `_office` · `_a0_connector` · `_memory` · `_agent_editor` · `_skills` · `_model_config` · `_telegram_integration` · `_whatsapp_integration` · `_email_integration` · `_kokoro_tts` · `_orchestrator` · `_goal` · `_time_travel` · `_chat_branching`.

### 2.4 Modelos (preset `Default`)

- Chat: `other/mimo-v2.6-pro` — contexto **1M**, visión, `token-plan-sgp.xiaomimimo.com/v1`
- Utilidad: `other/mimo-v2.6-pro-ultraspeed` — 1M
- Embeddings: `huggingface/sentence-transformers/all-MiniLM-L6-v2` (16 dimensiones)

### 2.5 Configuración relevante (`settings_get`)

`agent_profile=yachaq-ai` · `agent_knowledge_subdir=custom` · `timezone=auto` · `time_format=12h` · `chat_inherit_project=true` · `workdir_path=/a0/usr/workdir` · `mcp_server_enabled=false` · `a2a_server_enabled=false` · `rfc_url=localhost:55080` · `remote_tree_max_depth=5`.

### 2.6 ⭐ Estructura real de la Web UI actual (de `ui_control_visibility` / `ui_preferences`)

La Web UI del agente tiene estas **superficies** (con visibilidad configurable por móvil/escritorio):

| Superficie | Qué es | móvil | desktop |
|---|---|---|---|
| `canvas:browser` | Navegador integrado (vivo) | ✅ | ✅ |
| `canvas:desktop` | **Escritorio Linux virtual (Xpra/Xfce)** | ✅ | ✅ |
| `canvas:editor` | Editor de documentos | ✅ | ✅ |
| `canvas:files` | Explorador de archivos | ✅ | ✅ |
| `projectSelector` | Selector de proyectos | ✅ | ✅ |
| `connectionStatus` | Estado de conexión | ✅ | ✅ |
| `contextWindowUsage` | Uso de la ventana de contexto | ✅ | ✅ |
| `rightCanvasRail` | Riel lateral derecho (paneles) | ✅ | ✅ |
| `time` | Reloj | ❌ | ✅ |

Preferencias reales del usuario: sidebar `darkMode=true`, `detailMode=collapsed`, `chatWidth=55%`; fileBrowser `view=list`, `treeRoot=/a0`, `pathBar=buttons`.

---

## 3. Funciones de escritorio del agente — plugin `_desktop`

**⚠️ Frontera fundamental:** el "escritorio" de este plugin es un **Linux desktop virtual (Xpra/Xfce) dentro del contenedor del agente** — NO la máquina del usuario (`linux-desktop/SKILL.md`: "not the user's host computer").

| Aspecto | Realidad técnica |
|---|---|
| Sesión | Xpra/Xfce X11 persistente (`desktop_session.py`, puerto base 14500) |
| Control | `desktopctl.sh`: `screenshot` · `click` · `type` · `key` · `drag` · `focus` · `windows` · `launch writer\|calc\|impress\|terminal` · `calc-set-cell` · `save` (vía `xdotool`) |
| Apps | LibreOffice Writer/Calc/Impress · Thunar · Terminal · XFCE Settings |
| UI | Panel "Desktop" en el riel derecho (visor Xpra HTML5 en iframe) |
| API | `DesktopSession`: `status` · `open_document` · `save` · `sync` · `shutdown` — rutas `/desktop` con auth de sesión |
| Uso real | El agente trabaja visualmente en documentos/oficina dentro de su propio entorno |

**Traducción para el usuario:** "Un ordenador Linux completo dentro del agente, donde puede abrir documentos, usar hojas de cálculo y trabajar con ventanas — todo visible para ti."

---

## 4. ⭐ Control de TU máquina (Mac) — la tecnología que pediste

### 4.1 La cadena completa

```
Tu Mac (OpenCode, apps, archivos) ──A0 CLI──▶ WebSocket /ws ──▶ Agente (manari)
     ▲                                                    │
     └────────── computer_use / exec / files / browser ◀──┘
```

1. El agente corre en Docker (manari). El plugin `_a0_connector` expone el protocolo `a0-connector.v1`.
2. En tu Mac se instala **A0 CLI**: `curl -LsSf https://cli.agent-zero.ai/install.sh | sh` → `a0`.
3. `a0` conecta **hacia el agente** (WebSocket `/ws`, auth de sesión) y anuncia sus capacidades (`connector_hello`).
4. Tú concedes permisos por interruptores en el CLI (ver 4.3).
5. El agente puede entonces operar tu máquina **dentro de esos permisos**.

### 4.2 Qué puede hacer el agente en tu Mac (herramientas reales)

| Herramienta | En tu Mac hace | Límites |
|---|---|---|
| `computer_use_remote` | **Pantalla real**: capturas, ventanas, árbol de accesibilidad, clics, tecleo, scroll (`start_session`…`stop_session`) | Requiere permisos macOS · timeout 180 s |
| `code_execution_remote` | **Terminal/Python/Node** en tu Mac, sesiones interactivas (`input_remote`) | Interruptor F4 · Read&Write para mutar |
| `text_editor_remote` | **Archivos**: leer/escribir/parchear cualquier ruta expuesta | ≤256 KiB escritura · interruptor F3 |
| `browser` (modo host) | **Tu navegador real** (Chrome/Edge/Opera/Safari): navegar, rellenar formularios, **escribir y publicar comentarios**, subir archivos, JS | `chrome://inspect` + Allow · cookies visibles para el agente |
| Proveedor `host` en Files | Tus carpetas en el explorador del agente (list/read/write/mkdir/rename/remove) | Transferencias autenticadas, ≤100 MB |
| `launcher_gateway` | Gateway "A0 Launcher" como puente alternativo con scopes granulares | Un único gateway global; duplicados fallan cerrados |

### 4.3 Permisos e interruptores (control del usuario, revocable)

| Interruptor | Controla | En macOS exige |
|---|---|---|
| **F3** (CLI) | Lectura/escritura de archivos + ejecución que modifica | — |
| **F4** (CLI) | Ejecución remota de código (`code_execution_remote`, `input_remote`) | — |
| **`/computer-use on`** | Control de pantalla | **Grabación de pantalla** (capturas) + **Accesibilidad y Monitorización de entrada** (input) |
| **`/browser host on`** | Tu navegador | `chrome://inspect/#remote-debugging` + Allow (primera acción) |
| **`/permissions`** | Alcance por perfil (Tools/MCP/Skills) | — |
| **Launcher scopes** | `files` · `file_write` · `code_execution` · `browser` · `computer_use` | Dependencia: `file_write`⊇`files`, `code_execution`⊇`file_write` |

**Señales de control:** `COMPUTER_USE_REARM_REQUIRED` / `COMPUTER_USE_APPROVAL_REQUIRED` → el agente se detiene y pide que actives/apruebes. Parar/pausar siempre está disponible. Frontera dura: el `linux-desktop` del contenedor **nunca** alcanza tu Mac.

### 4.4 Navegación web y comentarios en sitios (incluido lo que pediste)

El tool `browser` (modos contenedor y host) soporta el flujo completo de **comentar/publicar en webs**:
`open` → `content` (con referencias `[button 6]`) → `click` / `type` (incl. `contenteditable`) → `submit` / `type_submit` → verificación (`state`, `screenshot` + visión).
Skills: `browser-form-workflows` ("fill and submit web forms: uploads, selects, validation and contenteditable fields") · `browser-automation` · `browser-extension-control` (extensiones Chrome Manifest V3).

### 4.5 Gestión de software

- **Plugins del agente:** `_plugin_installer` — instalar/actualizar plugins (ZIP, Git, Plugin Hub) en `usr/plugins/`.
- **Runtime del agente:** APT en el contenedor (`_desktop/hooks.py`), Playwright/Chromium (`_browser/hooks.py`).
- **Tu máquina:** el agente puede instalar/actualizar software vía `code_execution_remote` (shell en tu Mac) **cuando tú lo pidas y con F4 activo**. El único instalador automático es el A0 CLI.

### 4.6 Estado actual de TU máquina (auditado 2026-12-19)

| Componente | Estado |
|---|---|
| A0 CLI | ❌ **No instalado** (primer paso de la cadena de control) |
| Docker | ✅ Disponible |
| Chrome / Safari | ✅ Instalados (candidatos a "Bring Your Own Browser") |
| OpenCode | ✅ v2.4.4 (activo en esta máquina) |

---

## 5. Inventario de la Web UI actual (Agent Zero)

### 5.0 ✅ Verificación de la interfaz VIVA (manari.yachaq.ai — auditada 2026-12-19)

La interfaz real que ve el usuario fue extraída del servidor y verificada 1:1:

| Aspecto | Realidad viva |
|---|---|
| **Marca** | Ya personalizada: título `Yachaq.ai`, logo real `/public/yq-mark-white.png`, favicon SVG |
| **Idioma** | **Español completo**: login "Acceso — Yachaq.ai" (Nombre de usuario / Contraseña / Ingresar), bienvenida "¡Hola! Soy Yachaq.ai", "Acciones rápidas", "Archivos", "Complementos", "Configuración", "Proyectos", "Visitar el sitio web de Yachaq.ai", canvas "Abrir como ventana / Personalizar el canvas / Cerrar el canvas" |
| **Arquitectura** | Alpine.js — shell con 8 componentes: `left-sidebar` (con `header-icons`, `chats-list`, `sidebar-bottom`) · `welcome-screen` · `chat-top` · `chat-bar` · `chat/progress` · `right-canvas` · `dragDropOverlay` · `notification-toast-stack` |
| **CSS/JS** | Pila moderna: `chat-redesign.js?v=20261210` (rediseño reciente) · `surfaces.css` · `right-canvas.css` · Ace editor · flatpickr · Bootstrap bundle |
| **⚠️ Defecto observado** | El componente vivo `chat-top` muestra el texto placeholder «Componente o modal de ejemplo» — debe reemplazarse (en el código fuente este componente tiene reloj, estado de conexión, campana y selector de proyecto) |
| **Login** | `POST /login` (formulario usuario/contraseña) → cookie de sesión — **la misma autenticación usará el escritorio (R5)** |

**Conclusión:** la interfaz viva YA es Yachaq (marca + español) sobre la arquitectura Agent Zero. La nueva UI (escritorio + web) toma esta base y la reconstruye con paneles colapsables modernos y lenguaje claro.

**Arquitectura (F1):** app **Alpine.js** servida por Flask (`webui/`). Componentes HTML (`webui/components/`) cargados como fragmentos; los plugins inyectan UI en "extension slots" (`plugins/*/extensions/webui/<slot>/`); endpoints `/api/<name>` ↔ `api/<name>.py`; WebSocket `/ws`. Modales dinámicos (`openModal`).

### 5.1 Pantallas principales

| Pantalla | Qué muestra / acciones | API |
|---|---|---|
| **Login / Safe mode / Splash** | Login usuario+contraseña; safe mode sin caché | `/login` |
| **Sidebar izquierdo** | Logo · Dashboard · Plugins · Settings · Menú (Proyectos, Files, Remote Control, Tasks, New/Load/Save/Clear Chat, Logout, Restart A0) · **Árbol de chats** (renombrar, fijar, cerrar, carpetas por proyecto, drag&drop) · **Tasks** (estados, detalle, borrar) · **Preferencias** (dark mode, ancho de chat, detalle, voz, mensajes de utilidad, tool calls verbosas) | `chat_*` · `logout` · `restart` |
| **Welcome / Dashboard** | Saludo, composer, banners (descartables), **Quick Actions** (Projects, Memory, Tasks, Files, Settings, Plugins), recursos del sistema, gate de configuración de modelos | `/api/banners` |
| **Chat** | Historial con 14 tipos de mensaje; grupos de proceso colapsables con métricas; acciones por mensaje (Copiar, Hablar, Detalle, Copiar código, **Branch chat**); KaTeX, markdown sanitizado; navegación (top/prev/next/bottom) | `message_async` · WS `/ws` |
| **Composer** | Adjuntos (archivos+carpetas, drag&drop, cola de mensajes con Send all) · menú ＋ (Adjuntar, MCP Servers, Clear Chat⚠, History, Context, Skills, Goal mode) · Expandir (pantalla completa con Undo/Redo) · Enviar/Parar · **Pausar/Reanudar · Animar (nudge)** · micrófono (Whisper) · slash-commands · **model switcher + perfil de agente** · anillo de contexto · **goal strip** | `message_queue_*` · `pause` · `nudge` |
| **Canvas derecho ("Universal Canvas")** | Riel de superficies (drag), tabs, **desacoplar a ventana flotante**, redimensionar. Superficies núcleo: **Files · Browser · Desktop · Editor** | — |

### 5.2 Modales principales

| Modal | Contenido esencial |
|---|---|
| **Settings** | Con **búsqueda**: Agent Config · Models · Voice · Workdir (con preview de estructura) · Locale · **Interface (matriz de visibilidad de controles × móvil/desktop)** · File Browser (orden, vista, carpetas remotas, límites) · Skills (lista/importar/escanear) · External Services (API Keys, LiteLLM, Secrets, Auth, External API, **Remote Control: túnel Cloudflare/Tailscale + QR móvil**) · MCP/A2A (servidores externos, scanner de seguridad, A0 MCP Server, A2A) · Developer (RFC, test harness WebSocket) · Self Update · **Backup & Restore** (crear/restaurar con política de conflictos) |
| **Plugins** | Tabs Custom/Builtin/Browse (**Plugin Hub** con instalador Git/ZIP), Config por plugin (alcance por proyecto/perfil), Execute, Info, enable/disable, **Plugin Scanner + Validator** (seguridad, "Open in Chat") |
| **Projects** | Crear (nombre, repo Git, token) · activar/eliminar · edición: color, estado Git, instrucciones + AGENTS.md, skills del proyecto, MCP por proyecto, estructura de archivos, secrets |
| **File Browser** | Navegación (ruta, árbol, breadcrumb), crear/subir, selección masiva, descargar/ZIP, extraer, renombrar, abrir en Editor/Office/Desktop, conexiones remotas |
| **Scheduler/Tasks** | Crear/editar tareas (Ad-hoc / horarios / cron), prompts, adjuntos, token, Run/Reset/Delete, detalle de ejecuciones |
| **Memory Dashboard** | Áreas (Main/Fragments/Solutions/Skills), búsqueda, umbral, tabla con contadores, detalle con editar/borrar |
| **Time Travel** | Snapshots del workspace, diff de archivos, **Travel/Revert** (viajar en el tiempo del proyecto) |
| **Notifications** | Campana con badge, historial, marcar leídas, toasts |
| **History / Context** | Visores JSON (ACE) del historial y de la ventana de contexto |
| **Migrate Agents** | Importar desde OpenClaw, Hermes, **OpenCode**, Claude Code, Codex (chats, proyectos, memorias, instrucciones, skills) |

### 5.3 Superficies de plugins (UI que aportan)

| Plugin | Superficie |
|---|---|
| `_desktop` | **Escritorio Linux vivo** (Xpra en iframe) + menú Nuevo (Writer/Calc/Impresentación) + guardar/renombrar |
| `_browser` | **Navegador con tabs**, Annotate, ajustes (LLM preset, extensiones Chrome) |
| `_editor` | Editor de archivos (tabs, preview/source, Save/Save As) |
| `_office` | Documentos (tarjetas de crear/editar/exportar odt/ods/odp/docx/xlsx/pptx en el chat) |
| `_memory` · `_time_travel` · `_context_window` | Dashboard de memoria · Time Travel · anillo de contexto con desglose de tokens/precio |
| `_goal` · `_model_config` · `_agent_editor` | Goal strip · model switcher + editor de presets/LLaves · **Agent Editor** (perfiles, capacidades por herramienta) |
| `_commands` · `_skills` · `_sidebar_folders` | Slash commands (editor .txt/.py) · picker de skills · carpetas en sidebar |
| `_telegram` · `_whatsapp` · `_email` · `_oauth` · `_kokoro_tts` · `_whisper_stt` | Integraciones de canales + voz (TTS/STT) |
| `_plugin_installer/scan/validator` | **Gestión de software del agente** (Plugin Hub, Git, ZIP, escáner de seguridad) |
| `_orchestrator` · `_a0_acp` | Sesiones de agentes de código (conectar/desconectar) · ACP para editores |

### 5.4 Resumen de acciones (para la nueva UI)

Más de **150 acciones** identificadas, agrupadas: chats (10) · mensajes (8) · composer (20+) · archivos (15+) · proyectos (12) · ajustes (60+) · plugins (20+) · tareas (10) · canvas (20+). Las marcadas ⚠ (borrar, logout, restart, clear chat) exigen confirmación.

### 5.5 Implicaciones para la nueva UI Yachaq (escritorio + web)

1. **La estructura actual ya es "paneles"**: sidebar + chat + canvas con superficies (Files/Browser/Desktop/Editor) — la nueva UI adopta esta arquitectura pero con **paneles colapsables modernos** y lenguaje claro.
2. **Superficies candidatas a panel colapsable**: Chat · Tu pantalla (Desktop del agente) · Navegador · Archivos · Editor · Permisos/Actividad · Tareas · Memoria.
3. **Lo que se simplifica para usuarios no técnicos**: los 60+ ajustes se consolidan (mock 33 "Ajustes claros"), lo avanzado aparte.
4. **Lo que se conserva 1:1**: datos reales, acciones confirmadas, canal de notificaciones, cola de mensajes, pausar/animar/resumir.

### 5.6 ⭐ Autenticación y sincronización escritorio ↔ web (R5)

La app de escritorio se autentica contra **el mismo servidor del agente** que la web:

```
┌─────────────┐   usuario+contraseña   ┌──────────────────────────┐
│  Escritorio │ ──── POST /login ────▶ │  Agente (manari)         │
│  (Mac/Win/  │ ◀── cookie de sesión ──│  chats · ajustes ·       │
│   Linux)    │                        │  proyectos · memoria     │
└─────────────┘                        └────────────▲─────────────┘
┌─────────────┐   usuario+contraseña                │
│  Web/Móvil  │ ──── POST /login ───────────────────┘
└─────────────┘
```

| Principio | Implementación real |
|---|---|
| **Una sola cuenta** | Mismo login (`auth_login`/`auth_password` del agente) en escritorio y web |
| **Sincronización total** | Chats, proyectos, ajustes, memoria, tareas viven **en el servidor** — cada cliente los lee/escribe vía la misma API (`_a0_connector` v1, auth de sesión + CSRF) |
| **Acciones en vivo** | Pausar/animar/enviar desde el escritorio aparecen al instante en la web (WebSocket `/ws` compartido) |
| **Escritorio = cliente premium** | Mismo protocolo `a0-connector.v1` del A0 CLI/Launcher: `settings_get/set`, `model_switcher`, `skills_*`, `chat_*` |
| **Seguridad** | Sesión + CSRF; credenciales nunca en texto plano en el cliente; `token_status` para rotación de códigos de acceso |

---

## 6. Principio de diseño: cada panel = una función real

Regla normativa para la nueva UI: **ningún panel decorativo**. Cada panel colapsable de la UI nueva mapea a una
capability real de §2.1 / §4.2. Maqueta del mapeo (a confirmar con §5 y con los mocks):

| Panel propuesto | Función real | Herramienta/capability |
|---|---|---|
| Conversación | Chat + cola + pausar/animar/resumir | `message_send` · `pause` · `nudge` · `compact_chat` |
| Tu pantalla | Ver/controlar tu Mac | `computer_use_remote` |
| Terminal de tu Mac | Ejecutar comandos | `code_execution_remote` · `input_remote` |
| Tus archivos (Mac) | Explorar/editar tus archivos | `text_editor_remote` · `remote_file_tree` · provider `host` |
| Navegador (tu navegador) | Navegar, formularios, comentarios | `browser` host · `connector_browser_op` |
| Escritorio del agente | Linux virtual con Office | `_desktop` (Xpra/Xfce) |
| Documentos y oficina | Crear/editar docs | skills oficina · `canvas:editor` |
| Permisos y actividad | Interruptores F3/F4/computer-use + registro | `launcher_gateway_control` · `/permissions` |
| Habilidades · Plugins | Catálogo real (25 · 48) | `skills_*` · `installed_plugins` |
| Modelos y ajustes | Presets y configuración | `model_switcher` · `settings_*` |

---

## 7. Riesgos y consideraciones (para la UI nueva)

1. **Alto poder = alto riesgo.** Control de pantalla, terminal y archivos de la máquina del usuario exige confirmaciones just-in-time, registro de actividad y deshacer (diseño P0 ya propuesto en mocks 32–36).
2. **Privacidad del navegador host:** el modo "Bring Your Own Browser" da al agente acceso a cookies/datos del navegador — debe mostrarse con claridad extrema antes de activar.
3. **Permisos macOS** (Grabación de pantalla, Accesibilidad) deben explicarse en lenguaje claro en el momento de activar `/computer-use`.
4. **Frontera contenedor/máquina** debe ser visible para el usuario: qué es "dentro del agente" vs "en tu Mac".
5. **Autorización**: sesión + CSRF; scopes revocables; señal de parada siempre disponible.

---

## 8. Próximo paso (bloqueado hasta aprobación de este documento)

1. ✅ Auditoría tecnología — **COMPLETADO** (§1–§7, incl. verificación de la interfaz viva §5.0 y sync R5 §4.7)
2. ⏸️ **Aprobación del usuario de este documento**
3. ⏸️ Mocks de la nueva UI (escritorio + web) — paneles colapsables modernos, 1:1 con funciones de §6
4. ⏸️ **Aprobación de los mocks**
5. ⏸️ Código (móvil primero, después escritorio/web)

---

*Fuente única de verdad para el diseño de la nueva UI. Los datos son del agente real; nada inventado.*

---

## 5.7 ⭐ Inventario REAL de pantallas (leído del código + vivo — 2026-12-19)

Ground-truth extraído de cada `webui/` (componentes + `plugins/*/webui/{main,config}.html`) y del vivo. **Toda pantalla y su control real:**

### Quick Actions de la pantalla de bienvenida (features top del propio producto)
Projects · **Memory** · Tasks · Files · Settings · Plugins · Visit Website. (Confirma que Memoria/Modelos/Tareas/Plugins son destinos de primer nivel — NO deben faltar en la nueva UI.)

### Superficies del canvas universal (núcleo)
**Files · Browser · Desktop · Editor** (+ Office/Documents).

### Pantallas de plugins (controles reales por pantalla)
| Pantalla | Controles reales |
|---|---|
| **Memory Dashboard** | Memory Directory · filtro Área (All/Main/Fragments/Solutions/Skills) · Limit · **Threshold slider** · Search/Init/Clear · stats (Total/Filtered/Knowledge/Conversation) · paginación · tabla (Metadata/Preview/Knowledge/Conversation) · selección masiva (Copy/Export/Delete) · por memoria (Copy/Delete) |
| **Model Presets** | Preset · Add/Delete · Preset name · **Main Model · Vision sidecar · Utility Model · Embedding Model** · API Keys · Restore bundled presets · Save |
| **Agent Editor** | Create/Duplicate/Reset · Easy/Advanced · color · avatar · Agent name · Model preset · Instructions · **Capabilities (tools/MCPs/skills On/Off)** · Identity · Profile ID · Prompt files |
| **Browser** | tabs · New Browser · Back/Forward/Reload · **Annotate (Comment · Add · Clear · Send annotations)** · Browser settings (LLM Preset · Chrome Extensions: Create with A0, install URL, Scan) · dirección/viewport |
| **Editor** | Save/Save As/Download/Rename/Close/Close All · New Markdown · Undo/Redo · Bold/Italic/List/Table · Edit document · Search · Preview toggle |
| **Desktop** | Save · Rename · Close File · **Restart Desktop** |
| **Office** | Open · Writer · Calc · Impress |
| **Commands** | Create Command · Browse Scope Folder · editable + built-in commands · Create Slash Command |
| **Plugin Installer** | Browse / Git / ZIP · Plugin Hub · detalles · Install/Update/Uninstall |
| **Plugin Scan / Validator** | Security Checks · prompt · Run Scan/Validate · Open in Chat |
| **Time Travel** | snapshots · diff · Travel/Revert |
| **Migrate Agents** | importar desde OpenClaw/Hermes/OpenCode/Claude Code/Codex |
| **Notifications** | bell · history · mark read · Clear All |

### Estructura REAL de Ajustes (7 tabs · 27 secciones — de `settings-store.js`)
1. **Agent Settings** — Agent Config · Models · Voice · Workdir · Locale · Interface · Plugins
2. **File Browser** — Appearance · Remote folders · File size limits · Archives
3. **Skills** — List · Import · Scan
4. **External Services** — API Keys · LiteLLM · Secrets · Authentication · External API · Remote Control · Plugins
5. **MCP/A2A** — External MCP Servers · A0 MCP Server · A0 A2A Server
6. **Developer** — Development
7. **Check for updates** — Self Update · Backup & Restore

> **Conclusión normativa:** la nueva UI debe exponer TODOS estos destinos (Memoria, Modelos/Agentes, Habilidades/Plugins, Tareas, Comandos, Navegador, Tu máquina, Archivos/Documentos, Notificaciones, Time Travel, Ajustes con sus 7 tabs). Nada se omite.

---

## 5.8 ⭐ Canvas universal y superficies — inventario REAL de controles (código, 2026-12-19)

Superficies núcleo (`CORE_SURFACES`): **Files · Browser · Desktop · Editor**. Office/Documentos abre sobre Desktop; Time Travel es solo modal. Registradas vía slots `surfaces_register` + `right_canvas_register_surfaces`.

### Chrome del canvas (riel derecho)
Riel "Universal Canvas" (grip arrastrable ↑↓, posición persistida) · botón por superficie · **Personalizar el canvas** (→ Ajustes › Interface) · **pestañas** (con cerrar) · barra: **"Abrir como ventana"** (desacoplar) y **"Cerrar el canvas"** · estado vacío "Canvas". Modos: **acoplado (canvas) vs flotante (modal)**; drag de header, resize de bordes/esquina (mín 320×300; Office/Desktop 720×520), **Focus mode** ("Focus mode"/"Restore size"), switcher entre superficies, "parked". Responsive: <1200px overlay, ≤768px fuerza modal.

### Controles por superficie
| Superficie | Controles reales (labels) |
|---|---|
| **Files** | Go back/forward · Navigate up · path bar con sugerencias · Create new (New file/folder) · Toggle file tree · File Browser Settings · selección (Clear/Download ZIP/Delete) · columnas Name/Size/Modified · fila: More actions (Edit, Open in Desktop/Browser, Download ZIP, Extract, Rename, Download, Delete) · Upload Files · Close Browser · picker modes · estados vacío/error |
| **Browser** | pestañas de sesión · **New Browser** · Back/Forward/Reload · **Annotate** (Comment, Add, Clear, Send annotations, Record) · Browser settings (LLM Preset · **Chrome Extensions**: Create with A0, Install URL, Scan with A0) · dirección · iframe interactivo · clipboard host↔browser · ⌘. anota, Esc cancela |
| **Desktop** | Save · File actions (Rename, Close File) · stage XPRA (Linux) · estado "Desktop is shut down" + **Restart Desktop** · menú **New** (Open/Writer/Spreadsheet/Presentation) · resize/paste bridge |
| **Editor** | pestañas · Open file · **New Markdown** · Toggle file tree · Preview/Source · Undo/Redo · Bold/Italic/List/Numbered/Table · Edit document/Apply/Cancel · Search (prev/next) · Save · Save As · File actions (Download, Rename, Close File, Close All) · confirmación de cierre con cambios · Ace + KaTeX |
| **Office** | Open · Writer · Calc · Impress · menú New (Open/Writer/Spreadsheet/Presentation) |
| **Time Travel** (modal) | Workspace · Snapshot · Refresh · Filter files · timeline (Present changes + commits) · More · **Travel / Revert** · Open containing folder · Copy path · diff unificado · preview dialog |

**Endpoints clave:** Files `get_work_dir_files/download/rename/delete/extract/upload/file_browser_*` · Browser `/plugins/_browser/{status,extensions}` + WS `browser_viewer_*` · Desktop `/plugins/_desktop/desktop_session` + `/plugins/_office/office_session` + WS `office_*` · Editor `/plugins/_editor/editor_session` + WS `editor_save` · Time Travel `/plugins/_time_travel/history_*`.

---

## 5.9 ⭐ Núcleo (sidebar · chat · composer · modales) — inventario REAL de controles (código, 2026-12-19)

### Sidebar
Header: toggle · Dashboard · **Plugins** · **Settings** · Más ▾ (Navigation: Dashboard, Projects, Files, Remote Control, Space Agent↗, Tasks, Settings; Chat Actions: New/Load/Save/Clear Chat⚠; Logout⚠; **Restart A0**⚠). **Chats** (New Chat, árbol con color de proyecto y "running", Close chat⚠, More: Pin/Rename). **Tasks** (estados idle/running/disabled/error, info, clear chat⚠, delete⚠). **Preferencias** (Dark mode · **Width** MIN/40·WIDE/55·2X/80·FULL · **Detail** NO/LIST/STEP/ALL · Speech · Show utility messages · Show verbose tool calls · Version).

### Chat top
Reloj · **estado de conexión** (HEALTHY/DEGRADED/HANDSHAKE/DISCONNECTED) · **campana** + badge · **selector de proyecto** (No project/Edit/Deactivate/Switch).

### Welcome
Hero "¡Hola! Soy Yachaq.ai" · composer · **banners** (CTA, Dismiss, Show dismissed) · **Quick Actions: Projects · Memory · Tasks · Files · Settings · Plugins · Visit Website** · System Resources (Refresh/Dismiss) · gate de modelos (Cloud/AI account/Local).

### Composer
Cola de mensajes (Send all/Clear all/Send now/Remove) · adjuntos (archivos+carpetas, drag&drop) · **＋** (Attach files/folder, MCP Servers, Clear Chat⚠, History, Context) · Expand (Undo/Redo/Done) · **Send/Stop** (estados: send/queue/send-all/stop) · **Pause/Resume · Nudge · Stop Speech** · micrófono · slash-commands (/ y @, Create command) · **model switcher** (presets + Edit Presets + agent profile) · **anillo de contexto** (%/tokens/price) · **goal strip** (edit/pause/delete).

### Mensajes
14 tipos · grupos de proceso colapsables con métricas (Start/Steps/Warnings/Duration) + "Show more" · acciones: **View details · Speak · Copy · Copy code/table** · branch chat · navegación (top/prev/next/bottom) · detalle NO/LIST/STEP/ALL.

### Modales (controles reales)
| Modal | Controles |
|---|---|
| **Settings** | búsqueda + nav colapsable + Save/Cancel · **7 tabs / 27 secciones** (ver §5.7) · campos reales por sección (Workdir+Preview, Interface matriz móvil/desktop, Remote Control+QR, MCP servers+scan, Backup/Restore, Skills list/import/scan…) |
| **Plugins** | tabs Custom/Builtin · search/Refresh · Open/Config/Execute/Info/More · plugin settings (scope Global/Project/Profile, Enabled, configs) |
| **Projects** | Create (Folder/Title/Description/Color/Git/Token) · Activate/Deactivate/Edit/Delete⚠ · edit tabs (Basic, Instructions, File structure+Preview, Model preset, MCP, Secrets, Advanced) |
| **Tasks** | filtros Type/State · New Task · editor (Name, Type Scheduled/Ad-hoc/Planned, Project, cron/times, todos, System/User Prompt, Attachments, Generate token) · Run/Edit/Delete⚠ · detalle |
| **File Browser** | back/forward/up · path+breadcrumb+sugerencias · Create new · Toggle tree · Settings · selección (Clear/Download/Delete) · columnas Name/Size/Date · fila More (Edit, Open in surface, Download ZIP, Extract, Rename) · Upload · picker modes · rename modal |
| **Notifications** | Clear All · mark read · Show/Hide Details · toasts (Dismiss) |
| **History / Context** | visores ACE (JSON) |
| **Process Step Detail** | Copy All/Content · Raw JSON toggle |
| **Migrate Agents** | wizard: Choose app (OpenClaw/Hermes/OpenCode/Claude Code/Codex) · Prepare export · Select (drag&drop) · Review (checkboxes, exclusions, consent) · Import |

**Confirmaciones:** inline two-click (`$confirmClick`, 2s → "Confirm") salvo borrados con `showConfirmDialog`.

---

## 5.10 ⭐ Pantallas de plugins — inventario REAL (código, 2026-12-19) — cierre 100%

| Plugin | Pantalla(s) y controles reales |
|---|---|
| **_memory** | **Memory Dashboard**: filtro Directorio · Área (All/Main/Fragments/Solutions/Skills) · Limit · **Threshold slider** · Search/Init/Clear · stats · paginación · tabla (Metadata/Preview) · selección masiva (Copy/Export/Delete) · detalle (All/Content/Edit/Delete, tags, metadata) · config: Project Isolation, auto-recall/auto-memorize toggles + sliders |
| **_model_config** | **Model Presets**: Preset/Add/Delete · **Main · Vision sidecar · Utility · Embedding** · API Keys · Restore bundled presets · model-field (Provider, Model search, API key, Vision, Context, Advanced) · **model switcher** en composer · **API Keys** modal |
| **_agent_editor** | **Agent Editor**: Manage (Create/Duplicate/Reset/toggle/Edit/Delete) · Editor Easy/Advanced · avatar/color · nombre · Model preset · Instructions · **Capabilities (tools/MCPs/skills On/Default/Off)** · Identity/Prompt files/Review · Save & test |
| **_commands** | **Slash Commands**: Project scope · Refresh · Browse · Create Command · cards (Edit/Duplicate/Delete) · built-in overrides · editor (name, desc, args, type .txt/.py, script context, body) |
| **_skills** | **Skills**: search/Refresh · Loaded skills · All skills (pin checkbox, visibility eye, Open) |
| **_goal** | goal strip (status, objective, elapsed, Edit/Pause/Delete) + `/goal` |
| **_context_window** | anillo % (popover: tokens, breakdown, price) + toggle Interface |
| **_time_travel** | Workspace · Snapshot · Refresh · Filter · timeline (Present + commits) · More · **Travel/Revert** · Open folder · Copy path · diff · preview |
| **_browser** | pestañas · New Browser · Back/Forward/Reload · **Annotate (Comment/Add/Clear/Send)** · settings (LLM preset, **Chrome Extensions**: Create with A0/Install URL/Scan) · dirección · config: Browser location (Docker/Host), proxy, host browser setup (Chrome/Opera/Edge/Safari), page content access, tabs, extensions |
| **_desktop** | Save · File actions (Rename/Close) · stage XPRA · **Restart Desktop** · menú **New (Open/Writer/Spreadsheet/Presentation)** |
| **_editor** | pestañas · Open/New Markdown · tree · Preview/Source · Undo/Redo · Bold/Italic/List/Table · Edit document · Search · Save/Save As · File actions |
| **_office** | Open · Writer · Calc · Impress + document cards (Open in canvas/Download) |
| **_kokoro_tts / _whisper_stt** | estado · voz/modelo · Mic device · Request Mic Permission · sliders (threshold, silence, timeout) |
| **_telegram/_whatsapp/_email** | add bot/handler · token/QR · allowed users · project · instructions · Check connection · Advanced |
| **_oauth** | provider cards · Connect/Disconnect · usage bars · Codex reasoning defaults · model slot pickers |
| **_plugin_installer/scan/validator** | Browse/Git/ZIP · Plugin Hub · detalles · Install/Update/Uninstall · Security Checks · Run Scan/Validate · Open in Chat |
| **_migrate_agents** | wizard: app (OpenClaw/Hermes/OpenCode/Claude Code/Codex) · export · select · review (checkboxes) · Import |
| **_onboarding** | Cloud/Account/Local · provider cards · API key · model search · Advanced |
| **_orchestrator / _a0_acp** | agent cards · Connect/Disconnect · adapter fields · ACP toggles |
| **_chat_naming/_compaction/_branching/_pin/_sidebar_folders** | Rename (Generate/Save) · Compact (stats, model, Compact) · Branch chat · Pin · carpetas (View/Sort/Project/Status/Last activity, drag&drop) |
| **_text_editor/_code_execution/_document_query/_promptinclude/_context_doctor/_error_retry/_infection_check** | configs de límites/timeouts/OCR/estrategias |

**Cobertura: 100% del código de la Web UI de Agent Zero auditada** (núcleo + canvas/superficies + 41 plugins + vivo). Toda función está inventariada para la nueva UI.
