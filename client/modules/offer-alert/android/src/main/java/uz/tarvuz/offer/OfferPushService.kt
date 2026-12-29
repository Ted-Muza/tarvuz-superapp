package uz.tarvuz.offer

import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import org.json.JSONObject

/**
 * Pushes of the Tarvuz Go server. An offer comes as plain data (type "offer") and is shown by OfferAlert even when the app is
 * closed; "offer_stop" takes it off. The taxi's own server says the same with "taxi_offer" and "taxi_stop". Everything else goes on to expo-notifications as before.
 */
class OfferPushService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val data = remoteMessage.data
    when (data["type"]) {
      "offer" -> if (!OfferAlert.inFront()) offer(data) // the open screen shows and rings by itself
      "taxi_offer" -> if (!OfferAlert.inFront()) taxi(data)
      "taxi_given" -> if (!OfferAlert.inFront()) given(data, "taxiToken", "taxi-", "tarvuzpro://pro/taxi")
      "go_given" -> if (!OfferAlert.inFront()) given(data, "token", "", "tarvuzpro://pro/courier?order=${data["orderId"]}")
      "taxi_stop" -> data["orderId"]?.let { OfferAlert.stop(applicationContext, "taxi:$it") }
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
    if (prefs.getString("token", "").isNullOrEmpty()) return // signed out: the server has not heard of it yet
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
    o.put("sound", if (pool) "free" else "order")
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

  /** A passenger offered by the taxi server; `leftS` seconds are left to answer as the message goes out. */
  private fun taxi(data: Map<String, String>) {
    val id = data["orderId"] ?: return
    val prefs = OfferAlert.prefs(this)
    if (prefs.getString("taxiToken", "").isNullOrEmpty()) return // signed out: the server has not heard of it yet
    val ru = prefs.getBoolean("ru", false)
    val api = prefs.getString("taxiApi", "") ?: ""
    val o = JSONObject()
    o.put("id", "taxi:$id")
    o.put("sound", "taxi")
    o.put("title", if (ru) "Новый заказ" else "Yangi buyurtma")
    o.put("sum", data["sum"]?.takeIf { it.isNotEmpty() }?.let { "≈ $it ${if (ru) "сум" else "so‘m"}" } ?: "")
    o.put("place", data["place"] ?: "")
    o.put("expiresAt", System.currentTimeMillis() + (data["leftS"]?.toLongOrNull() ?: 15L).coerceIn(1L, 60L) * 1000L)
    o.put("insist", true)
    o.put("accept", if (ru) "Принять" else "Qabul qilish")
    o.put("decline", if (ru) "Пропустить" else "O‘tkazib yuborish")
    o.put("seconds", if (ru) "с" else "s")
    o.put("acceptUrl", "tarvuzpro://pro/taxi?accept=$id")
    o.put("openUrl", "tarvuzpro://pro/taxi")
    o.put("declineUrl", if (api.isEmpty()) "" else "$api/orders/$id/refuse")
    o.put("declineBody", "{\"reason\":\"Отказ водителя\"}")
    o.put("token", prefs.getString("taxiToken", "") ?: "")
    OfferAlert.show(this, o)
  }

  /** The operator or the dispatcher has given him an order: it is his already, the card only opens the app. */
  private fun given(data: Map<String, String>, session: String, kind: String, url: String) {
    val id = data["orderId"] ?: return
    val prefs = OfferAlert.prefs(this)
    if (prefs.getString(session, "").isNullOrEmpty()) return
    val ru = prefs.getBoolean("ru", false)
    val o = JSONObject()
    o.put("id", "given:$kind$id")
    o.put("sound", "given")
    o.put("title", if (ru) "Диспетчер дал вам заказ" else "Dispetcher sizga buyurtma berdi")
    o.put("place", data["place"] ?: "")
    o.put("expiresAt", System.currentTimeMillis() + 30_000L)
    o.put("insist", true)
    o.put("accept", if (ru) "Открыть" else "Ochish")
    o.put("seconds", if (ru) "с" else "s")
    o.put("acceptUrl", url)
    o.put("openUrl", url)
    OfferAlert.show(this, o)
  }
}
