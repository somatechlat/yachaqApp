# ISO/IEC 27001:2022 Annex A Control Mapping

## Yachaq — Mobile Application for a Self-Hosted AI Agent (Android + iOS)

---

**Document ID:** MAP-27001-YCH-2026-001

**Version:** 1.0

**Date:** 2026-12-18

**Status:** Draft

**Prepared for:** Yachaq

**Scope:** Mapping of the Yachaq mobile application's security posture to the control families of ISO/IEC 27001:2022 Annex A (A.5 Organizational, A.6 People, A.7 Physical, A.8 Technological), with emphasis on cryptographic key management, secure hardware, access control, data protection, and self-hosted data sovereignty.

**Compliance statement:** This document records an **alignment and control mapping**. It does not claim that Yachaq or its operator holds ISO/IEC 27001 certification.

**Classification:** Internal Use

---

## Document Control

| Version | Date | Author | Description |
|---------|------|--------|-------------|
| 1.0 | 2026-12-18 | Security & Privacy Reviewer | Initial Annex A control mapping (A.5–A.8) for the Yachaq mobile application, cross-referenced to REQ-YCH requirement identifiers |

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

1. [Purpose, Scope, and Method](#1-purpose-scope-and-method)
2. [System and Asset Context](#2-system-and-asset-context)
3. [Control Mapping — Families A.5 to A.8](#3-control-mapping--families-a5-to-a8)
   - 3.1 [A.5 Organizational Controls](#31-a5-organizational-controls)
   - 3.2 [A.6 People Controls](#32-a6-people-controls)
   - 3.3 [A.7 Physical Controls](#33-a7-physical-controls)
   - 3.4 [A.8 Technological Controls](#34-a8-technological-controls)
4. [Focus Areas](#4-focus-areas)
5. [Statement of Applicability Summary](#5-statement-of-applicability-summary)
6. [Related Documents](#6-related-documents)

---

# 1. PURPOSE, SCOPE, AND METHOD

## 1.1 Purpose

This document maps the security-relevant behavior of the Yachaq mobile application to the reference controls of ISO/IEC 27001:2022 Annex A, so that:

- Security reviewers can evaluate the application against a recognized control set;
- The project can evidence how each applicable control is satisfied, partially satisfied, or consciously excluded;
- Requirements in the Software Requirements Specification [PROJ-1] can be traced to control families and vice versa.

## 1.2 Scope and Limitations

**In scope:** the Yachaq mobile application (one Expo/React Native codebase for Android and iOS) and its immediate security behavior: device identity and key management, pairing and session establishment, access control to the agent, protection of data in transit and at rest on the phone, export/backup hygiene, and error/logging discipline.

**Out of scope:** the operating organization's administrative security program; the physical facilities and network perimeter of the self-hosted agent server; the server's own hardening. Where an Annex A control belongs to those domains, this document states so explicitly and assigns the status "Not applicable" or "Implemented (server-side)" with a justification.

**No certification claim:** ISO/IEC 27001 certification applies to an organization's management system after an independent audit. Nothing in this document asserts such certification. The statuses below describe engineering reality at the time of writing.

## 1.3 Method and Status Legend

Each mapped control is evaluated against the application's actual behavior, its verification evidence, and its requirement identifier in [PROJ-1]. Status values:

| Status | Meaning |
|--------|---------|
| **Implemented** | The control is satisfied by the application today, with verification evidence |
| **Implemented (server-side)** | The control is satisfied by the self-hosted agent deployment, outside the app binary |
| **Partially implemented** | The control is satisfied in part; the remainder is planned work with a stated gap |
| **Target** | The control is planned and specified but not yet fully verified at release |
| **Not applicable** | The control does not apply to a mobile client; the justification is stated |

---

# 2. SYSTEM AND ASSET CONTEXT

## 2.1 Protected Assets

| Asset | Description | Where it lives | Primary controls |
|-------|-------------|----------------|------------------|
| Device private key | Asymmetric key proving the phone's identity to the agent | Phone secure hardware (Secure Enclave / StrongBox / TEE) | A.8.24, A.8.5, REQ-YCH-003 |
| Session credentials | Server-issued session material for an authenticated app session | Platform-protected local storage | A.8.5, A.5.17, REQ-YCH-002 |
| Pairing records | Trusted device registry and server identity fingerprint | Agent server; summary on the phone | A.5.16, A.5.18, REQ-YCH-019 |
| Conversation content | Messages, tool work logs, media | Agent server (user's own infrastructure) | A.5.34, A.8.10, REQ-YCH-026 |
| Workspace files and projects | Files, project folders, git-imported repositories | Agent server | A.8.3, REQ-YCH-010, 011, 021 |
| Agent configuration | System prompt, tool policy, model configuration and credentials | Agent server | A.8.9, A.8.32, REQ-YCH-012–014 |
| Knowledge and memory | User-provided knowledge items and agent memory entries | Agent server | A.8.10, REQ-YCH-015, 016 |
| Provider credentials | Model-provider API keys supplied by the user | Agent server (write-only from the app) | A.8.11, REQ-YCH-014 |
| Export and backup archives | User-generated copies of their own data | User-controlled destinations | A.8.13, A.5.33, REQ-YCH-025 |

## 2.2 Data Sovereignty Posture

The defining security property of the product is self-hosted data sovereignty: conversation content, files, knowledge, memory, and configuration reside on the AI agent server that the user operates (for example, `https://manari.yachaq.ai/`). The mobile application is an authenticated access channel; it maintains no vendor-operated copy of user content. This posture is the basis for the mappings in A.5.19–A.5.23 (supplier and cloud services) and A.5.34 (privacy), and it is specified as REQ-YCH-026 in [PROJ-1].

---

# 3. CONTROL MAPPING — FAMILIES A.5 TO A.8

Control names follow ISO/IEC 27001:2022 Annex A (as detailed in ISO/IEC 27002:2022). The tables cover the controls relevant to a mobile client of a self-hosted server; controls belonging purely to organizational administration or facility management are listed with an explicit "Not applicable" justification or covered by the family note.

## 3.1 A.5 Organizational Controls

| Control ID | Control name | How Yachaq satisfies it | Status |
|-----------|--------------|-------------------------|--------|
| A.5.1 | Policies for information security | The security baseline for the product is documented as normative requirements (REQ-YCH-027, REQ-YCH-026) in the SRS; the operating organization adopts its own policy on top | Partially implemented |
| A.5.2 | Information security roles and responsibilities | Roles (mobile development, agent-server operation, QA, security/privacy review, AI governance) are defined in the SRS stakeholder model and this mapping's approval block | Implemented |
| A.5.3 | Segregation of duties | A mobile client operated by a single user has no internal duty separation to segregate; server administration is a separate role from app use | Not applicable |
| A.5.4 | Management responsibilities | Release approval and mapping review are part of the document approval workflow of this document suite | Implemented |
| A.5.7 | Threat intelligence | Dependency and vulnerability monitoring at release (REQ-YCH-027.6) feeds the release decision; platform security advisories are tracked by the framework toolchain | Partially implemented |
| A.5.8 | Information security in project management | Security requirements are raised as first-class requirements (REQ-YCH-002, 003, 011, 027) and verified by dedicated tests (TEST-YCH-002, 003, 011, 027) | Implemented |
| A.5.9 | Inventory of information and other associated assets | Asset inventory (§2.1), screen/route inventory (SRS Appendix D), and the paired-device registry (REQ-YCH-019.1) | Implemented |
| A.5.10 | Acceptable use of information and other associated assets | Tool policy (REQ-YCH-013) defines what the agent may do with the user's assets; plain-language disclosure governs channel use (REQ-YCH-020.6) | Implemented |
| A.5.12 | Classification of information | Data inventory with sensitivity classification is maintained in the LOPDP statement [PROJ-4] §2 | Implemented |
| A.5.13 | Labelling of information | Exported artifacts carry documented formats and brand-consistent naming (REQ-YCH-025.5, REQ-YCH-023.6); UI distinguishes content vs technical detail areas | Partially implemented |
| A.5.14 | Information transfer | All application–agent transfer is TLS 1.2+ with certificate verification and abort-on-mismatch (REQ-YCH-027.2); exports go to user-chosen destinations only (REQ-YCH-025.6) | Implemented |
| A.5.15 | Access control | Access is limited to paired devices with proof of possession of a hardware-held key (REQ-YCH-002); workspace access is bounded by containment (REQ-YCH-011) | Implemented |
| A.5.16 | Identity management | Each phone is a named device in the registry with platform, pairing date, and last-seen data (REQ-YCH-019.1) | Implemented |
| A.5.17 | Authentication information | Session credentials are server-issued, refreshed single-flight with one retry, stored in platform-protected storage, and never displayed (REQ-YCH-002.5, REQ-YCH-027.4) | Implemented |
| A.5.18 | Access rights | Rights are granted at pairing and removed at revocation; revocation takes effect within one session attempt and clears local session and key material (REQ-YCH-019.3–019.5) | Implemented |
| A.5.19 | Information security in supplier relationships | Third-party providers (model providers, messaging channels) are used only when the user configures them; responsibilities are disclosed in plain language before enablement (REQ-YCH-020.6, REQ-YCH-026.6) | Implemented |
| A.5.20 | Addressing information security within supplier agreements | The product discloses provider data paths; contractual terms with providers are the user's own arrangement | Partially implemented |
| A.5.21 | Managing information security in the ICT supply chain | The dependency set is framework open-source with audit at release (REQ-YCH-027.6); store distribution follows platform review policies | Partially implemented |
| A.5.23 | Information security for use of cloud services | No vendor cloud service holds user content; the agent is self-hosted (REQ-YCH-026.1). Model providers and channels are user-elected and disclosed | Implemented |
| A.5.24 | Information security incident management planning and preparation | Failure states are honest and classified (REQ-YCH-030); technical detail is logged for diagnosis (REQ-YCH-027.5); server-side incident handling is the operator's procedure | Partially implemented |
| A.5.25 | Assessment and decision on information security events | Security-relevant failures (certificate mismatch, containment rejection) are surfaced as security events rather than transient errors (REQ-YCH-002.4, REQ-YCH-011.3) | Implemented |
| A.5.26 | Response to information security incidents | Revocation is the primary containment action available from any paired phone (REQ-YCH-019); app lock and key destruction complete the response toolkit | Implemented |
| A.5.27 | Learning from information security incidents | Regression tests are added from findings; the mapping and SRS are revised per release (document revision histories) | Partially implemented |
| A.5.29 | Information security during disruption | Offline and resilience behavior is specified and tested: cached reads, held actions, no silent loss (REQ-YCH-029) | Implemented |
| A.5.30 | ICT readiness for business continuity | The application degrades honestly without the agent and recovers automatically; server continuity is the operator's responsibility (NFR-AVA-005) | Partially implemented |
| A.5.31 | Legal, statutory, regulatory and contractual requirements | LOPDP (Ecuador) alignment is maintained in [PROJ-4]; store policies are followed for both platforms (RC-007) | Implemented |
| A.5.33 | Protection of records | Exports and backups are complete, documented, and free of secrets (REQ-YCH-025.3–025.5); conversation records live on the user's server | Implemented |
| A.5.34 | Privacy and protection of PII | Full privacy statement [PROJ-4]; data minimization, purpose limitation, rights support (REQ-YCH-026) | Implemented |
| A.5.35 | Independent review of information security | External review of the security posture is scheduled for the release cycle; internal reviews are evidenced in this mapping | Target |
| A.5.36 | Compliance with policies, rules and standards for information security | Automated invariants (log hygiene, string audits, containment suite) enforce the documented rules in CI (TEST-YCH-011, 023, 027, 030) | Implemented |
| A.5.37 | Documented operating procedures | The document suite (SRS, this mapping, AI management notes, privacy statement, code documentation) records operating behavior | Implemented |

## 3.2 A.6 People Controls

| Control ID | Control name | How Yachaq satisfies it | Status |
|-----------|--------------|-------------------------|--------|
| A.6.1 | Screening | The application has no employees; the operating organization applies its own screening to anyone with server-administration rights | Not applicable |
| A.6.2 | Terms and conditions of employment | Same as A.6.1: an organizational control outside the product boundary | Not applicable |
| A.6.3 | Information security awareness, education and training | Plain-language security explanations educate users at the decision point (secure connection, app lock, integration disclosures); operator guidance lives in the documentation suite | Implemented |
| A.6.4 | Disciplinary process | Organizational control; not applicable to the product | Not applicable |
| A.6.5 | Responsibilities after termination or change of employment | The product equivalent is device lifecycle: unpairing and revocation remove access and destroy local key material (REQ-YCH-003.5, REQ-YCH-019) | Implemented |
| A.6.6 | Confidentiality or non-disclosure agreements | Organizational control for the operating organization; the product keeps content on the user's own server so no third party holds it by design | Not applicable |
| A.6.7 | Remote working | The product is designed for mobile, anywhere-use: app lock (REQ-YCH-004), secure hardware keys (REQ-YCH-003), revocation (REQ-YCH-019), and TLS-only transport (REQ-YCH-027.2) protect the remote case | Implemented |
| A.6.8 | Information security event reporting | Honest failure states with recovery actions let users notice and act on anomalies (REQ-YCH-030); a dedicated user-facing reporting channel is planned | Target |

## 3.3 A.7 Physical Controls

The physical family governs facilities. For Yachaq there are two physical domains: the user's phone (the client) and the user's server host (the agent). Facility controls of the server host are the operator's responsibility; the mobile-relevant controls are mapped below.

| Control ID | Control name | How Yachaq satisfies it | Status |
|-----------|--------------|-------------------------|--------|
| A.7.2 | Physical entry | The phone is protected by the platform lock and, optionally, the app lock (REQ-YCH-004); the server host is protected by the operator | Implemented |
| A.7.4 | Physical security monitoring | The paired-device registry with last-seen data lets the user notice unexpected devices and revoke them (REQ-YCH-019) | Implemented |
| A.7.5 | Protecting against physical and environmental threats | Server-side concern for the agent host; the phone client holds no bulk content to lose (REQ-YCH-026.1) | Not applicable |
| A.7.7 | Clear desk and clear screen | The app lock hides content when the app is backgrounded beyond the configured interval (REQ-YCH-004.3); previews can be hidden via visibility preferences (REQ-YCH-024.4) | Implemented |
| A.7.9 | Security of assets off-premises | The phone is off-premises by design: keys are hardware-bound and non-exportable, and revocation is remote (REQ-YCH-003.2, REQ-YCH-019) | Implemented |
| A.7.10 | Storage media | Local caches are minimal, in platform-protected storage; key material never leaves secure hardware; exports go only to user-chosen destinations (REQ-YCH-003, REQ-YCH-027.4) | Implemented |
| A.7.13 | Equipment maintenance | The app requires current platform versions (NFR-PORT-001/002) and ships framework updates through store releases | Partially implemented |
| A.7.14 | Secure disposal or re-use of equipment | Unpairing destroys local key material and sessions (REQ-YCH-003.5); server-side disposal is the operator's procedure | Implemented |

## 3.4 A.8 Technological Controls

| Control ID | Control name | How Yachaq satisfies it | Status |
|-----------|--------------|-------------------------|--------|
| A.8.1 | User endpoint devices | The phone is hardened by design: hardware keys, opt-in app lock, store-distributed signed builds (REQ-YCH-003, 004) | Implemented |
| A.8.2 | Privileged access rights | Server-side administrative access is the operator's domain; the app exposes no privileged escalation path | Not applicable |
| A.8.3 | Information access restriction | Workspace containment restricts every file operation to the active root; tool policy restricts agent capabilities (REQ-YCH-011, 013) | Implemented |
| A.8.4 | Access to source code | The product code is maintained in version control with review; no user content is embedded in it | Implemented |
| A.8.5 | Secure authentication | Asymmetric proof of possession with hardware-held keys, server identity verification, single-flight session refresh (REQ-YCH-002) | Implemented |
| A.8.7 | Protection against malware | Distribution is exclusively through Google Play and Apple App Store review; uploaded content stays on the user's server | Partially implemented |
| A.8.8 | Management of technical vulnerabilities | Dependency audit at release, framework updates through the store pipeline (REQ-YCH-027.6) | Partially implemented |
| A.8.9 | Configuration management | Agent configuration (prompt, tool policy, model) is read from and written to the real server configuration with byte-identical prompt reassembly (REQ-YCH-012, 013, 014) | Implemented |
| A.8.10 | Information deletion | Deletion is available for conversations, knowledge, memory, notifications, projects, and device sessions, and applies to the agent's store (REQ-YCH-006, 015, 016, 018, 019, 021) | Implemented |
| A.8.11 | Data masking | Provider API keys are write-only: the UI shows presence and status, never the secret (REQ-YCH-014.3) | Implemented |
| A.8.12 | Data leakage prevention | No conversation content in logs, crash output, or analytics; no secrets in artifacts (REQ-YCH-026.2, REQ-YCH-027.5) | Implemented |
| A.8.13 | Information backup | User-driven export and backup archives generated by the agent and delivered to user-controlled destinations (REQ-YCH-025) | Implemented |
| A.8.14 | Redundancy of information processing facilities | Server-side concern for the agent host; the app recovers state from the server after interruption (REQ-YCH-029.4) | Implemented (server-side) |
| A.8.15 | Logging | Application logs exist for diagnosis with a hard hygiene rule: no secrets, no key material, no content at any verbosity (REQ-YCH-027.5) | Implemented |
| A.8.16 | Monitoring activities | Tool-use transparency (REQ-YCH-008), device last-seen monitoring (REQ-YCH-019), and notification history (REQ-YCH-018) give the user observable activity | Implemented |
| A.8.18 | Use of privileged utility programs | No privileged utilities ship in the client; server-side tools are governed by the tool policy (REQ-YCH-013) | Implemented |
| A.8.19 | Installation of software on operational systems | App updates arrive only as signed store releases; the agent's plugins are managed by the operator | Implemented |
| A.8.20 | Networks security | All traffic is TLS 1.2+ within a single authenticated channel; no plain-HTTP fallback exists (REQ-YCH-027.2) | Implemented |
| A.8.21 | Security of network services | The live-update WebSocket runs inside the same authenticated TLS channel with a polling fallback (REQ-YCH-007.3, REQ-YCH-029.5) | Implemented |
| A.8.22 | Segregation of networks | Server-side topology is the operator's domain; the app connects only to the configured agent endpoint | Implemented (server-side) |
| A.8.24 | Use of cryptography | Hardware-backed ECDSA device identity, non-exportable keys, SHA-256 certificate fingerprint verification, TLS 1.2+ transport (REQ-YCH-002, 003) | Implemented |
| A.8.25 | Secure development life cycle | Requirements-first development with this SRS, automated tests, security suites, and release reviews (NFR-MAINT-002–005) | Implemented |
| A.8.26 | Application security requirements | This SRS is the application security requirements document (REQ-YCH-027 and the security requirement set) | Implemented |
| A.8.27 | Secure system architecture and engineering principles | Trust anchored in secure hardware; least privilege through containment and tool policy; fail-closed verification of the server identity (REQ-YCH-002, 011, 013) | Implemented |
| A.8.28 | Secure coding | Static analysis and linting clean at every commit (NFR-MAINT-003); input validation on all file and configuration paths (REQ-YCH-011.2) | Implemented |
| A.8.29 | Security testing in development and acceptance | Dedicated security suites: handshake (TEST-YCH-002), key lifecycle (TEST-YCH-003), containment (TEST-YCH-011), secret hygiene (TEST-YCH-014), revocation (TEST-YCH-019), artifact scans (TEST-YCH-027) | Implemented |
| A.8.31 | Separation of development, test and production environments | Automated tests run against controlled fixtures; production surfaces show only live agent data (BC-004); test conversations are removed after device runs | Implemented |
| A.8.32 | Change management | Configuration writes (prompt, tool policy, model) are explicit, confirmed, and verifiable; code changes are reviewed and released through the store pipeline (REQ-YCH-012.5, 014) | Implemented |
| A.8.33 | Test information | Test fixtures are synthetic and confined to automated tests; real user data is never used as test data | Implemented |
| A.8.34 | Protection of information systems during audit testing | Reviews and audits are read-only against production; device QA uses dedicated test conversations that are deleted afterwards | Implemented |

---

# 4. FOCUS AREAS

## 4.1 Cryptographic Key Management

The device identity is an asymmetric key generated inside the phone's secure hardware and made non-exportable (REQ-YCH-003). Key use is bound to user presence when the app lock is enabled; key destruction occurs at unpairing and revocation. No artifact leaving the device — export, backup, log, or crash report — may contain key material (REQ-YCH-003.6, REQ-YCH-025.4). Controls: A.8.24, A.8.5, A.8.12, A.8.15.

## 4.2 Secure Hardware

On iOS the key lives in the Secure Enclave; on Android in StrongBox where available, otherwise the Trusted Execution Environment (REQ-YCH-003.1). The application detects and records the protection class in use and reports capability limits honestly (REQ-YCH-003.3). Controls: A.8.1, A.8.24, A.7.10.

## 4.3 Access Control

Access is three-layered: (1) pairing establishes device trust through a proof of possession; (2) the agent authorizes only registered devices; (3) the app lock optionally gates the interface itself. Revocation from any paired phone removes a device's rights within one session attempt and clears its local session and key material (REQ-YCH-019). Controls: A.5.15, A.5.16, A.5.18, A.8.3, A.8.5.

## 4.4 Data Protection and Data Sovereignty

User content lives on the user's own agent server. The application collects only what is needed to operate, sends no conversation content to any vendor service, discloses third-party data paths before the user enables them, and makes every data-subject right exercisable in the product (REQ-YCH-026). Controls: A.5.23, A.5.31, A.5.33, A.5.34, A.8.10, A.8.12, A.8.13. See [PROJ-4].

---

# 5. STATEMENT OF APPLICABILITY SUMMARY

The counts below reflect the mapping tables of §3.

| Family | Mapped | Implemented | Implemented (server-side) | Partially implemented | Target | Not applicable |
|--------|--------|-------------|--------------------------|----------------------|--------|----------------|
| A.5 Organizational | 31 | 21 | 0 | 8 | 1 | 1 |
| A.6 People | 8 | 3 | 0 | 0 | 1 | 4 |
| A.7 Physical | 8 | 6 | 0 | 1 | 0 | 1 |
| A.8 Technological | 30 | 25 | 2 | 2 | 0 | 1 |
| **Total** | **77** | **55** | **2** | **11** | **2** | **7** |

**Exclusions and justifications:**

| Excluded controls | Justification |
|-------------------|---------------|
| A.5.3 Segregation of duties | Single-user mobile client; no internal duties to segregate. Server administration is a distinct role held by the operator |
| A.6.1, A.6.2, A.6.4, A.6.6 | Employment-related organizational controls; the product has no personnel. Operator-side staff controls remain the operator's responsibility |
| A.7.5 Protecting against physical and environmental threats | Facility protection of the server host; the phone client holds no bulk content by design (REQ-YCH-026.1) |
| A.8.2 Privileged access rights | No privileged escalation exists in the client; server administration is operator-side |

Controls not listed in §3 belong to domains outside this mapping's scope (for example, supplier audits A.5.22, network segregation at the facility level, and the remaining organizational administration controls). They are governed by the operating organization's own information security program and, for the server, by its operational documentation.

---

# 6. RELATED DOCUMENTS

| Reference ID | Document | Relationship |
|-------------|----------|--------------|
| [PROJ-1] | `ISO_SRS_YACHAQ_APP.md` — Software Requirements Specification | Source of the REQ-YCH requirement identifiers cited throughout this mapping |
| [PROJ-3] | `ISO_42001_AI_MANAGEMENT.md` — AI management notes | AI governance alignment; shares the tool-policy and model-configuration evidence |
| [PROJ-4] | `LOPDP_ECUADOR_PRIVACY.md` — Data-protection statement | Privacy controls (A.5.34) and the data inventory (A.5.12) referenced above |
| [REF-3] | ISO/IEC 27001:2022 (Annex A) and ISO/IEC 27002:2022 | Control names and family structure |

---

# Document Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-12-18 | Security & Privacy Reviewer | Initial mapping of families A.5–A.8 with focus areas and applicability summary |

---

# Document Approval

| Role | Name | Signature | Date |
|------|------|-----------|------|
| Project Sponsor | | | |
| Technical Lead | | | |
| Security & Privacy Lead | | | |

---

*End of ISO/IEC 27001:2022 Annex A Control Mapping*

*This document records alignment and control mapping. It does not claim ISO/IEC 27001 certification for Yachaq or for any operating organization.*
