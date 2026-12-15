package expo.modules.chorpylock

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.WindowManager
import androidx.core.content.ContextCompat

class ChorpyLockOverlayService : Service() {
  private val mainHandler = Handler(Looper.getMainLooper())
  private var overlayView: ChorpyLockOverlayView? = null
  private var isForegroundPromoted = false
  private val reevaluateRunnable = Runnable { evaluateLockState() }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    isRunning = true
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!isForegroundPromoted && !promoteToForeground()) {
      stopSelf()
      return START_NOT_STICKY
    }
    return evaluateLockState()
  }

  override fun onDestroy() {
    mainHandler.removeCallbacks(reevaluateRunnable)
    removeOverlay()
    isForegroundPromoted = false
    isRunning = false
    super.onDestroy()
  }

  private fun evaluateLockState(): Int {
    val store = ChorpyLockStore(this)
    if (!store.shouldKeepServiceAlive()) {
      removeOverlay()
      stopForegroundSafely()
      stopSelf()
      return START_NOT_STICKY
    }
    val nowMs = System.currentTimeMillis()
    val canDraw = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)
    if (store.shouldEnforceNow(nowMs) && !store.mainActivityVisible && !store.sosInProgress && canDraw) {
      showOrUpdateOverlay(store)
    } else {
      removeOverlay()
    }
    mainHandler.removeCallbacks(reevaluateRunnable)
    if (store.overrideUntilEpochMs > nowMs) {
      val delayMs = minOf(store.overrideUntilEpochMs - nowMs + 250L, 6 * 60 * 60 * 1000L)
      mainHandler.postDelayed(reevaluateRunnable, delayMs)
    }
    return START_STICKY
  }

  private fun promoteToForeground(): Boolean = try {
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    isForegroundPromoted = true
    true
  } catch (_: Exception) {
    false
  }

  private fun buildNotification(): Notification {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      if (manager != null && manager.getNotificationChannel(CHANNEL_ID) == null) {
        val channel = NotificationChannel(CHANNEL_ID, "Chorpy Lock Protection", NotificationManager.IMPORTANCE_LOW).apply {
          description = "Keeps Chorpy chore lock protection and emergency SOS access active."
          setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
      }
    }
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val contentIntent = launchIntent?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION") Notification.Builder(this)
    }
    return builder.setContentTitle("Chorpy Protection Active")
      .setContentText("Monitoring mandatory chore lock & emergency SOS access.")
      .setSmallIcon(android.R.drawable.ic_lock_lock)
      .setOngoing(true)
      .apply { if (contentIntent != null) setContentIntent(contentIntent) }
      .build()
  }

  private fun showOrUpdateOverlay(store: ChorpyLockStore) {
    val wm = getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return
    if (overlayView == null) {
      val view = ChorpyLockOverlayView(
        context = this,
        onOpenApp = { openMainApp() },
        onDialSos = { number -> launchSosDialer(number) }
      )
      val windowType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
      } else {
        @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
      }
      val flags = WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.MATCH_PARENT,
        windowType,
        flags,
        PixelFormat.TRANSLUCENT
      ).apply {
        gravity = Gravity.CENTER
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          layoutInDisplayCutoutMode =
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
      }
      try {
        wm.addView(view, params)
        view.applyImmersiveSticky()
        overlayView = view
      } catch (_: Exception) {
        overlayView = null
        return
      }
    }
    overlayView?.bind(store.activeChoreTitle, store.parentPhoneNumber)
  }

  private fun openMainApp() {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    } ?: return
    try { startActivity(launchIntent) } catch (_: Exception) {}
  }

  private fun launchSosDialer(rawNumber: String) {
    ChorpyLockStore(this).sosInProgress = true
    removeOverlay()
    try { startActivity(ChorpyLockStore.buildDialIntent(rawNumber)) } catch (_: Exception) {}
  }

  private fun removeOverlay() {
    val view = overlayView ?: return
    overlayView = null
    val wm = getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return
    try { if (view.isAttachedToWindow) wm.removeViewImmediate(view) } catch (_: Exception) {}
  }

  private fun stopForegroundSafely() {
    if (!isForegroundPromoted) return
    isForegroundPromoted = false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE)
    else @Suppress("DEPRECATION") stopForeground(true)
  }

  companion object {
    private const val CHANNEL_ID = "chorpy_lock_protection"
    private const val NOTIFICATION_ID = 4109
    @Volatile private var isRunning = false

    fun syncService(context: Context) {
      val app = context.applicationContext
      val intent = Intent(app, ChorpyLockOverlayService::class.java)
      if (ChorpyLockStore(app).shouldKeepServiceAlive()) {
        try { ContextCompat.startForegroundService(app, intent) } catch (_: Exception) {}
      } else if (isRunning) {
        try { app.startService(intent) } catch (_: Exception) { try { app.stopService(intent) } catch (_: Exception) {} }
      }
    }
  }
}
