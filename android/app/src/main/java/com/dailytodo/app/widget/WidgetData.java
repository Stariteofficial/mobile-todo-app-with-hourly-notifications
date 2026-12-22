package com.dailytodo.app.widget;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Today's list and this week's goals as last saved by the app:
 * {date, total, done, streak, tasks[], week, goalsTotal, goalsDone, goals[], quotes[], shortQuotes[], doneQuotes[]}.
 */
public class WidgetData {

    private static final String PREFS = "lumitrack_widget";
    private static final String KEY = "data";

    public static class Item {
        public final String id;
        public final String title;
        public final boolean starred;
        public final int progress;
        public final int target;
        public final boolean done;

        Item(String id, String title, boolean starred, int progress, int target, boolean done) {
            this.done = done;
            this.id = id;
            this.title = title;
            this.starred = starred;
            this.progress = progress;
            this.target = target;
        }
    }

    public String date = "";
    public int total = 0;
    public int done = 0;
    public int streak = 0;
    public boolean signedIn = false;
    public final List<Item> tasks = new ArrayList<>();
    public String week = "";
    public int goalsTotal = 0;
    public int goalsDone = 0;
    public final List<Item> goals = new ArrayList<>();
    public final List<String> quotes = new ArrayList<>();
    public final List<String> shortQuotes = new ArrayList<>();
    public final List<String> doneQuotes = new ArrayList<>();

    public static void save(Context context, String json) {
        prefs(context).edit().putString(KEY, json).apply();
    }

    public static WidgetData load(Context context) {
        WidgetData d = new WidgetData();
        String json = prefs(context).getString(KEY, null);
        if (json == null) return d;
        try {
            JSONObject o = new JSONObject(json);
            d.signedIn = !o.optBoolean("signedOut", false);
            d.date = o.optString("date", "");
            d.total = o.optInt("total", 0);
            d.done = o.optInt("done", 0);
            d.streak = o.optInt("streak", 0);
            d.week = o.optString("week", "");
            d.goalsTotal = o.optInt("goalsTotal", 0);
            d.goalsDone = o.optInt("goalsDone", 0);
            JSONArray arr = o.optJSONArray("tasks");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject t = arr.getJSONObject(i);
                    d.tasks.add(new Item(t.optString("id"), t.optString("title"), t.optBoolean("starred"), 0, 1, t.optBoolean("done")));
                }
            }
            arr = o.optJSONArray("goals");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject g = arr.getJSONObject(i);
                    d.goals.add(new Item(g.optString("id"), g.optString("title"), false, g.optInt("progress"), g.optInt("target", 1), g.optBoolean("done")));
                }
            }
            strings(o.optJSONArray("quotes"), d.quotes);
            strings(o.optJSONArray("shortQuotes"), d.shortQuotes);
            strings(o.optJSONArray("doneQuotes"), d.doneQuotes);
        } catch (Exception ignored) {
        }
        return d;
    }

    private static void strings(JSONArray arr, List<String> out) {
        if (arr == null) return;
        for (int i = 0; i < arr.length(); i++) out.add(arr.optString(i));
    }

    /** The first unfinished task, or null. */
    public Item nextTask() {
        for (Item t : tasks) if (!t.done) return t;
        return null;
    }

    /** The saved list is from an earlier day: the app needs opening to work out today's list. */
    public boolean isStale() {
        return !today().equals(date);
    }

    /** The saved goals are from an earlier week. */
    public boolean isWeekStale() {
        Calendar c = Calendar.getInstance();
        int back = (c.get(Calendar.DAY_OF_WEEK) + 5) % 7; // days since Monday
        c.add(Calendar.DAY_OF_MONTH, -back);
        return !new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(c.getTime()).equals(week);
    }

    /** A quote that changes every hour (or "" if quotes are off). */
    public String quoteForNow(List<String> pool) {
        if (pool.isEmpty()) return "";
        long hours = System.currentTimeMillis() / 3_600_000L;
        return pool.get((int) (hours % pool.size()));
    }

    private static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // Each list widget remembers whether it shows today's tasks or this week's goals.
    public static boolean isWeekMode(Context context, int widgetId) {
        return prefs(context).getBoolean("week_" + widgetId, false);
    }

    public static void setWeekMode(Context context, int widgetId, boolean week) {
        prefs(context).edit().putBoolean("week_" + widgetId, week).apply();
    }

    public static void forget(Context context, int widgetId) {
        prefs(context).edit().remove("week_" + widgetId).apply();
    }
}
