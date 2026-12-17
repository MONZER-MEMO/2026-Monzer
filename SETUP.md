# صفحة رسايل آخر السنة — تشغيل محلي

النسخة دي شغالة على جهازك بس. مفيش أي رفع على أي استضافة، ولا ريبو، ولا لينك عام، ولا قاعدة بيانات.

## ١) التشغيل

فك الضغط، وبعدين:

```bash
cd newyear-letters
node server.mjs
```

محتاج Node 20 أو أحدث. مفيش مكتبات خارجية، مفيش `npm install`.

- صفحة الناس: `http://127.0.0.1:8787/`
- صفحتك إنت: `http://127.0.0.1:8787/owner`

صفحتك محتاجة باسورد متظبط على السيرفر، وإلا هتقول «محتاجة باسورد يتظبط». للتجربة المحلية بس:

```bash
OWNER_PASSPHRASE="test-pass-1234" node server.mjs
```

## ٢) تجربة محلية ببيانات وهمية (مش للاستخدام الحقيقي)

عشان تشوف الفتح من غير ما تستنى يناير، شغّل نسخة تانية بوقت فتح في الماضي وباسورد تجريبي:

```bash
OWNER_PASSPHRASE="test-pass-1234" OPEN_AT="2026-12-01T00:00:00+02:00" PORT=8788 node server.mjs
```

افتح `http://127.0.0.1:8788/owner` — خانة الباسورد بتظهر والرسايل بتتفتح.

`test-pass-1234` ده باسورد وهمي للتجربة على جهازك بس. مش بيتحط في أي مكان حقيقي، ومش هو الباسورد بتاعك.

## ٣) إزاي القفل شغال

- الرسالة بتتكتب على القرص ويتأكد إنها اتخزنت (fsync) وبعدها بس السيرفر بيرد «وصلت».
- مفيش أي مسار عام بيرجّع الرسايل. `/api/owner/notes` بيرفض (401) من غير جلسة.
- قبل `OPEN_AT` السيرفر بيرفض الدخول نفسه (423) حتى لو الباسورد صح — القفل على السيرفر مش في المتصفح.
- صفحة المالك قبل الفتح فيها عدّاد بس، وخانة الباسورد مش موجودة في الصفحة أصلًا (بتتبني وقت الفتح).

## ٤) الباسورد في النسخة الحقيقية

الباسورد الحقيقي مش بيتكتب في الكود، ولا في ملف، ولا في أي رسالة، ولا في المعاينة.

الخطة:
1. الباسورد بيتولّد ويتخزن في الـvault (مكان الأسرار)، ومحدش بيشوفه غيرك.
2. انت بتفتح **لينك نسخة مؤقت** خاص بيك (صفحة منفصلة، صلاحيتها ٧ أيام أو لحد ما الباسورد يتغير) — الصفحة دي بتوريك الباسورد لوحدك عشان تنسخه.
3. انت بنفسك بتحطه في إعدادات الاستضافة كمتغير بيئة اسمه `OWNER_PASSPHRASE` (متشفّر عندهم، ومش داخل الريبو).

مفيش أي خطوة فيها ملف نصي فيه باسورد. لو حبيت تخزّن بصمة بدل الباسورد، فيه اختياري `OWNER_PASS_HASH` والسكربت `scripts/hash-pass.mjs` بياخد الباسورد من الطرفية (stdin) مش من ملف.

## ٥) الخطوط

الخطوط (Cairo، Aref Ruqaa، Caveat) مرخّصة بـ SIL Open Font License 1.1، ونسخة الترخيص الأصلية جوه `public/fonts/OFL-*.txt` مع كل خط.

## ٦) المتغيرات

| المتغير | إيه فايدته |
| --- | --- |
| `OPEN_AT` | وقت الفتح بتوقيت القاهرة. الافتراضي `2027-01-01T00:00:00+02:00` |
| `OWNER_PASS_HASH` | **المفضل:** بصمة `salt:hex` (من `scripts/hash-pass.mjs`) بدل الباسورد نفسه |
| `OWNER_PASSPHRASE` | بديل: الباسورد الخام (في إعدادات الاستضافة بس) |
| `SESSION_SECRET` | مفتاح توقيع كوكي الجلسة (نص عشوائي طويل) |
| `SUPABASE_URL` | رابط مشروع Supabase (Vercel Marketplace بيحطه لوحده) |
| `SUPABASE_SECRET_KEY` | المفتاح السري بتاع Supabase — **للسيرفر بس** (Vercel Marketplace بيحطه لوحده) |
| `SUPABASE_SERVICE_ROLE_KEY` | بديل للمشاريع اللي لسه بالمفاتيح القديمة (`service_role`) |
| `SUPABASE_TABLE` | اسم الجدول (افتراضي `newyear_notes`) |
| `KV_REST_API_URL` / `_TOKEN` أو `UPSTASH_REDIS_REST_*` | بديل اختياري: Upstash Redis لو مش عايز Supabase |
| `NOTES_KEY` | اسم المفتاح في Redis (لو استخدمت Redis) |
| `ALLOW_FILE_STORE` | `1` بس لو عايز تكتب على قرص السيرفر (على Vercel مش تخزين دائم) |
| `DATA_DIR` | مكان ملف الرسايل محليًا (افتراضي `data/`) |

