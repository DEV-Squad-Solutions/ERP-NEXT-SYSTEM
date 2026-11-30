# عمل ملف erp-api-update.zip بنفسك
1. ثبّت .NET SDK 10 على جهازك (من dotnet.microsoft.com) وتأكد إن الأمر `dotnet --version` شغال.
2. افتح فولدر المشروع (اللي فيه الملف ده) على جهازك بعد ما تعمل `git pull` من فرع main.
3. اضغط دبل كليك على `publish-api.bat` واستنى لحد ما تشوف `DONE` (أول مرة بتاخد كام دقيقة).
4. هتلاقي `erp-api-update.zip` جنب الملف ده. الملف مفيهوش appsettings ولا web.config عشان إعدادات الاستضافة ماتتمسحش.
5. لو ظهرت `FAILED` اقرا الخطأ اللي فوقها. غالباً .NET SDK ناقص أو الإنترنت واقف.
6. ارفع الـ zip على MonsterASP بالخطوات اللي في دليل النشر (MONSTERASP-DEPLOY-GUIDE-AR.md)، ومتنساش تاخد نسخة من الداتا بيز الأول.
