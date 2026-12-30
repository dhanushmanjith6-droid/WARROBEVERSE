"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_USER_PROFILE,
  INITIAL_CHALLENGES,
  INITIAL_POSTS,
  INITIAL_WARDROBE,
  MARKETPLACE_PRODUCTS,
  productToTryOnGarment,
  wardrobeItemToTryOnGarment,
} from "@/data/catalog";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import type {
  BodyMeasurements,
  FashionPost,
  MarketplaceProduct,
  OutfitChallenge,
  OutfitCombination,
  PrivacyLevel,
  SavedLook,
  TryOnGarment,
  UserProfile,
  WardrobeItem,
} from "@/types/wardrobe";

const STORAGE_KEY = "wardrobeverse_state_v1";

interface PersistedState {
  profile: UserProfile;
  wardrobe: WardrobeItem[];
  savedLooks: SavedLook[];
  outfits: OutfitCombination[];
  wishlistIds: string[];
  posts: FashionPost[];
  challenges: OutfitChallenge[];
  followingCreatorIds: string[];
  selectedTryOnGarmentId: string;
  secondaryTryOnGarmentId: string | null;
}

interface WardrobeContextValue {
  hydrated: boolean;
  supabaseReady: boolean;
  profile: UserProfile;
  wardrobe: WardrobeItem[];
  products: MarketplaceProduct[];
  allTryOnGarments: TryOnGarment[];
  savedLooks: SavedLook[];
  outfits: OutfitCombination[];
  wishlistIds: string[];
  posts: FashionPost[];
  challenges: OutfitChallenge[];
  followingCreatorIds: string[];
  selectedTryOnGarmentId: string;
  secondaryTryOnGarmentId: string | null;
  setSelectedTryOnGarmentId: (id: string) => void;
  setSecondaryTryOnGarmentId: (id: string | null) => void;
  selectOutfitForTryOn: (primaryId: string, secondaryId?: string | null) => void;
  addWardrobeItem: (item: WardrobeItem) => void;
  updateWardrobeItem: (id: string, patch: Partial<WardrobeItem>) => void;
  removeWardrobeItem: (id: string) => void;
  toggleWardrobeFavorite: (id: string) => void;
  saveLook: (look: SavedLook) => void;
  deleteSavedLook: (id: string) => void;
  updateLookPrivacy: (id: string, privacy: PrivacyLevel) => void;
  saveOutfitCombination: (outfit: OutfitCombination) => void;
  toggleWishlist: (productId: string) => void;
  publishPost: (post: Omit<FashionPost, "id" | "likesCount" | "likedByMe" | "comments" | "challengeVotes" | "createdAt">) => void;
  toggleLikePost: (postId: string) => void;
  addCommentToPost: (postId: string, body: string) => void;
  toggleFollowCreator: (creatorId: string) => void;
  voteChallengePost: (postId: string) => void;
  createChallenge: (challenge: Omit<OutfitChallenge, "id" | "entriesCount">) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  updateMeasurements: (measurements: BodyMeasurements) => void;
  signInWithSupabase: (email: string, password: string) => Promise<{ error?: string }>;
  signUpWithSupabase: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ error?: string; message?: string }>;
  signOutSupabase: () => Promise<void>;
}

const WardrobeContext = createContext<WardrobeContextValue | null>(null);

const INITIAL_STATE: PersistedState = {
  profile: DEFAULT_USER_PROFILE,
  wardrobe: INITIAL_WARDROBE,
  savedLooks: [],
  outfits: [],
  wishlistIds: ["prod-lavender-dress", "prod-banarasi-saree"],
  posts: INITIAL_POSTS,
  challenges: INITIAL_CHALLENGES,
  followingCreatorIds: ["creator-ananya"],
  selectedTryOnGarmentId: INITIAL_WARDROBE[0].id,
  secondaryTryOnGarmentId: null,
};

