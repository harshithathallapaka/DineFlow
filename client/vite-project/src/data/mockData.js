import { getDishImageByName } from '../utils/menuImages'

const dishes = [
  ['Paneer Tikka', 'Chargrilled paneer, kasuri methi and mint chutney', 320, 'Starters', 'veg', 2, 'tandoor', 18, true],
  ['Tandoori Chicken', 'Clay-oven chicken with ginger and kashmiri chilli', 420, 'Starters', 'non_veg', 2, 'tandoor', 25],
  ['Hara Bhara Kebab', 'Spinach, green peas and potato with house chutney', 240, 'Starters', 'veg', 1, 'tandoor', 16],
  ['Dahi Ke Kebab', 'Soft hung-curd kebabs with herbs and gentle spices', 280, 'Starters', 'veg', 0, 'tandoor', 18],
  ['Chicken Malai Tikka', 'Creamy chicken tikka, charred in the tandoor', 390, 'Starters', 'non_veg', 1, 'tandoor', 22],
  ['Amritsari Fish Tikka', 'Ajwain-marinated fish with lemon and chaat masala', 440, 'Starters', 'non_veg', 2, 'tandoor', 24],
  ['Veg Seekh Kebab', 'Garden vegetables and aromatic whole spices', 260, 'Starters', 'veg', 1, 'tandoor', 18],
  ['Tandoori Prawns', 'Coastal masala prawns from our clay oven', 540, 'Starters', 'non_veg', 2, 'tandoor', 22],
  ['Butter Chicken', 'Tandoor chicken in a rich tomato and butter gravy', 460, 'Main Course', 'non_veg', 1, 'curry', 25, true],
  ['Paneer Lababdar', 'Paneer in slow-cooked tomato and cashew sauce', 360, 'Main Course', 'veg', 1, 'curry', 22],
  ['Dal Makhani', 'Black lentils simmered overnight with cream', 310, 'Main Course', 'veg', 0, 'curry', 20, true],
  ['Shahi Paneer', 'Saffron paneer in a delicately spiced cashew gravy', 370, 'Main Course', 'veg', 0, 'curry', 22],
  ['Rogan Josh', 'Kashmiri lamb curry with fragrant whole spices', 590, 'Main Course', 'non_veg', 2, 'curry', 35],
  ['Palak Paneer', 'Fresh spinach, soft paneer and toasted cumin', 340, 'Main Course', 'veg', 1, 'curry', 20],
  ['Chole Masala', 'Punjabi chickpeas with slow-roasted masala', 280, 'Main Course', 'veg', 2, 'curry', 20],
  ['Chicken Chettinad', 'Peppery South Indian chicken with toasted coconut', 480, 'Main Course', 'non_veg', 3, 'curry', 30],
  ['Hyderabadi Chicken Biryani', 'Dum-cooked basmati, chicken, mint and saffron', 430, 'Biryani & Rice', 'non_veg', 2, 'biryani_rice', 28, true],
  ['Vegetable Dum Biryani', 'Layered basmati, seasonal vegetables and saffron', 340, 'Biryani & Rice', 'veg', 1, 'biryani_rice', 25],
  ['Lucknowi Mutton Biryani', 'Yakhni dum biryani with tender lamb', 590, 'Biryani & Rice', 'non_veg', 1, 'biryani_rice', 35],
  ['Jeera Rice', 'Aged basmati tempered with cumin and ghee', 190, 'Biryani & Rice', 'veg', 0, 'biryani_rice', 15],
  ['Steamed Basmati Rice', 'Long-grain aged basmati, steamed to order', 160, 'Biryani & Rice', 'veg', 0, 'biryani_rice', 15],
  ['Garlic Naan', 'Tandoor-baked naan with garlic and cultured butter', 110, 'Breads', 'veg', 0, 'bread', 8],
  ['Butter Naan', 'Soft, tandoor-baked naan brushed with butter', 90, 'Breads', 'veg', 0, 'bread', 8],
  ['Roomali Roti', 'Hand-stretched, paper-thin bread', 80, 'Breads', 'veg', 0, 'bread', 7],
  ['Laccha Paratha', 'Flaky layered whole-wheat flatbread', 100, 'Breads', 'veg', 0, 'bread', 10],
  ['Masala Dosa', 'Crisp rice crepe with spiced potato and sambar', 240, 'South Indian', 'veg', 1, 'bread', 18, true],
  ['Idli Sambar', 'Steamed rice cakes with lentil stew and chutney', 180, 'South Indian', 'veg', 1, 'curry', 15],
  ['Medu Vada', 'Crisp lentil doughnuts with coconut chutney', 170, 'South Indian', 'veg', 1, 'bread', 15],
  ['Mysore Masala Dosa', 'Red chutney, spiced potato and crisp dosa', 280, 'South Indian', 'veg', 2, 'bread', 20],
  ['Podi Idli', 'Mini idli tossed in house podi and ghee', 190, 'South Indian', 'veg', 1, 'curry', 14],
  ['Pani Puri', 'Crisp puri, tangy water and spiced potato', 160, 'Chaat & Street', 'veg', 2, 'chaat', 12],
  ['Papdi Chaat', 'Crisp papdi, cool yogurt, chutneys and sev', 190, 'Chaat & Street', 'veg', 1, 'chaat', 12],
  ['Aloo Tikki Chaat', 'Golden potato patties with chutneys and yogurt', 180, 'Chaat & Street', 'veg', 2, 'chaat', 14],
  ['Dahi Puri', 'Delicate puris filled with yogurt and sweet chutney', 180, 'Chaat & Street', 'veg', 1, 'chaat', 12],
  ['Rasoi Royale Veg Thali', 'Seasonal curries, dal, rice, breads and dessert', 520, 'Thali & Combos', 'veg', 1, 'curry', 25, true],
  ['Non-Veg Royal Thali', 'Chicken curry, kebab, dal, rice and bread', 690, 'Thali & Combos', 'non_veg', 2, 'curry', 30],
  ['Gulab Jamun', 'Warm khoya dumplings in rose-cardamom syrup', 150, 'Desserts', 'veg', 0, 'dessert', 10, true],
  ['Rasmalai', 'Soft chenna patties in saffron-infused milk', 180, 'Desserts', 'veg', 0, 'dessert', 10],
  ['Kulfi Falooda', 'Malai kulfi, rose falooda and sweet basil seeds', 210, 'Desserts', 'veg', 0, 'dessert', 12],
  ['Gajar Ka Halwa', 'Slow-cooked carrot pudding with toasted nuts', 190, 'Desserts', 'veg', 0, 'dessert', 15],
  ['Masala Chai', 'Freshly brewed Indian tea with warming spices', 100, 'Beverages', 'veg', 0, 'beverage', 8],
  ['Mango Lassi', 'Chilled yogurt and seasonal Alphonso mango', 160, 'Beverages', 'veg', 0, 'beverage', 6],
  ['Nimbu Soda', 'Fresh lime, soda and roasted cumin', 120, 'Beverages', 'jain', 0, 'beverage', 5],
  ['Filter Coffee', 'South Indian filter coffee with chicory', 110, 'Beverages', 'veg', 0, 'beverage', 8]
]

