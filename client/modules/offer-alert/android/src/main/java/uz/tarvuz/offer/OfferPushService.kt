package uz.tarvuz.offer

import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import org.json.JSONObject

/**
 * Pushes of the Tarvuz Go server. An offer comes as plain data (type "offer") and is shown by OfferAlert even when the app is
 * closed; "offer_stop" takes it off; everything else goes on to expo-notifications as before.
 */
class OfferPushService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val data = remoteMessage.data
    when (data["type"]) {
      "offer" -> if (!OfferAlert.inFront()) offer(data) // the open screen shows and rings by itself
      "offer_stop" -> OfferAlert.stop(applicationContext, data["offerId"]?.let { "go:$it" })
      else -> super.onMessageReceived(remoteMessage)
    }
  }

  private fun time(iso: String?): Long = try {
    val f = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    f.timeZone = TimeZone.getTimeZone("UTC")
    f.parse(iso ?: "")?.time ?: 0L
  } catch (e: Exception) {
    0L
  }

  private fun offer(data: Map<String, String>) {
    val id = data["offerId"] ?: return
    val prefs = OfferAlert.prefs(this)
    val ru = prefs.getBoolean("ru", false)
    val api = prefs.getString("api", "") ?: ""
    val pool = data["pool"] == "1"
    // the server's time by this phone's clock
    val said = time(data["expiresAt"])
    val until = if (said > 0) said - prefs.getLong("offset", 0L) else 0L
    val title = if (pool) (if (ru) "Свободный заказ" else "Bo‘sh buyurtma") else (if (ru) "Новый заказ" else "Yangi buyurtma")
    val o = JSONObject()
    o.put("id", "go:$id")
    o.put("title", title)
    o.put("place", listOf(data["restaurant"] ?: "", data["address"] ?: "").filter { it.isNotEmpty() }.joinToString(" → "))
    o.put("expiresAt", if (pool && until > 0) minOf(until, System.currentTimeMillis() + 25_000L) else until)
    o.put("insist", !pool)
    o.put("accept", if (ru) "Принять" else "Qabul qilish")
    o.put("decline", if (ru) "Пропустить" else "O‘tkazib yuborish")
    o.put("seconds", if (ru) "с" else "s")
    o.put("acceptUrl", "tarvuzpro://pro/courier?accept=$id")
    o.put("openUrl", "tarvuzpro://pro/courier")
    o.put("declineUrl", if (api.isEmpty()) "" else "$api/couriers/offers/$id/respond")
    o.put("declineBody", "{\"accept\":false}")
    o.put("token", prefs.getString("token", "") ?: "")
    OfferAlert.show(this, o)
  }
}
