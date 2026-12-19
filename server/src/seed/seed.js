const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('../config/db');
const User = require('../models/User');
const Category = require('../models/Category');
const MenuItem = require('../models/MenuItem');
const Table = require('../models/Table');
const InventoryItem = require('../models/InventoryItem');
const Reservation = require('../models/Reservation');

const categoryRows = [
  ['Starters', 'शुरुआत', 1], ['Main Course', 'मुख्य व्यंजन', 2], ['Biryani & Rice', 'बिरयानी और चावल', 3],
  ['Breads', 'रोटी', 4], ['South Indian', 'दक्षिण भारतीय', 5], ['Chaat & Street', 'चाट', 6],
  ['Thali & Combos', 'थाली', 7], ['Desserts', 'मिठाई', 8], ['Beverages', 'पेय', 9]
];
const dishRows = [
  ['Paneer Tikka', 'Smoky tandoor-marinated paneer with mint chutney', 320, 'Starters', 'veg', 2, 'tandoor', 18, true],
  ['Tandoori Chicken', 'Classic yogurt and spice-marinated chicken', 420, 'Starters', 'non_veg', 2, 'tandoor', 25, true],
  ['Hara Bhara Kebab', 'Spinach, peas and potato kebabs', 240, 'Starters', 'veg', 1, 'tandoor', 16],
  ['Dahi Ke Kebab', 'Silky hung-curd kebabs with herbs', 280, 'Starters', 'veg', 0, 'tandoor', 18],
  ['Chicken Malai Tikka', 'Creamy, gently spiced chicken tikka', 390, 'Starters', 'non_veg', 1, 'tandoor', 22],
  ['Amritsari Fish Tikka', 'Ajwain-marinated seasonal fish', 440, 'Starters', 'non_veg', 2, 'tandoor', 24],
  ['Veg Seekh Kebab', 'Garden vegetables and aromatic spices', 260, 'Starters', 'veg', 1, 'tandoor', 18],
  ['Tandoori Prawns', 'Chargrilled prawns with coastal masala', 540, 'Starters', 'non_veg', 2, 'tandoor', 22],
  ['Butter Chicken', 'Tandoor chicken in a rich tomato-butter gravy', 460, 'Main Course', 'non_veg', 1, 'curry', 25, true],
  ['Paneer Lababdar', 'Paneer in a slow-cooked tomato-cashew sauce', 360, 'Main Course', 'veg', 1, 'curry', 22],
  ['Dal Makhani', 'Black lentils simmered overnight with cream', 310, 'Main Course', 'veg', 0, 'curry', 20, true],
  ['Shahi Paneer', 'Paneer in a delicate saffron and cashew gravy', 370, 'Main Course', 'veg', 0, 'curry', 22],
  ['Rogan Josh', 'Kashmiri lamb curry with whole spices', 590, 'Main Course', 'non_veg', 2, 'curry', 35],
  ['Palak Paneer', 'Paneer with fresh spinach and warming spices', 340, 'Main Course', 'veg', 1, 'curry', 20],
  ['Chole Masala', 'Punjabi chickpeas with bhature-style masala', 280, 'Main Course', 'veg', 2, 'curry', 20],
  ['Chicken Chettinad', 'South Indian pepper and coconut chicken curry', 480, 'Main Course', 'non_veg', 3, 'curry', 30],
  ['Hyderabadi Chicken Biryani', 'Dum-cooked basmati with chicken and saffron', 430, 'Biryani & Rice', 'non_veg', 2, 'biryani_rice', 28, true],
  ['Vegetable Dum Biryani', 'Layered basmati, vegetables, mint and saffron', 340, 'Biryani & Rice', 'veg', 1, 'biryani_rice', 25],
  ['Lucknowi Mutton Biryani', 'Fragrant yakhni dum biryani with tender lamb', 590, 'Biryani & Rice', 'non_veg', 1, 'biryani_rice', 35],
  ['Jeera Rice', 'Basmati rice tempered with cumin and ghee', 190, 'Biryani & Rice', 'veg', 0, 'biryani_rice', 15],
  ['Steamed Basmati Rice', 'Long-grain aged basmati rice', 160, 'Biryani & Rice', 'veg', 0, 'biryani_rice', 15],
  ['Garlic Naan', 'Tandoor-baked naan with garlic and butter', 110, 'Breads', 'veg', 0, 'bread', 8],
  ['Butter Naan', 'Soft, tandoor-baked refined flour bread', 90, 'Breads', 'veg', 0, 'bread', 8],
  ['Roomali Roti', 'Hand-stretched, paper-thin bread', 80, 'Breads', 'veg', 0, 'bread', 7],
  ['Laccha Paratha', 'Flaky layered whole-wheat flatbread', 100, 'Breads', 'veg', 0, 'bread', 10],
  ['Masala Dosa', 'Crisp rice crepe with spiced potato', 240, 'South Indian', 'veg', 1, 'bread', 18, true],
  ['Idli Sambar', 'Steamed rice cakes with lentil stew', 180, 'South Indian', 'veg', 1, 'curry', 15],
  ['Medu Vada', 'Crisp lentil doughnuts with coconut chutney', 170, 'South Indian', 'veg', 1, 'bread', 15],
  ['Mysore Masala Dosa', 'Spiced red chutney, potato and crisp dosa', 280, 'South Indian', 'veg', 2, 'bread', 20],
  ['Podi Idli', 'Mini idli tossed in house podi and ghee', 190, 'South Indian', 'veg', 1, 'curry', 14],
  ['Pani Puri', 'Crisp puri, tangy water and spiced potato', 160, 'Chaat & Street', 'veg', 2, 'chaat', 12],
  ['Papdi Chaat', 'Crisp papdi, yogurt, chutneys and sev', 190, 'Chaat & Street', 'veg', 1, 'chaat', 12],
  ['Aloo Tikki Chaat', 'Golden potato patties with chutneys', 180, 'Chaat & Street', 'veg', 2, 'chaat', 14],
  ['Dahi Puri', 'Delicate puris filled with yogurt and chutneys', 180, 'Chaat & Street', 'veg', 1, 'chaat', 12],
  ['Rasoi Royale Veg Thali', 'Seasonal curries, dal, rice, breads and dessert', 520, 'Thali & Combos', 'veg', 1, 'curry', 25, true],
  ['Non-Veg Royal Thali', 'Chicken curry, kebab, dal, rice and bread', 690, 'Thali & Combos', 'non_veg', 2, 'curry', 30],
  ['Gulab Jamun', 'Warm khoya dumplings in rose-cardamom syrup', 150, 'Desserts', 'veg', 0, 'dessert', 10, true],
  ['Rasmalai', 'Soft chenna patties in saffron milk', 180, 'Desserts', 'veg', 0, 'dessert', 10],
  ['Kulfi Falooda', 'Malai kulfi, rose falooda and basil seeds', 210, 'Desserts', 'veg', 0, 'dessert', 12],
  ['Gajar Ka Halwa', 'Slow-cooked carrot pudding with nuts', 190, 'Desserts', 'veg', 0, 'dessert', 15],
  ['Masala Chai', 'Freshly brewed Indian tea with spices', 100, 'Beverages', 'veg', 0, 'beverage', 8],
  ['Mango Lassi', 'Chilled yogurt and seasonal mango', 160, 'Beverages', 'veg', 0, 'beverage', 6],
  ['Nimbu Soda', 'Fresh lime, soda and a hint of roasted cumin', 120, 'Beverages', 'jain', 0, 'beverage', 5],
  ['Filter Coffee', 'South Indian filter coffee with chicory', 110, 'Beverages', 'veg', 0, 'beverage', 8]
];
const inventoryRows = [
  ['Basmati Rice', 'kg', 32, 8, 145], ['Paneer', 'kg', 9, 3, 380], ['Ghee', 'L', 12, 3, 620],
  ['Atta', 'kg', 26, 8, 48], ['Chicken', 'kg', 15, 5, 245], ['Tomatoes', 'kg', 18, 5, 42],
  ['Onions', 'kg', 25, 8, 38], ['Cream', 'L', 8, 2, 240], ['Lentils', 'kg', 18, 5, 130],
  ['Fresh Coriander', 'kg', 2, 1, 180], ['Cooking Oil', 'L', 20, 6, 155], ['Saffron', 'g', 80, 20, 28]
];

