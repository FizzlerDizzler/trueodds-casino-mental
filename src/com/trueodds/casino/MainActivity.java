package com.trueodds.casino;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.security.SecureRandom;

public class MainActivity extends Activity {

    private static final String PREFS_NAME = "trueodds_casino_prefs";
    private static final String KEY_STATE = "game_state_json";

    private WebView webView;
    private final SecureRandom secureRandom = new SecureRandom();

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(Color.parseColor("#0B1F16"));
        window.setNavigationBarColor(Color.parseColor("#071510"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0B1F16"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        webView.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            } else {
                v.setPadding(
                    insets.getSystemWindowInsetLeft(),
                    insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(),
                    insets.getSystemWindowInsetBottom()
                );
            }
            return insets;
        });

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);

        webView.setWebViewClient(new WebViewClient());
        webView.addJavascriptInterface(new AndroidBridge(this), "AndroidBridge");

        setContentView(webView);
        webView.requestApplyInsets();
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) {
            webView.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null) {
            webView.evaluateJavascript(
                "window.__handleBack ? window.__handleBack() : false",
                result -> {
                    if (!"true".equals(result)) {
                        runOnUiThread(MainActivity.super::onBackPressed);
                    }
                }
            );
        } else {
            super.onBackPressed();
        }
    }

    private final class AndroidBridge {
        private final Context context;
        private final Vibrator vibrator;
        private final SharedPreferences prefs;

        AndroidBridge(Context context) {
            this.context = context.getApplicationContext();
            this.vibrator = (Vibrator) this.context.getSystemService(Context.VIBRATOR_SERVICE);
            this.prefs = this.context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        }

        @JavascriptInterface
        public void haptic(String type) {
            if (vibrator == null || !vibrator.hasVibrator()) return;
            try {
                long durationMs = 12;
                int amplitude = 60;
                if ("chip".equals(type)) {
                    durationMs = 10;
                    amplitude = 50;
                } else if ("card".equals(type)) {
                    durationMs = 8;
                    amplitude = 35;
                } else if ("win".equals(type)) {
                    durationMs = 35;
                    amplitude = 140;
                } else if ("bust".equals(type)) {
                    durationMs = 45;
                    amplitude = 120;
                } else if ("tick".equals(type)) {
                    durationMs = 5;
                    amplitude = 30;
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(durationMs, amplitude));
                } else {
                    vibrator.vibrate(durationMs);
                }
            } catch (SecurityException ignored) {
                // Ignore if vibration is unavailable
            }
        }

        @JavascriptInterface
        public void saveState(String json) {
            if (json == null) return;
            prefs.edit().putString(KEY_STATE, json).apply();
        }

        @JavascriptInterface
        public String loadState() {
            return prefs.getString(KEY_STATE, "");
        }

        @JavascriptInterface
        public int nextSecureInt(int bound) {
            if (bound <= 0) return 0;
            return secureRandom.nextInt(bound);
        }
    }
}
