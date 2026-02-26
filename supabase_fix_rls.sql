-- Enable Row Level Security on the table (if not already enabled)
ALTER TABLE "public"."client" ENABLE ROW LEVEL SECURITY;

-- Create a policy to allow authenticated users to view (SELECT) all rows
-- This assumes that any logged-in user (admin/staff) can view the clients list.
CREATE POLICY "Enable read access for authenticated users" 
ON "public"."client" 
FOR SELECT 
TO authenticated 
USING (true);

-- Optional: If you want to allow Public (unlisted/anon) access (NOT RECOMMENDED for client data), use this instead:
-- CREATE POLICY "Enable read access for all users" ON "public"."client" FOR SELECT USING (true);
