# LumiTrack for teams: plan

Status: **planned, not started.** This is the agreed plan for turning LumiTrack into a team app for
the Luminary Team. Nothing here is built yet.

## Goal

Replace the paper to-do lists that members write and show their leaders every morning.
Submitting the day's list should take **less than two minutes a day**.

## Team structure

- **Team:** Luminary Team.
- **Offices:** Office 1 and Office 2 (more can be added later).
- **Roles:**
  - **Overall team leader**, shown as **Mr. Joseph Alalade**: sees everyone in every office.
  - **Office team leaders**, shown as **Office 1 Team Leader** and **Office 2 Team Leader**: see the members
    of their own office. Their own lists are also tracked, like a member's.
  - **Member:** sees only their own data.
- These display titles are stored as team settings, not fixed in the code, so Mr. Alalade can change them in
  the app (for example if a leader changes or a new office opens) without a new version.
- **Joining:** each office has an invite link. Before joining, the person sees:
  > **Join Luminary Team · Office 1**
  > Your team leaders will be able to see your daily tasks, weekly goals, check-ins and history, just like you do.
  > **[ Join team ]**  Cancel
- After joining, **Settings → Team** shows the team, office and who can see the member's list, for example:
  > **Team:** Luminary Team · Office 1
  > **Can see your list:** Mr. Joseph Alalade, Office 1 Team Leader
- Firebase security rules enforce who can see what, so a modified app can't read other people's data.
- Mr. Alalade's existing personal account and tasks carry over unchanged.

## Onboarding

**1. Creating the team (once).** Mr. Alalade (the owner of the current LumiTrack account) goes to
**Settings → Team → Create team**, enters "Luminary Team", and the app creates Office 1 and Office 2.
He becomes the overall team leader. His existing tasks and history stay as they are.

**2. Adding office team leaders**, in either of two ways:

- **Invite as leader:** **Office 1 → Invite team leader** creates a private link that works **once** and expires
  after 7 days. The person joins directly as Office 1 Team Leader.
- **Promote a member:** **Office 1 → Members → [name] → Make Office 1 Team Leader**. This is also how leaders
  are changed later.

**3. Member links.** Each office has a reusable **member link** that can be posted in its WhatsApp group, plus
a short **invite code** as a backup (for example `OF1-K7P4`).

- WhatsApp doesn't make app-only links (`lumitrack://…`) clickable, so the link points to a small free web page
  on Firebase Hosting (for example `lumitrack-….web.app/join/OF1-K7P4`) with two buttons:
  **Install LumiTrack** (downloads the app) and **Open in LumiTrack** (opens the join screen).
- Leaders can **reset** an office's link at any time, which stops the old one working.

**4. A new member's journey** (aim: under 3 minutes):

1. Tap the link in the WhatsApp group.
2. First time only: install the app (Android asks once to allow installing from this source, until there's a
   Play Store listing).
3. Create an account: name, email and password.
4. See the join notice (above) and tap **Join team**.
5. Pick a free day (Saturday, Sunday or none) and a reminder time.
6. Wait for approval, then land on **Today** with a tip: "Add your tasks, then tap Post today's list by 12 PM."

**5. Approval.** Every new member must be approved before joining, by **Mr. Alalade or their office's team
leader**:
> "Ada Bello wants to join Office 1. **Approve** / **Decline**"

Leaders invited with the one-time leader link don't need approval.

**6. Later changes.**

- **Moving offices:** Mr. Alalade moves a member to another office; their history moves with them.
- **Leaving:** a leader removes the member, or the member taps **Leave team** in Settings. Leaders lose access to
  their list; the person keeps their own data.
- **New office:** Mr. Alalade adds "Office 3", which gets its own links and leader title.

## Protecting leader roles

- **Enforced by Firebase, not just the app.** The team record stores Mr. Alalade's account ID as the overall
  team leader. Firebase security rules allow **only that account** to change leader titles and team settings,
  make or remove office team leaders, move members between offices, and hand over the overall leader role.
  A modified app can't get around this.
