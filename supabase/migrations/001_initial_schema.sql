-- ============================================================================
-- WARDROBEVERSE — Production PostgreSQL Schema & Row-Level Security (Supabase)
-- Covers all 15 core domain tables + community challenges + storage buckets
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. USERS (Mirrors auth.users for safe application-level foreign keys)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  username TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'creator', 'seller', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. USER PROFILES (Includes voluntary, privacy-protected body measurements)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Style Member',
  handle TEXT UNIQUE,
  bio TEXT DEFAULT '',
  avatar_url TEXT,
  preferred_styles TEXT[] DEFAULT '{}',
  preferred_colors TEXT[] DEFAULT '{}',
  -- Voluntary body measurements (all nullable; never inferred automatically)
  height_cm NUMERIC(5,1) CHECK (height_cm IS NULL OR (height_cm >= 100 AND height_cm <= 240)),
  shoulder_cm NUMERIC(5,1) CHECK (shoulder_cm IS NULL OR (shoulder_cm >= 25 AND shoulder_cm <= 75)),
  chest_cm NUMERIC(5,1) CHECK (chest_cm IS NULL OR (chest_cm >= 55 AND chest_cm <= 160)),
  waist_cm NUMERIC(5,1) CHECK (waist_cm IS NULL OR (waist_cm >= 45 AND waist_cm <= 150)),
  hip_cm NUMERIC(5,1) CHECK (hip_cm IS NULL OR (hip_cm >= 60 AND hip_cm <= 170)),
  inseam_cm NUMERIC(5,1) CHECK (inseam_cm IS NULL OR (inseam_cm >= 45 AND inseam_cm <= 115)),
  store_body_photos_consent BOOLEAN NOT NULL DEFAULT FALSE,
  default_post_privacy TEXT NOT NULL DEFAULT 'private' CHECK (default_post_privacy IN ('private', 'followers', 'public')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. CLOTHING CATEGORIES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.clothing_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  garment_zone TEXT NOT NULL CHECK (garment_zone IN ('upper', 'lower', 'full', 'outerwear', 'footwear', 'accessory', 'traditional')),
  supports_live_tryon BOOLEAN NOT NULL DEFAULT TRUE,
  supports_photo_tryon BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. WARDROBE ITEMS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wardrobe_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.clothing_categories(id) ON DELETE SET NULL,
  category_slug TEXT NOT NULL,
  name TEXT NOT NULL,
  brand TEXT DEFAULT '',
  primary_color TEXT NOT NULL DEFAULT 'Black',
  color_hex TEXT DEFAULT '#111111',
  secondary_colors TEXT[] DEFAULT '{}',
  fabric TEXT DEFAULT '',
  pattern TEXT DEFAULT 'Solid',
  seasons TEXT[] DEFAULT ARRAY['All-Season'],
  occasions TEXT[] DEFAULT ARRAY['Casual'],
  size_label TEXT DEFAULT '',
  image_url TEXT NOT NULL,
  cutout_image_url TEXT,
  back_image_url TEXT,
  ai_classification JSONB DEFAULT '{}'::jsonb,
  bg_removed BOOLEAN NOT NULL DEFAULT FALSE,
  favorite BOOLEAN NOT NULL DEFAULT FALSE,
  wear_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wardrobe_items_user ON public.wardrobe_items(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wardrobe_items_category ON public.wardrobe_items(category_slug);

-- ----------------------------------------------------------------------------
-- 5. OUTFIT COMBINATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.outfit_combinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  occasion TEXT DEFAULT 'Everyday',
  weather TEXT DEFAULT 'Mild',
  style_vibe TEXT DEFAULT 'Minimal Luxury',
  wardrobe_item_ids UUID[] NOT NULL DEFAULT '{}',
  product_ids UUID[] NOT NULL DEFAULT '{}',
  styling_notes TEXT DEFAULT '',
  hairstyle_tip TEXT DEFAULT '',
  footwear_tip TEXT DEFAULT '',
  accessories_tip TEXT DEFAULT '',
  color_palette TEXT[] DEFAULT '{}',
  ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outfit_combinations_user ON public.outfit_combinations(user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. SELLERS (Approved luxury & designer fashion brands)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sellers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  slug TEXT UNIQUE NOT NULL,
  brand_name TEXT NOT NULL,
  origin_city TEXT DEFAULT '',
  description TEXT DEFAULT '',
  logo_url TEXT,
  website_url TEXT,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  live_inventory_integrated BOOLEAN NOT NULL DEFAULT FALSE,
  rating NUMERIC(2,1) DEFAULT 4.8,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. PRODUCTS (Fashion Marketplace catalog)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.clothing_categories(id) ON DELETE SET NULL,
  category_slug TEXT NOT NULL,
  garment_type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_inr INT NOT NULL CHECK (price_inr >= 0),
  compare_at_price_inr INT,
  currency TEXT NOT NULL DEFAULT 'INR',
  color_name TEXT NOT NULL DEFAULT 'Obsidian Black',
  color_hex TEXT NOT NULL DEFAULT '#141414',
  fabric TEXT DEFAULT '',
  image_url TEXT NOT NULL,
  back_image_url TEXT,
  gallery_urls TEXT[] DEFAULT '{}',
  supports_live_tryon BOOLEAN NOT NULL DEFAULT TRUE,
  supports_photo_tryon BOOLEAN NOT NULL DEFAULT TRUE,
  availability_status TEXT NOT NULL DEFAULT 'partner_redirect'
    CHECK (availability_status IN ('verified_in_stock', 'verified_low_stock', 'partner_redirect', 'unverified')),
  seller_last_verified_at TIMESTAMPTZ,
  affiliate_url TEXT NOT NULL,
  -- Actual product garment measurement chart (cm) for transparent size recommendations
  size_chart JSONB NOT NULL DEFAULT '[]'::jsonb,
  price_comparisons JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_slug);
CREATE INDEX IF NOT EXISTS idx_products_seller ON public.products(seller_id);

-- ----------------------------------------------------------------------------
-- 8. VIRTUAL TRY-ON SESSIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.virtual_tryon_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('live_camera', 'ai_photo')),
  garment_source TEXT NOT NULL CHECK (garment_source IN ('wardrobe', 'marketplace', 'outfit')),
  garment_id UUID,
  model_provider TEXT NOT NULL DEFAULT 'mediapipe-threejs',
  device_capabilities JSONB DEFAULT '{}'::jsonb,
  avg_fps NUMERIC(5,2),
  pose_confidence NUMERIC(4,3),
  fit_disclaimer_acknowledged BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 9. TRY-ON IMAGES (Only stored with explicit user save action)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tryon_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES public.virtual_tryon_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('live_camera', 'ai_photo')),
  original_photo_url TEXT,
  generated_image_url TEXT NOT NULL,
  variation_label TEXT DEFAULT 'Primary Preview',
  garment_summary JSONB DEFAULT '{}'::jsonb,
  privacy TEXT NOT NULL DEFAULT 'private' CHECK (privacy IN ('private', 'followers', 'public')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 10. SAVED LOOKS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.saved_looks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  image_url TEXT NOT NULL,
  original_image_url TEXT,
  mode TEXT NOT NULL DEFAULT 'live_camera' CHECK (mode IN ('live_camera', 'ai_photo', 'curated')),
  outfit_combination_id UUID REFERENCES public.outfit_combinations(id) ON DELETE SET NULL,
  tryon_image_id UUID REFERENCES public.tryon_images(id) ON DELETE SET NULL,
  garment_names TEXT[] DEFAULT '{}',
  tags TEXT[] DEFAULT '{}',
  privacy TEXT NOT NULL DEFAULT 'private' CHECK (privacy IN ('private', 'followers', 'public')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_looks_user ON public.saved_looks(user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 11. OUTFIT CHALLENGES & FASHION POSTS (Community)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.outfit_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  prompt TEXT NOT NULL,
  theme_tag TEXT NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.fashion_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  saved_look_id UUID REFERENCES public.saved_looks(id) ON DELETE SET NULL,
  challenge_id UUID REFERENCES public.outfit_challenges(id) ON DELETE SET NULL,
  caption TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  is_virtual_tryon BOOLEAN NOT NULL DEFAULT FALSE,
  garment_tags TEXT[] DEFAULT '{}',
  style_tags TEXT[] DEFAULT '{}',
  privacy TEXT NOT NULL DEFAULT 'public' CHECK (privacy IN ('private', 'followers', 'public')),
  likes_count INT NOT NULL DEFAULT 0,
  comments_count INT NOT NULL DEFAULT 0,
  challenge_votes_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fashion_posts_feed ON public.fashion_posts(privacy, created_at DESC);

-- ----------------------------------------------------------------------------
-- 12. COMMENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.fashion_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 800),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_comments_post ON public.comments(post_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 13. LIKES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.fashion_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (post_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 14. FOLLOWERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.followers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

-- ----------------------------------------------------------------------------
-- 15. WISHLISTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  preferred_size TEXT,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

-- Challenge votes table (1 vote per user per post)
CREATE TABLE IF NOT EXISTS public.challenge_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES public.outfit_challenges(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES public.fashion_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (challenge_id, post_id, user_id)
);

-- ============================================================================
-- AUTO-PROVISION PUBLIC USER + PROFILE ON SIGN-UP
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, username)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1) || '_' || substr(NEW.id::text, 1, 6))
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_profiles (user_id, display_name, handle)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1) || '_' || substr(NEW.id::text, 1, 6))
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clothing_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wardrobe_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outfit_combinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.virtual_tryon_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tryon_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_looks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outfit_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fashion_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.followers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_votes ENABLE ROW LEVEL SECURITY;

