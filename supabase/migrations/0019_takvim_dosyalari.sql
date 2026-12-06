begin;

insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('takvim', 'takvim', false, array['text/calendar'], 65536);

create policy takvim_kendi_dosyalari on storage.objects
for all to authenticated
using (bucket_id = 'takvim' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'takvim' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
