import { Meal } from '../types';

const recipeImageUrl = (filename: string): string =>
  new URL(`../assets/images/${filename}`, import.meta.url).href;

export const STANDARD_RECIPES: Meal[] = [
  {
    id: 'rec-honey-bean-hugs',
    title: 'Happy Honey Bean Hugs',
    description: 'Velvety peeled honey bean puree rich in plant protein, iron, and gentle fiber for growing babies.',
    time: '40m',
    type: 'lunch',
    image: recipeImageUrl('honey_beans_art_1787687872754.jpg'),
    stage: 'Purees',
    category: 'Purees',
    costPerServe: '₦180',
    nutrients: [
      { label: 'Protein', value: 'High', icon: '🌱' },
      { label: 'Iron', value: 'Good', icon: '🩸' }
    ],
    ingredients: [
      { name: 'Peeled honey beans', amount: '1/2 cup' },
      { name: 'Red palm oil', amount: '1 tsp' },
      { name: 'Small red onion', amount: '1 tbsp minced' }
    ],
    steps: [
      'Soak the honey beans briefly and rub gently to remove all outer skins.',
      'Simmer peeled beans with onion in clean water until completely tender.',
      'Blend with warm cooking water and swirl in red palm oil until silky smooth.'
    ]
  },
  {
    id: 'rec-crayfish-moi-moi',
    title: "Little Sailor's Crayfish Moi Moi",
    description: 'Soft steamed bean pudding enriched with finely ground crayfish for DHA, iron, and easy finger feeding.',
    time: '45m',
    type: 'lunch',
    image: recipeImageUrl('moimoi_pudding_art_1787687412932.jpg'),
    stage: 'Finger Foods',
    category: 'Finger Foods',
    costPerServe: '₦280',
    nutrients: [
      { label: 'Protein', value: 'High', icon: '🐟' },
      { label: 'Omega-3', value: 'Good', icon: '🧠' }
    ],
    ingredients: [
      { name: 'Peeled brown beans', amount: '1 cup' },
      { name: 'Ground crayfish', amount: '1 tbsp' },
      { name: 'Red bell pepper', amount: '1/4 cup' },
      { name: 'Red palm oil', amount: '1 tbsp' }
    ],
    steps: [
      'Blend soaked peeled beans, bell pepper, and crayfish with warm water until airy and smooth.',
      'Fold in red palm oil gently without adding salt.',
      'Pour into small heat-safe ramekins and steam covered for 35–40 minutes until softly set.'
    ]
  },
  {
    id: 'rec-golden-plantain-sticks',
    title: 'Golden Plantain Peek-a-Boo Sticks',
    description: 'Softly steamed ripe plantain batons sized for confident little palmar grasps and self-feeding.',
    time: '15m',
    type: 'snack',
    image: recipeImageUrl('plantain_sticks_art_1787687885049.jpg'),
    stage: 'Finger Foods',
    category: 'Finger Foods',
    costPerServe: '₦100',
    nutrients: [
      { label: 'Potassium', value: 'High', icon: '🍌' },
      { label: 'Energy', value: 'Good', icon: '⚡' }
    ],
    ingredients: [
      { name: 'Ripe yellow plantain', amount: '1 medium' },
      { name: 'Ground cinnamon', amount: '1 tiny pinch' }
    ],
    steps: [
      'Peel the ripe plantain and slice lengthwise into thick finger-sized sticks.',
      'Steam over simmering water for 10–12 minutes until tender enough to squish between two fingers.',
      'Cool until warm and dust lightly with cinnamon if desired before serving.'
    ]
  },
  {
    id: 'rec-yam-ugu-eggy-tots',
    title: 'Tiny Yam & Ugu Eggy Tots',
    description: 'Tender baked yam sticks paired with iron-rich fluted pumpkin leaf and egg bites for developing pincer grasp.',
    time: '30m',
    type: 'lunch',
    image: recipeImageUrl('yam_ugu_tots_art_1787687896946.jpg'),
    stage: 'Finger Foods',
    category: 'Finger Foods',
    costPerServe: '₦250',
    nutrients: [
      { label: 'Iron', value: 'High', icon: '🌿' },
      { label: 'Protein', value: 'Good', icon: '🥚' }
    ],
    ingredients: [
      { name: 'Boiled white yam', amount: '1 cup mashed' },
      { name: 'Ugu leaves (chopped)', amount: '1/4 cup' },
      { name: 'Egg', amount: '1 beaten' },
      { name: 'Red palm oil', amount: '1 tsp' }
    ],
    steps: [
      'Mix warm mashed yam, finely chopped steamed ugu leaves, egg, and oil.',
      'Shape into small bite-sized tots and soft sticks on a lined tray.',
      'Bake at 180°C (350°F) for 15–18 minutes until lightly golden and soft inside.'
    ]
  },
  {
    id: 'rec-yam-ugu-clouds',
    title: 'Creamy Yam & Ugu Clouds',
    description: 'Fluffy whipped yam puree swirled with tender iron-packed ugu greens and warm golden palm oil.',
    time: '25m',
    type: 'dinner',
    image: recipeImageUrl('yam_ugu_clouds_art_1787687911057.jpg'),
    stage: 'Purees',
    category: 'Purees',
    costPerServe: '₦150',
    nutrients: [
      { label: 'Iron', value: 'High', icon: '🌿' },
      { label: 'Vit A', value: 'Good', icon: '✨' }
    ],
    ingredients: [
      { name: 'White yam cubes', amount: '1 cup' },
      { name: 'Fresh ugu leaves', amount: '1/2 cup' },
      { name: 'Red palm oil', amount: '1 tsp' }
    ],
    steps: [
      'Boil yam cubes until fork-tender, reserving a few spoonfuls of cooking water.',
      'Wilt washed ugu leaves briefly and blend smoothly with a splash of warm water.',
      'Whip the yam into a light puree and swirl with the green puree and palm oil.'
    ]
  },
  {
    id: 'rec-plantain-fish-mash',
    title: 'Sunny Plantain & Flaked Fish Mash',
    description: 'Comforting mashed yellow plantain paired with carefully deboned white fish flakes for brain-building nutrients.',
    time: '25m',
    type: 'dinner',
    image: recipeImageUrl('plantain_fish_art_1787687922824.jpg'),
    stage: 'Solids',
    category: 'Solids',
    costPerServe: '₦350',
    nutrients: [
      { label: 'Omega-3', value: 'High', icon: '🐟' },
      { label: 'Potassium', value: 'Good', icon: '🍌' }
    ],
    ingredients: [
      { name: 'Ripe plantain', amount: '1 medium' },
      { name: 'Boneless white fish fillet', amount: '60g' },
      { name: 'Olive oil', amount: '1 tsp' }
    ],
    steps: [
      'Steam plantain slices and fish fillet until soft and cooked through.',
      'Check the fish thoroughly between your fingers to remove every tiny bone.',
      'Mash plantain with oil and serve alongside finely flaked tender fish.'
    ]
  },
  {
    id: 'rec-sweetpotato-corn-velvet',
    title: 'Golden Yammy Sweet Potato & Sweet Corn Velvet',
    description: 'Naturally sweet and rich in fiber and vitamins.',
    time: '25m',
    type: 'lunch',
    image: recipeImageUrl('sweetpotato_corn_art_1787687933607.jpg'),
    stage: 'Purees',
    category: 'Purees',
    costPerServe: '₦180',
    nutrients: [
      { label: 'Vit A', value: 'High', icon: '🍠' },
      { label: 'Fiber', value: 'Good', icon: '🌽' }
    ],
    ingredients: [
      { name: 'Sweet potato', amount: '1/2 cup' },
      { name: 'Fresh sweet corn kernels', amount: '1/4 cup' },
      { name: 'Red palm oil', amount: '1 tsp' }
    ],
    steps: [
      'Boil the sweet potato and corn together until very soft.',
      'Blend the mixture thoroughly, then pass it through a fine sieve to remove any residual tough corn skins.',
      'Stir in the palm oil while warm.'
    ]
  },
  {
    id: 'rec-plantain-carrot-smile',
    title: 'Sunny Plantain & Carrot Smile Mash',
    description: 'Cheerful orange carrot puree paired with soft diced ripe plantain for vitamin A and natural energy.',
    time: '20m',
    type: 'breakfast',
    image: recipeImageUrl('plantain_carrot_art_1787687383642.jpg'),
    stage: 'Purees',
    category: 'Purees',
    costPerServe: '₦150',
    nutrients: [
      { label: 'Vit A', value: 'High', icon: '🥕' },
      { label: 'Potassium', value: 'Good', icon: '🍌' }
    ],
    ingredients: [
      { name: 'Carrots (peeled)', amount: '1 medium' },
      { name: 'Ripe yellow plantain', amount: '1/2' },
      { name: 'Warm water or milk', amount: '2 tbsp' }
    ],
    steps: [
      'Steam sliced carrots and ripe plantain until very soft.',
      'Puree the carrots until silky smooth with warm water or milk.',
      'Mash or finely dice the soft plantain to suit your baby’s chewing stage.'
    ]
  },
  {
    id: 'rec-tombrown-cereal',
    title: 'Sunshine Tom Brown Cereal',
    description: 'Nourishing roasted grain and soybean porridge rich in iron and plant protein with zero refrigeration needed.',
    time: '15m',
    type: 'breakfast',
    image: recipeImageUrl('tombrown_cereal_art_1787687398628.jpg'),
    stage: 'Purees',
    category: 'Cereals',
    costPerServe: '₦200',
    nutrients: [
      { label: 'Protein', value: 'High', icon: '🌾' },
      { label: 'Iron', value: 'Good', icon: '🩸' }
    ],
    ingredients: [
      { name: 'Tom Brown flour blend', amount: '2 tbsp' },
      { name: 'Clean water', amount: '1 cup' },
      { name: 'Breastmilk or formula', amount: '2 tbsp' }
    ],
    steps: [
      'Whisk Tom Brown flour into 3 tbsp cool water to form a smooth lump-free paste.',
      'Bring the remaining water to a gentle boil and stir in the paste continuously.',
      'Simmer for 4–5 minutes until glossy, cool slightly, and swirl in warm milk.'
    ]
  },
  {
    id: 'rec-avocado-banana-swirl',
    title: 'Starry Avocado & Banana Swirl',
    description: 'No-cook creamy green avocado and sweet ripe banana mash packed with brain-supporting healthy fats.',
    time: '5m',
    type: 'breakfast',
    image: recipeImageUrl('avocado_banana_art_1787687426463.jpg'),
    stage: 'Purees',
    category: 'Purees',
    costPerServe: '₦250',
    nutrients: [
      { label: 'Healthy Fats', value: 'High', icon: '🥑' },
      { label: 'Potassium', value: 'Good', icon: '🍌' }
    ],
    ingredients: [
      { name: 'Ripe avocado', amount: '1/2' },
      { name: 'Ripe banana', amount: '1/2' },
      { name: 'Breastmilk or formula', amount: '1–2 tbsp' }
    ],
    steps: [
      'Scoop soft avocado flesh and ripe banana into a clean bowl.',
      'Mash smoothly with a fork until velvety.',
      'Thin with a splash of milk if needed and serve immediately.'
    ]
  },
  {
    id: 'rec-oatmeal-berry-swirl',
    title: 'Cozy Heart Oatmeal & Berry Swirl',
    description: 'Warm soluble-fiber baby oats swirled with mashed blueberry compote for gentle digestion.',
    time: '10m',
    type: 'breakfast',
    image: recipeImageUrl('oatmeal_berry_art_1787687441091.jpg'),
    stage: 'Purees',
    category: 'Purees',
    costPerServe: '₦300',
    nutrients: [
      { label: 'Fiber', value: 'High', icon: '🥣' },
      { label: 'Antioxidants', value: 'Good', icon: '🫐' }
    ],
    ingredients: [
      { name: 'Rolled oats', amount: '3 tbsp' },
      { name: 'Blueberries', amount: '1/4 cup' },
      { name: 'Milk or water', amount: '1/2 cup' }
    ],
    steps: [
      'Simmer rolled oats in milk or water for 5–6 minutes until soft and creamy.',
      'Warm blueberries with 1 tsp water and mash thoroughly until no whole berries remain.',
      'Swirl the warm berry puree into the oatmeal and let cool before serving.'
    ]
  },
  {
    id: 'rec-apple-pear-compote',
    title: 'Warm Spiced Apple & Pear Compote',
    description: 'Gently stewed orchard fruit puree naturally sweetened with pear and soothing soluble fiber.',
    time: '15m',
    type: 'snack',
    image: recipeImageUrl('apple_pear_art_1787687947924.jpg'),
    stage: 'Purees',
    category: 'Snacks',
    costPerServe: '₦300',
    nutrients: [
      { label: 'Vit C', value: 'High', icon: '🍎' },
      { label: 'Fiber', value: 'Good', icon: '🍐' }
    ],
    ingredients: [
      { name: 'Sweet apple (peeled)', amount: '1/2' },
      { name: 'Ripe pear (peeled)', amount: '1/2' },
      { name: 'Water', amount: '2 tbsp' }
    ],
    steps: [
      'Core, peel, and dice the apple and pear into small even pieces.',
      'Simmer gently with water covered for 10 minutes until completely soft.',
      'Mash smoothly for early eaters or leave soft finely chopped textures for older babies.'
    ]
  },
  {
    id: 'rec-salmon-sweetpotato-bites',
    title: 'Little Bear Salmon & Sweet Potato Bites',
    description: 'Oven-soft oat-coated sweet potato medallions topped with flaky cooked salmon for Omega-3 DHA.',
    time: '25m',
    type: 'dinner',
    image: recipeImageUrl('salmon_sweetpotato_art_1787687959871.jpg'),
    stage: 'Finger Foods',
    category: 'Finger Foods',
    costPerServe: '₦650',
    nutrients: [
      { label: 'Omega-3', value: 'High', icon: '🐟' },
      { label: 'Vit A', value: 'Good', icon: '🍠' }
    ],
    ingredients: [
      { name: 'Cooked sweet potato', amount: '1/2 cup mashed' },
      { name: 'Salmon fillet', amount: '50g' },
      { name: 'Rolled oats', amount: '2 tbsp' }
    ],
    steps: [
      'Bake or steam salmon until flaky and carefully check for any bones.',
      'Mix warm mashed sweet potato with rolled oats and shape into soft bite-sized rounds.',
      'Top with tender flaked salmon and serve warm.'
    ]
  },
  {
    id: 'rec-banana-oat-pancakes',
    title: 'Fluffy Banana Oat Mini Pancakes',
    description: 'Three-ingredient sugar-free baby pancakes ideal for self-feeding breakfasts and on-the-go snacks.',
    time: '15m',
    type: 'snack',
    image: recipeImageUrl('banana_pancakes_art_1787687971380.jpg'),
    stage: 'Snacks',
    category: 'Snacks',
    costPerServe: '₦250',
    nutrients: [
      { label: 'Energy', value: 'High', icon: '⚡' },
      { label: 'Fiber', value: 'Good', icon: '🌾' }
    ],
    ingredients: [
      { name: 'Ripe banana', amount: '1' },
      { name: 'Egg', amount: '1' },
      { name: 'Finely ground oats', amount: '1/3 cup' }
    ],
    steps: [
      'Mash the ripe banana thoroughly and whisk together with the egg.',
      'Stir in ground oats and let the batter rest for 3 minutes to thicken.',
      'Cook small spoonfuls in a lightly greased non-stick pan over low heat until golden on both sides.'
    ]
  },
  {
    id: 'rec-pea-mint-puree',
    title: 'Garden Pea & Fresh Mint Puree',
    description: 'Bright vibrant green pea mash with a gentle hint of fresh mint to spark curious little taste buds.',
    time: '12m',
    type: 'lunch',
    image: recipeImageUrl('pea_mint_art_1787687981612.jpg'),
    stage: 'Purees',
    category: 'Purees',
    costPerServe: '₦220',
    nutrients: [
      { label: 'Protein', value: 'Good', icon: '🫛' },
      { label: 'Folate', value: 'High', icon: '🌿' }
    ],
    ingredients: [
      { name: 'Sweet garden peas', amount: '1/2 cup' },
      { name: 'Fresh mint leaves', amount: '2 small leaves' },
      { name: 'Olive oil', amount: '1/2 tsp' }
    ],
    steps: [
      'Steam garden peas for 5–6 minutes until bright green and easily squished.',
      'Blend peas with fresh mint leaves, olive oil, and a splash of warm water.',
      'Press through a fine sieve if offering to younger babies for a super smooth finish.'
    ]
  }
];