-- Users: own row only
CREATE POLICY "users_select_own" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "users_update_own" ON public.users FOR UPDATE USING (auth.uid() = id);

-- User Profiles: own profile full access; public creator metadata readable without measurements
CREATE POLICY "profiles_own_all" ON public.user_profiles FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Public safe profile view (explicitly excludes body measurements!)
CREATE OR REPLACE VIEW public.public_creator_profiles AS
SELECT user_id, display_name, handle, bio, avatar_url, preferred_styles
FROM public.user_profiles;

-- Categories, approved sellers & products: public read
CREATE POLICY "categories_public_read" ON public.clothing_categories FOR SELECT USING (TRUE);
CREATE POLICY "sellers_public_read_approved" ON public.sellers FOR SELECT USING (is_approved = TRUE OR auth.uid() = owner_user_id);
CREATE POLICY "products_public_read_approved" ON public.products FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.sellers s WHERE s.id = products.seller_id AND s.is_approved = TRUE)
);

-- Strict owner-only tables
CREATE POLICY "wardrobe_owner_all" ON public.wardrobe_items FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "outfits_owner_all" ON public.outfit_combinations FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tryon_sessions_owner_all" ON public.virtual_tryon_sessions FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tryon_images_owner_all" ON public.tryon_images FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "saved_looks_owner_all" ON public.saved_looks FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "wishlists_owner_all" ON public.wishlists FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Fashion Posts with explicit privacy controls (private / followers / public)
CREATE POLICY "posts_read_by_privacy" ON public.fashion_posts FOR SELECT USING (
  privacy = 'public'
  OR auth.uid() = user_id
  OR (
    privacy = 'followers'
    AND EXISTS (
      SELECT 1 FROM public.followers f
      WHERE f.following_id = fashion_posts.user_id AND f.follower_id = auth.uid()
    )
  )
);
CREATE POLICY "posts_insert_own" ON public.fashion_posts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "posts_update_own" ON public.fashion_posts FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "posts_delete_own" ON public.fashion_posts FOR DELETE USING (auth.uid() = user_id);

