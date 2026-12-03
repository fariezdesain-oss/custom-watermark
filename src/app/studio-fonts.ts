import {
  Abril_Fatface,
  Alex_Brush,
  Allura,
  Anton,
  Architects_Daughter,
  Archivo_Black,
  Bad_Script,
  Bebas_Neue,
  Caveat,
  Cinzel,
  Comfortaa,
  Cookie,
  Cormorant_Garamond,
  Courgette,
  DM_Sans,
  DM_Serif_Display,
  Dancing_Script,
  Fraunces,
  Great_Vibes,
  Homemade_Apple,
  Indie_Flower,
  Inter,
  JetBrains_Mono,
  Kalam,
  Kaushan_Script,
  La_Belle_Aurore,
  Lora,
  Manrope,
  Marck_Script,
  Monsieur_La_Doulaise,
  Montserrat,
  Mr_De_Haviland,
  Nothing_You_Could_Do,
  Oswald,
  Outfit,
  Pacifico,
  Parisienne,
  Patrick_Hand,
  Permanent_Marker,
  Pinyon_Script,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Poppins,
  Quicksand,
  Reenie_Beanie,
  Righteous,
  Roboto_Slab,
  Rock_Salt,
  Sacramento,
  Satisfy,
  Shadows_Into_Light,
  Sora,
  Space_Grotesk,
  Syne,
  Tangerine,
  Yellowtail,
} from "next/font/google";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});
const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  weight: ["600", "700"],
  style: ["normal", "italic"],
  variable: "--font-wm-serif",
  display: "swap",
  preload: false,
});
const bebasNeue = Bebas_Neue({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-poster",
  display: "swap",
  preload: false,
});
const caveat = Caveat({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-wm-handwriting",
  display: "swap",
  preload: false,
});
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-wm-poppins",
  display: "swap",
  preload: false,
});
const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-wm-montserrat",
  display: "swap",
  preload: false,
});
const outfit = Outfit({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-outfit",
  display: "swap",
  preload: false,
});
const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-jakarta",
  display: "swap",
  preload: false,
});
const sora = Sora({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-sora",
  display: "swap",
  preload: false,
});
const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-dmsans",
  display: "swap",
  preload: false,
});
const manrope = Manrope({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-manrope",
  display: "swap",
  preload: false,
});
const syne = Syne({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-syne",
  display: "swap",
  preload: false,
});
const oswald = Oswald({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-oswald",
  display: "swap",
  preload: false,
});
const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-anton",
  display: "swap",
  preload: false,
});
const archivoBlack = Archivo_Black({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-archivo",
  display: "swap",
  preload: false,
});
const righteous = Righteous({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-righteous",
  display: "swap",
  preload: false,
});
const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-cinzel",
  display: "swap",
  preload: false,
});
const cormorantGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["700"],
  style: ["normal", "italic"],
  variable: "--font-wm-cormorant",
  display: "swap",
  preload: false,
});
const lora = Lora({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-lora",
  display: "swap",
  preload: false,
});
const dmSerifDisplay = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-dmserif",
  display: "swap",
  preload: false,
});
const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-fraunces",
  display: "swap",
  preload: false,
});
const abrilFatface = Abril_Fatface({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-abril",
  display: "swap",
  preload: false,
});
const robotoSlab = Roboto_Slab({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-slab",
  display: "swap",
  preload: false,
});
const comfortaa = Comfortaa({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-comfortaa",
  display: "swap",
  preload: false,
});
const quicksand = Quicksand({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-quicksand",
  display: "swap",
  preload: false,
});

