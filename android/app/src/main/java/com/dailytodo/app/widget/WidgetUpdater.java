package com.dailytodo.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import com.dailytodo.app.MainActivity;
import com.dailytodo.app.R;

/** Draws both widgets from the saved data. */
public class WidgetUpdater {

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        int[] listIds = mgr.getAppWidgetIds(new ComponentName(context, TodayWidgetProvider.class));
        for (int id : listIds) {
            mgr.updateAppWidget(id, buildList(context, id));
            mgr.notifyAppWidgetViewDataChanged(id, R.id.widget_list);
        }
        int[] compactIds = mgr.getAppWidgetIds(new ComponentName(context, CompactWidgetProvider.class));
        for (int id : compactIds) mgr.updateAppWidget(id, buildCompact(context));
    }

    /** Opens the app with a lumitrack:// link (the web app handles open, add, addgoal, done and goal). */
    static PendingIntent link(Context context, String uri, int requestCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uri), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, requestCode, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Switches one list widget between Today and Week. */
    static PendingIntent modeSwitch(Context context, int widgetId, boolean week) {
        Intent intent = new Intent(context, TodayWidgetProvider.class);
        intent.setAction(TodayWidgetProvider.ACTION_MODE);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        intent.putExtra(TodayWidgetProvider.EXTRA_WEEK, week);
        return PendingIntent.getBroadcast(context, widgetId * 2 + (week ? 1 : 0), intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static String summary(Context context, WidgetData d, boolean week) {
        if (!d.signedIn) return context.getString(R.string.widget_sign_in);
        if (week) {
            if (d.isWeekStale()) return context.getString(R.string.widget_stale);
            if (d.goalsTotal > 0 && d.goalsDone >= d.goalsTotal) return "🔥 All goals done! 🎉";
            return "🔥 " + d.goalsDone + "/" + d.goalsTotal + " goals";
        }
        if (d.isStale()) return context.getString(R.string.widget_stale);
        String s = d.total > 0 && d.done >= d.total ? "🔥 All done! 🎉" : "🔥 " + d.done + "/" + d.total + " done";
        if (d.streak > 0) s += " · 🏆 " + d.streak;
        return s;
    }

    static RemoteViews buildList(Context context, int widgetId) {
        WidgetData d = WidgetData.load(context);
        boolean week = WidgetData.isWeekMode(context, widgetId);
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_today);

        // Today | Week switch
        int on = context.getColor(R.color.widget_accent);
        int off = context.getColor(R.color.widget_muted);
        v.setTextColor(R.id.widget_tab_today, week ? off : on);
        v.setTextColor(R.id.widget_tab_week, week ? on : off);
        v.setInt(R.id.widget_tab_today, "setBackgroundResource", week ? 0 : R.drawable.widget_tab_on);
        v.setInt(R.id.widget_tab_week, "setBackgroundResource", week ? R.drawable.widget_tab_on : 0);
        v.setOnClickPendingIntent(R.id.widget_tab_today, modeSwitch(context, widgetId, false));
        v.setOnClickPendingIntent(R.id.widget_tab_week, modeSwitch(context, widgetId, true));

        v.setTextViewText(R.id.widget_summary, summary(context, d, week));
        v.setOnClickPendingIntent(R.id.widget_summary, link(context, "lumitrack://open", 1));
        int total = week ? d.goalsTotal : d.total;
        int done = week ? d.goalsDone : d.done;
        v.setProgressBar(R.id.widget_progress, Math.max(total, 1), done, false);
        v.setOnClickPendingIntent(R.id.widget_add, link(context, week ? "lumitrack://addgoal" : "lumitrack://add", week ? 4 : 2));

        // The list (a separate data URI per widget and mode, so Android doesn't reuse the wrong one).
        Intent svc = new Intent(context, TaskListService.class);
        svc.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        svc.putExtra(TodayWidgetProvider.EXTRA_WEEK, week);
        svc.setData(Uri.parse("lumitrack-widget://list/" + widgetId + "/" + (week ? "week" : "today")));
        v.setRemoteAdapter(R.id.widget_list, svc);
        v.setEmptyView(R.id.widget_list, R.id.widget_empty);
        int empty;
        if (!d.signedIn) empty = R.string.widget_sign_in;
        else if (week) empty = d.goalsTotal > 0 ? R.string.widget_all_goals_done : R.string.widget_no_goals;
        else empty = d.total > 0 ? R.string.widget_all_done : R.string.widget_no_tasks;
        v.setTextViewText(R.id.widget_empty, context.getString(empty));
        v.setOnClickPendingIntent(R.id.widget_empty, link(context, "lumitrack://open", 1));

        Intent template = new Intent(Intent.ACTION_VIEW, null, context, MainActivity.class);
        template.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setPendingIntentTemplate(R.id.widget_list, PendingIntent.getActivity(context, 3, template,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));

        // Quote of the hour
        boolean allDone = !week && d.total > 0 && d.done >= d.total;
        String quote = d.signedIn ? d.quoteForNow(allDone && !d.doneQuotes.isEmpty() ? d.doneQuotes : d.quotes) : "";
        v.setTextViewText(R.id.widget_quote, quote);
        v.setViewVisibility(R.id.widget_quote, quote.isEmpty() ? View.GONE : View.VISIBLE);
        return v;
    }

    static RemoteViews buildCompact(Context context) {
        WidgetData d = WidgetData.load(context);
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_compact);
        v.setProgressBar(R.id.compact_ring, Math.max(d.total, 1), d.done, false);
        v.setTextViewText(R.id.compact_count, d.signedIn ? "🔥" + d.done + "/" + d.total : "–");
        String next;
        if (!d.signedIn) next = context.getString(R.string.widget_sign_in);
        else if (d.isStale()) next = context.getString(R.string.widget_stale);
        else if (d.nextTask() == null) next = context.getString(d.total > 0 ? R.string.widget_all_done : R.string.widget_no_tasks);
        else {
            WidgetData.Item first = d.nextTask();
            next = (first.starred ? "★ " : "") + first.title;
        }
        v.setTextViewText(R.id.compact_next, next);
        v.setTextViewText(R.id.compact_streak, d.signedIn && d.streak > 0 ? "🏆 " + d.streak : "");
        String quote = d.signedIn ? d.quoteForNow(d.shortQuotes) : "";
        v.setTextViewText(R.id.compact_quote, quote);
        v.setViewVisibility(R.id.compact_quote, quote.isEmpty() ? View.GONE : View.VISIBLE);
        v.setOnClickPendingIntent(R.id.compact_root, link(context, "lumitrack://open", 1));
        return v;
    }
}