- **Office team leaders** can approve and remove members of **their own office only**.
- **Members** can't change their own role or approve themselves.
- **Copycat teams** are separate and empty: anyone can create a team with the same name, but it has no access to
  this team's members or data. People join only through links shared by Mr. Alalade or the office team leaders.
- **Role badges:** a **👑 Overall Team Leader** badge appears only on the real overall leader's account, and
  **⭐ Office 1 Team Leader** / **⭐ Office 2 Team Leader** badges only on the real office leaders. Badges come from
  the account's role, never from its name.
- **Names are free:** members can use any display name. Leaders cross-check, and the badges show who really
  holds each role.
- **Handing over** the overall leader role requires re-entering the password.
- **Account safety:** the overall leader should use a strong, unique password and keep his email secure (password
  resets go there). Later, with the paid Firebase plan: two-step sign-in (SMS code) for leader accounts.

## Visibility

- Leaders see **everything** the member sees: personal tasks, assigned tasks, weekly goals, check-ins and history.

## Daily tasks

- Members add their own tasks, as now.
- Leaders occasionally **assign** tasks to an office, everyone, or chosen people, with a due date.
  - **Mr. Alalade** can assign to Office 1, Office 2, everyone, or chosen people from either office.
  - **Office team leaders** can assign only within their own office: all of it, or chosen people in it. The
    Office 1 Team Leader can't assign to Office 2, and the other way round. Firebase enforces this.
  - The same rules apply to assigned weekly goals.
  - Assigned tasks appear in the member's normal Today list, labelled **"From [leader]"**.
  - Members can **only tick** assigned tasks (not edit or delete them).
  - Leaders see who has completed each assigned task.

## Check-in and check-out

Two moments each day, like the paper routine:

- **Check-in (morning):** the digital version of showing the paper list. The member adds their tasks, then
  taps **Post today's list** once. They can still add tasks afterwards.
  - **Deadline: 12 PM**, the same for both offices. Posting after 12 PM is a **late check-in**.
  - A reminder at **11 AM** if they haven't checked in.
- **Check-out (automatic):** happens as soon as all of that day's tasks are done, personal and assigned.

**Statuses** (shown on the leader dashboard for each member):

| Status | When |
|---|---|
| ⏳ Not checked in | The member hasn't tapped "Post today's list" yet |
| ✅ Checked in, 8:42 AM | They posted their list by 12 PM |
| 🟠 Late check-in, 1:15 PM | They posted after 12 PM |
| 🏁 Checked out, 5:10 PM | Every task for the day is done |
| ❌ Missed | The day ended with no check-in |

**Edge cases:**

- Adding a task after checking out returns the member to "Checked in" until it's done. The status at the end
  of the day is what counts.
- Finishing every task without having tapped Post checks the member in and out together. The check-in is
  marked late if it's after 12 PM.
- A day with no tasks counts neither way.

## Streaks

- **Streaks count checked-out days** (days where every task got done).
- **On-time check-ins** are shown separately, for example "5 of 5 on time this week", on the dashboard and in
  the leaderboard. They don't affect streaks, so finishing all your work but posting at 12:05 doesn't break one.
- **Free day:** each member chooses Saturday, Sunday or none. It never breaks a streak.
- **Streak freeze:** one per week (Monday to Sunday), used automatically on the first missed working day.
  History shows "🧊 Freeze used". A second missed day that week breaks the streak. Unused freezes don't carry over.
- Weekly goals do **not** affect check-in, check-out or streaks.

## Weekly goals

- Leaders see each member's weekly goals and progress.
- Leaders can assign weekly goals (for example "3 client visits this week"); members can only tick them.
- They show on the leader dashboard, in history, in the 🎯 badge and in the leaderboard.
- Leaders see a member's weekly goals in full, the same as their daily tasks.

## WhatsApp follow-up after 3 missed check-ins (free)

- Members can add their **WhatsApp number** in Settings. Only their leaders (Mr. Alalade and their office team
  leader) can see it.
- The leader dashboard flags anyone with **3 or more missed check-ins in a row**:
  "⚠️ Ada Bello: no check-in for 3 days".
  - Counts: working days with no check-in.
  - Doesn't count: the member's free day, or a day covered by their streak freeze.
