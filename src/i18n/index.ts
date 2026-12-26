import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from './en.json';

// As chaves são os próprios textos em português: o que não tiver tradução aparece em português.
i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en: { translation: en }, pt: { translation: {} } },
    fallbackLng: 'pt',
    supportedLngs: ['pt', 'en'],
    load: 'languageOnly',
    keySeparator: false,
    nsSeparator: false,
    interpolation: { escapeValue: false },
  });

const setDocumentLanguage = () => { document.documentElement.lang = isEnglish() ? 'en' : 'pt-PT'; };

export const isEnglish = () => i18n.resolvedLanguage === 'en';
export const dateLocale = () => (isEnglish() ? 'en-GB' : 'pt-PT');
export const t = (text: string, values?: Record<string, string | number>): string => i18n.t(text, values);

setDocumentLanguage();
i18n.on('languageChanged', setDocumentLanguage);

export default i18n;
