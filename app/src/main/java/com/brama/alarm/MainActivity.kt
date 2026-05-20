package com.brama.alarm

import android.Manifest
import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.brama.alarm.databinding.ActivityMainBinding
import java.text.DateFormat
import java.util.Date
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { /* ignore */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        requestNotificationPermissionIfNeeded()

        val hour = AlarmScheduler.getHour(this)
        val minute = AlarmScheduler.getMinute(this)

        binding.timePicker.setIs24HourView(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            binding.timePicker.hour = hour
            binding.timePicker.minute = minute
        } else {
            @Suppress("DEPRECATION")
            binding.timePicker.currentHour = hour
            @Suppress("DEPRECATION")
            binding.timePicker.currentMinute = minute
        }

        binding.alarmSwitch.isChecked = AlarmScheduler.isEnabled(this)
        binding.alarmSwitch.setOnCheckedChangeListener { _, checked ->
            if (checked) enableAlarm() else disableAlarm()
        }

        updateStatus()
    }

    private fun enableAlarm() {
        if (!ensureExactAlarmPermission()) {
            binding.alarmSwitch.isChecked = false
            return
        }
        val h: Int
        val m: Int
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            h = binding.timePicker.hour
            m = binding.timePicker.minute
        } else {
            @Suppress("DEPRECATION")
            h = binding.timePicker.currentHour
            @Suppress("DEPRECATION")
            m = binding.timePicker.currentMinute
        }
        AlarmScheduler.saveAlarm(this, h, m, true)
        val triggerAt = AlarmScheduler.schedule(this, h, m)
        Toast.makeText(
            this,
            "Будильник: " + DateFormat.getTimeInstance(DateFormat.SHORT, Locale.getDefault())
                .format(Date(triggerAt)),
            Toast.LENGTH_SHORT
        ).show()
        updateStatus()
    }

    private fun disableAlarm() {
        AlarmScheduler.cancel(this)
        AlarmScheduler.saveAlarm(
            this,
            AlarmScheduler.getHour(this),
            AlarmScheduler.getMinute(this),
            false
        )
        Toast.makeText(this, "Будильник выключен", Toast.LENGTH_SHORT).show()
        updateStatus()
    }

    private fun updateStatus() {
        val on = AlarmScheduler.isEnabled(this)
        val h = AlarmScheduler.getHour(this)
        val m = AlarmScheduler.getMinute(this)
        binding.statusText.text = if (on) {
            getString(R.string.status_on, String.format(Locale.getDefault(), "%02d:%02d", h, m))
        } else {
            getString(R.string.status_off)
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    private fun ensureExactAlarmPermission(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
        return if (am.canScheduleExactAlarms()) {
            true
        } else {
            Toast.makeText(
                this,
                "Разрешите точные будильники в настройках",
                Toast.LENGTH_LONG
            ).show()
            val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                data = Uri.parse("package:$packageName")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
            false
        }
    }
}
