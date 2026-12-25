package io.github.shafiqimtiaz.timesprint;

import android.graphics.Rect;
import android.os.Bundle;
import android.view.View;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.List;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        View webView = getBridge().getWebView();
        WindowCompat.getInsetsController(getWindow(), webView).setSystemBarsBehavior(
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        );
        // A drag that starts at the screen edge must steer, not go back.
        webView.addOnLayoutChangeListener((view, left, top, right, bottom, l, t, r, b) ->
            ViewCompat.setSystemGestureExclusionRects(view, List.of(new Rect(0, 0, right - left, bottom - top)))
        );
    }
}
