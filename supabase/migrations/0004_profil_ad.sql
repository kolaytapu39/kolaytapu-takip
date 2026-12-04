begin;

create function public.profil_adimi_guncelle(yeni_ad text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if yeni_ad is null or pg_catalog.btrim(yeni_ad) = '' then
    raise exception 'Ad soyad boş olamaz.' using errcode = '22023';
  end if;

  update public.profiles
  set ad_soyad = pg_catalog.btrim(yeni_ad)
  where id = auth.uid();

  if not found then
    raise exception 'Profil bulunamadı.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.profil_adimi_guncelle(text) from public, anon, authenticated;
grant execute on function public.profil_adimi_guncelle(text) to authenticated;

commit;