- Next to them is a **💬 WhatsApp** button. It opens a WhatsApp chat with that member (a `wa.me` link) with the
  message below already typed in. The leader can edit it, then just taps Send.
- No Meta setup, paid plan or message charges. If a member hasn't added a number, the button is greyed out with
  "No WhatsApp number added".
- **Later**, with the paid Firebase plan and Meta's WhatsApp Business Platform, the same numbers could be used
  to send this automatically (members tick a consent box when adding their number).

**Pre-filled message** (the first name and number of days are filled in automatically):

> Hi Ada, hope you're doing well 😊
>
> I noticed you haven't checked in on LumiTrack for the last 3 days. Is everything okay?
>
> If something's getting in the way, just let me know and we'll sort it out. Otherwise, post today's list
> when you get a chance. You've got this 💪

## 12-week goals

- On the **Week** tab, a switch at the top: **This week | 12 weeks**.
- A 12-week cycle starts on a Monday. The screen shows "Week 6 of 12", the dates, and how much of the time has passed.
- **At most 5 goals** per cycle. Each has a title and an optional "why".
- **Progress**, measured one of two ways (the member picks):
  - **By number:** a target (for example 20 clients); the member taps to update where they are. 9 of 20 = 45%.
  - **By steps:** the percentage of the goal's steps ticked. 3 of 5 = 60%.
- **Plans** under each goal:
  - **One-off steps** (for example "Design homepage").
  - **Weekly actions** (for example "Call 10 prospects"), which automatically appear in the member's weekly goals
    every week of the cycle. This links 12-week goals → weekly goals → daily tasks.
- **On track:** progress compared with time passed. At week 6 (50% of the time): 🟢 On track at 50% or more,
  🟠 Slightly behind at 35–49%, 🔴 Behind below 35%.
- **End of cycle:** a short review of what was achieved, then "Start the next 12 weeks", with the option to carry
  unfinished goals over.
- Leaders see members' 12-week goals, like everything else.
- Built with the team version (not before).

## Birthdays

- Members can add their birthday (day and month only, no year) in their profile, with "Show my birthday to the team"
  (on by default).
- On the day, **everyone in the Luminary Team** (both offices) sees a card at the top of Today:
  "🎂 It's Ada's birthday today!" with a **💬 Wish on WhatsApp** button that opens a chat with
  "Happy birthday Ada! 🎉 Wishing you a wonderful year ahead." already typed (if the member added a number).
- The birthday person sees their own card with confetti: "Happy birthday, Ada! 🎉 The whole Luminary Team is
  celebrating you today."
- **🎉 Celebrate** button on the card: anyone can tap it once. The birthday person sees "14 people celebrated
  you today 🎉". No chat.
- The birthday person also gets one notification at 8 AM on the day, scheduled by their own phone.
- **Upcoming birthdays (leaders only):** the leaders' Upcoming list shows birthdays in the next 7 days, for example
  "🎂 Ada Bello, Thursday", so they can plan something. Mr. Alalade sees both offices; each office team leader sees
  their own office. Members don't see upcoming birthdays, only the card on the day.
- Birthdays on 29 February show on 28 February in non-leap years. Birthdays don't affect streaks, check-ins or the
  leaderboard.
- No server or paid plan needed: each app checks the saved birthdays against today's date when opened.

## Badges

| Badge | Earned when |
|---|---|
| 🌱 First check-out | You finish all of your tasks for a day, for the first time |
| 📅 First week | You check out on every working day of a week |
| 🔥 5-day streak | 5 check-outs in a row |
| ⚡ 10-day streak | 10 in a row |
| 🏆 30-day consistency | 30 in a row |
| 💯 100 tasks | 100 tasks completed in total |
| 🎯 Weekly goal achiever | All of your weekly goals done in a week |
| 💪 Comeback | You check out again the day after missing one |

## Other features

- **Leader dashboard:** for each office, every member's check-in/check-out status (see above), progress
  (for example 4/6), on-time check-ins this week and streak, plus weekly goal progress. Tap a member to see their full Today, Week and History.
