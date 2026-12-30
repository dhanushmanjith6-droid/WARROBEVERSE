export type GarmentCategorySlug =
  | "tops"
  | "bottoms"
  | "dresses"
  | "sarees"
  | "kurtas"
  | "jackets"
  | "traditional"
  | "footwear"
  | "accessories";

export type GarmentType =
  | "shirt"
  | "t-shirt"
  | "top"
  | "dress"
  | "saree"
  | "kurta"
  | "jacket"
  | "trousers"
  | "jeans"
  | "skirt"
  | "traditional"
  | "footwear"
  | "accessory";

export type GarmentZone =
  | "upper"
  | "lower"
  | "full"
  | "outerwear"
  | "traditional"
  | "footwear"
  | "accessory";

export type PrivacyLevel = "private" | "followers" | "public";

export interface SizeMeasurementRow {
  size: string;
  chestCm?: [number, number];
  waistCm?: [number, number];
  hipCm?: [number, number];
  shoulderCm?: [number, number];
  inseamCm?: [number, number];
  heightCm?: [number, number];
}

export interface BodyMeasurements {
  heightCm?: number | null;
  shoulderCm?: number | null;
  chestCm?: number | null;
  waistCm?: number | null;
  hipCm?: number | null;
  inseamCm?: number | null;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  handle: string;
  bio: string;
  preferredStyles: string[];
  preferredColors: string[];
  measurements: BodyMeasurements;
  storeBodyPhotosConsent: boolean;
  defaultPostPrivacy: PrivacyLevel;
  authMode: "supabase" | "local";
}

export interface GarmentRenderConfig {
  /** Horizontal scale multiplier relative to shoulder width (or hip width for lowers) */
  widthScale: number;
  /** Vertical scale multiplier relative to torso/body segment length */
  heightScale: number;
  /** Vertical anchor shift in normalized garment units (+ moves down, - moves up) */
  yOffset: number;
  /** Fabric sheen / specular factor (0 = matte cotton, 1 = silk/satin) */
  fabricSheen: number;
  /** Drape fluidity factor (0.1 = structured blazer, 0.9 = flowing saree/dress) */
  drapeFluidity: number;
  /** Whether the garment supports back-view preview switching */
  hasBackPreview?: boolean;
}

export interface WardrobeItem {
  id: string;
  name: string;
  brand: string;
  categorySlug: GarmentCategorySlug;
  garmentType: GarmentType;
  zone: GarmentZone;
  primaryColor: string;
  colorHex: string;
  secondaryColors?: string[];
  fabric: string;
  pattern: string;
  seasons: string[];
  occasions: string[];
  sizeLabel?: string;
  imageUrl: string;
  backImageUrl?: string;
  bgRemoved: boolean;
  favorite: boolean;
  wearCount: number;
  renderConfig: GarmentRenderConfig;
  aiConfidence?: number;
  createdAt: string;
}

export interface SellerInfo {
  id: string;
  slug: string;
  brandName: string;
  originCity: string;
  description: string;
  websiteUrl: string;
  isApproved: boolean;
  liveInventoryIntegrated: boolean;
  rating: number;
}

export interface PriceComparisonEntry {
  retailer: string;
  priceInr: number;
  verifiedLive: boolean;
  url: string;
  note: string;
}

export interface MarketplaceProduct {
  id: string;
  sellerId: string;
  seller: SellerInfo;
  title: string;
  description: string;
  categorySlug: GarmentCategorySlug;
  garmentType: GarmentType;
  zone: GarmentZone;
  priceInr: number;
  compareAtPriceInr?: number;
  colorName: string;
  colorHex: string;
  fabric: string;
  imageUrl: string;
  backImageUrl?: string;
  supportsLiveTryOn: boolean;
  supportsPhotoTryOn: boolean;
  /**
   * Honest availability semantics:
   * - verified_in_stock / verified_low_stock ONLY when seller.liveInventoryIntegrated === true
   * - partner_redirect / unverified otherwise (never fabricate live stock)
   */
  availabilityStatus:
    | "verified_in_stock"
    | "verified_low_stock"
    | "partner_redirect"
    | "unverified";
  sellerLastVerifiedAt?: string;
  affiliateUrl: string;
  sizeChart: SizeMeasurementRow[];
  priceComparisons: PriceComparisonEntry[];
  tags: string[];
  renderConfig: GarmentRenderConfig;
}

/** Unified try-on garment abstraction usable in both Live Camera and AI Photo modes */
export interface TryOnGarment {
  id: string;
  source: "wardrobe" | "marketplace";
  name: string;
  brand: string;
  categorySlug: GarmentCategorySlug;
  garmentType: GarmentType;
  zone: GarmentZone;
  colorName: string;
  colorHex: string;
  fabric: string;
  imageUrl: string;
  backImageUrl?: string;
  renderConfig: GarmentRenderConfig;
  priceInr?: number;
}

export interface OutfitCombination {
  id: string;
  title: string;
  occasion: string;
  weather: string;
  styleVibe: string;
  itemIds: string[];
  garments: TryOnGarment[];
  footwearSuggestion: string;
  accessoriesSuggestion: string;
  hairstyleSuggestion: string;
  colorPalette: string[];
  stylingNotes: string;
  aiGenerated: boolean;
  createdAt: string;
}

export interface SavedLook {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  originalImageUrl?: string;
  mode: "live_camera" | "ai_photo" | "curated";
  garmentNames: string[];
  garmentIds: string[];
  tags: string[];
  privacy: PrivacyLevel;
  createdAt: string;
}

export interface FashionComment {
  id: string;
  authorName: string;
  authorHandle: string;
  body: string;
  createdAt: string;
}

export interface FashionPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorBadge?: string;
  caption: string;
  imageUrl: string;
  isVirtualTryOn: boolean;
  garmentTags: string[];
  styleTags: string[];
  privacy: PrivacyLevel;
  likesCount: number;
  likedByMe: boolean;
  comments: FashionComment[];
  challengeId?: string;
  challengeVotes: number;
  votedByMe?: boolean;
  createdAt: string;
}

export interface OutfitChallenge {
  id: string;
  title: string;
  prompt: string;
  themeTag: string;
  endsAt: string;
  entriesCount: number;
  prizeNote: string;
}

export interface StylistRequest {
  prompt: string;
  occasion: string;
  weather: string;
  colorPreference: string;
  fashionStyle: string;
  budget: string;
  dressCode: string;
  personalPreferences: string;
}

export interface StylistRecommendation {
  id: string;
  title: string;
  tagline: string;
  outfitItems: {
    role: string;
    name: string;
    color: string;
    fabric: string;
    matchedGarmentId?: string;
    matchedSource?: "wardrobe" | "marketplace";
  }[];
  footwear: string;
  accessories: string[];
  hairstyle: string;
  colorPalette: { name: string; hex: string }[];
  stylingRationale: string;
  budgetEstimate: string;
  weatherNote: string;
}

export interface SizeRecommendationResult {
  recommendedSize: string | null;
  confidence: "high" | "medium" | "low" | "insufficient";
  matchedMetrics: string[];
  fitNote: string;
  disclaimer: string;
}
