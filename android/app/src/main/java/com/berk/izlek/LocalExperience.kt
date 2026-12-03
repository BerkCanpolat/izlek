package com.berk.izlek

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.database.sqlite.SQLiteDatabase
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import android.net.Uri
import android.os.Build
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.concurrent.Executors

internal object LocalReminder {
  const val ALARM = "com.berk.izlek.LOCAL_REMINDER"
  private const val REQUEST = 4902
  private const val NOTIFICATION = 4903
  private const val PREVIEW = 4904
  private const val CHANNEL = "izlek-project-reminders"
  private const val LAST_OPEN = "last_open"
  private const val LAST_SENT = "last_sent"
  private const val ENABLED = "reminders"
  private const val MORNING_MINUTE = "morning_minute"

  fun preferences(context: Context) = context.getSharedPreferences("izlek_experience", Context.MODE_PRIVATE)
  fun enabled(context: Context) = preferences(context).getBoolean(ENABLED, true)
  fun hour(context: Context) = preferences(context).getInt(MORNING_MINUTE, 9 * 60 + 30)

  fun permitted(context: Context): Boolean {
    if (Build.VERSION.SDK_INT >= 33 &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
    if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false
    val manager = context.getSystemService(NotificationManager::class.java)
    val channel = if (Build.VERSION.SDK_INT >= 26) manager?.getNotificationChannel(CHANNEL) else null
    return channel?.importance != NotificationManager.IMPORTANCE_NONE
  }

  fun opened(context: Context) {
    preferences(context).edit().putLong(LAST_OPEN, System.currentTimeMillis()).apply()
    context.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICATION)
    schedule(context)
  }

  fun configure(context: Context, enabled: Boolean, minute: Int) {
    preferences(context).edit().putBoolean(ENABLED, enabled).putInt(MORNING_MINUTE, minute.coerceIn(8 * 60, 11 * 60 + 30)).apply()
    if (!enabled) context.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICATION)
    schedule(context)
  }

  private fun windowAfter(anchor: Long, minute: Int, days: Int) = Calendar.getInstance().apply {
    timeInMillis = anchor
    add(Calendar.DAY_OF_YEAR, days)
    set(Calendar.HOUR_OF_DAY, minute / 60)
    set(Calendar.MINUTE, minute % 60)
    set(Calendar.SECOND, 0)
    set(Calendar.MILLISECOND, 0)
  }

  fun schedule(context: Context, now: Long = System.currentTimeMillis()) {
    val alarm = context.getSystemService(AlarmManager::class.java) ?: return
    val pending = PendingIntent.getBroadcast(context, REQUEST, Intent(context, ReminderReceiver::class.java).setAction(ALARM),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val prefs = preferences(context)
    val anchor = maxOf(prefs.getLong(LAST_OPEN, 0), prefs.getLong(LAST_SENT, 0))
    if (!enabled(context) || !permitted(context) || anchor == 0L) {
      alarm.cancel(pending)
      return
    }
    val minute = hour(context)
    val next = windowAfter(anchor, minute, 3).timeInMillis
    val morning = Calendar.getInstance().apply { timeInMillis = now }.get(Calendar.HOUR_OF_DAY) < 12
    val trigger = if (next > now) next else if (morning) now + 1000 else windowAfter(now, minute, 1).timeInMillis
    if (Build.VERSION.SDK_INT < 31 || alarm.canScheduleExactAlarms()) {
      try {
        alarm.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pending)
        return
      } catch (_: SecurityException) {
        // Authorization may change between checking it and registering the alarm.
      }
    }
    val noon = windowAfter(trigger, 12 * 60, 0).timeInMillis
    val morningWindow = (noon - trigger).coerceIn(10L * 60 * 1000, 60L * 60 * 1000)
    alarm.setWindow(AlarmManager.RTC_WAKEUP, trigger, morningWindow, pending)
  }

  private data class Digest(val id: String, val name: String, val open: Int, val overdue: Int)

  private fun openProject(context: Context, now: Long): Digest? {
    val dbFile = File(context.filesDir, "SQLite/izlek.db")
    if (!dbFile.isFile) return null
    val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now)
    return SQLiteDatabase.openDatabase(dbFile.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
      db.rawQuery(
        """SELECT p.id,p.name,COUNT(*) AS total,SUM(CASE WHEN t.dueOn<? THEN 1 ELSE 0 END) AS late
          FROM projects p JOIN tasks t ON t.projectId=p.id
          WHERE p.archivedAt IS NULL AND t.status<>'done'
          GROUP BY p.id,p.name,p.starred ORDER BY late DESC,p.starred DESC,total DESC,p.id LIMIT 1""",
        arrayOf(today),
      ).use { if (it.moveToFirst()) Digest(it.getString(0), it.getString(1), it.getInt(2), it.getInt(3)) else null }
    }
  }

  private fun post(context: Context, digest: Digest?, preview: Boolean, now: Long) {
    val manager = NotificationManagerCompat.from(context)
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(
      NotificationChannel(CHANNEL, "Proje hatırlatmaları", NotificationManager.IMPORTANCE_DEFAULT),
    )
    val name = digest?.name ?: "Movie App"
    val heading = if (digest != null && digest.overdue > 0) "Geciken görevler" else "Projelerine dön"
    val title = if (preview) "Örnek · $heading" else heading
    val compactTitle = if (preview) "Örnek hatırlatma" else heading
    val compactBody = if (digest != null && digest.overdue > 0) {
      "${digest.overdue} görevin tarihi geçti."
    } else {
      "${digest?.open ?: 3} açık görev seni bekliyor."
    }
    val body = when {
      digest != null && digest.overdue > 0 -> "$name projesinde ${digest.overdue} görevin tarihi geçti. İstersen yeniden planla."
      digest == null -> "$name projesinde 3 açık görev var. Durumlarına göz at."
      Calendar.getInstance().apply { timeInMillis = now }.get(Calendar.DAY_OF_YEAR) % 2 == 0 ->
        "$name projesinde ${digest.open} açık görev var. Durumlarına göz at."
      else -> "$name projesindeki ${digest.open} açık görev seni bekliyor. Kaldığın yerden devam edebilirsin."
    }
    val uri = if (digest == null) Uri.parse("izlek:///") else Uri.parse("izlek:///project").buildUpon()
      .appendQueryParameter("id", digest.id).appendQueryParameter("tab", "1").build()
    val intent = Intent(Intent.ACTION_VIEW, uri, context, MainActivity::class.java)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val open = PendingIntent.getActivity(context, if (preview) PREVIEW else NOTIFICATION, intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    fun content(layout: Int, headline: String, message: String) = RemoteViews(context.packageName, layout).apply {
      setTextViewText(R.id.reminder_title, headline)
      setTextViewText(R.id.reminder_body, message)
    }
    val builder = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.izlek_notification_mark)
      .setColor(0xFF9FCEB4.toInt())
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(content(R.layout.izlek_reminder_compact, compactTitle, compactBody))
      .setCustomBigContentView(content(R.layout.izlek_reminder_expanded, title, body))
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setOnlyAlertOnce(true)
      .setContentIntent(open)
      .setAutoCancel(true)
    manager.notify(if (preview) PREVIEW else NOTIFICATION, builder.build())
  }

  fun preview(context: Context) {
    check(permitted(context)) { "Önce Android bildirim iznini aç." }
    val now = System.currentTimeMillis()
    post(context, runCatching { openProject(context, now) }.getOrNull(), true, now)
  }

  fun fire(context: Context) {
    if (!enabled(context) || !permitted(context)) return
    val prefs = preferences(context)
    val anchor = maxOf(prefs.getLong(LAST_OPEN, 0), prefs.getLong(LAST_SENT, 0))
    val now = System.currentTimeMillis()
    val time = Calendar.getInstance().apply { timeInMillis = now }
    if (anchor == 0L || now < windowAfter(anchor, hour(context), 3).timeInMillis || time.get(Calendar.HOUR_OF_DAY) >= 12) {
      schedule(context, now)
      return
    }
    val digest = try { openProject(context, now) } catch (_: Exception) {
      // A database migration or restore can briefly hold a write lock.
      schedule(context, windowAfter(now, 12 * 60, 0).timeInMillis)
      return
    } ?: return
    if (prefs.getLong(LAST_OPEN, 0) > anchor) return
    try { post(context, digest, false, now) }
    catch (_: SecurityException) { return }
    prefs.edit().putLong(LAST_SENT, now).apply()
    schedule(context, now)
  }
}

