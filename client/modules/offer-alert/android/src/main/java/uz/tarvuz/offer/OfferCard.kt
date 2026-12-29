package uz.tarvuz.offer

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

/** The card of a new order, in the look of Tarvuz Pro: what is paid, from where, how long is left, take it or skip it. */
object OfferCard {
  fun build(context: Context, offer: JSONObject, until: Long, onAccept: () -> Unit, onDecline: () -> Unit): View {
    val d = context.resources.displayMetrics.density
    fun dp(v: Int): Int = Math.round(v * d)
    fun shape(color: String, radius: Int): GradientDrawable {
      val g = GradientDrawable()
      g.setColor(Color.parseColor(color))
      g.cornerRadius = dp(radius).toFloat()
      return g
    }
    fun words(value: String, size: Float, color: String): TextView {
      val v = TextView(context)
      v.text = value
      v.textSize = size
      v.setTextColor(Color.parseColor(color))
      v.typeface = Typeface.DEFAULT_BOLD
      return v
    }
    fun row(top: Int, height: Int = WRAP_CONTENT): LinearLayout.LayoutParams {
      val p = LinearLayout.LayoutParams(MATCH_PARENT, height)
      p.topMargin = dp(top)
      return p
    }

    val card = LinearLayout(context)
    card.orientation = LinearLayout.VERTICAL
    card.setPadding(dp(20), dp(18), dp(20), dp(18))
    card.background = shape("#FFFFFF", 28)
    card.elevation = dp(12).toFloat()

    val head = LinearLayout(context)
    head.gravity = Gravity.CENTER_VERTICAL
    head.addView(words(offer.optString("title"), 15f, "#5B6B62"), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
    val time = words("", 17f, "#0F4D2E")
    head.addView(time)
    card.addView(head, row(0))
    val sum = offer.optString("sum")
    if (sum.isNotEmpty()) card.addView(words(sum, 32f, "#0F4D2E"), row(4))
    val place = offer.optString("place")
    if (place.isNotEmpty()) {
      val v = words(place, 18f, "#14211A")
      v.maxLines = 3
      card.addView(v, row(6))
    }

    fun button(title: String, fill: String, ink: String, height: Int, top: Int, tap: () -> Unit) {
      val b = words(title, 18f, ink)
      b.gravity = Gravity.CENTER
      b.background = shape(fill, 20)
      b.contentDescription = title
      var used = false
      b.setOnClickListener {
        if (!used) {
          used = true
          tap()
        }
      }
      card.addView(b, row(top, dp(height)))
    }
    button(offer.optString("accept", "OK"), "#0F4D2E", "#FFFFFF", 62, 16, onAccept)
    val skip = offer.optString("decline")
    if (skip.isNotEmpty()) button(skip, "#FBE6E8", "#B3202F", 50, 10, onDecline)

    val handler = Handler(Looper.getMainLooper())
    val tick = object : Runnable {
      override fun run() {
        val left = maxOf(0L, (until - System.currentTimeMillis() + 999) / 1000)
        time.text = "$left ${offer.optString("seconds", "s")}"
        if (left > 0) handler.postDelayed(this, 500)
      }
    }
    val frame = FrameLayout(context)
    frame.setPadding(dp(12), dp(12), dp(12), dp(12))
    frame.clipToPadding = false
    frame.addView(card, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.CENTER))
    frame.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
      override fun onViewAttachedToWindow(v: View) {
        handler.post(tick)
      }

      override fun onViewDetachedFromWindow(v: View) {
        handler.removeCallbacks(tick)
      }
    })
    return frame
  }
}
