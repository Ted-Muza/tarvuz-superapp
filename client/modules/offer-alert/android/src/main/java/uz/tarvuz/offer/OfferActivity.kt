package uz.tarvuz.offer

import android.app.Activity
import android.app.KeyguardManager
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import android.widget.FrameLayout
import org.json.JSONObject

/** The card of a new order over the lock screen, and when the notification itself is tapped. */
class OfferActivity : Activity() {
  private val handler = Handler(Looper.getMainLooper())
  private var offer = JSONObject()

  /** answered or gone elsewhere: the screen closes by itself */
  private val watch = object : Runnable {
    override fun run() {
      if (OfferAlert.current(this@OfferActivity) != offer.optString("id")) finish() else handler.postDelayed(this, 400)
    }
  }

  @Suppress("DEPRECATION")
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    draw()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    draw()
  }

  private fun draw() {
    offer = try {
      JSONObject(intent.getStringExtra(OfferAlert.EXTRA) ?: "{}")
    } catch (e: Exception) {
      JSONObject()
    }
    val dim = FrameLayout(this)
    dim.setBackgroundColor(Color.parseColor("#99000000"))
    val card = OfferCard.build(this, offer, offer.optLong("expiresAt", 0L), { take() }, {
      OfferAlert.decline(applicationContext, offer)
      finish()
    })
    dim.addView(card)
    setContentView(dim)
  }

  override fun onStart() {
    super.onStart()
    handler.post(watch)
  }

  override fun onStop() {
    handler.removeCallbacks(watch)
    super.onStop()
  }

  private fun take() {
    val key = getSystemService(KeyguardManager::class.java)
    if (key?.isKeyguardLocked == true && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      key.requestDismissKeyguard(
        this,
        object : KeyguardManager.KeyguardDismissCallback() {
          override fun onDismissSucceeded() {
            OfferAlert.accept(this@OfferActivity, offer)
            finish()
          }

          override fun onDismissCancelled() {
            draw() // the buttons work again
          }
        },
      )
    } else {
      OfferAlert.accept(this, offer)
      finish()
    }
  }
}
