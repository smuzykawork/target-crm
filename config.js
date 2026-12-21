// Налаштування підключення до Supabase.
// Візьми їх у Supabase: Project Settings → API → Project URL і anon public key.
// Anon key можна тримати у відкритому коді: доступ до даних закритий логіном (RLS).
// Якщо залишити порожнім, CRM працюватиме тільки в цьому браузері.
window.CRM_CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: ''
};