class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != LocalReminder.ALARM) {
      LocalReminder.schedule(context)
      return
    }
    val result = goAsync()
    executor.execute {
      try { LocalReminder.fire(context) }
      finally { result.finish() }
    }
  }

  companion object {
    private val executor = Executors.newSingleThreadExecutor()
  }
}

private class ExperienceModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private var pool: SoundPool? = null
  private val samples = mutableMapOf<Int, Int>()
  private val ready = mutableSetOf<Int>()
  private var requested: Int? = null

  override fun getName() = "IzlekExperience"

  @ReactMethod
  fun settings(promise: Promise) = promise.resolve(Arguments.createMap().apply {
    putBoolean("reminders", LocalReminder.enabled(context))
    putBoolean("permission", LocalReminder.permitted(context))
    putBoolean("sounds", LocalReminder.preferences(context).getBoolean("effects", true))
    putInt("minute", LocalReminder.hour(context))
  })

  @ReactMethod
  fun configure(reminders: Boolean, minute: Int, sounds: Boolean, promise: Promise) {
    LocalReminder.preferences(context).edit().putBoolean("effects", sounds).apply()
    LocalReminder.configure(context, reminders, minute)
    promise.resolve(null)
  }

  @ReactMethod
  fun preview(promise: Promise) {
    try { LocalReminder.preview(context); promise.resolve(null) }
    catch (error: Exception) { promise.reject("IZLEK_REMINDER",error.message,error) }
  }

  @ReactMethod
  fun play(kind: String) {
    if (!LocalReminder.preferences(context).getBoolean("effects", true) ||
        context.getSystemService(AudioManager::class.java)?.ringerMode != AudioManager.RINGER_MODE_NORMAL) return
    val resource = when (kind) {
      "created" -> R.raw.izlek_created
      "done" -> R.raw.izlek_done
      else -> R.raw.izlek_move
    }
    synchronized(this) {
      val sounds = pool ?: SoundPool.Builder().setMaxStreams(1).setAudioAttributes(
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(),
      ).build().also { sound ->
        sound.setOnLoadCompleteListener { audio, id, status ->
          synchronized(this) {
            if (status == 0) {
              ready.add(id)
              if (requested == id) { requested = null; audio.play(id, .48f, .48f, 1, 0, 1f) }
            }
          }
        }
        pool = sound
      }
      val id = samples.getOrPut(resource) { sounds.load(context, resource, 1) }
      if (id in ready) { requested = null; sounds.play(id, .48f, .48f, 1, 0, 1f) }
      else if (id != 0) requested = id
    }
  }

  override fun invalidate() {
    synchronized(this) { pool?.release(); pool = null; samples.clear(); ready.clear(); requested = null }
    super.invalidate()
  }
}

internal class ExperiencePackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(ExperienceModule(context))
  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
