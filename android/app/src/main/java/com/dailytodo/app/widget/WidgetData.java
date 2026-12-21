package com.dailytodo.app.widget;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Today's list as last saved by the app: {date, total, done, streak, tasks: [{id, title, starred}]}. */
public class WidgetData {

    private static final String PREFS = "lumitrack_widget";
    private static final String KEY = "data";

    public static class Item {
        public final String id;
        public final String title;
        public final boolean starred;

        Item(String id, String title, boolean starred) {
            this.id = id;
            this.title = title;
            this.starred = starred;
        }
    }

    public String date = "";
    public int total = 0;
    public int done = 0;
    public int streak = 0;
    public boolean signedIn = false;
    public final List<Item> tasks = new ArrayList<>();

    public static void save(Context context, String json) {
        prefs(context).edit().putString(KEY, json).apply();
    }

    public static WidgetData load(Context context) {
        WidgetData d = new WidgetData();
        String json = prefs(context).getString(KEY, null);
        if (json == null) return d;
        try {
            JSONObject o = new JSONObject(json);
            d.signedIn = true;
            d.date = o.optString("date", "");
            d.total = o.optInt("total", 0);
            d.done = o.optInt("done", 0);
            d.streak = o.optInt("streak", 0);
            JSONArray arr = o.optJSONArray("tasks");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject t = arr.getJSONObject(i);
                    d.tasks.add(new Item(t.optString("id"), t.optString("title"), t.optBoolean("starred")));
                }
            }
            if (o.optBoolean("signedOut", false)) d.signedIn = false;
        } catch (Exception ignored) {
        }
        return d;
    }

    /** The saved list is from an earlier day: the app needs opening to work out today's list. */
    public boolean isStale() {
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        return !today.equals(date);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
