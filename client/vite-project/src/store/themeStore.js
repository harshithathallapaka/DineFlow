import { create } from 'zustand'

export const useThemeStore = create((set) => ({
  theme: localStorage.getItem('dineflow_theme') || 'light',
  setTheme: (theme) => {
    localStorage.setItem('dineflow_theme', theme)
    set({ theme })
  }
}))
