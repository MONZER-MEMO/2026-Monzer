-- شغّل الكتلة دي كلها مرة واحدة في SQL Editor جوه مشروع Supabase بتاعك.
-- الجدول بيتكتب فيه من السيرفر بس (secret key)، ومفيش أي وصول مباشر من المتصفح.
-- مفيش أي عنوان IP متخزن مع الرسالة: اللي بيتحفظ هو اللي الزائر كتبه بس.
--
-- ليه فيه grant صريح لـservice_role؟
-- من ٣٠ أكتوبر ٢٠٢٦ Supabase بقت ما بتديش الجداول الجديدة في public أي صلاحيات
-- على Data API تلقائيًا، فلازم grant صريح للدور اللي السيرفر بيستخدمه:
-- https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically

begin;

create table if not exists public.newyear_notes (
  id uuid primary key default gen_random_uuid(),
  topic text not null,
  topic_custom text,
  name text,
  text text not null check (char_length(text) between 5 and 1200),
  received_at timestamptz not null default now()
);

create index if not exists newyear_notes_received_at_idx on public.newyear_notes (received_at);

-- ١) RLS شغال. ٢) مفيش أي سياسة = مفيش قراءة ولا كتابة من المتصفح.
-- ٣) نسحب أي صلاحيات من أدوار المتصفح (anon و authenticated).
alter table public.newyear_notes enable row level security;
revoke all on table public.newyear_notes from anon, authenticated;

-- ٤) السيرفر بس: secret key بيشتغل بدور service_role، وبيتخطى RLS.
grant select, insert on table public.newyear_notes to service_role;

commit;

-- للتأكد بعد التشغيل: لازم ترجع true
-- select relrowsecurity from pg_class where oid = 'public.newyear_notes'::regclass;
