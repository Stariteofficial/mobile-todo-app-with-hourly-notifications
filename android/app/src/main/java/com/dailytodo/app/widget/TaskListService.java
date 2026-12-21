package com.dailytodo.app.widget;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import com.dailytodo.app.R;
import java.util.ArrayList;
import java.util.List;

/** Supplies the rows of the list widget. */
public class TaskListService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Factory(getApplicationContext());
    }

    static class Factory implements RemoteViewsFactory {
        private final Context context;
        private List<WidgetData.Item> items = new ArrayList<>();

        Factory(Context context) {
            this.context = context;
        }

        @Override public void onCreate() { onDataSetChanged(); }
        @Override public void onDataSetChanged() {
            WidgetData d = WidgetData.load(context);
            items = d.signedIn ? d.tasks : new ArrayList<>();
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
            row.setTextViewText(R.id.item_title, item.title);
            row.setViewVisibility(R.id.item_star, item.starred ? View.VISIBLE : View.GONE);
            row.setOnClickFillInIntent(R.id.item_check,
                new Intent().setData(Uri.parse("lumitrack://done?id=" + Uri.encode(item.id))));
            row.setOnClickFillInIntent(R.id.item_title, new Intent().setData(Uri.parse("lumitrack://open")));
            return row;
        }
    }
}
