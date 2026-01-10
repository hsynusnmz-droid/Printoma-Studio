-- Fix Product Deletion Error: Add ON DELETE CASCADE
-- Run this in your Supabase SQL Editor

-- 1. Fix saved_designs constraint
ALTER TABLE saved_designs 
DROP CONSTRAINT IF EXISTS saved_designs_product_id_fkey;

ALTER TABLE saved_designs 
ADD CONSTRAINT saved_designs_product_id_fkey 
FOREIGN KEY (product_id) 
REFERENCES products(id) 
ON DELETE CASCADE;

-- 2. Fix product_views constraint
ALTER TABLE product_views 
DROP CONSTRAINT IF EXISTS product_views_product_id_fkey;

ALTER TABLE product_views 
ADD CONSTRAINT product_views_product_id_fkey 
FOREIGN KEY (product_id) 
REFERENCES products(id) 
ON DELETE CASCADE;

-- 3. (Optional) Fix other related tables if they exist (e.g. variants)
-- Example:
-- ALTER TABLE product_variants DROP CONSTRAINT IF EXISTS product_variants_product_id_fkey;
-- ALTER TABLE product_variants ADD CONSTRAINT product_variants_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
