package expo.modules.chorpylock

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

internal class ChorpyLockStore(context: Context) {
  private val prefs: SharedPreferences = openEncryptedPrefs(context.applicationContext)

  private fun openEncryptedPrefs(appContext: Context): SharedPreferences {
    val encrypted = createEncryptedPrefsOrNull(appContext) ?: run {
      appContext.deleteSharedPreferences(SECURE_PREFS_NAME)
      createEncryptedPrefsOrNull(appContext)
    } ?: appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    migrateLegacyPrefsIfNeeded(appContext, encrypted)
    return encrypted
  }

  private fun createEncryptedPrefsOrNull(appContext: Context): SharedPreferences? {
    return try {
      val masterKey = MasterKey.Builder(appContext)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()
      EncryptedSharedPreferences.create(
        appContext,
        SECURE_PREFS_NAME,
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
      )
    } catch (_: Throwable) {
      null
    }
  }

  private fun migrateLegacyPrefsIfNeeded(appContext: Context, target: SharedPreferences) {
    val legacy = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    if (legacy === target || legacy.all.isEmpty() || target.all.isNotEmpty()) return
    target.edit()
      .putBoolean(KEY_IS_LOCKED, legacy.getBoolean(KEY_IS_LOCKED, false))
      .putBoolean(KEY_IS_CHILD_ACCOUNT, legacy.getBoolean(KEY_IS_CHILD_ACCOUNT, false))
      .putString(KEY_ACTIVE_CHORE_TITLE, legacy.getString(KEY_ACTIVE_CHORE_TITLE, "") ?: "")
      .putString(KEY_PARENT_PHONE, legacy.getString(KEY_PARENT_PHONE, "") ?: "")
      .putString(KEY_PARENT_NAME, legacy.getString(KEY_PARENT_NAME, "") ?: "")
      .putLong(KEY_NEXT_LOCK_AT_MS, legacy.getLong(KEY_NEXT_LOCK_AT_MS, 0L))
      .putLong(KEY_OVERRIDE_UNTIL_MS, legacy.getLong(KEY_OVERRIDE_UNTIL_MS, 0L))
      .putBoolean(KEY_MAIN_VISIBLE, legacy.getBoolean(KEY_MAIN_VISIBLE, true))
      .putBoolean(KEY_SOS_IN_PROGRESS, legacy.getBoolean(KEY_SOS_IN_PROGRESS, false))
      .apply()
    legacy.edit().clear().apply()
  }

  var isLocked: Boolean
    get() = prefs.getBoolean(KEY_IS_LOCKED, false)
    set(value) = prefs.edit().putBoolean(KEY_IS_LOCKED, value).apply()

  var isChildAccount: Boolean
    get() = prefs.getBoolean(KEY_IS_CHILD_ACCOUNT, false)
    set(value) = prefs.edit().putBoolean(KEY_IS_CHILD_ACCOUNT, value).apply()

  var activeChoreTitle: String
    get() = prefs.getString(KEY_ACTIVE_CHORE_TITLE, "") ?: ""
    set(value) = prefs.edit().putString(KEY_ACTIVE_CHORE_TITLE, value).apply()

  var parentPhoneNumber: String
    get() = prefs.getString(KEY_PARENT_PHONE, "") ?: ""
    set(value) = prefs.edit().putString(KEY_PARENT_PHONE, value).apply()

  var parentName: String
    get() = prefs.getString(KEY_PARENT_NAME, "") ?: ""
    set(value) = prefs.edit().putString(KEY_PARENT_NAME, value).apply()

  var nextLockAtEpochMs: Long
    get() = prefs.getLong(KEY_NEXT_LOCK_AT_MS, 0L)
    set(value) = prefs.edit().putLong(KEY_NEXT_LOCK_AT_MS, value).apply()

  var overrideUntilEpochMs: Long
    get() = prefs.getLong(KEY_OVERRIDE_UNTIL_MS, 0L)
    set(value) = prefs.edit().putLong(KEY_OVERRIDE_UNTIL_MS, value).apply()

  var mainActivityVisible: Boolean
    get() = prefs.getBoolean(KEY_MAIN_VISIBLE, true)
    set(value) = prefs.edit().putBoolean(KEY_MAIN_VISIBLE, value).apply()

  var sosInProgress: Boolean
    get() = prefs.getBoolean(KEY_SOS_IN_PROGRESS, false)
    set(value) = prefs.edit().putBoolean(KEY_SOS_IN_PROGRESS, value).apply()

  fun updateLockConfig(
    isLocked: Boolean,
    isChildAccount: Boolean,
    activeChoreTitle: String,
    parentPhoneNumber: String,
    parentName: String,
    nextLockAtEpochMs: Long,
    overrideUntilEpochMs: Long
  ) {
    prefs.edit()
      .putBoolean(KEY_IS_LOCKED, isLocked)
      .putBoolean(KEY_IS_CHILD_ACCOUNT, isChildAccount)
      .putString(KEY_ACTIVE_CHORE_TITLE, activeChoreTitle)
      .putString(KEY_PARENT_PHONE, parentPhoneNumber)
      .putString(KEY_PARENT_NAME, parentName)
      .putLong(KEY_NEXT_LOCK_AT_MS, maxOf(0L, nextLockAtEpochMs))
      .putLong(KEY_OVERRIDE_UNTIL_MS, maxOf(0L, overrideUntilEpochMs))
      .apply()
  }

  fun shouldEnforceNow(nowMs: Long = System.currentTimeMillis()): Boolean {
    val scheduledDue = nextLockAtEpochMs > 0L && nowMs >= nextLockAtEpochMs
    return isChildAccount && (isLocked || scheduledDue) && nowMs >= overrideUntilEpochMs
  }

  fun shouldKeepServiceAlive(): Boolean {
    return isChildAccount && (isLocked || nextLockAtEpochMs > 0L)
  }

  companion object {
    private const val PREFS_NAME = "chorpy_device_lock_prefs"
    private const val SECURE_PREFS_NAME = "chorpy_device_lock_secure_prefs"
    private const val KEY_IS_LOCKED = "is_locked"
    private const val KEY_IS_CHILD_ACCOUNT = "is_child_account"
    private const val KEY_ACTIVE_CHORE_TITLE = "active_chore_title"
    private const val KEY_PARENT_PHONE = "parent_phone_number"
    private const val KEY_PARENT_NAME = "parent_name"
    private const val KEY_NEXT_LOCK_AT_MS = "next_lock_at_epoch_ms"
    private const val KEY_OVERRIDE_UNTIL_MS = "override_until_epoch_ms"
    private const val KEY_MAIN_VISIBLE = "main_activity_visible"
    private const val KEY_SOS_IN_PROGRESS = "sos_in_progress"

    fun sanitizeDialNumber(raw: String): String {
      val cleaned = raw.replace(Regex("[^0-9+*#,;]"), "").trim()
      return if (cleaned.isNotEmpty()) cleaned else "911"
    }

    fun buildDialIntent(rawNumber: String): Intent {
      val sanitized = sanitizeDialNumber(rawNumber)
      return Intent(Intent.ACTION_DIAL, Uri.parse("tel:$sanitized")).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
    }
  }
}
