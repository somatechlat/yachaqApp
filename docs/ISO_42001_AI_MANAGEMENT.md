# AI Management Notes — Alignment with ISO/IEC 42001:2023

## Yachaq — AI Agent Access Application (Android + iOS)

---

**Document ID:** AIM-42001-YCH-2026-001

**Version:** 1.0

**Date:** 2026-12-18

**Status:** Draft

**Prepared for:** Yachaq

**Scope:** AI management-system notes for the AI agent accessed through the Yachaq mobile application: data handling, model configuration governance, transparency of tool use, human oversight, and prompt/tool-policy governance through the agent-configuration surface.

**Compliance statement:** This document records **alignment** of the product's practices with the management-system topics and reference controls of ISO/IEC 42001:2023. It does not claim that Yachaq or its operator holds ISO/IEC 42001 certification.

**Classification:** Internal Use

---

## Document Control

| Version | Date | Author | Description |
|---------|------|--------|-------------|
| 1.0 | 2026-12-18 | AI Governance Reviewer | Initial AI management notes with Annex A (A.2–A.10) control mapping for the Yachaq AI agent access application |

---

## Approval

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Project Sponsor | | | |
| Technical Lead | | | |
| AI Governance Reviewer | | | |
| Security & Privacy Lead | | | |

---

# Table of Contents