- **Announcements:** a pinned card at the top of Today, with a "seen by 12 of 20" count for leaders.
- **Upcoming:** a simple list of deadlines, meetings and events (not a full calendar grid), with "Add to my calendar".
- **Leaderboard:** opt-in, weekly, resets every Monday. Ranks by consistency (days checked out ÷ working days,
  plus on-time check-ins) and weekly goals completed, not by number of tasks. Shows the top 5 and the member's own position.
- **Weekly report:** an automatic Monday summary for each office, downloadable as a spreadsheet.
- **Reminders:** the 11 AM check-in reminder, plus at most one "finish your list to check out" reminder a day,
  at a time each member chooses. Members can turn the hourly reminders off.

## Things to avoid

- An internal chat system (WhatsApp is used for communication).
- Too many notifications.
- Complicated scoring systems.
- So many dashboard charts that members stop using the app.

## Platforms and cost

- **Android, Windows and Mac** for now. The few iPhone users also have Android phones.
- **Firebase free plan** for now. Each member's app saves a small daily summary, which the dashboards and
  leaderboard read, so 100–200 people fit within the free limits.
- **Later, with Firebase's pay-as-you-go plan:** instant notifications (announcements, new assignments)
  and a leader's "nudge everyone who hasn't checked in" button (at most once a day).
- **Later, if needed:** a Google Play listing, and an iPhone or web version.

## Phases

**Progress:** Phases 1 to 5 are built (the "later" items in phase 5 still need the pay-as-you-go plan or store accounts).
Phase 5 notes: the weekly report is in Team → Today (Mondays: "Last week's report is ready"); it opens for any
past week and downloads as a spreadsheet (CSV, opens in Excel or Google Sheets; on Android it opens the share
sheet). The overall leader role is handed over from Team settings. Members choose the time of the daily
"finish your list" reminder in Settings (5 PM by default, or off).
Phase 4 notes: the "Wish on WhatsApp" button opens the member's chat directly for their leaders (who can see
WhatsApp numbers); for everyone else it opens WhatsApp with the message typed, and they pick the chat.
Members who haven't finished a working day yet this week appear on the leaderboard with 0/0. Members join with a link or code from the download page
(daily-todo-5ec5d.web.app); app files are in the public `lumitrack-downloads` repository.
Phase 2 notes: a member's dashboard status updates when they open LumiTrack (or tick from a widget or
notification), while missed check-ins are worked out from their last check-in, so they count even if
the app isn't opened. Mr. Alalade can change the check-in deadline in team settings.

1. **Foundation:** the team, offices and roles with editable display titles (Mr. Joseph Alalade, Office 1 and
   Office 2 Team Leader); onboarding (one-time leader links, office member links and codes, the join web page,
   the join notice, approval); member names and free-day setting; the rules for who
   sees what; Mr. Alalade's existing account carries over.
   - *Built without the join web page for now:* the repository is private, so it can't host the page or let members
     download the app. Options: Firebase Hosting (free, needs a one-time setup) or making the repository public.
2. **Check-in/check-out + leader dashboard + assigned tasks:** the Post today's list button, automatic
   check-out and the 11 AM reminder; the office dashboards with each member's status, progress and streak;
   viewing a member's full lists; assigning tasks and weekly goals.
3. **Consistency:** streaks (counting check-outs) with the free day and weekly freeze; on-time check-in counts;
   the 8 badges; check-in/check-out history for members and leaders; 12-week goals.
4. **Team extras:** announcements, the Upcoming list, birthdays and the weekly leaderboard.
5. **Admin + later:** managing members (change office, make someone a leader, remove someone), team settings,
   the weekly spreadsheet report; later, instant notifications, the nudge button, the Play Store and iPhone.
6. **Sponsors (added after Phase 5):** each member can add one sponsor with the sponsor's personal code; nothing is
   shared until the sponsor accepts. The sponsor, and everyone above them in the line, then sees the member's day,
   goals and history, can send them tasks and weekly goals ("From … (Sponsor)"), sees their WhatsApp number and
   has them in a weekly report. There are no switches to turn this off. Once accepted, only the overall team leader
   can change or remove a sponsor (Team → Members). Sponsors who aren't leaders get a Team tab with "My people";
   leaders who sponsor get a People section.
