# CareMate HK — Elderly Caregiver Platform v1.1.0 (working name)

Medicine stock alerts, appointment escort checklists, community resources and an
emergency contact card, companion to Elder Med Card. Pure front-end PWA: no account,
no ads, no tracking, data stays on the device. First opening needs a network
connection; afterwards it works offline.

> **Important**: reminders and notes only. No medical advice, no dose judgement,
> no drug-interaction checking. Follow your doctor and pharmacist; ask them about
> missed doses or feeling unwell. In an emergency call 999.

Features: stock estimation with low-stock/expiry alerts, taken-dose deduction with
undo, refill list printing; three-stage escort checklists (before/during/after),
post-visit notes, ICS export; verified official resources (999, Caregiver Support
Hotline 182183, SWD 2343 2255, 1823; checked 2026-12-19); emergency card A4/wallet
printing; simple/advanced modes, Traditional/Simplified/English, three font sizes,
high contrast, reduced motion; Elder Med Card backup import; password-encrypted backup (AES-GCM-256 + PBKDF2, shared with Elder Med Card; password never stored or uploaded and cannot be recovered); no external AI and no
API keys — health data is never uploaded; never any ads.

Tests: `node tests/run-tests.js`, `python3 tests/browser_test.py`,
`python3 scripts/automate.py`.
Status: private pilot, not publicly deployed, no payments. Name/trademark unchecked.

## License

MIT License — open source, free for anyone to use. See [LICENSE](LICENSE).

v1.1.0: a local restore point is saved before importing (mistakes can be undone), 5 MB import cap, trilingual import messages; allergy data kept both ways with Elder Med Card; update check queries same-origin version.json only.
