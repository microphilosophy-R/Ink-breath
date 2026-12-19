package com.example.ui

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Composites the Xuan paper layer and sumi ink layer into a single PNG
 * and saves it to the device Pictures gallery using zero-permission MediaStore (API 29+).
 */
object ArtworkExporter {

    fun saveCalligraphy(
        context: Context,
        paperBitmap: Bitmap?,
        inkBitmap: Bitmap?,
    ): Boolean {
        if (paperBitmap == null || paperBitmap.isRecycled) return false

        val composite = Bitmap.createBitmap(
            paperBitmap.width,
            paperBitmap.height,
            Bitmap.Config.ARGB_8888,
        )
        return try {
            val canvas = Canvas(composite)
            canvas.drawBitmap(paperBitmap, 0f, 0f, null)
            if (inkBitmap != null && !inkBitmap.isRecycled) {
                val dst = android.graphics.Rect(0, 0, paperBitmap.width, paperBitmap.height)
                canvas.drawBitmap(inkBitmap, null, dst, null)
            }

            val timestamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
            val filename = "InkBreath_$timestamp.png"

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, filename)
                    put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                    put(
                        MediaStore.Images.Media.RELATIVE_PATH,
                        "${Environment.DIRECTORY_PICTURES}/InkAndBreath",
                    )
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }
                val resolver = context.contentResolver
                val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    ?: return false

                resolver.openOutputStream(uri)?.use { out ->
                    composite.compress(Bitmap.CompressFormat.PNG, 100, out)
                } ?: return false

                values.clear()
                values.put(MediaStore.Images.Media.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
                true
            } else {
                val dir = File(context.getExternalFilesDir(Environment.DIRECTORY_PICTURES), "InkAndBreath")
                if (!dir.exists()) dir.mkdirs()
                val file = File(dir, filename)
                FileOutputStream(file).use { out ->
                    composite.compress(Bitmap.CompressFormat.PNG, 100, out)
                }
                true
            }
        } catch (_: Exception) {
            false
        } finally {
            composite.recycle()
        }
    }
}
