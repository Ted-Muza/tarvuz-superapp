package uz.tarvuz.offer

import android.app.ActivityManager
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.PixelFormat
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import org.json.JSONObject

/**
 * A new order, shown by the app itself whatever is on the screen: a signal that repeats until the driver answers or the time
 * is up, a card in the middle of the screen over any other app (when the phone allows it), and the same card over the lock
 * screen. Taxi orders and deliveries use the same one; what it says and what its buttons do comes in the offer.
 *
 * An offer is a JSON object: id (unique), title, sum, place, expiresAt (ms), insist (repeat the signal), card (show the card;
 * false while the app itself is in front), accept / decline / seconds (words), acceptUrl (the link that opens the app on the
 * order and takes it), openUrl (only opens it), declineUrl, declineBody, token (how the server is told "no" without the app).
 */
object OfferAlert {
  private const val CHANNEL = "offer_ring_v1"
  private const val NOTIFICATION_ID = 7001
  const val EXTRA = "offer"
  private val VIBRATION = longArrayOf(0, 700, 300, 700, 300, 700)

  private val main = Handler(Looper.getMainLooper())
  private var overlay: View? = null
  private var app: Context? = null
  /** a second order for him alone that came while the first one rings: shown when the first is answered */
  private var waiting: JSONObject? = null
  private val timeUp = Runnable { app?.let { stop(it, null) } }

  fun prefs(context: Context): SharedPreferences = context.getSharedPreferences("tarvuz_offer", Context.MODE_PRIVATE)

  private fun manager(context: Context): NotificationManager? = context.getSystemService(NotificationManager::class.java)

