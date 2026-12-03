-- Media library: logos and ad images a user created in the Design Studio.
-- Public bucket so a saved image can be used on the user's published website (img-src https:).
-- Files live under <user_id>/...; only the owner can upload, list or delete their own folder.
-- Additive and safe to run more than once.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/png','image/jpeg','image/webp'];

drop policy if exists "Media: owners upload to own folder" on storage.objects;
create policy "Media: owners upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Media: owners list own folder" on storage.objects;
create policy "Media: owners list own folder" on storage.objects for select to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Media: owners delete own files" on storage.objects;
create policy "Media: owners delete own files" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
