package expo.modules.chorpylock

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

private const val ALARM_REQUEST_CODE = 4110

internal fun scheduleNextLockAlarm(context: Context, nextLockAtEpochMs: Long) {
  val app = context.applicationContext
  val alarmManager = app.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
  val intent = Intent(app, ChorpyLockAlarmReceiver::class.java)
  val pendingIntent = PendingIntent.getBroadcast(
    app,
    ALARM_REQUEST_CODE,
    intent,
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  )

  if (nextLockAtEpochMs <= 0L) {
    alarmManager.cancel(pendingIntent)
    return
  }

  val triggerAtMs = maxOf(nextLockAtEpochMs, System.currentTimeMillis() + 500L)
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
    if (alarmManager.canScheduleExactAlarms()) {
      try {
        alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent)
        return
      } catch (_: SecurityException) {
        // Fallback to inexact idle-safe alarm below
      }
    }
    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent)
    return
  }

  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
    try {
      alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent)
    } catch (_: SecurityException) {
      alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent)
    }
  } else {
    alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent)
  }
}

class ChorpyLockBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) {
      return
    }
    val store = ChorpyLockStore(context)
    val nowMs = System.currentTimeMillis()
    if (store.isChildAccount && store.nextLockAtEpochMs > nowMs) {
      scheduleNextLockAlarm(context, store.nextLockAtEpochMs)
    }
    if (store.shouldEnforceNow(nowMs) || store.shouldKeepServiceAlive()) {
      ChorpyLockOverlayService.syncService(context)
    }
  }
}

class ChorpyLockAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val store = ChorpyLockStore(context)
    if (store.shouldEnforceNow()) {
      ChorpyLockOverlayService.syncService(context)
    }
  }
}
