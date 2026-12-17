import { cookies } from "next/headers";
import { AppLanguage, DEFAULT_LANGUAGE, isValidLanguage, LANGUAGE_COOKIE_NAME } from "@/lib/i18n";

export async function getServerLanguage(): Promise<AppLanguage> {
  try {
    const cookieStore = await cookies();
    const val = cookieStore.get(LANGUAGE_COOKIE_NAME)?.value;
    if (isValidLanguage(val)) return val;
  } catch {
    // Ignore cookie access errors during static build
  }
  return DEFAULT_LANGUAGE;
}