-- Challenges, Comments, Likes, Followers, Votes
CREATE POLICY "challenges_read_all" ON public.outfit_challenges FOR SELECT USING (TRUE);
CREATE POLICY "challenges_create_auth" ON public.outfit_challenges FOR INSERT WITH CHECK (auth.uid() = creator_user_id);

CREATE POLICY "comments_read_visible_posts" ON public.comments FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.fashion_posts p WHERE p.id = comments.post_id)
);
CREATE POLICY "comments_insert_own" ON public.comments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "comments_delete_own" ON public.comments FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "likes_read_all" ON public.likes FOR SELECT USING (TRUE);
CREATE POLICY "likes_manage_own" ON public.likes FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "followers_read_all" ON public.followers FOR SELECT USING (TRUE);
CREATE POLICY "followers_manage_own" ON public.followers FOR ALL USING (auth.uid() = follower_id) WITH CHECK (auth.uid() = follower_id);

CREATE POLICY "votes_read_all" ON public.challenge_votes FOR SELECT USING (TRUE);
CREATE POLICY "votes_manage_own" ON public.challenge_votes FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- STORAGE BUCKETS (Private by default for wardrobe & try-on captures)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('wardrobe-images', 'wardrobe-images', FALSE),
  ('tryon-captures', 'tryon-captures', FALSE),
  ('community-posts', 'community-posts', TRUE),
  ('product-assets', 'product-assets', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "wardrobe_storage_own" ON storage.objects FOR ALL
  USING (bucket_id = 'wardrobe-images' AND auth.uid()::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'wardrobe-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "tryon_storage_own" ON storage.objects FOR ALL
  USING (bucket_id = 'tryon-captures' AND auth.uid()::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'tryon-captures' AND auth.uid()::text = (storage.foldername(name))[1]);
