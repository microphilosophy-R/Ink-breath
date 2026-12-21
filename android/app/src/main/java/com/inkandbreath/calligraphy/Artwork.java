package com.inkandbreath.calligraphy;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore.Images.Media;
import android.util.Base64;
import java.io.IOException;
import java.io.OutputStream;

final class Artwork {
  private static final String PREFIX = "data:image/png;base64,";

  // A 1280 x 1280 RGBA sheet is under 9 MiB even as uncompressed base64.
  static boolean save(ContentResolver resolver, String data) {
    if (data == null || data.length() > 9 * 1024 * 1024 || !data.startsWith(PREFIX)) return false;
    Uri item = null;
    try {
      byte[] png = Base64.decode(data.substring(PREFIX.length()), Base64.NO_WRAP);
      if (png.length < 24 || png[0] != (byte) 0x89 || png[1] != 'P' || png[2] != 'N' || png[3] != 'G') return false;
      ContentValues values = new ContentValues();
      values.put(Media.DISPLAY_NAME, "Ink-Breath-" + System.currentTimeMillis() + ".png");
      values.put(Media.MIME_TYPE, "image/png");
      values.put(Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Ink & Breath");
      values.put(Media.IS_PENDING, 1);
      item = resolver.insert(Media.EXTERNAL_CONTENT_URI, values);
      if (item == null) return false;
      try (OutputStream output = resolver.openOutputStream(item)) {
        if (output == null) throw new IOException("No output stream");
        output.write(png);
      }
      values.clear();
      values.put(Media.IS_PENDING, 0);
      if (resolver.update(item, values, null, null) == 1) return true;
    } catch (IOException | RuntimeException failed) {
      // Insufficient space or an unavailable media provider.
    }
    if (item != null) {
      try { resolver.delete(item, null, null); } catch (RuntimeException ignored) { }
    }
    return false;
  }
}
