package com.berk.izlek

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors

internal object BackupSelection {
  const val REQUEST = 4901
  const val EVENT = "izlekBackupSelected"

  fun preferences(context: Context) = context.getSharedPreferences("izlek_backup_selection", Context.MODE_PRIVATE)

  fun record(context: Context, intent: Intent?): String? {
    val uri = intent?.data ?: return null
    if (uri.scheme != "content") return null
    val prefs = preferences(context)
    prefs.getString("id", null)?.let { clear(context, it) }
    runCatching { context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
    val id = UUID.randomUUID().toString()
    return if (prefs.edit().putString("id", id).putString("uri", uri.toString()).commit()) id else null
  }

  fun localFile(context: Context, id: String) = File(context.cacheDir, "izlek-import-$id.zip")

  fun clear(context: Context, id: String) {
    val prefs = preferences(context)
    if (prefs.getString("id", null) != id) return
    prefs.getString("uri", null)?.let { value ->
      runCatching { context.contentResolver.releasePersistableUriPermission(Uri.parse(value), Intent.FLAG_GRANT_READ_URI_PERMISSION) }
    }
    prefs.edit().clear().commit()
    localFile(context, id).delete()
  }
}

private class BackupPickerModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val worker = Executors.newSingleThreadExecutor()
  override fun getName() = "IzlekBackupPicker"

  @ReactMethod
  fun open(promise: Promise) {
    val activity = context.currentActivity
    if (activity == null) {
      promise.reject("BACKUP_PICKER", "Dosya seçici açılamadı.")
      return
    }
    activity.runOnUiThread {
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "*/*"
        putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/zip", "application/x-zip-compressed", "application/octet-stream"))
        putExtra(Intent.EXTRA_LOCAL_ONLY, true)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
      }
      try {
        activity.startActivityForResult(intent, BackupSelection.REQUEST)
        promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("BACKUP_PICKER", "Dosya seçici açılamadı.", error)
      }
    }
  }

  @ReactMethod
  fun pending(promise: Promise) = promise.resolve(BackupSelection.preferences(context).getString("id", null))

  @ReactMethod
  fun read(id: String, promise: Promise) {
    worker.execute {
      val prefs = BackupSelection.preferences(context)
      val value = prefs.getString("uri", null)
      if (prefs.getString("id", null) != id || value == null) {
        promise.resolve(null)
        return@execute
      }
      val uri = Uri.parse(value)
      val resolver = context.contentResolver
      val file = BackupSelection.localFile(context, id)
      try {
        val name = resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
          ?.use { if (it.moveToFirst()) it.getString(0) else null } ?: "İzlek yedeği.zip"
        resolver.openInputStream(uri)?.use { input -> file.outputStream().use { input.copyTo(it, 128 * 1024) } }
          ?: throw IllegalStateException("Dosya açılamadı.")
        promise.resolve(Arguments.createMap().apply {
          putString("name", name)
          putString("uri", Uri.fromFile(file).toString())
        })
      } catch (error: Exception) {
        file.delete()
        promise.reject("BACKUP_READ", "Seçilen yedek dosyası okunamadı.", error)
      }
    }
  }

  @ReactMethod
  fun clear(id: String) = worker.execute { BackupSelection.clear(context, id) }

  override fun invalidate() {
    worker.shutdown()
    super.invalidate()
  }
}

internal class BackupPickerPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(BackupPickerModule(context))
  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
