package com.yemekgym.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Web tarafından gelen günlük özeti saklar ve widget'ı yeniler. */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences.Editor e = ctx.getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE).edit();
        e.putString("date", call.getString("date", ""));
        e.putInt("kcalEaten", call.getInt("kcalEaten", 0));
        e.putInt("kcalGoal", call.getInt("kcalGoal", 0));
        e.putInt("water", call.getInt("water", 0));
        e.putInt("waterGoal", call.getInt("waterGoal", 0));
        e.putInt("steps", call.getInt("steps", 0));
        e.putInt("stepsGoal", call.getInt("stepsGoal", 0));
        e.putInt("protein", call.getInt("protein", 0));
        e.putInt("proteinGoal", call.getInt("proteinGoal", 0));
        e.apply();
        TodayWidget.refreshAll(ctx);
        call.resolve(new JSObject());
    }
}