export const categories = ['Starters', 'Main Course', 'Biryani & Rice', 'Breads', 'South Indian', 'Chaat & Street', 'Thali & Combos', 'Desserts', 'Beverages']
export const menuItems = dishes.map(([name, description, price, category, foodType, spice, station, prep, bestseller], index) => ({
  id: index + 1,
  name,
  description,
  price,
  category,
  foodType,
  veg: foodType === 'veg' || foodType === 'jain',
  spice,
  spiceLevel: spice,
  station,
  tags: [...(bestseller ? ["Chef's Special", 'Bestseller'] : []), ...(station === 'tandoor' ? ['Tandoor Fresh'] : [])],
  image: getDishImageByName(name, category),
  popular: bestseller ? 98 : 80 - (index % 25),
  prep,
  available: true,
  isBestseller: Boolean(bestseller)
}))

export const initialTables = Array.from({ length: 12 }, (_, index) => ({
  id: index + 1,
  name: `T${String(index + 1).padStart(2, '0')}`,
  seats: [2, 4, 4, 6][index % 4],
  capacity: [2, 4, 4, 6][index % 4],
  status: ['Occupied', 'Reserved', 'Available', 'Available', 'Needs bill', 'Available', 'Occupied', 'Available', 'Reserved', 'Available', 'Available', 'Occupied'][index],
  zone: index < 6 ? 'Main Hall' : index < 9 ? 'Garden' : 'Family Booth'
}))

export const initialOrders = [
  { id: 'K-1042', table: 'T06', guest: 'The Sharma family', time: '7:42 PM', status: 'Preparing', items: [{ name: 'Butter Chicken', qty: 2, note: 'One sauce on side', station: 'curry' }, { name: 'Garlic Naan', qty: 3 }], elapsed: '08:24' },
  { id: 'K-1041', table: 'T02', guest: 'Walk-in', time: '7:38 PM', status: 'Pending', items: [{ name: 'Paneer Tikka', qty: 1 }, { name: 'Hyderabadi Chicken Biryani', qty: 2, note: 'Less spicy', station: 'biryani_rice' }], elapsed: '04:10' },
  { id: 'K-1040', table: 'T05', guest: 'A. Patel', time: '7:31 PM', status: 'Ready', items: [{ name: 'Rogan Josh', qty: 2 }, { name: 'Gulab Jamun', qty: 2 }], elapsed: '11:06' }
]

export const reservations = [
  { id: 'RR-9A2B1C', guest: 'Aarav Sharma', initials: 'AS', time: '19:00', party: 2, table: 'T01', status: 'Confirmed', phone: '+91 98765 43210' },
  { id: 'RR-3F8C2D', guest: 'Meera Iyer', initials: 'MI', time: '19:30', party: 4, table: 'T03', status: 'Confirmed', phone: '+91 98210 12345' },
  { id: 'RR-7D4A91', guest: 'Kabir Khan', initials: 'KK', time: '20:00', party: 6, table: 'T06', status: 'Confirmed', phone: '+91 99876 54321' },
  { id: 'RR-5B0E3A', guest: 'Ananya Patel', initials: 'AP', time: '20:30', party: 2, table: 'T07', status: 'Confirmed', phone: '+91 98111 22233' }
]

export const salesData = [
  { day: 'Mon', sales: 36800, orders: 62 }, { day: 'Tue', sales: 42900, orders: 71 },
  { day: 'Wed', sales: 39400, orders: 66 }, { day: 'Thu', sales: 52100, orders: 84 },
  { day: 'Fri', sales: 64800, orders: 102 }, { day: 'Sat', sales: 72100, orders: 119 },
  { day: 'Sun', sales: 58400, orders: 97 }
]

export const inventory = [
  { name: 'Basmati Rice', stock: 32, unit: 'kg', max: 45, threshold: 8 },
  { name: 'Paneer', stock: 2.4, unit: 'kg', max: 10, threshold: 3 },
  { name: 'Ghee', stock: 12, unit: 'L', max: 20, threshold: 3 },
  { name: 'Atta', stock: 26, unit: 'kg', max: 40, threshold: 8 },
  { name: 'Chicken', stock: 4.2, unit: 'kg', max: 20, threshold: 5 },
  { name: 'Tomatoes', stock: 18, unit: 'kg', max: 30, threshold: 5 }
]
