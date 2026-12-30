-- ============================================================================
-- WARDROBEVERSE — Seed Categories, Approved Sellers & Sample Catalog
-- ============================================================================

INSERT INTO public.clothing_categories (slug, name, garment_zone, supports_live_tryon, supports_photo_tryon, sort_order)
VALUES
  ('tops', 'Tops & Shirts', 'upper', TRUE, TRUE, 1),
  ('bottoms', 'Trousers, Jeans & Skirts', 'lower', TRUE, TRUE, 2),
  ('dresses', 'Dresses', 'full', TRUE, TRUE, 3),
  ('sarees', 'Sarees', 'traditional', TRUE, TRUE, 4),
  ('kurtas', 'Kurtas', 'traditional', TRUE, TRUE, 5),
  ('jackets', 'Jackets & Outerwear', 'outerwear', TRUE, TRUE, 6),
  ('traditional', 'Traditional Indian Wear', 'traditional', TRUE, TRUE, 7),
  ('footwear', 'Footwear', 'footwear', FALSE, TRUE, 8),
  ('accessories', 'Accessories', 'accessory', FALSE, TRUE, 9)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.sellers (slug, brand_name, origin_city, description, website_url, is_approved, live_inventory_integrated, rating)
VALUES
  ('atelier-noir', 'Atelier Noir Milan', 'Milan', 'Architectural monochrome tailoring and sculpted silk silhouettes.', 'https://example.com/atelier-noir', TRUE, FALSE, 4.9),
  ('kashi-loom', 'Kashi Loom Couture', 'Varanasi', 'Heritage Banarasi silk sarees and handwoven Zari bridal drapes.', 'https://example.com/kashi-loom', TRUE, FALSE, 4.9),
  ('maison-sable', 'Maison Sable', 'Paris', 'Soft beige cashmere knitwear, linen suiting, and understated luxury.', 'https://example.com/maison-sable', TRUE, FALSE, 4.8),
  ('jaipur-royale', 'Jaipur Royale Studio', 'Jaipur', 'Contemporary Chanderi kurtas, bandhgalas, and festive silhouettes.', 'https://example.com/jaipur-royale', TRUE, FALSE, 4.8),
  ('verve-denim', 'Verve Architectural Denim', 'Tokyo', 'Japanese selvedge denim and structured minimalist essentials.', 'https://example.com/verve-denim', TRUE, FALSE, 4.7)
ON CONFLICT (slug) DO NOTHING;
