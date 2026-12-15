package expo.modules.chorpylock

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView

internal class ChorpyLockOverlayView(
  context: Context,
  private val onOpenApp: () -> Unit,
  private val onDialSos: (String) -> Unit
) : FrameLayout(context) {

  private val choreTitleView: TextView
  private val callParentButton: Button

  init {
    setBackgroundColor(Color.parseColor("#0F172A"))
    isFocusable = true
    isFocusableInTouchMode = true
    requestFocus()

    val content = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(dp(24), dp(36), dp(24), dp(36))
    }

    content.addView(makeText("CHORPY DEVICE LOCK", 12f, "#60C1E5", true, dp(8)))
    content.addView(makeText("Finish Your Chores to Unlock", 24f, "#FFFFFF", true, dp(16)))

    val choreCard = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(18), dp(16), dp(18), dp(16))
      background = roundedBg("#1E293B", 16, "#334155")
    }
    choreCard.addView(makeText("ACTIVE CHORE", 11f, "#94A3B8", true, dp(4)))
    choreTitleView = makeText("", 18f, "#FFFFFF", true, 0).also { choreCard.addView(it) }
    content.addView(choreCard, fullWidthParams(dp(20)))

    content.addView(
      makeButton("Open Chorpy to Complete Chores", "#1B365D", null, onOpenApp),
      fullWidthParams(dp(24))
    )
    content.addView(makeText("Emergency SOS Access", 13f, "#94A3B8", false, dp(10)))
    content.addView(
      makeButton("Emergency (911)", "#DC2626", null) { onDialSos("911") },
      fullWidthParams(dp(12))
    )
    callParentButton = makeButton("Call Parent", "#1E293B", "#475569") {}.also {
      content.addView(it, fullWidthParams(0))
    }

    addView(
      content,
      LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.CENTER)
    )
  }

  fun bind(activeChoreTitle: String, parentPhoneNumber: String) {
    choreTitleView.text = activeChoreTitle.ifBlank {
      "Complete your pending chore to unlock this device."
    }
    val parentPhone = parentPhoneNumber.trim()
    if (parentPhone.isNotEmpty()) {
      callParentButton.visibility = View.VISIBLE
      callParentButton.text = "Call Parent"
      callParentButton.setOnClickListener { onDialSos(parentPhone) }
    } else {
      callParentButton.visibility = View.GONE
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    applyImmersiveSticky()
  }

  override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
    super.onWindowFocusChanged(hasWindowFocus)
    if (hasWindowFocus) {
      applyImmersiveSticky()
    }
  }

  fun applyImmersiveSticky() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      windowInsetsController?.apply {
        systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
      }
    } else {
      @Suppress("DEPRECATION")
      systemUiVisibility = (
        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
          or View.SYSTEM_UI_FLAG_FULLSCREEN
          or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
          or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
          or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
          or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
      )
    }
  }

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    if (
      event.keyCode == KeyEvent.KEYCODE_BACK ||
      event.keyCode == KeyEvent.KEYCODE_ESCAPE ||
      event.keyCode == KeyEvent.KEYCODE_APP_SWITCH
    ) {
      return true
    }
    return super.dispatchKeyEvent(event)
  }

  private fun dp(value: Int): Int = TypedValue.applyDimension(
    TypedValue.COMPLEX_UNIT_DIP,
    value.toFloat(),
    resources.displayMetrics
  ).toInt()

  private fun fullWidthParams(bottomMarginPx: Int) = LinearLayout.LayoutParams(
    LinearLayout.LayoutParams.MATCH_PARENT,
    LinearLayout.LayoutParams.WRAP_CONTENT
  ).apply { bottomMargin = bottomMarginPx }

  private fun makeText(text: String, sp: Float, hex: String, bold: Boolean, bottomMarginPx: Int) =
    TextView(context).apply {
      this.text = text
      setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
      setTextColor(Color.parseColor(hex))
      gravity = Gravity.CENTER
      if (bold) setTypeface(typeface, Typeface.BOLD)
      layoutParams = fullWidthParams(bottomMarginPx)
    }

  private fun makeButton(label: String, bgHex: String, strokeHex: String?, onClick: () -> Unit) =
    Button(context).apply {
      text = label
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      setTextColor(Color.WHITE)
      setTypeface(typeface, Typeface.BOLD)
      minimumHeight = dp(52)
      setPadding(dp(16), dp(12), dp(16), dp(12))
      background = roundedBg(bgHex, 14, strokeHex)
      setOnClickListener { onClick() }
    }

  private fun roundedBg(fillHex: String, radiusDp: Int, strokeHex: String?) = GradientDrawable().apply {
    shape = GradientDrawable.RECTANGLE
    cornerRadius = dp(radiusDp).toFloat()
    setColor(Color.parseColor(fillHex))
    if (strokeHex != null) setStroke(dp(1), Color.parseColor(strokeHex))
  }
}
