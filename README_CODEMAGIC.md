# رفع المشروع على Codemagic

## الخطوات
1. ارفع كل محتويات هذا المجلد على مستودع GitHub / GitLab / Bitbucket (ملف `codemagic.yaml` لازم يكون في الجذر).
2. في Codemagic: Add application → اختار المستودع → اختار **codemagic.yaml** كطريقة الإعداد.
3. **الأندرويد (Codemagic):** شغّل workflow اسمه `android-flutter` → يطلع `app-release.apk` (يعمل على الخطة المجانية، macOS).
4. **ويندوز (GitHub Actions المجاني):** من تبويب Actions في المستودع اختار `Windows Installer` ثم Run workflow. الملفات تنزل من Artifacts:
     - `Sahl-ERP-Setup-<version>-x64.exe` و `Sahl-ERP-Setup-<version>-ia32.exe` (مثبّت)
     - `Sahl-ERP-Portable-<version>-x64.exe` و `Sahl-ERP-Portable-<version>-ia32.exe` (بدون تثبيت)

## ازاي الموبايل يشتغل؟
برنامج الكمبيوتر فيه خادم مدمج (يحفظ البيانات في ملف). تطبيق الأندرويد بيفتح نفس البرنامج من خلال الواي فاي:
1. شغّل برنامج الويندوز. هتلاقي في عنوان النافذة: `عنوان الموبايل: http://192.168.x.x:43120`.
2. افتح تطبيق الأندرويد واكتب العنوان ده مرة واحدة.
3. أول مرة ويندوز هيسأل عن Firewall → اضغط "السماح" للشبكة الخاصة.

لإيقاف الدخول من الشبكة: افتح `%APPDATA%\ابو عمر لإدارة الأعمال\config.json` وغيّر `"lan"` إلى `false`.

## ملاحظات
- النسخ غير موقّعة، فويندوز ممكن يعرض تحذير SmartScreen (More info → Run anyway).
- APK موقّع بمفتاح debug (مناسب للتثبيت المباشر). للنشر على Google Play محتاج keystore.