  private fun channel(context: Context) {
    val m = manager(context) ?: return
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || m.getNotificationChannel(CHANNEL) != null) return
    val c = NotificationChannel(CHANNEL, "Yangi buyurtma / Новый заказ", NotificationManager.IMPORTANCE_HIGH)
    // the alarm's volume: a quiet notification tone is not heard in traffic
    c.setSound(
      Uri.parse("android.resource://${context.packageName}/raw/offer_ring"),
      AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(),
    )
    c.enableVibration(true)
    c.vibrationPattern = VIBRATION
    c.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    c.setShowBadge(false)
    m.createNotificationChannel(c)
  }

  /** The app's own screen is in front (its background service alone does not count). */
  fun inFront(): Boolean {
    val state = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(state)
    return state.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }

  /** An offer is shown once, whoever tells about it first: the server's push, the background service or the open screen. */
  @Synchronized
  private fun firstTime(context: Context, id: String): Boolean {
    val old = try { JSONArray(prefs(context).getString("seen", "[]")) } catch (e: Exception) { JSONArray() }
    val list = (0 until old.length()).map { old.getString(it) }
    if (list.contains(id)) return false
    prefs(context).edit().putString("seen", JSONArray((list + id).takeLast(40)).toString()).apply()
    return true
  }

  /** The offer that rings now; one left behind by a process that was killed does not count after its time. */
  fun current(context: Context): String? {
    val p = prefs(context)
    return if (p.getLong("until", 0L) > System.currentTimeMillis()) p.getString("current", null) else null
  }

  fun show(context: Context, offer: JSONObject): Boolean {
    val c = context.applicationContext
    app = c
    val id = offer.optString("id")
    val now = System.currentTimeMillis()
    val until = offer.optLong("expiresAt", 0L)
    if (id.isEmpty() || (until in 1L..now)) return false
    val busy = current(c)
    if (busy != null && busy != id && prefs(c).getBoolean("insist", false)) {
      // an order for him alone is ringing: a free one must not silence it, another one for him waits its turn
      if (offer.optBoolean("insist", true)) waiting = offer
      return false
    }
    if (!firstTime(c, id)) return false
    channel(c)
    // never longer than two minutes, whatever the two clocks say
    val left = if (until > now) minOf(until - now, 120_000L) else 30_000L
    prefs(c).edit().putString("current", id).putLong("until", now + left).putBoolean("insist", offer.optBoolean("insist", true)).apply()

    offer.put("expiresAt", now + left)
    val immutable = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val screen = Intent(c, OfferActivity::class.java).putExtra(EXTRA, offer.toString())
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NO_USER_ACTION)
    val card = offer.optBoolean("card", true)
    val b = NotificationCompat.Builder(c, CHANNEL)
      .setSmallIcon(R.drawable.ic_offer)
      .setColor(0xFF0F4D2E.toInt())
      .setContentTitle(offer.optString("title"))
      .setContentText(listOf(offer.optString("sum"), offer.optString("place")).filter { it.isNotEmpty() }.joinToString(" · "))
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setAutoCancel(true)
      .setTimeoutAfter(left)
      .setContentIntent(PendingIntent.getActivity(c, 1, if (card) screen else openIntent(c, offer, false), immutable))
    if (card) {
      b.setFullScreenIntent(PendingIntent.getActivity(c, 2, screen, immutable), true)
      b.addAction(0, offer.optString("accept", "OK"), PendingIntent.getActivity(c, 3, openIntent(c, offer, true), immutable))
      val no = Intent(c, OfferReceiver::class.java).putExtra(EXTRA, offer.toString())
      b.addAction(0, offer.optString("decline", "X"), PendingIntent.getBroadcast(c, 4, no, immutable))
    }
    val n = b.build()
    if (offer.optBoolean("insist", true)) n.flags = n.flags or Notification.FLAG_INSISTENT
    try {
      manager(c)?.notify(NOTIFICATION_ID, n)
    } catch (e: Exception) {
      // notifications are refused: the card is still shown
    }

    main.removeCallbacks(timeUp)
    main.postDelayed(timeUp, left)
    if (card && canDraw(c) && !locked(c)) main.post { putOver(c, offer, now + left) }
    return true
  }

  fun canDraw(context: Context): Boolean = Settings.canDrawOverlays(context)

  private fun locked(context: Context): Boolean {
    val key = context.getSystemService(KeyguardManager::class.java)
    val power = context.getSystemService(PowerManager::class.java)
    return key?.isKeyguardLocked == true || power?.isInteractive == false
  }

  /** The card over another app. The app under it stays alive and can be touched around the card: a navigator goes on. */
  @Suppress("DEPRECATION")
  private fun putOver(context: Context, offer: JSONObject, until: Long) {
    takeOff(context)
    if (current(context) != offer.optString("id")) return
    val view = OfferCard.build(context, offer, until, { accept(context, offer) }, { decline(context, offer) })
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else WindowManager.LayoutParams.TYPE_PHONE
    val p = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.WRAP_CONTENT,
      type,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
      PixelFormat.TRANSLUCENT,
    )
    p.gravity = Gravity.CENTER
    try {
      context.getSystemService(WindowManager::class.java)?.addView(view, p)
      overlay = view
    } catch (e: Exception) {
      overlay = null // the notification is still there
    }
  }

  private fun takeOff(context: Context) {
    val v = overlay ?: return
    overlay = null
    try {
      context.getSystemService(WindowManager::class.java)?.removeView(v)
    } catch (e: Exception) {
      // already gone
    }
  }

  /** He has left the app while the order rings: the card goes over what he has opened. */
  fun showCard(context: Context, offer: JSONObject) {
    val c = context.applicationContext
    app = c
    if (current(c) == offer.optString("id") && canDraw(c) && !locked(c)) main.post { putOver(c, offer, offer.optLong("expiresAt")) }
  }

  /** The app is in front again: it shows the order itself. */
  fun hideCard(context: Context) {
    val c = context.applicationContext
    main.post { takeOff(c) }
  }

  /** Answered, run out, or gone to another: silence, and nothing on the screen. `id`: only if it is this one. */
  fun stop(context: Context, id: String?) {
    val c = context.applicationContext
    if (id != null && waiting?.optString("id") == id) waiting = null
    if (id != null && prefs(c).getString("current", null) != id) return
    prefs(c).edit().remove("current").remove("until").remove("insist").apply()
    main.removeCallbacks(timeUp)
    try {
      manager(c)?.cancel(NOTIFICATION_ID)
    } catch (e: Exception) {
      // nothing to cancel
    }
    main.post {
      takeOff(c)
      val next = waiting
      waiting = null
      if (next != null) {
        next.put("card", !inFront())
        show(c, next)
      }
    }
  }

  private fun openIntent(context: Context, offer: JSONObject, take: Boolean): Intent {
    val accept = offer.optString("acceptUrl")
    val url = if (take) accept else offer.optString("openUrl", accept)
    return Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
  }

  fun accept(context: Context, offer: JSONObject) {
    try {
      context.startActivity(openIntent(context, offer, true))
    } catch (e: Exception) {
      // the app is opened by hand
    }
    stop(context, offer.optString("id"))
  }

  /** "No" needs no screen: the server is told at once, and the order goes to the next one. */
  fun decline(context: Context, offer: JSONObject, done: (() -> Unit)? = null) {
    stop(context, offer.optString("id"))
    val url = offer.optString("declineUrl")
    val token = offer.optString("token")
    if (url.isEmpty() || token.isEmpty()) {
      done?.invoke()
      return
    }
    Thread {
      var link: HttpURLConnection? = null
      try {
        link = URL(url).openConnection() as HttpURLConnection
        link.requestMethod = "POST"
        link.connectTimeout = 6000
        link.readTimeout = 8000
        link.doOutput = true
        link.setRequestProperty("Content-Type", "application/json")
        link.setRequestProperty("Authorization", "Bearer $token")
        link.outputStream.use { it.write(offer.optString("declineBody", "{}").toByteArray()) }
        link.responseCode
      } catch (e: Exception) {
        // no network: the offer simply runs out its time
      } finally {
        link?.disconnect()
        done?.invoke()
      }
    }.start()
  }
}
