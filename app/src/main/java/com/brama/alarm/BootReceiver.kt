package com.brama.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action == Intent.ACTION_BOOT_COMPLETED) {
            if (AlarmScheduler.isEnabled(context)) {
                AlarmScheduler.schedule(
                    context,
                    AlarmScheduler.getHour(context),
                    AlarmScheduler.getMinute(context)
                )
            }
        }
    }
}
