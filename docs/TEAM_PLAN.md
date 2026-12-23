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
  - **Owner** (overall team leader): sees everyone in every office.
  - **Office leader:** sees the members of their own office. Their own list is also tracked, like a member's.
  - **Member:** sees only their own data.
- **Joining:** each office has an invite link. Before joining, the person sees:
  > **Join Luminary Team · Office 1**
  > Your team leaders will be able to see your daily tasks, weekly goals, check-ins and history, just like you do.
  > **[ Join team ]**  Cancel
- After joining, **Settings → Team** shows the team, office and who can see the member's list.
- Firebase security rules enforce who can see what, so a modified app can't read other people's data.
- The owner's existing personal account and tasks carry over unchanged.

## Visibility

- Leaders see **everything** the member sees: personal tasks, assigned tasks, weekly goals, check-ins and history.

## Daily tasks

- Members add their own tasks, as now.
- Leaders occasionally **assign** tasks to an office, everyone, or chosen people, with a due date.
  - Assigned tasks appear in the member's normal Today list, labelled **"From [leader]"**.
  - Members can **only tick** assigned tasks (not edit or delete them).
  - Leaders see who has completed each assigned task.

## Morning: "Post today's list"

- The digital version of showing the paper list in the morning.
- The member adds their tasks, then taps **Post today's list** once. They can still add tasks afterwards.
- **Deadline: 12 PM**, the same for both offices.
- A reminder at **11 AM** if the list hasn't been posted.
- The leader dashboard shows, for each member, **✅ Posted 8:42 AM**, **⏳ Not yet**, or **❌ Missed** (nothing posted by 12 PM).
- Posting late shows on the dashboard but does **not** affect streaks.

## Check-ins and streaks

- A day counts as **checked in automatically** once all of that day's tasks are done, personal and assigned.
- A day with no tasks counts neither way.
- **Free day:** each member chooses Saturday, Sunday or none. It never breaks a streak.
- **Streak freeze:** one per week (Monday to Sunday), used automatically on the first missed working day.
  History shows "🧊 Freeze used". A second missed day that week breaks the streak. Unused freezes don't carry over.
- Weekly goals do **not** affect the daily check-in or streak.

## Weekly goals

- Leaders see each member's weekly goals and progress.
- Leaders can assign weekly goals (for example "3 client visits this week"); members can only tick them.
- They show on the leader dashboard, in history, in the 🎯 badge and in the leaderboard.

## Badges

| Badge | Earned when |
|---|---|
| 🌱 First check-in | You finish all of your tasks for a day, for the first time |
| 📅 First week | You check in on every working day of a week |
| 🔥 5-day streak | 5 check-ins in a row |
| ⚡ 10-day streak | 10 in a row |
| 🏆 30-day consistency | 30 in a row |
| 💯 100 tasks | 100 tasks completed in total |
| 🎯 Weekly goal achiever | All of your weekly goals done in a week |
| 💪 Comeback | You check in again the day after missing one |

## Other features

- **Leader dashboard:** for each office, every member's list posted status, progress (for example 4/6),
  check-in and streak, plus weekly goal progress. Tap a member to see their full Today, Week and History.
- **Announcements:** a pinned card at the top of Today, with a "seen by 12 of 20" count for leaders.
- **Upcoming:** a simple list of deadlines, meetings and events (not a full calendar grid), with "Add to my calendar".
- **Leaderboard:** opt-in, weekly, resets every Monday. Ranks by consistency (days checked in ÷ working days)
  plus weekly goals completed, not by number of tasks. Shows the top 5 and the member's own position.
- **Weekly report:** an automatic Monday summary for each office, downloadable as a spreadsheet.
- **Reminders:** at most one "check in today" reminder a day, at a time each member chooses, plus the 11 AM
  "post your list" reminder. Members can turn the hourly reminders off.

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

1. **Foundation:** the team, offices and roles; invite links with the join notice; member names and free-day
   setting; the rules for who sees what; the existing account carries over.
2. **Leader dashboard + assigned tasks:** the office dashboards with list posted, progress, check-in and streak;
   viewing a member's full lists; assigning tasks and weekly goals; the Post today's list button and its reminder.
3. **Consistency:** automatic check-ins and streaks with the free day and weekly freeze; the 8 badges;
   check-in history for members and leaders.
4. **Team extras:** announcements, the Upcoming list and the weekly leaderboard.
5. **Admin + later:** managing members (change office, make someone a leader, remove someone), team settings,
   the weekly spreadsheet report; later, instant notifications, the nudge button, the Play Store and iPhone.
