package uz.tarvuz.offer

import android.app.AppOpsManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

/** What the screens and the background service of Tarvuz Pro ask of OfferAlert, and the phone's permissions it needs. */
class OfferAlertModule : Module() {
  private val context: Context?
    get() = appContext.reactContext

  private fun open(intent: Intent): Boolean {
    val c = context ?: return false
    return try {
      c.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    } catch (e: Exception) {
      false
    }
  }

  private fun mine(): Uri = Uri.parse("package:${context?.packageName}")

  /** Xiaomi's own switches have no public name: read by their numbers. null: this phone does not tell. */
  private fun miui(op: Int): Boolean? = try {
    val c = context
    val ops = c?.getSystemService(AppOpsManager::class.java)
    val m = AppOpsManager::class.java.getMethod("checkOpNoThrow", Int::class.javaPrimitiveType, Int::class.javaPrimitiveType, String::class.java)
    if (ops == null) null else (m.invoke(ops, op, Process.myUid(), c.packageName) as Int) == AppOpsManager.MODE_ALLOWED
  } catch (e: Throwable) {
    null
  }

  private fun status(): Map<String, Any?> {
    val c = context ?: return emptyMap()
    val full = Build.VERSION.SDK_INT < 34 || c.getSystemService(NotificationManager::class.java)?.canUseFullScreenIntent() != false
    val xiaomi = listOf("xiaomi", "redmi", "poco").contains(Build.MANUFACTURER.lowercase())
    return mapOf(
      "sdk" to Build.VERSION.SDK_INT,
      "popup" to if (xiaomi) miui(10021) else true,
      "lock" to if (xiaomi) miui(10020) else true,
      "overlay" to OfferAlert.canDraw(c),
      "fullScreen" to full,
      "battery" to (c.getSystemService(PowerManager::class.java)?.isIgnoringBatteryOptimizations(c.packageName) != false),
      "xiaomi" to xiaomi,
    )
  }

  private fun session(api: String, token: String, ru: Boolean, offset: Double) {
    val c = context ?: return
    OfferAlert.prefs(c).edit().putString("api", api).putString("token", token).putBoolean("ru", ru).putLong("offset", offset.toLong()).apply()
  }

  /** Xiaomi has switches of its own: windows from the background and over the lock screen. */
  private fun xiaomi(): Boolean {
    val page = Intent("miui.intent.action.APP_PERM_EDITOR")
      .setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity")
      .putExtra("extra_pkgname", context?.packageName)
    return open(page) || open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, mine()))
  }

  override fun definition() = ModuleDefinition {
    Name("TarvuzOffer")

    Function("show") { offer: String ->
      val c = context
      if (c == null) false else OfferAlert.show(c, JSONObject(offer))
    }

    Function("stop") { id: String? ->
      context?.let { OfferAlert.stop(it, id) }
    }

    // for a push that comes while the app is closed: where "skip" is said, and in which language
    Function("session") { api: String, token: String, ru: Boolean, offset: Double -> session(api, token, ru, offset) }

    Function("showCard") {
      context?.let { OfferAlert.showCard(it) }
    }

    Function("language") { ru: Boolean ->
      context?.let { OfferAlert.prefs(it).edit().putBoolean("ru", ru).apply() }
    }

    Function("hideCard") {
      context?.let { OfferAlert.hideCard(it) }
    }

    Function("status") { status() }

    // the phone's own question "let the app work in the background?"
    Function("askBattery") { open(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, mine())) }

    Function("openOverlay") { open(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, mine())) }

    Function("openFullScreen") {
      if (Build.VERSION.SDK_INT >= 34) open(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, mine())) else false
    }

    Function("openXiaomi") { xiaomi() }

    // the app's page in the settings: "allow restricted settings" is in its menu
    Function("openDetails") { open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, mine())) }

    Function("openBell") {
      open(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context?.packageName))
    }

    Function("taxiSession") { api: String, token: String ->
      context?.let { OfferAlert.prefs(it).edit().putString("taxiApi", api).putString("taxiToken", token).apply() }
    }

    Function("play") { sound: String ->
      context?.let { OfferAlert.play(it, sound) }
    }

    Function("test") { offer: String, delay: Double ->
      context?.let { OfferAlert.test(it, JSONObject(offer), delay.toLong()) }
    }
  }
}
