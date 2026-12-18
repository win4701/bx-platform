# bx-mailer

وحدة البريد الإلكتروني لشبكة BXS Network.

## المسؤوليات
- إنشاء رسائل البريد والتحقق من حقولها.
- إدارة مزود إرسال يتم تمريره للوحدة (Provider Injection).
- إدارة قوالب HTML محلية.
- واجهة Queue بسيطة داخل الذاكرة.
- عدم تخزين كلمات مرور أو مفاتيح مزود البريد داخل ملفات المصدر.

## الاستخدام

```js
const { createMailer } = require("./bx-mailer");

const transport = {
  async send(message) {
    // اربط هنا مزود البريد الحقيقي بعد ضبطه.
    return { accepted: [message.to], messageId: "provider-message-id" };
  }
};

const mailer = createMailer({ transport });

await mailer.send({
  to: "user@example.com",
  subject: "Welcome",
  text: "Welcome to BXS Network"
});
```

## مزود SMTP
`providers/smtp.provider.js` لا ينفذ اتصال SMTP بنفسه؛ بل يغلّف عميل SMTP خارجي يمرره التطبيق عبر `client`. لا توجد مكتبة SMTP مضافة تلقائيًا.

## الأمان
- لا تضع بيانات SMTP أو مفاتيح API في Git.
- مرر الأسرار من متغيرات البيئة أو مدير أسرار خارجي.
- فعّل TLS والتحقق من الشهادات في مزود الإرسال الفعلي.
- اختبر رسائل الإنتاج مع مزود البريد قبل تفعيل الإرسال الحقيقي.

## حدود الإصدار
المزود غير مهيأ افتراضيًا، والـ Queue داخل الذاكرة فقط؛ لا توجد ضمانات تسليم أو إعادة تشغيل بعد إغلاق العملية.
