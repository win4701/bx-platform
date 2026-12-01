# Bloxio — Page CSS

مجلد CSS مستقل لكل صفحة. الملفات مبنية على أسماء الأصناف الفعلية المستخرجة من ملفات HTML المتاحة في هذه الجلسة.

## الدمج
أضف ملفات الصفحات المطلوبة بعد ملفات الأساس والمكوّنات، أو استوردها من `pages.css`:

```css
@import url("./pages/wallet.css");
@import url("./pages/auth.css");
@import url("./pages/market.css");
@import url("./pages/trade.css");
@import url("./pages/casino.css");
@import url("./pages/game.css");
@import url("./pages/mining.css");
@import url("./pages/mint.css");
@import url("./pages/p2p.css");
@import url("./pages/ia.css");
@import url("./pages/airdrop.css");
@import url("./pages/profile.css");
@import url("./pages/settings.css");
@import url("./pages/reward.css");
@import url("./pages/news.css");
```

المسار المقترح: `public/assets/css/pages/`.

## ملاحظات
- الملفات لا تعدّل HTML أو JavaScript.
- جميع القواعد مقيدة بـ `body[data-page="..."]` أو `.auth-page` لتقليل تسرب الأنماط.
- ملف `news.css` تأسيسي لأن ملف HTML الخاص بصفحة News لم يكن ضمن الملفات المتاحة للفحص؛ يلزم مطابقته عند توفير HTML.
- هذه حزمة CSS أولية مدققة ساكنًا، وليست إثباتًا لاختبار مرئي داخل متصفح.
