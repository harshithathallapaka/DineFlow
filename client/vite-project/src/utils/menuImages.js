const dishModules = import.meta.glob('../assets/dishes/*.jpg', { eager: true, import: 'default' })

const slugAssets = Object.fromEntries(
  Object.entries(dishModules).map(([filePath, url]) => {
    const slug = filePath.split('/').pop().replace(/\.jpg$/i, '').toLowerCase()
    return [slug, url]
  })
)

const exactNameToSlug = {
  'paneer tikka': 'paneer-tikka',
  'tandoori chicken': 'tandoori-chicken',
  'hara bhara kebab': 'hara-bhara-kebab',
  'dahi ke kebab': 'dahi-ke-kebab',
  'chicken malai tikka': 'chicken-malai-tikka',
  'amritsari fish tikka': 'amritsari-fish-tikka',
  'veg seekh kebab': 'veg-seekh-kebab',
  'tandoori prawns': 'tandoori-prawns',
  'butter chicken': 'butter-chicken',
  'paneer lababdar': 'paneer-lababdar',
  'dal makhani': 'dal-makhani',
  'shahi paneer': 'shahi-paneer',
  'rogan josh': 'rogan-josh',
  'palak paneer': 'palak-paneer',
  'chole masala': 'chole-masala',
  'chicken chettinad': 'chicken-chettinad',
  'hyderabadi chicken biryani': 'hyderabadi-chicken-biryani',
  'vegetable dum biryani': 'vegetable-dum-biryani',
  'lucknowi mutton biryani': 'lucknowi-mutton-biryani',
  'jeera rice': 'jeera-rice',
  'steamed basmati rice': 'steamed-basmati-rice',
  'garlic naan': 'garlic-naan',
  'butter naan': 'butter-naan',
  'roomali roti': 'roomali-roti',
  'laccha paratha': 'laccha-paratha',
  'masala dosa': 'masala-dosa',
  'idli sambar': 'idli-sambar',
  'medu vada': 'medu-vada',
  'mysore masala dosa': 'mysore-masala-dosa',
  'podi idli': 'podi-idli',
  'pani puri': 'pani-puri',
  'papdi chaat': 'papdi-chaat',
  'aloo tikki chaat': 'aloo-tikki-chaat',
  'dahi puri': 'dahi-puri',
  'rasoi royale veg thali': 'rasoi-royale-veg-thali',
  'non-veg royal thali': 'non-veg-royal-thali',
  'gulab jamun': 'gulab-jamun',
  'rasmalai': 'rasmalai',
  'kulfi falooda': 'kulfi-falooda',
  'gajar ka halwa': 'gajar-ka-halwa',
  'masala chai': 'masala-chai',
  'mango lassi': 'mango-lassi',
  'nimbu soda': 'nimbu-soda',
  'filter coffee': 'filter-coffee'
}

const keywordRules = [
  [/biryani/, 'hyderabadi-chicken-biryani'],
  [/dosa/, 'masala-dosa'],
  [/idli/, 'idli-sambar'],
  [/vada/, 'medu-vada'],
  [/paneer.*tikka/, 'paneer-tikka'],
  [/palak.*paneer/, 'palak-paneer'],
  [/shahi.*paneer/, 'shahi-paneer'],
  [/paneer/, 'paneer-lababdar'],
  [/butter chicken|makhani chicken/, 'butter-chicken'],
  [/dal/, 'dal-makhani'],
  [/rogan|mutton|lamb/, 'rogan-josh'],
  [/prawn|shrimp/, 'tandoori-prawns'],
  [/fish/, 'amritsari-fish-tikka'],
  [/tandoori.*chicken/, 'tandoori-chicken'],
  [/chicken/, 'chicken-chettinad'],
  [/kebab|kabab/, 'veg-seekh-kebab'],
  [/naan/, 'garlic-naan'],
  [/roti/, 'roomali-roti'],
  [/paratha/, 'laccha-paratha'],
  [/rice|pulao/, 'jeera-rice'],
  [/pani puri|golgappa/, 'pani-puri'],
  [/chaat|papdi/, 'papdi-chaat'],
  [/puri/, 'dahi-puri'],
  [/thali/, 'rasoi-royale-veg-thali'],
  [/gulab/, 'gulab-jamun'],
  [/rasmalai/, 'rasmalai'],
  [/kulfi|falooda/, 'kulfi-falooda'],
  [/halwa/, 'gajar-ka-halwa'],
  [/chai|tea/, 'masala-chai'],
  [/lassi|mango/, 'mango-lassi'],
  [/coffee/, 'filter-coffee'],
  [/soda|lime|lemon|nimbu/, 'nimbu-soda']
]

const categoryFallbacks = {
  Starters: 'paneer-tikka',
  'Main Course': 'butter-chicken',
  'Biryani & Rice': 'hyderabadi-chicken-biryani',
  Breads: 'garlic-naan',
  'South Indian': 'masala-dosa',
  'Chaat & Street': 'pani-puri',
  'Thali & Combos': 'rasoi-royale-veg-thali',
  Desserts: 'gulab-jamun',
  Beverages: 'masala-chai'
}

export const FALLBACK_DISH_IMAGE = slugAssets['rasoi-royale-veg-thali'] || Object.values(slugAssets)[0] || ''

export function toDishSlug(name = '') {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export function getDishImageByName(name = '', category = '') {
  const normalized = String(name || '').trim().toLowerCase()
  const exactSlug = exactNameToSlug[normalized] || toDishSlug(normalized)
  if (exactSlug && slugAssets[exactSlug]) return slugAssets[exactSlug]

  for (const [pattern, slug] of keywordRules) {
    if (pattern.test(normalized) && slugAssets[slug]) return slugAssets[slug]
  }

  const catName = typeof category === 'object' ? category?.name : category
  const catSlug = categoryFallbacks[catName]
  if (catSlug && slugAssets[catSlug]) return slugAssets[catSlug]

  return FALLBACK_DISH_IMAGE
}

export function getCategoryImage(categoryName = '') {
  const slug = categoryFallbacks[categoryName]
  return (slug && slugAssets[slug]) || FALLBACK_DISH_IMAGE
}

export function pickDishPhoto(item) {
  if (!item) return FALLBACK_DISH_IMAGE
  const raw = typeof item.image === 'string' ? item.image.trim() : ''
  if (raw && (/^(https?:\/\/|data:|\/)/i.test(raw) || raw.startsWith('photo-'))) return raw
  return getDishImageByName(item.name || '', item.category)
}

export function resolveMenuImageUrl(image, width = 760, item = null) {
  const raw = typeof image === 'string' ? image.trim() : ''
  if (raw) {
    if (raw.startsWith('photo-')) {
      const matchedByName = item?.name ? getDishImageByName(item.name, item.category) : ''
      if (matchedByName) return matchedByName
      return `https://images.unsplash.com/${raw}?auto=format&fit=crop&w=${width}&q=80`
    }
    if (/^(https?:\/\/|data:|\/|blob:)/i.test(raw)) return raw
    if (slugAssets[raw]) return slugAssets[raw]
  }
  return getDishImageByName(item?.name || '', item?.category)
}

export const ALL_DISH_SLUGS = Object.keys(slugAssets)