## ٧) التخزين على Supabase

### إيه اللي بيتعمل في مشروع Supabase (مرة واحدة)

1. افتح مشروعك → **SQL Editor** → الصق محتوى `supabase/schema.sql` كله زي ما هو → **Run**.
   بيعمل جدول `public.newyear_notes`، ويشغّل RLS، ويسحب أي صلاحيات من `anon` و`authenticated`، وبيدي `service_role` صلاحية `select, insert` بس — كله جوه `begin; ... commit;` فلو حاجة فشلت مفيش نص تنفيذ.
   (الـ`grant` الصريح ده مهم: من ٣٠ أكتوبر ٢٠٢٦ الجداول الجديدة في `public` مش بتتعرض لـData API تلقائيًا، فمن غيره السيرفر مش هيقدر يكتب.)
2. من **Settings → API Keys** اتأكد إن فيه **secret key** (`sb_secret_...`). لو مشروعك لسه بالمفاتيح القديمة، `service_role` بيشتغل برضه.
3. مفيش أي خطوة تانية على الداتابيز. **مفيش سياسات (policies)** — وده مقصود: مفيش قراءة ولا كتابة مباشرة من المتصفح.

### ليه آمن

- الصفحة في المتصفح **مش بتتكلم مع Supabase خالص**: مفيش أي مفتاح ولا مكتبة Supabase في `public/`. كل حاجة بتعدي على السيرفر بتاعنا.
- السيرفر بيستخدم secret key في هيدر `apikey` بس (المفاتيح الجديدة مش JWT)، وبيتبعت من متغيرات البيئة على Vercel — مش من الريبو.
- RLS شغال + مفيش سياسات + الصلاحيات مسحوبة من `anon`/`authenticated`: حتى لو حد عرف publishable key، مش هيقدر يقرأ ولا يكتب صف واحد.
- القراءة والفتح لسه بيتحكموا في السيرفر: `/api/owner/notes` بيرفض قبل `OPEN_AT` (423) ومن غير جلسة (401).

### إزاي بيتأكد إن التخزين شغال فعلًا

`/api/status` بيعمل استعلام صغير جدًا على الجدول قبل ما يرد، ويرجّع:

```json
{"storage":"supabase","ready":true,"open":false,"open_at":"..."}
```

- `ready:true` → الفورم شغال والرسايل بتتحفظ.
- `ready:false` (مع `storage_error`) → الفورم بيتقفل وبيقول «الاستقبال مقفول مؤقتًا»، وأي إرسال بيرجع 503 — يعني مستحيل حد يبعت رسالة تضيع.

### حاجة لازم تعرفها قبل المشاركة: مشروع Supabase المجاني بيتوقف

مشاريع Supabase المجانية بتتوقف بعد أسبوع من قلة النشاط. الصفحة دي ممكن تشارك وتقعد ساكتة أسبوع، فاحتمال التوقف حقيقي.

- **مفيش أي حاجة مضافة في الكود تمنع ده**: مفيش cron ولا فحص دوري ولا حاجة شغالة من وراك.
- لو المشروع اتوقف: `/api/status` هيرجع `ready:false`، والفورم هيقفل ويقول «الاستقبال مقفول مؤقتًا». يعني مش هيضيّع رسايل، بس الناس مش هتعرف تبعت لحد ما تفتح المشروع من داشبورد Supabase.
- الحل العملي: تعمل Restore للمشروع قبل ما تشارك اللينك، وتتابع أول أسبوع. أو خطة مدفوعة لو عايز تنسى الموضوع.

### الخصوصية: مفيش IP متخزن

