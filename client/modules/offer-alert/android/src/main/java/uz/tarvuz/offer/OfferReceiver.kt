package uz.tarvuz.offer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject

/** "Skip" on the notification itself. */
class OfferReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val raw = intent.getStringExtra(OfferAlert.EXTRA) ?: return
    val pending = goAsync()
    OfferAlert.decline(context.applicationContext, JSONObject(raw)) { pending.finish() }
  }
}
