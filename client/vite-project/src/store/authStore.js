import { create } from 'zustand'
import { readStoredUser } from '../utils/authSession'

export const useAuthStore = create((set) => ({
  user: readStoredUser(),
  isLoading: true,
  finishHydration: () => set({ isLoading: false }),
  setUser: (user) => set({ user, isLoading: false }),
  clearUser: () => set({ user: null, isLoading: false })
}))
