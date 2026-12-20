# Software Requirements Specification (SRS)

## Yachaq — Mobile Application for a Self-Hosted AI Agent (Android + iOS)

---

**Document ID:** SRS-YCH-APP-2026-001

**Version:** 1.0

**Date:** 2026-12-18

**Status:** Draft

**Prepared for:** Yachaq

**Scope:** Complete functional and non-functional requirements for the Yachaq mobile application (one Expo/React Native codebase targeting Android and iOS), the client interface for a self-hosted AI agent server at `https://manari.yachaq.ai/`. The application pairs with the AI agent and provides conversations, remote file management, agent configuration, projects, voice interaction, and settings, in Spanish (primary, es-EC) and English.

**Compliance:** ISO/IEC/IEEE 29148-2018, ISO/IEC/IEEE 830. Security posture mapped to ISO/IEC 27001:2022 Annex A; AI management aligned with ISO/IEC 42001:2023; data protection aligned with the LOPDP (Ecuador, 2021).

**Classification:** Internal Use

---

## Document Control

| Version | Date | Author | Description |
|---------|------|--------|-------------|
| 1.0 | 2026-12-18 | Software Requirements Architect | Initial SRS covering all functional and non-functional requirements (REQ-YCH-001 through REQ-YCH-030) for the Yachaq mobile application |

---

## Approval

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Project Sponsor | | | |
| Technical Lead | | | |
| Security & Privacy Lead | | | |
| Quality Assurance | | | |

---

# Table of Contents