async function seed() {
  const connected = await connectDB();
  if (!connected) throw new Error('Cannot seed without a MongoDB connection.');
  const passwordHash = await bcrypt.hash('Password@123', 12);
  const staffRows = [
    { name: 'Rasoi Administrator', email: 'admin@rasoi.com', role: 'admin' },
    { name: 'Rasoi Waiter', email: 'waiter@rasoi.com', role: 'waiter' },
    { name: 'Rasoi Kitchen', email: 'kitchen@rasoi.com', role: 'kitchen' }
  ];
  await User.bulkWrite(staffRows.map((user) => ({
    updateOne: {
      filter: { email: user.email },
      update: { $set: { ...user, passwordHash, isActive: true } },
      upsert: true
    }
  })));
  await Category.bulkWrite(categoryRows.map(([name, nameHindi, sortOrder]) => ({
    updateOne: {
      filter: { name },
      update: { $set: { name, nameHindi, sortOrder, isActive: true } },
      upsert: true
    }
  })));
  const categories = await Category.find({ name: { $in: categoryRows.map(([name]) => name) } });
  const categoryIds = new Map(categories.map((entry) => [entry.name, entry._id]));
  await MenuItem.bulkWrite(dishRows.map(([name, description, price, category, foodType, spiceLevel, station, prepTimeMin, isBestseller]) => ({
    updateOne: {
      filter: { name },
      update: {
        $set: {
          name, description, price, category: categoryIds.get(category), foodType, spiceLevel, station, prepTimeMin,
          isBestseller: Boolean(isBestseller),
          tags: [...(isBestseller ? ["Chef's Special", 'Bestseller'] : []), ...(station === 'tandoor' ? ['Tandoor Fresh'] : [])],
          image: '', isAvailable: true
        }
      },
      upsert: true
    }
  })));
  const zones = ['Main Hall', 'Garden', 'Family Booth'];
  const tableRows = Array.from({ length: 12 }, (_, index) => {
    const number = `T${String(index + 1).padStart(2, '0')}`;
    const zone = index < 6 ? zones[0] : index < 9 ? zones[1] : zones[2];
    return { number, name: `${zone} ${index + 1}`, zone, capacity: [2, 4, 6, 8][index % 4], status: 'available' };
  });
  await Table.bulkWrite(tableRows.map((table) => ({
    updateOne: {
      filter: { number: table.number },
      update: { $set: table },
      upsert: true
    }
  })));
  const tables = await Table.find({ number: { $in: tableRows.map((table) => table.number) } });
  const sampleDate = new Date();
  sampleDate.setUTCDate(sampleDate.getUTCDate() + 1);
  sampleDate.setUTCHours(0, 0, 0, 0);
  const slots = ['19:00', '19:30', '20:00', '20:30', '21:00', '21:30', '22:00', '22:30', '23:00', '23:30'];
  const existingReservations = await Reservation.find({ date: sampleDate, status: 'confirmed' }).select('code table slot').lean();
  const toMinutes = (time) => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };
  let sampleBooking;
  for (const slot of slots) {
    for (const table of tables) {
      const conflict = existingReservations.some((reservation) => (
        reservation.code !== 'RR-SEED01' &&
        String(reservation.table) === String(table._id) &&
        Math.abs(toMinutes(reservation.slot) - toMinutes(slot)) < 90
      ));
      if (!conflict) {
        sampleBooking = { slot, table: table._id };
        break;
      }
    }
    if (sampleBooking) break;
  }
  if (!sampleBooking) throw new Error('No table slot is available tomorrow for the sample reservation.');
  const sampleReservation = await Reservation.findOneAndUpdate(
    { code: 'RR-SEED01' },
    {
      code: 'RR-SEED01', name: 'Sample Guest', phone: '+15555550100', email: 'guest@example.com',
      date: sampleDate, slot: sampleBooking.slot, partySize: 2, table: sampleBooking.table, status: 'confirmed'
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  await Table.updateOne({ _id: sampleBooking.table }, { $set: { status: 'reserved' } });
  await InventoryItem.bulkWrite(inventoryRows.map(([name, unit, stock, reorderLevel, costPerUnit]) => ({
    updateOne: {
      filter: { name },
      update: { $set: { name, unit, stock, reorderLevel, costPerUnit } },
      upsert: true
    }
  })));
  console.log(`Seeded ${staffRows.length} users, ${categoryRows.length} categories, ${dishRows.length} dishes, ${tableRows.length} available tables, ${inventoryRows.length} inventory items, and reservation ${sampleReservation.code}.`);
  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error('Seed failed:', error);
  await mongoose.disconnect();
  process.exitCode = 1;
});
