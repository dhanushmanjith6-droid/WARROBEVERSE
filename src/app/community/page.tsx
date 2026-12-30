"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  Flame,
  Globe,
  Heart,
  Lock,
  MessageCircle,
  Plus,
  Send,
  Shield,
  Sparkles,
  Trophy,
  Upload,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import { fileToResizedDataUrl } from "@/lib/image-processing";
import { LuxuryDialog } from "@/components/ui/LuxuryDialog";
import type { PrivacyLevel } from "@/types/wardrobe";

const TRENDING_TAGS = [
  "#FarewellCouture",
  "#QuietLuxuryEdit",
  "#HeritageRemix",
  "#LavenderSilk",
  "#VirtualTryOn",
  "#BanarasiSilk",
];

export default function CommunityPage() {
  const {
    posts,
    challenges,
    savedLooks,
    profile,
    followingCreatorIds,
    publishPost,
    toggleLikePost,
    addCommentToPost,
    toggleFollowCreator,
    voteChallengePost,
    createChallenge,
  } = useWardrobe();

  const [activeTab, setActiveTab] = useState<"feed" | "challenges" | "trending">(
    "feed"
  );
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>(
    challenges[0]?.id || ""
  );
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  // Create Post Dialog State
  const [postDialogOpen, setPostDialogOpen] = useState(false);
  const [postImage, setPostImage] = useState("");
  const [postCaption, setPostCaption] = useState("");
  const [postGarments, setPostGarments] = useState("");
  const [postTags, setPostTags] = useState("#WardrobeVerse, #VirtualTryOn");
  const [postPrivacy, setPostPrivacy] = useState<PrivacyLevel>(
    profile.defaultPostPrivacy === "private" ? "public" : profile.defaultPostPrivacy
  );
  const [postChallengeId, setPostChallengeId] = useState("");
  const [postIsVirtualTryOn, setPostIsVirtualTryOn] = useState(true);

  // Create Challenge Dialog State
  const [challengeDialogOpen, setChallengeDialogOpen] = useState(false);
  const [chTitle, setChTitle] = useState("");
  const [chPrompt, setChPrompt] = useState("");
  const [chTag, setChTag] = useState("#AtelierChallenge");
  const [chPrize, setChPrize] = useState("Editorial Lookbook Feature");

  const visiblePosts = useMemo(() => {
    let list = posts.filter((p) => {
      if (p.privacy === "private" && p.authorId !== profile.id) return false;
      if (
        p.privacy === "followers" &&
        p.authorId !== profile.id &&
        !followingCreatorIds.includes(p.authorId)
      ) {
        return false;
      }
      return true;
    });

    if (selectedTag) {
      list = list.filter((p) =>
        p.styleTags.some((t) => t.toLowerCase() === selectedTag.toLowerCase())
      );
    }

    if (activeTab === "challenges" && selectedChallengeId) {
      list = list
        .filter((p) => p.challengeId === selectedChallengeId)
        .sort((a, b) => b.challengeVotes - a.challengeVotes);
    } else if (activeTab === "trending") {
      list = [...list].sort(
        (a, b) => b.likesCount + b.challengeVotes - (a.likesCount + a.challengeVotes)
      );
    }

    return list;
  }, [
    posts,
    profile.id,
    followingCreatorIds,
    selectedTag,
    activeTab,
    selectedChallengeId,
  ]);

  const handleUploadPostImage = async (file: File | undefined) => {
    if (!file) return;
    const dataUrl = await fileToResizedDataUrl(file, 1024, 0.88);
    setPostImage(dataUrl);
  };

  const handlePublishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postImage) return;
    publishPost({
      authorId: profile.id,
      authorName: profile.displayName,
      authorHandle: profile.handle,
      caption: postCaption.trim() || "Styled inside WARDROBEVERSE.",
      imageUrl: postImage,
      isVirtualTryOn: postIsVirtualTryOn,
      garmentTags: postGarments
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      styleTags: postTags
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      privacy: postPrivacy,
      challengeId: postChallengeId || undefined,
    });
    setPostImage("");
    setPostCaption("");
    setPostGarments("");
    setPostDialogOpen(false);
  };

  const handleCreateChallengeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chTitle.trim() || !chPrompt.trim()) return;
    createChallenge({
      title: chTitle.trim(),
      prompt: chPrompt.trim(),
      themeTag: chTag.trim().startsWith("#") ? chTag.trim() : `#${chTag.trim()}`,
      endsAt: new Date(Date.now() + 14 * 86400 * 1000).toISOString(),
      prizeNote: chPrize.trim() || "Featured Creator Spotlight",
    });
    setChTitle("");
    setChPrompt("");
    setChallengeDialogOpen(false);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#7D6AA6]">
            Global Style Collective
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-semibold text-[#0B0A0C] sm:text-5xl">
            Fashion Community &amp; Challenges
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#5E5866]">
            Share virtual try-on looks with explicit privacy controls, follow
            fashion creators, discover trending aesthetics, and vote for the
            best looks in curated outfit challenges.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setChallengeDialogOpen(true)}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-black/15 bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#0B0A0C] hover:bg-[#F4EFE8]"
          >
            <Trophy className="h-4 w-4 text-[#8E6254]" aria-hidden="true" />
            Create Challenge
          </button>
          <button
            type="button"
            onClick={() => setPostDialogOpen(true)}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#0B0A0C] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-white"
          >
            <Plus className="h-4 w-4 text-[#DFB6A7]" aria-hidden="true" />
            Share Outfit Look
          </button>
        </div>
      </div>

      {/* Mode Tabs & Trending Tags */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div role="tablist" aria-label="Community views" className="flex gap-2">
          {(
            [
              ["feed", "Lookbook Feed", Sparkles],
              ["challenges", "Outfit Challenges & Voting", Award],
              ["trending", "Trending Styles", Flame],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                activeTab === id
                  ? "bg-[#0B0A0C] text-white"
                  : "border border-black/10 bg-white text-[#4E4955] hover:bg-[#F4EFE8]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TRENDING_TAGS.map((tag) => {
            const active = selectedTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(active ? null : tag)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-[#D8CEF0] text-[#0B0A0C] font-semibold"
                    : "bg-[#F4EFE8] text-[#5E5866] hover:bg-[#EAE2D6]"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      {/* CHALLENGES SELECTOR STRIP */}
      {activeTab === "challenges" && (
        <section aria-label="Active outfit challenges" className="mt-6 grid gap-4 md:grid-cols-3">
          {challenges.map((ch) => {
            const selected = ch.id === selectedChallengeId;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChallengeId(ch.id)}
                className={`rounded-3xl border p-5 text-left transition ${
                  selected
                    ? "border-[#C89B8B] bg-[#0B0A0C] text-white shadow-lg"
                    : "border-black/10 bg-white text-[#0B0A0C] hover:border-[#C89B8B]"
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-semibold ${
                      selected
                        ? "bg-[#C89B8B]/25 text-[#DFB6A7]"
                        : "bg-[#EFEAF8] text-[#4B3B73]"
                    }`}
                  >
                    {ch.themeTag}
                  </span>
                  <span className={selected ? "text-[#CFC8D4]" : "text-[#65606C]"}>
                    {ch.entriesCount} entries
                  </span>
                </div>
                <h2 className="mt-3 font-editorial text-2xl font-semibold">
                  {ch.title}
                </h2>
                <p
                  className={`mt-1.5 text-xs leading-relaxed ${
                    selected ? "text-[#CFC8D4]" : "text-[#5E5866]"
                  }`}
                >
                  {ch.prompt}
                </p>
                <p
                  className={`mt-3 text-[11px] font-medium ${
                    selected ? "text-[#D8CEF0]" : "text-[#8E6254]"
                  }`}
                >
                  Spotlight: {ch.prizeNote}
                </p>
              </button>
            );
          })}
        </section>
      )}

      {/* POSTS FEED */}
      <section aria-label="Community fashion posts" className="mt-8 grid gap-6 lg:grid-cols-3">
        {visiblePosts.map((post) => {
          const isFollowing = followingCreatorIds.includes(post.authorId);
          const isMine = post.authorId === profile.id;
          return (
            <article
              key={post.id}
              className="flex flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-xs"
            >
              {/* Author Bar */}
              <div className="flex items-center justify-between gap-2 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0B0A0C]">
                    {post.authorName}{" "}
                    {post.authorBadge && (
                      <span className="ml-1 rounded-full bg-[#EFEAF8] px-2 py-0.5 text-[10px] font-medium text-[#4B3B73]">
                        {post.authorBadge}
                      </span>
                    )}
                  </p>
                  <p className="flex items-center gap-1.5 text-[11px] text-[#65606C]">
                    <span>{post.authorHandle}</span>
                    <span>·</span>
                    {post.privacy === "public" ? (
                      <span className="inline-flex items-center gap-0.5">
                        <Globe className="h-3 w-3" aria-hidden="true" /> Public
                      </span>
                    ) : post.privacy === "followers" ? (
                      <span className="inline-flex items-center gap-0.5">
                        <Users className="h-3 w-3" aria-hidden="true" /> Followers
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5">
                        <Lock className="h-3 w-3" aria-hidden="true" /> Private
                      </span>
                    )}
                  </p>
                </div>

                {!isMine && (
                  <button
                    type="button"
                    onClick={() => toggleFollowCreator(post.authorId)}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                      isFollowing
                        ? "bg-[#EAE2D6] text-[#0B0A0C]"
                        : "bg-[#0B0A0C] text-white"
                    }`}
                  >
                    {isFollowing ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Following
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        Follow
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Look Photograph */}
              <div className="relative aspect-[4/5] bg-[#151418]">
                <img
                  src={post.imageUrl}
                  alt={`Outfit look shared by ${post.authorName}`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                {post.isVirtualTryOn && (
                  <span className="absolute left-3 top-3 rounded-full bg-black/75 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#D8CEF0] backdrop-blur-md">
                    Virtual Try-On Look
                  </span>
                )}
              </div>

              {/* Actions & Caption */}
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggleLikePost(post.id)}
                      aria-pressed={post.likedByMe}
                      className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#0B0A0C]"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          post.likedByMe
                            ? "fill-[#C89B8B] text-[#C89B8B]"
                            : "text-[#4E4955]"
                        }`}
                        aria-hidden="true"
                      />
                      {post.likesCount}
                    </button>

                    <span className="inline-flex items-center gap-1 text-xs text-[#65606C]">
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      {post.comments.length}
                    </span>
                  </div>

                  {post.challengeId && (
                    <button
                      type="button"
                      onClick={() => voteChallengePost(post.id)}
                      aria-pressed={post.votedByMe}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                        post.votedByMe
                          ? "bg-[#C89B8B] text-[#0B0A0C]"
                          : "border border-[#C89B8B] bg-[#F4EFE8] text-[#0B0A0C]"
                      }`}
                    >
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      {post.votedByMe ? "Voted" : "Vote Best Look"} ({post.challengeVotes})
                    </button>
                  )}
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#2C2833]">
                  {post.caption}
                </p>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {post.styleTags.map((tag) => (
                    <span
                      key={tag}
                      className="text-[11px] font-medium text-[#7D6AA6]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                {/* Comments */}
                {post.comments.length > 0 && (
                  <ul className="mt-3 space-y-1.5 border-t border-black/8 pt-3 text-xs">
                    {post.comments.slice(-3).map((c) => (
                      <li key={c.id} className="text-[#4E4955]">
                        <strong className="text-[#0B0A0C]">{c.authorName}:</strong>{" "}
                        {c.body}
                      </li>
                    ))}
                  </ul>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addCommentToPost(post.id, commentDrafts[post.id] || "");
                    setCommentDrafts((prev) => ({ ...prev, [post.id]: "" }));
                  }}
                  className="mt-auto flex gap-2 pt-3"
                >
                  <label htmlFor={`comment-${post.id}`} className="visually-hidden">
                    Add a comment on {post.authorName}&apos;s look
                  </label>
                  <input
                    id={`comment-${post.id}`}
                    type="text"
                    value={commentDrafts[post.id] || ""}
                    onChange={(e) =>
                      setCommentDrafts((prev) => ({
                        ...prev,
                        [post.id]: e.target.value,
                      }))
                    }
                    placeholder="Add a style compliment..."
                    className="min-h-[40px] flex-1 rounded-full border border-black/12 bg-[#FAF8F5] px-3.5 text-xs"
                  />
                  <button
                    type="submit"
                    aria-label="Send comment"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#0B0A0C] text-white"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </form>
              </div>
            </article>
          );
        })}
      </section>

      {/* SHARE OUTFIT POST DIALOG */}
      <LuxuryDialog
        open={postDialogOpen}
        onClose={() => setPostDialogOpen(false)}
        title="Share Outfit Look to Community"
        subtitle="Upload an outfit photo or pick a saved Virtual Try-On look with explicit privacy control."
      >
        <form onSubmit={handlePublishSubmit} className="space-y-4">
          {savedLooks.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4E4955]">
                Or Pick From Your Saved Virtual Try-On Looks
              </p>
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {savedLooks.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setPostImage(l.imageUrl);
                      setPostGarments(l.garmentNames.join(", "));
                      setPostIsVirtualTryOn(true);
                    }}
                    className={`shrink-0 rounded-xl border p-1.5 ${
                      postImage === l.imageUrl
                        ? "border-[#C89B8B] bg-[#F4EFE8]"
                        : "border-black/10"
                    }`}
                  >
                    <img
                      src={l.imageUrl}
                      alt={l.title}
                      className="h-20 w-16 rounded-lg object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          <label
            htmlFor="community-upload-photo"
            className="flex min-h-[140px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#C89B8B] bg-[#FAF8F5] p-4 text-center"
          >
            {postImage ? (
              <img
                src={postImage}
                alt="Selected outfit to share"
                className="max-h-48 rounded-xl object-contain"
              />
            ) : (
              <>
                <Upload className="h-6 w-6 text-[#8E6254]" aria-hidden="true" />
                <span className="mt-2 text-sm font-semibold text-[#0B0A0C]">
                  Upload Outfit Picture
                </span>
              </>
            )}
            <input
              id="community-upload-photo"
              type="file"
              accept="image/*"
              className="visually-hidden"
              onChange={(e) => handleUploadPostImage(e.target.files?.[0])}
            />
          </label>

          <div>
            <label
              htmlFor="post-caption"
              className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
            >
              Caption
            </label>
            <textarea
              id="post-caption"
              rows={2}
              value={postCaption}
              onChange={(e) => setPostCaption(e.target.value)}
              placeholder="Share styling notes, fabric impressions, or occasion..."
              className="mt-1 w-full rounded-xl border border-black/15 bg-white p-3 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="post-privacy"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Privacy Control
              </label>
              <select
                id="post-privacy"
                value={postPrivacy}
                onChange={(e) => setPostPrivacy(e.target.value as PrivacyLevel)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option value="public">Public (Visible in Community)</option>
                <option value="followers">Followers Only</option>
                <option value="private">Private (Visible Only to You)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="post-challenge"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Enter Outfit Challenge (Optional)
              </label>
              <select
                id="post-challenge"
                value={postChallengeId}
                onChange={(e) => setPostChallengeId(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option value="">None (Standard Feed)</option>
                {challenges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.themeTag})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="post-garments"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Garments Tagged
              </label>
              <input
                id="post-garments"
                value={postGarments}
                onChange={(e) => setPostGarments(e.target.value)}
                placeholder="Obsidian Shirt, Beige Blazer"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="post-tags"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Style Hashtags
              </label>
              <input
                id="post-tags"
                value={postTags}
                onChange={(e) => setPostTags(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-2xl bg-[#F4EFE8] p-3 text-xs text-[#4E4955]">
            <Shield className="h-4 w-4 shrink-0 text-[#8E6254]" aria-hidden="true" />
            <p>
              You control visibility per post and can change privacy anytime.
              Private posts never appear to other users.
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPostDialogOpen(false)}
              className="min-h-[44px] rounded-full border border-black/15 px-5 text-xs font-semibold uppercase"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!postImage}
              className="min-h-[44px] rounded-full bg-[#0B0A0C] px-6 text-xs font-semibold uppercase tracking-[0.14em] text-white disabled:opacity-45"
            >
              Publish Look
            </button>
          </div>
        </form>
      </LuxuryDialog>

      {/* CREATE CHALLENGE DIALOG */}
      <LuxuryDialog
        open={challengeDialogOpen}
        onClose={() => setChallengeDialogOpen(false)}
        title="Launch an Outfit Challenge"
        subtitle="Invite community creators to style a theme and vote for the top look."
      >
        <form onSubmit={handleCreateChallengeSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="ch-title"
              className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
            >
              Challenge Title *
            </label>
            <input
              id="ch-title"
              required
              value={chTitle}
              onChange={(e) => setChTitle(e.target.value)}
              placeholder="e.g., Monsoon Minimalist Monochrome"
              className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="ch-prompt"
              className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
            >
              Styling Prompt *
            </label>
            <textarea
              id="ch-prompt"
              required
              rows={3}
              value={chPrompt}
              onChange={(e) => setChPrompt(e.target.value)}
              placeholder="Describe the aesthetic brief, dress code, or heritage twist..."
              className="mt-1 w-full rounded-xl border border-black/15 bg-white p-3 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ch-tag"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Theme Hashtag
              </label>
              <input
                id="ch-tag"
                value={chTag}
                onChange={(e) => setChTag(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ch-prize"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Recognition / Spotlight
              </label>
              <input
                id="ch-prize"
                value={chPrize}
                onChange={(e) => setChPrize(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setChallengeDialogOpen(false)}
              className="min-h-[44px] rounded-full border border-black/15 px-5 text-xs font-semibold uppercase"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-full bg-[#0B0A0C] px-6 text-xs font-semibold uppercase tracking-[0.14em] text-white"
            >
              Create Challenge
            </button>
          </div>
        </form>
      </LuxuryDialog>
    </div>
  );
}
