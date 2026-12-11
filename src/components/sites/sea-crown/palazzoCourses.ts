import type { Language } from './siteData'

/** A key ingredient with a small photo (hot-linked from Wikimedia Commons, free licences). */
export type PalazzoIngredient = { name: string; image: string }

const commons = (file: string) =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=160`

const INGREDIENT_IMAGES = {
  lobster: commons('Boqueria, Barcelona (P1170745).jpg'),
  butter: commons('Block of butter in butter dish.jpg'),
  bisque: commons('Lobster bisque.jpg'),
  salmonRoe: commons('Ikura - Salmon Roe.jpg'),
  langoustine: commons('Langoustine (Nephrops norvegicus) (Ifremer 00710-82223).jpg'),
  bloodOrange: commons('Blood orange - 25100877091.jpg'),
  fingerLime: commons('Finger lime fruit 3908.jpg'),
  goldenCaviar: commons('Lachskaviar, Salmon roe, Red caviar, Красная икра 004.JPG'),
  kingCrab: commons('Alaskan King Crab Legs (3241225745).jpg'),
  avocado: commons('Halved avocado without pit.jpg'),
  cucumber: commons('Cucumber Slices.JPG'),
  caviar: commons('Caviar 001.jpg'),
  scallop: commons('Seared Scallops (14620330273).jpg'),
  cauliflower: commons('Brassica oleracea var. botrytis (Coliflor).jpg'),
  brownButter: commons('Bowl of melted butter.jpg'),
  truffle: commons('Black truffle.jpg'),
  saffron: commons('Iran saffron threads.jpg'),
  shellfishButter: commons('Scallops Beurre Blanc Qualicum Bay scallops (6879665349).jpg'),
  bottarga: commons('Bottarga from Preveza Greece.jpg'),
  blackCod: commons('Sablefish (Anoplopoma fimbria) 01 (cropped).jpg'),
  miso: commons('Miso 001.jpg'),
  kombu: commons('Dried Kombu.jpg'),
  shimeji: commons('Shimeji mushroom.jpg'),
  octopus: commons('Octopus tentacles.jpg'),
  redPepper: commons('Red bell pepper.jpg'),
  potato: commons('Russet potatoes 02.jpg'),
  blackGarlic: commons('One clove garlic and one clove black garlic.jpg'),
  oyster: commons('Oysters served on ice, with lemon and parsley.jpg'),
  champagne: commons('Champagne flute and bottle.jpg'),
  lemon: commons('Yellow lemon cut in half.jpg'),
} as const

type IngredientKey = keyof typeof INGREDIENT_IMAGES

const withImages = (names: string[], keys: IngredientKey[]): PalazzoIngredient[] =>
  names.map((name, index) => ({ name, image: INGREDIENT_IMAGES[keys[index]] }))

/** One signature dish on the home-page table. Hard-coded showcase content, not the live menu. */
export type PalazzoCourse = {
  image: string
  alt: string
  category: string
  /** Words between `*` are highlighted. */
  title: string
  note: string
  /** VND per portion. */
  price: number
  ingredients: PalazzoIngredient[]
  prepTime: string
  serves: string
}

export type PalazzoCopy = {
  ariaLabel: string
  courseLabel: string
  menuButton: string
  detailsButton: string
  hintLabel: string
  slogan: [string, string]
  sloganNote: string
  previousLabel: string
  nextLabel: string
  goToLabel: string
  closeLabel: string
  ingredientsLabel: string
  prepTimeLabel: string
  servesLabel: string
  priceLabel: string
  bookButton: string
}

type PalazzoContent = { copy: PalazzoCopy; courses: PalazzoCourse[] }

export const palazzoContent: Record<Language, PalazzoContent> = {
  vi: {
    copy: {
      ariaLabel: 'Bàn xoay các món đặc sản',
      courseLabel: 'Món',
      menuButton: 'Xem thực đơn',
      detailsButton: 'Xem chi tiết món',
      hintLabel: 'Kéo bàn để xoay · Chạm đĩa để xem món',
      slogan: ['Tinh hoa', 'từ đại dương.'],
      sloganNote: 'Hải sản tươi mỗi ngày',
      previousLabel: 'Món trước',
      nextLabel: 'Món tiếp theo',
      goToLabel: 'Chuyển đến món',
      closeLabel: 'Đóng',
      ingredientsLabel: 'Nguyên liệu nổi bật',
      prepTimeLabel: 'Thời gian chuẩn bị',
      servesLabel: 'Khẩu phần',
      priceLabel: 'Giá / phần',
      bookButton: 'Đặt bàn',
    },
    courses: [
      {
        image: 'lobster-bisque.png',
        alt: 'Tôm hùm áp bơ với xốt bisque và trứng cá hồi',
        category: 'Món khai vị',
        title: 'Tôm hùm áp bơ, *bisque,* trứng cá hồi',
        note: 'Thịt tôm hùm áp bơ, bisque cô đặc, trứng cá hồi và thì là non.',
        price: 890000,
        ingredients: withImages(
          ['Tôm hùm', 'Bơ lạt', 'Xốt bisque', 'Trứng cá hồi'],
          ['lobster', 'butter', 'bisque', 'salmonRoe'],
        ),
        prepTime: '15 – 20 phút',
        serves: '1 người',
      },
      {
        image: 'langoustine-crudo.png',
        alt: 'Tôm langoustine crudo với cam đỏ và trứng cá',
        category: 'Món sống',
        title: 'Langoustine crudo, *cam đỏ,* trứng cá',
        note: 'Langoustine tươi, cam đỏ, chanh ngón tay, dầu thảo mộc và trứng cá vàng.',
        price: 690000,
        ingredients: withImages(
          ['Tôm langoustine', 'Cam đỏ', 'Chanh ngón tay', 'Trứng cá vàng'],
          ['langoustine', 'bloodOrange', 'fingerLime', 'goldenCaviar'],
        ),
        prepTime: '10 – 15 phút',
        serves: '1 – 2 người',
      },
      {
        image: 'king-crab-caviar.png',
        alt: 'Cua hoàng đế với bơ, dưa leo và trứng cá tầm',
        category: 'Đặc sản',
        title: 'Cua hoàng đế, *bơ,* trứng cá tầm',
        note: 'Thịt cua hoàng đế, kem bơ, dưa leo mỏng, yuzu và trứng cá tầm Oscietra.',
        price: 1290000,
        ingredients: withImages(
          ['Cua hoàng đế', 'Kem bơ', 'Dưa leo', 'Trứng cá tầm'],
          ['kingCrab', 'avocado', 'cucumber', 'caviar'],
        ),
        prepTime: '15 – 20 phút',
        serves: '2 người',
      },
      {
        image: 'seared-scallops.png',
        alt: 'Sò điệp áp chảo với bơ nâu và hạt phỉ',
        category: 'Món chính',
        title: 'Sò điệp áp chảo, *bơ nâu,* hạt phỉ',
        note: 'Sò điệp áp chảo, kem súp lơ mịn, bơ nâu, hạt phỉ và xốt nấm truffle.',
        price: 520000,
        ingredients: withImages(
          ['Sò điệp', 'Súp lơ', 'Bơ nâu', 'Nấm truffle'],
          ['scallop', 'cauliflower', 'brownButter', 'truffle'],
        ),
        prepTime: '15 – 20 phút',
        serves: '1 người',
      },
      {
        image: 'lobster-ravioli.png',
        alt: 'Ravioli tôm hùm với xốt bơ hải sản và bottarga',
        category: 'Món chính',
        title: 'Ravioli tôm hùm, *bơ hải sản,* bottarga',
        note: 'Ravioli nghệ tây gói tay, thịt tôm hùm, bơ hải sản, xô thơm và bottarga.',
        price: 650000,
        ingredients: withImages(
          ['Tôm hùm', 'Mì nghệ tây', 'Bơ hải sản', 'Bottarga'],
          ['lobster', 'saffron', 'shellfishButter', 'bottarga'],
        ),
        prepTime: '20 – 25 phút',
        serves: '1 người',
      },
      {
        image: 'miso-black-cod.png',
        alt: 'Cá tuyết đen với miso và nước dùng dashi',
        category: 'Món chính',
        title: 'Cá tuyết đen, *miso,* dashi',
        note: 'Cá tuyết đen phủ miso, dashi kombu, tỏi tây nướng, nấm shimeji và vỏ yuzu.',
        price: 590000,
        ingredients: withImages(
          ['Cá tuyết đen', 'Miso', 'Dashi kombu', 'Nấm shimeji'],
          ['blackCod', 'miso', 'kombu', 'shimeji'],
        ),
        prepTime: '20 – 25 phút',
        serves: '1 người',
      },
      {
        image: 'chargrilled-octopus.png',
        alt: 'Bạch tuộc nướng than với ớt đỏ và khoai tây',
        category: 'Món nướng',
        title: 'Bạch tuộc nướng than, *ớt đỏ,* tỏi đen',
        note: 'Xúc tu bạch tuộc nướng than, kem ớt đỏ hun khói, khoai tây confit và tỏi đen.',
        price: 480000,
        ingredients: withImages(
          ['Bạch tuộc', 'Ớt đỏ hun khói', 'Khoai tây', 'Tỏi đen'],
          ['octopus', 'redPepper', 'potato', 'blackGarlic'],
        ),
        prepTime: '20 – 25 phút',
        serves: '1 – 2 người',
      },
      {
        image: 'oysters-caviar.png',
        alt: 'Hàu tươi với trứng cá tầm và xốt champagne',
        category: 'Món sống',
        title: 'Hàu tươi, *trứng cá tầm,* champagne',
        note: 'Ba hàu lạnh, trứng cá tầm Oscietra, xốt champagne, dưa leo và chanh vàng.',
        price: 750000,
        ingredients: withImages(
          ['Hàu tươi', 'Trứng cá tầm', 'Xốt champagne', 'Chanh vàng'],
          ['oyster', 'caviar', 'champagne', 'lemon'],
        ),
        prepTime: '5 – 10 phút',
        serves: '1 người',
      },
    ],
  },
  en: {
    copy: {
      ariaLabel: 'Rotating table of signature dishes',
      courseLabel: 'Course',
      menuButton: 'View the menu',
      detailsButton: 'View dish details',
      hintLabel: 'Drag to turn · Tap a plate for details',
      slogan: ['The finest', 'from the sea.'],
      sloganNote: 'Fresh seafood every day',
      previousLabel: 'Previous course',
      nextLabel: 'Next course',
      goToLabel: 'Go to course',
      closeLabel: 'Close',
      ingredientsLabel: 'Key ingredients',
      prepTimeLabel: 'Preparation time',
      servesLabel: 'Serves',
      priceLabel: 'Price / portion',
      bookButton: 'Book a table',
    },
    courses: [
      {
        image: 'lobster-bisque.png',
        alt: 'Butter-poached lobster with bisque and salmon roe',
        category: 'Starter',
        title: 'Butter-poached lobster, *bisque,* salmon roe',
        note: 'Butter-poached lobster, reduced shellfish bisque, salmon roe and young fennel.',
        price: 890000,
        ingredients: withImages(
          ['Lobster', 'Butter', 'Bisque', 'Salmon roe'],
          ['lobster', 'butter', 'bisque', 'salmonRoe'],
        ),
        prepTime: '15 – 20 min',
        serves: '1 guest',
      },
      {
        image: 'langoustine-crudo.png',
        alt: 'Langoustine crudo with blood orange and caviar',
        category: 'Raw bar',
        title: 'Langoustine crudo, *blood orange,* caviar',
        note: 'Pristine langoustine, blood orange, finger lime, herb oil and golden caviar.',
        price: 690000,
        ingredients: withImages(
          ['Langoustine', 'Blood orange', 'Finger lime', 'Golden caviar'],
          ['langoustine', 'bloodOrange', 'fingerLime', 'goldenCaviar'],
        ),
        prepTime: '10 – 15 min',
        serves: '1 – 2 guests',
      },
      {
        image: 'king-crab-caviar.png',
        alt: 'King crab with avocado, cucumber and Oscietra caviar',
        category: 'Signature',
        title: 'King crab, *avocado,* Oscietra caviar',
        note: 'King crab, avocado mousse, ribboned cucumber, yuzu and Oscietra caviar.',
        price: 1290000,
        ingredients: withImages(
          ['King crab', 'Avocado', 'Cucumber', 'Oscietra caviar'],
          ['kingCrab', 'avocado', 'cucumber', 'caviar'],
        ),
        prepTime: '15 – 20 min',
        serves: '2 guests',
      },
      {
        image: 'seared-scallops.png',
        alt: 'Seared scallops with brown butter and hazelnut',
        category: 'Main',
        title: 'Seared scallops, *brown butter,* hazelnut',
        note: 'Diver scallops, cauliflower purée, brown butter, toasted hazelnut and truffle jus.',
        price: 520000,
        ingredients: withImages(
          ['Scallops', 'Cauliflower', 'Brown butter', 'Truffle'],
          ['scallop', 'cauliflower', 'brownButter', 'truffle'],
        ),
        prepTime: '15 – 20 min',
        serves: '1 guest',
      },
      {
        image: 'lobster-ravioli.png',
        alt: 'Lobster ravioli with shellfish butter and bottarga',
        category: 'Main',
        title: 'Lobster ravioli, *shellfish butter,* bottarga',
        note: 'Handmade saffron ravioli, lobster, shellfish beurre blanc, sage and bottarga.',
        price: 650000,
        ingredients: withImages(
          ['Lobster', 'Saffron pasta', 'Shellfish butter', 'Bottarga'],
          ['lobster', 'saffron', 'shellfishButter', 'bottarga'],
        ),
        prepTime: '20 – 25 min',
        serves: '1 guest',
      },
      {
        image: 'miso-black-cod.png',
        alt: 'Black cod with miso and dashi',
        category: 'Main',
        title: 'Black cod, *miso,* dashi',
        note: 'Miso-glazed black cod, kombu dashi, charred leek, shimeji and fresh yuzu.',
        price: 590000,
        ingredients: withImages(
          ['Black cod', 'Miso', 'Kombu dashi', 'Shimeji'],
          ['blackCod', 'miso', 'kombu', 'shimeji'],
        ),
        prepTime: '20 – 25 min',
        serves: '1 guest',
      },
      {
        image: 'chargrilled-octopus.png',
        alt: 'Chargrilled octopus with red pepper and black garlic',
        category: 'From the grill',
        title: 'Chargrilled octopus, *red pepper,* black garlic',
        note: 'Charred octopus, smoked red-pepper purée, confit potato and black garlic glaze.',
        price: 480000,
        ingredients: withImages(
          ['Octopus', 'Smoked red pepper', 'Potato', 'Black garlic'],
          ['octopus', 'redPepper', 'potato', 'blackGarlic'],
        ),
        prepTime: '20 – 25 min',
        serves: '1 – 2 guests',
      },
      {
        image: 'oysters-caviar.png',
        alt: 'Fresh oysters with Oscietra caviar and champagne mignonette',
        category: 'Raw bar',
        title: 'Fresh oysters, *Oscietra caviar,* champagne',
        note: 'Three chilled oysters, Oscietra caviar, champagne mignonette, cucumber and lemon.',
        price: 750000,
        ingredients: withImages(
          ['Oysters', 'Oscietra caviar', 'Champagne', 'Lemon'],
          ['oyster', 'caviar', 'champagne', 'lemon'],
        ),
        prepTime: '5 – 10 min',
        serves: '1 guest',
      },
    ],
  },
}

const money: Record<Language, Intl.NumberFormat> = {
  vi: new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }),
  en: new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }),
}

export const formatCoursePrice = (price: number, language: Language) =>
  `${money[language].format(price)} ₫`
