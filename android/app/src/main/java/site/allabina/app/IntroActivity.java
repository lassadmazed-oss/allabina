package site.allabina.app;

import android.graphics.Typeface;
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
 * المدخل (06/12/2026، «نحبّو مدخل للتطبيق، حاجة مودرن ونظيفة»؛ ونفس الليلة: «الأنيماسيون موش في الوسط،
 * الكتيبة صغيرة، واستعمل اللوغو الجديد»).
 *
 * المجموعة الكلّ (الشعار + «اللّبنة» + «AL LABINA» + «نحسبوها قبل ما نبنيوها.») في وسط الشاشة بالضبط.
 * الحلقة الذهبية تدور وتتحلّ (drawable/mark_intro.xml) والنقطة تطلع، الكلام يطلع تحتها؛ من بعد الكلام يتخبّى
 * والشعار ينزل وحدو لوسط الشاشة — بالضبط وين Chrome يورّي @drawable/mark (SPLASH_IMAGE_DRAWABLE) حتّى يوصل
 * الموقع، فالانتقال ما يتحسّش.
 *
 * الباقي الكلّ متاع LauncherActivity (androidbrowserhelper متاع Google): يحلّ الموقع في Chrome كتطبيق، يحلّ الروابط
 * اللي تجي من واتساب ولّا الإيمايل، ويسكّر التطبيق كي ترجع من الصفحة الأولى.
 */
public class IntroActivity extends LauncherActivity {

    /** وقتاش الكلام يبدا يتخبّى (ms من البداية): وقت يكفي باش يتقرا */
    private static final long WORDS_OUT_AT = 1800;
    private static final long WORDS_OUT_FOR = 380;

    private static final PathInterpolator EASE = new PathInterpolator(0.2f, 0f, 0f, 1f);
    private static final PathInterpolator GLIDE = new PathInterpolator(0.4f, 0f, 0.2f, 1f);

    private final Handler handler = new Handler(Looper.getMainLooper());
    private View stage;
    private View group;
    private View mark;
    private View words;
    private boolean resumed;
    private boolean stopped;
    private boolean introDone;
    private boolean siteOpened;
    /** LauncherActivity طلب يسكّر الشاشة بعد ما حلّ Chrome، ونحن نستنّاو Chrome يغطّيها */
    private boolean closeWhenCovered;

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
        Typeface bold = ResourcesCompat.getFont(this, R.font.readex_bold);
        Typeface medium = ResourcesCompat.getFont(this, R.font.readex_medium);
        ((TextView) findViewById(R.id.name)).setTypeface(bold);
        ((TextView) findViewById(R.id.latin)).setTypeface(medium);
        ((TextView) findViewById(R.id.tagline)).setTypeface(medium);

        stage = findViewById(R.id.stage);
        group = findViewById(R.id.group);
        mark = findViewById(R.id.mark);
        Drawable drawing = ((ImageView) mark).getDrawable();
        if (drawing instanceof Animatable) ((Animatable) drawing).start();

        words = findViewById(R.id.words);
        words.setAlpha(0f);
        words.setTranslationY(dp(18));
        words.animate()
                .alpha(1f)
                .translationY(0f)
                .setStartDelay(560)
                .setDuration(520)
                .setInterpolator(EASE)
                .start();

        warmUpBrowser();
        handler.postDelayed(this::leave, WORDS_OUT_AT);
    }

    /** الكلام يتخبّى والشعار ينزل لوسط الشاشة (وين يبدا Chrome)، ومن بعد الموقع */
    private void leave() {
        float markCenter = group.getTop() + mark.getTop() + mark.getHeight() / 2f;
        float toCenter = stage.getHeight() / 2f - markCenter;

        words.animate()
                .alpha(0f)
                .setStartDelay(0)
                .setDuration(WORDS_OUT_FOR * 2 / 3)
                .setInterpolator(GLIDE)
                .start();
        group.animate()
                .translationY(toCenter)
                .setDuration(WORDS_OUT_FOR)
                .setInterpolator(GLIDE)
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

    /**
     * LauncherActivity يسكّر هذي الشاشة في نفس اللحظة اللي يطلب فيها Chrome، قبل ما Chrome يرسم حتّى شيء:
     * بيناتهم الشاشة الرئيسية متاع التليفون تبان لحظة (خلفية + الأيقونات) — شفناها في المحاكي 06/12/2026.
     * الحلّ: نقعدو تحت Chrome (نفس الشعار في نفس البلاصة) حتّى يغطّينا كامل، ومن بعد نسكّرو.
     * كان رجع المستعمل قبل (رجوع، ولّا Chrome سكّر)، نسكّرو في الحين كيف العادة.
     */
    @Override
    public void finish() {
        if (siteOpened && !stopped && !closeWhenCovered) {
            closeWhenCovered = true;
            return;
        }
        super.finish();
    }

    @Override
    protected void onStart() {
        super.onStart();
        stopped = false;
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        if (closeWhenCovered) {
            super.finish();
            return;
        }
        openSite();
    }

    @Override
    protected void onPause() {
        resumed = false;
        super.onPause();
    }

    @Override
    protected void onStop() {
        stopped = true;
        super.onStop();
        if (closeWhenCovered) super.finish();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
