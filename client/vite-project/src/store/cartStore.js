import { create } from 'zustand'

export const useCartStore = create((set) => ({
  cart: [],
  add: (item) => set((state) => {
    const existing = state.cart.find((entry) => entry.id === item.id)
    return { cart: existing
      ? state.cart.map((entry) => entry.id === item.id ? { ...entry, qty: entry.qty + 1 } : entry)
      : [...state.cart, { ...item, qty: 1 }] }
  }),
  setQuantity: (id, qty) => set((state) => ({
    cart: qty < 1 ? state.cart.filter((entry) => entry.id !== id) : state.cart.map((entry) => entry.id === id ? { ...entry, qty } : entry)
  })),
  setItemNote: (id, note) => set((state) => ({
    cart: state.cart.map((entry) => entry.id === id ? { ...entry, note } : entry)
  })),
  clear: () => set({ cart: [] })
}))
