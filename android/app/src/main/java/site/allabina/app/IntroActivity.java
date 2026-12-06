package site.allabina.app;

import android.graphics.drawable.Animatable;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.animation.PathInterpolator;
import android.widget.ImageView;
import android.widget.TextView;

import androidx.browser.customtabs.CustomTabsClient;
import androidx.core.content.res.ResourcesCompat;

import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.TwaProviderPicker;

/**
 * المدخل (06/12/2026، «نحبّو مدخل للتطبيق، حاجة مودرن ونظيفة»).
 *
 * الشعار يترسم (drawable/mark_intro.xml)، «اللَّبنة» والشعار يطلعو تحتو، من بعد يتخبّاو ويقعد الشعار وحدو في الوسط —
 * نفس التصويرة اللي يورّيها Chrome (SPLASH_IMAGE_DRAWABLE = @drawable/mark) حتّى يوصل الموقع، فالانتقال ما يتحسّش.
 *
 * الباقي الكلّ متاع LauncherActivity (androidbrowserhelper متاع Google): يحلّ الموقع في Chrome كتطبيق، يحلّ الروابط
 * اللي تجي من واتساب ولّا الإيمايل، ويسكّر التطبيق كي ترجع من الصفحة الأولى.
 */
public class IntroActivity extends LauncherActivity {

    /** وقتاش الكلام يبدا يتخبّى (ms من البداية) */
    private static final long WORDS_OUT_AT = 1350;
    private static final long WORDS_OUT_FOR = 220;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private View words;
    private boolean resumed;
    private boolean introDone;
    private boolean siteOpened;

    /** الموقع يتحلّ كي يوفى المدخل، موش في الحين */
    @Override
    protected boolean shouldLaunchImmediately() {
        return false;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // LauncherActivity قرّر يسكّر (رجعت من الموقع، ولّا أندرويد عاود حلّ الشاشة بعد ما الموقع تحلّ)
        if (isFinishing()) return;

        setContentView(R.layout.intro);
        TextView name = findViewById(R.id.name);
        TextView tagline = findViewById(R.id.tagline);
        name.setTypeface(ResourcesCompat.getFont(this, R.font.cairo_bold));
        tagline.setTypeface(ResourcesCompat.getFont(this, R.font.cairo_semibold));

        ImageView mark = findViewById(R.id.mark);
        Drawable drawing = mark.getDrawable();
        if (drawing instanceof Animatable) ((Animatable) drawing).start();

        words = findViewById(R.id.words);
        words.setAlpha(0f);
        words.setTranslationY(dp(16));
        words.animate()
                .alpha(1f)
                .translationY(0f)
                .setStartDelay(560)
                .setDuration(480)
                .setInterpolator(new PathInterpolator(0.2f, 0f, 0f, 1f))
                .start();

        warmUpBrowser();
        handler.postDelayed(this::hideWords, WORDS_OUT_AT);
    }

    private void hideWords() {
        words.animate()
                .alpha(0f)
                .translationY(-dp(6))
                .setStartDelay(0)
                .setDuration(WORDS_OUT_FOR)
                .withEndAction(() -> {
                    introDone = true;
                    openSite();
                })
                .start();
    }

    /** كان المستعمل خرج من التطبيق في وسط المدخل، الموقع يتحلّ كي يرجع (أندرويد ما يخلّيش تطبيق يحلّ شاشة من التالي) */
    private void openSite() {
        if (!introDone || siteOpened || !resumed || isFinishing() || isDestroyed()) return;
        siteOpened = true;
        launchTwa();
    }

    /** Chrome يبدا يتحضّر من أوّل المدخل: كي يوفى، الموقع يتحلّ في الحين */
    private void warmUpBrowser() {
        try {
            String browser = TwaProviderPicker.pickProvider(getPackageManager()).provider;
            if (browser != null) CustomTabsClient.connectAndInitialize(this, browser);
        } catch (RuntimeException ignored) {
            // ما فمّاش متصفّح يعرف يحلّ تطبيق: LauncherActivity يحلّ الموقع بطريقة أخرى
        }
    }

    private float dp(int value) {
        return value * getResources().getDisplayMetrics().density;
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        openSite();
    }

    @Override
    protected void onPause() {
        resumed = false;
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
