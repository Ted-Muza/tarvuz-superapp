import { createContext, ReactNode, useContext, useState } from 'react';

type Lang = 'ru' | 'uz';
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'ru', setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(() => (localStorage.getItem('tarvuz.admin.lang') === 'uz' ? 'uz' : 'ru'));
  const setLang = (l: Lang) => {
    localStorage.setItem('tarvuz.admin.lang', l);
    set(l);
  };
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

/** t('по-русски', 'o‘zbekcha') */
export function useT() {
  const { lang } = useContext(Ctx);
  return (ru: string, uz: string) => (lang === 'uz' ? uz : ru);
}
export const useLang = () => useContext(Ctx);
