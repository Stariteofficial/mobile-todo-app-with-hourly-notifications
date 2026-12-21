package com.dailytodo.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;
import com.dailytodo.app.MainActivity;
import com.dailytodo.app.R;

/** Draws both widgets from the saved data. */
public class WidgetUpdater {

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        int[] listIds = mgr.getAppWidgetIds(new ComponentName(context, TodayWidgetProvider.class));
        for (int id : listIds) mgr.updateAppWidget(id, buildList(context, id));
        if (listIds.length > 0) mgr.notifyAppWidgetViewDataChanged(listIds, R.id.widget_list);
        int[] compactIds = mgr.getAppWidgetIds(new ComponentName(context, CompactWidgetProvider.class));
        for (int id : compactIds) mgr.updateAppWidget(id, buildCompact(context));
    }

    /** Opens the app with a lumitrack:// link (the web app handles open, add and done). */
    static PendingIntent link(Context context, String uri, int requestCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uri), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, requestCode, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static String summary(Context context, WidgetData d) {
        if (!d.signedIn) return context.getString(R.string.widget_sign_in);
        if (d.isStale()) return context.getString(R.string.widget_stale);
        String s = d.done + " of " + d.total + " done";
        if (d.streak > 0) s += " · 🔥 " + d.streak;
        return s;
    }

    static RemoteViews buildList(Context context, int widgetId) {
        WidgetData d = WidgetData.load(context);
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_today);
        v.setTextViewText(R.id.widget_summary, summary(context, d));
        v.setProgressBar(R.id.widget_progress, Math.max(d.total, 1), d.done, false);
        v.setOnClickPendingIntent(R.id.widget_header, link(context, "lumitrack://open", 1));
        v.setOnClickPendingIntent(R.id.widget_add, link(context, "lumitrack://add", 2));

        Intent svc = new Intent(context, TaskListService.class);
        svc.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.widget_list, svc);
        v.setEmptyView(R.id.widget_list, R.id.widget_empty);
        v.setTextViewText(R.id.widget_empty, context.getString(
            !d.signedIn ? R.string.widget_sign_in : d.total > 0 ? R.string.widget_all_done : R.string.widget_no_tasks));
        v.setOnClickPendingIntent(R.id.widget_empty, link(context, "lumitrack://open", 1));

        // Each row fills in its own link (done or open); the template must be mutable for that.
        Intent template = new Intent(Intent.ACTION_VIEW, null, context, MainActivity.class);
        template.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setPendingIntentTemplate(R.id.widget_list, PendingIntent.getActivity(context, 3, template,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));
        return v;
    }

    static RemoteViews buildCompact(Context context) {
        WidgetData d = WidgetData.load(context);
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_compact);
        v.setProgressBar(R.id.compact_ring, Math.max(d.total, 1), d.done, false);
        v.setTextViewText(R.id.compact_count, d.signedIn ? d.done + "/" + d.total : "–");
        String next;
        String label;
        if (!d.signedIn) {
            label = "";
            next = context.getString(R.string.widget_sign_in);
        } else if (d.isStale()) {
            label = "";
            next = context.getString(R.string.widget_stale);
        } else if (d.tasks.isEmpty()) {
            label = "";
            next = context.getString(d.total > 0 ? R.string.widget_all_done : R.string.widget_no_tasks);
        } else {
            WidgetData.Item first = d.tasks.get(0);
            label = context.getString(R.string.widget_next_up);
            next = (first.starred ? "★ " : "") + first.title;
        }
        v.setTextViewText(R.id.compact_label, label);
        v.setTextViewText(R.id.compact_next, next);
        v.setTextViewText(R.id.compact_streak, d.signedIn && d.streak > 0 ? "🔥 " + d.streak + (d.streak == 1 ? " day" : " days") : "");
        v.setOnClickPendingIntent(R.id.compact_root, link(context, "lumitrack://open", 1));
        return v;
    }
}
