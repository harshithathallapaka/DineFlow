import { create } from 'zustand'

export const useLanguageStore = create((set) => ({
  language: localStorage.getItem('dineflow_language') || 'en',
  toggleLanguage: () => set((state) => {
    const language = state.language === 'en' ? 'hi' : 'en'
    localStorage.setItem('dineflow_language', language)
    return { language }
  })
}))
