# تشغيل ERP على جهازك بـ Docker (للتجربة والتطوير)

> ده تشغيل محلي على جهازك للتجربة. مش بديل لنظام السيرفر (فولدر `deploy`).
> الملفات دي اتكتبت واتراجعت لكن **لسه ماتجربتش على Docker حقيقي**. أول تشغيل عندك هو الاختبار. لو حصل خطأ ابعتلي الرسالة.

## المطلوب
- Windows 10/11 و **Docker Desktop** شغال (أيقونة الحوت ثابتة ومكتوب Engine running).
- Git. ومساحة فاضية 5 جيجا على الأقل.

## الخطوات (PowerShell)
1. حمّل الكود وادخل الفولدر:
   ```
   git clone https://github.com/DEV-Squad-Solutions/ERP-NEXT-SYSTEM.git
   cd ERP-NEXT-SYSTEM
   ```
2. اعمل ملف الإعدادات:
   ```
   copy .env.example .env
   notepad .env
   ```
3. املا 3 قيم في `.env` (ماتبعتهمش لحد ومتحطهمش على git):
   - `SQL_SA_PASSWORD`: باسورد قوي (8 حروف+، كبير وصغير ورقم ورمز). مثال للشكل فقط: `Erp#Local2026x`.
   - `JWT_SIGNING_KEY`: 32 حرف عشوائي أو أكتر.
   - `BACKUP_ENCRYPTION_KEY_BASE64`: انسخ والصق الأمر ده في PowerShell وحط الناتج:
     ```
     [Convert]::ToBase64String((1..32 | % {Get-Random -Max 256}) -as [byte[]])
     ```
4. شغّل (أول مرة بتاخد 5 إلى 15 دقيقة عشان بيبني ويحمّل):
   ```
   docker compose up --build -d
   ```
5. تابع الحالة لحد ما كله يبقى `healthy`:
   ```
   docker compose ps
   ```
6. افتح المتصفح: **http://localhost:8080**
7. أول مرة (مفيش مستخدم Admin): شاشة الإعداد الأولي بتطلب Setup token. الكود ده بتحطه انت في `.env` بالسطر `SETUP_TOKEN=...` (قيمة ثابتة من اختيارك، طويلة وعشوائية). بعد ما تضيفه: `docker compose up -d api` وبعدين اكتب نفس القيمة في الخانة. لو سيبته فاضي، النظام بيولّد كود جديد مع كل تشغيل للـ api وتلاقيه في اللوج: `docker compose logs api | findstr /i "one-time token"`.

## أوامر يومية
| عايز | الأمر |
|---|---|
| إيقاف (الداتا بتفضل) | `docker compose stop` |
| تشغيل تاني | `docker compose start` |
| اللوج | `docker compose logs -f api` |
| تحديث بعد `git pull` | `docker compose up --build -d` |

> **ممنوع** `docker compose down -v` أو `docker volume rm`: بيمسحوا قاعدة البيانات والنسخ الاحتياطية.

## البورتات
- الواجهة: 8080. الـ API مباشرة: 8081 (`http://localhost:8081/health/live`). تقدر تغيرهم من `.env` (`ERP_WEB_PORT` و `ERP_API_PORT`).

## الداتا والنسخ الاحتياطي
- قاعدة البيانات في volume اسمه `<اسم-الفولدر>_erp-db` (شوفه بـ `docker volume ls`)، والنسخ الاحتياطية في volume اسمه `<اسم-الفولدر>_erp-backups` (فولدر `/backups` جوه الحاويات). الاتنين بيفضلوا بعد إيقاف الحاويات.
- مع SQL Server حقيقي في Docker، **النسخ الاحتياطي الأصلي (Native BACKUP) المفروض يشتغل** عكس الاستضافة المجانية. SQL Server والـ API بيشوفوا نفس الفولدر `/backups/staging` عن طريق volume مشترك.
- الاستعادة (Restore) **مقفولة** افتراضيًا. للتجربة على جهازك بس: حط `BACKUP_RESTORE_ENABLED=true` في `.env` وشغّل `docker compose up -d`. مترجعهاش `true` على أي سيرفر فيه داتا حقيقية.
- لنسخ ملف احتياطي لجهازك: `docker compose cp api:/backups/local ./backups-copy`

## لو حصل مشكلة
| المشكلة | الحل |
|---|---|
| `SQL_SA_PASSWORD missing` | ملف `.env` ناقص، املا القيم |
| `db` مش بيبقى healthy | الباسورد ضعيف (SQL Server بيرفضه). غيّره وامسح الـ volume الجديد الفاضي فقط: `docker compose down` ثم `docker volume ls` وامسح اللي اسمه ينتهي بـ `_erp-db` بـ `docker volume rm <الاسم>` (ينفع **بس لو لسه مفيش داتا**) |
| الصفحة بيضا | استنى لحد ما `api` يبقى healthy، واعمل ريفريش قوي Ctrl+F5 |
| بورت مشغول | غيّر `ERP_WEB_PORT` في `.env` |

## اللي اتجرب واللي لسه
- اتجرب في بيئة التطوير (بدون Docker): بناء الـ API والواجهة بنجاح، وملف compose سليم كصيغة.
- **لسه ماتجربش**: بناء الصور وتشغيل الحاويات وفحوصات الصحة والـ native BACKUP على SQL Server حقيقي، لأن البيئة اللي اتكتب فيها مفيهاش Docker.
