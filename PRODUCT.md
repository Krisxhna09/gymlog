# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Serious lifters: people who train on a program and care about working loads, personal records and estimated 1RM. They log between sets or right after a session, usually on a phone in the gym, and review trends on a larger screen.

## Product Purpose

Gymlog keeps strength training and body measurements in one record. A lifter logs sets, reps and load, weighs in daily, checks height monthly, and sees volume, PRs, estimated 1RM, body-weight trend and BMI side by side. Success is a lifter who logs every session and every weigh-in without friction and can see whether bodyweight and strength are moving the way their program intends.

## Positioning

Body and training together: lifting volume and PRs sit next to body weight, height and BMI in one account, with daily weigh-in reminders (in-app and Web Push) and monthly height check-ins that nudge the record to stay complete.

## Operating Context

- Logged in the gym on a phone (installable PWA, bottom dock on mobile), reviewed on desktop (sidebar layout).
- Per-account metric (kg/cm) or imperial (lbs/ft-in) units; values stored canonically and converted everywhere.
- Reminders run in the user's IANA timezone at a chosen time, with snooze (15m, 1h, 4h, until tomorrow) and resume.

## Capabilities and Constraints

- Workout log: create, edit, filter, delete entries (date, exercise, sets, reps, load, notes) with automatic volume.
- Measurements: body weight and height history, SVG progress charts, BMI.
- Reminders: daily weigh-in, monthly height prompt, master toggle, snooze, Web Push.
- Account: unit system, password change (revokes other sessions), session management.
- Accounts use a user ID (3–32 chars), not email. Single user per account; no coach/team features.
- Stack: React 19 + Vite client, Express 5 + MySQL 8 server, lucide-react icons, self-hosted fonts via @fontsource.
- No billing exists. Undecided: pricing and plans.

## Brand Commitments

- Name: Gymlog. Mobile-first, installable.

## Evidence on Hand

- Live deployment: https://gymlog-d2sc.onrender.com/
- Security facts that are true: Argon2id password hashing, MySQL prepared statements, CSRF protection, rate limiting.
- No testimonials, user counts, press, or pricing exist. Do not fabricate them.

## Product Principles

1. Logging is the product: every core entry is reachable in one or two taps.
2. Body and training are read together, never in separate silos.
3. Numbers are the hero: loads, deltas and dates are shown precisely in the user's units.
4. Trustworthy by default: private data, honest claims, no invented social proof.
