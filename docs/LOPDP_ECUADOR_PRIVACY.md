# LOPDP-Aligned Data-Protection Statement

## Yachaq — Mobile Application for a Self-Hosted AI Agent (Ecuador)

---

**Document ID:** PRIV-LOPDP-YCH-2026-001

**Version:** 1.0

**Date:** 2026-12-18

**Status:** Draft

**Prepared for:** Yachaq

**Scope:** Data-protection statement for the Yachaq mobile application (Android + iOS) aligned with the Ley Orgánica de Protección de Datos Personales (LOPDP, Ecuador, 2021), with GDPR principles applied as international best practice: what data exists, where it lives, the lawful basis for processing, data-subject rights, retention, and cross-border posture.

**Classification:** Internal Use

---

## Document Control

| Version | Date | Author | Description |
|---------|------|--------|-------------|
| 1.0 | 2026-12-18 | Security & Privacy Lead | Initial LOPDP-aligned data-protection statement: data inventory, lawful basis, rights, retention, and cross-border posture |

---

## Approval

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Project Sponsor | | | |
| Security & Privacy Lead | | | |
| Technical Lead | | | |

---

# Table of Contents

1. [Purpose and Scope](#1-purpose-and-scope)
2. [Roles and Data Inventory](#2-roles-and-data-inventory)
3. [Processing Principles](#3-processing-principles)
4. [Lawful Basis for Processing](#4-lawful-basis-for-processing)
5. [Data-Subject Rights](#5-data-subject-rights)
6. [Retention and Deletion](#6-retention-and-deletion)
7. [International Transfers and Cross-Border Posture](#7-international-transfers-and-cross-border-posture)
8. [Security Measures](#8-security-measures)
9. [Incident Notification Posture](#9-incident-notification-posture)
10. [Governance and Accountability](#10-governance-and-accountability)
11. [Requirement Cross-Reference](#11-requirement-cross-reference)
12. [Limitations and Legal Note](#12-limitations-and-legal-note)

---

# 1. PURPOSE AND SCOPE

## 1.1 Purpose

This statement describes how personal data is handled when a person uses Yachaq to work with their own self-hosted AI agent, so that:

- data subjects understand what data exists about them and where it lives;
- the processing of personal data follows the principles of the LOPDP (Ecuador, 2021) and, as best practice, GDPR principles;
- every data-subject right recognized by the LOPDP has a concrete, working path inside the product;
- reviewers can trace each privacy commitment to a product requirement in the Software Requirements Specification [PROJ-1].

## 1.2 Scope and Limitations

**In scope:** data processed through the Yachaq mobile application and stored on the user's own AI agent server (for example, `https://manari.yachaq.ai/`).

**Out of scope:** data the user chooses to route through third-party services they configure themselves (model providers, messaging channels) — although the product discloses those data paths (§7) — and the operating organization's own personnel data.

**Nature of this document:** this is a product data-protection statement aligned with the LOPDP. It is not legal advice and does not replace a review by qualified counsel of the specific processing activities of each deploying organization.

---

# 2. ROLES AND DATA INVENTORY

## 2.1 Roles

| Role | Who holds it | Basis |
|------|--------------|-------|
| Data controller (responsable del tratamiento) | The user, or the organization the user operates the agent for. The user decides the purposes and means of processing | The agent is self-hosted on the user's infrastructure |
| Data processor on the user's behalf | The AI agent server, operated by the user | Processing occurs on the user's own system |
| Tooling | The Yachaq mobile application is an access channel: it displays and edits the user's data and holds only what is needed to operate | REQ-YCH-026.1 |
| Third parties | Model providers and messaging channels the user elects to connect | Disclosed before enablement (§7) |

The application's developer does not operate a cloud service that receives the user's conversation content: no conversation content is transmitted to the developer (REQ-YCH-026.1, REQ-YCH-026.2).

## 2.2 Data Inventory

| Data category | Examples | Where it lives | Purpose | Lawful basis (§4) | Sensitivity |
|---------------|----------|----------------|---------|-------------------|-------------|
| Conversation content | Messages, agent answers, tool work logs | Agent server (user's) | Provide the assistant the user asked for | Performance of the service at the user's request | May contain personal data of the user and third parties |
| Media and attachments | Photos, screenshots, files, voice notes | Agent server (workspace media) | Support the user's requests | Performance of the service | Content-dependent |
| Voice recordings and transcripts | Voice notes, dictation audio, transcripts | Agent server; transcript in the conversation | Transcribe and answer | Performance of the service | Biometric-quality audio handled as sensitive |
| Knowledge items | Documents and notes the user imports | Agent server | Ground the agent's answers in user-chosen material | User direction (consent to store) | Content-dependent |
| Memory entries | Facts and preferences the agent retains | Agent server | Personalize assistance | User direction; correctable and deletable at any time | Personal preferences and facts |
| Workspace files and projects | Files, project folders, git imports | Agent server | Execute the user's work | Performance of the service | Content-dependent |
| Configuration | System prompt sections, tool policy, model parameters | Agent server | Define agent behavior | User direction | May contain identifying details |
| Device and session data | Device registry entries, session credentials, server identity fingerprint | Agent server + phone (platform-protected storage) | Authenticate paired phones | Performance of the service; security obligation | Device identifiers |
| Interface preferences | Theme, language, layout, notification preferences | Phone (local storage) | Operate the interface | Performance of the service | Non-sensitive |
| Export and backup archives | User-generated copies of the above | User-controlled destinations | Enable access and portability rights | User request | Same as source data |

## 2.3 Where Data Lives (Summary)

1. **The user's AI agent server** — all content: conversations, files, projects, knowledge, memory, agenda, configuration.
2. **The phone** — the device identity key (in secure hardware), session material, interface preferences, and display caches of content.
3. **Nowhere else by default** — no vendor-operated cloud account receives conversation content.

---

# 3. PROCESSING PRINCIPLES

Aligned with the LOPDP principles and with GDPR principles as best practice:

| Principle | How the product applies it | Requirement |
|-----------|---------------------------|-------------|
| Consent / user direction | The user initiates every processing flow: pairing, sending messages, importing knowledge, creating memory, enabling integrations | REQ-YCH-001, 015, 016, 020 |
| Lawfulness | Processing serves only the features the user invokes; no secondary use of content | REQ-YCH-026.3 |
| Purpose limitation | Data collected is used solely to provide the invoked feature; no analytics on content | REQ-YCH-026.2, 026.3 |
| Proportionality / data minimization | The application collects only device identity, session state, and preferences; content lives server-side | REQ-YCH-026.1, 026.2 |
| Quality | Transcripts, prompt reassembly, and edits round-trip faithfully; previews show human text | REQ-YCH-006.3, 012.1, 022.2 |
| Security | Hardware-held keys, TLS-only transport, access control with revocation, log hygiene | REQ-YCH-002, 003, 019, 027 |
| Proactive accountability | Documented requirements, traceability, control mappings, and honest states; deletion and export paths for every data category | REQ-YCH-025, 026; [PROJ-2] |
| Transparency | Plain-language privacy statement in the product; disclosures before enabling third-party paths | REQ-YCH-026.5, 026.6 |

---

# 4. LAWFUL BASIS FOR PROCESSING

The LOPDP recognizes grounds of lawfulness that include the consent of the data subject, performance of a contract or pre-contractual measures, compliance with a legal obligation, protection of vital interests, public-interest tasks, and the legitimate interests of the controller under the conditions the law sets. Within a self-hosted assistant operated by the data subject or their organization, the applicable basis is identified per category:

| Processing | Lawful basis | Notes |
|------------|--------------|-------|
| Conversations, media, files, projects | Performance of the service the user requests (and, for the user's own personal data, the user's direction as controller) | The user initiates each exchange |
| Knowledge and memory | Consent of the data subject / explicit user direction | Fully correctable and deletable (REQ-YCH-015, 016) |
| Scheduled tasks and notifications | Performance of the service | User-created and user-revocable (REQ-YCH-017) |
| Device and session data | Performance of the service; legitimate interest in securing access | Revocable at any time (REQ-YCH-019) |
| Voice transcription | Performance of the service at the user's request | Audio handled as sensitive; transcript is the message (REQ-YCH-022.2) |
| Provider/channel integrations | Consent, given at enablement after disclosure | Disclosure before enablement (REQ-YCH-020.6) |
| Exports and backups | Compliance with the user's access and portability rights | Delivered only to user-chosen destinations (REQ-YCH-025.6) |

Where the user processes personal data of other people (for example, contacts who write through a connected channel), the user is the controller for that data and must identify their own lawful basis; the product supports this by keeping the data on the user's own infrastructure and providing complete deletion and export paths.

---

# 5. DATA-SUBJECT RIGHTS

Every right the LOPDP grants to data subjects is exercisable from inside the product. The rights are named per the LOPDP's rights of data subjects; the exact enumeration should be confirmed against the consolidated legal text by counsel (§12).

| Right | How it is exercised in the product | Requirement |
|-------|------------------------------------|-------------|
| Access | Conversation export (full transcript and metadata), backup archive, browsing of knowledge, memory, files, and device registry | REQ-YCH-025, 010, 015, 016, 019 |
| Rectification / updating | Editing memory entries and knowledge items; editing the system prompt sections; renaming conversations and files | REQ-YCH-015.3, 016.2, 012.2, 006.2 |
| Opposition | Turning off integrations, configuring notification preferences, disabling scheduled tasks, restricting tool policy | REQ-YCH-020.4, 018.4, 017.1, 013.3 |
| Portability | Structured export formats and full backup archives, delivered to user-controlled destinations | REQ-YCH-025.1, 025.2, 025.5 |
| Deletion | Deleting conversations, knowledge, memory, notifications, projects; unpairing and revoking devices (which destroys local key material) | REQ-YCH-006.2, 015.3, 016.3, 018.2, 021.6, 003.5 |
| Information / transparency | Plain-language privacy statement reachable from Settings; disclosures at each integration | REQ-YCH-026.5, 026.6 |

**Response process:** because the controller is the user operating their own system, most rights are satisfied immediately and directly in the product. Where a request reaches an organization operating the agent for others, the operator can answer from the agent's own data using the export, edit, and deletion tools above.

---

# 6. RETENTION AND DELETION

Retention is under the user's control: data is kept only while the user wants it, and every category has a deletion path.

| Data category | Retention | Deletion path |
|----------------|-----------|---------------|
| Conversation content and media | Until the user deletes the conversation | Delete conversation (REQ-YCH-006.2), applied to the agent's store |
| Knowledge items | Until the user removes them | Delete item (REQ-YCH-015.3) |
| Memory entries | Until the user corrects or removes them | Edit or delete entry (REQ-YCH-016.2, 016.3) |
| Scheduled tasks and their notifications | Until the user deletes or clears them | Delete task; clear notifications (REQ-YCH-017.1, 018.2) |
| Device and session data | Until revocation or unpairing | "Desvincular" / unlink (REQ-YCH-019.3), which also destroys local key material (REQ-YCH-003.5) |
| Interface preferences | Until the user changes them or the app is removed | Platform app-data removal |
| Export and backup archives | Controlled by the user after delivery | User-controlled storage |
| Application logs (technical) | Rotated per the logging configuration; contain no secrets, key material, or content (REQ-YCH-027.5) | Operator-side rotation |

Default posture: no content is retained by the application itself beyond display caches, and those caches are cleared on unpairing.

---

# 7. INTERNATIONAL TRANSFERS AND CROSS-BORDER POSTURE

## 7.1 Default Posture

Under the self-hosted model, personal data stays on the agent server that the user operates, and the application performs no cross-border movement of content on its own. When the agent runs on infrastructure located in Ecuador, the data remains in Ecuador.

## 7.2 User-Elected Third-Party Paths

Two configurations can result in data leaving the user's infrastructure. Both are elective, disclosed in plain language before enablement, and reversible:

| Path | What may leave the user's infrastructure | Disclosure | Control |
|------|------------------------------------------|------------|---------|
| Model providers | The prompt context necessary for generation | Stated before a provider credential is configured | Remove or replace the credential (REQ-YCH-014.3) |
| Messaging channels (WhatsApp and others) | Messages exchanged through the channel | "Mensajes que pasan por el canal" disclosure before enablement (REQ-YCH-020.6) | Disable the channel (REQ-YCH-020.4) |

Where the provider processes data outside Ecuador, the user (as controller) is responsible for meeting the LOPDP's requirements for international transfers — for example, ensuring an adequate level of protection or another lawful transfer mechanism. The product's contribution is full transparency at the decision point and immediate reversibility.

## 7.3 GDPR Alignment

As best practice, the product follows GDPR principles for international transfers: transparency, purpose limitation, data minimization, and contractual clarity between the user and the providers the user chooses.

---

# 8. SECURITY MEASURES

Security measures protecting personal data are specified as requirements and mapped to ISO/IEC 27001:2022 Annex A in [PROJ-2]. Summary:

| Measure | Requirement |
|---------|-------------|
| Device identity keys generated and held in the phone's secure hardware; non-exportable | REQ-YCH-003 |
| Proof-of-possession authentication; TLS 1.2+ transport with server identity verification | REQ-YCH-002 |
| Optional application lock (biometric or device passcode) | REQ-YCH-004 |
| Access limited to paired devices; revocation at any time with local key destruction | REQ-YCH-019 |
| Workspace containment: file operations cannot leave the active root | REQ-YCH-011 |
| No secrets, key material, or conversation content in logs or artifacts | REQ-YCH-025.4, 027.5 |
| Provider credentials write-only in the interface | REQ-YCH-014.3 |

---

# 9. INCIDENT NOTIFICATION POSTURE

If a security incident affects personal data processed through the product, the response is built on:

1. **Evidence available in-product**: conversation history, agent work logs, and the device registry with last-seen data (REQ-YCH-008.5, 019.1) let the controller establish what was accessed.
2. **Immediate containment**: revoking the affected device (REQ-YCH-019.3), rotating provider credentials (REQ-YCH-014.3), and disabling affected integrations (REQ-YCH-020.4).
3. **Notification duties of the controller**: where the controller is an organization, it must meet the LOPDP's notification obligations to the data protection authority and to affected data subjects within the timeframe the law establishes. The product's role is to make the facts and the affected data ascertainable quickly and completely.

---

# 10. GOVERNANCE AND ACCOUNTABILITY

| Activity | Practice | Evidence |
|----------|----------|----------|
| Requirement traceability | Every privacy commitment maps to a numbered requirement with acceptance criteria | [PROJ-1] REQ-YCH-026 and §11 below |
| Control mapping | Security posture mapped to ISO/IEC 27001:2022 Annex A | [PROJ-2] |
| AI governance | Tool-use transparency, oversight, and data governance notes | [PROJ-3] |
| Review cadence | This statement is reviewed at every release and whenever data categories, integrations, or providers change | Document revision history |
| Product verification | Privacy posture review and rights walkthrough are part of the test catalog | TEST-YCH-026 (SRS Appendix C) |
| Contact | Privacy questions are handled by the Security & Privacy Lead of the deploying organization | Approval block above |

---

# 11. REQUIREMENT CROSS-REFERENCE

| LOPDP topic | Requirement | SRS section |
|-------------|-------------|-------------|
| Data location and sovereignty | REQ-YCH-026.1, 026.8 | 3.2.1 |
| Data minimization | REQ-YCH-026.2 | 3.2.1 |
| Purpose limitation | REQ-YCH-026.3 | 3.2.1 |
| Rights: access and portability | REQ-YCH-025 | 3.1.25 |
| Rights: rectification and updating | REQ-YCH-012, 015, 016 | 3.1.12, 3.1.15, 3.1.16 |
| Rights: opposition | REQ-YCH-013, 017, 018, 020 | 3.1.13, 3.1.17, 3.1.18, 3.1.20 |
| Rights: deletion | REQ-YCH-003.5, 006.2, 015.3, 016.3, 019.3, 021.6 | 3.1.3, 3.1.6, 3.1.15, 3.1.16, 3.1.19, 3.1.21 |
| Transparency | REQ-YCH-026.5, 026.6 | 3.2.1 |
| Security of processing | REQ-YCH-002, 003, 004, 011, 019, 027 | 3.1.2–3.1.4, 3.1.11, 3.1.19, 3.2.2 |
| Third-party disclosures | REQ-YCH-014.3, 020.6 | 3.1.14, 3.1.20 |
| Retention control | REQ-YCH-026.7 | 3.2.1 |
| Honest error presentation | REQ-YCH-030 | 3.2.5 |

---

# 12. LIMITATIONS AND LEGAL NOTE

1. This statement describes product behavior aligned with the LOPDP. It is not legal advice.
2. Rights enumerations and procedural details (for example, response deadlines and authority procedures) should be confirmed against the consolidated LOPDP text and the guidance of Ecuador's data protection authority by qualified counsel before relying on them in a compliance program.
3. Where an organization deploys the agent for its own users or workforce, that organization is the data controller for that processing and must complete its own record of processing activities and, where applicable, its own registrations or notifications.
4. Nothing in this statement limits the user's control over their own data: the product provides complete export, correction, and deletion paths at all times.

---

# Document Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-12-18 | Security & Privacy Lead | Initial LOPDP-aligned data-protection statement: roles, data inventory, principles, lawful basis, rights, retention, cross-border posture, security and incident sections |

---

# Document Approval

| Role | Name | Signature | Date |
|------|------|-----------|------|
| Project Sponsor | | | |
| Security & Privacy Lead | | | |
| Technical Lead | | | |

---

*End of LOPDP-Aligned Data-Protection Statement*

*This statement aligns product behavior with the Ley Orgánica de Protección de Datos Personales (Ecuador, 2021) and GDPR principles as best practice. It does not constitute legal advice or a compliance certification.*
