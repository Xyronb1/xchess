package com.xchess.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Kurucunun cevabını ve "bu uygulama güncellendi" haberini alır (dışarıya kapalı). */
public class UpdateReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Updater updater = Updater.get(context);
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) updater.installed();
        else updater.result(intent);
    }
}