// Signature fonts
const greatVibes = Great_Vibes({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-classic",
  display: "swap",
  preload: false,
});
const dancingScript = Dancing_Script({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-wm-sig-modern",
  display: "swap",
  preload: false,
});
const sacramento = Sacramento({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-clean",
  display: "swap",
  preload: false,
});
const alexBrush = Alex_Brush({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-alex",
  display: "swap",
  preload: false,
});
const allura = Allura({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-allura",
  display: "swap",
  preload: false,
});
const pacifico = Pacifico({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-pacifico",
  display: "swap",
  preload: false,
});
const satisfy = Satisfy({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-satisfy",
  display: "swap",
  preload: false,
});
const pinyonScript = Pinyon_Script({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-pinyon",
  display: "swap",
  preload: false,
});
const parisienne = Parisienne({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-parisienne",
  display: "swap",
  preload: false,
});
const tangerine = Tangerine({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-sig-tangerine",
  display: "swap",
  preload: false,
});
const kaushanScript = Kaushan_Script({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-kaushan",
  display: "swap",
  preload: false,
});
const yellowtail = Yellowtail({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-yellowtail",
  display: "swap",
  preload: false,
});
const courgette = Courgette({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-courgette",
  display: "swap",
  preload: false,
});
const cookie = Cookie({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-cookie",
  display: "swap",
  preload: false,
});
const marckScript = Marck_Script({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-marck",
  display: "swap",
  preload: false,
});
const badScript = Bad_Script({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-bad",
  display: "swap",
  preload: false,
});
const mrDeHaviland = Mr_De_Haviland({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-haviland",
  display: "swap",
  preload: false,
});
const monsieurLaDoulaise = Monsieur_La_Doulaise({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-monsieur",
  display: "swap",
  preload: false,
});
const laBelleAurore = La_Belle_Aurore({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-aurore",
  display: "swap",
  preload: false,
});
const homemadeApple = Homemade_Apple({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-apple",
  display: "swap",
  preload: false,
});
const nothingYouCouldDo = Nothing_You_Could_Do({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-nothing",
  display: "swap",
  preload: false,
});
const shadowsIntoLight = Shadows_Into_Light({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-shadows",
  display: "swap",
  preload: false,
});
const indieFlower = Indie_Flower({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-indie",
  display: "swap",
  preload: false,
});
const reenieBeanie = Reenie_Beanie({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-reenie",
  display: "swap",
  preload: false,
});
const kalam = Kalam({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-wm-sig-kalam",
  display: "swap",
  preload: false,
});
const patrickHand = Patrick_Hand({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-patrick",
  display: "swap",
  preload: false,
});
const architectsDaughter = Architects_Daughter({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-architect",
  display: "swap",
  preload: false,
});
const permanentMarker = Permanent_Marker({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-marker",
  display: "swap",
  preload: false,
});
const rockSalt = Rock_Salt({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wm-sig-rocksalt",
  display: "swap",
  preload: false,
});

export const STUDIO_FONT_VARIABLE_CLASSES = [
  spaceGrotesk.variable,
  inter.variable,
  jetbrainsMono.variable,
  playfairDisplay.variable,
  bebasNeue.variable,
  caveat.variable,
  poppins.variable,
  montserrat.variable,
  outfit.variable,
  plusJakarta.variable,
  sora.variable,
  dmSans.variable,
  manrope.variable,
  syne.variable,
  oswald.variable,
  anton.variable,
  archivoBlack.variable,
  righteous.variable,
  cinzel.variable,
  cormorantGaramond.variable,
  lora.variable,
  dmSerifDisplay.variable,
  fraunces.variable,
  abrilFatface.variable,
  robotoSlab.variable,
  comfortaa.variable,
  quicksand.variable,
  greatVibes.variable,
  dancingScript.variable,
  sacramento.variable,
  alexBrush.variable,
  allura.variable,
  pacifico.variable,
  satisfy.variable,
  pinyonScript.variable,
  parisienne.variable,
  tangerine.variable,
  kaushanScript.variable,
  yellowtail.variable,
  courgette.variable,
  cookie.variable,
  marckScript.variable,
  badScript.variable,
  mrDeHaviland.variable,
  monsieurLaDoulaise.variable,
  laBelleAurore.variable,
  homemadeApple.variable,
  nothingYouCouldDo.variable,
  shadowsIntoLight.variable,
  indieFlower.variable,
  reenieBeanie.variable,
  kalam.variable,
  patrickHand.variable,
  architectsDaughter.variable,
  permanentMarker.variable,
  rockSalt.variable,
].join(" ");

