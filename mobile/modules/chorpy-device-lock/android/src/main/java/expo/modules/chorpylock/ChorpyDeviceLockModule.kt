package expo.modules.chorpylock

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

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
  }
}
