# Seams demo video: script

Total length: 153 seconds (2 min 33 s, loudness -16 LUFS). Every scene between the cards is a live recording of Seams in Jira on the development site, with the demo loaded in project SEAMA.

Video: https://youtu.be/k8OmdLX1e8M

## Shot list

| Scene | Length (s) | Screen |
|---|---|---|
| s01-title | 15.8 | Card. "Seams": which teams are stuck on each other's work, and who to ask. |
| s02-why | 16.2 | Card. A Payments story blocked by a Legal task; nobody watching the link; "Day 8" and "Any update on this?". |
| s03-demo | 16.0 | Live, admin page: the demo as loaded ("Demo loaded in project SEAMA, across AWS Support, Front End Wizards, Legal and Marketing", "The Teamwork Graph shows all 6 demo links between teams"). On screen: "Demo loaded before recording; it takes under a minute". |
| s04-map | 28.0 | Live, Apps → Seams, AWS Support: the map; pick Legal: the pair panel (we wait 2, they wait 1, oldest wait); the list narrows to Legal; Why on the SEAMA-15 row: the graph path. Real speed. |
| s05-ask | 22.8 | Live, SEAMA-1 → Seams panel → Ask on the SEAMA-15 seam: the suggested person (the test bot, the assignee) and the reason, the preview; Send; "Asked just now". Sped-up parts marked 1.25x, 1.6x and 4x. |
| s06-rovo | 22.7 | Live, Rovo → agent Seams: "What is my team waiting on from other teams?" → which team → "AWS Support" → five items with who to ask. Sped up 1.5x to 8x while the agent works, marked. |
| s07-admin | 14.1 | Live, admin page: Check asks now ("1 ask checked"); the Privacy line. Real speed. |
| s08-close | 19.2 | Card. The Q_BLOCKED_BY Cypher query as persisted; "1 call", "Runs on Atlassian", "Public"; github.com/duongnq2798/seams. |

## Narration

ElevenLabs, voice Matilda, model `eleven_multilingual_v2`, with character timestamps for the captions.

- **s01:** This is Seams, a Forge app for Jira. It shows a team lead which teams are stuck on each other's work, how long each side has waited, and who to ask. Everything after the next card is the app running live, in Jira.
- **s02:** Cross-team blockers hide in links. One team's story waits on another team's task, and nobody on either side is watching the link. Eight days later, someone finally asks. Seams makes those seams visible, from the Teamwork Graph.
- **s03:** On the admin page, Load demo creates one project with twenty-four work items, spread over four of my own teams, with real blocks links and epics between them. In under a minute, the Teamwork Graph sees every link between teams.
- **s04:** This is the seam map for AWS Support. The teams we share work with sit around us, and a dashed line means someone on that seam has no assignee. Pick Legal: the pair panel shows we wait on them twice, they wait on us once, and the oldest wait. Below, only the seams with Legal remain. Every seam explains itself: Why shows the graph path it came from.
- **s05:** On a work item, the Seams panel lists the same seams. Ask suggests who to ask, and why: here, the assignee of the item we wait on, a test account. Send posts a normal Jira comment, as me, with a mention. Seams then checks it every hour: answered, resolved, or no reply.
- **s06:** The Seams agent in Rovo answers the same question. I ask what my team is waiting on. It asks which team I mean, because I belong to several. Then it lists what AWS Support waits on, with who to ask for each item, and the ask I just sent. It only reads: asks are sent from the page or the panel.
- **s07:** The admin page checks asks on demand, and shows the weekly personal data report: Seams stores account IDs only, and erases closed accounts.
- **s08:** One persisted Cypher query walks team, work item, blocks, work item, other team, in a single call, as the person using it. Seams runs on Atlassian, with no egress. The code and every live proof are public.

## How it was made

- Takes: Playwright over the Chrome DevTools Protocol drives a signed-in Chrome with real mouse events; a drawn Windows pointer follows them. The page itself is recorded with the DevTools screencast, so no other window, address bar, tab strip or taskbar can appear in a frame.
- The only person asked in s05 is the test bot account; the ask is a real Jira comment on SEAMA-15.
- `prep.py` cuts each take, crops to the part of the page the scene is about (the crop follows the page when it scrolls) and speeds up waits; every sped-up span is marked on screen.
- `gen-data.py` turns the narration timestamps into scene lengths and captions; Remotion 4.0.544 composes the cards, the live clips, the LIVE IN JIRA label and the captions.

## Changes from the plan

- s03 shows the demo as already loaded, with a note on screen, instead of Load demo on camera: removing SEAMA to load it again would have lost the ask history the other scenes show. The load time comes from the Plan 2 live check.
- s05 uses SEAMA-1 and its SEAMA-15 seam instead of SEAMA-7, because there the test bot is the suggested person, so nothing has to be changed by hand before Send.
- The s04, s05 and s06 narration says a little more than the plan's text, so the words land on what the footage shows.
