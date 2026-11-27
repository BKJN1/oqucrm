# OquCRM: 6-minute demo script

Source: `docs/PLAN.md` section 6, story "Aliya, a manager at an education center, starts her day".

Items marked **[check in app]** are UI labels and routes not yet confirmed in the running build. Rehearse once and replace them with the real labels.

## Before the demo (checklist)

- [ ] Cloud Supabase project awake: open the dashboard in the morning before the defense
- [ ] Seed loaded: `npx supabase db reset` locally, or the seed on the cloud project
- [ ] Browser profiles already logged in, one per role: admin, head, manager (aliya)
- [ ] Phone connected to the Telegram bot (mobile data, not the venue Wi-Fi)
- [ ] AI cache warmed for the demo messages; `AI_DEMO_MODE=cache_only` ready as a switch
- [ ] Recorded video (backup) and the same app on a local Supabase, both tested

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | admin@oqu.kz | demo1234 |
| Head of Sales | head@oqu.kz | demo1234 |
| Manager (Aliya) | aliya@oqu.kz | demo1234 |

These are local seed accounts for the demo only.

## Script

| Time | Step | Exact actions | What to say |
|---|---|---|---|
| 0:00 to 0:30 | 1. Manager login and dashboard | Open `/ru` (or `/en`); log in as aliya@oqu.kz; the dashboard opens. Point to the new leads card and the conversion figure. **[check in app]** | "Aliya starts her day. She sees new leads and conversion without asking anyone." |
| 0:30 to 1:30 | 2. Client writes in Telegram | On the phone, open the bot and send a message in Kazakh (for example, a question about the English course price). Switch to the laptop: the inbox shows the new conversation at the top without a reload. Open the contact card; a new contact and a deal in "New" appear. **[check in app: inbox route, contact card]** | "The message arrives in real time. The contact and the deal were created automatically." |
| 1:30 to 2:45 | 3. AI assistant | Open the conversation, click "Suggest reply" **[check in app]**. Show the streamed Kazakh text. Edit one word, click Send. The reply arrives on the phone. Then click "Create deal from chat"; show the course, child age, budget and time filled in. Click Confirm. | "AI writes a draft; the manager edits and sends. Nothing is saved without a click." |
| 2:45 to 3:30 | 4. Kanban | Open the pipeline board **[check in app]**. Drag the deal from "Trial booked" to "Trial done", then to "Paid". Show that the dashboard numbers changed (go back to the dashboard). | "Each move updates the funnel and the dashboard." |
| 3:30 to 4:00 | 5. Global search | Press Cmd+K (Ctrl+K on Windows). Type "Aidar". Show grouped results: contact, deal and course. **[check in app]** | "Search covers three entity types and works with partial names." |
| 4:00 to 4:30 | 6. Language switch | Use the language switcher: EN, then RU, then KK. Show the dashboard and the deal card in each language. **[check in app]** | "Every screen, error and date is translated." |
| 4:30 to 5:30 | 7. Admin and roles | Log out. Log in as admin@oqu.kz. Open `/admin` **[check in app]**: create a test user, change a role, edit a course. Log out. Log in as aliya@oqu.kz and open `/admin` directly in the address bar: show the refusal. Open a deal URL that belongs to another manager: show that it is not found. | "Access is enforced on the server. The manager cannot see the admin panel or another manager's deal." |
| 5:30 to 6:00 | 8. Summary | Return to the slides, slide 3 (objectives) and slide 11 (results). Name which objectives the demo covered. | "Here is what was shown against each objective." |

## Plan B (if something fails)

| Problem | Action |
|---|---|
| Telegram does not respond or the webhook is down | Use the simulator button (admin only, `/api/dev/simulate` **[check in app]**). It creates the same incoming message through the same handler. Say: "I simulate the incoming message, the same code path runs." |
| Claude API is slow or unavailable | Switch on `AI_DEMO_MODE=cache_only`, or let the template reply appear. Say: "AI is unavailable, so the system shows a template." |
| No internet at the venue | Run the app on the laptop with local Supabase (`npx supabase start`, `npm run dev`). Use the simulator for Telegram. |
| Everything fails | Play the recorded video (on the laptop and on the USB stick), then show the code in the repository and the ER and use-case diagrams. |
| Browser session expired | Keep one tab per role logged in before the demo; if needed, re-login with the password above (no new accounts). |

## Timing rule

If the demo runs over 5:45, skip step 6 (language switch) and show only one language. Keep step 7 (roles): it is the most valuable part for the security criterion.
