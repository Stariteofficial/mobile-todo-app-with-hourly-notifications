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

## Visibility

- Leaders see **everything** the member sees: personal tasks, assigned tasks, weekly goals, check-ins and history.

## Daily tasks

- Members add their own tasks, as now.
- Leaders occasionally **assign** tasks to an office, everyone, or chosen people, with a due date.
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

1. **Foundation:** the team, offices and roles with editable display titles (Mr. Joseph Alalade, Office 1 and
   Office 2 Team Leader); invite links with the join notice; member names and free-day setting; the rules for who
   sees what; Mr. Alalade's existing account carries over.
2. **Check-in/check-out + leader dashboard + assigned tasks:** the Post today's list button, automatic
   check-out and the 11 AM reminder; the office dashboards with each member's status, progress and streak;
   viewing a member's full lists; assigning tasks and weekly goals.
3. **Consistency:** streaks (counting check-outs) with the free day and weekly freeze; on-time check-in counts;
   the 8 badges; check-in/check-out history for members and leaders.
4. **Team extras:** announcements, the Upcoming list and the weekly leaderboard.
5. **Admin + later:** managing members (change office, make someone a leader, remove someone), team settings,
   the weekly spreadsheet report; later, instant notifications, the nudge button, the Play Store and iPhone.
