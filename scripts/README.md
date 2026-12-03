# BXS Network Scripts — V4.2.0

هذه الأدوات هي واجهات تشغيل للمكونات الموجودة في المشروع؛ وهي تعتمد على:
- `../config`
- `../bootstrap/bootstrap`
- `../bx-deploy/builder`
- `../bx-deploy/release`
- `../bx-deploy/scripts/cleanup`

## الملفات والأوامر

- `node scripts/build.js` — تنفيذ عملية البناء.
- `node scripts/clean.js` — معاينة التنظيف فقط (لا يحذف ملفات).
- `node scripts/clean.js --execute` — تنفيذ التنظيف فعليًا وفق قائمة المسارات المسموح بها في `bx-deploy`.
- `node scripts/release.js --confirm` — تأكيد عملية الإصدار.
- `node scripts/start.js` — تهيئة التطبيق وبدء الخادم فعليًا.
- `node scripts/stop.js` — يوقف نسخة Bootstrap التي ينشئها نفس الاستدعاء فقط؛ لا يوقف عملية Node أخرى.
- `node scripts/update.js` — يبني فقط افتراضيًا.
- `node scripts/update.js --publish --confirm` — يبني ثم ينفذ الإصدار بعد تأكيد صريح.

## API
كل ملف يحتفظ بتصدير CommonJS الافتراضي كدالة async، ويمكن تمرير خيارات التشغيل من التطبيق المستدعي.

## حدود التشغيل
هذه الملفات لا تحتوي محركات البناء أو الإصدار أو الخادم نفسها. تلك الوظائف موجودة في الوحدات المشار إليها أعلاه. نجاح التحميل أو الفحص النحوي لا يثبت نجاح عملية بناء أو نشر فعلية.
