package com.brama.alarm

import android.os.Bundle
import android.view.WindowManager
import androidx.appcompat.app.AppCompatActivity
import com.brama.alarm.databinding.ActivityRingBinding
import java.text.DateFormat
import java.util.Date
import java.util.Locale

class AlarmRingActivity : AppCompatActivity() {

    private lateinit var binding: ActivityRingBinding

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
        )
        binding = ActivityRingBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.nowText.text = DateFormat
            .getTimeInstance(DateFormat.SHORT, Locale.getDefault())
            .format(Date())

        binding.stopButton.setOnClickListener {
            stopService(android.content.Intent(this, AlarmSoundService::class.java))
            finish()
        }
    }

    @Deprecated("Force user to use the Stop button")
    override fun onBackPressed() {
        // No-op: ignore back press while alarm is ringing
    }
}