1. [Introduction](#1-introduction)
   - 1.1 [Purpose](#11-purpose)
   - 1.2 [Scope](#12-scope)
   - 1.3 [Definitions, Acronyms, and Abbreviations](#13-definitions-acronyms-and-abbreviations)
   - 1.4 [References](#14-references)
   - 1.5 [Overview](#15-overview)

2. [Overall Description](#2-overall-description)
   - 2.1 [Product Perspective](#21-product-perspective)
   - 2.2 [Product Functions](#22-product-functions)
   - 2.3 [User Characteristics](#23-user-characteristics)
   - 2.4 [Constraints](#24-constraints)
   - 2.5 [Assumptions and Dependencies](#25-assumptions-and-dependencies)

3. [Specific Requirements](#3-specific-requirements)
   - 3.1 [Functional Requirements](#31-functional-requirements)
     - REQ-YCH-001 through REQ-YCH-025
   - 3.2 [Non-Functional Requirements](#32-non-functional-requirements)
     - REQ-YCH-026 through REQ-YCH-030, plus measurable non-functional targets
   - 3.3 [External Interface Requirements](#33-external-interface-requirements)

4. [Traceability Matrix](#4-traceability-matrix)

5. [Appendices](#5-appendices)
   - Appendix A: User-Facing Wording Catalog (Plain Language)
   - Appendix B: Regulatory and Standards Cross-Reference
   - Appendix C: Verification and Test Catalog
   - Appendix D: Screen and Route Inventory
   - Appendix E: Technical Glossary (Normative Terminology)

---

# 1. INTRODUCTION

## 1.1 Purpose

This Software Requirements Specification (SRS) document specifies the complete set of functional and non-functional requirements for the **Yachaq** mobile application:

- **Product:** Yachaq — a mobile application for Android and iOS built from a single Expo/React Native codebase.
- **Role in the system:** the user-facing client of a self-hosted AI agent server deployed at `https://manari.yachaq.ai/`, operated by and for the user. The application pairs with the AI agent through a QR code and then provides access to conversations, remote workspace files, agent configuration, knowledge, memory, agenda, notifications, connected devices, integrations, projects, and voice interaction.

The purpose of this document is to establish a precise, measurable, and verifiable baseline of requirements so that:

- Mobile developers implement features against unambiguous acceptance criteria;
- Quality assurance engineers design and execute verification tests with full requirement coverage;
- Security and privacy reviewers evaluate the pairing model, key management, and data handling against ISO/IEC 27001:2022 Annex A and the LOPDP;
- AI governance reviewers evaluate tool-use transparency, model configuration governance, and human oversight against ISO/IEC 42001:2023;
- Project stakeholders can track delivered and pending behavior with evidence-based status.

This SRS complies with **ISO/IEC/IEEE 29148-2018** (Systems and Software Engineering — Life Cycle Processes — Requirements Engineering) and **ISO/IEC/IEEE 830** (Recommended Practice for Software Requirements Specifications).

## 1.2 Scope

### 1.2.1 In Scope

This SRS covers the following functional and quality domains of the Yachaq mobile application:

1. **Pairing and Secure Connection**
   - QR-based pairing flow (welcome → scan → confirmation) with onboarding in plain language
   - Asymmetric-key handshake with proof of possession, surfaced to users as "Conexión segura"
   - Private-key generation and storage in the phone's secure hardware
   - Opt-in application lock (biometric or PIN)

2. **Conversational Interaction (Chats)**
   - Conversation list and conversation lifecycle management
   - Streaming agent responses with live updates
   - Tool-use cards showing the agent's work (for example, a command run in the terminal or a file edit)
   - Media: photos, screenshots, files, voice notes with transcripts, image preview and full-screen viewing

3. **Workspace (Archivos)**
   - Remote browsing, creation, upload, download, renaming, and editing of files in the agent's workspace
   - Strict containment of file operations inside the active working directory or project folder

4. **Agent Configuration (Agente)**
   - System prompt editing organized by section, with byte-identical reassembly of the full prompt
   - Tool policy configuration
   - Model selection and provider/API-key configuration, backed by real server-side configuration

5. **Knowledge, Memory, and Agenda**
   - Knowledge base browsing, search, and import
   - Memory management (search, create, update, delete, bulk operations)
   - Agenda with scheduled tasks (create, edit, run now, delete) and notifications

6. **Projects and Voice**
   - Project workspaces with their own files and agent instructions; creation, duplication, activation, and git import
   - Voice capture → transcription → agent action; dictation into the message draft; text-to-speech reply playback

7. **Settings and Administration**
   - Interface preferences (theme, layout width, detail level, content visibility)
   - Models and API keys, agent configuration, knowledge, memory, agenda, notifications, devices, integrations (WhatsApp and other channels), and export
   - Device management and revocation ("Desvincular")
   - Data export and backup

8. **Quality and Compliance**
   - Bilingual user interface: Spanish (primary, es-EC) and English
   - Data privacy and data sovereignty aligned with the LOPDP (Ecuador, 2021)
   - Security posture mapped to ISO/IEC 27001:2022 Annex A
   - AI management alignment with ISO/IEC 42001:2023
   - Accessibility, offline behavior and resilience, and honest error handling

### 1.2.2 Out of Scope

The following are explicitly outside the scope of this document:

1. The server-side implementation of the self-hosted AI agent (its runtime, tool execution engine, and plugins), except where the mobile application depends on its documented API contracts. Server behavior is specified by the agent's own documentation.
2. The training, fine-tuning, or evaluation of large language models. The application selects and configures models; it does not build them.
3. Application-store commercial operations (pricing, billing, in-app purchases, store marketing pages).
4. The deployment automation and hardening of the `manari.yachaq.ai` host itself (operating system, container runtime, network firewall), which is governed by the server's own operational documentation.
5. Formal certification audits. This document maps the product to ISO/IEC 27001:2022 Annex A and aligns it with ISO/IEC 42001:2023 and the LOPDP; it does not claim any certification.
6. Web front-ends or desktop clients of the agent server. This SRS covers the mobile application only.

### 1.2.3 Product Terminology Rules (Normative)

The following wording rules are binding on all user-facing text and on this document suite:

| Rule ID | Rule | Correct Usage |
|---------|------|---------------|
| W-1 | The brand is **Yachaq** exclusively. No alternate brand names appear anywhere in the product or its documentation. | "Yachaq" |
| W-2 | The only permitted role words for the product are **AI assistant** and **AI agent**. Any other role noun is prohibited. | EN: "Assistant", "AI agent" · ES: "Asistente", "Agente de IA" |
| W-3 | User-facing text uses plain language. Technical mechanism names (cryptographic algorithms, key hardware names, token formats, hash functions) appear only in technical requirement bodies, appendices, and the glossary. | EN: "Secure connection" · ES: "Conexión segura" |
| W-4 | Every screen shows real agent data or an honest loading, empty, or error state. No fabricated content of any kind. | — |
| W-5 | Language is positive and factual. The documentation never describes product surfaces as simulated or unreal. | — |

### 1.2.4 Success Criteria

| Criterion ID | Success Criterion | Target |
|-------------|-------------------|--------|
| SC-001 | Requirement coverage: every requirement has an acceptance criterion set and a mapped test | 100% (Target) |
| SC-002 | Pairing success rate on supported hardware (scan → confirmed secure connection) | ≥ 99% of attempts (Target) |
| SC-003 | UI localization coverage: user-visible strings routed through the localization catalog in both languages | 100% of strings (Target) |
| SC-004 | Raw technical identifiers visible in user-facing text | 0 occurrences (Target) |
| SC-005 | User data stored outside the user's own agent server by the application | 0 bytes of conversation content (Target) |

## 1.3 Definitions, Acronyms, and Abbreviations

### 1.3.1 Definitions

| Term | Definition |
|------|------------|
| **AI Agent (Agente de IA)** | The self-hosted server-side intelligence at `https://manari.yachaq.ai/` that executes tasks, runs tools, and generates responses on behalf of the user. |
| **AI Assistant (Asistente)** | The user-facing role of the Yachaq product: an assistant that answers, executes work, and manages content under the user's direction. |
| **Action Banner** | An auto-rotating, swipeable card in the Inicio hero area that offers a suggested next action (start a conversation, use voice, create a project, link WhatsApp). |
| **App Lock** | Optional protection of the application using the phone's biometric authentication or a device passcode, enabled by the user. |
| **Byte-Identical Reassembly** | The property of the section-based system prompt editor whereby the concatenation of the edited sections reproduces the full prompt exactly, without added or removed characters. |
| **Device Key** | An asymmetric private key generated on the phone and stored in its secure hardware, used to prove the device's identity to the agent. |
| **Honest State** | A loading, empty, or error presentation that truthfully reflects what the system is doing or why an operation failed, in plain language. |
| **Pairing** | The one-time process that establishes a trusted, authenticated relationship between the phone and the AI agent. |
| **Proof of Possession** | The handshake step in which the device demonstrates that it holds the private key corresponding to the public key registered with the agent. Surfaced to users as "Conexión segura". |
| **Secure Hardware** | The phone's dedicated key-storage hardware: the Secure Enclave on iOS, StrongBox or the Trusted Execution Environment on Android. |
| **Streaming Response** | An agent answer delivered progressively as it is generated, rather than as a single complete block. |
| **Tool Policy** | The configuration that determines which agent tools are permitted, restricted, or disabled. |
| **Tool-Use Card** | A structured message element in the chat that shows one step of the agent's work, such as a command run in the terminal or a file edit, in human-readable form. |
| **Workspace (Área de trabajo)** | The agent's working directory that the Files screen exposes, or the folder of the active project. |
| **Working-Directory Containment** | The enforced rule that file operations can never reach above the configured root folder. |

### 1.3.2 Acronyms and Abbreviations

| Acronym | Full Form |
|---------|-----------|
| API | Application Programming Interface |
| AIMS | AI Management System (ISO/IEC 42001) |
| ECDSA | Elliptic Curve Digital Signature Algorithm |
| EN | English (application interface language) |
| ES | Spanish (application interface language, primary) |
| es-EC | Spanish as used in Ecuador (primary interface locale) |
| GDPR | General Data Protection Regulation (EU) |
| HTTPS | Hypertext Transfer Protocol Secure |
| ISO | International Organization for Standardization |
| LLM | Large Language Model |
| LOPDP | Ley Orgánica de Protección de Datos Personales (Ecuador, 2021) |
| PIN | Personal Identification Number |
| QR | Quick Response (two-dimensional barcode) |
| REST | Representational State Transfer |
| SRS | Software Requirements Specification |
| STT | Speech-to-Text |
| TLS | Transport Layer Security |
| TEE | Trusted Execution Environment |
| TTS | Text-to-Speech |
| UI | User Interface |
| WCAG | Web Content Accessibility Guidelines |
| WebSocket | Full-duplex communications protocol over a single TCP connection (RFC 6455) |

## 1.4 References

### 1.4.1 Normative References

| Reference ID | Document | Version | Publisher |
|-------------|----------|---------|-----------|
| [REF-1] | ISO/IEC/IEEE 29148:2018 — Systems and Software Engineering — Life Cycle Processes — Requirements Engineering | 2018 | ISO/IEC/IEEE |
| [REF-2] | ISO/IEC/IEEE 830:1998 — Recommended Practice for Software Requirements Specifications | 1998 | IEEE |
| [REF-3] | ISO/IEC 27001:2022 — Information security, cybersecurity and privacy protection — Information security management systems — Requirements (including Annex A, ISO/IEC 27002:2022 control set) | 2022 | ISO/IEC |
| [REF-4] | ISO/IEC 42001:2023 — Information technology — Artificial intelligence — Management system | 2023 | ISO/IEC |
| [REF-5] | Ley Orgánica de Protección de Datos Personales (LOPDP), Registro Oficial Suplemento 449, 2021 | 2021 | República del Ecuador |
| [REF-6] | W3C WCAG 2.1 — Web Content Accessibility Guidelines, Level AA | 2018 | W3C |
| [REF-7] | RFC 6455 — The WebSocket Protocol | 2011 | IETF |
| [REF-8] | RFC 2119 / RFC 8174 — Requirement levels in specifications | 2017 | IETF |

### 1.4.2 Informative References

| Reference ID | Document | Source |
|-------------|----------|--------|
| [REF-9] | Regulation (EU) 2016/679 (GDPR) — principles used as international best practice | https://gdpr-info.eu/ |
| [REF-10] | ISO/IEC 27002:2022 — Information security controls (guidance for Annex A of ISO/IEC 27001:2022) | ISO/IEC |
| [REF-11] | ISO/IEC 42005:2025 — AI system impact assessment (guidance) | ISO/IEC |
| [REF-12] | Apple Platform Security — Secure Enclave documentation | https://support.apple.com/guide/security |
| [REF-13] | Android Open Source Project — Hardware-backed Keystore and StrongBox | https://source.android.com/docs/security |
| [REF-14] | Expo / React Native documentation (secure store, local authentication) | https://docs.expo.dev/ |

### 1.4.3 Project References

| Reference ID | Document | Location |
|-------------|----------|----------|
| [PROJ-1] | Self-hosted AI agent server (production instance) | https://manari.yachaq.ai/ |
| [PROJ-2] | ISO 27001 Annex A control mapping — Yachaq | `app/docs/ISO_27001_ANNEX_A_CONTROLS.md` |
| [PROJ-3] | AI management notes — Yachaq (ISO/IEC 42001 alignment) | `app/docs/ISO_42001_AI_MANAGEMENT.md` |
| [PROJ-4] | LOPDP data-protection statement — Yachaq (Ecuador) | `app/docs/LOPDP_ECUADOR_PRIVACY.md` |
| [PROJ-5] | Living feature tracker (evidence-based implementation status) | `app/docs/yachaq-feature-tracker.md` |
| [PROJ-6] | Code documentation set (architecture, routes, per-area references) | `app/docs/code/` |

## 1.5 Overview

This SRS document is organized into five major sections following the ISO/IEC/IEEE 29148-2018 recommended structure:

**Section 1 — Introduction** provides the purpose, scope, definitions, references, and overview of the document.

**Section 2 — Overall Description** presents the product perspective (system context and the app–agent relationship), product functions, user characteristics, constraints (technical, business, regulatory, environmental), and assumptions and dependencies.

**Section 3 — Specific Requirements** contains the detailed requirements. Section 3.1 holds the functional requirements REQ-YCH-001 through REQ-YCH-025. Section 3.2 holds the non-functional requirements REQ-YCH-026 through REQ-YCH-030 (privacy, security, accessibility, resilience, error handling) together with the measurable non-functional target tables. Section 3.3 lists the external interface requirements.

**Section 4 — Traceability Matrix** maps every requirement to its feature, screens, test identifiers, verification method, and acceptance criteria.

**Section 5 — Appendices** provides the user-facing wording catalog, regulatory cross-references, the verification and test catalog, the screen and route inventory, and the technical glossary.

All requirements in this document follow the conventions specified in RFC 2119:
- **SHALL** / **MUST** — Absolute requirement (mandatory)
- **SHOULD** — Recommended but not mandatory
- **MAY** — Optional capability
- **SHALL NOT** / **MUST NOT** — Absolute prohibition

Each requirement block follows the fixed sub-structure: attribute table, Description, Current State, Required State, Detailed Requirements (numbered `REQ-YCH-NNN.x`), and Acceptance Criteria (criterion identifiers `AC-NNN.x` with a measurement method). Current State describes the implemented baseline as verified against the product code and devices at the time of writing; Required State describes the behavior that SHALL hold at release.

---

# 2. OVERALL DESCRIPTION

## 2.1 Product Perspective

### 2.1.1 System Context

Yachaq is a mobile client of a self-hosted AI agent server. All conversation content, files, knowledge, memory, and agent configuration live on the agent server that the user operates. The application is the authenticated window onto that server: it pairs once with the agent, holds the device's identity key in the phone's secure hardware, and then exchanges data with the agent over an encrypted channel.

```
+---------------------------+          +--------------------------------+
|      Phone (Android /    |          |   Self-hosted AI agent server  |
|      iOS)                 |          |   https://manari.yachaq.ai/    |
|                           |  HTTPS   |                                |
|  +---------------------+  | <------> |  +--------------------------+  |
|  | Yachaq mobile app   |  |  + WS    |  | AI agent runtime         |  |
|  |  - Pairing (QR)     |  |          |  |  - conversations         |  |
|  |  - Chats / media    |  |          |  |  - tools (terminal, files)|  |
|  |  - Files / Projects |  |          |  |  - knowledge & memory    |  |
|  |  - Agent config     |  |          |  |  - agenda / scheduler    |  |
|  |  - Settings / Voice |  |          |  |  - model configuration   |  |
|  +----------+----------+  |          |  +--------------------------+  |
|             |             |          |                                |
|  +----------v----------+  |          |  User's own infrastructure:    |
|  | Secure hardware     |  |          |  data sovereignty retained     |
|  | (Secure Enclave /   |  |          |                                |
|  |  StrongBox / TEE)   |  |          +--------------------------------+
|  | device private key  |  |                        |
|  +---------------------+  |                        |  Integrations
+---------------------------+                        v
                                          +--------------------+
                                          | WhatsApp / Telegram|
                                          | Email channels     |
                                          +--------------------+
```

### 2.1.2 Mobile Client (Yachaq Application) — Current State Analysis

| Attribute | Current State | Status |
|-----------|--------------|--------|
| Framework | Expo / React Native, single codebase for Android and iOS | Verified |
| Pairing | One-time QR pairing (scan → confirmation) with certificate fingerprint trust-on-first-use | Verified on device |
| Session handling | Session refresh with single-flight retry; deep-link route guards | Verified |
| Device identity | Hardware-backed device key generation and storage | Verified |
| App lock | Biometric / PIN unlock, opt-in, once per cold open | Verified on iOS |
| Chats | Send/receive, streaming updates (socket with polling fallback), tool-step view, attachments, media preview | Verified on device |
| Files | Workspace tree, breadcrumb, search, upload/download/rename/delete, containment guards | Verified |
| Agent configuration | System prompt by section, tool policy, model configuration — server-backed | Built, device verification pending |
| Knowledge / Memory / Agenda / Notifications | Full screens backed by the agent's real data services | Verified |
| Projects | List, creation/editing wizard, detail actions, git import | Verified |
| Voice | Dictation, voice notes with transcripts, playback, text-to-speech reply | Verified on Android; device pass on iOS pending hardware |
| Settings | Interface preferences, models and keys, devices, integrations, export and backup | Verified |
| Localization | Spanish (es-EC, primary) and English, catalog-driven strings | Verified |
| Accessibility | Screen-reader labels, touch-target sizing, dynamic text | Baseline in place; audit scheduled |

### 2.1.3 AI Agent Server (manari.yachaq.ai) — Current State Analysis

| Attribute | Current State | Notes |
|-----------|--------------|-------|
| Hosting | Self-hosted by the user | Data sovereignty retained by the operator |
| Exposure | HTTPS endpoint `https://manari.yachaq.ai/` | TLS-encrypted transport |
| API surface | Conversation, history, files, projects, memory, knowledge, scheduler, notifications, model configuration, agent editor | Consumed by the mobile app |
| Tools | Terminal command execution, file editing, transcription, and further agent tools governed by policy | Surfaced in chat as tool-use cards |
| Speech services | Server-side speech-to-text and text-to-speech plugins | Model warm-up states surfaced honestly in the app |
| Certificate | Server certificate fingerprint displayed for user confirmation | Human-readable confirmation during pairing |

### 2.1.4 Application–Agent Relationship

The application and the agent server SHALL maintain the following relationship properties:

| Property | Description |
|----------|-------------|
| Single trust anchor | The user pairs each phone once; each paired phone holds its own device key and appears in the device list |
| Data residency | Conversation content, files, knowledge, memory, and configuration reside on the agent server; the phone caches only what is needed for display and offline resilience |
| Plain-language transparency | Every mechanism the user must approve (secure connection, app lock, device revocation) is presented in plain language; technical detail is available but never required to act |
| Honest presentation | Every screen shows real agent data or an honest loading, empty, or error state |
| Configurability with accountability | Prompt, tool policy, and model changes are made through dedicated surfaces and apply to real server configuration |

## 2.2 Product Functions

The Yachaq application SHALL provide the following high-level functions:

### 2.2.1 Function Summary

| Function ID | Function Name | Description | Priority |
|-------------|--------------|-------------|----------|
| FUNC-YCH-001 | Pairing & Onboarding | Guided QR pairing with confirmation and secure-connection messaging, landing on Inicio | Critical |
| FUNC-YCH-002 | Secure Connection | Asymmetric-key handshake with proof of possession and secure-hardware key storage | Critical |
| FUNC-YCH-003 | Application Lock | Optional biometric / PIN lock of the application | High |
| FUNC-YCH-004 | Inicio (Home) | Action-banner slider, four action cards, recent conversations | High |
| FUNC-YCH-005 | Conversations | Conversation list, chat screen with streaming responses and live updates | Critical |
| FUNC-YCH-006 | Agent Work Visibility | Tool-use cards for terminal runs, file edits, and other agent steps | High |
| FUNC-YCH-007 | Media & Attachments | Photos, screenshots, files, voice notes with transcripts, image preview and viewer | High |
| FUNC-YCH-008 | Remote Files | Workspace browsing, editing, upload/download, rename/delete, containment | High |
| FUNC-YCH-009 | Agent Configuration | System prompt by section, tool policy, model selection and configuration | Critical |
| FUNC-YCH-010 | Knowledge | Knowledge base browsing, search, import | Medium |
| FUNC-YCH-011 | Memory | Memory search, create, update, delete, bulk operations | Medium |
| FUNC-YCH-012 | Agenda & Notifications | Scheduled tasks, run-now, notification history and banners | High |
| FUNC-YCH-013 | Devices | Device list, security details, revocation ("Desvincular") | High |
| FUNC-YCH-014 | Integrations | WhatsApp and other messaging channels: configure, connect, test | High |
| FUNC-YCH-015 | Projects | Project workspaces with files and agent instructions; create/import (git) | High |
| FUNC-YCH-016 | Voice | Voice capture → transcript → agent action; dictation; spoken replies | High |
| FUNC-YCH-017 | Settings | Interface, models and keys, agent, knowledge, memory, agenda, notifications, devices, integrations, export | High |
| FUNC-YCH-018 | Localization | Complete Spanish (es-EC) and English interface | Critical |
| FUNC-YCH-019 | Export & Backup | Chat export and full backup archive generation | Medium |
| FUNC-YCH-020 | Privacy & Sovereignty | LOPDP-aligned data handling with user control and data minimization | Critical |

### 2.2.2 Function Decomposition

```
Yachaq Mobile Application
|
|-- Pairing & Security
|   |-- QR Pairing Flow (FUNC-YCH-001)
|   |-- Secure Connection / Handshake (FUNC-YCH-002)
|   |-- Secure-Hardware Key Storage (FUNC-YCH-002)
|   |-- Application Lock (FUNC-YCH-003)
|
|-- Inicio
|   |-- Action-Banner Slider (FUNC-YCH-004)
|   |-- Action Cards (FUNC-YCH-004)
|   |-- Recent Conversations (FUNC-YCH-004)
|
|-- Chats
|   |-- Conversation List (FUNC-YCH-005)
|   |-- Streaming Chat (FUNC-YCH-005)
|   |-- Tool-Use Cards (FUNC-YCH-006)
|   |-- Media & Attachments (FUNC-YCH-007)
|
|-- Workspaces
|   |-- Files: browse / edit / transfer (FUNC-YCH-008)
|   |-- Projects + git import (FUNC-YCH-015)
|
|-- Agent
|   |-- System Prompt by Section (FUNC-YCH-009)
|   |-- Tool Policy (FUNC-YCH-009)
|   |-- Models & API Keys (FUNC-YCH-009)
|   |-- Knowledge (FUNC-YCH-010)
|   |-- Memory (FUNC-YCH-011)
|
|-- Services
|   |-- Agenda / Scheduler (FUNC-YCH-012)
|   |-- Notifications (FUNC-YCH-012)
|   |-- Devices (FUNC-YCH-013)
|   |-- Integrations (FUNC-YCH-014)
|   |-- Voice (FUNC-YCH-016)
|
|-- Settings & Compliance
|   |-- Interface Preferences (FUNC-YCH-017)
|   |-- Export & Backup (FUNC-YCH-019)
|   |-- Localization es-EC / EN (FUNC-YCH-018)
|   |-- Privacy & Data Sovereignty (FUNC-YCH-020)
```

## 2.3 User Characteristics

### 2.3.1 Primary User Personas

| Persona | Description | Primary Tasks | Language | Technical Level |
|---------|-------------|---------------|----------|-----------------|
| **UP-001** — Professional user | Knowledge worker who delegates daily work (documents, research, code, communication) to an AI agent they operate themselves | Conversations, files, projects, agenda | Spanish | Medium |
| **UP-002** — Technical operator | Developer or system administrator who runs the agent server and tunes its configuration | Agent configuration, models and keys, devices, integrations | Spanish / English | High |
| **UP-003** — Small-business owner | Uses the assistant for customer communication (WhatsApp), scheduling, and document work on a phone | Voice, WhatsApp integration, agenda, chats | Spanish | Low–Medium |
| **UP-004** — Privacy-conscious user | Chooses a self-hosted agent specifically to keep personal and business data under their own control | Settings, devices, export, privacy controls | Spanish | Medium |
| **UP-005** — English-speaking user | Uses the interface in English against the same agent | All features in English | English | Medium |

### 2.3.2 User Scenario Mapping

| Scenario | Persona | Entry Point | Key Requirements |
|----------|---------|-------------|------------------|
| First launch: connect the phone to the agent | UP-001…UP-005 | Onboarding flow (welcome → scan → confirm) | REQ-YCH-001, 002, 003 |
| Ask a question and watch the answer arrive live | UP-001, UP-003 | Inicio action card → Chats | REQ-YCH-007 |
| Review what the agent actually did (command run, file edited) | UP-001, UP-002 | Chat tool-use cards | REQ-YCH-008 |
| Dictate a message while walking | UP-003 | Chat microphone → voice note | REQ-YCH-022 |
| Edit the agent's instructions in structured sections | UP-002 | Agente screen | REQ-YCH-012, 013, 014 |
| Retrieve a document from the workspace into a chat | UP-001 | Archivos → attach | REQ-YCH-010, 009 |
| Keep work organized per client or per topic | UP-001, UP-003 | Proyectos | REQ-YCH-021 |
| Verify which phones can reach the agent, and revoke one | UP-004 | Ajustes → Dispositivos | REQ-YCH-019 |
| Export a copy of the data | UP-004 | Ajustes → Exportar | REQ-YCH-025, 026 |
| Continue a conversation with intermittent connectivity | UP-001, UP-003 | Chats | REQ-YCH-029, 030 |

### 2.3.3 Technical Stakeholders

| Role | Technical Level | Responsibilities |
|------|-----------------|------------------|
| Mobile Developer (Expo / React Native) | High | Implement screens, state, networking, secure storage |
| Agent Server Operator | High | Deploy and maintain the self-hosted agent, plugins, and model configuration |
| QA Engineer | High | Device test matrix (Android + iOS), verification per acceptance criteria |
| Security & Privacy Reviewer | High | Key management review, LOPDP alignment, ISO/IEC 27001 control mapping |
| AI Governance Reviewer | Medium–High | Tool-use transparency, oversight, ISO/IEC 42001 alignment |
| UX Writer / Localization Reviewer | Medium | Plain-language wording catalog, Spanish (es-EC) and English copy |
| Accessibility Reviewer | Medium | WCAG 2.1 AA-equivalent mobile audit, screen-reader testing |

## 2.4 Constraints

### 2.4.1 Technical Constraints

| Constraint ID | Description | Impact |
|--------------|-------------|--------|
| TC-001 | One codebase (Expo / React Native) SHALL target both Android and iOS | Platform differences (secure hardware APIs, biometrics, camera, audio) SHALL be abstracted behind platform-aware modules |
| TC-002 | The private key of the device identity SHALL never leave the phone's secure hardware | Key operations are performed on-device; no key export path exists |
| TC-003 | The application depends on the availability and API compatibility of the self-hosted agent server | All server-dependent features SHALL degrade honestly when the agent is unreachable |
| TC-004 | All communication with the agent SHALL use HTTPS with TLS 1.2 or higher; live updates use a WebSocket within the same encrypted channel | Plain-HTTP communication is prohibited |
| TC-005 | Speech-to-text and text-to-speech run on the agent server; audio upload and model warm-up take measurable time | The application SHALL present honest model states (for example, "Preparando el modelo de voz…") and allow retry |
| TC-006 | File operations SHALL remain inside the active working directory or project folder | Containment guards SHALL be enforced on every file operation, client-side and server-side |
| TC-007 | The interface catalog SHALL carry Spanish (es-EC) and English strings in parity | A missing translation SHALL fail the automated test suite, not the user experience |
| TC-008 | The application SHALL not require a vendor-operated cloud account; the agent server is the user's own | No third-party telemetry of conversation content |

### 2.4.2 Business Constraints

| Constraint ID | Description | Impact |
|--------------|-------------|--------|
| BC-001 | The product is delivered as a self-hosted solution: the user's data stays on the user's agent | Privacy posture and marketing claims MUST stay consistent with self-hosting |
| BC-002 | The brand is Yachaq exclusively; wording follows the plain-language rules of §1.2.3 | All copy, documentation, and exported file names follow the wording catalog |
| BC-003 | Spanish (es-EC) is the primary market language; English is a full parallel interface | Localization review is part of every feature's acceptance |
| BC-004 | Features SHALL be delivered with real server-backed data only | Test fixtures are limited to automated tests; production surfaces show live agent data |
| BC-005 | Release cadence targets both app stores; review requirements of both stores apply | No background behaviors that violate store policies |

### 2.4.3 Regulatory Constraints

| Constraint ID | Description | Standard / Regulation |
|--------------|-------------|----------------------|
| RC-001 | Protection of personal data of Ecuadorian data subjects: legality, consent, purpose, proportionality, quality, security, and proactive accountability | LOPDP — Ley Orgánica de Protección de Datos Personales (Ecuador, 2021) |
| RC-002 | Data-subject rights (access, rectification, updating, opposition, portability, deletion) SHALL be exercisable through the product | LOPDP |
| RC-003 | International transfers of personal data SHALL maintain an adequate level of protection | LOPDP; GDPR principles as best practice |
| RC-004 | Information security controls SHALL be mapped and maintained for cryptographic key management, access control, and data protection | ISO/IEC 27001:2022 Annex A (A.5–A.8) |
| RC-005 | AI system governance: documented model configuration, tool-use transparency, human oversight, and impact awareness | ISO/IEC 42001:2023 |
| RC-006 | Interface accessibility for users with disabilities | WCAG 2.1 Level AA (mobile adaptation) |
| RC-007 | Application-store platform policies for Android and iOS distribution | Google Play and Apple App Store policies |

### 2.4.4 Environmental Constraints

| Constraint ID | Description |
|--------------|-------------|
| EC-001 | Primary users are in Ecuador and Latin America, where mobile connectivity varies from high-speed urban to intermittent rural coverage |
| EC-002 | Mobile-first usage: the phone is the primary device, with sessions interrupted by calls, notifications, and backgrounding |
| EC-003 | The agent server may run on modest self-hosted hardware; response generation and speech model warm-up have real latency |
| EC-004 | Devices span a wide range of hardware generations; secure hardware (Secure Enclave / StrongBox / TEE) exists on the supported baseline devices but capability detection is mandatory |
| EC-005 | Battery and data usage matter to users on prepaid mobile plans |

## 2.5 Assumptions and Dependencies

### 2.5.1 Assumptions

| Assumption ID | Description | Risk if Invalid |
|--------------|-------------|-----------------|
| AS-001 | The user operates an AI agent server reachable at a stable HTTPS endpoint (for example, `https://manari.yachaq.ai/`) | HIGH — the application cannot function without the agent |
| AS-002 | Supported phones provide hardware-backed key storage (Secure Enclave, StrongBox, or TEE) | MEDIUM — fallback behavior is limited to honest capability reporting |
| AS-003 | The agent server exposes the documented API surface (conversations, history, files, projects, memory, knowledge, scheduler, notifications, model configuration, agent editor) | HIGH — features are server-backed and cannot be simulated |
| AS-004 | Spanish (es-EC) and English translation resources maintain full catalog parity | MEDIUM — incomplete localization blocks release |
| AS-005 | Users accept that the agent's responses are generated by an AI model and may require human judgment | MEDIUM — trust and oversight design depends on it |
| AS-006 | The camera, microphone, and notification permissions are granted by the user when a feature is first used | MEDIUM — features request permissions contextually |
| AS-007 | The user's own server maintenance (updates, backups of the server host) is outside the application's control | LOW — documented in the operator guide |

### 2.5.2 Dependencies

| Dependency ID | Description | External Party | Critical Path |
|--------------|-------------|----------------|---------------|
| DEP-001 | Self-hosted AI agent server availability and API compatibility | User (server operator) | Yes |
| DEP-002 | Server-side speech-to-text and text-to-speech plugins | Agent server plugin set | Yes (voice features) |
| DEP-003 | Model provider APIs configured by the user (model selection and API keys) | User-chosen providers | Yes (agent responses) |
| DEP-004 | Expo / React Native framework and native modules (camera, local authentication, secure storage, audio) | Open-source ecosystem | Yes |
| DEP-005 | Platform secure hardware: Secure Enclave (iOS), StrongBox / TEE (Android) | Apple / Google platforms | Yes (pairing and key storage) |
| DEP-006 | WhatsApp or other channel provider APIs for integrations | Meta and channel providers | No (integrations only) |
| DEP-007 | Application-store distribution (Google Play, Apple App Store) | Google / Apple | Yes (distribution) |
| DEP-008 | TLS certificate validity of the agent server endpoint | Certificate authority (user-configured) | Yes |

### 2.5.3 Risk Factors

| Risk ID | Risk Description | Probability | Impact | Mitigation |
|---------|-----------------|-------------|--------|------------|
| RISK-001 | Agent server unreachable during a session (network loss, maintenance) | Medium | Medium | Honest offline states, queued sends with retry, cached read-only history (REQ-YCH-029) |
| RISK-002 | Device loss or theft | Low | High | Opt-in app lock, secure-hardware key storage, remote device revocation from any paired phone (REQ-YCH-004, 019) |
| RISK-003 | Misconfiguration of tool policy grants the agent broader tools than intended | Low | High | Explicit tool-policy surface with visible state, plain-language summaries (REQ-YCH-013) |
| RISK-004 | Model provider outage or key expiry | Medium | Medium | Honest error states with retry, visible key status in Models screen (REQ-YCH-014, 030) |
| RISK-005 | User misunderstanding of AI-generated content | Medium | Medium | Tool-use transparency, human-readable agent steps, oversight controls (REQ-YCH-008, and ISO/IEC 42001 alignment) |
| RISK-006 | Incomplete localization at release | Low | Medium | Catalog-parity test in CI (REQ-YCH-023) |
| RISK-007 | Platform policy changes (store review, biometric API changes) | Low | Medium | Platform-aware abstraction, early store review submissions |

---

# 3. SPECIFIC REQUIREMENTS

## 3.1 Functional Requirements

### 3.1.1 REQ-YCH-001: QR Pairing and Onboarding

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-001 |
| **Title** | QR Pairing and Onboarding |
| **Priority** | Critical |
| **Verification Method** | Device Test (Android + iOS), Code Review |
| **Applies To** | Onboarding (Bienvenida → Escanear → Confirmar) |

#### 3.1.1.1 Description

The application SHALL guide the user through a one-time pairing flow that connects the phone to the user's AI agent: a welcome screen, a QR scan step, and a confirmation step. The flow SHALL be presented entirely in plain language and SHALL land the user on the Inicio screen after successful pairing.

#### 3.1.1.2 Current State

Implemented and verified on device: the welcome screen (`/pair/welcome`), the QR scan screen (`/pair/scan`), and the confirmation screen (`/pair/confirm`), with a trust-on-first-use certificate fingerprint check at confirmation. Post-pairing routing lands on Inicio. Unpaired devices cannot mount protected routes.

#### 3.1.1.3 Required State

The complete onboarding flow SHALL be: Welcome → Scan QR code → Confirm the agent's identity → optional app-lock enablement → Inicio. Every instruction, button, and status message SHALL use the plain-language catalog (Appendix A).

#### 3.1.1.4 Detailed Requirements

**REQ-YCH-001.1 - Welcome screen:**

The application SHALL present a welcome screen that fits within a single screen without scrolling, explains in plain language that the app connects to the user's own AI agent, and offers one primary action: scan the pairing code.

**REQ-YCH-001.2 - QR scan step:**

The application SHALL open the device camera and recognize the pairing QR code presented by the agent. The screen SHALL display the step position (step 1 of 2) and SHALL handle camera permission denial with a plain-language explanation and a path to system settings.

**REQ-YCH-001.3 - Confirmation step:**

The application SHALL present a confirmation screen showing the identity of the agent being connected (host name and a human-readable fingerprint summary) and SHALL require an explicit user action to complete pairing.

**REQ-YCH-001.4 - Single pairing per device:**

The application SHALL treat pairing as a one-time establishment of trust. A paired device SHALL NOT repeat the flow except after explicit unpairing or a server-side revocation of that device.

**REQ-YCH-001.5 - Landing after pairing:**

After successful pairing the application SHALL navigate to Inicio. Deep links received before pairing SHALL be handled after the flow completes, never by bypassing it.

**REQ-YCH-001.6 - Plain-language onboarding copy:**

All onboarding text SHALL follow the wording catalog (Appendix A). User-facing copy SHALL describe the secure connection in plain words and SHALL NOT contain technical mechanism names.

#### 3.1.1.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-001.1 | A new device completes welcome → scan → confirm → Inicio with no manual data entry | Device test script (Android, iOS) |
| AC-001.2 | Welcome content fits on one screen at the smallest supported viewport with no scrolling | Device visual test |
| AC-001.3 | Camera permission denial shows a plain-language explanation and a working "open settings" action | Device test with permission denied |
| AC-001.4 | An unpaired device cannot reach any protected route via deep link | Deep-link probe suite |
| AC-001.5 | Zero occurrences of technical mechanism names in onboarding copy | Automated string audit against Appendix A |
| AC-001.6 | Post-pairing landing is Inicio (not a chat screen) | Device test assertion on route |

### 3.1.2 REQ-YCH-002: Secure Pairing Handshake and Proof of Possession

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-002 |
| **Title** | Secure Pairing Handshake and Proof of Possession |
| **Priority** | Critical |
| **Verification Method** | Security Review, Integration Test |
| **Applies To** | Pairing, Session Establishment |

#### 3.1.2.1 Description

The application SHALL establish the connection with the agent through an asymmetric-key handshake in which the device proves possession of its private key without ever transmitting that key. The user-facing presentation of this step SHALL be the plain phrase "Conexión segura" (EN: "Secure connection"); the technical mechanism SHALL appear only in technical views and documentation.

#### 3.1.2.2 Current State

Implemented: the pairing exchange registers the device's public key with the agent, the confirmation screen verifies the server certificate fingerprint on first use, and subsequent sessions authenticate with a signature produced by the device key. Verified in the pairing integration tests and on device.

#### 3.1.2.3 Required State

Every session between the phone and the agent SHALL be authenticated as originating from a paired device whose key is held in the phone's secure hardware, and SHALL be protected in transit by TLS 1.2 or higher.

#### 3.1.2.4 Detailed Requirements

**REQ-YCH-002.1 - Asymmetric handshake:**

The application SHALL use an asymmetric-key handshake: the agent holds the device's public key, and the device signs a server-issued challenge to demonstrate possession of the corresponding private key.

**REQ-YCH-002.2 - Proof of possession without key disclosure:**

The proof of possession SHALL be produced by a signature operation performed inside the secure hardware. The private key SHALL NEVER be exported, copied to application storage, or transmitted.

**REQ-YCH-002.3 - Plain-language presentation:**

The user-facing description of this step SHALL be "Conexión segura" (EN: "Secure connection"). Additional explanatory text SHALL use plain language such as "Tu teléfono confirma que solo tú tienes acceso" (EN: "Your phone confirms that only you have access"). Technical terms SHALL be confined to a collapsible technical detail area, the glossary, and normative documentation.

**REQ-YCH-002.4 - Server identity verification:**

At pairing, the application SHALL obtain the agent server's certificate fingerprint and display it for user confirmation. On every subsequent connection the application SHALL verify the server certificate and SHALL abort the connection on mismatch.

**REQ-YCH-002.5 - Session integrity:**

Every authenticated session SHALL use encrypted transport (TLS 1.2+) for all requests and for the live-update channel. Session continuation SHALL re-authenticate with the device key after token expiry using a single-flight refresh with one retry.

**REQ-YCH-002.6 - Revocation propagation:**

When a device is revoked (REQ-YCH-019), the revoked device's handshake SHALL be rejected by the agent, and the revoked device SHALL transition to the unpaired state with a plain-language explanation.

#### 3.1.2.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-002.1 | Pairing completes with the private key never present outside secure hardware | Security review of key-handling code; runtime inspection |
| AC-002.2 | A device whose key is not registered is refused by the agent | Negative integration test |
| AC-002.3 | Certificate mismatch aborts the connection and reports it in plain language | Integration test with altered fingerprint |
| AC-002.4 | User-facing pairing screens contain the approved plain-language wording only | Automated string audit |
| AC-002.5 | Session refresh is single-flight with exactly one retry under concurrent expiry | Concurrency unit test |
| AC-002.6 | A revoked device reaches the unpaired state within one session attempt | Device revocation test |

### 3.1.3 REQ-YCH-003: Secure-Hardware Key Generation and Storage

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-003 |
| **Title** | Secure-Hardware Key Generation and Storage |
| **Priority** | Critical |
| **Verification Method** | Security Review, Device Test |
| **Applies To** | Device Identity Module (all platforms) |

#### 3.1.3.1 Description

The application SHALL generate the device's private key on the phone and store it in the phone's secure hardware — the Secure Enclave on iOS, StrongBox or the Trusted Execution Environment on Android — so that the key cannot be extracted, even by software running on the device.

#### 3.1.3.2 Current State

Implemented: hardware-backed device key generation and storage with platform capability detection, verified on Android devices and in the iOS build. Key material is never persisted to ordinary application storage or to logs.

#### 3.1.3.3 Required State

The device identity SHALL be rooted in secure hardware on every supported device class, with an honest, plain-language fallback message when a device lacks the required hardware capability.

#### 3.1.3.4 Detailed Requirements

**REQ-YCH-003.1 - On-device key generation:**

The private key SHALL be generated inside the secure hardware. Generation SHALL use the strongest hardware-backed protection class available (Secure Enclave on iOS; StrongBox where available, otherwise TEE, on Android).

**REQ-YCH-003.2 - Non-exportable keys:**

The key SHALL be created as non-exportable. There SHALL be no API path, screen, or export format through which the private key material can leave the secure hardware.

**REQ-YCH-003.3 - Capability detection:**

At pairing time the application SHALL detect and record which protection class is in use. The technical detail view SHALL show it to technical users (for example, in the device security details), while everyday screens reference the phone itself in plain language.

**REQ-YCH-003.4 - Key use bound to user presence where configured:**

Key operations used to unlock the application SHALL be bound to the configured user-presence check (biometric or device passcode) when the app lock is enabled.

**REQ-YCH-003.5 - Key destruction on unpair:**

Unpairing or device revocation SHALL remove the device key material from the phone and render the stored session unusable.

**REQ-YCH-003.6 - No key material in logs or exports:**

Diagnostic output, crash reports, chat exports, and backups SHALL NEVER contain private key material or full authentication secrets.

#### 3.1.3.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-003.1 | Key generation on supported hardware reports the expected protection class | Device test on iOS + Android matrix |
| AC-003.2 | No export path for private key material exists | Security review; code search for key egress |
| AC-003.3 | Devices without secure hardware receive an honest plain-language status | Device test on a capability-limited profile |
| AC-003.4 | Unpairing removes key material and invalidates the local session | Device test with storage inspection |
| AC-003.5 | Export and backup artifacts contain no key material | Automated artifact scan |
| AC-003.6 | Logs contain no secrets at any verbosity level | Log capture review |

### 3.1.4 REQ-YCH-004: Application Lock (Biometric / PIN)

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-004 |
| **Title** | Application Lock (Biometric / PIN) |
| **Priority** | High |
| **Verification Method** | Device Test, Code Review |
| **Applies To** | Application Lock (Bloqueo de la aplicación), Ajustes → Seguridad |

#### 3.1.4.1 Description

The application SHALL offer an optional application lock that requires biometric authentication (fingerprint or face) or the device passcode before the interface is shown. The lock is enabled by the user and, once enabled, is enforced at every cold start and on return from background after the configured interval.

#### 3.1.4.2 Current State

Implemented and verified on iOS: the lock is opt-in (default off), prompts only when the user has enabled it, and uses the platform's local authentication. Onboarding reaches pairing without prompting an unconfigured lock.

#### 3.1.4.3 Required State

The lock SHALL remain an explicit user choice with a plain-language explanation of what it protects and what it does not protect, and SHALL fail closed (require the device passcode) when biometrics are unavailable or repeatedly fail.

#### 3.1.4.4 Detailed Requirements

**REQ-YCH-004.1 - Opt-in enablement:**

The application lock SHALL be disabled by default and enabled only by an explicit user action in Settings → Security, with the onboarding flow offering it after pairing as an optional step.

**REQ-YCH-004.2 - Biometric or PIN authentication:**

The lock SHALL use the platform's local authentication so that fingerprint, face recognition, or device passcode are supported according to device capability.

**REQ-YCH-004.3 - Lock enforcement:**

Once enabled, the lock SHALL be enforced on every cold start and whenever the application returns to the foreground after the configured inactivity interval. Protected routes SHALL NOT render content behind the lock.

**REQ-YCH-004.4 - Failure handling:**

After repeated biometric failures or when biometrics are unavailable (for example, no enrolled biometrics and no device passcode), the application SHALL present a clear plain-language path forward and SHALL NOT lock the user out of a recoverable state.

**REQ-YCH-004.5 - Plain-language explanation:**

The enabling screen SHALL state in plain language what the lock does — for example, "Bloquea el acceso a la app en tu teléfono" (EN: "Blocks access to the app on your phone") — and SHALL avoid security jargon.

**REQ-YCH-004.6 - Scope boundary:**

The lock protects access to the application on this phone. It SHALL NOT be presented as protection of the agent server or of data stored on the server.

#### 3.1.4.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-004.1 | Default state is lock disabled; no biometric prompt occurs before the user enables it | Cold-start device test on both platforms |
| AC-004.2 | With the lock enabled, cold start requires authentication before content renders | Device test |
| AC-004.3 | Biometric failure falls back to device passcode behavior as configured | Device test with failed biometrics |
| AC-004.4 | Lock copy matches the approved plain-language catalog | Automated string audit |
| AC-004.5 | Enabling and disabling the lock is recorded in the device security view | Manual inspection |

### 3.1.5 REQ-YCH-005: Inicio — Action-Banner Slider, Action Cards, and Recent Conversations

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-005 |
| **Title** | Inicio — Action-Banner Slider, Action Cards, and Recent Conversations |
| **Priority** | High |
| **Verification Method** | Device Test, UI Review |
| **Applies To** | Inicio (Home) |

#### 3.1.5.1 Description

The Inicio screen SHALL present a hero action-banner slider that auto-rotates suggested actions, four primary action cards — start a conversation, use voice, create a project, link WhatsApp — and a list of recent conversations. All values shown SHALL come from the agent's real data.

#### 3.1.5.2 Current State

Implemented and verified on device: the hero action-banner slider (auto-rotation every 5 seconds plus manual swipe) with real state per banner (for example, the WhatsApp banner reflects the real connection state), the action cards, and recent conversations with previews and usage figures sourced from the agent's conversation history.

#### 3.1.5.3 Required State

Inicio SHALL remain the post-pairing landing screen and the fastest path to the four core actions, with every displayed number and status reflecting live agent data.

#### 3.1.5.4 Detailed Requirements

**REQ-YCH-005.1 - Hero action-banner slider:**

The slider SHALL cycle through action banners automatically every 5 seconds and SHALL respond to manual horizontal swipes. Automatic rotation SHALL pause while the user interacts with the slider and SHALL resume afterwards.

**REQ-YCH-005.2 - Banner state honesty:**

Each banner SHALL reflect real state. The "link WhatsApp" banner SHALL show the real pairing/connection state from the integration, not the mere presence of the plugin configuration.

**REQ-YCH-005.3 - Four action cards:**

Inicio SHALL present exactly these four primary actions: start a conversation, use voice, create a project, and link WhatsApp. Each card SHALL navigate to the corresponding real flow.

**REQ-YCH-005.4 - Recent conversations:**

Inicio SHALL list recent conversations with human-readable titles, previews, and usage figures obtained from the agent's history. Empty and loading states SHALL be honest.

**REQ-YCH-005.5 - Layout integrity:**

No content SHALL be clipped, overlapped, or hidden behind system bars. Touch targets SHALL meet the minimum interactive size (see REQ-YCH-028).

**REQ-YCH-005.6 - Localization:**

All banner and card copy SHALL come from the localization catalog in Spanish (es-EC) and English.

#### 3.1.5.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-005.1 | Banners auto-rotate at 5-second intervals and respond to swipe | Timed device test |
| AC-005.2 | WhatsApp banner state matches the real integration state after a connect/disconnect cycle | Device test with integration toggle |
| AC-005.3 | Each of the four action cards reaches its target flow end-to-end | Navigation test suite |
| AC-005.4 | Recent conversation previews match the agent's stored history | API contract test with live data |
| AC-005.5 | No clipping or overlap at the smallest and largest supported viewport | Visual device test matrix |
| AC-005.6 | All Inicio strings resolve in both languages with no fallback keys visible | Localization parity test |

### 3.1.6 REQ-YCH-006: Conversation List and Management

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-006 |
| **Title** | Conversation List and Management |
| **Priority** | High |
| **Verification Method** | Integration Test, Device Test |
| **Applies To** | Chats (conversation list) |

#### 3.1.6.1 Description

The Chats screen SHALL list the user's conversations with human-readable names and previews, and SHALL support starting a new conversation, pinning, renaming, and deleting conversations, all performed against the agent's real history.

#### 3.1.6.2 Current State

Implemented and verified on device: conversation list backed by the agent's history service, with create, pin, delete, and human-readable naming of conversations.

#### 3.1.6.3 Required State

The list SHALL always reflect server truth, update live while open, and present previews as human sentences — never raw structured data.

#### 3.1.6.4 Detailed Requirements

**REQ-YCH-006.1 - Real history source:**

The list SHALL be populated from the agent's conversation history. Local caching MAY improve perceived speed but SHALL NOT display values that differ from server truth when connected.

**REQ-YCH-006.2 - Conversation lifecycle actions:**

The user SHALL be able to start a new conversation, pin and unpin, rename, and delete a conversation. Deletion SHALL require explicit confirmation and SHALL remove the conversation from the agent's history.

**REQ-YCH-006.3 - Human-readable previews:**

Previews SHALL show the human content of the last exchange. Structured envelopes or machine field names SHALL be unwrapped to their human text before display.

**REQ-YCH-006.4 - Live updates:**

While the list is visible it SHALL reflect new and updated conversations through the live-update channel with a polling fallback.

**REQ-YCH-006.5 - Empty and loading states:**

An empty account SHALL show an inviting plain-language empty state; loading SHALL show an honest progress state.

**REQ-YCH-006.6 - Search and ordering:**

The list SHALL support search across conversation titles and previews and SHALL order conversations by recency, with pinned conversations first.

#### 3.1.6.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-006.1 | List contents match the agent's history service response exactly | API contract test |
| AC-006.2 | Delete removes the conversation server-side after confirmation | Integration test |
| AC-006.3 | Previews contain no raw structured data or machine field names | Automated content scan on rendered list |
| AC-006.4 | New messages appear in the open list within the live-update latency budget | Timed device test |
| AC-006.5 | Search returns matching conversations for titles and message text | Integration test |
| AC-006.6 | Pinned conversations remain at the top across restarts | Device test |

### 3.1.7 REQ-YCH-007: Chat Screen and Streaming Responses

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-007 |
| **Title** | Chat Screen and Streaming Responses |
| **Priority** | Critical |
| **Verification Method** | Integration Test, Device Test |
| **Applies To** | Chat screen |

#### 3.1.7.1 Description

The chat screen SHALL display the conversation transcript and deliver agent responses as a streaming text flow, with live updates while the agent works, a clear indication of generation in progress, and controls to stop generation and to continue the conversation.

#### 3.1.7.2 Current State

Implemented and verified on device: message send and receive over the agent's message interface, streaming responses, live updates over a socket channel with a polling fallback, stop/continue behavior, and preference controls for the presentation of the agent's work.

#### 3.1.7.3 Required State

The chat SHALL present the exchange as readable dialogue, stream agent text as it is generated, and keep the transcript authoritative with respect to the agent's history.

#### 3.1.7.4 Detailed Requirements

**REQ-YCH-007.1 - Streaming presentation:**

Agent responses SHALL stream into the message bubble as they are generated. The message SHALL be visibly marked as in progress until completion and as failed if generation is interrupted.

**REQ-YCH-007.2 - Send and delivery states:**

User messages SHALL show delivery state (sending, sent, failed) with a plain-language retry action on failure. A message that cannot be delivered SHALL NOT be silently discarded.

**REQ-YCH-007.3 - Live updates:**

The transcript SHALL update in real time through the live-update channel (WebSocket), with a polling fallback when the channel is unavailable. Switching between channels SHALL not duplicate or reorder messages.

**REQ-YCH-007.4 - Stop and continue:**

The user SHALL be able to stop generation while it is in progress and to request continuation of an incomplete response.

**REQ-YCH-007.5 - Transcript authority:**

The transcript SHALL reflect the agent's stored history, including messages that arrived while the app was closed.

**REQ-YCH-007.6 - Composer:**

The composer SHALL support text entry, attachments (REQ-YCH-009), voice (REQ-YCH-022), and send. Drafts SHALL be preserved across interruptions of the session.

#### 3.1.7.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-007.1 | Response text appears progressively during generation on both platforms | Timed device test |
| AC-007.2 | Failed sends are visible with a working retry action | Fault-injection device test |
| AC-007.3 | Socket fallback to polling produces no duplicate or reordered messages | Integration test with channel switch |
| AC-007.4 | Stop halts generation; continue resumes the same response | Device test |
| AC-007.5 | Transcript after a cold start matches the agent's history exactly | API contract test |
| AC-007.6 | Composer drafts survive backgrounding and lock | Device test |

### 3.1.8 REQ-YCH-008: Tool-Use Cards and Agent Work Visibility

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-008 |
| **Title** | Tool-Use Cards and Agent Work Visibility |
| **Priority** | High |
| **Verification Method** | Integration Test, UI Review |
| **Applies To** | Chat screen (agent work presentation) |

#### 3.1.8.1 Description

When the agent performs work with tools — for example, running a command in the terminal or editing a file — the chat SHALL present each step as a tool-use card in human-readable form, and SHALL offer a "Trabajo del agente" (EN: "Agent's work") view that shows the sequence of steps at the user's chosen detail level.

#### 3.1.8.2 Current State

Implemented and verified on device: real tool and reasoning steps from the agent's log are rendered as cards, with a simple mode and a step-by-step mode ("Trabajo del agente") and selectable detail levels.

#### 3.1.8.3 Required State

Every tool invocation performed on the user's behalf SHALL be visible in the conversation in human-readable form, with its outcome, at the user's chosen level of detail.

#### 3.1.8.4 Detailed Requirements

**REQ-YCH-008.1 - Human-readable tool cards:**

Each tool-use card SHALL state in plain language what was done (for example, "Se ejecutó un comando en la terminal", EN: "A command was run in the terminal") and its outcome. Machine payloads SHALL be summarized, with full technical output available on demand in a detail area.

**REQ-YCH-008.2 - Step sequence:**

Cards SHALL appear in the order the steps occurred and SHALL indicate success, failure, or partial completion with an honest status.

**REQ-YCH-008.3 - Detail levels:**

The user SHALL be able to choose between a simple presentation (the agent's answer only) and the step-by-step presentation, with selectable detail depth, persisted as a preference.

**REQ-YCH-008.4 - Failure transparency:**

A tool step that fails SHALL show a plain-language reason and its effect on the overall request; the conversation SHALL continue honestly without claiming completed work that did not occur.

**REQ-YCH-008.5 - Consistency with transcripts:**

The steps shown SHALL match the agent's recorded work log; the application SHALL NOT synthesize, omit, or reorder steps.

**REQ-YCH-008.6 - Wording rules:**

Card copy SHALL follow the wording catalog (Appendix A) and SHALL be fully localized in Spanish and English.

#### 3.1.8.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-008.1 | Every tool invocation in a session appears as exactly one card matching the log | Log-to-UI comparison test |
| AC-008.2 | Simple mode and step mode render from the same underlying log items | UI test with mode switch |
| AC-008.3 | Detail-level preference persists across sessions | Device test |
| AC-008.4 | A failed tool step shows a plain-language reason and no false success | Fault-injection integration test |
| AC-008.5 | No raw machine payloads are visible in the default presentation | Automated rendered-content scan |
| AC-008.6 | Card copy resolves in both languages | Localization parity test |

### 3.1.9 REQ-YCH-009: Chat Media and Attachments

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-009 |
| **Title** | Chat Media and Attachments |
| **Priority** | High |
| **Verification Method** | Device Test, Integration Test |
| **Applies To** | Chat screen, media views |

#### 3.1.9.1 Description

The chat SHALL support sending attachments — files, photos, screenshots, and voice notes — and viewing received media: image previews inside the message bubble, a full-screen image viewer, and voice-note playback with its transcript.

#### 3.1.9.2 Current State

Implemented and verified on device: attachment menu with file, photo, screenshot, and voice capture; image preview in the bubble with a full-screen viewer; voice-note playback with the transcript produced by the agent's speech-to-text service.

#### 3.1.9.3 Required State

Media SHALL upload reliably, preview honestly while loading, and never leave a dead or unanswerable message in the transcript.

#### 3.1.9.4 Detailed Requirements

**REQ-YCH-009.1 - Attachment sources:**

The composer SHALL offer file selection, photo library, camera capture (photo and screenshot flow), and voice recording as attachment sources, each requesting permission contextually.

**REQ-YCH-009.2 - Upload states:**

Attachments SHALL show upload progress and an honest failure state with retry. A message whose attachment fails SHALL be marked failed, not silently dropped.

**REQ-YCH-009.3 - Image preview and viewer:**

Images SHALL render as previews inside the message bubble and open in a full-screen viewer supporting pinch zoom and swipe between images in the conversation.

**REQ-YCH-009.4 - Voice notes with transcripts:**

Sent and received voice notes SHALL play back with real audio controls and SHALL display the transcript produced by the speech-to-text service next to the player.

**REQ-YCH-009.5 - No dead sends:**

A voice note that cannot be transcribed SHALL be held with an honest retry action rather than sent as an unreadable attachment; the transcript is the message the agent reads.

**REQ-YCH-009.6 - Media storage path:**

Media exchanged in conversations SHALL reside in the agent's workspace media area under the user's own server; the phone caches display copies only.

#### 3.1.9.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-009.1 | All four attachment sources complete a send round-trip | Device test matrix |
| AC-009.2 | Failed uploads show a retry action and the message is marked failed | Fault-injection device test |
| AC-009.3 | Preview and full-screen viewer render real image bytes from the agent | Device test with visual verification |
| AC-009.4 | Voice note plays and shows the transcript text delivered to the agent | Device test |
| AC-009.5 | Un-transcribed voice notes remain held with a working retry; none are sent unreadable | Fault-injection test |
| AC-009.6 | No media content is written outside the agent's storage and the phone cache | Storage inspection test |

### 3.1.10 REQ-YCH-010: Remote File Browsing and Editing

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-010 |
| **Title** | Remote File Browsing and Editing |
| **Priority** | High |
| **Verification Method** | Integration Test, Device Test |
| **Applies To** | Archivos (Files) |

#### 3.1.10.1 Description

The Archivos screen SHALL expose the agent's workspace as a browsable file tree with breadcrumb navigation and search, and SHALL support viewing and editing text files, creating folders and files, uploading, downloading, renaming, and deleting — all performed on the agent's real workspace.

#### 3.1.10.2 Current State

Implemented and verified on device: workspace tree with breadcrumb and search; upload, download, rename, and delete; file detail view; root selection follows the active project folder when a project is open.

#### 3.1.10.3 Required State

The screen SHALL present the workspace exactly as the agent holds it, with every operation applied to the real files and reflected immediately in the tree.

#### 3.1.10.4 Detailed Requirements

**REQ-YCH-010.1 - Workspace tree:**

The screen SHALL display the folder structure of the active workspace root with folder expansion, breadcrumb navigation to ancestors, and file type indicators.

**REQ-YCH-010.2 - Search:**

Search SHALL find files and folders by name within the active root and SHALL report an honest empty state when nothing matches.

**REQ-YCH-010.3 - View and edit:**

Text files SHALL be viewable and editable on the phone, with save writing back to the agent's workspace. Concurrent modification by the agent SHALL be detected and reported honestly.

**REQ-YCH-010.4 - File operations:**

The user SHALL be able to create folders and files, upload files from the phone, download files to the phone's share/save flow, rename, and delete (with confirmation).

**REQ-YCH-010.5 - Operation feedback:**

Each operation SHALL show progress and an honest success or failure result in plain language, including server-side rejections.

**REQ-YCH-010.6 - Containment:**

Every operation SHALL obey the containment rule of REQ-YCH-011.

#### 3.1.10.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-010.1 | Tree contents match the agent's workspace listing exactly | API contract test |
| AC-010.2 | Edit-and-save round-trip preserves content byte-for-byte except the edit | Integration test |
| AC-010.3 | Upload, download, rename, and delete each complete against real files | Integration test suite |
| AC-010.4 | Concurrent modification is detected and reported without data loss | Concurrency integration test |
| AC-010.5 | Server-side rejection appears as a plain-language failure | Fault-injection test |
| AC-010.6 | Search returns correct matches within the active root only | Integration test |

### 3.1.11 REQ-YCH-011: Workspace Containment

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-011 |
| **Title** | Workspace Containment |
| **Priority** | Critical |
| **Verification Method** | Security Review, Automated Test |
| **Applies To** | Archivos, Projects → Files, all file operations |

#### 3.1.11.1 Description

File operations initiated from the application SHALL remain strictly inside the active root — the agent's configured working directory, or the folder of the active project. No request from the application SHALL address a path above that root.

#### 3.1.11.2 Current State

Implemented and verified: the root is taken from the agent's real configuration (working-directory path) or the project folder; every operation carries a containment guard that rejects paths resolving above the root.

#### 3.1.11.3 Required State

Containment SHALL be enforced on every operation, on both sides of the interface: the application rejects out-of-root requests before sending, and the agent enforces the same boundary on receipt.

#### 3.1.11.4 Detailed Requirements

**REQ-YCH-011.1 - Root resolution:**

The active root SHALL be resolved from real configuration: the project folder when a project is active, otherwise the agent's configured working directory. The displayed root SHALL match the enforced root.

**REQ-YCH-011.2 - Path validation:**

Every file operation (list, read, write, upload, download, rename, delete) SHALL validate the resolved target path against the root and reject traversal attempts (including encoded and symlinked variants) before any request is sent.

**REQ-YCH-011.3 - Server-side enforcement:**

The application SHALL send operations only within the root and SHALL handle server-side rejection of out-of-root operations as a security event, not as a transient error.

**REQ-YCH-011.4 - Project isolation:**

When a project is active, operations SHALL stay within that project's folder even if the general workspace root is broader.

**REQ-YCH-011.5 - Visible boundary:**

The file screen SHALL indicate the current root in plain language so the user always knows which folder they are working in.

**REQ-YCH-011.6 - No silent widening:**

Changing the active root (for example, opening a project) SHALL be an explicit user action and SHALL be reflected immediately in the tree and breadcrumb.

#### 3.1.11.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-011.1 | Traversal attempts (relative, encoded, symlink) are rejected client-side | Automated security test suite |
| AC-011.2 | The agent rejects out-of-root operations sent by any client | Server-side negative test |
| AC-011.3 | Project mode never lists or mutates content outside the project folder | Integration test |
| AC-011.4 | Displayed root always equals the enforced root | UI assertion test |
| AC-011.5 | Root changes occur only through explicit user actions | Navigation test |
| AC-011.6 | No file API call escapes the root across the full test run | Test-run path audit |

### 3.1.12 REQ-YCH-012: Agent Configuration — System Prompt Editing by Section

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-012 |
| **Title** | Agent Configuration — System Prompt Editing by Section |
| **Priority** | Critical |
| **Verification Method** | Integration Test, Code Review |
| **Applies To** | Agente (Agent configuration) |

#### 3.1.12.1 Description

The Agente screen SHALL present the agent's system prompt as organized, editable sections, allow the user to edit each section in place, and save the result so that the concatenation of the sections reproduces the full prompt byte-for-byte. All configuration SHALL be read from and written to the real agent configuration.

#### 3.1.12.2 Current State

Implemented: section cards parsed from the agent's real prompt with byte-identical reassembly on save, section previews rendered as readable prose, and server-backed load and save through the agent's editor interface. Device verification is part of the current QA cycle.

#### 3.1.12.3 Required State

The user SHALL be able to read the agent's instructions as structured sections, edit any section, review the change, and save it to the live agent configuration with an honest confirmation of what changed.

#### 3.1.12.4 Detailed Requirements

**REQ-YCH-012.1 - Section parsing and reassembly:**

The prompt SHALL be presented as sections derived from the real prompt content. Saving SHALL reassemble the sections byte-identically: no characters added, removed, or reordered outside the user's edits.

**REQ-YCH-012.2 - Section editing:**

Each section SHALL open in an editor with the section's full text, word/character count, and position within the whole (for example, "Sección 2 de 6"). Empty sections SHALL show an honest position indicator rather than an ambiguous message.

**REQ-YCH-012.3 - Section previews:**

Section list previews SHALL read as prose: inline markup SHALL be stripped to the first visible line. Raw formatting markers SHALL not appear in previews.

**REQ-YCH-012.4 - Server-backed persistence:**

Load and save SHALL operate on the agent's real configuration. The application SHALL NOT maintain a divergent local copy of the prompt.

**REQ-YCH-012.5 - Change confirmation:**

Saving SHALL show a plain-language confirmation of the applied change and an honest failure state (with the previous content preserved for retry) if the server rejects the write.

**REQ-YCH-012.6 - Plain-language surface:**

Section titles and instructions SHALL follow the wording catalog; technical identifiers SHALL be confined to the technical detail area.

#### 3.1.12.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-012.1 | Reassembly of unchanged sections reproduces the prompt byte-for-byte | Automated round-trip test |
| AC-012.2 | Editing one section changes exactly that section on the server | Integration test |
| AC-012.3 | Previews contain no raw markup or machine field names | Automated rendered-content scan |
| AC-012.4 | Load reflects the agent's current configuration after an external change | Integration test with server-side edit |
| AC-012.5 | Failed save preserves the user's edited content for retry | Fault-injection device test |
| AC-012.6 | Section copy resolves in both languages | Localization parity test |

### 3.1.13 REQ-YCH-013: Tool Policy Configuration

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-013 |
| **Title** | Tool Policy Configuration |
| **Priority** | High |
| **Verification Method** | Integration Test, UI Review |
| **Applies To** | Agente (tool policy) |

#### 3.1.13.1 Description

The Agente screen SHALL let the user review and configure which agent tools are permitted — for example, terminal command execution, file editing, web access, transcription — so that the agent acts only within the boundaries the user has set.

#### 3.1.13.2 Current State

Implemented: tool policy is part of the agent configuration surface, backed by the agent's real configuration service; the current UI lists the available tool capabilities with their effective state.

#### 3.1.13.3 Required State

The user SHALL see, per tool, what it does in plain language and whether it is allowed, and SHALL be able to change that state with an immediate, verifiable effect on the agent's behavior.

#### 3.1.13.4 Detailed Requirements

**REQ-YCH-013.1 - Tool inventory:**

The screen SHALL list the agent's available tools with a plain-language description of each tool's effect (for example, "Ejecutar comandos en la terminal", EN: "Run commands in the terminal").

**REQ-YCH-013.2 - Policy state:**

Each tool SHALL show its current policy state (allowed, restricted, or disabled) as configured on the agent, with no divergence between display and enforcement.

**REQ-YCH-013.3 - Policy changes:**

Changing a tool's policy SHALL write to the agent configuration and SHALL take effect for subsequent agent work, with a plain-language confirmation.

**REQ-YCH-013.4 - Impact awareness:**

Restricting a tool SHALL clearly state the consequence in plain language (for example, that the agent will no longer be able to edit files) before the change is applied.

**REQ-YCH-013.5 - Consistency with tool cards:**

Tool-use cards (REQ-YCH-008) SHALL reflect the same tool identities and policy states shown in this screen.

**REQ-YCH-013.6 - Honest failure:**

When the agent refuses an action because of policy, the chat SHALL explain the refusal in plain language, referencing the policy the user configured.

#### 3.1.13.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-013.1 | Every tool the agent can invoke appears with a plain-language description | Inventory comparison test |
| AC-013.2 | Displayed policy state matches the agent's enforced configuration | Integration test |
| AC-013.3 | Disabling a tool prevents its use in the next agent action | Behavioral integration test |
| AC-013.4 | Impact message appears before every restriction change | UI review |
| AC-013.5 | Refusals due to policy are explained in the chat | Behavioral integration test |
| AC-013.6 | Tool copy resolves in both languages | Localization parity test |

### 3.1.14 REQ-YCH-014: Model Selection and Provider / API-Key Configuration

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-014 |
| **Title** | Model Selection and Provider / API-Key Configuration |
| **Priority** | Critical |
| **Verification Method** | Integration Test, Security Review |
| **Applies To** | Ajustes → Modelos y claves (Models and keys) |

#### 3.1.14.1 Description

The Models screen SHALL let the user select the model used by the agent, configure model parameters, and manage provider credentials, with search and filters over the available configurations and honest status indicators for each credential.

#### 3.1.14.2 Current State

Implemented and verified: model presets and configuration read from and written to the agent's model configuration service; search, filters, and real key status indicators are in place.

#### 3.1.14.3 Required State

The user SHALL be able to choose and tune the model configuration that the agent actually uses, and SHALL always see whether each credential is present and working, without ever exposing secret values in the interface.

#### 3.1.14.4 Detailed Requirements

**REQ-YCH-014.1 - Model selection:**

The screen SHALL list the model configurations available on the agent with their provider and characteristics, and SHALL allow selecting the active configuration.

**REQ-YCH-014.2 - Parameter configuration:**

Supported model parameters SHALL be editable with validated input ranges, and SHALL persist to the agent configuration.

**REQ-YCH-014.3 - Credential management:**

The user SHALL be able to add, replace, and remove provider credentials. Secret values SHALL be write-only: the interface SHALL show presence and status (for example, "Configurada", EN: "Configured"), never the secret itself.

**REQ-YCH-014.4 - Status honesty:**

Each credential SHALL show a real status derived from the agent's configuration and last use; unknown states SHALL be presented as unknown, not as success.

**REQ-YCH-014.5 - Search and filters:**

The list SHALL support search by name/provider and filters by provider and status.

**REQ-YCH-014.6 - Change effect:**

Changing the active model configuration SHALL affect subsequent agent responses, and the chat MAY indicate the model in the technical detail area.

#### 3.1.14.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-014.1 | Selected model configuration is the one used by the agent for the next response | Behavioral integration test |
| AC-014.2 | Invalid parameter values are rejected with a plain-language message | UI validation test |
| AC-014.3 | No secret value is ever rendered, logged, or exported | Security review + rendered-content scan |
| AC-014.4 | Status indicators match the agent's real credential state | Integration test |
| AC-014.5 | Search and filters return correct subsets | UI test |
| AC-014.6 | Screen copy resolves in both languages | Localization parity test |

### 3.1.15 REQ-YCH-015: Knowledge Base

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-015 |
| **Title** | Knowledge Base |
| **Priority** | Medium |
| **Verification Method** | Integration Test, Device Test |
| **Applies To** | Conocimiento (Knowledge) |

#### 3.1.15.1 Description

The Knowledge screen SHALL present the agent's knowledge base as organized content the user can browse by folder, search, and extend through import, so the agent can draw on material the user has deliberately provided.

#### 3.1.15.2 Current State

Implemented and verified on device: knowledge browsing with subfolders, search, and import, all backed by the agent's memory/knowledge service.

#### 3.1.15.3 Required State

The knowledge base SHALL be fully manageable from the phone against the agent's real store, with honest states for indexing and search.

#### 3.1.15.4 Detailed Requirements

**REQ-YCH-015.1 - Browse and search:**

The screen SHALL list knowledge content grouped by folder with search across titles and content, returning results from the agent's real index.

**REQ-YCH-015.2 - Import:**

The user SHALL be able to import content (files from the phone or from the workspace) into the knowledge base, with progress and an honest result.

**REQ-YCH-015.3 - Manage:**

The user SHALL be able to rename, move, and delete knowledge items with confirmation, applied to the agent's store.

**REQ-YCH-015.4 - Honest indexing states:**

When the agent is processing imported content, the screen SHALL show a plain-language processing state rather than claiming readiness.

**REQ-YCH-015.5 - Provenance visibility:**

Each knowledge item SHALL show its origin (imported from the phone, from the workspace, or created in the app) and its last-modified time.

**REQ-YCH-015.6 - Plain-language surface:**

Item and folder copy SHALL follow the wording catalog and be fully localized.

#### 3.1.15.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-015.1 | Browse and search results match the agent's knowledge service | API contract test |
| AC-015.2 | Imported items appear in the agent's store and are retrievable | Integration test |
| AC-015.3 | Delete removes items from the agent's store | Integration test |
| AC-015.4 | Processing states are honest until the agent confirms readiness | Behavioral test |
| AC-015.5 | Origin and timestamp are displayed per item | UI review |
| AC-015.6 | Screen copy resolves in both languages | Localization parity test |

### 3.1.16 REQ-YCH-016: Memory Management

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-016 |
| **Title** | Memory Management |
| **Priority** | Medium |
| **Verification Method** | Integration Test, Device Test |
| **Applies To** | Memoria (Memory) |

#### 3.1.16.1 Description

The Memory screen SHALL let the user see what the agent remembers, search it, and correct it: create, update, delete, and bulk-manage memory entries stored on the agent.

#### 3.1.16.2 Current State

Implemented and verified on device: memory search, create, update, delete, and bulk operations against the agent's memory service, with an honest fix applied to entry creation on the server.

#### 3.1.16.3 Required State

Memory SHALL be transparent and controllable: the user can always find, correct, or remove what the agent retains.

#### 3.1.16.4 Detailed Requirements

**REQ-YCH-016.1 - Memory listing and search:**

The screen SHALL list memory entries with search across content, sourced from the agent's memory service.

**REQ-YCH-016.2 - Create and edit:**

The user SHALL be able to create new entries and edit existing ones; changes SHALL be written to the agent's store and reflected in subsequent agent work.

**REQ-YCH-016.3 - Delete and bulk operations:**

The user SHALL be able to delete single entries and to run bulk operations (for example, delete multiple selected entries) with explicit confirmation.

**REQ-YCH-016.4 - Correction as a first-class action:**

The screen SHALL present correction (update) as a primary action, since correcting what the agent remembers is a core user right (see REQ-YCH-026).

**REQ-YCH-016.5 - Honest states:**

Loading, empty, and failure states SHALL be honest and localized; a failed write SHALL preserve the user's input for retry.

**REQ-YCH-016.6 - Plain-language surface:**

Entry metadata and actions SHALL follow the wording catalog and be fully localized.

#### 3.1.16.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-016.1 | Listing and search match the agent's memory service | API contract test |
| AC-016.2 | Created and edited entries persist and influence subsequent agent answers | Integration test |
| AC-016.3 | Deletes (single and bulk) remove entries from the agent's store | Integration test |
| AC-016.4 | Failed writes preserve input and show retry | Fault-injection device test |
| AC-016.5 | Empty and loading states are honest and localized | UI review |
| AC-016.6 | Screen copy resolves in both languages | Localization parity test |

### 3.1.17 REQ-YCH-017: Agenda and Scheduled Tasks

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-017 |
| **Title** | Agenda and Scheduled Tasks |
| **Priority** | High |
| **Verification Method** | Integration Test, Device Test |
| **Applies To** | Agenda |

#### 3.1.17.1 Description

The Agenda screen SHALL let the user create, edit, and delete scheduled tasks that the agent runs on their behalf, trigger a task immediately, and review the results of past runs.

#### 3.1.17.2 Current State

Implemented and verified on device: task creation and editing, run-now, and deletion against the agent's scheduler service, with task results visible in the app.

#### 3.1.17.3 Required State

Scheduled work SHALL be fully manageable from the phone, with every task showing its real schedule, its real next run, and the honest outcome of its last run.

#### 3.1.17.4 Detailed Requirements

**REQ-YCH-017.1 - Task lifecycle:**

The user SHALL be able to create a task (with a plain-language description, schedule, and instructions), edit it, pause/resume it, and delete it with confirmation.

**REQ-YCH-017.2 - Schedule definition:**

Schedules SHALL support recurring intervals and specific times, shown to the user in plain language (for example, "Todos los días a las 9:00", EN: "Every day at 9:00").

**REQ-YCH-017.3 - Run now:**

Each task SHALL offer an immediate run action, with the run's outcome shown as soon as the agent reports it.

**REQ-YCH-017.4 - Run history and outcomes:**

Each task SHALL show its next scheduled run and the outcome of its last run, including failures with a plain-language reason.

**REQ-YCH-017.5 - Notification hand-off:**

Task completions SHALL be reported through the notification surface (REQ-YCH-018) according to the user's preferences.

**REQ-YCH-017.6 - Honest scheduling states:**

When the scheduler on the agent is unavailable or a schedule cannot be honored, the screen SHALL say so plainly instead of implying the task is active.

#### 3.1.17.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-017.1 | Created tasks appear on the agent's scheduler and run at the defined time | Integration test with scheduler |
| AC-017.2 | Run-now triggers a real agent run and reports its outcome | Integration test |
| AC-017.3 | Schedules render in plain language in both languages | Localization parity test |
| AC-017.4 | Failed runs show a plain-language reason | Fault-injection test |
| AC-017.5 | Task completions reach the notification surface | Integration test |
| AC-017.6 | Unavailable scheduler states are reported honestly | Fault-injection test |

### 3.1.18 REQ-YCH-018: Notifications

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-018 |
| **Title** | Notifications |
| **Priority** | High |
| **Verification Method** | Integration Test, Device Test |
| **Applies To** | Notificaciones, Ajustes → Sistema |

#### 3.1.18.1 Description

The application SHALL present the agent's notifications — task results, agent notices, integration events — in a dedicated notifications view and as contextual banners, with read/clear management and user-configurable preferences per notification type.

#### 3.1.18.2 Current State

Implemented and verified on device: notification history with fetch, mark-read, and clear; contextual banners placed in the Notifications screen and the Settings → System area only (never on Inicio). Per-type notification preferences are specified here for the next release.

#### 3.1.18.3 Required State

All agent-originated notices SHALL be reachable, readable, and controllable by the user, with per-type preferences governing what is shown and where.

#### 3.1.18.4 Detailed Requirements

**REQ-YCH-018.1 - Notification history:**

The notifications view SHALL list the agent's notifications in reverse chronological order with type, title, plain-language body, and time.

**REQ-YCH-018.2 - Read and clear management:**

The user SHALL be able to mark notifications read and clear them individually or all at once, applied to the agent's store.

**REQ-YCH-018.3 - Contextual banners:**

Transient notices SHALL appear as banners in the Notifications screen and the Settings → System area only, consistent with the approved placement rules.

**REQ-YCH-018.4 - Per-type preferences:**

The user SHALL be able to configure, per notification type, whether the notice appears as a banner, appears in the history, or is suppressed, and whether the phone raises a system notification.

**REQ-YCH-018.5 - System notification permission:**

The application SHALL request the operating-system notification permission contextually and SHALL degrade gracefully to in-app notifications when it is denied.

**REQ-YCH-018.6 - Honest content:**

Notification bodies SHALL use the wording catalog and SHALL never contain raw payloads or technical identifiers.

#### 3.1.18.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-018.1 | History matches the agent's notification store | API contract test |
| AC-018.2 | Mark-read and clear apply to the agent's store | Integration test |
| AC-018.3 | Banners appear only in the approved locations | UI placement test |
| AC-018.4 | Per-type preferences govern delivery exactly as configured | Behavioral test per type |
| AC-018.5 | Permission denial yields working in-app notifications | Device test with denied permission |
| AC-018.6 | Notification copy contains no raw payloads | Automated rendered-content scan |

### 3.1.19 REQ-YCH-019: Device Management and Revocation

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-019 |
| **Title** | Device Management and Revocation |
| **Priority** | High |
| **Verification Method** | Integration Test, Security Review |
| **Applies To** | Ajustes → Dispositivos (Devices) |

#### 3.1.19.1 Description

The Devices screen SHALL show every device paired with the agent, present its security posture in plain language with technical detail available on demand, and allow the user to revoke any device — including the current one — so it loses access immediately.

#### 3.1.19.2 Current State

Implemented and verified: device list with human-readable security summaries, a collapsible technical detail area, and working revocation ("Desvincular") that tears down the pairing on the agent and the device.

#### 3.1.19.3 Required State

The user SHALL always be able to answer "which phones can reach my agent?" and act on the answer in one step.

#### 3.1.19.4 Detailed Requirements

**REQ-YCH-019.1 - Device inventory:**

The screen SHALL list every paired device with a human-readable name, platform, pairing date, and last-seen time.

**REQ-YCH-019.2 - Security posture in plain language:**

Each device SHALL show a plain-language security summary (for example, "Conexión segura activa", EN: "Secure connection active"), with the protection class and key details available in a collapsible technical area for technical users.

**REQ-YCH-019.3 - Revocation:**

The user SHALL be able to revoke ("Desvincular") any device with explicit confirmation. Revocation SHALL remove the device's authorization on the agent and clear its local session and key material.

**REQ-YCH-019.4 - Self-revocation:**

Revoking the current device SHALL be permitted and SHALL return that device to the unpaired state with a plain-language explanation.

**REQ-YCH-019.5 - Revocation propagation:**

A revoked device SHALL be refused on its next session attempt and SHALL present the reason in plain language.

**REQ-YCH-019.6 - No secret exposure:**

The screen SHALL NOT display key material or full authentication secrets; only derived, human-readable identifiers and status.

#### 3.1.19.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-019.1 | Device list matches the agent's paired-device registry | API contract test |
| AC-019.2 | Security summaries are plain language; technical detail is collapsed by default | UI review + string audit |
| AC-019.3 | Revocation removes access within one session attempt | Revocation integration test |
| AC-019.4 | Self-revocation returns the device to the unpaired state | Device test |
| AC-019.5 | Revoked device shows a plain-language refusal | Device test |
| AC-019.6 | No secrets are rendered on the screen | Rendered-content scan |

### 3.1.20 REQ-YCH-020: Integrations — WhatsApp and Messaging Channels

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-020 |
| **Title** | Integrations — WhatsApp and Messaging Channels |
| **Priority** | High |
| **Verification Method** | Integration Test, Device Test |
| **Applies To** | Integraciones |

#### 3.1.20.1 Description

The Integrations screen SHALL let the user connect the agent to WhatsApp and other messaging channels (for example, Telegram and email), configure each channel, and verify the connection with a real connection test.

#### 3.1.20.2 Current State

Implemented: WhatsApp pairing (QR, connect, bridge) and channel configuration for additional channels, backed by the real plugin configuration on the agent; connection state shown on Inicio reflects the real connection test result. Device verification is part of the current QA cycle.

#### 3.1.20.3 Required State

Each channel SHALL be configurable and verifiable from the phone, with status that reflects the real bridge state — never the mere presence of configuration.

#### 3.1.20.4 Detailed Requirements

**REQ-YCH-020.1 - Channel configuration:**

Each supported channel SHALL offer its configuration form (credentials, target, options) written to the agent's plugin configuration.

**REQ-YCH-020.2 - WhatsApp pairing:**

The WhatsApp channel SHALL support the provider's QR-based pairing and connection flow, presented in plain language with step guidance.

**REQ-YCH-020.3 - Connection testing:**

Each channel SHALL offer a test action whose result is the real connection state, and the connection state shown elsewhere in the app (for example, the Inicio banner) SHALL be derived from that test result.

**REQ-YCH-020.4 - Enable and disable:**

The user SHALL be able to enable and disable a channel, with the effect applied to the agent's plugin state and reflected in the UI immediately.

**REQ-YCH-020.5 - Honest status:**

Status indicators SHALL distinguish at least: not configured, configured but unverified, connected, and failing — with plain-language explanations for the failing state.

**REQ-YCH-020.6 - Privacy notice:**

The screen SHALL state plainly that messages exchanged through a channel pass through the channel provider, so the user understands the data path (see REQ-YCH-026).

#### 3.1.20.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-020.1 | Channel configuration round-trips through the agent's plugin config | Integration test |
| AC-020.2 | WhatsApp pairing completes end-to-end on a real account | Device test |
| AC-020.3 | Test action result equals the state shown on Inicio | Behavioral test |
| AC-020.4 | Enable/disable takes effect on the agent immediately | Integration test |
| AC-020.5 | All four status states are distinguishable and honestly derived | UI review + state test |
| AC-020.6 | Privacy notice copy follows the wording catalog | String audit |

### 3.1.21 REQ-YCH-021: Project Workspaces and Git Import

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-021 |
| **Title** | Project Workspaces and Git Import |
| **Priority** | High |
| **Verification Method** | Integration Test, Device Test |
| **Applies To** | Proyectos (Projects) |

#### 3.1.21.1 Description

The Projects screen SHALL let the user organize work into project workspaces, each with its own files and its own agent instructions, and create projects from scratch, by duplication, or by importing a git repository. Opening a project SHALL root the Files screen in that project's folder.

#### 3.1.21.2 Current State

Implemented and verified on device: project list with honest empty state; creation/editing wizard operating on the agent's real project data; project detail with status chips, activate/deactivate, and deletion with confirmation; git import by repository URL with optional access credential; project-aware file browsing.

#### 3.1.21.3 Required State

Projects SHALL be the unit of organized work: separate files, separate instructions, explicit activation, and a clear link to the Files screen.

#### 3.1.21.4 Detailed Requirements

**REQ-YCH-021.1 - Project list:**

The screen SHALL list the agent's projects with name, purpose, status (active or inactive), and recent activity, sourced from the agent's project service.

**REQ-YCH-021.2 - Create and edit:**

A wizard SHALL create and edit projects using the agent's real project fields (name, description, instructions, and settings), with validation and plain-language guidance.

**REQ-YCH-021.3 - Duplicate:**

The user SHALL be able to duplicate an existing project as the basis for a new one.

**REQ-YCH-021.4 - Git import:**

The user SHALL be able to import a project from a git repository by URL, with an optional access credential used transiently for the clone and never persisted in the application beyond the operation.

**REQ-YCH-021.5 - Activation and project context:**

Activating a project SHALL make its folder the root of the Files screen (REQ-YCH-011) and its instructions the agent's working context, until it is deactivated.

**REQ-YCH-021.6 - Deletion:**

Project deletion SHALL require explicit confirmation and SHALL remove the project from the agent's registry according to the agent's retention behavior.

**REQ-YCH-021.7 - Honest states:**

Empty, loading, and failure states SHALL be honest; a failed import SHALL report the reason (for example, unreachable repository, invalid credential) in plain language.

#### 3.1.21.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-021.1 | Project list matches the agent's project service | API contract test |
| AC-021.2 | Created and edited projects persist on the agent with the entered values | Integration test |
| AC-021.3 | Duplication produces an independent project | Integration test |
| AC-021.4 | Git import clones a real repository; the credential is not retained by the app | Integration test + storage inspection |
| AC-021.5 | Active project roots the Files screen in its folder | Device test |
| AC-021.6 | Deletion requires confirmation and removes the project | Integration test |
| AC-021.7 | Import failures report a plain-language reason | Fault-injection test |

### 3.1.22 REQ-YCH-022: Voice Capture, Transcription, and Voice Output

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-022 |
| **Title** | Voice Capture, Transcription, and Voice Output |
| **Priority** | High |
| **Verification Method** | Device Test, Integration Test |
| **Applies To** | Voz (Voice), chat composer |

#### 3.1.22.1 Description

The application SHALL support the full voice journey: capture the user's voice as a voice note sent directly into the conversation or as dictation into the message draft, transcribe it through the agent's speech-to-text service, and play back the agent's spoken replies through text-to-speech — with honest model states throughout.

#### 3.1.22.2 Current State

Implemented and verified on Android: voice-note recording with real level and duration feedback, transcription through the agent's speech-to-text service with the transcript delivered as the message, dictation into the draft, and playback of received voice notes. Text-to-speech replies are available from the agent's synthesis service. Model warm-up states are presented honestly with retry. iOS device verification is scheduled on physical hardware.

#### 3.1.22.3 Required State

The voice journey SHALL be a single, dependable path: record → transcribe → the agent receives the transcript as the message; when transcription is not possible, the note is held with an honest retry, never sent unreadable.

#### 3.1.22.4 Detailed Requirements

**REQ-YCH-022.1 - Voice note capture:**

The composer microphone SHALL record a voice note with real-time duration and level feedback, a slide-to-cancel gesture, and a stop action that sends the note directly into the conversation.

**REQ-YCH-022.2 - Transcription as the message:**

The transcript produced by the agent's speech-to-text service SHALL be the message the agent reads; the voice note accompanies it as media.

**REQ-YCH-022.3 - Dictation:**

Long-press on the microphone SHALL dictate into the message draft without sending, so the user can review and edit before sending.

**REQ-YCH-022.4 - Honest model states and retry:**

While the speech model is preparing, the application SHALL show a plain-language state (for example, "Preparando el modelo de voz…", EN: "Preparing the voice model…") with a retry action; a single retry on transient failure SHALL be automatic where safe.

**REQ-YCH-022.5 - No dead sends:**

A note that cannot be transcribed SHALL be held with an honest "Reintentar" (EN: "Retry") action and SHALL NOT reach the agent as an unreadable attachment.

**REQ-YCH-022.6 - Spoken replies (text-to-speech):**

The user SHALL be able to play the agent's replies aloud through the agent's synthesis service, with standard playback controls.

**REQ-YCH-022.7 - Permission handling:**

Microphone permission SHALL be requested contextually; denial SHALL offer a plain-language explanation and an "open settings" action when the system allows re-asking.

**REQ-YCH-022.8 - Language hint:**

The application SHALL pass the interface locale as the spoken-language hint to the transcription service so short utterances transcribe reliably.

#### 3.1.22.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-022.1 | Record → send delivers a voice note with the correct transcript to the agent | Device test round-trip |
| AC-022.2 | Transcribed text is exactly the message the agent receives | API contract test |
| AC-022.3 | Dictation fills the draft without sending | Device test |
| AC-022.4 | Model warm-up shows the plain-language state and retry works | Device test on cold model |
| AC-022.5 | Un-transcribed notes are held with retry; zero unreadable sends in the test run | Fault-injection test |
| AC-022.6 | Spoken replies play with working controls | Device test |
| AC-022.7 | Permission denial shows explanation and settings action | Device test with denied permission |
| AC-022.8 | Locale hint is passed to the transcription service | Wire-contract unit test |

### 3.1.23 REQ-YCH-023: Bilingual Localization (es-EC / EN)

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-023 |
| **Title** | Bilingual Localization (es-EC / EN) |
| **Priority** | Critical |
| **Verification Method** | Automated Test, Manual Review |
| **Applies To** | All screens and surfaces |

#### 3.1.23.1 Description

The application SHALL be fully bilingual, with Spanish (es-EC) as the primary language and English as a complete parallel interface. All user-visible text SHALL come from the localization catalog, and both languages SHALL be maintained in key parity.

#### 3.1.23.2 Current State

Implemented: a localization catalog with Spanish and English entries covering the interface, automated tests asserting key parity and brand-wording rules, and a language selector in Settings → Interface. The remaining work is the final per-screen sweep at device QA.

#### 3.1.23.3 Required State

At release, 100% of user-visible strings SHALL resolve through the catalog in both languages, with no hard-coded interface literals and no untranslated keys visible to users.

#### 3.1.23.4 Detailed Requirements

**REQ-YCH-023.1 - Catalog-driven text:**

Every user-visible string — screen text, buttons, alerts, empty states, error messages, accessibility labels, and system-facing notification text — SHALL be resolved through the localization catalog. Hard-coded interface literals SHALL NOT be committed.

**REQ-YCH-023.2 - Key parity:**

The Spanish and English catalogs SHALL contain the same key set. The automated test suite SHALL fail on any missing or extra key.

**REQ-YCH-023.3 - Language selection:**

The user SHALL be able to switch between "Español" and "English" in Settings → Interface, with the choice persisted and applied immediately without restart.

**REQ-YCH-023.4 - Locale-aware content:**

Dates, numbers, and relative times SHALL be formatted for the selected locale. The interface locale SHALL also inform the agent where relevant (for example, the spoken-language hint of REQ-YCH-022.8).

**REQ-YCH-023.5 - Quality of Spanish:**

Spanish copy SHALL follow es-EC usage and the wording catalog (Appendix A), including the brand and role terminology rules of §1.2.3.

**REQ-YCH-023.6 - Exported artifacts:**

User-visible text in exported artifacts (for example, backup file names) SHALL follow the brand and language rules.

#### 3.1.23.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-023.1 | Zero hard-coded interface literals in screens and features | Automated source scan in CI |
| AC-023.2 | ES/EN catalogs have identical key sets | Automated parity test |
| AC-023.3 | Language switch applies immediately and persists across restarts | Device test |
| AC-023.4 | Dates and numbers follow the selected locale | UI review per locale |
| AC-023.5 | Wording catalog compliance (brand, role terms, plain language) | Automated string audit |
| AC-023.6 | Exported artifact names follow the brand rules | Artifact inspection |

### 3.1.24 REQ-YCH-024: Settings — Interface and Preferences

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-024 |
| **Title** | Settings — Interface and Preferences |
| **Priority** | High |
| **Verification Method** | Device Test, UI Review |
| **Applies To** | Ajustes, Ajustes → Interfaz |

#### 3.1.24.1 Description

The Settings area SHALL give access to all administrative surfaces — interface, models and keys, agent configuration, knowledge, memory, agenda, notifications, devices, integrations, and export — and the Interface screen SHALL control theme, layout width, chat detail level, content visibility, and language.

#### 3.1.24.2 Current State

Implemented and verified: the Settings hub links to all administrative screens; Interface preferences (theme with light/dark modes, chat width, detail level, content visibility) are persisted locally and applied live; the language selector is present and working.

#### 3.1.24.3 Required State

Every preference SHALL take effect immediately, persist across restarts, and behave consistently across both platforms, including system-bar and safe-area handling.

#### 3.1.24.4 Detailed Requirements

**REQ-YCH-024.1 - Settings hub:**

Ajustes SHALL present entries for Interface, Models and keys, Agent configuration, Knowledge, Memory, Agenda, Notifications, Devices, Integrations, and Export, each reaching its real screen.

**REQ-YCH-024.2 - Theme:**

The interface SHALL offer light and dark themes and follow the system setting by default; the selected theme SHALL apply to every screen, sheet, and dialog.

**REQ-YCH-024.3 - Layout and density:**

The user SHALL be able to set the chat content width and the detail level of agent work presentation, applied immediately.

**REQ-YCH-024.4 - Content visibility:**

The user SHALL be able to hide or show content categories (for example, previews in lists) consistently across the app.

**REQ-YCH-024.5 - Persistence and application:**

All preferences SHALL persist locally on the phone and SHALL be applied on every launch without user intervention.

**REQ-YCH-024.6 - Safe-area integrity:**

Settings screens SHALL respect system bars and safe areas; no content SHALL be hidden behind the status bar or the system navigation bar.

#### 3.1.24.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-024.1 | Every settings entry reaches its target screen | Navigation test suite |
| AC-024.2 | Theme change applies to all screens, sheets, and dialogs | Visual device test |
| AC-024.3 | Width and detail preferences apply immediately | UI test |
| AC-024.4 | Visibility preference is honored across lists | UI test |
| AC-024.5 | Preferences persist across cold starts | Device test |
| AC-024.6 | No content under system bars on any settings screen | Visual device matrix |

### 3.1.25 REQ-YCH-025: Data Export and Backup

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-025 |
| **Title** | Data Export and Backup |
| **Priority** | Medium |
| **Verification Method** | Integration Test, Device Test |
| **Applies To** | Ajustes → Exportar (Export) |

#### 3.1.25.1 Description

The Export screen SHALL let the user export individual conversations and generate a full backup archive of the agent's data, so the user can hold a personal copy of their own information and move it as they wish.

#### 3.1.25.2 Current State

Implemented and verified: conversation export produces a structured export file saved to the device; backup generation streams a real archive from the agent and is offered to the user through the platform share/save flow.

#### 3.1.25.3 Required State

Exports SHALL contain the user's real data in portable, documented formats, generated by the agent and delivered to the user's control.

#### 3.1.25.4 Detailed Requirements

**REQ-YCH-025.1 - Conversation export:**

The user SHALL be able to export a conversation as a structured file containing the full transcript and its metadata, saved to the device or shared through the platform flow.

**REQ-YCH-025.2 - Full backup archive:**

The user SHALL be able to generate a backup archive of the agent's data, streamed from the agent and named according to the brand rules of the wording catalog.

**REQ-YCH-025.3 - Progress and integrity:**

Export and backup SHALL show progress and an honest completion or failure result; generated archives SHALL be complete and readable.

**REQ-YCH-025.4 - No secret material:**

Exports and backups SHALL NOT contain device key material or authentication secrets (REQ-YCH-003.6).

**REQ-YCH-025.5 - Portability support:**

Export formats SHALL be documented in the appendices of the product documentation and SHALL support the data-subject rights of REQ-YCH-026 (access and portability).

**REQ-YCH-025.6 - User control of destination:**

Exported files SHALL be delivered to user-controlled destinations (device storage, platform share targets); the application SHALL NOT copy them to any third-party service.

#### 3.1.25.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-025.1 | Conversation export contains the complete transcript and metadata | Export content inspection |
| AC-025.2 | Backup archive streams from the agent and opens as a complete archive | Integration test |
| AC-025.3 | Progress and honest completion/failure states appear during generation | Device test |
| AC-025.4 | Archives contain no key material or secrets | Automated artifact scan |
| AC-025.5 | Export format documentation is current | Documentation review |
| AC-025.6 | Exported files reach only user-selected destinations | Device test |

## 3.2 Non-Functional Requirements

This section contains the non-functional requirements REQ-YCH-026 through REQ-YCH-030, followed by the measurable non-functional target tables. Internationalization quality requirements live with REQ-YCH-023; performance, availability, maintainability, and portability targets are tabulated in §3.2.6 through §3.2.9.

### 3.2.1 REQ-YCH-026: Data Privacy and Data Sovereignty (LOPDP)

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-026 |
| **Title** | Data Privacy and Data Sovereignty (LOPDP) |
| **Priority** | Critical |
| **Verification Method** | Privacy Review, Security Review, Code Review |
| **Applies To** | Whole application |

#### 3.2.1.1 Description

The application SHALL process personal data in accordance with the LOPDP (Ecuador, 2021) and with GDPR principles as best practice: data minimization, purpose limitation, user sovereignty over data, and proactive accountability. Conversation content, files, knowledge, memory, and configuration SHALL reside on the user's own agent server; the application SHALL transmit to third parties no conversation content.

#### 3.2.1.2 Current State

Implemented: all content features are server-backed against the user's own agent; the application maintains no vendor-operated cloud account for user content; export and deletion tools are in place; the device and session handling avoid storing content outside the agent and the phone cache. The full data-protection statement is maintained in [PROJ-4].

#### 3.2.1.3 Required State

The application SHALL act as an access channel to the user's own data, collect only what is necessary to operate, and make every data-subject right exercisable from the product itself.

#### 3.2.1.4 Detailed Requirements

**REQ-YCH-026.1 - Data location:**

Conversation content, attachments, files, knowledge, memory, agenda, and agent configuration SHALL be stored on the user's agent server. The phone SHALL cache only what is necessary for display and resilience.

**REQ-YCH-026.2 - Data minimization:**

The application SHALL collect only the data required to operate (device identity, session state, preferences). It SHALL NOT collect analytics on conversation content and SHALL NOT include conversation content in any diagnostic output.

**REQ-YCH-026.3 - Purpose limitation:**

Data processed by the application SHALL be used solely to provide the features the user invokes, and for nothing else.

**REQ-YCH-026.4 - Data-subject rights support:**

The application SHALL support exercising access (export, REQ-YCH-025), rectification and updating (memory and knowledge editing, REQ-YCH-016 and REQ-YCH-015), opposition (preference and integration controls, REQ-YCH-018 and REQ-YCH-020), portability (export formats, REQ-YCH-025), and deletion (conversation, project, memory, knowledge deletion and device revocation, REQ-YCH-006, 015, 016, 019, 021).

**REQ-YCH-026.5 - Transparency:**

The application SHALL present a plain-language privacy statement describing what data exists, where it lives, and how to exercise rights, accessible from Settings.

**REQ-YCH-026.6 - Third-party paths:**

Where a user enables a third-party channel (for example, WhatsApp) or a third-party model provider, the application SHALL disclose in plain language that content passes through that provider, before the integration is enabled (REQ-YCH-020.6).

**REQ-YCH-026.7 - Retention control:**

Deletion actions SHALL remove data from the agent's store, and the application SHALL expose retention-relevant actions (delete conversation, clear notifications, remove memory, remove knowledge, revoke device) in every area that creates such data.

**REQ-YCH-026.8 - Cross-border posture:**

Because the agent is self-hosted under the user's control, the application SHALL NOT move personal data across borders on its own; where the user's configuration (model providers, channels) implies international transfer, the application SHALL disclose it under REQ-YCH-026.6.

#### 3.2.1.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-026.1 | All content features round-trip exclusively with the user's agent | Network capture review |
| AC-026.2 | No conversation content appears in analytics, logs, or crash output | Log and telemetry scan |
| AC-026.3 | Each data-subject right has a working product path | Rights walkthrough test |
| AC-026.4 | Privacy statement is reachable from Settings and matches this requirement set | Documentation review |
| AC-026.5 | Third-party disclosure appears before each integration is enabled | UI test per integration |
| AC-026.6 | Deletion actions remove data from the agent's store | Integration test per surface |

### 3.2.2 REQ-YCH-027: Information Security Hardening (ISO/IEC 27001 Alignment)

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-027 |
| **Title** | Information Security Hardening (ISO/IEC 27001 Alignment) |
| **Priority** | Critical |
| **Verification Method** | Security Review, Automated Test |
| **Applies To** | Whole application |

#### 3.2.2.1 Description

The application SHALL implement and maintain the security controls within its scope — cryptographic key management, transport protection, access control, secure storage, and logging discipline — mapped to ISO/IEC 27001:2022 Annex A control families A.5 through A.8 as recorded in [PROJ-2]. This mapping is an alignment statement, not a certification claim.

#### 3.2.2.2 Current State

Implemented: hardware-backed key management (REQ-YCH-003), TLS-protected transport with certificate verification (REQ-YCH-002), device-level access control with revocation (REQ-YCH-019), opt-in app lock (REQ-YCH-004), and a log hygiene rule enforced by automated tests. The Annex A mapping document is current.

#### 3.2.2.3 Required State

Every security-relevant behavior SHALL be enforced in code, verified by test, and recorded in the Annex A mapping with an honest status.

#### 3.2.2.4 Detailed Requirements

**REQ-YCH-027.1 - Cryptographic key management:**

Device keys SHALL be generated, stored, used, and destroyed inside secure hardware (REQ-YCH-003). Cryptographic material SHALL NEVER be exported, logged, or included in any artifact leaving the device.

**REQ-YCH-027.2 - Transport protection:**

All communication with the agent SHALL use TLS 1.2 or higher with certificate verification and an abort-on-mismatch rule (REQ-YCH-002.4).

**REQ-YCH-027.3 - Access control:**

Access to the agent SHALL be limited to paired devices, enforceable per device and revocable at any time (REQ-YCH-019). Application access SHALL be protectable by the app lock (REQ-YCH-004).

**REQ-YCH-027.4 - Secure local storage:**

Sensitive local state (session material, preferences containing identifiers) SHALL be stored in platform-protected storage; secrets SHALL NOT appear in ordinary preferences, caches, or screenshots of unprotected areas.

**REQ-YCH-027.5 - Logging and diagnostics hygiene:**

Application logs SHALL contain no secrets, no key material, and no conversation content at any verbosity level; technical failure detail SHALL be logged for diagnosis but never shown in the user interface (see REQ-YCH-030).

**REQ-YCH-027.6 - Vulnerability and dependency discipline:**

The dependency set SHALL be kept current and free of known critical vulnerabilities at release; security-relevant changes SHALL be reviewed before release.

**REQ-YCH-027.7 - Control mapping maintenance:**

The Annex A mapping [PROJ-2] SHALL be updated whenever the security-relevant behavior changes, with each control's status reflecting reality.

#### 3.2.2.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-027.1 | No key material in logs, exports, or backups | Automated artifact and log scan |
| AC-027.2 | All traffic uses TLS 1.2+; certificate mismatch aborts | Network capture + negative test |
| AC-027.3 | Revocation blocks access within one session attempt | Revocation integration test |
| AC-027.4 | No secrets in ordinary local storage | Storage inspection test |
| AC-027.5 | Log capture at all levels contains no secrets or content | Log review |
| AC-027.6 | Dependency audit reports no known critical vulnerabilities at release | Dependency audit tool |
| AC-027.7 | Annex A mapping status matches implemented behavior | Mapping review at release |

### 3.2.3 REQ-YCH-028: Accessibility

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-028 |
| **Title** | Accessibility |
| **Priority** | High |
| **Verification Method** | Accessibility Audit, Device Test |
| **Applies To** | Whole application |

#### 3.2.3.1 Description

The application SHALL be usable by people with disabilities in line with WCAG 2.1 Level AA adapted to mobile: screen-reader semantics, sufficient touch targets, contrast, dynamic text sizing, and alternative access to voice and camera features.

#### 3.2.3.2 Current State

Baseline in place: screen-reader labels on interactive elements, minimum touch-target sizing enforced in the design system, and themes designed for legibility. The formal accessibility audit is scheduled in the release checklist.

#### 3.2.3.3 Required State

Every user journey SHALL be operable with the platform screen reader (VoiceOver on iOS, TalkBack on Android) and at the largest supported system text size, with no information conveyed by color or motion alone.

#### 3.2.3.4 Detailed Requirements

**REQ-YCH-028.1 - Screen-reader semantics:**

Every interactive element SHALL expose an accessibility label and state in the selected language; the reading order SHALL follow the visual order.

**REQ-YCH-028.2 - Touch targets:**

Interactive targets SHALL be at least 44 × 44 points with adequate spacing; small decorative elements SHALL not be interactive.

**REQ-YCH-028.3 - Text scaling:**

The interface SHALL support system text scaling to the largest accessibility size without clipping, overlap, or loss of function.

**REQ-YCH-028.4 - Contrast and non-color cues:**

Text and essential icons SHALL meet WCAG 2.1 AA contrast; status (success, failure, progress) SHALL be conveyed by text or iconography as well as color.

**REQ-YCH-028.5 - Alternatives to voice and camera:**

Every voice feature SHALL have a text path (typing, transcripts), and every camera feature (QR pairing) SHALL have an alternative entry path where the platform allows (for example, manual code entry fallback where supported by the agent).

**REQ-YCH-028.6 - Motion and timing:**

Automatic motion (banner rotation) SHALL be pausable, and time-limited interactions (recording, session lock) SHALL be operable within generous, adjustable timing.

#### 3.2.3.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-028.1 | All primary journeys complete with screen reader only | VoiceOver + TalkBack audit |
| AC-028.2 | All interactive targets meet the minimum size | Layout measurement test |
| AC-028.3 | Largest text size renders all screens without clipping | Visual device matrix |
| AC-028.4 | Contrast measurements meet AA for text and icons | Contrast analysis |
| AC-028.5 | Text alternatives exist for every voice and camera action | Feature audit |
| AC-028.6 | Banner rotation can be paused; timing is adjustable or generous | UI test |

### 3.2.4 REQ-YCH-029: Offline Behavior and Resilience

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-029 |
| **Title** | Offline Behavior and Resilience |
| **Priority** | High |
| **Verification Method** | Device Test, Fault Injection |
| **Applies To** | Whole application |

#### 3.2.4.1 Description

The application SHALL behave predictably when the agent server or the network is unreachable: cached content remains readable, pending actions are queued or held with visible state, and reconnection recovers without user data loss or duplicate actions.

#### 3.2.4.2 Current State

Implemented: live updates fall back from socket to polling; session refresh retries once; voice notes that cannot be transcribed are held with retry; send failures are visible with retry. Cached-read and queue behavior is verified in the resilience test set.

#### 3.2.4.3 Required State

No user action SHALL be lost silently in any connectivity condition, and the interface SHALL always state the current connectivity situation in plain language.

#### 3.2.4.4 Detailed Requirements

**REQ-YCH-029.1 - Connectivity state visibility:**

The application SHALL indicate when the agent is unreachable, in plain language, in the surfaces that depend on it.

**REQ-YCH-029.2 - Cached read access:**

Previously loaded conversations, files listings, and screens SHALL remain readable while offline, clearly marked as last-updated content.

**REQ-YCH-029.3 - Queued and held actions:**

Outgoing messages, uploads, and configuration writes that cannot complete SHALL be held with visible state and a retry action; they SHALL NOT be discarded or duplicated on reconnect.

**REQ-YCH-029.4 - Reconnection recovery:**

On reconnection the application SHALL synchronize with the agent's state (transcripts, lists, configuration) and SHALL resolve conflicts in favor of server truth.

**REQ-YCH-029.5 - Channel fallback:**

Live updates SHALL fall back from the WebSocket channel to polling and back without duplicating or reordering items.

**REQ-YCH-029.6 - Long-running operation resilience:**

Voice transcription, backup generation, and git import SHALL tolerate brief interruptions with retry guidance and honest partial states.

#### 3.2.4.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-029.1 | Offline condition is visibly indicated on dependent surfaces | Device test with network cut |
| AC-029.2 | Cached content stays readable offline | Device test |
| AC-029.3 | Queued actions resume on reconnect with no loss and no duplicates | Fault-injection test |
| AC-029.4 | Post-reconnect state equals server truth | API contract test |
| AC-029.5 | Channel fallback preserves ordering and uniqueness | Integration test |
| AC-029.6 | Long-running operations show honest partial states | Fault-injection test |

### 3.2.5 REQ-YCH-030: Error Handling and Honest Failure States

| Attribute | Value |
|-----------|-------|
| **Requirement ID** | REQ-YCH-030 |
| **Title** | Error Handling and Honest Failure States |
| **Priority** | High |
| **Verification Method** | Code Review, Automated Test, Device Test |
| **Applies To** | Whole application |

#### 3.2.5.1 Description

Every failure the user can encounter SHALL be presented as a calm, localized, plain-language sentence with a clear next action. Raw technical detail (stack traces, error codes, server payloads) SHALL be recorded for diagnosis but NEVER shown in the user interface.

#### 3.2.5.2 Current State

Implemented and verified: a centralized failure-description service maps technical failures to localized sentences; raw server and code detail was removed from all user-facing surfaces and retained in logs; automated tests enforce the invariant that no raw technical detail reaches the interface.

#### 3.2.5.3 Required State

The application SHALL fail honestly: it never claims success for an action that did not complete, never blames the user for a system condition, and always offers a way forward.

#### 3.2.5.4 Detailed Requirements

**REQ-YCH-030.1 - Plain-language failure messages:**

All error messages SHALL be localized sentences describing what happened and what the user can do, resolved through the localization catalog.

**REQ-YCH-030.2 - No raw technical detail in the UI:**

Stack traces, HTTP status codes, machine identifiers, and raw server payloads SHALL NOT appear in any user-facing surface. They SHALL be logged for diagnosis with the hygiene rules of REQ-YCH-027.5.

**REQ-YCH-030.3 - Honest status semantics:**

The application SHALL distinguish loading, empty, partial, success, and failure states truthfully; a partially completed operation SHALL be presented as partial, never as success.

**REQ-YCH-030.4 - Recovery actions:**

Every failure state SHALL offer a concrete action: retry, open settings, undo, or a route to a working alternative.

**REQ-YCH-030.5 - Preserved user input:**

On failure, user-entered content (drafts, form values, edited sections) SHALL be preserved for retry.

**REQ-YCH-030.6 - Invariant enforcement:**

Automated tests SHALL verify that rendered failure states contain only approved plain-language text and no raw technical detail.

#### 3.2.5.5 Acceptance Criteria

| Criterion ID | Criterion | Measurement Method |
|-------------|-----------|-------------------|
| AC-030.1 | All failure messages resolve through the catalog in both languages | Automated string audit |
| AC-030.2 | Zero raw technical strings in rendered failure states | Automated rendered-content test |
| AC-030.3 | Partial results are labeled partial | Behavioral test per operation |
| AC-030.4 | Every failure state exposes a working recovery action | UI test per surface |
| AC-030.5 | User input survives failures | Fault-injection device test |
| AC-030.6 | Invariant test suite passes in CI | CI record |

### 3.2.6 Performance Requirements

| Requirement ID | Description | Target | Measurement |
|---------------|-------------|--------|-------------|
| NFR-PERF-001 | Cold start to interactive (paired device) | < 2.5 s (Target) | Device timing harness |
| NFR-PERF-002 | Time to first streamed token of an agent response on a healthy connection | < 2.5 s (Target) | Timed chat test |
| NFR-PERF-003 | Chat screen frame rate during streaming | ≥ 55 fps (Target) | Performance profiler |
| NFR-PERF-004 | Conversation list load (first page, 20 items) | < 1.5 s (Target) | Timed device test |
| NFR-PERF-005 | Files tree load (200 entries) | < 2.0 s (Target) | Timed device test |
| NFR-PERF-006 | Voice note transcription round-trip (30 s audio, warm model) | < 15 s (Target) | Timed device test |
| NFR-PERF-007 | Image preview render (local cache hit) | < 300 ms (Target) | Timed UI test |
| NFR-PERF-008 | Application binary size (installed) | Within store norms for the framework (Target) | Build report |
| NFR-PERF-009 | Memory use during a 1-hour chat session | No unbounded growth (Target) | Profiler session |
| NFR-PERF-010 | Battery impact of live updates over 8 hours backgrounded | Negligible drain (Target) | Platform battery report |

### 3.2.7 Availability Requirements

| Requirement ID | Description | Target |
|---------------|-------------|--------|
| NFR-AVA-001 | Application availability (crash-free sessions) | ≥ 99.5% (Target) |
| NFR-AVA-002 | Pairing completion rate on supported hardware | ≥ 99% of attempts (Target) |
| NFR-AVA-003 | Live-update channel recovery after network loss | < 10 s (Target) |
| NFR-AVA-004 | Session refresh success on token expiry | ≥ 99.9% (Target) |
| NFR-AVA-005 | Agent-server dependence | All content features require the agent; behavior without it is governed by REQ-YCH-029 |

### 3.2.8 Maintainability Requirements

| Requirement ID | Description | Target |
|---------------|-------------|--------|
| NFR-MAINT-001 | Interface strings managed exclusively through the localization catalog | 100% of strings |
| NFR-MAINT-002 | Requirement-to-test traceability maintained for every REQ-YCH identifier | 100% (this document, §4) |
| NFR-MAINT-003 | Static analysis (type checking, linting) clean at every commit | 0 errors |
| NFR-MAINT-004 | Automated test suite (unit + invariant tests) green at every commit | 100% pass |
| NFR-MAINT-005 | Security, privacy, and AI-governance mapping documents updated with behavior changes | Every release |
| NFR-MAINT-006 | Code documentation maintained per area with per-file coverage | 100% of files (see [PROJ-6]) |

### 3.2.9 Portability Requirements

| Requirement ID | Description | Target |
|---------------|-------------|--------|
| NFR-PORT-001 | Android support: current and previous major version | Both (Target) |
| NFR-PORT-002 | iOS support: current and previous major version | Both (Target) |
| NFR-PORT-003 | Secure-hardware availability across supported device classes | Secure Enclave / StrongBox / TEE |
| NFR-PORT-004 | Screen sizes: compact phones through large phones and tablets | All supported sizes render without clipping |
| NFR-PORT-005 | Platform integrations (camera, microphone, biometrics, notifications, share) | Functionally equivalent on both platforms |

---

## 3.3 External Interface Requirements

### 3.3.1 User Interfaces

| Requirement ID | Description | Priority |
|---------------|-------------|----------|
| NFR-UI-001 | All screens follow the Yachaq design language (typography, tokens, opaque sheets) | High |
| NFR-UI-002 | All user-visible text is catalog-driven and bilingual | Critical |
| NFR-UI-003 | Navigation: five primary tabs (Inicio, Chats, Archivos, Agente, Ajustes) plus pushed detail screens | High |
| NFR-UI-004 | All screens respect safe areas and system bars | High |
| NFR-UI-005 | Loading, empty, and error states exist for every data-backed screen | High |
| NFR-UI-006 | Touch targets ≥ 44 × 44 points | High |

### 3.3.2 Hardware Interfaces

| Requirement ID | Description | Target |
|---------------|-------------|--------|
| NFR-HW-001 | Secure hardware (Secure Enclave / StrongBox / TEE) for device key operations | Required for pairing |
| NFR-HW-002 | Camera for QR pairing and photo capture | Permission-based, contextual request |
| NFR-HW-003 | Microphone for voice notes and dictation | Permission-based, contextual request |
| NFR-HW-004 | Biometric sensors for the app lock | Optional, opt-in |
| NFR-HW-005 | Speaker/audio output for voice-note playback and spoken replies | Standard platform audio |

### 3.3.3 Software Interfaces

| Interface | Description | Protocol |
|-----------|-------------|----------|
| Agent conversation API | Message send/receive, streaming responses, work log items | HTTPS/REST + streaming |
| Agent history API | Conversation list, transcript retrieval, deletion | HTTPS/REST |
| Agent workspace API | File tree, read, write, upload, download, rename, delete | HTTPS/REST |
| Agent project API | Project list, load, create, update, activate, delete, git clone | HTTPS/REST |
| Agent configuration API | System prompt sections, tool policy, model configuration | HTTPS/REST |
| Agent memory & knowledge API | Search, create, update, delete, import, bulk operations | HTTPS/REST |
| Agent scheduler & notifications API | Task CRUD, run-now, notification history, read/clear | HTTPS/REST |
| Agent session API | Session establishment, refresh, device registry, revocation | HTTPS/REST |
| Agent speech services | Speech-to-text transcription, text-to-speech synthesis | HTTPS/REST |
| Channel plugin configuration | WhatsApp and other channel setup, connection test | HTTPS/REST |
| Platform secure storage / local authentication | Device key operations, app lock | Native modules |
| Expo / React Native runtime | UI, navigation, camera, audio, file access | Native modules |

### 3.3.4 Communications Interfaces

| Interface | Description | Standard |
|-----------|-------------|----------|
| HTTPS | All application–agent communication | TLS 1.2+ |
| WebSocket (live updates) | Real-time transcript and state updates within the secure channel | RFC 6455 over TLS |
| Polling fallback | State synchronization when the live channel is unavailable | HTTPS/REST |
| QR code (pairing) | Out-of-band transport of the pairing payload from the agent's screen to the phone camera | ISO/IEC 18004 |
| Platform share / save | Delivery of exports and backups to user destinations | Platform APIs |

---

# 4. TRACEABILITY MATRIX

The matrix maps every requirement to its functional area, feature, screens, verification test, and acceptance criteria.

| Requirement ID | Category | Priority | Feature | Screen(s) | Test ID | Verification Method | Acceptance Criteria |
|---------------|----------|----------|---------|-----------|---------|-------------------|-------------------|
| REQ-YCH-001 | Pairing | Critical | FUNC-YCH-001 | `/pair/welcome`, `/pair/scan`, `/pair/confirm` | TEST-YCH-001 | Device Test, Code Review | AC-001.1 – AC-001.6 |
| REQ-YCH-002 | Security | Critical | FUNC-YCH-002 | `/pair/confirm`, session layer | TEST-YCH-002 | Security Review, Integration Test | AC-002.1 – AC-002.6 |
| REQ-YCH-003 | Security | Critical | FUNC-YCH-002 | Device identity module, `/device` (technical detail) | TEST-YCH-003 | Security Review, Device Test | AC-003.1 – AC-003.6 |
| REQ-YCH-004 | Security | High | FUNC-YCH-003 | `/lock`, Ajustes → Seguridad | TEST-YCH-004 | Device Test, Code Review | AC-004.1 – AC-004.5 |
| REQ-YCH-005 | Inicio | High | FUNC-YCH-004 | `/(tabs)/home` | TEST-YCH-005 | Device Test, UI Review | AC-005.1 – AC-005.6 |
| REQ-YCH-006 | Chats | High | FUNC-YCH-005 | `/(tabs)/chats` | TEST-YCH-006 | Integration Test, Device Test | AC-006.1 – AC-006.6 |
| REQ-YCH-007 | Chats | Critical | FUNC-YCH-005 | `/chat` | TEST-YCH-007 | Integration Test, Device Test | AC-007.1 – AC-007.6 |
| REQ-YCH-008 | Chats | High | FUNC-YCH-006 | `/chat` (agent work view) | TEST-YCH-008 | Integration Test, UI Review | AC-008.1 – AC-008.6 |
| REQ-YCH-009 | Chats | High | FUNC-YCH-007 | `/chat`, image viewer, voice player | TEST-YCH-009 | Device Test, Integration Test | AC-009.1 – AC-009.6 |
| REQ-YCH-010 | Files | High | FUNC-YCH-008 | `/(tabs)/files`, file detail | TEST-YCH-010 | Integration Test, Device Test | AC-010.1 – AC-010.6 |
| REQ-YCH-011 | Security | Critical | FUNC-YCH-008 | `/(tabs)/files`, Proyectos → Files | TEST-YCH-011 | Security Review, Automated Test | AC-011.1 – AC-011.6 |
| REQ-YCH-012 | Agent config | Critical | FUNC-YCH-009 | `/(tabs)/agent`, `/settings/agent` | TEST-YCH-012 | Integration Test, Code Review | AC-012.1 – AC-012.6 |
| REQ-YCH-013 | Agent config | High | FUNC-YCH-009 | `/(tabs)/agent` (tool policy) | TEST-YCH-013 | Integration Test, UI Review | AC-013.1 – AC-013.6 |
| REQ-YCH-014 | Agent config | Critical | FUNC-YCH-009 | `/settings/models` | TEST-YCH-014 | Integration Test, Security Review | AC-014.1 – AC-014.6 |
| REQ-YCH-015 | Knowledge | Medium | FUNC-YCH-010 | `/knowledge` | TEST-YCH-015 | Integration Test, Device Test | AC-015.1 – AC-015.6 |
| REQ-YCH-016 | Memory | Medium | FUNC-YCH-011 | `/memory` | TEST-YCH-016 | Integration Test, Device Test | AC-016.1 – AC-016.6 |
| REQ-YCH-017 | Agenda | High | FUNC-YCH-012 | `/agenda` | TEST-YCH-017 | Integration Test, Device Test | AC-017.1 – AC-017.6 |
| REQ-YCH-018 | Notifications | High | FUNC-YCH-012 | `/notifications`, Ajustes → Sistema | TEST-YCH-018 | Integration Test, Device Test | AC-018.1 – AC-018.6 |
| REQ-YCH-019 | Devices | High | FUNC-YCH-013 | `/device` | TEST-YCH-019 | Integration Test, Security Review | AC-019.1 – AC-019.6 |
| REQ-YCH-020 | Integrations | High | FUNC-YCH-014 | `/integrations` | TEST-YCH-020 | Integration Test, Device Test | AC-020.1 – AC-020.6 |
| REQ-YCH-021 | Projects | High | FUNC-YCH-015 | `/projects`, project wizard, project detail, git import | TEST-YCH-021 | Integration Test, Device Test | AC-021.1 – AC-021.7 |
| REQ-YCH-022 | Voice | High | FUNC-YCH-016 | `/voice`, `/chat` composer | TEST-YCH-022 | Device Test, Integration Test | AC-022.1 – AC-022.8 |
| REQ-YCH-023 | Localization | Critical | FUNC-YCH-018 | All screens | TEST-YCH-023 | Automated Test, Manual Review | AC-023.1 – AC-023.6 |
| REQ-YCH-024 | Settings | High | FUNC-YCH-017 | `/(tabs)/settings`, `/settings/interface` | TEST-YCH-024 | Device Test, UI Review | AC-024.1 – AC-024.6 |
| REQ-YCH-025 | Export | Medium | FUNC-YCH-019 | `/export` | TEST-YCH-025 | Integration Test, Device Test | AC-025.1 – AC-025.6 |
| REQ-YCH-026 | Privacy | Critical | FUNC-YCH-020 | All screens; Ajustes (privacy statement) | TEST-YCH-026 | Privacy Review, Security Review | AC-026.1 – AC-026.6 |
| REQ-YCH-027 | Security | Critical | FUNC-YCH-002, FUNC-YCH-013 | Whole application | TEST-YCH-027 | Security Review, Automated Test | AC-027.1 – AC-027.7 |
| REQ-YCH-028 | Accessibility | High | All functions | All screens | TEST-YCH-028 | Accessibility Audit, Device Test | AC-028.1 – AC-028.6 |
| REQ-YCH-029 | Resilience | High | FUNC-YCH-005, FUNC-YCH-016, FUNC-YCH-019 | All screens | TEST-YCH-029 | Device Test, Fault Injection | AC-029.1 – AC-029.6 |
| REQ-YCH-030 | Error handling | High | All functions | All screens | TEST-YCH-030 | Code Review, Automated Test | AC-030.1 – AC-030.6 |

---

## Traceability by Priority

| Priority | Count | Requirements |
|----------|-------|-------------|
| Critical | 10 | REQ-YCH-001, 002, 003, 007, 011, 012, 014, 023, 026, 027 |
| High | 17 | REQ-YCH-004, 005, 006, 008, 009, 010, 013, 017, 018, 019, 020, 021, 022, 024, 028, 029, 030 |
| Medium | 3 | REQ-YCH-015, 016, 025 |

---

## Traceability by Area

| Area | Requirements |
|------|-------------|
| Pairing & Security | REQ-YCH-001, 002, 003, 004, 011, 019, 027 |
| Inicio & Chats | REQ-YCH-005, 006, 007, 008, 009 |
| Workspaces | REQ-YCH-010, 021 |
| Agent Configuration | REQ-YCH-012, 013, 014 |
| Knowledge, Memory, Agenda, Notifications | REQ-YCH-015, 016, 017, 018 |
| Integrations & Voice | REQ-YCH-020, 022 |
| Settings, Localization, Export | REQ-YCH-023, 024, 025 |
| Quality & Compliance | REQ-YCH-026, 027, 028, 029, 030 |

---

## Traceability to Related Documents

| Topic | Requirement(s) | Related Document |
|-------|----------------|--------------------|
| ISO/IEC 27001:2022 Annex A control mapping (A.5–A.8) | REQ-YCH-002, 003, 011, 019, 027 | [PROJ-2] `ISO_27001_ANNEX_A_CONTROLS.md` |
| ISO/IEC 42001:2023 AI management alignment | REQ-YCH-008, 012, 013, 014 | [PROJ-3] `ISO_42001_AI_MANAGEMENT.md` |
| LOPDP (Ecuador) data-protection statement | REQ-YCH-015, 016, 019, 025, 026 | [PROJ-4] `LOPDP_ECUADOR_PRIVACY.md` |

---

# 5. APPENDICES

## Appendix A: User-Facing Wording Catalog (Plain Language)

This catalog is normative for all user-visible text. Automated tests enforce the brand and role rules (W-1 through W-5, §1.2.3).

### A.1 Approved Terminology

| Concept | Spanish (es-EC) | English | Rule |
|---------|-----------------|---------|------|
| Product brand | Yachaq | Yachaq | W-1 — the only permitted brand name |
| The AI's role | Asistente · Agente de IA | Assistant · AI agent | W-2 — role wording for the product |
| Proof-of-possession step | Conexión segura | Secure connection | W-3 — plain phrase for the handshake |
| Server identity check | Confirma que es tu agente | Confirm this is your agent | W-3 |
| Authentication secret | Código | Code | W-3 — plain word for credential-like values |
| Secure hardware | Tu teléfono | Your phone | W-3 — everyday word; hardware names are technical-only |
| App lock | Bloqueo de la aplicación | App lock | W-3 |
| Unpair a device | Desvincular | Unlink | W-3 |
| Agent's step-by-step work | Trabajo del agente | Agent's work | W-3 |
| Voice model warming up | Preparando el modelo de voz… | Preparing the voice model… | W-4 — honest state |
| Retry | Reintentar | Retry | W-3 |
| Workspace | Área de trabajo | Workspace | W-3 |

### A.2 Wording Rules for Failure and Status Text

| Rule ID | Rule |
|---------|------|
| A-1 | Every failure message is a complete, calm sentence that says what happened and what the user can do next |
| A-2 | Failure messages never contain error codes, status codes, stack traces, machine identifiers, or raw server text |
| A-3 | Status words are honest: "Cargando…", "En cola", "Parcial", "Listo", "No se pudo completar" (EN: "Loading…", "Queued", "Partial", "Done", "Could not complete") |
| A-4 | Empty states invite the next action instead of describing a defect |
| A-5 | Numbers, dates, and relative times follow the selected locale |

## Appendix B: Regulatory and Standards Cross-Reference

| Requirement | LOPDP (Ecuador) topic | ISO/IEC 27001:2022 Annex A family | ISO/IEC 42001:2023 topic |
|-------------|----------------------|----------------------------------|--------------------------|
| REQ-YCH-002 — Secure handshake | Security principle | A.8.24 Use of cryptography | — |
| REQ-YCH-003 — Secure-hardware keys | Security principle | A.8.24, A.7.10 Storage media | — |
| REQ-YCH-004 — App lock | Security principle | A.8.5 Secure authentication | — |
| REQ-YCH-008 — Tool-use visibility | Transparency | A.8.16 Monitoring activities | A.8.2 System documentation and information for users |
| REQ-YCH-011 — Workspace containment | Purpose limitation | A.8.3 Information access restriction | — |
| REQ-YCH-012 — Prompt governance | Accountability | A.8.32 Change management | A.6.2.3 Documentation of design and development |
| REQ-YCH-013 — Tool policy | Purpose limitation | A.5.15 Access control | A.9.2 Processes for responsible use |
| REQ-YCH-014 — Model configuration | — | A.8.32 Change management | A.6.2.4 Verification and validation |
| REQ-YCH-015 / 016 — Knowledge & memory | Rectification, deletion rights | A.8.10 Information deletion | A.7.4 Quality of data |
| REQ-YCH-019 — Device revocation | Security / access | A.5.18 Access rights | — |
| REQ-YCH-025 — Export & backup | Access and portability rights | A.8.13 Information backup | A.8.2 System documentation |
| REQ-YCH-026 — Privacy & sovereignty | All principles and rights | A.5.34 Privacy and protection of PII | A.5.4 Impact on individuals |
| REQ-YCH-027 — Security hardening | Security principle | A.5 – A.8 (see [PROJ-2]) | — |
| REQ-YCH-030 — Honest errors | Transparency | A.8.15 Logging | A.8.2 Information for users |

## Appendix C: Verification and Test Catalog

| Test ID | Name | Type | Covers |
|---------|------|------|--------|
| TEST-YCH-001 | Pairing flow device suite | Device Test | REQ-YCH-001 |
| TEST-YCH-002 | Handshake and session security suite | Security / Integration | REQ-YCH-002 |
| TEST-YCH-003 | Secure-hardware key lifecycle suite | Security / Device | REQ-YCH-003 |
| TEST-YCH-004 | App lock behavioral suite | Device Test | REQ-YCH-004 |
| TEST-YCH-005 | Inicio content and navigation suite | Device Test | REQ-YCH-005 |
| TEST-YCH-006 | Conversation list contract suite | Integration Test | REQ-YCH-006 |
| TEST-YCH-007 | Streaming chat suite | Integration Test | REQ-YCH-007 |
| TEST-YCH-008 | Agent work visibility suite (log-to-UI) | Integration Test | REQ-YCH-008 |
| TEST-YCH-009 | Media and attachment suite | Device Test | REQ-YCH-009 |
| TEST-YCH-010 | Remote file operations suite | Integration Test | REQ-YCH-010 |
| TEST-YCH-011 | Containment security suite | Security / Automated | REQ-YCH-011 |
| TEST-YCH-012 | Prompt section round-trip suite | Integration Test | REQ-YCH-012 |
| TEST-YCH-013 | Tool policy behavioral suite | Integration Test | REQ-YCH-013 |
| TEST-YCH-014 | Model configuration and secret-hygiene suite | Integration / Security | REQ-YCH-014 |
| TEST-YCH-015 | Knowledge base suite | Integration Test | REQ-YCH-015 |
| TEST-YCH-016 | Memory management suite | Integration Test | REQ-YCH-016 |
| TEST-YCH-017 | Agenda and scheduler suite | Integration Test | REQ-YCH-017 |
| TEST-YCH-018 | Notifications suite | Integration Test | REQ-YCH-018 |
| TEST-YCH-019 | Device management and revocation suite | Integration / Security | REQ-YCH-019 |
| TEST-YCH-020 | Integrations suite | Integration Test | REQ-YCH-020 |
| TEST-YCH-021 | Projects and git import suite | Integration Test | REQ-YCH-021 |
| TEST-YCH-022 | Voice journey suite | Device Test | REQ-YCH-022 |
| TEST-YCH-023 | Localization parity and string-audit suite | Automated Test | REQ-YCH-023 |
| TEST-YCH-024 | Settings and preferences suite | Device Test | REQ-YCH-024 |
| TEST-YCH-025 | Export and backup suite | Integration Test | REQ-YCH-025 |
| TEST-YCH-026 | Privacy posture review (data paths and rights walkthrough) | Privacy Review | REQ-YCH-026 |
| TEST-YCH-027 | Security posture review and artifact scans | Security Review | REQ-YCH-027 |
| TEST-YCH-028 | Accessibility audit (VoiceOver, TalkBack, scaling) | Accessibility Audit | REQ-YCH-028 |
| TEST-YCH-029 | Resilience and offline fault-injection suite | Fault Injection | REQ-YCH-029 |
| TEST-YCH-030 | Honest-error invariant suite (rendered-content scan) | Automated Test | REQ-YCH-030 |

## Appendix D: Screen and Route Inventory

| Route | Screen | Purpose | Requirements |
|-------|--------|---------|--------------|
| `/pair/welcome` | Welcome | Onboarding landing | REQ-YCH-001 |
| `/pair/scan` | Scan | QR pairing step 1 | REQ-YCH-001 |
| `/pair/confirm` | Confirm | Pairing step 2 (identity confirmation) | REQ-YCH-001, 002 |
| `/lock` | Lock | App lock unlock | REQ-YCH-004 |
| `/(tabs)/home` | Inicio | Hero slider, action cards, recent conversations | REQ-YCH-005 |
| `/(tabs)/chats` | Conversations | Conversation list | REQ-YCH-006 |
| `/chat` | Chat | Streaming transcript, tool cards, media, composer | REQ-YCH-007, 008, 009, 022 |
| `/(tabs)/files` | Archivos | Workspace tree and file operations | REQ-YCH-010, 011 |
| `/(tabs)/agent` | Agente | Prompt sections, tool policy, model entry | REQ-YCH-012, 013 |
| `/(tabs)/settings` | Ajustes | Settings hub | REQ-YCH-024 |
| `/settings/interface` | Interface | Theme, width, detail, visibility, language | REQ-YCH-023, 024 |
| `/settings/models` | Models and keys | Model selection, parameters, credentials | REQ-YCH-014 |
| `/settings/agent` | Agent profile | Agent configuration detail | REQ-YCH-012 |
| `/knowledge` | Knowledge | Knowledge base | REQ-YCH-015 |
| `/memory` | Memory | Memory manager | REQ-YCH-016 |
| `/agenda` | Agenda | Scheduled tasks | REQ-YCH-017 |
| `/notifications` | Notifications | Notification history and banners | REQ-YCH-018 |
| `/device` | Devices | Paired devices, security details, revoke | REQ-YCH-019 |
| `/integrations` | Integrations | WhatsApp and channels | REQ-YCH-020 |
| `/projects` | Projects | Project list and detail flows | REQ-YCH-021 |
| `/voice` | Voice | Voice capture and playback | REQ-YCH-022 |
| `/export` | Export | Conversation export and backup | REQ-YCH-025 |

Navigation invariants: unpaired devices cannot mount protected routes; pairing routes are never mountable inside the protected group; deep links resolve by real session status.

## Appendix E: Technical Glossary (Normative Terminology)

The terms below are permitted in technical requirement bodies, this glossary, and the collapsible technical detail areas of the product. They SHALL NOT appear in everyday user-facing copy (rule W-3).

| Term | Definition | Where it appears |
|------|------------|------------------|
| **ECDSA** | Elliptic Curve Digital Signature Algorithm; the signature algorithm used for the proof of possession during pairing and session authentication | REQ-YCH-002, security detail views |
| **Proof of possession** | The cryptographic demonstration that the device holds the private key registered with the agent | REQ-YCH-002, [PROJ-2] |
| **Secure Enclave** | Apple's dedicated secure processor that stores and protects keys on iOS | REQ-YCH-003, [PROJ-2] |
| **StrongBox** | Android's hardware-backed security module for key storage | REQ-YCH-003, [PROJ-2] |
| **TEE (Trusted Execution Environment)** | Isolated execution environment on Android devices used when StrongBox is unavailable | REQ-YCH-003 |
| **Certificate fingerprint (SHA-256)** | Hash of the server's TLS certificate, confirmed by the user at pairing | REQ-YCH-002.4 |
| **Trust on first use (TOFU)** | Trust model in which the first-seen server identity is recorded and compared on every later connection | REQ-YCH-002 |
| **Session token / refresh token** | Server-issued credentials representing an authenticated app session, refreshed single-flight | REQ-YCH-002.5 |
| **TLS 1.2+** | Minimum transport encryption version accepted by the application | REQ-YCH-027.2 |
| **WebSocket (RFC 6455)** | Protocol used for live transcript and state updates within the secure channel | REQ-YCH-007.3 |
| **Byte-identical reassembly** | Guarantee that edited prompt sections recombine to the exact original bytes outside the edits | REQ-YCH-012.1 |
| **Non-exportable key** | Key generated so that its private part can never leave the secure hardware | REQ-YCH-003.2 |
| **Speech-to-text (STT) / Text-to-speech (TTS)** | Server-side services used for transcription and spoken replies | REQ-YCH-022 |
| **LLM (Large Language Model)** | The model the agent uses to generate responses; selected and configured through the Models screen | REQ-YCH-014 |

---

# Document Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-12-18 | Software Requirements Architect | Initial document: requirements REQ-YCH-001 through REQ-YCH-030, non-functional target tables, traceability matrix, and appendices A–E |

---

# Document Approval

| Role | Name | Signature | Date |
|------|------|-----------|------|
| Project Sponsor | | | |
| Technical Lead | | | |
| Security & Privacy Lead | | | |
| Quality Assurance Lead | | | |

---

*End of Software Requirements Specification*

*Document compiled in compliance with ISO/IEC/IEEE 29148-2018 and ISO/IEC/IEEE 830 standards. ISO/IEC 27001 and ISO/IEC 42001 references describe alignment and control mapping; no certification is claimed.*




