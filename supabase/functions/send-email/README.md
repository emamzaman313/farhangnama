# ارسال ایمیل احراز هویت فرهنگ‌نما

این Edge Function برای Auth Hook از نوع Send Email است. کد OTP را از payload معتبر Supabase می‌گیرد و آن را از طریق Resend می‌فرستد؛ اگر Resend پاسخ موفق ندهد یا در دسترس نباشد، Brevo را امتحان می‌کند. هیچ کد یا لینک تأییدی در log ثبت نمی‌شود.

## وضعیت امن پیش‌فرض

Hook در فایل config خاموش می‌ماند تا قبل از قراردادن کلیدهای واقعی، ثبت‌نام کاربران مختل نشود. پس از آماده‌شدن secrets و فرستندهٔ تأییدشده، آن را در Authentication > Hooks فعال کنید.

## Secrets موردنیاز Edge Function

در تنظیمات Secrets تابع send-email این مقادیر را اضافه کنید:

- SEND_EMAIL_HOOK_SECRET: همان secret ساخته‌شده در Supabase Authentication > Hooks؛ مقدار کامل با پیشوند v1,whsec_ را وارد کنید.
- RESEND_API_KEY: کلید API سرویس Resend؛ سرویس اصلی.
- BREVO_API_KEY: کلید API سرویس Brevo؛ اختیاری و فقط برای مسیر جایگزین.
- EMAIL_FROM: فرستندهٔ تأییدشده نزد سرویس ایمیل، مانند Farhangnama <no-reply@your-verified-domain>.
- EMAIL_FROM_NAME: مقدار اختیاری، پیش‌فرض فرهنگ‌نما.
- SITE_URL: مقدار اختیاری، پیش‌فرض https://farhangnama.vercel.app.

حداقل یک کلید سرویس و یک EMAIL_FROM معتبر لازم است. دامنهٔ فرستنده باید نزد سرویس ایمیل تأیید شده باشد و رکوردهای SPF/DKIM اعلام‌شده توسط سرویس در DNS قرار گرفته باشند. دامنهٔ vercel.app را نمی‌توان به‌عنوان دامنهٔ فرستندهٔ خودتان تأیید کرد.

## فعال‌سازی Hook

۱. تابع در پروژه Supabase با نام send-email مستقر می‌شود و JWT platform verification آن خاموش است؛ درخواست‌ها فقط با امضای Standard Webhooks پذیرفته می‌شوند.
۲. در Authentication > Hooks یک Send Email Hook از نوع HTTPS بسازید.
۳. نشانی endpoint برابر https://pyuujyygzdrtckmravea.supabase.co/functions/v1/send-email است.
۴. secret تولیدشده را بدون تغییر در SEND_EMAIL_HOOK_SECRET قرار دهید.
۵. پس از تنظیم secrets، تابع را از مسیر GET endpoint بررسی کنید؛ فیلد configurationPresent باید true باشد. این فقط وجود تنظیمات را نشان می‌دهد و تحویل واقعی ایمیل را ثابت نمی‌کند.
۶. سپس Hook را فعال و یک ثبت‌نام آزمایشی به صندوق ایمیلی که مالک آن هستید انجام دهید؛ پذیرش پیام را در گزارش سرویس ایمیل و رسیدن آن را در صندوق مقصد بررسی کنید.

## رفتار ارسال

- Resend اولویت اول است؛ Brevo فقط در شکست/timeout سرویس اول امتحان می‌شود.
- timeout هر ارائه‌دهنده ۱٫۸ ثانیه است تا مسیر fallback معطل نماند.
- برای Resend کلید idempotency پایدار از شناسهٔ webhook ساخته می‌شود.
- در شکست همهٔ ارائه‌دهندگان، Hook پاسخ خطا می‌دهد تا Auth به‌اشتباه ارسال موفق را ثبت نکند.
- پذیرش پیام توسط API سرویس ایمیل به معنی تضمین قرارگرفتن در Inbox نیست؛ گزارش تحویل/بازگشت باید در پنل همان سرویس بررسی شود.
- برای تغییر ایمیل امن، اگر Supabase دو OTP تولید کند، هر کد به نشانی متناظر خودش فرستاده می‌شود.

هرگز کلید API یا secret را در GitHub، کد مرورگر یا چت قرار ندهید.