1. [Purpose and Scope](#1-purpose-and-scope)
2. [AI System Description](#2-ai-system-description)
3. [AI Policy, Roles, and Governance](#3-ai-policy-roles-and-governance)
4. [Data Handling](#4-data-handling)
5. [Model Configuration Governance](#5-model-configuration-governance)
6. [Transparency of Tool Use](#6-transparency-of-tool-use)
7. [Human Oversight](#7-human-oversight)
8. [Prompt and Tool-Policy Governance](#8-prompt-and-tool-policy-governance)
9. [AI System Impact Assessment Notes](#9-ai-system-impact-assessment-notes)
10. [Third-Party Relationships](#10-third-party-relationships)
11. [Annex A Control Mapping (A.2–A.10)](#11-annex-a-control-mapping-a2a10)
12. [Metrics, Monitoring, and Incident Communication](#12-metrics-monitoring-and-incident-communication)
13. [Related Documents](#13-related-documents)

---

# 1. PURPOSE AND SCOPE

## 1.1 Purpose

These notes describe how the Yachaq product governs the AI agent it puts in the user's hands, structured around the AI management-system topics of ISO/IEC 42001:2023:

- what data the AI system uses and how that data is governed;
- how model configuration is selected, changed, and recorded;
- how the agent's use of tools is made transparent to the user;
- how meaningful human oversight is built into the product;
- how prompts and tool policy — the agent's behavioral configuration — are governed through the agent-configuration surface.

## 1.2 Scope

**In scope:** the Yachaq mobile application and the user-visible governance surfaces it provides over the self-hosted AI agent at `https://manari.yachaq.ai/`: the Agente (agent configuration) screen, the Models and keys screen, tool-use presentation in chats, knowledge and memory management, and the device/oversight controls.

**Out of scope:** model training and fine-tuning (the agent uses models provided by the user's chosen providers); the agent server's internal runtime, except where the application governs it through configuration; the operating organization's management-system certification activities.

## 1.3 Alignment Statement

ISO/IEC 42001:2023 specifies requirements for an AI management system (clauses 4–10) and reference controls (Annex A, 38 controls in nine objectives A.2–A.10). This document maps product behavior to those control objectives. Status values are: **Implemented** (in the product today, with evidence), **Partially implemented** (partly satisfied; gap stated), **Target** (specified and planned; not yet fully verified), **Implemented (server-side)** (satisfied by the agent deployment), **Not applicable** (with justification).

---

# 2. AI SYSTEM DESCRIPTION

## 2.1 System and Context of Use

| Element | Description |
|---------|-------------|
| AI system | A self-hosted AI agent that converses, executes tasks with tools (terminal commands, file editing, transcription, and others), manages knowledge and memory, and runs scheduled tasks |
| Access application | Yachaq mobile app (Android + iOS), the user-facing interface |
| Deployment | User-operated server (example endpoint: `https://manari.yachaq.ai/`) |
| Models | Large language models and speech models configured by the user from provider APIs; the app selects and configures, it does not train |
| Interaction mode | Conversational (text, voice), task delegation (agent work with tools), scheduled automation (agenda) |
| Human role | The user directs the agent, reviews its work, configures its tools, and can revoke access at any time |

## 2.2 Intended Use

The system is intended to act as a personal or professional AI assistant under the user's direct control: answering questions, producing and editing content, operating on the user's own workspace files, and automating routine tasks on a schedule the user defines. The system is not intended for autonomous operation without user oversight, for decisions that are solely automated with legal or similarly significant effects on people, or for use as a source of truth without human judgment.

## 2.3 Users and Interested Parties

| Party | Interest | How the product addresses it |
|-------|----------|------------------------------|
| The user (data subject and operator) | Effective assistance, control over data and behavior | Self-hosted data, configuration surfaces, oversight controls, export/deletion |
| People who interact through the user's channels (for example, WhatsApp contacts) | Fair, transparent treatment | Tool-use transparency, user oversight of channel messages, disclosure of data paths (REQ-YCH-020.6) |
| Model providers | Proper use of their APIs under the user's credentials | Write-only credential handling (REQ-YCH-014.3), user-owned keys |
| Regulators (Ecuador) | LOPDP compliance of personal-data processing | Data-protection statement [PROJ-4], rights exercised in-product |

## 2.4 AI System Boundary and Interfaces

| Interface | Direction | Governed by |
|-----------|-----------|-------------|
| Conversation API (messages, streaming, work log) | App ↔ Agent | REQ-YCH-007, REQ-YCH-008 |
| Agent configuration API (prompt sections, tool policy, model configuration) | App → Agent | REQ-YCH-012, 013, 014 |
| Workspace / project API (files, git import) | App ↔ Agent | REQ-YCH-010, 011, 021 |
| Knowledge / memory API | App ↔ Agent | REQ-YCH-015, 016 |
| Scheduler / notifications API | App ↔ Agent | REQ-YCH-017, 018 |
| Speech services (transcription, synthesis) | App ↔ Agent | REQ-YCH-022 |
| Channel integrations (WhatsApp and others) | Agent → External channel | REQ-YCH-020 |
| Model provider APIs | Agent → Provider | REQ-YCH-014 |

---

# 3. AI POLICY, ROLES, AND GOVERNANCE

## 3.1 AI Policy Position

The product's AI policy position is stated in its requirements and is binding on its behavior (see ISO/IEC 42001 A.2.2):

1. The AI system serves the user under the user's direction; its capabilities are bounded by user-configured tool policy.
2. Everything the AI does on the user's behalf is visible in the conversation as human-readable steps.
3. User data belongs to the user and lives on the user's own agent; the application moves no conversation content to vendor services.
4. Configuration changes (prompt, tool policy, model) are explicit, user-initiated, and verifiable.
5. Honest states over optimistic ones: the product never claims work it did not do.

## 3.2 Roles and Responsibilities

| Role | Responsibility (ISO/IEC 42001 A.3.2) |
|------|--------------------------------------|
| Project Sponsor | Owns the AI policy position; approves intended-use boundaries |
| AI Governance Reviewer | Maintains this document and the impact notes; reviews tool transparency and oversight design |
| Technical Lead | Ensures the governance surfaces are real server-backed configuration, not display-only |
| Security & Privacy Lead | Maintains [PROJ-2] and [PROJ-4]; reviews data handling and provider data paths |
| The user | Operates the agent within the intended use; exercises oversight and configuration |

## 3.3 Review

This document and the requirement set it references are reviewed at every release and whenever the agent's capability set, model configuration options, or tool inventory changes materially (see also A.2.4).

---

# 4. DATA HANDLING

## 4.1 Data Resources of the AI System

| Data resource | Origin | Where it lives | Governance |
|---------------|--------|----------------|------------|
| Conversations and work logs | User messages and agent activity | Agent server | Deletion and export in-product (REQ-YCH-006, 025) |
| Workspace files and projects | User's own files, git imports | Agent server | Containment, explicit project boundaries (REQ-YCH-011, 021) |
| Knowledge base | User imports and edits | Agent server | Browse, search, import, delete with provenance shown (REQ-YCH-015) |
| Memory entries | Agent's retained notes about the user's preferences and facts | Agent server | Full user control: search, create, correct, delete (REQ-YCH-016) |
| Voice recordings and transcripts | User voice notes and dictation | Agent server (media) and conversation transcript | Transcript is the message the agent reads (REQ-YCH-022.2) |
| Configuration | Prompt sections, tool policy, model parameters | Agent server | Byte-identical prompt handling, change confirmation (REQ-YCH-012, 013, 014) |

## 4.2 Data Acquisition and Selection (A.7.3)

All operational data is supplied by the user or generated in the user's own interactions. The application acquires no external datasets. Knowledge imports are user-initiated and their origin is displayed (REQ-YCH-015.5).

## 4.3 Data Quality (A.7.4)

The quality criteria the product enforces are: transcripts must faithfully represent the user's speech (language-hinted transcription, REQ-YCH-022.8); memory and knowledge edits must round-trip exactly (REQ-YCH-016.2, REQ-YCH-015.3); prompt sections must reassemble byte-identically (REQ-YCH-012.1); previews must show human text, never raw structured envelopes (REQ-YCH-006.3).

## 4.4 Data Provenance (A.7.5)

Provenance is visible in-product: knowledge items show their origin and last-modified time; conversations are dated and attributable in the transcript; tool-use cards attribute each step to the agent with its outcome; the device registry records which phone produced the activity (REQ-YCH-019.1).

## 4.5 Data Preparation (A.7.6)

Preparation is limited to transcription of audio to text and rendering of structured agent output into human-readable presentation. The application does not label, filter, or transform the user's content for model training of any kind.

---

# 5. MODEL CONFIGURATION GOVERNANCE

## 5.1 Selection and Configuration

The Models and keys screen (REQ-YCH-014) is the governance surface for the AI system's model behavior: the user selects the active model configuration, adjusts supported parameters within validated ranges, and manages provider credentials. All of it is real agent configuration; the screen reads and writes the agent's live settings.

## 5.2 Change Control (ISO/IEC 42001 A.6.2)

| Life-cycle stage | Product practice | Requirement |
|------------------|------------------|-------------|
| Specification | This document plus the SRS define intended use and boundaries | [PROJ-1], §2.2 above |
| Design/configuration | Model selection and parameters through the governed surface | REQ-YCH-014.1, 014.2 |
| Verification | Behavioral tests confirm the selected configuration is the one used by the agent | TEST-YCH-014 |
| Deployment | Changes take effect for subsequent agent work; status indicators show real credential state | REQ-YCH-014.4, 014.6 |
| Operation and monitoring | Honest provider status, failure states with retry, notification of task outcomes | REQ-YCH-014.4, 018, 030 |
| Change management | Explicit, confirmed configuration writes; secrets are write-only | REQ-YCH-014.3, REQ-YCH-012.5 |
| Decommissioning | Removing a credential or switching models removes the previous configuration's role immediately | REQ-YCH-014.3 |

## 5.3 Event Logs (A.6.2.8)

While the AI system is in use, the agent records its work steps; the application renders them as tool-use cards and keeps conversation history as the record of what happened (REQ-YCH-008.5). Application-side logs follow the hygiene rule of REQ-YCH-027.5: no secrets, no key material, no conversation content.

---

# 6. TRANSPARENCY OF TOOL USE

## 6.1 What the User Sees

Transparency of the agent's actions is a product requirement (REQ-YCH-008) and an AI management control (ISO/IEC 42001 A.8.2, A.9.2):

- Every tool invocation — running a command in the terminal, editing a file, transcribing audio, and the rest — appears as a tool-use card in human language with its outcome.
- The "Trabajo del agente" presentation ("Agent's work") shows the ordered sequence of steps at the user's chosen detail level.
- Failed steps are shown as failures with a plain-language reason; the product never claims completed work that did not occur (REQ-YCH-008.4, REQ-YCH-030.3).
- The steps shown match the agent's recorded work log; the application neither synthesizes nor omits steps (REQ-YCH-008.5).

## 6.2 Detail Levels and Honest Presentation

Users choose between a simple presentation (answer only) and step-by-step work. Raw machine payloads are available on demand in technical detail areas but never forced into the everyday view. Wording follows the plain-language catalog (SRS Appendix A).

## 6.3 External Reporting and Communication (A.8.3, A.8.4)

When the agent's work touches external parties — messaging channels, model providers — the product discloses that data path before the user enables it (REQ-YCH-020.6, REQ-YCH-026.6). Incident communication with affected parties is the operating user's responsibility; the product provides the evidence trail (transcripts, work logs, device registry) to support it.

---

# 7. HUMAN OVERSIGHT

Human oversight is designed into the product at four levels (ISO/IEC 42001 A.9.2, A.9.3):

| Oversight level | Mechanism | Requirement |
|-----------------|-----------|-------------|
| Before action | Tool policy bounds what the agent can do; the user sets the bounds and sees their consequences in plain language before restricting or enabling | REQ-YCH-013 |
| During action | Streaming responses, live updates, and tool-use cards show work as it happens; the user can stop generation immediately | REQ-YCH-007.4, REQ-YCH-008 |
| After action | Conversation history is the durable record; scheduled task outcomes are reported through notifications the user configures | REQ-YCH-017, 018 |
| Control and exit | The user can correct what the agent remembers, delete content, revoke any device, and export everything | REQ-YCH-015, 016, 019, 025 |

The product's position on significant decisions: the agent is an assistant that supports the user's judgment. The user remains responsible for decisions taken on the basis of agent output. The product does not present itself as an autonomous decision-maker (§2.2).

---

# 8. PROMPT AND TOOL-POLICY GOVERNANCE

The Agente screen is the governance surface for the agent's behavioral configuration.

## 8.1 System Prompt Governance (REQ-YCH-012)

| Governance aspect | Product behavior |
|-------------------|------------------|
| Structure | The prompt is presented as organized sections derived from the real prompt content |
| Edit integrity | Section edits reassemble byte-identically; nothing outside the user's edits changes |
| Review | Sections read as prose with previews; position indicators show where each section sits in the whole |
| Change control | Saves are explicit and confirmed; failures preserve the user's edit for retry and never silently discard it |
| Record | The agent holds the authoritative configuration; the app reads and writes it and maintains no divergent copy |

## 8.2 Tool-Policy Governance (REQ-YCH-013)

| Governance aspect | Product behavior |
|-------------------|------------------|
| Inventory | Every tool the agent can invoke is listed with a plain-language description of its effect |
| State truth | Displayed policy state equals the enforced configuration; no display-only controls |
| Change control | Changes write to the agent configuration and take effect for subsequent work, with impact stated before the change applies |
| Enforcement visibility | When policy causes the agent to refuse an action, the chat explains the refusal in plain language |

## 8.3 Model Governance Interface (REQ-YCH-014)

Model selection, parameters, and credentials are governed as described in §5. Together with §8.1 and §8.2 these three surfaces are the complete behavioral configuration of the AI system, and all three are real, server-backed, and verifiable.

---

# 9. AI SYSTEM IMPACT ASSESSMENT NOTES

Structured as an outline for the impact assessment process of ISO/IEC 42001 A.5.2–A.5.5. Formal assessment records are maintained by the AI Governance Reviewer (status: Target — first formal record to be produced at the next release review).

| Impact area | Consideration | Product mitigation |
|-------------|---------------|--------------------|
| Individuals using the system | Over-reliance on generated content | Work transparency, honest states, plain-language framing of the assistant role |
| Individuals subject to outputs (for example, channel contacts) | Messages sent to others on the user's behalf | Channel disclosure before enablement (REQ-YCH-020.6); user oversight of messages |
| Privacy | Exposure of personal data | Self-hosted storage, data minimization, rights in-product (REQ-YCH-026) |
| Security | Misuse of the agent's tools | Tool policy (REQ-YCH-013), containment (REQ-YCH-011), device revocation (REQ-YCH-019) |
| Societal (language and locality) | Quality for Spanish (es-EC) users | es-EC primary interface with full parity (REQ-YCH-023); spoken-language hints (REQ-YCH-022.8) |
| Societal (labour and routine work) | Automation of scheduled tasks | Tasks are user-created, user-visible, and user-revocable (REQ-YCH-017) |

---

# 10. THIRD-PARTY RELATIONSHIPS

| Relationship | What flows to the third party | Governance | Requirement |
|--------------|-------------------------------|------------|-------------|
| Model providers | Prompts and context necessary for generation | User-owned API keys, write-only in the UI, disclosed as an external data path | REQ-YCH-014.3, REQ-YCH-026.6 |
| Messaging channels (WhatsApp and others) | Messages exchanged through the channel | Plain-language disclosure before enablement; connection state verified by real tests | REQ-YCH-020 |
| Platform vendors (Google, Apple) | App distribution and platform services | Signed store releases; platform policy compliance | RC-007 |
| Framework ecosystem (open source) | Application dependencies | Audit at release (REQ-YCH-027.6) | REQ-YCH-027.6 |

Allocation of responsibilities with these parties (ISO/IEC 42001 A.10.2) is disclosed to the user in plain language at the point of configuration; contractual arrangements remain between the user and each provider.

---

# 11. ANNEX A CONTROL MAPPING (A.2–A.10)

All 38 reference controls of ISO/IEC 42001:2023 Annex A, with how the product addresses each. Control names follow the published standard.

## A.2 Policies Related to AI

| Ref | Control | How Yachaq addresses it | Status |
|-----|---------|-------------------------|--------|
| A.2.2 | AI policy | Policy position documented in §3.1 and binding in the SRS requirement set | Implemented |
| A.2.3 | Alignment with other organizational policies | Security (REQ-YCH-027) and privacy (REQ-YCH-026) requirements are part of the same requirement set | Implemented |
| A.2.4 | Review of the AI policy | This document and the SRS are revised per release (revision histories) | Implemented |

## A.3 Internal Organization

| Ref | Control | How Yachaq addresses it | Status |
|-----|---------|-------------------------|--------|
| A.3.2 | AI roles and responsibilities | Roles defined in §3.2 and in the SRS stakeholder model | Implemented |
| A.3.3 | Reporting of concerns | User-facing honest error and status surfaces expose problems early; a dedicated concern-reporting channel is planned | Target |

## A.4 Resources for AI Systems

| Ref | Control | How Yachaq addresses it | Status |
|-----|---------|-------------------------|--------|
| A.4.2 | Resource documentation | AI system description and boundary documented in §2 | Implemented |
| A.4.3 | Data resources | Data inventory in §4.1 and in [PROJ-4] §2 | Implemented |
| A.4.4 | Tooling resources | Tool inventory with plain-language descriptions (REQ-YCH-013.1) | Implemented |
| A.4.5 | System and computing resources | Self-hosted agent plus speech models sized to the deployment; honest model warm-up states (REQ-YCH-022.4) | Implemented (server-side) |
| A.4.6 | Human resources | Competence requirements per role in §3.2; operator-side staffing is the operator's matter | Partially implemented |

## A.5 Assessing Impacts of AI Systems

| Ref | Control | How Yachaq addresses it | Status |
|-----|---------|-------------------------|--------|
| A.5.2 | AI system impact assessment process | Assessment outline defined in §9 | Partially implemented |
| A.5.3 | Documentation of AI system impact assessments | Formal assessment records scheduled for the next release review (§9) | Target |
| A.5.4 | Assessing AI system impact on individuals or groups | Considered in §9 with product mitigations and privacy statement [PROJ-4] | Implemented |
| A.5.5 | Assessing societal impacts | Considered in §9 (language/locality, automation of routine work) | Implemented |

## A.6 AI System Life Cycle

| Ref | Control | How Yachaq addresses it | Status |
|-----|---------|-------------------------|--------|
| A.6.1.2 | Objectives for responsible development of AI system | Intended-use boundaries and oversight objectives in §2.2 and §7 | Implemented |
| A.6.1.3 | Processes for responsible AI system design and development | Requirements-first process with SRS, automated tests, and release reviews (NFR-MAINT-002–005) | Implemented |
| A.6.2.2 | AI system requirements and specification | The SRS [PROJ-1] is the specification; this document governs the AI aspects | Implemented |
| A.6.2.3 | Documentation of AI system design and development | SRS, this document, and the code documentation set [PROJ-6] | Implemented |
| A.6.2.4 | AI system verification and validation | Behavioral tests per requirement (TEST-YCH-001…030), device test matrix | Implemented |
| A.6.2.5 | AI system deployment | Store-distributed client; agent deployment is the operator's; configuration deploys through governed writes | Implemented (server-side) |
| A.6.2.6 | AI system operation and monitoring | Notification history, task outcomes, device last-seen, honest provider status (REQ-YCH-014.4, 017, 018, 019) | Implemented |
| A.6.2.7 | AI system technical documentation | Code documentation set with per-file coverage [PROJ-6] | Implemented |
| A.6.2.8 | AI system recording of event logs | Agent work log rendered as tool-use cards; conversation history as the record (REQ-YCH-008.5) | Implemented |

## A.7 Data for AI Systems

| Ref | Control | How Yachaq addresses it | Status |
|-----|---------|-------------------------|--------|
| A.7.2 | Data for development and enhancement of AI system | No training on user data; knowledge and memory are user-supplied operational data (§4) | Implemented |
| A.7.3 | Acquisition of data | User-initiated acquisition only; provenance shown (REQ-YCH-015.5) | Implemented |
| A.7.4 | Quality of data for AI systems | Quality criteria and round-trip guarantees in §4.3 | Implemented |
| A.7.5 | Data provenance | Provenance visible in-product (§4.4) | Implemented |
| A.7.6 | Data preparation | Limited to transcription and presentation (§4.5) | Implemented |

## A.8 Information for Interested Parties of AI Systems

| Ref | Control | How Yachaq addresses it | Status |
|-----|---------|-------------------------|--------|
| A.8.2 | System documentation and information for users | Plain-language user information (SRS Appendix A wording catalog), tool-use transparency (§6) | Implemented |
| A.8.3 | External reporting | Disclosure of third-party data paths (§6.3); evidence trail for reports | Implemented |
| A.8.4 | Communication of incidents | Evidence trail (transcripts, work logs, device registry) supports incident communication (§6.3) | Partially implemented |
| A.8.5 | Information for interested parties | This document, the SRS, and the privacy statement [PROJ-4] | Implemented |

## A.9 Use of AI Systems

| Ref | Control | How Yachaq addresses it | Status |
|-----|---------|-------------------------|--------|
| A.9.2 | Processes for responsible use of AI systems | Oversight levels (§7), tool policy (§8.2), honest states (REQ-YCH-030) | Implemented |
| A.9.3 | Objectives for responsible use of AI system | Intended-use boundaries (§2.2) presented as product requirements | Implemented |
| A.9.4 | Intended use of the AI system | Stated in §2.2 and enforced through bounded tools and oversight | Implemented |

## A.10 Third-Party and Customer Relationships

| Ref | Control | How Yachaq addresses it | Status |
|-----|---------|-------------------------|--------|
| A.10.2 | Allocation of responsibilities | Responsibilities disclosed at the point of configuration (§10) | Implemented |
| A.10.3 | Suppliers | Provider keys are user-owned and write-only; disclosure before enablement (REQ-YCH-014.3, 020.6) | Implemented |
| A.10.4 | Customers | The user holds full access, export, and deletion rights over their own data (REQ-YCH-025, 026) | Implemented |

---

# 12. METRICS, MONITORING, AND INCIDENT COMMUNICATION

| Metric | What it evidences | Target |
|--------|-------------------|--------|
| Tool-step fidelity: steps shown in the UI vs the agent's work log | Transparency (A.8.2) | 1:1 match (Target) |
| Configuration write confirmation coverage | Change management (A.6.2) | 100% of writes confirmed (Target) |
| Honest-state coverage: screens with loading/empty/error states | Responsible use (A.9) | 100% of data-backed screens (Target) |
| User rights exercised in-product | Data governance (A.7, and [PROJ-4]) | Every right has a working path |
| Disclosure-before-enablement coverage | Third-party relationships (A.10) | 100% of integrations (Target) |

Review cadence: this document is reviewed per release and whenever the tool inventory, model configuration options, or integration set changes. Incident communication uses the evidence trail described in §6.3.

---

# 13. RELATED DOCUMENTS

| Reference ID | Document | Relationship |
|-------------|----------|--------------|
| [PROJ-1] | `ISO_SRS_YACHAQ_APP.md` — Software Requirements Specification | Requirement identifiers cited throughout |
| [PROJ-2] | `ISO_27001_ANNEX_A_CONTROLS.md` — ISO/IEC 27001 Annex A mapping | Security controls referenced by the oversight and data sections |
| [PROJ-4] | `LOPDP_ECUADOR_PRIVACY.md` — Data-protection statement | Data inventory and data-subject rights |
| [PROJ-6] | `app/docs/code/` — Code documentation set | Technical documentation evidence (A.6.2.7) |
| [REF-4] | ISO/IEC 42001:2023 | Management-system topics and Annex A control objectives |
| [REF-11] | ISO/IEC 42005:2025 | Guidance on AI system impact assessment (informative) |

---

# Document Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-12-18 | AI Governance Reviewer | Initial AI management notes with Annex A (A.2–A.10) mapping, governance sections, and impact assessment outline |

---

# Document Approval

| Role | Name | Signature | Date |
|------|------|-----------|------|
| Project Sponsor | | | |
| Technical Lead | | | |
| AI Governance Reviewer | | | |

---

*End of AI Management Notes*

*This document records alignment with ISO/IEC 42001:2023 topics and reference controls. It does not claim ISO/IEC 42001 certification for Yachaq or for any operating organization.*