export function WardrobeProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(INITIAL_STATE);
  const [hydrated, setHydrated] = useState(false);
  const supabaseReady = isSupabaseConfigured();

  // Hydrate from localStorage on mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        setState((prev) => ({
          ...prev,
          ...parsed,
          profile: { ...prev.profile, ...(parsed.profile ?? {}) },
          wardrobe:
            Array.isArray(parsed.wardrobe) && parsed.wardrobe.length > 0
              ? parsed.wardrobe
              : prev.wardrobe,
          posts:
            Array.isArray(parsed.posts) && parsed.posts.length > 0
              ? parsed.posts
              : prev.posts,
          challenges:
            Array.isArray(parsed.challenges) && parsed.challenges.length > 0
              ? parsed.challenges
              : prev.challenges,
        }));
      }
    } catch {
      // Ignore storage parsing errors
    } finally {
      setHydrated(true);
    }
  }, []);

  // Sync Supabase auth session if configured
  useEffect(() => {
    if (!supabaseReady) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            id: data.user!.id,
            email: data.user!.email || prev.profile.email,
            displayName:
              (data.user!.user_metadata?.display_name as string | undefined) ||
              prev.profile.displayName,
            authMode: "supabase",
          },
        }));
      }
    });
  }, [supabaseReady]);

  // Persist changes to localStorage safely (truncating oversized base64 data if quota hit)
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // If quota exceeded due to many large base64 captures, trim oldest captures
      try {
        const compact: PersistedState = {
          ...state,
          savedLooks: state.savedLooks.slice(0, 6),
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      } catch {
        // Silent fallback
      }
    }
  }, [state, hydrated]);

  const allTryOnGarments = useMemo<TryOnGarment[]>(() => {
    const fromWardrobe = state.wardrobe
      .filter((w) => w.zone !== "footwear" && w.zone !== "accessory")
      .map(wardrobeItemToTryOnGarment);
    const fromMarketplace = MARKETPLACE_PRODUCTS.filter(
      (p) => p.supportsLiveTryOn
    ).map(productToTryOnGarment);

    // Deduplicate by name so the trial room carousel stays clean and diverse
    const seen = new Set<string>();
    const combined: TryOnGarment[] = [];
    for (const g of [...fromWardrobe, ...fromMarketplace]) {
      if (!seen.has(g.id)) {
        seen.add(g.id);
        combined.push(g);
      }
    }
    return combined;
  }, [state.wardrobe]);

  const setSelectedTryOnGarmentId = useCallback((id: string) => {
    setState((prev) => ({ ...prev, selectedTryOnGarmentId: id }));
  }, []);

  const setSecondaryTryOnGarmentId = useCallback((id: string | null) => {
    setState((prev) => ({ ...prev, secondaryTryOnGarmentId: id }));
  }, []);

  const selectOutfitForTryOn = useCallback(
    (primaryId: string, secondaryId: string | null = null) => {
      setState((prev) => ({
        ...prev,
        selectedTryOnGarmentId: primaryId,
        secondaryTryOnGarmentId: secondaryId,
      }));
    },
    []
  );

  const addWardrobeItem = useCallback((item: WardrobeItem) => {
    setState((prev) => ({
      ...prev,
      wardrobe: [item, ...prev.wardrobe],
    }));
  }, []);

  const updateWardrobeItem = useCallback(
    (id: string, patch: Partial<WardrobeItem>) => {
      setState((prev) => ({
        ...prev,
        wardrobe: prev.wardrobe.map((w) =>
          w.id === id ? { ...w, ...patch } : w
        ),
      }));
    },
    []
  );

  const removeWardrobeItem = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      wardrobe: prev.wardrobe.filter((w) => w.id !== id),
    }));
  }, []);

  const toggleWardrobeFavorite = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      wardrobe: prev.wardrobe.map((w) =>
        w.id === id ? { ...w, favorite: !w.favorite } : w
      ),
    }));
  }, []);

  const saveLook = useCallback((look: SavedLook) => {
    setState((prev) => ({
      ...prev,
      savedLooks: [look, ...prev.savedLooks],
    }));
  }, []);

  const deleteSavedLook = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      savedLooks: prev.savedLooks.filter((l) => l.id !== id),
    }));
  }, []);

  const updateLookPrivacy = useCallback((id: string, privacy: PrivacyLevel) => {
    setState((prev) => ({
      ...prev,
      savedLooks: prev.savedLooks.map((l) =>
        l.id === id ? { ...l, privacy } : l
      ),
    }));
  }, []);

  const saveOutfitCombination = useCallback((outfit: OutfitCombination) => {
    setState((prev) => ({
      ...prev,
      outfits: [outfit, ...prev.outfits],
    }));
  }, []);

  const toggleWishlist = useCallback((productId: string) => {
    setState((prev) => {
      const exists = prev.wishlistIds.includes(productId);
      return {
        ...prev,
        wishlistIds: exists
          ? prev.wishlistIds.filter((id) => id !== productId)
          : [productId, ...prev.wishlistIds],
      };
    });
  }, []);

  const publishPost = useCallback(
    (
      post: Omit<
        FashionPost,
        | "id"
        | "likesCount"
        | "likedByMe"
        | "comments"
        | "challengeVotes"
        | "createdAt"
      >
    ) => {
      const created: FashionPost = {
        ...post,
        id: `post-${Date.now()}`,
        likesCount: 1,
        likedByMe: true,
        comments: [],
        challengeVotes: post.challengeId ? 1 : 0,
        votedByMe: Boolean(post.challengeId),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        posts: [created, ...prev.posts],
        challenges: post.challengeId
          ? prev.challenges.map((c) =>
              c.id === post.challengeId
                ? { ...c, entriesCount: c.entriesCount + 1 }
                : c
            )
          : prev.challenges,
      }));
    },
    []
  );

  const toggleLikePost = useCallback((postId: string) => {
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId
          ? {
              ...p,
              likedByMe: !p.likedByMe,
              likesCount: p.likedByMe ? Math.max(0, p.likesCount - 1) : p.likesCount + 1,
            }
          : p
      ),
    }));
  }, []);

  const addCommentToPost = useCallback((postId: string, body: string) => {
    const clean = body.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: [
                ...p.comments,
                {
                  id: `comment-${Date.now()}`,
                  authorName: prev.profile.displayName,
                  authorHandle: prev.profile.handle,
                  body: clean,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : p
      ),
    }));
  }, []);

  const toggleFollowCreator = useCallback((creatorId: string) => {
    setState((prev) => {
      const exists = prev.followingCreatorIds.includes(creatorId);
      return {
        ...prev,
        followingCreatorIds: exists
          ? prev.followingCreatorIds.filter((id) => id !== creatorId)
          : [...prev.followingCreatorIds, creatorId],
      };
    });
  }, []);

  const voteChallengePost = useCallback((postId: string) => {
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId
          ? {
              ...p,
              votedByMe: !p.votedByMe,
              challengeVotes: p.votedByMe
                ? Math.max(0, p.challengeVotes - 1)
                : p.challengeVotes + 1,
            }
          : p
      ),
    }));
  }, []);

  const createChallenge = useCallback(
    (challenge: Omit<OutfitChallenge, "id" | "entriesCount">) => {
      const newChallenge: OutfitChallenge = {
        ...challenge,
        id: `ch-${Date.now()}`,
        entriesCount: 0,
      };
      setState((prev) => ({
        ...prev,
        challenges: [newChallenge, ...prev.challenges],
      }));
    },
    []
  );

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  }, []);

  const updateMeasurements = useCallback((measurements: BodyMeasurements) => {
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        measurements: { ...prev.profile.measurements, ...measurements },
      },
    }));
  }, []);

  const signInWithSupabase = useCallback(
    async (email: string, password: string) => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            email,
            displayName: email.split("@")[0] || prev.profile.displayName,
            authMode: "local",
          },
        }));
        return {};
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) return { error: error.message };
      if (data.user) {
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            id: data.user!.id,
            email: data.user!.email || email,
            authMode: "supabase",
          },
        }));
      }
      return {};
    },
    []
  );

  const signUpWithSupabase = useCallback(
    async (email: string, password: string, displayName: string) => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            email,
            displayName: displayName || email.split("@")[0],
            handle: `@${(displayName || email.split("@")[0]).toLowerCase().replace(/[^a-z0-9]/g, "")}`,
            authMode: "local",
          },
        }));
        return {
          message:
            "Local studio profile activated. Add Supabase keys in .env.local to enable cloud auth & PostgreSQL sync.",
        };
      }
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName } },
      });
      if (error) return { error: error.message };
      return {
        message: "Account created! Check your inbox to confirm your email address.",
      };
    },
    []
  );

  const signOutSupabase = useCallback(async () => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setState((prev) => ({
      ...prev,
      profile: { ...DEFAULT_USER_PROFILE },
    }));
  }, []);

  const value: WardrobeContextValue = {
    hydrated,
    supabaseReady,
    profile: state.profile,
    wardrobe: state.wardrobe,
    products: MARKETPLACE_PRODUCTS,
    allTryOnGarments,
    savedLooks: state.savedLooks,
    outfits: state.outfits,
    wishlistIds: state.wishlistIds,
    posts: state.posts,
    challenges: state.challenges,
    followingCreatorIds: state.followingCreatorIds,
    selectedTryOnGarmentId: state.selectedTryOnGarmentId,
    secondaryTryOnGarmentId: state.secondaryTryOnGarmentId,
    setSelectedTryOnGarmentId,
    setSecondaryTryOnGarmentId,
    selectOutfitForTryOn,
    addWardrobeItem,
    updateWardrobeItem,
    removeWardrobeItem,
    toggleWardrobeFavorite,
    saveLook,
    deleteSavedLook,
    updateLookPrivacy,
    saveOutfitCombination,
    toggleWishlist,
    publishPost,
    toggleLikePost,
    addCommentToPost,
    toggleFollowCreator,
    voteChallengePost,
    createChallenge,
    updateProfile,
    updateMeasurements,
    signInWithSupabase,
    signUpWithSupabase,
    signOutSupabase,
  };

  return (
    <WardrobeContext.Provider value={value}>{children}</WardrobeContext.Provider>
  );
}

export function useWardrobe() {
  const ctx = useContext(WardrobeContext);
  if (!ctx) {
    throw new Error("useWardrobe must be used inside WardrobeProvider");
  }
  return ctx;
}
