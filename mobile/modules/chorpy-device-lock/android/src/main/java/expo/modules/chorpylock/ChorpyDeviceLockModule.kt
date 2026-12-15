package expo.modules.chorpylock

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Calendar

class ChorpyDeviceLockModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  override fun definition() = ModuleDefinition {
    Name("ChorpyDeviceLock")

    Function("canDrawOverlays") {
      val ctx = appContext.reactContext ?: return@Function false
      Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx)
    }

    Function("openOverlaySettings") {
      val ctx = appContext.reactContext ?: return@Function false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return@Function true
      val intent = Intent(
        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        Uri.parse("package:${ctx.packageName}")
      ).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      return@Function try {
        val launcher = appContext.currentActivity ?: ctx
        launcher.startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("syncLockConfig") { config: Map<String, Any?> ->
      val ctx = context
      val store = ChorpyLockStore(ctx)
      val isLocked = config["isLocked"] as? Boolean ?: false
      val isChildAccount = config["isChildAccount"] as? Boolean ?: false
      val activeChoreTitle = config["activeChoreTitle"] as? String ?: ""
      val parentPhoneNumber = config["parentPhoneNumber"] as? String ?: ""
      val parentName = config["parentName"] as? String ?: ""
      val nextLockAtEpochMs = (config["nextLockAtEpochMs"] as? Number)?.toLong() ?: 0L
      val overrideUntilEpochMs = (config["overrideUntilEpochMs"] as? Number)?.toLong() ?: 0L

      store.updateLockConfig(
        isLocked = isLocked,
        isChildAccount = isChildAccount,
        activeChoreTitle = activeChoreTitle,
        parentPhoneNumber = parentPhoneNumber,
        parentName = parentName,
        nextLockAtEpochMs = nextLockAtEpochMs,
        overrideUntilEpochMs = overrideUntilEpochMs
      )

      scheduleNextLockAlarm(ctx, if (isChildAccount) nextLockAtEpochMs else 0L)
      ChorpyLockOverlayService.syncService(ctx)
    }

    Function("setMainActivityVisible") { visible: Boolean ->
      val ctx = context
      val store = ChorpyLockStore(ctx)
      store.mainActivityVisible = visible
      if (visible) {
        store.sosInProgress = false
      }
      ChorpyLockOverlayService.syncService(ctx)
    }

    Function("launchEmergencyDialer") { phoneNumber: String ->
      val ctx = appContext.reactContext ?: return@Function false
      val store = ChorpyLockStore(ctx)
      store.sosInProgress = true
      ChorpyLockOverlayService.syncService(ctx)
      return@Function try {
        val launcher = appContext.currentActivity ?: ctx
        launcher.startActivity(ChorpyLockStore.buildDialIntent(phoneNumber))
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("getTodayAppUsageStats") {
      val ctx = appContext.reactContext ?: return@Function null
      if (!hasUsageStatsAccess(ctx)) return@Function null
      val usageManager = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        ?: return@Function null

      val cal = Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }
      val startOfDayMs = cal.timeInMillis
      val nowMs = System.currentTimeMillis()
      if (nowMs <= startOfDayMs) {
        return@Function mapOf("totalMinutes" to 0, "apps" to emptyList<Map<String, Any>>())
      }

      val stats = try {
        usageManager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startOfDayMs, nowMs)
      } catch (_: Exception) {
        return@Function null
      } ?: return@Function null

      val perPackageMs = mutableMapOf<String, Long>()
      for (entry in stats) {
        val pkg = entry.packageName ?: continue
        if (pkg == ctx.packageName) continue
        val fgMs = entry.totalTimeInForeground
        if (fgMs > 0L) {
          perPackageMs[pkg] = (perPackageMs[pkg] ?: 0L) + fgMs
        }
      }

      val pm = ctx.packageManager
      var totalMs = 0L
      val apps = perPackageMs.entries
        .mapNotNull { (pkg, ms) ->
          totalMs += ms
          val mins = (ms / 60_000L).toInt()
          if (mins <= 0) return@mapNotNull null
          val label = try {
            val appInfo = pm.getApplicationInfo(pkg, 0)
            pm.getApplicationLabel(appInfo).toString().ifBlank { pkg }
          } catch (_: Exception) {
            pkg
          }
          mapOf("packageName" to pkg, "label" to label, "minutes" to mins)
        }
        .sortedByDescending { it["minutes"] as Int }

      val totalMinutes = ((totalMs / 60_000L).toInt()).coerceIn(0, 1440)
      mapOf("totalMinutes" to totalMinutes, "apps" to apps)
    }
  }

  private fun hasUsageStatsAccess(ctx: Context): Boolean {
    val appOps = ctx.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    } else {
      @Suppress("DEPRECATION")
      appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }
}
