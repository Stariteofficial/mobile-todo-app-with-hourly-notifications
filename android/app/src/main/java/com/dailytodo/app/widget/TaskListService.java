package com.dailytodo.app.widget;

import android.content.Context;
import android.content.Intent;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StrikethroughSpan;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import com.dailytodo.app.R;
import java.util.ArrayList;
import java.util.List;

/** Supplies the rows of the list widget: today's tasks or this week's goals. */
public class TaskListService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Factory(getApplicationContext(), intent.getBooleanExtra(TodayWidgetProvider.EXTRA_WEEK, false));
    }

    static class Factory implements RemoteViewsFactory {
        private final Context context;
        private final boolean week;
        private List<WidgetData.Item> items = new ArrayList<>();

        Factory(Context context, boolean week) {
            this.context = context;
            this.week = week;
        }

        @Override public void onCreate() { onDataSetChanged(); }
        @Override public void onDataSetChanged() {
            WidgetData d = WidgetData.load(context);
            items = !d.signedIn ? new ArrayList<>() : week ? d.goals : d.tasks;
        }
        @Override public void onDestroy() { items.clear(); }
        @Override public int getCount() { return items.size(); }
        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int position) { return position; }
        @Override public boolean hasStableIds() { return false; }

        @Override
        public RemoteViews getViewAt(int position) {
            RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_today_item);
            if (position >= items.size()) return row;
            WidgetData.Item item = items.get(position);
            if (item.done) {
                // Finished: struck through and greyed, below the unfinished ones.
                SpannableString s = new SpannableString(item.title);
                s.setSpan(new StrikethroughSpan(), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                row.setTextViewText(R.id.item_title, s);
                row.setTextColor(R.id.item_title, context.getColor(R.color.widget_muted));
            } else {
                row.setTextViewText(R.id.item_title, item.title);
                row.setTextColor(R.id.item_title, context.getColor(R.color.widget_text));
            }
            row.setImageViewResource(R.id.item_check_icon, item.done ? R.drawable.widget_check_done : R.drawable.widget_check);
            row.setViewVisibility(R.id.item_star, !week && item.starred && !item.done ? View.VISIBLE : View.GONE);
            boolean counted = week && item.target > 1;
            row.setViewVisibility(R.id.item_count, counted ? View.VISIBLE : View.GONE);
            if (counted) row.setTextViewText(R.id.item_count, item.progress + "/" + item.target);
            // Tapping the circle ticks a task off (or back on), or adds +1 to a goal (or -1 on a finished one).
            String tap = week ? (item.done ? "lumitrack://goalundo?id=" : "lumitrack://goal?id=")
                              : (item.done ? "lumitrack://undone?id=" : "lumitrack://done?id=");
            row.setOnClickFillInIntent(R.id.item_check, new Intent().setData(Uri.parse(tap + Uri.encode(item.id))));
            row.setOnClickFillInIntent(R.id.item_title, new Intent().setData(Uri.parse("lumitrack://open")));
            return row;
        }
    }
}
