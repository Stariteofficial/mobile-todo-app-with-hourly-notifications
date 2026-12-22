package com.dailytodo.app.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/** The 4×2 list widget; its header switches between today's tasks and this week's goals. */
public class TodayWidgetProvider extends AppWidgetProvider {

    static final String ACTION_MODE = "com.dailytodo.app.widget.SET_MODE";
    static final String EXTRA_WEEK = "week";

    @Override
    public void onUpdate(Context context, AppWidgetManager mgr, int[] ids) {
        WidgetUpdater.updateAll(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (ACTION_MODE.equals(intent.getAction())) {
            int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (id != AppWidgetManager.INVALID_APPWIDGET_ID) {
                WidgetData.setWeekMode(context, id, intent.getBooleanExtra(EXTRA_WEEK, false));
                WidgetUpdater.updateAll(context);
            }
            return;
        }
        super.onReceive(context, intent);
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        for (int id : ids) WidgetData.forget(context, id);
    }
}
