import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

// English only for now. Strings are written inline as defaults:
//   t('report.what', 'What did you see?')
// so adding Urdu or any other language later means adding a resource file
// here with the same keys; no component changes.
i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  resources: { en: { translation: {} } },
  interpolation: { escapeValue: false },
  returnEmptyString: false,
})

export default i18n