- الجدول فيه اللي الزائر كتبه بس: التوبيك، الاسم (اختياري)، النص، ووقت الوصول.
- **مفيش أي IP ولا جهاز ولا بصمة متخزنة** مع الرسالة.
- الحد من الإساءة شغال في ذاكرة السيرفر (٨ رسايل لكل ١٠ دقايق لكل IP، و٤٠٠ في اليوم) — مش بيتخزن ومش بيتكتب في أي مكان. وعلى السيرفرلس كل نسخة ليها ذاكرتها، فالحماية أخف من سيرفر واحد.

## ٨) النشر على Vercel — الشكل الحالي

المسارات ملفات صريحة (مش catch-all):

```
api/status.mjs          GET  /api/status
api/notes.mjs           POST /api/notes
api/owner/login.mjs     POST /api/owner/login
api/owner/logout.mjs    POST /api/owner/logout
api/owner/notes.mjs     GET  /api/owner/notes
api/owner/export.mjs    GET  /api/owner/export
```

كل ملف سطرين بيستدعوا `handle` من `src/handler.mjs`. السبب: `api/[...route].mjs` على Vercel مسك مسار واحد بس بعد `/api`، فـ`/api/owner/*` كانت بترجع 404 من Vercel نفسه.

## ٩) الفحص قبل المشاركة (من غير ما تلمس رسايل حقيقية)

1. في Vercel اعمل Preview deployment بمتغيرات: `SUPABASE_TABLE=newyear_notes_test` و`OPEN_AT` في الماضي و`OWNER_PASS_HASH` لباسورد تجريبي. (الجدول التجريبي اعمله بنفس `schema.sql` أو غيّر الاسم فيه.)
2. ابعت رسالة تجريبية من لينك الـPreview، افتح `/owner`، سجّل دخول، اتأكد إنها ظهرت وإن التصدير شغال.
3. امسح بيانات التجربة: `delete from public.newyear_notes_test;` أو `drop table public.newyear_notes_test;` — الإنتاج على جدول تاني فمفيش أي تلامس.
4. على Production: `SUPABASE_TABLE=newyear_notes` و`OPEN_AT` الحقيقي.
5. اتأكد على production إن `/api/status` = `storage:"supabase", ready:true, open:false`، و`/api/owner/notes` من غير كوكي = 401، و`/api/owner/login` قبل الميعاد = 423.
6. بعد كده بس ابعت اللينك.

## ١٠) الباسورد في النسخة الحقيقية

1. الباسورد بيتولّد ويتخزن في الـvault، ومحدش بيشوفه غيرك.
2. انت بتاخد **لينك نسخة مؤقت** (صفحة منفصلة، صلاحيتها ٧ أيام أو لحد ما الباسورد يتغير).
3. الأفضل `OWNER_PASS_HASH`: `node scripts/hash-pass.mjs` بياخد الباسورد من الـstdin وبيطبع `salt:hex` تحطه في متغير البيئة.
4. `SESSION_SECRET` نص عشوائي طويل (مش الباسورد).

## ١١) الملفات

```
newyear-letters/
  server.mjs              سيرفر محلي (ملفات ثابتة + API)
  api/status.mjs          GET  /api/status
  api/notes.mjs           POST /api/notes
  api/owner/login.mjs     POST /api/owner/login
  api/owner/logout.mjs    POST /api/owner/logout
  api/owner/notes.mjs     GET  /api/owner/notes
  api/owner/export.mjs    GET  /api/owner/export
  src/handler.mjs         المسارات والقفل والتحقق
  src/store.mjs           تخزين: Supabase / Upstash / ملف محلي / مقفول (fail-closed)
  supabase/schema.sql     الجدول + RLS (يتشغل مرة واحدة في SQL Editor)
  public/index.html       صفحة الناس
  public/owner.html       صفحتك
  public/app.css|app.js   التصميم والسلوك
  public/owner.js         العدّاد والدخول وقائمة الرسايل
  public/fonts/           الخطوط + تراخيصها
  public/music/           مكان الأغنية: حط track.mp3 هنا
  scripts/hash-pass.mjs   توليد بصمة الباسورد
  vercel.json             إعداد النشر
```

## ١٢) لسه محتاج منك

- تشغيل `supabase/schema.sql` في مشروعك.
- التأكد إن `SUPABASE_URL` و`SUPABASE_SECRET_KEY` واصلين للمشروع على Vercel (لو ربطت من Vercel Marketplace بيتبعتوا لوحدهم) وبعدها Redeploy.
- `OWNER_PASS_HASH` و`SESSION_SECRET` في متغيرات Vercel.
- الأغنية (`public/music/track.mp3`).
- تأكيد ميعاد الفتح: 1 يناير 2027، 12 بالليل بتوقيت القاهرة (افتراضي، مش مثبت منك).
