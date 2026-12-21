package com.inkandbreath.calligraphy;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowInsets;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
  private static final String ORIGIN = "https://appassets.androidplatform.net";
  private static final String DESK = ORIGIN + "/index.html";
  private final ExecutorService saves = Executors.newSingleThreadExecutor();
  private WebView desk;
  private WebMessagePort exportPort;
  private boolean saving;

  @SuppressLint("SetJavaScriptEnabled")
  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    FrameLayout frame = new FrameLayout(this);
    setContentView(frame);
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      frame.setOnApplyWindowInsetsListener((view, insets) -> {
        Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
        view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
        return WindowInsets.CONSUMED;
      });
    }

    desk = new WebView(this);
    frame.addView(desk);
    desk.setBackgroundColor(0xfff5f3eb);
    desk.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
    WebSettings settings = desk.getSettings();
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    settings.setBlockNetworkLoads(true);
    settings.setDomStorageEnabled(true);
    // The offline desk starts its sound on pen-down, before a tap completes.
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setJavaScriptEnabled(true);
    desk.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        return true; // The desk never needs to navigate away from its bundled page.
      }

      @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        return resource(request.getUrl());
      }

      @Override public void onPageFinished(WebView view, String url) {
        if (!DESK.equals(url) || exportPort != null) return;
        view.evaluateJavascript("!!window.inkDeskReady", ready -> {
          if (isDestroyed()) return;
          if ("true".equals(ready)) {
            connectExport(view);
          } else {
            // An old system WebView may not support the JS or canvas APIs.
            TextView notice = new TextView(MainActivity.this);
            notice.setText(R.string.update_webview);
            notice.setGravity(Gravity.CENTER);
            notice.setPadding(64, 64, 64, 64);
            frame.removeView(view);
            frame.addView(notice);
          }
        });
      }
    });
    if (Build.VERSION.SDK_INT >= 33) {
      getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
          android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
    }
    desk.loadUrl(DESK);
  }

  // Only serve the single document, the Vite bundle, and its local artwork.
  private WebResourceResponse resource(Uri url) {
    String path = url.getPath();
    if ("https".equals(url.getScheme()) && "appassets.androidplatform.net".equals(url.getAuthority())
        && path != null && path.matches("/(index\\.html|seal\\.svg|tools\\.png|mountains\\.png|assets/[\\w.-]+\\.(js|css|png))")) {
      String mime = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css"
          : path.endsWith(".svg") ? "image/svg+xml" : path.endsWith(".png") ? "image/png" : "text/html";
      try {
        InputStream stream = getAssets().open(path.substring(1));
        WebResourceResponse response = new WebResourceResponse(mime, "UTF-8", stream);
        response.setResponseHeaders(Collections.singletonMap("Content-Security-Policy",
            "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'"));
        return response;
      } catch (IOException missing) { /* Return a local 404 below. */ }
    }
    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
  }

  private void connectExport(WebView view) {
    // Transfer a private port to the exact main-frame origin. No Java objects
    // are exposed to scripts and the page cannot supply a destination path.
    WebMessagePort[] ports = view.createWebMessageChannel();
    exportPort = ports[0];
    exportPort.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
      @Override public void onMessage(WebMessagePort port, WebMessage message) {
        if (saving || isDestroyed()) return;
        String png = message.getData();
        saving = true;
        saves.execute(() -> {
          boolean saved = Artwork.save(getContentResolver(), png);
          runOnUiThread(() -> {
            saving = false;
            if (!isDestroyed()) port.postMessage(new WebMessage(saved ? "saved" : "failed"));
          });
        });
      }
    });
    view.postWebMessage(new WebMessage("ink-export", new WebMessagePort[]{ports[1]}), Uri.parse(ORIGIN));
  }

  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() { back(); }

  private void back() {
    desk.evaluateJavascript("window.dispatchEvent(new Event('ink-back', {cancelable:true}))", unhandled -> {
      if (!isDestroyed() && !"false".equals(unhandled)) moveTaskToBack(true);
    });
  }

  @Override protected void onPause() {
    desk.onPause();
    super.onPause();
  }

  @Override protected void onResume() {
    super.onResume();
    desk.onResume();
  }

  @Override protected void onDestroy() {
    if (exportPort != null) exportPort.close();
    saves.shutdown();
    desk.destroy();
    super.onDestroy();
  }
}
